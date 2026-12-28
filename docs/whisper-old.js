// The same job as whisper-worker.js for browsers from before 2022, such as the one inside After Effects 2024.
// The older library also runs where the processor shortcuts (SIMD) of the new one are missing.
import { pipeline, env, Tensor } from "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";
<<<<<<< HEAD
import { choose } from "./whisper-language.js?v=22";
=======
import { spokenLanguage } from "./whisper-language.js?v=25";
>>>>>>> origin/main

env.allowLocalModels = false;
const loaded = {}; // size -> speech AI
async function load(size) {
  if (!loaded[size]) {
    loaded[size] = await pipeline("automatic-speech-recognition", `Xenova/whisper-${size}`, { revision: "output_attentions", progress_callback: (data) => self.postMessage({ type: "progress", data }) });
    self.postMessage({ type: "loaded" });
  }
  return loaded[size];
}

self.onmessage = async (e) => {
  const { audio, language } = e.data;
  const model = { auto: language === "hi" ? "small" : "base", large: "small" }[e.data.model] || e.data.model;
  try {
    const use = await choose(load, model, language, audio, Tensor), { asr } = use;
    const opts = { chunk_length_s: 30, stride_length_s: 5, task: "transcribe", language: use.language };
    let out, wordLevel = true;
    try { out = await asr(audio, { ...opts, return_timestamps: "word" }); } catch { wordLevel = false; out = await asr(audio, { ...opts, return_timestamps: true }); }
<<<<<<< HEAD
    self.postMessage({ type: "result", text: out.text, chunks: out.chunks || [], wordLevel, language: use.language, model: use.model });
=======
    self.postMessage({ type: "result", text: out.text, chunks: out.chunks || [], wordLevel, language: opts.language, size: model });
>>>>>>> origin/main
  } catch (err) { self.postMessage({ type: "error", message: String((err && err.message) || err) }); }
};
