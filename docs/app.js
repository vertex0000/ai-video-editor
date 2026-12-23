import {
  STYLES, outputSize, cropRect, detectSilences, silencesFromWords, keepSegments,
  remapWords, chunksToWords, chunkWords, captionAt, buildSrt, keyWord, zoomAt,
} from "./core.js?v=5";

const $ = (id) => document.getElementById(id);
const fileInput = $("file"), drop = $("drop"), dropText = $("dropText"), goBtn = $("go");
const src = $("src"), canvas = $("out"), ctx = canvas.getContext("2d");
const stepsEl = $("steps"), bar = $("bar");

let file = null;
let styleName = "punch";
let transcriptOverride = null;
let audioCtx = null;
let mediaNode = null;
let worker = null;

// ---------- UI setup ----------
const stylesEl = $("styles");
for (const [name, st] of Object.entries(STYLES)) {
  const d = document.createElement("div");
  d.className = "style" + (name === styleName ? " on" : "");
  d.innerHTML = `<b style="${st.upper ? "text-transform:uppercase" : ""}">${st.label}</b><small>${st.desc}</small>`;
  d.onclick = () => {
    styleName = name;
    [...stylesEl.children].forEach((c) => c.classList.remove("on"));
    d.classList.add("on");
    if (st.highlight) $("highlight").value = st.highlight.toLowerCase();
  };
  stylesEl.appendChild(d);
}
$("minSilence").oninput = (e) => ($("minSilVal").textContent = `${e.target.value} s`);
$("padding").oninput = (e) => ($("padVal").textContent = `${e.target.value} s`);

fileInput.onchange = () => {
  file = fileInput.files[0] || null;
  drop.classList.toggle("has", !!file);
  dropText.textContent = file ? `${file.name} (${(file.size / 1e6).toFixed(1)} MB)` : "Tap to choose a video";
  goBtn.disabled = !file;
  goBtn.textContent = file ? "Start edit" : "Choose a video first";
};
$("transcriptFile").onchange = async (e) => {
  const f = e.target.files[0];
  transcriptOverride = null;
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.words)) throw new Error("no words list");
    transcriptOverride = data;
  } catch (err) {
    alert("That file isn't a transcript from this tool: " + err.message);
    e.target.value = "";
  }
};

// ---------- progress list ----------
const STEP_NAMES = ["Reading video", "Speech to text", "Finding pauses", "Making the video"];
function resetSteps() {
  stepsEl.innerHTML = "";
  STEP_NAMES.forEach((n, i) => {
    const li = document.createElement("li");
    li.id = "step" + i;
    li.textContent = "○ " + n;
    stepsEl.appendChild(li);
  });
  bar.value = 0;
}
function step(i, state, extra = "") {
  const li = $("step" + i);
  if (!li) return;
  li.className = state;
  const mark = { now: "✱", done: "✓", err: "✗", skip: "–" }[state] || "○";
  li.textContent = `${mark} ${STEP_NAMES[i]}${extra ? " — " + extra : ""}`;
}

// ---------- helpers ----------
const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));
async function waitMeta(v) {
  if (v.readyState < 1) await once(v, "loadedmetadata");
  if (v.readyState < 2) await once(v, "loadeddata");
}
async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return;
  const p = once(v, "seeked");
  v.currentTime = t;
  await p;
}
function pickMime() {
  const c = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}
function waitVisible() {
  return document.hidden ? once(document, "visibilitychange").then(waitVisible) : Promise.resolve();
}

async function decodeAudio16k(f) {
  const buf = await f.arrayBuffer();
  const decoded = await audioCtx.decodeAudioData(buf);
  const sr = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * sr), sr);
  const node = off.createBufferSource();
  node.buffer = decoded;
  node.connect(off.destination);
  node.start();
  const rendered = await off.startRendering();
  return { samples: rendered.getChannelData(0), duration: decoded.duration, sampleRate: sr };
}

