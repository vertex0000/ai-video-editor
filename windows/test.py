"""Uses the installed app as a person would, with a stand-in for Claude (stand_in.py). See test.ps1.

test.py <folder with the clips> [first]  everything, on a computer that never had the app
test.py <folder with the clips> again    after installing over an older version: starts, and everything is still there
"""

import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

OUT = Path(sys.argv[1]).resolve()
APP = Path(os.environ.get("LOCALAPPDATA", ""), "Programs", "AI Video Editor")
DATA = Path(os.environ.get("LOCALAPPDATA", ""), "AI Video Editor data")
FAKE = OUT / "claude"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==")
PROJECTS = Path.home() / "Videos" / "AI Video Editor" / "Claude Edit"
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
    page.wait_for_function("(n) => document.querySelector('#reviewKeep') || document.querySelectorAll('#talk .bubble:not(.mine)').length > n", arg=before, timeout=seconds * 1000)
    keep(page)
    idle(page, seconds)
    page.wait_for_timeout(1500)  # the chat is kept a moment later
    answer = page.locator("#talk .bubble:not(.mine)").last.inner_text()
    print(f"{text!r} -> {answer!r}")
    return answer


def panel(page: Page, name: str, inside: str) -> None:
    """Open a panel from the Window menu, if it isn't in sight."""
    if not page.locator(inside).is_visible():
        page.click("#windowBtn")
        page.locator(".dock-list button", has_text=re.compile(f"^{name}$")).click()
        page.locator(inside).wait_for()


def menu(page: Page, name: str, item: str) -> None:
    """Choose something from the menu bar."""
    page.locator("#menus button", has_text=re.compile(f"^{name}$")).click()
    page.locator(".dock-list button", has_text=re.compile(f"^{item}$")).click()


def keep(page: Page) -> None:
    """A big edit is shown first; keep it."""
    if page.locator("#reviewKeep").count():
        page.wait_for_function("!document.querySelector('#reviewKeep').disabled")
        page.click("#reviewKeep")
        page.locator("#reviewKeep").wait_for(state="detached")


def new_chat(page: Page) -> None:
    page.click("#chatsBtn")
    page.click("#newChat")
    page.wait_for_timeout(2500)


def add(page: Page, clip: str, team: bool, speech: bool) -> None:
    page.set_input_files("#file", OUT / clip)
    idle(page)
    page.evaluate("([team, speech]) => { autoTeam.checked = team; autoSpeech.checked = speech; }", [team, speech])


def newest_chat(data: Path) -> dict:
    return json.loads(max((data / "chats").glob("*/chat.json"), key=lambda p: p.stat().st_mtime).read_text(encoding="utf-8"))


def holds(path: Path, text: str) -> bool:
    try:
        return path.is_file() and path.stat().st_size < 5_000_000 and text.encode() in path.read_bytes()
    except OSError:  # the window keeps some of its own files locked
        return False


