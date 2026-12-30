// 이 브라우저(localStorage)에만 저장한다. 밖으로 보내는 코드는 없다.
import { SEED_ITEMS } from './seed.js';
import { normalizeItem, validateItem } from './validate.js';

export const KEY = 'corner-coffee-voice-manual:v1';
const LOG_MAX = 100;

const fresh = () => ({ items: structuredClone(SEED_ITEMS), log: [], sound: true, current: null });

function load() {
  let raw;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* 깨졌거나 막힌 저장소는 견본으로 시작 */ }
  if (!raw || !Array.isArray(raw.items)) return fresh();
  const items = raw.items.map(normalizeItem).filter((x) => x.id && !Object.keys(validateItem(x)).length);
  const log = (Array.isArray(raw.log) ? raw.log : []).filter((x) => x && typeof x.q === 'string' && Number.isFinite(x.at));
  const current = raw.current && typeof raw.current === 'object' ? raw.current : null;
  return { items, log, sound: raw.sound !== false, current };
}

export let state = load();
export const reload = () => { state = load(); };

/** 저장에 실패하면 false. 화면에는 그대로 남지만 새로 열면 사라진다. */
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export function reset() { state = fresh(); return save(); }
export function addLog(entry) { state.log = [entry, ...state.log].slice(0, LOG_MAX); }
export const newId = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