function transcribe(samples, model, language) {
  if (!worker) worker = new Worker(new URL("./whisper-worker.js?v=5", import.meta.url), { type: "module" });
  const files = {};
  return new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "progress" && m.data.status === "progress" && m.data.total) {
        files[m.data.file] = [m.data.loaded, m.data.total];
        const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
        step(1, "now", `downloading speech AI ${Math.round((l / t) * 100)}%`);
        bar.value = l / t;
      } else if (m.type === "loaded") {
        step(1, "now", `listening (${m.device === "webgpu" ? "GPU" : "CPU"})…`);
        bar.removeAttribute("value");
      } else if (m.type === "result") {
        resolve(m);
      } else if (m.type === "error") {
        reject(new Error(m.message));
      }
    };
    worker.onerror = (e) => reject(new Error(e.message || "Speech AI failed to start"));
    const copy = new Float32Array(samples); // keep our own copy for pause detection
    worker.postMessage({ audio: copy, model, language }, [copy.buffer]);
  });
}

// ---------- caption drawing ----------
function drawCaption(cap, st, W, H, opts) {
  if (!cap) return;
  const short = Math.min(W, H);
  const size = Math.round(short * st.size);
  ctx.font = `${st.font} ${size}px Montserrat, "Arial Black", Arial, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const words = cap.chunk.words.map((w) => (st.upper ? w.word.toUpperCase() : w.word));
  const space = ctx.measureText(" ").width;
  const widths = words.map((w) => ctx.measureText(w).width);
  const maxW = W * 0.86;

  const lines = [];
  let cur = [], curW = 0;
  words.forEach((_, i) => {
    const add = (cur.length ? space : 0) + widths[i];
    if (cur.length && curW + add > maxW) { lines.push(cur); cur = []; curW = 0; }
    curW += (cur.length ? space : 0) + widths[i];
    cur.push(i);
  });
  if (cur.length) lines.push(cur);

  const lineH = size * 1.3;
  const blockH = lines.length * lineH;
  const centerY = opts.position === "top" ? H * 0.16 : opts.position === "middle" ? H * 0.5 : H * (H > W ? 0.72 : 0.84);
  const hl = st.highlight ? opts.highlight || st.highlight : null;

  lines.forEach((idxs, li) => {
    const lineW = idxs.reduce((a, i) => a + widths[i], 0) + space * (idxs.length - 1);
    let x = (W - lineW) / 2;
    const y = centerY - blockH / 2 + lineH * (li + 0.5);
    if (st.box) {
      const pad = size * 0.35;
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - pad, y - lineH / 2, lineW + pad * 2, lineH, size * 0.25);
      else ctx.rect(x - pad, y - lineH / 2, lineW + pad * 2, lineH);
      ctx.fill();
    }
    for (const i of idxs) {
      const active = i === cap.active;
      const scale = active ? st.pop : 1;
      ctx.save();
      ctx.translate(x + widths[i] / 2, y);
      if (scale !== 1) ctx.scale(scale, scale);
      const dx = -widths[i] / 2;
      if (st.outline > 0) {
        if (st.shadow) {
          ctx.shadowColor = "rgba(0,0,0,0.55)";
          ctx.shadowBlur = size * 0.15;
          ctx.shadowOffsetY = size * 0.05;
        }
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, short * st.outline);
        ctx.strokeStyle = "#000";
        ctx.strokeText(words[i], dx, 0);
        ctx.shadowColor = "transparent";
      } else if (st.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = size * 0.15;
      }
      ctx.fillStyle = active && hl ? hl : st.color;
      ctx.fillText(words[i], dx, 0);
      ctx.restore();
      x += widths[i] + space;
    }
  });
}

// ---------- looks: big word, person cut-out, whoosh ----------
function drawBigWord(word, W, H, age, opts) {
  if (!word) return;
  const short = Math.min(W, H);
  let size = short * 0.34;
  ctx.font = `900 ${size}px Montserrat, "Arial Black", sans-serif`;
  const w = ctx.measureText(word).width;
  if (w > W * 0.94) size *= (W * 0.94) / w;
  const k = Math.min(1, age / 0.18); // slam in
  const scale = 1.25 - 0.25 * (1 - Math.pow(1 - k, 3));
  ctx.save();
  ctx.globalAlpha = 0.92 * k;
  ctx.translate(W / 2, H * (H > W ? 0.38 : 0.42));
  ctx.scale(scale, scale);
  ctx.font = `900 ${size}px Montserrat, "Arial Black", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = opts.highlight || "#FF4D6D";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = size * 0.08;
  ctx.fillText(word, 0, 0);
  ctx.restore();
}