def use(page: Page, data: Path) -> None:
    step("A Hindi clip, with the team of agents")
    add(page, "hindi.mp4", team=True, speech=True)
    page.fill("#wish", "poora edit karo")
    page.click("#sendBtn")
    page.locator("dialog.live, .live").first.wait_for(timeout=900_000)  # the speech AI downloads first
    picture("2-agents")
    page.locator("#reviewKeep").wait_for(timeout=120_000)
    page.click("#reviewBefore")
    page.click("#reviewAfter")
    picture("2-preview")
    keep(page)
    page.get_by_text("On the timeline now").first.wait_for(timeout=60_000)
    idle(page)
    page.wait_for_timeout(2000)
    print(page.locator("#talk").inner_text())
    asked = max((FAKE / "prompts").glob("*.txt")).read_text(encoding="utf-8")
    assert "You are the senior editor who checks" in asked and "finished-1.jpg" in asked, "the reviewer did not get pictures of the finished edit"
    chat = newest_chat(data)
    assert "MEASURED IN THE PICTURE" in asked and "MUSIC IN THE VIDEO" in asked, "Claude was not told what was measured"
    assert "two came at once" in page.locator("#talk").inner_text(), "the check on this computer did not put anything right"
    now = chat["project"]
    shots = [g for g in now["graphics"] if g.get("tpl") == "shot"]
    print("shots:", *(f"{g['design']} {g['start']:.1f}-{g['end']:.1f}" for g in shots))
    assert len(shots) > 2 and shots[0]["big"] and all(abs(a["end"] - b["start"]) < 0.05 for a, b in zip(shots, shots[1:])), "the shots don't follow each other"
    assert all(a["design"] != b["design"] for a, b in zip(shots, shots[1:])), "the same shot comes twice in a row"
    assert (now.get("grade") or {}).get("look") == "colour-cinema", "the video has no colours"
    songs = [g for g in now["graphics"] if g.get("song")]
    assert len(songs) == 1 and songs[0]["sound"].startswith("song-") and songs[0]["duck"] and songs[0]["song"]["from"] >= 0, "there is no song under the voice"
    assert [g for g in shots if g.get("hero")], "the most important moment is not marked"
    panel(page, "Music", "#songNow b")
    first = page.locator("#songNow b").inner_text()
    page.locator("#nextSong").click()
    page.wait_for_function("was => { const b = document.querySelector('#songNow b'); return b && b.textContent !== was; }", arg=first)
    print("songs:", first, "then", page.locator("#songNow b").inner_text())
    page.locator("#undoBtn").click()
    texts = {p: p.read_text(encoding="utf-8") for p in (FAKE / "prompts").glob("*.txt")}
    assert [t for t in texts.values() if "You directed the shots" in t and "shots-1.jpg" in t], "the motion agent did not see its own shots"
    team = [p for p, text in texts.items() if "You are the director" in text or "You are one of a team of agents" in text]
    ends = [p.with_suffix(".done").stat().st_mtime for p in team]
    begun = [int(p.stem) / 1e9 for p in team]
    assert len(team) == 7 and max(begun) < min(ends), f"the agents did not all work at the same time: {len(team)} began within {max(begun) - min(begun):.1f} s, the first was done after {min(ends) - min(begun):.1f} s"
    icons = {g["icon"]: g for g in now["graphics"] if g.get("icon")}
    print("icons:", *icons)
    assert icons and set(icons) <= {"emoji:lion", "logo:instagram", "drawn"} and len(icons.get("drawn", {"draw": [1]})["draw"]) == 1, "the icons are not as they should be"
    assert all(g.get("soft") for g in icons.values()) and now["trSound"] == "", "the premium feel did not reach the edit"
    assert now["style"].startswith("made-") and now["madeStyle"]["name"] == "Test label", "the captions did not get their own style"
    assert [g for g in now["graphics"] if g.get("made") and g["made"]["label"] == "puff"], "the new sound is missing"
    made = [g["recipe"]["items"] for g in now["graphics"] if g.get("tpl") == "design"]
    assert len(made) == 1 and [o["type"] for o in made[0]] == ["box", "picture", "cursor"] and made[0][0]["keys"]["w"][-1]["v"] == 0.7, "the scene that Claude designed is not as it should be"
    assert [g for g in now["graphics"] if g.get("sound") == "click"], "the click inside the designed scene makes no sound"
    solid = [g for g in now["graphics"] if g.get("tpl") == "text3d"]
    assert len(solid) == 1 and solid[0]["material"] == "metal" and not [g for g in now["graphics"] if g.get("text") == "Not mine"], "the 3D agent's scene is not as it should be"
    deep = [g for g in shots if g.get("cam3d")]
    assert len(deep) == 1 and deep[0]["cam3d"] == "push", "the 3D camera did not reach its shot"
    print("3D camera:", deep[0]["design"], "depth found" if deep[0].get("depth") else "nothing stands out, or no AI for it here")
    assert [c for c in now["clips"] if (c.get("slow") or {}).get("rate") == 0.5], "the slow motion is missing"
    assert sum(w.get("who") == 2 for list_ in now["words"].values() for w in list_) == 2, "the second speaker is missing"
    long, clips = lambda p: sum(c["e"] - c["s"] for c in p["clips"]), len(now["clips"])
    page.click("#hookBtn")
    page.wait_for_timeout(2500)
    other = newest_chat(data)["project"]
    assert other["clips"][0].get("hook") and long(other) > long(now) + 1.4 and len(other["clips"]) == clips + 1, "the second opening is missing"
    page.click("#hookBtn")
    page.wait_for_timeout(2500)
    back = newest_chat(data)["project"]
    assert abs(long(back) - long(now)) < 0.01 and len(back["graphics"]) == len(now["graphics"]), "the first opening did not come back"
    page.click("#goodBtn")
    page.wait_for_timeout(500)
    assert not page.locator("#goodBtn").is_visible(), "the edit can still be judged"
    liked = [json.loads(p.read_text(encoding="utf-8"))[-1] for p in data.parent.rglob("edits-made.json")]
    print("remembered as liked:", [m.get("liked") for m in liked])
    assert now["zoom"] == 1, "the picture still zooms with every other caption"
    words = [w["word"] for list_ in chat["project"]["words"].values() for w in list_]
    print("heard:", " ".join(words).encode("ascii", "backslashreplace").decode())
    assert len(words) > 8, "the Hindi speech was not heard"
    assert not any("\u0900" <= c <= "\u097f" for w in words for c in w), "captions must be in Roman letters"

    step("The chat")
    say(page, "kaunsa style hai?")
    say(page, "naya text animation daalo")
    assert "New look" in page.locator("#talk").inner_text(), "the new look was not made"
    asked = lambda: {p.name: p.read_text(encoding="utf-8") for p in (FAKE / "prompts").glob("*.txt")}  # noqa: E731
    before = asked()
    assert "bold" in say(page, "captions bold karo").lower()
    new = [text for name, text in asked().items() if name not in before]
    assert len(new) == 1 and "You look after the captions" in new[0], "a small change is for one agent, in one request"
    before = asked()
    say(page, "captions bold karo aur ek title bhi daalo")
    new = [text for name, text in asked().items() if name not in before]
    assert len(new) == 3 and sum("The edit is there already" in text for text in new) == 2, "the director must give the work to two agents"
    now = newest_chat(data)["project"]
    assert now["style"] == "bold" and [g for g in now["graphics"] if g.get("tpl") == "reveal"], "the work of the two agents is not in the edit"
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

    step("Layers: several at once, and back")
    page.keyboard.press("Escape")
    page.locator("#timeFoot").click(position={"x": 5, "y": 5})  # so that the keys go to the timeline
    page.keyboard.press("Control+a")
    layers, rows = page.locator(".heads .row.hot").count(), page.locator(".heads .row").count()
    print(layers, "of", rows, "layers selected")
    assert layers == rows > 1, "Select All did not select every layer"
    page.keyboard.press("Escape")
    clips = page.locator("#vidHeads .row")
    before = clips.count()
    clips.nth(0).locator(".a-name").click()
    clips.nth(1).locator(".a-name").click(modifiers=["Control"])
    assert page.locator("#vidHeads .row.hot").count() == 2, "Ctrl and a click did not add the second clip"
    page.keyboard.press("Control+d")
    assert clips.count() == before + 2, "two clips were not duplicated together"
    page.keyboard.press("Control+z")
    assert clips.count() == before, "undo did not take both back"
    page.keyboard.press("Escape")
    picture("3-layers")

    step("The project folder")
    project = PROJECTS / "hindi"
    assert (project / "Raw" / "hindi.mp4").stat().st_size == (OUT / "hindi.mp4").stat().st_size, "the video is not in Raw"
    assert all((project / part).is_dir() for part in ("Ref", "B-Roll", "Export"))
    shutil.copy(OUT / "music.mp4", project / "B-Roll" / "my clip.mp4")
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.get_by_text("From your project folder: new B-Roll").wait_for(timeout=30_000)
    idle(page)
    page.wait_for_timeout(3000)
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_timeout(1500)
    assert page.get_by_text("From your project folder").count() == 1 and len(list((project / "B-Roll").iterdir())) == 1, "a clip came in twice"
    picture("3-project")

    step("Taking the noise out")
    size = "[...document.querySelectorAll('#view')].map((c) => `${c.width}x${c.height}`)[0]"
    before = page.evaluate(size)
    # something changes just while the clean video takes the other's place and has no size yet
    page.evaluate("""() => { const v = document.querySelector('#sources video'), load = v.load;
        v.load = () => { load.call(v); delete v.load; document.querySelector('#aspect').dispatchEvent(new Event('input', { bubbles: true })); }; }""")
    page.click("#cleanBtn")
    page.locator("#cleanBtn", has_text="Bring the noise back").wait_for(timeout=120_000)
    page.wait_for_timeout(500)
    assert page.evaluate(size) == before != "2x2", f"the picture went from {before} to {page.evaluate(size)}"
    page.wait_for_timeout(2500)
    kept = [p for p in (data / "chats").glob("*/files/*-clean") if p.stat().st_size > 50_000]
    assert kept, "the clean video was not made"
    page.click("#cleanBtn")
    page.locator("#cleanBtn", has_text="Take the noise out").wait_for()

    step("A clip with only music, in a new chat, with a skill of the user's own")
    new_chat(page)
    panel(page, "Skills", "#skillsBox")
    assert page.get_by_role("button", name="Shot ideas").count() == 1, "the ready skill is missing"
    page.set_input_files("#skillFile", {"name": "SKILL.md", "mimeType": "text/markdown", "buffer": "---\nname: Mera reel style\ndescription: tez\n---\nHar beat par cut. PEELE captions.".encode()})
    page.set_input_files("#skillPictures", {"name": "look.png", "mimeType": "image/png", "buffer": PNG})
    picture("3-skill")
    page.locator(".skill-form button", has_text="Save").click()
    page.get_by_text("Saved. Claude takes it when it fits").wait_for()
    page.locator("#skillsBox summary", has_text="automatic").wait_for()
    assert "NAMASTE" not in page.locator("#talk").inner_text() and not answers_mine(page), "the new chat must be empty"
    add(page, "music.mp4", team=False, speech=False)
    say(page, "gaane par edit karo")
    asked = max((FAKE / "prompts").glob("*.txt")).read_text(encoding="utf-8")
    beat = [line for line in asked.splitlines() if line.startswith("MUSIC: a steady beat")]
    print(beat)
    assert beat and "120" in beat[0] and "WORDS: none heard" in asked, "Claude was not told the beat"
    assert "Mera reel style. tez (file s" in asked and "ready-shot-ideas.md" in asked, "Claude was not offered the skills"
    assert "PEELE" not in asked, "a skill that isn't chosen must not cost anything"
    page.get_by_text('I followed the skill "Shot ideas"').wait_for()
    panel(page, "Skills", "#skillsBox")
    page.locator(".skills .pick", has_text="Mera reel style").click()
    page.get_by_text("Skill: Mera reel style").wait_for()
    say(page, "captions bold karo")
    asked = max((FAKE / "prompts").glob("*.txt")).read_text(encoding="utf-8")
    assert "PEELE captions" in asked and "skill-1.jpg" in asked and "description:" not in asked, "Claude was not given the chosen skill"

    step("A motion graphic opens with its layers, for new text and another speed")
    page.evaluate("document.querySelector('#templates [data-tpl=phone]').click()")
    page.locator("#gfxHeads .row", has_text="Customer").locator(".a-name").dblclick()
    page.locator(".comp-open", has_text="Customer").wait_for()
    page.locator("#props label", has_text="Speed").locator("input").fill("2")
    page.locator("#gfxHeads .row", has_text="Customer").locator(".a-name").click()
    page.locator("#props input[type=text]").first.fill("Ravi")
    page.locator("#gfxHeads .row", has_text="Ravi").wait_for()
    picture("2-motion-open")
    page.click(".comp-open .dock-x")
    page.locator("#gfxHeads .row", has_text="Ravi").wait_for()

    step("Keyframes: a stopwatch, two values, and U shows only them")
    page.locator("#gfxHeads .row", has_text="Ravi").locator(".fold").click()
    opacity = page.locator("#gfxHeads .number", has_text="Opacity")
    opacity.locator(".watch").click()
    assert page.locator(".key").count() == 1, "the stopwatch made no keyframe"
    page.evaluate("document.activeElement.blur()")
    for _ in range(10):
        page.keyboard.press("ArrowRight")
    opacity.locator(".val").click()
    page.keyboard.type("40")
    page.keyboard.press("Enter")
    page.wait_for_function("document.querySelectorAll('.key').length === 2")
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("u")
    assert page.locator("#gfxHeads .number", has_text="Rotation").count() == 0 and opacity.count() == 1, "U must show only what has keyframes"
    page.keyboard.press("u")

    step("A template, free clips without a key, and Shorts")
    new_chat(page)
    add(page, "talk.mp4", team=False, speech=True)
    assert "Without a key" in page.locator("#clipKeyState").text_content() and page.locator("#autoClips").is_checked()
    menu(page, "Composition", "Reel")
    page.locator("#reviewKeep").wait_for(timeout=300_000)
    keep(page)
    page.get_by_text("On the timeline now").first.wait_for(timeout=60_000)
    idle(page)
    print(page.locator("#facts").inner_text().replace("\n", " "))

    step("Only captions, cuts and transitions, and another design each time")
    page.evaluate("autoTeam.checked = true")
    designs = []
    for _ in range(2):
        asked = len(list((FAKE / "prompts").glob("*.txt")))
        menu(page, "Composition", "Only captions, cuts & transitions")
        page.locator("#reviewKeep").wait_for(timeout=120_000)
        keep(page)
        idle(page)
        assert len(list((FAKE / "prompts").glob("*.txt"))) == asked + 3, "it must take three requests"
        assert re.search(r"(?<!\d)0 graphics", page.locator("#facts").inner_text().replace("\n", " ")), page.locator("#facts").inner_text()
        designs.append(page.locator("#styles .on").get_attribute("data-style"))
    print(designs)
    assert designs[0] != designs[1], "two edits of one video look the same"
    made = json.loads((data / "edits-made.json").read_text(encoding="utf-8"))
    assert all(made[-1][k] != made[-2][k] for k in ("caption", "opening", "rhythm", "transition")), made[-2:]
    picture("3-captions-only")
    page.evaluate("autoTeam.checked = false")

    menu(page, "Composition", "Many Shorts…")
    page.click("#shortsMake")
    page.locator("[data-short='1']").wait_for(timeout=60_000)
    idle(page)
    page.click("[data-short='1']")
    idle(page)
    picture("3-shorts")
    page.click("#shortsAll")
    page.locator("#exportDone").wait_for(timeout=180_000)
    files = page.locator("#downloads a").evaluate_all("(all) => all.map((a) => a.download + ' ' + a.textContent)")
    print(files)
    assert sum(".mp4" in f for f in files) == 2, "both Shorts must be there as MP4"
    page.locator("#resultNote", has_text="Saved: ").wait_for(timeout=30_000)
    assert len(list((PROJECTS / "talk" / "Export").glob("*.mp4"))) == 2, "the Shorts are not in the project folder"
    page.click("#exportClose")
    page.wait_for_timeout(1500)

    step("Photos from the web: an own search, and one that Claude asks for")
    secret = "testkey-1234567890"
    page.evaluate("(k) => fetch('/api/sites/keys', { method: 'POST', headers: { 'X-Editor': '1' }, body: JSON.stringify({ PEXELS_API_KEY: k, PIXABAY_API_KEY: k, UNSPLASH_ACCESS_KEY: k }) }).then((r) => r.text())", secret)
    new_chat(page)
    if not page.locator("#rollBox").is_visible():
        menu(page, "Window", "B-Roll")
    add(page, "music.mp4", team=False, speech=False)
    page.fill("#siteWords", "mango")
    page.press("#siteWords", "Enter")
    page.wait_for_function("document.querySelectorAll('#sitePhotos button').length === 4")
    idle(page)
    assert "Pixabay" in page.locator("#status").inner_text(), "a site that fails has to be named"
    assert "Photo by Ravi on Unsplash" in page.locator("#sitePhotos").inner_text(), "the photographer is not named"
    picture("3-photos")
    page.locator("#sitePhotos > div", has_text="Ravi").locator("button").click()
    page.wait_for_function("(() => { const c = document.querySelector('#view'), p = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return p[0] > 240 && Math.abs(p[1] - 120) < 12 && p[2] < 15; })()")
    idle(page)
    assert any(p.startswith("/told") for p in Sites.asked), "Unsplash was not told that its photo is used"
    before = len(Sites.asked)
    say(page, "ek photo dikhao")
    idle(page)
    page.wait_for_timeout(2000)
    graphics = newest_chat(data)["project"]["graphics"]
    assert [g for g in graphics if str(g.get("roll")).startswith("pexels-") and g["page"].startswith("https://www.pexels.com")], "Claude's photo is not on the timeline"
    assert not any(p.startswith("/unsplash") for p in Sites.asked[before:]), "Unsplash may only be asked by a person"
    assert not [p for p in data.rglob("*") if holds(p, secret)], "a key was written to a file"

    clips_and_layers(page, data)

    step("Google Gemini, in a chat of its own")
    new_chat(page)
    page.click("#chatSettings")
    page.select_option("#aiList", "gemini")
    page.fill("#geminiKey", "not-a-real-key")
    page.get_by_role("button", name="Connect Gemini").click()
    page.get_by_role("button", name="Remove the Gemini key").wait_for()
    add(page, "music.mp4", team=True, speech=False)
    say(page, "gaane par edit karo")
    assert "Gemini made this" in page.locator("#talk").inner_text(), "the edit is not from Gemini"
    page.get_by_role("button", name="Remove the Gemini key").click()
    page.locator("#geminiKey").wait_for()
    page.select_option("#aiList", "claude")

    step("Like another video")
    new_chat(page)
    add(page, "music.mp4", team=False, speech=False)
    assert "Instagram doesn't let apps" in say(page, "aisa banao https://www.instagram.com/reel/abc/"), "a link that can't be read must say so"
    idle(page)
    page.wait_for_timeout(2500)
    newest = max(PROJECTS.glob("music*"), key=lambda p: p.stat().st_ctime)
    shutil.copy(OUT / "hindi.mp4", newest / "Ref" / "reel.mp4")
    menu(page, "Composition", "The Way It Thinks Is Best")
    page.locator("#reviewKeep").wait_for(timeout=60_000)
    keep(page)
    page.get_by_text("Like the video you chose").wait_for(timeout=60_000)
    idle(page)
    assert "colours are matched" in page.locator("#talk").inner_text(), "the colours of the liked video were not taken over"
    picture("4-liked")

    step("Back to the first chat")
    open_first(page)
    talk = page.locator("#talk").inner_text()
    assert "captions bold karo" in talk and "hindi.mp4" in page.locator("body").inner_text(), "the chat did not come back"
    say(page, "captions bold karo")


