// Runs Whisper speech-to-text in the browser (Transformers.js), off the main thread.
import { pipeline, env, Tensor } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1";
<<<<<<< HEAD
import { choose } from "./whisper-language.js?v=22";
=======
import { spokenLanguage } from "./whisper-language.js?v=25";
>>>>>>> origin/main

env.allowLocalModels = false;

const loaded = {}; // size -> speech AI

async function hasWebGPU() {
  try {
    if (!("gpu" in navigator)) return false;
    return !!(await navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

/** The largest speech AI runs on the graphics card only. It is in smaller numbers (q4), about 760 MB. */
async function load(size) {
  const progress_callback = (p) => self.postMessage({ type: "progress", data: p });
  if (size === "large") {
    const id = "onnx-community/whisper-large-v3-turbo_timestamped";
    const p = await pipeline("automatic-speech-recognition", id, { device: "webgpu", dtype: { encoder_model: "q4", decoder_model_merged: "q4" }, progress_callback });
    self.postMessage({ type: "loaded", model: id, device: "webgpu" });
    return p;
  }
  const ids = [`onnx-community/whisper-${size}_timestamped`, `onnx-community/whisper-${size}`, `Xenova/whisper-${size}`];
  const devices = (await hasWebGPU()) ? ["webgpu", "wasm"] : ["wasm"];
  let lastErr;
  for (const device of devices) {
    for (const id of ids) {
      try {
        const dtype = device === "webgpu" ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8";
        const p = await pipeline("automatic-speech-recognition", id, { device, dtype, progress_callback });
        self.postMessage({ type: "loaded", model: id, device });
        return p;
      } catch (e) {
        lastErr = e;
      }
    }
  }
  throw lastErr || new Error("Could not load the speech model");
}

async function use(size) {
  if (asr && loadedKey === size) return;
  try { await asr?.dispose?.(); } catch (err) { console.warn(err); }
  asr = loadedKey = null;
  asr = await load(size);
  loadedKey = size;
}

/** Hear the audio with one speech AI. */
async function hear(size, audio, language) {
  await use(size);
  const opts = { chunk_length_s: 30, stride_length_s: 5, task: "transcribe", language: language || await spokenLanguage(asr, audio, Tensor) };
  let out;
  let wordLevel = true;
  try {
<<<<<<< HEAD
    const use = await choose(async (size) => (loaded[size] ||= await load(size)), model, language, audio, Tensor);
    const { asr } = use;
    self.postMessage({ type: "status", text: "Transcribing…" });
    const opts = { chunk_length_s: 30, stride_length_s: 5, task: "transcribe", language: use.language };
    let out;
    let wordLevel = true;
    try {
      out = await asr(audio, { ...opts, return_timestamps: "word" });
    } catch (err) {
      wordLevel = false; // model without word timings: fall back to sentence timings
      out = await asr(audio, { ...opts, return_timestamps: true });
    }
    self.postMessage({ type: "result", text: out.text, chunks: out.chunks || [], wordLevel, language: use.language, model: use.model });
=======
    out = await asr(audio, { ...opts, return_timestamps: "word" });
  } catch (err) {
    wordLevel = false; // model without word timings: fall back to sentence timings
    out = await asr(audio, { ...opts, return_timestamps: true });
  }
  return { type: "result", text: out.text, chunks: out.chunks || [], wordLevel, language: opts.language, size };
}

self.onmessage = async (e) => {
  const { audio, model } = e.data;
  let { language } = e.data, size = model;
  try {
    if (model === "auto") { // the small speech AIs do well for English, but get a lot of Hindi wrong
      if (!language) {
        await use("base");
        language = await spokenLanguage(asr, audio, Tensor);
      }
      size = language === "hi" ? "large" : "base";
    }
    let result;
    if (size === "large") {
      try {
        if (await hasWebGPU()) result = await hear("large", audio, language);
      } catch (err) {
        console.warn("The largest speech AI didn't work here, so a smaller one listens", err);
      }
      size = "small";
    }
    self.postMessage(result || await hear(size, audio, language));
>>>>>>> origin/main
  } catch (err) {
    self.postMessage({ type: "error", message: String((err && err.message) || err) });
  }
};