let segPromise = null;
function getSegmenter() {
  if (!segPromise) {
    segPromise = (async () => {
      try {
        const v = "0.10.14";
        const { FilesetResolver, ImageSegmenter } = await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}`);
        const files = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}/wasm`);
        const make = (delegate) => ImageSegmenter.createFromOptions(files, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite",
            delegate,
          },
          runningMode: "VIDEO", outputCategoryMask: false, outputConfidenceMasks: true,
        });
        return await make("GPU").catch(() => make("CPU"));
      } catch (e) {
        console.warn("Person cut-out unavailable", e);
        return null;
      }
    })();
  }
  return segPromise;
}

const maskCanvas = document.createElement("canvas");
const personCanvas = document.createElement("canvas");
let lastTs = 0;
function drawPerson(seg, frame, W, H) {
  let res;
  try {
    lastTs = Math.max(lastTs + 1, Math.round(performance.now()));
    res = seg.segmentForVideo(frame, lastTs);
  } catch { return; }
  const mask = res.confidenceMasks && res.confidenceMasks[0];
  if (!mask) return;
  const mw = mask.width, mh = mask.height, conf = mask.getAsFloat32Array();
  maskCanvas.width = mw; maskCanvas.height = mh;
  const mctx = maskCanvas.getContext("2d");
  const img = mctx.createImageData(mw, mh);
  for (let i = 0; i < conf.length; i++) {
    const a = Math.max(0, Math.min(1, (conf[i] - 0.35) / 0.3)); // soft edge
    img.data[i * 4 + 3] = a * 255;
  }
  mctx.putImageData(img, 0, 0);
  res.close && res.close();
  personCanvas.width = W; personCanvas.height = H;
  const p = personCanvas.getContext("2d");
  p.drawImage(frame, 0, 0);
  p.globalCompositeOperation = "destination-in";
  p.imageSmoothingEnabled = true;
  p.drawImage(maskCanvas, 0, 0, W, H);
  p.globalCompositeOperation = "source-over";
  ctx.drawImage(personCanvas, 0, 0);
}

