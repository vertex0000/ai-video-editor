// Which language is spoken: the speech library doesn't find out by itself and would take everything for English.
const HEARD_AS_HINDI = new Set(["ur", "sa", "ne", "sd"]); // what Whisper often takes spoken Hindi for

const FOR_HINDI = "small"; // the smaller ones get many Hindi words wrong

/** The speech AI to use and the language. Hindi gets the best one by itself; `load(size)` gives a speech AI. */
export async function choose(load, model, language, audio, Tensor) {
  if (language === "hi" && model !== FOR_HINDI) {
    try { return { asr: await load(FOR_HINDI), language, model: FOR_HINDI }; } catch { /* no internet: the chosen one will do */ }
  }
  const asr = await load(model);
  if (language) return { asr, language, model };
  const heard = await spokenLanguage(asr, audio, Tensor);
  return heard === "hi" && model !== FOR_HINDI ? choose(load, model, heard, audio, Tensor) : { asr, language: heard, model };
}

/** "hi", "en", ... from the first half minute with sound in it. `Tensor` comes from the same library as `asr`. */
async function spokenLanguage(asr, audio, Tensor) {
  const start = Math.max(0, audio.findIndex((x) => Math.abs(x) > 0.02) - 8000);
  const { input_features } = await asr.processor(audio.subarray(start, start + 30 * 16000));
  const config = asr.model.generation_config, first = BigInt(config.decoder_start_token_id ?? asr.model.config.decoder_start_token_id);
  const { logits } = await asr.model({ input_features, decoder_input_ids: new Tensor("int64", BigInt64Array.of(first), [1, 1]) });
  let best = "en", score = -Infinity;
  for (const [token, id] of Object.entries(config.lang_to_id)) {
    if (logits.data[id] > score) { score = logits.data[id]; best = token.replace(/[<|>]/g, ""); }
  }
  return HEARD_AS_HINDI.has(best) ? "hi" : best;
}
