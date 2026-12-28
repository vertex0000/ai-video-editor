// Runs Whisper speech-to-text in the browser (Transformers.js), off the main thread.
import { pipeline, env, Tensor } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1";
import { choose } from "./whisper-language.js?v=22";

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

async function load(size) {
  const progress_callback = (p) => self.postMessage({ type: "progress", data: p });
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

self.onmessage = async (e) => {
  const { audio, model, language } = e.data;
  try {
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
  } catch (err) {
    self.postMessage({ type: "error", message: String((err && err.message) || err) });
  }
};