def clips_and_layers(page: Page, data: Path) -> None:
    """Clips from Pixabay lie under whole shots, a wrong one goes when the motion agent sees it, and a shot opens as layers."""
    step("Clips for what is said, and the layers of a shot")
    page.evaluate("fetch('/api/sites/keys', { method: 'POST', headers: { 'X-Editor': '1' }, body: JSON.stringify({ PIXABAY_API_KEY: 'testkey-1234567890' }) }).then((r) => r.text())")
    new_chat(page)
    add(page, "hindi.mp4", team=True, speech=True)
    page.evaluate("autoClips.checked = true")
    page.fill("#wish", "asli clips ke saath edit karo")
    page.click("#sendBtn")
    page.locator("#reviewKeep").wait_for(timeout=300_000)
    keep(page)
    page.get_by_text("On the timeline now").first.wait_for(timeout=60_000)
    idle(page)
    page.wait_for_timeout(2000)
    graphics = lambda: newest_chat(data)["project"]["graphics"]  # noqa: E731
    now = graphics()
    shots, rolls = [g for g in now if g.get("tpl") == "shot"], [g for g in now if g.get("roll")]
    print("shots:", *(f"{g['design']} {g['start']:.2f}-{g['end']:.2f}" for g in shots), "clips:", *(f"{g['text']} {g['start']:.2f}-{g['end']:.2f}" for g in rolls))
    seen = [t for p in (FAKE / "prompts").glob("*.txt") if "You directed the shots" in (t := p.read_text(encoding="utf-8")) and "clip 2: " in t]
    assert seen and "searched for: wrong thing" in seen[-1], "the motion agent was not told which clips were found"
    assert [g["text"] for g in rolls] == ["busy street"] and rolls[0]["roll"].startswith("stock-pixabay-") and rolls[0]["page"].startswith("https://pixabay.com/"), "the right clip has to stay and the wrong one has to go"
    assert any(abs(g["start"] - rolls[0]["start"]) < 0.05 for g in shots), "the clip does not begin with a shot"
    assert rolls[0]["way"] == "words" and rolls[0]["thing"] == [0.5, 0.82], "the words are not set into the clip"
    assert all(g["room"] == "real" for g in shots) and [o for o in shots[0].get("layers", []) if o["type"] == "ring"], "the ring is not in the first shot"
    picture("3-clips")

    page.locator("#gfxHeads .row", has=page.locator(".a-name")).filter(has_text=re.compile("Full picture")).last.locator(".a-name").dblclick()
    page.locator(".comp-open").wait_for()
    names = page.locator("#gfxHeads .row .a-name, #vidHeads .row .a-name").all_inner_texts()
    print("layers:", names)
    assert {"Ring", "Person", "Background"} < set(names), "the layers of the shot are missing"
    page.locator("#gfxHeads .row .a-name").nth(names.index("Person") - 1).click()
    page.get_by_role("button", name="Split into single words").click()
    page.wait_for_function("(n) => document.querySelectorAll('#gfxHeads .row .a-name, #vidHeads .row .a-name').length > n", arg=len(names))
    page.locator("#gfxHeads .row .a-name").nth(names.index("Person")).click()  # the last of the new words
    slide = page.locator("#props label", has_text="Up and down").locator("input").first
    slide.evaluate("(i) => { i.value = -0.3; for (const e of ['input', 'change']) i.dispatchEvent(new Event(e, { bubbles: true })); }")
    page.wait_for_timeout(2000)
    layers = next(g for g in graphics() if g.get("tpl") == "shot")["layers"]
    assert [o["y"] for o in layers if o["type"] == "words"].count(-0.3) == 1, "only the chosen word may move"
    picture("3-shot-open")
    page.click(".comp-open .dock-x")


