'use strict';

let activeTab = 'cases';


let state = loadState();
let allItems = FALLBACK.map((f, i) => ({
  id: 'fb' + i,
  name: f.n,
  t: f.t,
  img: f.i,
  k: !!f.k,
  weapon: f.w || f.n.split('|')[0].replace('★', '').trim(),
  category: f.c || (f.k ? 'Knives' : 'Rifles')
}));
let isSpinning = false;
let upgradeSpinning = false;
let contractSpinning = false;
let battleSpinning = false;
let contractSession = null;
let battleSession = null;
let contractTimer = 0;
let battleTimer = 0;
let battleTickTimer = 0;
let contractSelected = new Set();
let battleCaseId = CASES[0].id;
let currentCase = null;
let activeCategory = 'Классические';

function isBusy() {
  return isSpinning || upgradeSpinning || contractSpinning || battleSpinning;
}


const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('ru-RU') + '$';
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- Звук ---------- */
let actx = null;
function audioCtx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function beep(freq, start, dur, type, vol) {
  const a = audioCtx();
  if (!a || state.muted) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type || 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.06, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  o.connect(g); g.connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.02);
}
function playTick() { beep(1400, 0, 0.04, 'square', 0.04); }
function playWin(tier) {
  const rare = tier === 'gold' || tier === 'red';
  const notes = rare ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784];
  notes.forEach((f, i) => beep(f, i * 0.11, 0.22, 'triangle', 0.12));
  if (tier === 'gold') beep(2093, notes.length * 0.11, 0.5, 'sine', 0.1);
}

/* ---------- API и offline-данные ---------- */
function tierFromApi(s) {
  const cat = (s.category && s.category.name) || '';
  if (cat === 'Knives' || cat === 'Gloves') return 'gold';
  const id = (s.rarity && s.rarity.id) || '';
  const name = (s.rarity && s.rarity.name) || '';
  if (id === 'rarity_contraband_weapon' || name === 'Contraband') return 'gold';
  if (id === 'rarity_ancient' || id === 'rarity_ancient_weapon' || name === 'Covert' || name === 'Extraordinary') return 'red';
  if (id === 'rarity_legendary_weapon' || name === 'Classified') return 'pink';
  if (id === 'rarity_mythical_weapon' || name === 'Restricted') return 'purple';
  return 'blue';
}
function mapApiItem(s) {
  const cat = (s.category && s.category.name) || '';
  return {
    id: s.id || s.name,
    name: s.name,
    t: tierFromApi(s),
    img: s.image,
    k: cat === 'Knives' || cat === 'Gloves',
    weapon: (s.weapon && s.weapon.name) || '',
    category: cat
  };
}
async function loadItems() {
  const allowed = ['Rifles', 'Pistols', 'SMGs', 'Heavy', 'Knives', 'Gloves'];
  for (const url of API_URLS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data)) continue;
      const seen = new Set();
      const items = [];
      for (const s of data) {
        if (!s || !s.image || !s.name || !s.weapon || !s.category) continue;
        const cat = s.category.name;
        if (allowed.indexOf(cat) === -1 || seen.has(s.name)) continue;
        seen.add(s.name);
        items.push(mapApiItem(s));
      }
      if (items.length > 100) {
        allItems = items;
        return true;
      }
    } catch (e) { /* следующий источник */ }
  }
  return false;
}

