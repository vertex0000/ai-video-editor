// The same job as whisper-worker.js for browsers from before 2022, such as the one inside After Effects 2024.
// The older library also runs where the processor shortcuts (SIMD) of the new one are missing.
import { pipeline, env, Tensor } from "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";
import { spokenLanguage } from "./whisper-language.js?v=32";

env.allowLocalModels = false;
let asr = null, loaded = null;

self.onmessage = async (e) => {
  const { audio } = e.data;
  let { language } = e.data, model = e.data.model;
  const auto = model.startsWith("auto");
  if (auto) model = language === "hi" ? "small" : "base";
  if (model === "large") model = "small";
  const use = async () => {
    if (loaded !== model) {
      asr = await pipeline("automatic-speech-recognition", `Xenova/whisper-${model}`, { revision: "output_attentions", progress_callback: (data) => self.postMessage({ type: "progress", data }) });
      loaded = model;
      self.postMessage({ type: "loaded" });
    }
  };
  try {
    await use();
    language ||= await spokenLanguage(asr, audio, Tensor);
    if (language === "hi" && auto && model !== "small") {
      model = "small"; // the smaller one gets a lot of Hindi wrong
      try { await use(); } catch (err) { console.warn(err); model = loaded; }
    }
    const opts = { chunk_length_s: 30, stride_length_s: 5, task: "transcribe", language };
    let out, wordLevel = true;
    try { out = await asr(audio, { ...opts, return_timestamps: "word" }); } catch { wordLevel = false; out = await asr(audio, { ...opts, return_timestamps: true }); }
    self.postMessage({ type: "result", text: out.text, chunks: out.chunks || [], wordLevel, language, size: model });
  } catch (err) { self.postMessage({ type: "error", message: String((err && err.message) || err) }); }
};