def after_effects() -> None:
    """What the panel in After Effects asks the app for. After Effects itself is not here."""
    step("The After Effects panel")
    where = json.loads((DATA / "panel.json").read_text(encoding="utf-8"))

    def ask(what: str, body: dict, key: str = where["key"]) -> dict:
        with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{where['port']}/api/panel/{what}?key={key}", json.dumps(body).encode(), {"Content-Type": "text/plain"}), timeout=60) as got:
            return json.load(got)

    def finish(job: dict) -> dict:
        for _ in range(300):
            now = ask("job", job)
            assert not now["error"], now["error"]
            if now["result"]:
                return now["result"]
            time.sleep(1)
        raise SystemExit("The panel got no answer")

    try:
        ask("hello", {}, "wrong")
        raise SystemExit("The app answered without the key")
    except urllib.error.HTTPError as err:
        assert err.code == 403
    assert ask("hello", {})["claude"]
    reel = finish(ask("study", {"file": str(OUT / "music.mp4")}))
    clip = OUT / "talk.mp4"
    made = finish(ask("make", {"wish": "ek title", "W": 1080, "H": 1920, "video": {"file": str(clip), "from": 0, "to": 12}, "pictures": [], "reference": reel["id"]}))
    print(made["plan"]["reply"], len(made["words"]), "words,", len(made["plan"]["cuts"]), "pauses")
    assert len(made["words"]) > 20 and made["plan"]["scenes"][0]["text"] == "Namaste"
    asked = max((FAKE / "prompts").glob("*.txt")).read_text(encoding="utf-8")
    assert "THE REFERENCE" in asked and "liked-1.jpg" in asked, "Claude was not shown the reel"


