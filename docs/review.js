// Before a big edit is kept: look at it as it will be, compare it with what was there, leave parts out, then keep it or not.
// It costs nothing extra: Claude's plan is already there, and only the editor works.
function el(tag, cls = "", text = "") {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/**
 * facts: [what, before, after]. parts: [{ key, label }] that can be left out.
 * onSide(after): show the video as it was or as it will be. onPlay(). onParts(Set of keys left out): make the edit again.
 * Gives true to keep the edit.
 */
export function review({ facts, parts, onSide, onPlay, onParts }) {
  return new Promise((done) => {
    const box = el("section", "review"), off = new Set(), table = el("dl"), sides = el("div", "review-sides"), list = el("div", "review-parts"), row = el("div", "review-row");
    box.id = "review";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Preview of the edit");
    const play = el("button", "btn", "Play"), before = el("button", "btn", "Before"), after = el("button", "btn on", "After"), keep = el("button", "btn primary", "Keep this edit"), drop = el("button", "btn", "Don't use it");
    keep.id = "reviewKeep";
    drop.id = "reviewDrop";
    before.id = "reviewBefore";
    after.id = "reviewAfter";
    play.id = "reviewPlay";
    const tell = (rows) => table.replaceChildren(...rows.flatMap(([what, was, is]) => [el("dt", "", what), el("dd", "", was === is ? is : `${was} → ${is}`)]));
    const all = [play, before, after, keep, drop];
    /** One thing at a time; the buttons wait for it. */
    const work = async (fn) => {
      const wait = [...all, ...list.querySelectorAll("input")];
      for (const b of wait) b.disabled = true;
      try { await fn(); } catch (err) { console.error(err); }
      for (const b of wait) b.disabled = false;
    };
    const side = async (isAfter) => {
      before.classList.toggle("on", !isAfter);
      after.classList.toggle("on", isAfter);
      await onSide(isAfter);
    };
    play.onclick = onPlay;
    before.onclick = () => work(() => side(false));
    after.onclick = () => work(() => side(true));
    for (const { key, label } of parts) {
      const l = el("label"), i = Object.assign(el("input"), { type: "checkbox", checked: true, name: key });
      i.onchange = () => work(async () => {
        if (i.checked) off.delete(key); else off.add(key);
        await side(true);
        tell(await onParts(off));
      });
      l.append(i, document.createTextNode(` ${label}`));
      list.append(l);
    }
    const end = (yes) => work(async () => {
      await side(true);
      document.body.classList.remove("reviewing");
      box.remove();
      done(yes);
    });
    keep.onclick = () => end(true);
    drop.onclick = () => end(false);
    tell(facts);
    sides.append(play, before, after);
    row.append(drop, keep);
    box.append(el("h2", "", "Preview: nothing is kept yet"), sides, table);
    if (parts.length) box.append(el("p", "hint", "Take the tick off what you don't want."), list);
    box.append(row);
    document.body.append(box);
    document.body.classList.add("reviewing");
    keep.focus();
  });
}