/* ---------- Уникальные пулы кейсов ---------- */
function themeMatches(theme, item) {
  if (theme === 'heavy') return item.category === 'Heavy';
  if (theme === 'rifle') return item.category === 'Rifles';
  if (theme === 'smg') return item.category === 'SMGs';
  if (theme === 'pistol') return item.category === 'Pistols';
  if (theme === 'neon') return /neon|prisma|cyber|revolution/i.test(item.name);
  if (theme === 'bloody') return /bloody|blood|redline|red/i.test(item.name);
  if (theme === 'high') return item.t === 'red' || item.t === 'pink';
  if (theme === 'esports') return item.category === 'Heavy' || item.category === 'SMGs';
  return true;
}
function selectDiverse(items, count) {
  const buckets = {};
  TIERS.forEach((tier) => { buckets[tier] = []; });
  items.forEach((item) => { if (buckets[item.t]) buckets[item.t].push(item); });
  TIERS.forEach((tier) => buckets[tier].sort((a, b) => a.name.localeCompare(b.name)));
  const result = [];
  let guard = 0;
  while (result.length < count && TIERS.some((tier) => buckets[tier].length) && guard++ < 1000) {
    for (const tier of TIERS) {
      if (buckets[tier].length && result.length < count) result.push(buckets[tier].shift());
    }
  }
  return result;
}
function buildCasePools() {
  CASES.forEach((c) => { c.crateImage = CRATE_FALLBACK_IMAGES[c.id] || c.crateImage || null; });
  const used = new Set();
  const knives = allItems.filter((item) => item.category === 'Knives');
  const gloves = allItems.filter((item) => item.category === 'Gloves');
  const bonusKnives = knives.slice(0, 4);
  const bonusGloves = gloves.slice(0, 2);

  /* Оружейные кейсы резервируют свой оружейный пул, чтобы не пересекаться с остальными. */
  CASES.filter((c) => c.weapon || c.poolCategory === 'Pistols').forEach((c) => {
    const matches = allItems.filter((item) => !item.k && (c.weapon ? item.weapon === c.weapon : item.category === 'Pistols'));
    const core = selectDiverse(matches, c.price >= 2500 ? 14 : 12);
    core.forEach((item) => used.add(item.name));
    const bonus = bonusKnives.length ? bonusKnives : allItems.filter((item) => item.k).slice(0, 4);
    c.pool = core.concat(bonus);
  });

  /* Ножевой и перчаточный кейсы состоят только из своего типа предметов. */
  CASES.filter((c) => c.special === 'knife' || c.special === 'gloves').forEach((c) => {
    const source = c.special === 'knife' ? knives : gloves;
    const core = source.length ? source : allItems.filter((item) => item.k);
    const extra = c.special === 'gloves' ? bonusKnives : [];
    c.pool = core.concat(extra);
    c.dropTable = [['gold', 100]];
  });

  /* Остальные кейсы получают непересекающиеся ядра по 12–14 предметов + редкий бонус. */
  CASES.filter((c) => !c.weapon && c.poolCategory !== 'Pistols' && !c.special).forEach((c) => {
    let candidates = allItems.filter((item) => !item.k && !used.has(item.name) && themeMatches(c.theme, item));
    const covered = ['blue', 'purple', 'pink', 'red'].every((tier) => candidates.some((item) => item.t === tier));
    if (candidates.length < 12 || !covered) candidates = allItems.filter((item) => !item.k && !used.has(item.name));
    const core = selectDiverse(candidates, c.price >= 6000 ? 14 : 12);
    core.forEach((item) => used.add(item.name));
    const bonus = (c.price >= 6000 ? bonusGloves.concat(bonusKnives) : bonusKnives).slice(0, 2);
    c.pool = core.concat(bonus.length ? bonus : allItems.filter((item) => item.k).slice(0, 2));
  });

  /* Gold в любом кейсе — только ножи и перчатки. */
  CASES.forEach((c) => {
    c.pool = (c.pool || []).filter((item) => item.t !== 'gold' || item.k);
  });
}

function poolForTier(c, tier) {
  return (c.pool || []).filter((item) => item.t === tier);
}
function caseTable(c) {
  if (c.dropTable) return c.dropTable;
  const available = TIERS.filter((tier) => poolForTier(c, tier).length);
  return STANDARD_DROP_TABLE.filter(([tier]) => available.indexOf(tier) !== -1);
}
function caseChance(c, tier) {
  const table = caseTable(c);
  const total = table.reduce((sum, entry) => sum + entry[1], 0);
  const entry = table.find(([name]) => name === tier);
  return entry && total ? Math.round(entry[1] / total * 1000) / 10 : 0;
}
function priceForCaseDrop(tier, casePrice) {
  const rule = DROP_RULES[tier];
  const value = casePrice * (rule.min + Math.random() * (rule.max - rule.min));
  return Math.max(10, Math.round(value));
}
function pickDrop(c, forcedTier) {
  const poolAll = c.pool && c.pool.length ? c.pool : allItems;
  let tier = null;

  /* Pity выбирает красный или золотой предмет только если он есть в пуле кейса. */
  if (forcedTier) {
    const other = forcedTier === 'red' ? 'gold' : 'red';
    const choices = [forcedTier, other].filter((name) => poolAll.some((item) => item.t === name));
    if (choices.length) tier = choices[Math.floor(Math.random() * choices.length)];
  }

  if (!tier) {
    const table = caseTable(c).filter(([name]) => poolAll.some((item) => item.t === name));
    const total = table.reduce((sum, entry) => sum + entry[1], 0);
    let r = Math.random() * total;
    tier = table.length ? table[0][0] : 'blue';
    for (const [name, weight] of table) {
      r -= weight;
      if (r <= 0) { tier = name; break; }
    }
  }

  let pool = poolAll.filter((item) => item.t === tier);
  if (!pool.length) {
    const fallback = poolAll[Math.floor(Math.random() * poolAll.length)] || allItems[0];
    return Object.assign({}, fallback, { price: priceForCaseDrop(fallback.t, c.price) });
  }
  const item = pool[Math.floor(Math.random() * pool.length)];
  return Object.assign({}, item, { price: priceForCaseDrop(tier, c.price) });
}