function whoosh(dest) {
  const t0 = audioCtx.currentTime;
  const len = 0.35;
  const buf = audioCtx.createBuffer(1, Math.ceil(audioCtx.sampleRate * len), audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = audioCtx.createBufferSource();
  n.buffer = buf;
  const bp = audioCtx.createBiquadFilter();
  bp.type = "bandpass"; bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(400, t0);
  bp.frequency.exponentialRampToValueAtTime(3500, t0 + len);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  n.connect(bp).connect(g).connect(dest);
  n.start(t0); n.stop(t0 + len);
}

// ---------- rendering (real time, canvas + MediaRecorder) ----------
async function render(segments, chunks, st, opts) {
  await waitMeta(src);
  const vw = src.videoWidth, vh = src.videoHeight;
  const [W, H] = outputSize(vw, vh, opts.aspect);
  canvas.width = W;
  canvas.height = H;
  const crop = opts.aspect === "original" ? [0, 0, vw, vh] : cropRect(vw, vh, W, H);
  const frame = document.createElement("canvas");
  frame.width = W; frame.height = H;
  const fctx = frame.getContext("2d");
  const segmenter = st.bigWord ? await getSegmenter() : null;
  const draw = (t) => {
    const z = zoomAt(chunks, t, st.zoom);
    const cw = crop[2] / z, ch = crop[3] / z;
    fctx.drawImage(src, crop[0] + (crop[2] - cw) / 2, crop[1] + (crop[3] - ch) / 2, cw, ch, 0, 0, W, H);
    ctx.drawImage(frame, 0, 0);
    const cap = chunks ? captionAt(chunks, t) : null;
    if (st.bigWord && cap) {
      drawBigWord(keyWord(cap.chunk), W, H, t - cap.chunk.start, opts);
      if (segmenter) drawPerson(segmenter, frame, W, H);
    }
    if (cap) drawCaption(cap, st, W, H, opts);
  };

  canvas.classList.remove("idle");
  const vStream = canvas.captureStream(30);
  if (!mediaNode) mediaNode = audioCtx.createMediaElementSource(src);
  const dest = audioCtx.createMediaStreamDestination();
  mediaNode.connect(dest);
  const stream = new MediaStream([...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mime = pickMime();
  const rec = new MediaRecorder(stream, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: W * H > 1.5e6 ? 12e6 : 6e6,
    audioBitsPerSecond: 192000,
  });
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = once(rec, "stop");

  const total = segments.reduce((a, [s, e]) => a + (e - s), 0);
  let offset = 0;
  let started = false;
  for (const [s, e] of segments) {
    await seek(src, s);
    draw(offset);
    if (!started) { rec.start(1000); started = true; } else { rec.resume(); if (st.whoosh) whoosh(dest); }
    await src.play();
    await new Promise((resolve) => {
      const tick = async () => {
        if (document.hidden) { // browsers freeze hidden tabs: pause and wait
          src.pause(); rec.pause();
          await waitVisible();
          rec.resume(); await src.play();
        }
        const t = src.currentTime;
        draw(offset + (t - s));
        bar.value = Math.min(1, (offset + t - s) / total);
        if (t >= e - 0.02 || src.ended) { src.pause(); resolve(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    rec.pause();
    offset += e - s;
  }
  rec.stop();
  await stopped;
  mediaNode.disconnect(dest);
  vStream.getTracks().forEach((t) => t.stop());
  canvas.classList.add("idle");
  const type = (rec.mimeType || mime || "video/webm").split(";")[0];
  return new Blob(parts, { type });
}

// ---------- main flow ----------
goBtn.onclick = async () => {
  if (!file) return;
  goBtn.disabled = true;
  $("progressCard").classList.remove("hidden");
  $("resultCard").classList.add("hidden");
  $("keepOpen").classList.remove("hidden");
  resetSteps();
  const st = STYLES[styleName];
  const opts = {
    aspect: $("aspect").value,
    position: $("position").value,
    highlight: $("highlight").value,
    language: $("language").value,
    model: $("model").value,
    minSilence: parseFloat($("minSilence").value),
    padding: parseFloat($("padding").value),
    doCut: $("doCut").checked,
    doCaptions: $("doCaptions").checked,
    maxWords: parseInt($("maxWords").value, 10) || st.maxWords,
  };
  let current = 0;
  try {
    // unlock audio/video playback while we still have the tap (needed on iPhone)
    audioCtx = audioCtx || new AudioContext();
    await audioCtx.resume();
    if (src.src) URL.revokeObjectURL(src.src);
    src.src = URL.createObjectURL(file);
    src.muted = true;
    try { await src.play(); src.pause(); } catch {}
    src.muted = false;

    step(0, "now");
    const audio = await decodeAudio16k(file).catch(() => {
      throw new Error("Couldn't read the sound of this video. Try an MP4 file.");
    });
    await waitMeta(src);
    const duration = src.duration || audio.duration;
    step(0, "done", `${duration.toFixed(1)} s`);

    current = 1;
    let words = null;
    if (transcriptOverride) {
      words = transcriptOverride.words;
      step(1, "done", "from saved transcript");
    } else if (opts.doCaptions) {
      step(1, "now", "starting speech AI…");
      const res = await transcribe(audio.samples, opts.model, opts.language);
      words = chunksToWords(res.chunks, duration, res.wordLevel);
      step(1, "done", `${words.length} words${res.wordLevel ? "" : " (approximate timing)"}`);
      window.lastTranscript = { language: opts.language || "auto", duration, text: res.text, words };
    } else {
      step(1, "skip", "not needed");
    }

    current = 2;
    let segments = [[0, duration]];
    if (opts.doCut) {
      step(2, "now");
      const useWords = words && words.length >= 3;
      const silences = useWords
        ? silencesFromWords(words, duration, opts.minSilence)
        : detectSilences(audio.samples, audio.sampleRate, -35, opts.minSilence);
      segments = keepSegments(silences, duration, opts.padding);
      const kept = segments.reduce((a, [s, e]) => a + e - s, 0);
      step(2, "done", `${silences.length} pauses, ${(duration - kept).toFixed(1)} s removed`);
    } else step(2, "skip", "off");

    current = 3;
    const outWords = words ? remapWords(words, segments) : [];
    const chunks = opts.doCaptions && outWords.length ? chunkWords(outWords, opts.maxWords) : null;
    step(3, "now", "recording in real time…");
    const blob = await render(segments, chunks, st, opts);
    step(3, "done");
    bar.value = 1;
    showResult(blob, outWords, words, duration);
  } catch (err) {
    console.error(err);
    step(current, "err", err.message || String(err));
  } finally {
    $("keepOpen").classList.add("hidden");
    goBtn.disabled = false;
  }
};

function showResult(blob, outWords, words, duration) {
  const base = file.name.replace(/\.[^.]+$/, "");
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  const url = URL.createObjectURL(blob);
  const v = $("result");
  v.src = url;
  v.addEventListener("loadedmetadata", () => { try { v.currentTime = 0.1; } catch {} }, { once: true });
  const dl = $("downloads");
  dl.innerHTML = "";
  const link = (href, name, label, main) => {
    const a = document.createElement("a");
    a.href = href; a.download = name; a.textContent = label;
    if (main) a.className = "main";
    dl.appendChild(a);
  };
  link(url, `${base}_edited.${ext}`, `Download video (${(blob.size / 1e6).toFixed(1)} MB)`, true);
  if (outWords.length) {
    link(URL.createObjectURL(new Blob([buildSrt(outWords)], { type: "text/plain" })), `${base}_edited.srt`, "Captions .srt");
  }
  if (words && words.length) {
    const data = { language: $("language").value || "auto", duration, words };
    link(URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), `${base}.transcript.json`, "Transcript");
  }
  $("resultNote").textContent = ext === "mp4"
    ? "Saved as MP4."
    : "Your browser saved WebM (it can't record MP4). It plays in VLC and CapCut; for MP4 use Chrome 126+ or Safari.";
  $("resultCard").classList.remove("hidden");
  $("resultCard").scrollIntoView({ behavior: "smooth" });
}

// pre-load the caption font so the first frame already uses it
if (document.fonts) {
  ["700", "800", "900"].forEach((w) => document.fonts.load(`${w} 40px Montserrat`).catch(() => {}));
}

// ---------- before / after showcase ----------
{
  const raw = $("showRaw"), edit = $("showEdit");
  document.querySelectorAll("#showTabs .tab").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("#showTabs .tab").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      edit.src = `samples/${b.dataset.k}.mp4`;
      raw.currentTime = 0;
      edit.play().catch(() => {});
      raw.play().catch(() => {});
    };
  });
  [raw, edit].forEach((v) => (v.onclick = () => {
    const other = v === raw ? edit : raw;
    other.muted = true;
    v.muted = !v.muted;
    if (v.paused) v.play().catch(() => {});
  }));
}
