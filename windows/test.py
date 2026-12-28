"""Uses the installed app as a person would, with a stand-in for Claude (stand_in.py). See test.ps1.

test.py <folder with the clips> [first]  everything, on a computer that never had the app
test.py <folder with the clips> again    after installing over an older version: starts, and everything is still there
"""

import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

OUT = Path(sys.argv[1]).resolve()
APP = Path(os.environ.get("LOCALAPPDATA", ""), "Programs", "AI Video Editor")
DATA = Path(os.environ.get("LOCALAPPDATA", ""), "AI Video Editor data")
FAKE = OUT / "claude"
ENV = {**os.environ, "PATH": f"{FAKE}{os.pathsep}{os.environ['PATH']}"}


def step(text: str) -> None:
    print(f"\n== {time.strftime('%H:%M:%S')} {text}", flush=True)


def picture(name: str) -> None:
    if os.name == "nt":
        from PIL import ImageGrab

        ImageGrab.grab().save(OUT / f"{name}.png")


# ---------- the page ----------
def idle(page: Page, seconds: int = 60) -> None:
    page.wait_for_function("!document.querySelector('#exportBtn').disabled", timeout=seconds * 1000)


def answers(page: Page) -> int:
    return page.locator("#talk .bubble:not(.mine)").count()


def say(page: Page, text: str, seconds: int = 90) -> str:
    """Write to Claude and wait for the answer."""
    before = answers(page)
    page.fill("#wish", text)
    page.click("#sendBtn")
    page.wait_for_function("(n) => document.querySelectorAll('#talk .bubble:not(.mine)').length > n", arg=before, timeout=seconds * 1000)
    idle(page, seconds)
    page.wait_for_timeout(1500)  # the chat is kept a moment later
    answer = page.locator("#talk .bubble:not(.mine)").last.inner_text()
    print(f"{text!r} -> {answer!r}")
    return answer


def add(page: Page, clip: str, team: bool, speech: bool) -> None:
    page.set_input_files("#file", OUT / clip)
    idle(page)
    page.evaluate("([team, speech]) => { autoTeam.checked = team; autoSpeech.checked = speech; autoReview.checked = false; }", [team, speech])


def newest_chat(data: Path) -> dict:
    return json.loads(max((data / "chats").glob("*/chat.json"), key=lambda p: p.stat().st_mtime).read_text(encoding="utf-8"))


def use(page: Page, data: Path) -> None:
    step("A Hindi clip, with the team of agents")
    add(page, "hindi.mp4", team=True, speech=True)
    page.fill("#wish", "poora edit karo")
    page.click("#sendBtn")
    page.locator("dialog.live, .live").first.wait_for(timeout=900_000)  # the speech AI downloads first
    picture("2-agents")
    page.get_by_text("On the timeline now").first.wait_for(timeout=120_000)
    idle(page)
    page.wait_for_timeout(2000)
    print(page.locator("#talk").inner_text())
    chat = newest_chat(data)
    words = [w["word"] for list_ in chat["project"]["words"].values() for w in list_]
    print("heard:", " ".join(words).encode("ascii", "backslashreplace").decode())
    assert len(words) > 8, "the Hindi speech was not heard"
    assert not any("\u0900" <= c <= "\u097f" for w in words for c in w), "captions must be in Roman letters"

    step("The chat")
    say(page, "kaunsa style hai?")
    say(page, "naya text animation daalo")
    assert "New look" in page.locator("#talk").inner_text(), "the new look was not made"
    assert "bold" in say(page, "captions bold karo").lower()
    picture("3-chat")
    page.fill("#wish", "ruko")
    page.click("#sendBtn")
    page.wait_for_timeout(4000)
    page.locator("#stopBtn").click()
    idle(page, 20)
    print("Stop:", page.locator("#status").inner_text())

    step("Speaking to Claude")
    page.wait_for_timeout(500)
    sound = list((OUT / "voice.wav").read_bytes())
    said = page.evaluate("""async (bytes) => { const { hearVoice } = await import(document.querySelector('script[type=module][src]').src.replace('app.js', 'claude.js'));
        return hearVoice(new Blob([new Uint8Array(bytes)]), () => {}); }""", sound)
    print("heard:", said)
    assert "video" in said.lower(), "the voice was not understood"

    step("A clip with only music, in a new chat")
    page.click("#chatsBtn")
    page.click("#newChat")
    page.wait_for_timeout(2500)
    assert "NAMASTE" not in page.locator("#talk").inner_text() and not answers_mine(page), "the new chat must be empty"
    add(page, "music.mp4", team=False, speech=False)
    say(page, "gaane par edit karo")
    asked = max((FAKE / "prompts").glob("*.txt")).read_text(encoding="utf-8")
    beat = [line for line in asked.splitlines() if line.startswith("MUSIC")]
    print(beat)
    assert beat and "120" in beat[0] and "WORDS: none heard" in asked, "Claude was not told the beat"

    step("Like another video")
    assert "Instagram doesn't let apps" in say(page, "aisa banao https://www.instagram.com/reel/abc/"), "a link that can't be read must say so"
    page.locator("#likedBox").evaluate("(box) => { box.open = true; }")
    page.set_input_files("#likedFile", OUT / "hindi.mp4")
    page.get_by_role("button", name="Edit mine like this").click(timeout=60_000)
    page.get_by_text("Like the video you chose").wait_for(timeout=60_000)
    idle(page)
    assert "colours are matched" in page.locator("#talk").inner_text(), "the colours of the liked video were not taken over"
    picture("4-liked")

    step("Back to the first chat")
    open_oldest(page)
    talk = page.locator("#talk").inner_text()
    assert "captions bold karo" in talk and "hindi.mp4" in page.locator("body").inner_text(), "the chat did not come back"
    say(page, "captions bold karo")


