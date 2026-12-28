// Talks to the desktop tool. Only used when that tool is what opened this page (http://127.0.0.1).

export const isLocal = location.hostname === "127.0.0.1";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(path, options) {
  let res;
  try { res = await fetch(path, options); } catch { throw new Error("The desktop tool isn't running any more. Start it again, then try once more."); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The desktop tool answered with an error (${res.status}).`);
  return res;
}

/** { claude: can this computer ask Claude by itself, so it is installed and signed in } */
export const hello = async () => (await ask("/api/hello")).json();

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

/** Wait for the desktop tool to finish a job. Returns the id of the new edit. */
async function finish(job, onStatus, onEvents = null) {
  let seen = 0;
  for (;;) {
    const state = await (await ask(`/api/jobs/${job}?since=${seen}`)).json(), events = state.events || [];
    seen += events.length;
    if (events.length) onEvents?.(events);
    if (state.error) throw new Error(state.error);
    if (state.edit) return state.edit;
    onStatus(state.status);
    await wait(onEvents ? 400 : 1000);
  }
}
const post = async (path, body) => (await (await ask(path, { method: "POST", headers: { "X-Editor": "1" }, body })).json()).job;

/** Hand a video to the desktop tool, which lets Claude look at it. onStatus(text) says how far it is. */
export async function editWithClaude(file, { model, language, wish, team, photos }, onStatus, onEvents) {
  onStatus("Passing the video to the desktop tool");
  const sent = [];
  for (const { name, preview } of photos) {
    sent.push((await (await ask(`/api/photos?${new URLSearchParams({ name })}`, { method: "POST", headers: { "X-Editor": "1" }, body: preview })).json()).photo);
  }
  return finish(await post(`/api/videos?${new URLSearchParams({ name: file.name, model, language, wish, team: team ? "1" : "", photos: sent.join(",") })}`, file), onStatus, onEvents);
}

/** Ask Claude to change an edit it made. */
export async function changeEdit(id, wish, onStatus, onEvents) {
  onStatus("Asking Claude");
  return finish(await post(`/api/edits/${id}/change`, wish), onStatus, onEvents);
}
