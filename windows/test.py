"""Uses the installed app: connects Claude (a stand-in), adds a video, waits for the edit and exports it. See test.ps1."""

import os
import subprocess
import sys
import time
from pathlib import Path

from PIL import ImageGrab
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1])
APP = Path(os.environ["LOCALAPPDATA"], "Programs", "AI Video Editor")
DATA = Path(os.environ["LOCALAPPDATA"], "AI Video Editor data")
STAND_IN = r'''@echo off
if "%1"=="auth" if "%2"=="login" (echo yes> "%~dp0signed-in" & exit /b 0)
if "%1"=="auth" (if exist "%~dp0signed-in" (exit /b 0) else (exit /b 1))
more > nul
type "%~dp0answer.json"
'''
ANSWER = r'''{"result": "{\"about\": \"A short test\", \"look\": {\"style\": \"clean\"}}"}'''


def start() -> subprocess.Popen:
    # like the icon on the desktop does, but with a port through which Playwright can use the window
    code = "import webview; webview.settings['REMOTE_DEBUGGING_PORT'] = 9333; from ai_video_editor.app import main; main()"
    return subprocess.Popen([APP / "pythonw.exe", "-c", code], cwd=APP, env=ENV)


# first the real installer of Claude Code, as on a computer that doesn't have it
real = "from ai_video_editor import brain; brain.signed_in = lambda: True; assert not brain.find_claude(); brain.connect(print); print(brain.find_claude())"
subprocess.run([APP / "python.exe", "-c", real], cwd=APP, check=True)
claude = Path.home() / ".local/bin/claude.exe"
subprocess.run([claude, "--version"], check=True)

# other AI programs start our MCP server from the settings that the app writes for them
mcp = r'''import json, pathlib, subprocess, sys
from ai_video_editor import outside
sys.executable = sys.executable.replace("python.exe", "pythonw.exe")  # as in the app
file = pathlib.Path(sys.argv[1])
outside.add_server(file)
s = json.loads(file.read_text(encoding="utf-8"))["mcpServers"]["ai-video-editor"]
ask = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}}}
run = subprocess.Popen([s["command"], *s["args"]], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
run.stdin.write(json.dumps(ask) + "\n")
run.stdin.flush()
answer = run.stdout.readline()
run.kill()
assert "ai-video-editor" in answer, answer
print("MCP server answers")'''
subprocess.run([APP / "python.exe", "-c", mcp, OUT / "mcp_config.json"], cwd=APP, check=True, timeout=120)

fake = OUT / "claude"
fake.mkdir(exist_ok=True)
(fake / "claude.cmd").write_text(STAND_IN)
(fake / "answer.json").write_text(ANSWER)
ENV = {**os.environ, "PATH": f"{fake};{os.environ['PATH']}"}

app = start()
try:
    with sync_playwright() as p:
        for _ in range(60):
            try:
                browser = p.chromium.connect_over_cdp("http://127.0.0.1:9333")
                break
            except Exception as err:  # noqa: BLE001 - not open yet
                why = err
                time.sleep(1)
        else:
            print("still running:", app.poll() is None, why)
            subprocess.run(["powershell", "-NoProfile", "-Command", "Get-Process pythonw, msedgewebview2, claude -ErrorAction SilentlyContinue | Format-Table Id, ProcessName, MainWindowTitle, Path; Get-NetTCPConnection -State Listen -LocalPort 8766, 9333 -ErrorAction SilentlyContinue"], check=False)
            raise SystemExit("The window did not open")
        window = browser.contexts[0]
        page = window.pages[0] if window.pages else window.wait_for_event("page")
        page.wait_for_url("http://127.0.0.1:8766/**")
        page.on("console", lambda m: print("page:", m.type, m.text[:300]))
        page.get_by_role("button", name="Connect Claude").first.wait_for()
        time.sleep(3)
        ImageGrab.grab().save(OUT / "1-first-start.png")
        page.get_by_role("button", name="Connect Claude").first.click()
        page.locator("#ask").wait_for()
        page.evaluate("localStorage.setItem('kept', 'yes')")

        page.locator("#autoTeam").evaluate("(box) => { box.checked = false; }")
        page.locator("#model").evaluate("(list) => { list.value = 'tiny'; }")
        page.set_input_files("#file", OUT / "talk.mp4")
        page.fill("#order", "A short test")
        page.wait_for_function("document.querySelector('#autoBtn').textContent === 'Let Claude edit it'")
        page.click("#autoBtn")
        page.get_by_text("On the timeline now").wait_for(timeout=400_000)
        said = page.locator("#talk").inner_text()
        print(said)
        assert "caption" in said, "no words were heard"
        time.sleep(2)
        ImageGrab.grab().save(OUT / "2-edited.png")
        print("MP4:", page.evaluate("MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2')"))

    again = start()
    assert again.wait(20) == 0 and app.poll() is None, "a second start must only bring the window back"
finally:
    subprocess.run(["taskkill", "/F", "/T", "/PID", str(app.pid)], capture_output=True)
    print((DATA / "log.txt").read_text(encoding="utf-8"))
