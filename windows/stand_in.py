"""Takes the place of Claude Code in the test, where nobody is signed in: the same way of answering, with fixed answers."""

import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
if sys.argv[1:3] == ["auth", "login"]:
    (HERE / "signed-in").touch()
if sys.argv[1] == "auth":
    sys.exit(not (HERE / "signed-in").exists())

for pipe in (sys.stdin, sys.stdout):
    pipe.reconfigure(encoding="utf-8")
prompt = sys.stdin.read()
asked = HERE / "prompts"
asked.mkdir(exist_ok=True)
began = time.time_ns()
while True:  # Windows' clock moves in steps, so two agents can begin at the same time
    mine = asked / f"{began}.txt"
    try:
        with mine.open("x", encoding="utf-8") as file:
            file.write(prompt)
        break
    except FileExistsError:
        began += 1



def all_there():
    """Wait until the whole team has started, however slowly this computer starts programs. If they come one by one, it gives up."""
    until = time.time() + 20
    while time.time() < until and sum("You are the director" in t or "You are one of a team of agents" in t for t in (p.read_text(encoding="utf-8", errors="ignore") for p in asked.glob("*.txt"))) < 7:
        time.sleep(0.2)


wish = prompt.rsplit("The user says:", 1)[-1][:300] if "The user says:" in prompt else ""
plan = {"about": "A short test", "look": {"style": "clean"}, "cuts": [{"start": 0.5, "end": 1, "why": "pause"}], "sounds": [{"at": 2, "sound": "boom"}]}
if "You are the motion designer" in prompt:
    answer = {"reply": "Ek chhota title banaya.", "idea": "A test", "look": {"style": "pop"}, "scenes": [{"tpl": "title", "text": "Namaste", "start": 0, "end": 2}, {"tpl": "cta", "text": "Follow karo", "button": "Follow", "start": 2, "end": 5}]}
elif "There is no picture this time" in prompt:
    answer = {"kind": "text", "name": "Blue jump", "by": "letters", "ease": "back", "dur": 0.5, "each": 0.05, "from": {"y": 1, "opacity": 0}}
elif "You cut Shorts out of a long video" in prompt:
    answer = {"about": "Two good moments", "look": {"style": "bold"}, "shorts": [{"title": "The first half", "why": "It opens strong", "words": [0, 19]}, {"title": "The second half", "why": "It ends well", "words": [20, 39]}]}
elif "This is a chat about the edit" in prompt and "and you talk with the user" in prompt:  # the director in the chat gives the work away
    answer = {"reply": "Abhi clean style laga hai."} if "kaunsa" in wish else \
        {"reply": "Naya text animation bana diya, 1 second par.", "looks": [{"kind": "text", "make": "letters jump in", "start": 1, "end": 3, "text": "NAMASTE", "color": "#3399ff"}]} if "naya" in wish else \
        {"reply": "Captions bold hain aur title aa gaya.", "agents": {"Captions": "Make the captions bold", "Motion": "Add a title at 3 s"}}
elif "The edit is there already" in prompt:
    answer = {"note": "Captions ab bold hain.", "look": {"style": "bold"}, "caption": {}} if "You look after the captions" in prompt else \
        {"note": "Title laga diya.", "scenes": [{"tpl": "reveal", "text": "Namaste dosto", "start": 2.6, "end": 4}, *([{"same": 0}] if "Test scene" in prompt else [])]} if "You direct the shots" in prompt else {"note": "Ho gaya."}
elif "ONLY captions, cuts and transitions" in prompt and "You are the director" in prompt:
    answer = {"about": "Only captions", "look": {"style": prompt.split('look.style is \\"', 1)[1].split("\\", 1)[0], "music": "calm"}, "camera": [], "shots": [{"start": 0, "end": 5, "seen": "a test picture"}]}
elif "You are the director" in prompt:
    answer = {"about": "A team test", "look": {"style": "clean", "feel": "premium", "highlight": "#7a4dff", "grade": "cinema", "music": "calm"}, "camera": [{"start": 0, "end": 30, "move": "in"}], "hook": {"start": 5, "end": 6.6}, "shots": [{"start": 0, "end": 5, "seen": "a test picture", "pace": "fast"}, {"start": 5, "end": 9, "seen": "the result", "pace": "slow", "hero": True}]}
    all_there()
    time.sleep(1)  # the others must not wait for it
elif "ONLY captions, cuts and transitions" in prompt and "You are one of a team of agents" in prompt:
    answer = {"note": "Done", **({"cuts": plan["cuts"]} if "You make the cuts" in prompt else {"key": [0, 3]}), "scenes": [{"tpl": "title", "text": "Not wanted", "start": 1, "end": 3}]}
