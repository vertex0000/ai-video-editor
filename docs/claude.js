// Talks to the desktop tool. Only used when that tool is what opened this page (http://127.0.0.1).

export const isLocal = location.hostname === "127.0.0.1";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(path, options) {
  let res;
  try { res = await fetch(path, options); } catch { throw new Error("The desktop tool isn't running any more. Start it again, then try once more."); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The desktop tool answered with an error (${res.status}).`);
  return res;
}

/** { claude: can this computer ask Claude by itself, so it is installed and signed in; gemini: is there a Gemini key } */
export const hello = async () => (await ask("/api/hello")).json();

/** Keep the key for free clips from Pexels, after a try. An empty one takes it away. Says whether there is one now. */
export const saveStockKey = async (key) => (await (await ask("/api/stock-key", { method: "POST", headers: { "X-Editor": "1" }, body: key })).json()).stock;

/** Install Claude Code if needed and sign in. */
export const connectClaude = async (onStatus) => finish(await post("/api/connect"), onStatus);

/** An edit that Claude made: { name, words, plan }. */
export const getEdit = async (id) => (await ask(`/api/edits/${encodeURIComponent(id)}`)).json();

/** The same, with its video as a file. */
export async function openEdit(id) {
  const edit = await getEdit(id);
  const video = await (await ask(`/api/edits/${encodeURIComponent(id)}/video`)).blob();
  return { edit, file: new File([video], edit.name, { type: video.type }) };
}

let stopping = false;
/** Stop the job that is running, or with false: forget an earlier stop. */
export const stopClaude = (yes = true) => { stopping = yes; };

/** Wait for the desktop tool to finish a job. Returns the id of the new edit, or a list of ids. */
async function finish(job, onStatus, onEvents = null) {
  let seen = 0;
  let since = Date.now(), last = "";
  for (;;) {
    if (stopping) {
      stopping = false;
      await post(`/api/jobs/${job}/stop`);
      throw Object.assign(new Error("Stopped. Ask again whenever you like; a download goes on from where it was."), { name: "Stopped" });
    }
    const state = await (await ask(`/api/jobs/${job}?since=${seen}`)).json(), events = state.events || [];
    seen += events.length;
    if (events.length) onEvents?.(events);
    if (state.error) throw new Error(state.error);
    if (state.edit) return state.edit;
    if (state.status !== last) [since, last] = [Date.now(), state.status];
    const s = Math.floor((Date.now() - since) / 1000);
    // without a percentage, a running clock shows that it isn't stuck
    onStatus(state.progress == null && s >= 5 ? `${state.status} (${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")})` : state.status, state.progress);
    await wait(onEvents ? 400 : 1000);
  }
}
const post = async (path, body) => (await (await ask(path, { method: "POST", headers: { "X-Editor": "1" }, body })).json()).job;

/** Hand over the words that are known already, and the looks that the AI may choose by name. Returns their id. */
export async function sendWords(words, ready = {}) {
  const body = JSON.stringify({ words: (words || []).map(({ word, start, end }) => ({ word, start, end })), ready });
  return (await (await ask("/api/words", { method: "POST", headers: { "X-Editor": "1" }, body })).json()).words;
}

/** Hand a video to the desktop tool, which lets Claude look at it, or the ai that is chosen. words: what is said, if known. ready: the looks Claude may choose by name. speech: false to leave it out. clips: free stock clips may be used. shape: the aspect of the edit. shorts, most: make this many Shorts of at most so many seconds. onStatus(text, value) says how far it is. */
export async function editWithClaude(file, { model, language, wish, ai, team, photos, words, ready, speech, clips, shape, shorts, most }, onStatus, onEvents) {
  onStatus("Passing the video to the desktop tool");
  const sent = [];
  for (const { name, preview } of photos) {
    sent.push((await (await ask(`/api/photos?${new URLSearchParams({ name })}`, { method: "POST", headers: { "X-Editor": "1" }, body: preview })).json()).photo);
  }
  const known = await sendWords(words, ready);
  return finish(await post(`/api/videos?${new URLSearchParams({ name: file.name, model, language, wish, ai, team: team ? "1" : "", photos: sent.join(","), words: known, speech: speech ? "1" : "0", clips: clips ? "1" : "", shape: shape || "", shorts: shorts || "", most: most || "" })}`, file), onStatus, onEvents);
}

/** Ask Claude to change an edit it made. */
export async function changeEdit(id, { wish, ai, ready, talk }, onStatus, onEvents) {
  onStatus("Asking for the change");
  return finish(await post(`/api/edits/${id}/change`, JSON.stringify({ wish, ai, ready, talk })), onStatus, onEvents);
}

/** The answer of the chosen AI to a prompt about a new look (see recipe.js). */
export const askForLook = async (prompt, ai, onStatus) => (await finish(await post(`/api/look?ai=${ai}`, prompt), onStatus)).text;

/** What was said into the microphone, as text. */
export const hearVoice = async (sound, onStatus) => (await finish(await post("/api/voice", sound), onStatus)).text;
