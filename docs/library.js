// The template library: a public table in Supabase, so that every browser offers the same looks (see library/templates.sql).
// A row either changes the settings of a look the editor can draw itself (builtin), or holds a whole recipe.
import { STYLES } from "./core.js?v=31";
import { FONTS } from "./draw.js?v=31";
import { ICONS } from "./icons.js?v=31";
import { TRANSITIONS } from "./transitions.js?v=31";
import { TEMPLATES, BACKS } from "./scenes.js?v=31";
import { MOVES } from "./moves.js?v=31";
import { GRADES } from "./grade.js?v=31";
import { readRecipe, register } from "./recipe.js?v=31";

// This key is meant to be public: with it alone the table can be read, never changed. Changing takes the owner's login (library/owner.sql).
const SITE = "https://fvvqwyjipqucqupwmqkz.supabase.co", TABLE = `${SITE}/rest/v1/templates`;
const KEY = "sb_publishable_3NPxNcMwCJ3qTPiq7ZJ0XQ_mCBcXekG";
const COPY = "library"; // the last library this browser got, for when there is no connection

export const shared = new Map(); // id -> recipe, for the looks that only the library has
const hidden = new Set(), places = new Map();
let rows = [];
const LOOKS = { caption: STYLES, scene: TEMPLATES, transition: TRANSITIONS, text: MOVES, grade: GRADES };
const builtIn = Object.fromEntries(Object.entries(LOOKS).map(([kind, all]) => [kind, new Set(Object.keys(all).filter((id) => !id.startsWith("my-")))]));

