// Builds sample edits without After Effects: compose.js makes the steps, a stand-in for After Effects runs host.jsx with them, and
// preview.js draws pictures of them. Needs Playwright. node after-effects/check/check.js [folder for the pictures]
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), http = require("http"), path = require("path"), vm = require("vm"), { world } = require("./fake-ae.js");
const ROOT = path.join(__dirname, "../.."), OUT = process.argv[2] || path.join(require("os").tmpdir(), "ae-check"), TYPES = { ".js": "text/javascript" };
const FONTS = [["Anton", 400, "Anton-Regular"], ["Archivo Black", 400, "ArchivoBlack-Regular"], ["Bebas Neue", 400, "BebasNeue-Regular"], ["Instrument Serif", 400, "InstrumentSerif-Regular"], ["Inter Tight", 700, "InterTight-Bold"], ["Inter Tight", 500, "InterTight-Medium"], ["Montserrat", 800, "Montserrat-ExtraBold"], ["Montserrat", 700, "Montserrat-Bold"], ["Playfair Display", 800, "PlayfairDisplay-ExtraBold"], ["Space Grotesk", 700, "SpaceGrotesk-Bold"], ["Space Grotesk", 500, "SpaceGrotesk-Medium"]];
const FULL = [{ tpl: "title", text: "3 mistakes\n*killing* your reels", small: "Watch this", icon: "flame" }, { tpl: "stat", value: "87%", label: "scroll away" }, { tpl: "list", title: "Fix *first*", items: [{ text: "Boring first line", icon: "megaphone" }, { text: "No captions" }, { text: "Long pauses" }] }, { tpl: "compare", left: { title: "Old way", sub: "One long clip" }, right: { title: "New way", sub: "Cuts and motion" } },
  { tpl: "chart", title: "Views", items: [{ text: "Mon", value: "1,200" }, { text: "Tue", value: "₹12,50,000" }] }, { tpl: "steps", title: "How it *works*", items: [{ text: "Record" }, { text: "Edit", icon: "bot" }, { text: "Post" }] }, { tpl: "chat", title: "Real talk", items: [{ text: "Views nahi aa rahe" }, { text: "> Hook badlo" }] }, { tpl: "cta", text: "Follow for\n*part 2*", button: "Follow now", sub: "@name" }].map((s, i) => ({ ...s, start: i * 3, end: i * 3 + 3 }));
const OVER = [{ tpl: "label", text: "Shivam", sub: "Editor", start: 0.3, end: 2.8 }, { tpl: "slam", text: "HOOK\nbadlo", start: 4.4, end: 5.8 }, { tpl: "frame", text: "Captions\n*lagao*", items: [{ text: "Bold" }, { text: "Short" }], start: 6.6, end: 9.2 }, { tpl: "photo", text: "Sound", photo: "photo-1", start: 9.2, end: 11.4 },
  { tpl: "custom", start: 11.4, end: 14, camera: "drift", items: [{ kind: "circle", x: 50, y: 45, w: 70, color: "accent", motion: "pop", depth: 2 }, { kind: "number", text: "10x", x: 50, y: 45, size: 12, motion: "slam" }, { kind: "box", x: 50, y: 66, w: 64, h: 9, color: "dark", turn: -3, motion: "left" }, { kind: "text", text: "zyada views", x: 50, y: 66, w: 58, size: 2.4, font: "small", color: "white", motion: "right" }, { kind: "line", x: 50, y: 75, w: 30 }, { kind: "icon", icon: "rocket", x: 78, y: 80, motion: "fall" }] }];