def answers_mine(page: Page) -> int:
    return page.locator("#talk .bubble.mine").count()


def open_first(page: Page) -> None:
    page.click("#chatsBtn")
    page.wait_for_timeout(1000)
    page.locator("#chats div div button:not(.del)", has_text="poora edit karo").click()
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
    page.locator("#resultNote", has_text="Saved: ").wait_for(timeout=30_000)
    print(page.locator("#resultNote").inner_text())
    proof = list((PROJECTS / "hindi" / "Export").glob("*music-licence*.txt"))
    print("licence of the music:", proof and proof[0].read_text(encoding="utf-8").splitlines()[:3])
    made = list((PROJECTS / "hindi" / "Export").glob("hindi_edited*.mp4"))
    assert made and made[0].stat().st_size > 50_000, "the video is not in the project folder"


def save(page: Page) -> None:
    """Windows asks where to save the video; Enter takes what it offers."""
    # Playwright takes downloads for itself; the person's own click doesn't have that
    page.context.browser.new_browser_cdp_session().send("Browser.setDownloadBehavior", {"behavior": "default"})
    began = time.time()
    page.locator("#downloads a").first.click()
    time.sleep(4)
    picture("5-save")
    keys = "$s = New-Object -ComObject WScript.Shell; Get-Process | Where-Object MainWindowTitle | ForEach-Object { $_.ProcessName + ': ' + $_.MainWindowTitle }; 'Save As in front: ' + $s.AppActivate('Save As'); Start-Sleep 1; $s.SendKeys('{ENTER}')"
    subprocess.run(["powershell", "-NoProfile", "-Command", keys], check=True)
    for _ in range(30):
        time.sleep(1)
        if found := [f for f in Path.home().glob("*/hindi_edited*.mp4") if f.stat().st_size > 50_000]:
            break
    else:
        picture("5-not-saved")
        print("new files:", [str(f) for f in Path.home().glob("*/*") if f.is_file() and f.stat().st_mtime > began])
        raise SystemExit("The exported video was not saved")
    check = "import av, sys; f = av.open(sys.argv[1]); print('saved:', sys.argv[1], [s.codec_context.name for s in f.streams], sum(1 for _ in f.decode(video=0)), 'pictures')"
    subprocess.run([APP / "python.exe", "-c", check, found[0]], cwd=APP, check=True)