const NAMED = { font: FONTS, keyFont: FONTS, icon: ICONS, back: BACKS };
const FIXED = ["layout", "group", "fields", "recipe"]; // these belong to the drawing code
/** Take over the settings that the look already has, if they are of the right sort. */
function adjust(look, saved) {
  for (const [k, now] of Object.entries(look)) {
    const v = Object.hasOwn(saved, k) ? saved[k] : null;
    if (v == null || FIXED.includes(k) || typeof v !== typeof now || Array.isArray(v) || Array.isArray(now)) continue;
    if (typeof v === "object") adjust(now, v);
    else if (typeof v === "string" && now[0] === "#" ? /^#[0-9a-f]{6}$/i.test(v) : !NAMED[k] || Object.hasOwn(NAMED[k], v)) look[k] = v;
  }
}

function apply(all) {
  hidden.clear();
  places.clear();
  for (const id of shared.keys()) hidden.add(id); // shown again below if it is still in the library
  for (const { id, kind, name, builtin, position, hidden: off, data } of all) {
    if (!Object.hasOwn(LOOKS, kind) || !/^[a-z][a-z0-9-]*$/.test(id) || id.startsWith("my-")) continue;
    const known = builtIn[kind].has(id);
    if (builtin !== known) continue; // a look that this version of the editor can't draw, or a recipe with a taken name
    if (!known) {
      const { recipe } = readRecipe(JSON.stringify({ ...data, kind, name }), kind);
      if (!recipe) { console.warn(`Template ${id} can't be used`); continue; }
      shared.set(id, recipe);
      register(id, recipe, "Library");
    } else if (kind === "transition") TRANSITIONS[id] = name;
    else {
      adjust(LOOKS[kind][id], data);
      LOOKS[kind][id].label = name;
    }
    places.set(id, position);
    if (off) hidden.add(id); else hidden.delete(id);
  }
}

/** The looks to offer, in the order of the library; those saved in this browser come last. */
export const offered = (looks) => Object.entries(looks).filter(([id]) => !hidden.has(id))
  .sort(([a], [b]) => (places.get(a) ?? Infinity) - (places.get(b) ?? Infinity) || 0);

/** Get the library. Without it the editor goes on with the copy from last time, or with its own looks. */
export async function loadLibrary() {
  const res = await fetch(`${TABLE}?select=id,kind,name,builtin,position,hidden,data&order=position,id`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`The template library answered ${res.status}`);
  rows = await res.json();
  apply(rows);
  keepCopy();
}
function keepCopy() {
  try { localStorage.setItem(COPY, JSON.stringify(rows)); } catch { /* private window or full */ }
}
try { rows = JSON.parse(localStorage.getItem(COPY) || "[]"); apply(rows); } catch (err) { console.error(err); }

// ---------- the owner's login ----------
const LOGIN = "library-login";
let login = null; // { access_token, refresh_token, expires_at, email }
try { login = JSON.parse(localStorage.getItem(LOGIN)); } catch { /* not signed in */ }
export const signedInAs = () => login?.email || null;

function keepLogin(session) {
  login = session && { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: Date.now() / 1000 + session.expires_in, email: session.user.email };
  try { if (login) localStorage.setItem(LOGIN, JSON.stringify(login)); else localStorage.removeItem(LOGIN); } catch { /* stays until the page is closed */ }
}
async function send(url, options) {
  try { return await fetch(url, { ...options, signal: AbortSignal.timeout(15000) }); } catch { throw new Error("The library can't be reached. Check the internet connection and try again."); }
}
const token = (grant, body) => send(`${SITE}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function signIn(email, password) {
  const res = await token("password", { email, password });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(answer.error_code === "invalid_credentials" ? "The email or the password is wrong." : answer.msg || `Signing in didn't work (${res.status}).`);
  keepLogin(answer);
}
export function signOut() {
  if (login) send(`${SITE}/auth/v1/logout?scope=local`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${login.access_token}` } }).catch(() => {}); // this browser forgets it either way
  keepLogin(null);
}
/** A key that still works for a minute; asks for a new one when needed. */
async function access() {
  try { login = JSON.parse(localStorage.getItem(LOGIN)) || login; } catch { /* keep the one we have */ } // another tab may have renewed it
  if (login && login.expires_at < Date.now() / 1000 + 60) {
    const res = await token("refresh_token", { refresh_token: login.refresh_token });
    if (res.ok) keepLogin(await res.json());
    else if (res.status < 500) keepLogin(null);
    else throw new Error(`The library isn't working right now (${res.status}). Try again later.`);
  }
  if (!login) throw Object.assign(new Error("Sign in again to change the library."), { signIn: true });
  return login.access_token;
}

async function write(method, query, body) {
  const res = await send(`${TABLE}${query}`, {
    method, headers: { apikey: KEY, Authorization: `Bearer ${await access()}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: body && JSON.stringify(body),
  });
  if (res.status === 401) { keepLogin(null); throw Object.assign(new Error("Sign in again to change the library."), { signIn: true }); }
  if (res.status === 403) throw new Error("This login may not change the library.");
  if (!res.ok) throw new Error(`The library didn't take it (${(await res.json().catch(() => ({}))).message || res.status}).`);
  const done = await res.json();
  if (!done.length) throw new Error("Nothing was changed. The look is gone from the library, or this login may not change it.");
  return done[0];
}
/** The owner's keys for the photo sites, as { name: value }, or null when nobody is signed in. Only the owner's login can read that table. */
export async function photoKeys() {
  if (!login) return null;
  const res = await send(`${SITE}/rest/v1/photoshop_photo_keys?select=name,value&name=in.(PEXELS_API_KEY,PIXABAY_API_KEY,UNSPLASH_ACCESS_KEY)`, { headers: { apikey: KEY, Authorization: `Bearer ${await access()}` } });
  if (!res.ok) throw new Error(`The keys for the photo sites can't be read (${res.status}).`);
  return Object.fromEntries((await res.json()).map((r) => [r.name, r.value]));
}

/** Put a recipe in the library, new or over an old one. Returns its id. */
export async function shareRecipe(recipe, id) {
  const { kind } = recipe, name = recipe.name.trim() || "My look", data = { ...recipe, name };
  const row = id ? await write("PATCH", `?id=eq.${id}`, { name, data }) : await write("POST", "", { id: `lib-${crypto.randomUUID().slice(0, 13)}`, kind, name, data });
  rows = [...rows.filter((r) => r.id !== row.id), row];
  apply(rows);
  keepCopy();
  return row.id;
}
/** Takes it out of the library. A video that already uses it keeps it until the page is closed. */
export async function unshareRecipe(id) {
  await write("DELETE", `?id=eq.${id}`);
  rows = rows.filter((r) => r.id !== id);
  apply(rows);
  keepCopy();
}