const words = "Aaj main aapko batata hoon ki reels kyun nahi chalti sabse pehle apna hook badlo phir captions lagao aur sound daalo bas itna karo aur dekho views kaise badhte hain".split(" ").map((word, i) => ({ word, start: 0.3 + i * 0.4, end: 0.62 + i * 0.4 }));
const samples = ["pop", "bold", "clean", "night", "luxe"].flatMap((style, i) => {
  const size = i % 2 ? { W: 1920, H: 1080 } : { W: 1080, H: 1920 };
  return [{ name: `${style}-scenes`, input: { plan: { look: { style }, scenes: FULL }, length: 0, ...size, fps: 30 }, times: FULL.flatMap((s) => [s.start + 0.5, s.start + 2.4]) },
    { name: `${style}-video`, input: { plan: { look: { style }, scenes: OVER, cuts: [{ start: 2.95, end: 3.4 }], zooms: [3.8], key: [8, 12] }, words, length: 16, to: 16, W: 1080, H: 1920, fps: 30, pictures: { "photo-1": { item: 91, w: 900, h: 1100, cutout: false } } }, times: [0.1, 1.5, 3.5, 4.1, 4.9, 6.7, 7.6, 8.9, 9.9, 11.9, 13.2, 13.5] }];
});

async function draw([spec, fonts]) {
  if (!document.fonts.size) for (const [name, weight, data] of fonts) { const f = new FontFace(name, `url(data:font/ttf;base64,${data})`, { weight: String(weight) }); await f.load(); document.fonts.add(f); }
  const at = (file) => import(`/ae/${file}`), { compose } = await at("compose.js"), { preview } = await at("preview.js"), made = compose(spec.input), { W, H } = spec.input, k = W > H ? 0.17 : 0.2, cols = 8;
  const plain = (w, h, color) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = "#d9a585"; g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.19, w * 0.25, 0, 0, 7); g.fill(); return c; };
  const paint = preview(made.steps, { W, H, video: () => plain(W, H, "#5d7b93"), photo: (l) => plain(l.w, l.h, "#334455") });
  const sheet = Object.assign(document.createElement("canvas"), { width: cols * W * k, height: Math.ceil(spec.times.length / cols) * H * k }), one = Object.assign(document.createElement("canvas"), { width: W, height: H });
  spec.times.forEach((t, i) => { paint(one.getContext("2d"), t); sheet.getContext("2d").drawImage(one, (i % cols) * W * k, Math.floor(i / cols) * H * k, W * k, H * k); });
  return [sheet.toDataURL("image/jpeg", 0.88), JSON.stringify(made.steps)];
}
function build(steps) {
  const w = world(), context = vm.createContext(w.sandbox), run = (code) => vm.runInContext(code, context);
  run(fs.readFileSync(path.join(ROOT, "after-effects/host.jsx"), "utf8"));
  const wrong = [], seen = run("aiVideoEditor.look()");
  if (!seen.startsWith("OK|")) wrong.push(seen);
  for (const s of steps) {
    w.files.set("plan.json", JSON.stringify({ type: "agents", at: s.at, ...s.plan, files: Object.fromEntries((s.sounds || []).map((n) => [n, `/${n}.wav`])) }));
    const got = run('aiVideoEditor.build("/tmp/plan.json")');
    if (!got.startsWith("OK|") || JSON.parse(got.slice(3)).notes.length) wrong.push(`${s.label}: ${got}`);
  }
  return wrong;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((q, r) => fs.readFile(path.join(ROOT, "docs", q.url.split("?")[0]), (err, data) => { r.writeHead(err ? 404 : 200, { "Content-Type": TYPES[path.extname(q.url.split("?")[0])] || "text/html" }); r.end(data || ""); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch(), fonts = FONTS.map(([n, w, f]) => [n, w, fs.readFileSync(path.join(ROOT, `after-effects/fonts/${f}.ttf`)).toString("base64")]);
  let failed = 0;
  const work = [...samples], one = async () => {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/.nojekyll`);
    for (let s; (s = work.shift());) {
      const [picture, steps] = await page.evaluate(draw, [s, fonts]), wrong = build(JSON.parse(steps));
      fs.writeFileSync(path.join(OUT, `${s.name}.jpg`), Buffer.from(picture.split(",")[1], "base64"));
      failed += wrong.length;
      console.log(s.name, wrong.length ? `\n  ${wrong.join("\n  ")}` : "built");
    }
  };
  await Promise.all([one(), one(), one()]);
  await browser.close();
  server.close();
  console.log(`Pictures: ${OUT}`);
  process.exitCode = failed ? 1 : 0;
})();