def answers_mine(page: Page) -> int:
    return page.locator("#talk .bubble.mine").count()


def open_oldest(page: Page) -> None:
    page.click("#chatsBtn")
    page.wait_for_timeout(1000)
    page.locator("#chats div div button:not(.del)").last.click()
    page.wait_for_timeout(5000)
    idle(page)


def export(page: Page) -> None:
    step("Export")
    page.click("#exportBtn")
    page.locator("#exportDone").wait_for(timeout=180_000)
    kind = page.locator("#downloads a").first.get_attribute("download")
    print(kind, page.locator("#downloads a").first.inner_text())
    picture("4-exported")
    assert kind == "hindi_edited.mp4", "the app must make an MP4"


def save(page: Page) -> None:
    """Windows asks where to save the video; Enter takes what it offers."""
    page.locator("#downloads a").first.click()
    time.sleep(4)
    picture("5-save")
    subprocess.run(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys('{ENTER}')"], check=True)
    for _ in range(30):
        time.sleep(1)
        if found := [f for f in Path.home().glob("*/hindi_edited*.mp4") if f.stat().st_size > 50_000]:
            break
    else:
        raise SystemExit("The exported video was not saved")
    check = "import av, sys; f = av.open(sys.argv[1]); print('saved:', sys.argv[1], [s.codec_context.name for s in f.streams], sum(1 for _ in f.decode(video=0)), 'pictures')"
    subprocess.run([APP / "python.exe", "-c", check, found[0]], cwd=APP, check=True)


# ---------- the program ----------
def start() -> subprocess.Popen:
    # like the icon on the desktop does, but with a port through which Playwright can use the window
    code = "import webview; webview.settings['REMOTE_DEBUGGING_PORT'] = 9333; from ai_video_editor.app import main; main()"
    return subprocess.Popen([APP / "pythonw.exe", "-c", code], cwd=APP, env=ENV)


def window(p, app: subprocess.Popen) -> Page:
    for _ in range(60):
        try:
            browser = p.chromium.connect_over_cdp("http://127.0.0.1:9333")
            break
        except Exception as err:  # noqa: BLE001 - not open yet
            why = err
            time.sleep(1)
    else:
        print("still running:", app.poll() is None, why)
        raise SystemExit("The window did not open")
    context = browser.contexts[0]
    page = context.pages[0] if context.pages else context.wait_for_event("page")
    page.wait_for_url("http://127.0.0.1:8766/**")
    page.on("console", lambda m: m.type in ("error", "warning") and print("page:", m.type, m.text[:300]))
    page.on("pageerror", lambda e: print("page error:", e))
    return page


def close(app: subprocess.Popen) -> None:
    # as the X of the window does
    subprocess.run(["powershell", "-NoProfile", "-Command", f"(Get-Process -Id {app.pid}).CloseMainWindow()"], check=True, capture_output=True)
    try:
        app.wait(20)
    except subprocess.TimeoutExpired:
        raise SystemExit("The window did not close") from None


def first() -> None:
    step("The real installer of Claude Code, as on a computer that doesn't have it")
    real = "from ai_video_editor import brain; brain.signed_in = lambda: True; assert not brain.find_claude(); brain.connect(print); print(brain.find_claude())"
    subprocess.run([APP / "python.exe", "-c", real], cwd=APP, check=True)
    subprocess.run([Path.home() / ".local/bin/claude.exe", "--version"], check=True)

    FAKE.mkdir(exist_ok=True)
    shutil.copy(Path(__file__).with_name("stand_in.py"), FAKE)
    (FAKE / "claude.cmd").write_text(f'@"{sys.executable}" "%~dp0stand_in.py" %*\n')
    app = start()
    try:
        with sync_playwright() as p:
            page = window(p, app)
            step("Connect Claude")
            page.get_by_role("button", name="Connect Claude").first.wait_for()
            time.sleep(3)
            picture("1-first-start")
            page.get_by_role("button", name="Connect Claude").first.click()
            page.locator("#wish").wait_for()
            page.wait_for_function("!document.querySelector('#connectBtn').offsetParent", timeout=60_000)
            use(page, DATA)
            export(page)
            save(page)

        step("A second start only brings the window back")
        second = start()
        assert second.wait(20) == 0 and app.poll() is None
        close(app)
    finally:
        stop(app)


def again() -> None:
    step("Starting the new version over the old one")
    app = start()
    try:
        with sync_playwright() as p:
            page = window(p, app)
            page.locator("#wish").wait_for()
            open_oldest(page)
            assert "captions bold karo" in page.locator("#talk").inner_text(), "the chat did not survive the update"
            say(page, "captions bold karo")
            picture("6-updated")
        close(app)
    finally:
        stop(app)


def stop(app: subprocess.Popen) -> None:
    subprocess.run(["taskkill", "/F", "/T", "/PID", str(app.pid)], capture_output=True)
    print("\nlog.txt:\n" + (DATA / "log.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    again() if sys.argv[2:] == ["again"] else first()