elif "asli clips" in wish and "You are one of a team of agents" in prompt:  # only shots, with clips under them
    answer = {"note": "Done", **({"beats": [{"words": [0, 2], "design": "full", "big": [0, 1], "marks": [{"type": "ring", "word": 1, "at": [0.3, 0.4]}]}, {"words": [3, 5], "design": "behind", "big": [4, 4]}, {"words": [6, 8], "design": "full", "big": [7, 7]}]} if "You direct the shots" in prompt else {}),
              **({"broll": [{"search": "busy street", "words": [3, 5]}, {"search": "wrong thing", "words": [6, 7]}]} if "You choose the pictures" in prompt and '"search" finds a free stock clip' in prompt else {})}
elif "You are one of a team of agents" in prompt:
    answer = {"note": "Done", **({"cuts": plan["cuts"], "slow": [{"start": 6.6, "end": 8.4, "rate": 0.5}]} if "You make the cuts" in prompt else {}),
              **({"key": [0, 3], "speakers": [{"words": [6, 7], "who": 2}], "caption": {"name": "Test label", "maxWords": 3, "arrange": "keyline", "text": {"font": "serif", "size": 0.08, "color": "#ffffff"}, "key": {"size": 0.16, "color": "#ffcc00"}, "enter": "rise"}} if "You look after the captions" in prompt else {}),
              **({"beats": [{"words": [0, 2], "design": "full", "big": [0, 1]}, {"words": [3, 5], "design": "stack", "big": [4, 4]}], "scenes": [{"tpl": "design", "name": "Test scene", "start": 5.7, "end": 8.2, "items": [
                  {"type": "box", "w": 0.4, "h": 0.2, "enter": "blur", "to": [{"at": 0.8, "w": 0.7}]}, {"type": "picture", "icon": "📦", "size": 0.1, "at": 0.6, "enter": "pop"},
                  {"type": "path", "d": "<script>"}, {"type": "cursor", "at": 0.2, "clicks": [1.2]}]}]} if "You direct the shots" in prompt else {}),
              **({"cam3d": [{"start": 2.5, "end": 6, "move": "push"}], "scenes": [{"tpl": "text3d", "text": "Namaste", "material": "metal", "start": 4, "end": 5.4}, {"tpl": "reveal", "text": "Not mine", "start": 2, "end": 3}]} if "You are the 3D artist" in prompt else {}),
              **({"icons": [{"icon": "🦁", "text": "Lion", "start": 1.2, "end": 2.4}, {"icon": "instagram", "start": 3, "end": 4}, {"text": "Sign", "start": 4.4, "end": 5, "draw": [{"d": "M10 90 L50 10 L90 90 Z", "fill": "#ff8800"}, {"d": "<script>", "fill": "#ff0000"}]}]} if "You choose the pictures" in prompt else {}),
              **({"new_sounds": [{"name": "puff", "layers": [{"type": "noise", "from": 300, "to": 900, "len": 0.3}]}], "kit": {"icons": "puff"}, "sounds": [{"at": 2, "sound": "pop"}, {"at": 2.1, "sound": "ding"}]} if "You make the sound" in prompt else {})}
    all_there()
elif "You directed the shots" in prompt:
    answer = {"note": "The shots hold together", **({"clips": [{"clip": 1, "fits": True, "thing": [0.5, 0.82]}, {"clip": 2, "fits": False}]} if "clip 2: " in prompt else {})}
elif "You are the senior editor who checks" in prompt:
    answer = {"note": "It was fine"}
elif "ek photo" in wish:
    answer = {**plan, "broll": [{"search": "ripe mango", "photo": True, "start": 4, "end": 6.5}], "reply": "Photo laga di."}
elif "This is a chat about the edit" in prompt and "kaunsa" in wish:
    answer = {"reply": "Abhi clean style laga hai."}
elif "This is a chat about the edit" in prompt and "naya" in wish:
    answer = {"reply": "Naya text animation bana diya, 1 second par.", "looks": [{"kind": "text", "make": "letters jump in", "start": 1, "end": 3, "text": "NAMASTE", "color": "#3399ff"}]}
elif "This is a chat about the edit" in prompt:
    answer = {**plan, "look": {"style": "bold"}, "reply": "Captions ab bold hain."}
else:
    answer = plan
if '"like": {' in prompt and "look" in answer:  # the edit follows a video that the user likes
    answer = {**answer, "like": {"same": "The quick cuts", "different": "The font", "caps": True, "glow": 0, "colour": 0.7}}
if "gaane" in wish and "ready-shot-ideas" in prompt:  # it takes the one that fits
    answer = {**answer, "skill": "ready-shot-ideas"}
if "ruko" in wish:
    time.sleep(60)  # long enough to press Stop

text = json.dumps(answer)
for i in range(0, len(text), 20):
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": text[i:i + 20]}}}), flush=True)
    time.sleep(0.05)
mine.with_suffix(".done").touch()
print(json.dumps({"type": "result", "is_error": False, "result": text}))