class Google(BaseHTTPRequestHandler):
    """A stand-in for Google, which needs a real key."""

    def answer(self, what: dict) -> None:
        body = json.dumps(what).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        self.answer({})

    def do_POST(self) -> None:  # noqa: N802
        sent = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert any("inline_data" in part for part in sent["contents"][0]["parts"]), "Gemini got no pictures"
        self.answer({"candidates": [{"content": {"parts": [{"text": json.dumps({"about": "Gemini made this", "look": {"style": "clean"}, "sounds": [{"at": 2, "sound": "boom"}]})}]}}]})

    def log_message(self, *_) -> None:
        pass


def google() -> str:
    server = HTTPServer(("127.0.0.1", 0), Google)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}/models"


class Sites(BaseHTTPRequestHandler):
    """Takes the place of Pexels, Pixabay and Unsplash. Pixabay fails for photos, which must not stop the others."""

    asked: list = []

    def log_message(self, *args):
        pass

    def do_GET(self):
        self.asked.append(self.path)
        here, body, kind = f"http://127.0.0.1:{self.server.server_port}", b"{}", "application/json"
        if self.path.startswith("/pexels"):
            body = json.dumps({"photos": [{"id": n, "photographer": "Asha", "photographer_url": "https://www.pexels.com/@asha", "url": f"https://www.pexels.com/photo/{n}/", "src": {"medium": f"{here}/picture", "large2x": f"{here}/picture"}} for n in (11, 12, 13)]}).encode()
        elif self.path.startswith("/pixabay/videos/"):
            n = 21 if "street" in self.path else 22
            body = json.dumps({"hits": [{"id": n, "pageURL": f"https://pixabay.com/videos/id-{n}/", "duration": 12, "user": "Meera", "videos": {"large": {"url": "", "width": 0, "height": 0}, "medium": {"url": f"{here}/clip.mp4", "width": 1280, "height": 720}}}]}).encode()
        elif self.path == "/clip.mp4":
            body, kind = (OUT / "music.mp4").read_bytes(), "video/mp4"
        elif self.path.startswith("/unsplash"):
            body = json.dumps({"results": [{"id": "a_B-1", "user": {"name": "Ravi", "links": {"html": "https://unsplash.com/@ravi"}}, "links": {"html": "https://unsplash.com/photos/a", "download_location": f"{here}/told"}, "urls": {"small": f"{here}/picture", "raw": f"{here}/picture?i=1"}}]}).encode()
        elif self.path.startswith("/picture"):
            from PIL import Image

            file = io.BytesIO()
            Image.new("RGB", (1200, 800), (255, 120, 0)).save(file, "JPEG")
            body, kind = file.getvalue(), "image/jpeg"
        self.send_response(400 if self.path.startswith("/pixabay") and "/videos/" not in self.path else 200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def sites() -> dict:
    """What photo_sites.py needs to ask our own server instead."""
    server = HTTPServer(("127.0.0.1", 0), Sites)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    here = f"http://127.0.0.1:{server.server_port}"
    return {"API": {s: f"{here}/{s}" for s in ("pexels", "pixabay", "unsplash")}, "PLACES": {s: (here,) for s in ("pexels", "pixabay", "unsplash")}, "TOLD": here}


# ---------- the program ----------
# other AI programs start our MCP server from the settings that the app writes for them
SILENT = r'''import pathlib, sys, wave
from ai_video_editor.plan import check, mend
from ai_video_editor.transcribe import transcribe
out = pathlib.Path(sys.argv[1])
with wave.open(str(out / "silent.wav"), "wb") as w:
    w.setnchannels(1), w.setsampwidth(2), w.setframerate(16000), w.writeframes(bytes(16000 * 2 * 8))
for name in ("silent.wav", "mute.mp4"):  # a silent sound track, and none at all
    assert transcribe(str(out / name))["words"] == [], name
test = lambda p: check(p, [{"word": "you", "start": 0.0, "end": 0.4}], 20.0)
plan = {"about": "a chair", "look": {"style": "bold"}, "camera": [{"words": [16.5, 19.5], "move": "push"}, {"words": [2.0, 1.0], "move": "push"}]}
print("left out of the plan:", mend(plan, test), "kept:", plan["camera"], "->", test(plan)["camera"])
assert [round(c["start"], 1) for c in test(plan)["camera"]] == [16.5]
'''
MCP = r'''import json, pathlib, subprocess, sys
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


def start() -> subprocess.Popen:
    # like the icon on the desktop does, but with a port through which Playwright can use the window
    code = f"import webview; webview.settings['REMOTE_DEBUGGING_PORT'] = 9333; from ai_video_editor import gemini; gemini.URL = {google()!r}; from ai_video_editor import photo_sites; vars(photo_sites).update({sites()!r}); from ai_video_editor.app import main; main()"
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
    # and with what npm leaves behind when its download didn't run: a text file named claude.exe
    npm = OUT / "npm"
    stub = npm / "node_modules/@anthropic-ai/claude-code/bin/claude.exe"
    stub.parent.mkdir(parents=True, exist_ok=True)
    stub.write_text('echo "Error: claude native binary not installed." >&2\n')
    (npm / "claude.cmd").write_text('@"%~dp0node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe" %*\n')
    real = "import shutil; from ai_video_editor import brain; assert shutil.which('claude'); assert not brain.signed_in(); brain.signed_in = lambda: True; assert not brain.find_claude(); brain.connect(print); print(brain.find_claude()); assert '.local' in brain.find_claude()"
    subprocess.run([APP / "python.exe", "-c", real], cwd=APP, check=True, env={**os.environ, "PATH": f"{npm}{os.pathsep}{os.environ['PATH']}"})
    subprocess.run([Path.home() / ".local/bin/claude.exe", "--version"], check=True)

    step("Our MCP server, for other AI programs")
    step("A clip without speech")
    subprocess.run([APP / "python.exe", "-c", SILENT, OUT], cwd=APP, check=True, timeout=300)
    subprocess.run([APP / "python.exe", "-c", MCP, OUT / "mcp_config.json"], cwd=APP, check=True, timeout=120)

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
            after_effects()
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
            open_first(page)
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
