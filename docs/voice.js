// Speaking to Claude: records the microphone. The speech AI on this computer turns it into text (see claude.js).
let rec = null;
export const isRecording = () => !!rec;

/** Start recording. Gives back a promise of the sound, which comes when stopRecording() is called or after two minutes. */
export async function record() {
  let mic;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (err) {
    throw new Error(err.name === "NotFoundError" ? "No microphone was found on this computer." : "The microphone is blocked. Allow it for this app in Windows Settings, Privacy, Microphone.");
  }
  const parts = [];
  rec = new MediaRecorder(mic);
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((ok) => { rec.onstop = () => { mic.getTracks().forEach((t) => t.stop()); rec = null; ok(new Blob(parts)); }; });
  rec.start();
  setTimeout(stopRecording, 120_000);
  return { done };
}
export function stopRecording() {
  if (rec?.state === "recording") rec.stop();
}
