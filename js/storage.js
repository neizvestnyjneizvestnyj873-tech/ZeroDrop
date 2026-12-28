'use strict';

/* Base64 + FNV-1a checksum защищают сейв от случайной порчи. Старый JSON читается как legacy-формат. */
function saveChecksum(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
}
function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  }
  return btoa(binary);
}
function base64ToUtf8(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function encodeSave(value) {
  const payload = utf8ToBase64(JSON.stringify(value));
  return 'v2.' + payload + '.' + saveChecksum(payload);
}
function decodeSave(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (text.charAt(0) === '{') return JSON.parse(text);
  const parts = text.split('.');
  if (parts.length !== 3 || parts[0] !== 'v2') return null;
  if (saveChecksum(parts[1]) !== parts[2]) return null;
  return JSON.parse(base64ToUtf8(parts[1]));
}
function loadState() {
  const base = Object.assign({}, DEFAULT_STATE, { inventory: [], promoUsed: [] });
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const saved = decodeSave(raw);
    if (!saved || typeof saved !== 'object') return base;
    const number = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
    return {
      balance: number(saved.balance, 500),
      xp: number(saved.xp, 0),
      opens: number(saved.opens, 0),
      streak: number(saved.streak, 0),
      inventory: Array.isArray(saved.inventory) ? saved.inventory : [],
      lastBonus: number(saved.lastBonus, 0),
      muted: !!saved.muted,
      pity: Math.max(0, Math.min(PITY_LIMIT, number(saved.pity, 0))),
      promoUsed: Array.isArray(saved.promoUsed) ? saved.promoUsed : []
    };
  } catch (e) {
    return base;
  }
}
function saveState() {
  try { localStorage.setItem(SAVE_KEY, encodeSave(state)); } catch (e) {}
}
