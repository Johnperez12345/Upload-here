// localStorage persistence for published games, the avatar, the studio draft and best times.
// TO ADD CLOUD SAVES LATER: keep these function signatures and swap the bodies
// for fetch() calls to a backend; the rest of the app does not touch localStorage.
import { DEFAULT_AVATAR, sanitizeAvatar } from './avatar.js';

const KEYS = {
  games: 'blockforge:games:v1',
  avatar: 'blockforge:avatar:v1',
  draft: 'blockforge:studio-draft:v1',
  best: 'blockforge:best-times:v1',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/** Throws if storage is full or unavailable, so callers can show an error. */
function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ---- Published games
export function loadPublishedGames() {
  const list = read(KEYS.games, []);
  if (!Array.isArray(list)) return [];
  return list.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.objects));
}

export function getPublishedGame(id) {
  return loadPublishedGames().find((g) => g.id === id) || null;
}

export function savePublishedGame(game) {
  const list = loadPublishedGames();
  const i = list.findIndex((g) => g.id === game.id);
  if (i >= 0) list[i] = game;
  else list.unshift(game);
  write(KEYS.games, list);
  return game;
}

export function deletePublishedGame(id) {
  write(KEYS.games, loadPublishedGames().filter((g) => g.id !== id));
}

// ---- Avatar
export function loadAvatar() {
  return sanitizeAvatar({ ...DEFAULT_AVATAR, ...read(KEYS.avatar, {}) });
}

export function saveAvatar(cfg) {
  const clean = sanitizeAvatar(cfg);
  try { write(KEYS.avatar, clean); } catch { /* ignore */ }
  return clean;
}

// ---- Studio draft (autosaved work in progress)
export function loadDraft() {
  const d = read(KEYS.draft, null);
  return d && Array.isArray(d.objects) ? d : null;
}

export function saveDraft(draft) {
  try { write(KEYS.draft, draft); return true; } catch { return false; }
}

// ---- Best times per game
export function getBestTime(gameId) {
  const all = read(KEYS.best, {});
  const v = all && typeof all === 'object' ? all[gameId] : undefined;
  return typeof v === 'number' ? v : null;
}

export function recordBestTime(gameId, seconds) {
  const all = read(KEYS.best, {}) || {};
  const prev = typeof all[gameId] === 'number' ? all[gameId] : null;
  const isNew = prev === null || seconds < prev;
  if (isNew) {
    all[gameId] = Math.round(seconds * 10) / 10;
    try { write(KEYS.best, all); } catch { /* ignore */ }
  }
  return { best: isNew ? seconds : prev, isNew };
}
