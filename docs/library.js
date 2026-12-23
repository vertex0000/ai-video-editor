// The template library: a public table in Supabase, so that every browser offers the same looks (see library/templates.sql).
// A row either changes the settings of a look the editor can draw itself (builtin), or holds a whole recipe.
import { STYLES } from "./core.js?v=11";
import { FONTS } from "./draw.js?v=11";
import { ICONS } from "./icons.js?v=11";
import { TRANSITIONS } from "./transitions.js?v=11";
import { TEMPLATES, BACKS } from "./scenes.js?v=11";
import { readRecipe, register } from "./recipe.js?v=11";

// This key is meant to be public: with it the table can be read, never changed.
const URL = "https://fvvqwyjipqucqupwmqkz.supabase.co/rest/v1/templates?select=id,kind,name,builtin,position,hidden,data&order=position,id";
const KEY = "sb_publishable_3NPxNcMwCJ3qTPiq7ZJ0XQ_mCBcXekG";
const COPY = "library"; // the last library this browser got, for when there is no connection

export const shared = new Map(); // id -> recipe, for the looks that only the library has
const hidden = new Set(), places = new Map();
const LOOKS = { caption: STYLES, scene: TEMPLATES, transition: TRANSITIONS };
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

function apply(rows) {
  hidden.clear();
  places.clear();
  for (const id of shared.keys()) hidden.add(id); // shown again below if it is still in the library
  for (const { id, kind, name, builtin, position, hidden: off, data } of rows) {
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
  const res = await fetch(URL, { headers: { apikey: KEY }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`The template library answered ${res.status}`);
  const rows = await res.json();
  apply(rows);
  try { localStorage.setItem(COPY, JSON.stringify(rows)); } catch { /* private window or full */ }
}
try { apply(JSON.parse(localStorage.getItem(COPY) || "[]")); } catch (err) { console.error(err); }
