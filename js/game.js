'use strict';

/* ---------- Отрисовка ---------- */
function levelInfo() {
  const level = Math.floor(state.xp / 300) + 1;
  return { level: level, prog: (state.xp % 300) / 300 * 100 };
}
function renderHeader() {
  $('#balance').textContent = fmt(state.balance);
  const info = levelInfo();
  $('#level').textContent = info.level;
  $('#xpfill').style.width = info.prog + '%';
  $('#streak').textContent = state.streak;
  $('#soundBtn').textContent = state.muted ? '🔇' : '🔊';
}
function renderPity() {
  const value = Math.max(0, Math.min(PITY_LIMIT, state.pity));
  $('#pityText').textContent = value + ' / ' + PITY_LIMIT + ' открытий';
  $('#pityFill').style.width = (value / PITY_LIMIT * 100) + '%';
}
function categoryColor(c) {
  return CATEGORY_COLORS[c.category] || '#5b7cff';
}
function topCaseSkin(c) {
  const rank = { blue: 1, purple: 2, pink: 3, red: 4, gold: 5 };
  return (c.pool || []).slice().sort((a, b) => (rank[b.t] - rank[a.t]) || b.name.length - a.name.length)[0] || allItems[0];
}
function caseIconHtml(c) {
  if (c.crateImage) {
    return '<img class="case-icon-img" src="' + esc(c.crateImage) + '" alt="' + esc(c.name) + '" onerror="imgErr(this)" loading="lazy">';
  }
  const top = topCaseSkin(c);
  if (!top) return '<img class="case-icon-img" src="' + IMG_PLACEHOLDER + '" alt="">';
  return '<div class="custom-case-icon" style="--case-glow:' + categoryColor(c) + '">' +
    '<div class="case-box-silhouette"></div>' +
    '<img src="' + esc(top.img) + '" alt="' + esc(top.name) + '" onerror="imgErr(this)" loading="lazy">' +
  '</div>';
}
function caseCardHtml(c) {
  return '<div class="case-card" data-case="' + c.id + '" role="button" tabindex="0" style="--case-glow:' + categoryColor(c) + '">' +
    '<div class="case-img">' + caseIconHtml(c) + '</div>' +
    '<div class="case-name">' + esc(c.name) + '</div>' +
    '<div class="case-price">' + fmt(c.price) + '</div>' +
    '<div class="case-pool-count">' + (c.pool || []).length + ' скинов</div>' +
  '</div>';
}
function renderCases() {
  const categories = [...new Set(CASES.map((c) => c.category))];
  if (categories.indexOf(activeCategory) === -1) activeCategory = categories[0];
  $('#categoryTabs').innerHTML = categories.map((category) =>
    '<button class="category-tab ' + (category === activeCategory ? 'active' : '') + '" data-category="' + esc(category) + '">' + esc(category) + '</button>'
  ).join('');
  const visible = CASES.filter((c) => c.category === activeCategory);
  let html = visible.map(caseCardHtml).join('');
  html += '<a class="case-card sponsor" href="' + TG_URL + '" target="_blank" rel="noopener" style="--case-glow:#e4ae39">' +
    '<span class="sponsor-badge">РЕКЛАМА</span>' +
    '<div class="case-name">Спонсорский кейс</div>' +
    '<div class="sponsor-text">Здесь может быть ваш проект —<br><b>@TersyPC</b></div>' +
  '</a>';
  $('#casesGrid').innerHTML = html;
}
function renderCaseDetail(c) {
  if (!c) return;
  currentCase = c;
  $('#casesCatalog').hidden = true;
  $('#caseDetail').hidden = false;
  $('#detailCaseName').textContent = c.name;
  $('#detailCasePrice').textContent = fmt(c.price);
  $('#detailCaseIcon').style.setProperty('--case-glow', categoryColor(c));
  $('#detailCaseIcon').innerHTML = caseIconHtml(c);
  $('#bigOpenBtn').textContent = 'Открыть за ' + fmt(c.price);
  $('#bigOpenBtn').disabled = isSpinning;
  $('#gameCaseName').textContent = '— ' + c.name;
  $('#game').classList.add('active');
  if (!isSpinning) {
    cancelAnimationFrame(tickRAF);
    spinCtx = null;
    strip.innerHTML = Array.from({ length: 24 }, () => stripItemHtml(pickDrop(c))).join('');
    strip.style.transition = 'none';
    strip.style.transform = 'translate3d(0,0,0)';
  }
  $('#caseSkinGrid').innerHTML = (c.pool || []).map((item) => {
    const rule = DROP_RULES[item.t];
    const min = Math.max(10, Math.round(c.price * rule.min));
    const max = Math.max(10, Math.round(c.price * rule.max));
    return '<div class="case-skin-card t-' + item.t + '">' +
      '<img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)" loading="lazy">' +
      '<div class="skin-name">' + esc(item.name) + '</div>' +
      '<div class="skin-tier">' + esc(TIER_LABEL[item.t]) + '<br>' + fmt(min) + '–' + fmt(max) + '</div>' +
    '</div>';
  }).join('');
}
function openCaseScreen(c) {
  if (!c) return;
  if (isBusy()) { toast('Дождитесь завершения текущей анимации'); return; }
  switchTab('cases');
  renderCaseDetail(c);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function showCasesCatalog() {
  $('#caseDetail').hidden = true;
  $('#casesCatalog').hidden = false;
  if (!isSpinning) currentCase = null;
}
function switchTab(tab) {
  if (spinSession && tab !== activeTab) finishActiveSpin();
  if (contractSession && tab !== activeTab) finishActiveContract();
  if (battleSession && tab !== activeTab) finishActiveBattle();
  activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === 'tab-' + tab));
  document.querySelectorAll('.nav-tab').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  if (tab === 'inventory') renderInventory();
  if (tab === 'upgrade') renderUpgrade();
  if (tab === 'contracts') renderContract();
  if (tab === 'battle') renderBattle();
  if (tab === 'bonuses') renderBonus();
}
async function loadCrates() {
  for (const url of CRATE_API_URLS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data)) continue;
      const byName = new Map(data.map((crate) => [crate.name, crate]));
      CASES.forEach((c) => {
        const crateName = CRATE_MAP[c.id];
        const crate = crateName ? byName.get(crateName) : null;
        c.crateImage = (crate && crate.image) || CRATE_FALLBACK_IMAGES[c.id] || null;
      });
      renderCases();
      if (currentCase && !$('#caseDetail').hidden) renderCaseDetail(currentCase);
      return true;
    } catch (e) { /* следующий источник */ }
  }
  CASES.forEach((c) => { c.crateImage = CRATE_FALLBACK_IMAGES[c.id] || null; });
  renderCases();
  return false;
}
function renderInventory() {
  const grid = $('#invGrid');
  $('#invCount').textContent = state.inventory.length;
  $('#navInventoryCount').textContent = state.inventory.length;
  $('#invEmpty').style.display = state.inventory.length ? 'none' : 'block';
  grid.innerHTML = state.inventory.map((it) =>
    '<div class="inv-item t-' + it.t + '">' +
      '<img src="' + esc(it.img) + '" alt="" onerror="imgErr(this)" loading="lazy">' +
      '<div class="inv-name">' + esc(it.name) + '</div>' +
      '<div class="inv-price">' + fmt(it.price) + '</div>' +
      '<button data-sell="' + esc(it.uid) + '">Продать</button>' +
    '</div>'
  ).join('');
  renderContract();
}
function renderBonus() {
  const btn = $('#bonusBtn');
  const left = BONUS_COOLDOWN - (Date.now() - state.lastBonus);
  if (left > 0) {
    const seconds = Math.ceil(left / 1000);
    btn.disabled = true;
    btn.textContent = '+250$ через ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  } else {
    btn.disabled = false;
    btn.textContent = '+250$ Бесплатный бонус';
  }
}

/* ---------- Содержимое кейса ---------- */
function showContent(c) {
  if (!c) return;
  $('#contentTitle').textContent = c.name;
  $('#contentMeta').textContent = 'Цена кейса: ' + fmt(c.price) + ' · возможных предметов: ' + (c.pool || []).length;
  let html = '';
  for (const tier of TIERS) {
    const items = poolForTier(c, tier);
    if (!items.length) continue;
    const chance = caseChance(c, tier);
    const rule = DROP_RULES[tier];
    const min = Math.max(10, Math.round(c.price * rule.min));
    const max = Math.max(10, Math.round(c.price * rule.max));
    html += '<div class="content-group"><div class="content-group-title t-' + tier + '">' +
      esc(TIER_LABEL[tier]) + ' · ' + chance + '% · ' + fmt(min) + '–' + fmt(max) + '</div>';
    html += items.map((item) =>
      '<div class="content-item"><img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)" loading="lazy"><span>' + esc(item.name) + '</span></div>'
    ).join('');
    html += '</div>';
  }
  $('#contentList').innerHTML = html || '<div class="content-empty">Пул формируется...</div>';
  $('#contentModal').classList.add('active');
}
function closeContent() { $('#contentModal').classList.remove('active'); }

/* ---------- Рулетка кейса ---------- */
const strip = $('#strip');
const roulette = $('#roulette');
const SPIN_DURATION = 4500;
let spinCtx = null;
let tickRAF = 0;
let spinSession = null;
let spinTimer = 0;
function stripItemHtml(it) {
  return '<div class="r-item t-' + it.t + '">' +
    '<img src="' + esc(it.img) + '" alt="" onerror="imgErr(this)">' +
    '<span>' + esc(it.name) + '</span></div>';
}
function getStripTx() {
  const tr = getComputedStyle(strip).transform;
  if (!tr || tr === 'none') return 0;
  const matrix3d = tr.match(/matrix3d\(([^)]+)\)/);
  if (matrix3d) return parseFloat(matrix3d[1].split(',')[12]) || 0;
  const matrix = tr.match(/matrix\(([^)]+)\)/);
  return matrix ? (parseFloat(matrix[1].split(',')[4]) || 0) : 0;
}
function tickLoop() {
  if (!spinCtx || !isSpinning) return;
  const { containerW, itemW, gap } = spinCtx;
  const tx = getStripTx();
  const idx = Math.round((containerW / 2 - tx - itemW / 2) / (itemW + gap));
  const now = performance.now();
  if (idx !== tickLoop.lastIdx && now - tickLoop.lastTime > 40) {
    playTick();
    tickLoop.lastIdx = idx;
    tickLoop.lastTime = now;
  }
  tickRAF = requestAnimationFrame(tickLoop);
}
function openCase(c) {
  if (isBusy()) return;
  if (!c || !c.pool || !c.pool.length) { toast('Пул кейса ещё формируется'); return; }
  if (state.balance < c.price) { toast('Недостаточно средств. Заберите бонус или промокод'); return; }
  audioCtx();
  state.balance -= c.price;
  saveState();
  renderHeader();
  startSpin(c);
}
function startSpin(c) {
  isSpinning = true;
  currentCase = c;
  $('#bigOpenBtn').disabled = true;
  const forced = state.pity >= PITY_LIMIT - 1 ? (Math.random() < 0.5 ? 'red' : 'gold') : null;
  const winner = pickDrop(c, forced);
  const session = { winner: winner, caseData: c, finished: false, onTransitionEnd: null };
  spinSession = session;
  if (spinTimer) clearTimeout(spinTimer);
  if (forced) toast('Pity: гарантированный ' + (winner.t === 'gold' ? 'Нож / Перчатки' : 'Тайный'));

  const items = [];
  for (let i = 0; i < 59; i++) items.push(pickDrop(c));
  items.push(winner);
  strip.innerHTML = items.map(stripItemHtml).join('');
  $('#game').classList.add('active');
  $('#gameCaseName').textContent = '— ' + c.name;
  $('#game').scrollIntoView({ behavior: 'smooth', block: 'center' });

  const first = strip.firstElementChild;
  const itemW = first ? first.getBoundingClientRect().width : 110;
  const gap = 8;
  const containerW = roulette.getBoundingClientRect().width;
  const targetIndex = items.length - 1;
  const txStart = containerW / 2 - itemW / 2;
  const txTarget = containerW / 2 - (targetIndex * (itemW + gap) + itemW / 2);
  spinCtx = { containerW: containerW, itemW: itemW, gap: gap };
  strip.style.transition = 'none';
  strip.style.transform = 'translate3d(' + txStart + 'px,0,0)';
  void strip.offsetWidth;

  session.onTransitionEnd = function onEnd() {
    strip.removeEventListener('transitionend', session.onTransitionEnd);
    finishSpin(session);
  };
  strip.addEventListener('transitionend', session.onTransitionEnd);
  /* Timeout не зависит от transitionend и requestAnimationFrame в фоновой вкладке. */
  spinTimer = setTimeout(() => finishSpin(session), SPIN_DURATION);

  requestAnimationFrame(() => {
    if (spinSession !== session || session.finished) return;
    strip.style.transition = 'transform ' + SPIN_DURATION + 'ms cubic-bezier(0.12, 0.75, 0.08, 1)';
    strip.style.transform = 'translate3d(' + txTarget + 'px,0,0)';
    tickLoop.lastIdx = -1;
    tickLoop.lastTime = 0;
    cancelAnimationFrame(tickRAF);
    tickRAF = requestAnimationFrame(tickLoop);
  });
}
function finishActiveSpin() {
  if (spinSession && !spinSession.finished) finishSpin(spinSession);
}
function finishSpin(session) {
  if (!session || session.finished || spinSession !== session) return;
  session.finished = true;
  if (spinTimer) {
    clearTimeout(spinTimer);
    spinTimer = 0;
  }
  if (session.onTransitionEnd) strip.removeEventListener('transitionend', session.onTransitionEnd);
  cancelAnimationFrame(tickRAF);
  spinCtx = null;
  isSpinning = false;
  spinSession = null;
  $('#bigOpenBtn').disabled = false;

  const winner = session.winner;
  const c = session.caseData;
  const last = strip.lastElementChild;
  if (last) last.classList.add('win');
  playWin(winner.t);
  state.inventory.push({
    uid: Date.now() + '-' + Math.floor(Math.random() * 1e6),
    name: winner.name, t: winner.t, price: winner.price, img: winner.img, k: winner.k
  });
  state.opens++;
  state.streak++;
  state.xp += 20 + TIERS.indexOf(winner.t) * 15;
  state.pity = (winner.t === 'red' || winner.t === 'gold') ? 0 : Math.min(PITY_LIMIT, state.pity + 1);
  saveState();
  renderHeader();
  renderPity();
  renderInventory();
  renderUpgrade();
  setTimeout(() => showResult(winner, c), 600);
}
function showResult(winner, c) {
  const card = $('#resultCard');
  card.className = 'result-card t-' + winner.t;
  $('#resultImg').src = winner.img;
  $('#resultImg').onerror = function () { imgErr(this); };
  $('#resultName').textContent = winner.name;
  $('#resultPrice').textContent = fmt(winner.price);
  $('#resultTier').textContent = TIER_LABEL[winner.t] || '';
  $('#jackpot').style.display = (winner.t === 'gold' || winner.k) ? 'block' : 'none';
  $('#againBtn').textContent = 'Открыть ещё (' + fmt(c.price) + ')';
  $('#modal').classList.add('active');
}
function closeModal() { $('#modal').classList.remove('active'); }

/* ---------- Бонус и промокоды ---------- */
function claimBonus() {
  const left = BONUS_COOLDOWN - (Date.now() - state.lastBonus);
  if (left > 0) return;
  state.balance += BONUS_AMOUNT;
  state.lastBonus = Date.now();
  saveState();
  renderHeader();
  renderBonus();
  toast('+' + BONUS_AMOUNT + '$ зачислены на баланс');
}
function claimPromo() {
  const input = $('#promoInput');
  const entered = input.value.trim();
  if (!entered) { toast('Введите промокод'); return; }
  const canonical = Object.keys(PROMO_CODES).find((code) => code.toLowerCase() === entered.toLowerCase());
  if (!canonical) { toast('Промокод не найден'); return; }
  if (state.promoUsed.indexOf(canonical) !== -1) { toast('Этот промокод уже использован'); return; }
  state.balance += PROMO_CODES[canonical];
  state.promoUsed.push(canonical);
  saveState();
  renderHeader();
  input.value = '';
  toast('Промокод активирован: +' + fmt(PROMO_CODES[canonical]));
}

/* ---------- Инвентарь ---------- */
function sellItem(uid) {
  if (upgradeSpinning || contractSpinning || battleSpinning) { toast('Сначала завершите текущую анимацию'); return; }
  const idx = state.inventory.findIndex((item) => item.uid === uid);
  if (idx === -1) return;
  const item = state.inventory[idx];
  state.balance += item.price;
  state.inventory.splice(idx, 1);
  saveState();
  renderHeader();
  renderInventory();
  renderUpgrade();
  toast('Продано: ' + item.name + ' за ' + fmt(item.price));
}
function sellAll() {
  if (upgradeSpinning || contractSpinning || battleSpinning) { toast('Сначала завершите текущую анимацию'); return; }
  if (!state.inventory.length) { toast('Инвентарь пуст'); return; }
  const sum = state.inventory.reduce((sum, item) => sum + item.price, 0);
  state.balance += sum;
  state.inventory = [];
  saveState();
  renderHeader();
  renderInventory();
  renderUpgrade();
  toast('Инвентарь продан за ' + fmt(sum));
}

/* ---------- Апгрейд: визуальные карточки ---------- */
let upgradeSourceUid = null;
let upgradeTargetName = null;
let upgradeMultiplier = '2';
function upgradeTargets() {
  return allItems.slice().sort((a, b) => Number(b.k) - Number(a.k) || a.name.localeCompare(b.name)).slice(0, 300);
}
function getUpgradeSource() {
  if (!state.inventory.some((item) => item.uid === upgradeSourceUid)) upgradeSourceUid = state.inventory.length ? state.inventory[0].uid : null;
  return state.inventory.find((item) => item.uid === upgradeSourceUid) || null;
}
function getUpgradeTarget() {
  const targets = upgradeTargets();
  if (!targets.some((item) => item.name === upgradeTargetName)) upgradeTargetName = targets.length ? targets[0].name : null;
  return allItems.find((item) => item.name === upgradeTargetName) || null;
}
function upgradeFee(source, multiplier) {
  return Math.max(10, Math.round(source.price * (Number(multiplier) - 1) * 0.5));
}
function upgradeTargetValue(source, multiplier) {
  return Math.max(10, Math.round(source.price * Number(multiplier)));
}
function upgradeCardHtml(item, type) {
  const selected = type === 'source' ? item.uid === upgradeSourceUid : item.name === upgradeTargetName;
  const attr = type === 'source' ? 'data-upgrade-source="' + esc(item.uid) + '"' : 'data-upgrade-target="' + esc(item.name) + '"';
  return '<div class="upgrade-skin-card t-' + item.t + (selected ? ' selected' : '') + '" ' + attr + '>' +
    '<img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)" loading="lazy">' +
    '<div class="upgrade-skin-name">' + esc(item.name) + '</div>' +
    '<div class="upgrade-skin-price">' + (type === 'source' ? fmt(item.price) : esc(TIER_LABEL[item.t])) + '</div>' +
  '</div>';
}
function updateUpgradePreview() {
  const source = getUpgradeSource();
  const chance = UPGRADE_CHANCES[upgradeMultiplier] || 50;
  const wheel = $('#upgradeWheel');
  wheel.style.background = 'conic-gradient(from 0deg,#7dffa8 0deg ' + (chance * 3.6) + 'deg,#7a2530 ' + (chance * 3.6) + 'deg 360deg)';
  if (!source) {
    $('#upgradePreview').textContent = 'Добавьте скин в инвентарь';
    return;
  }
  const fee = upgradeFee(source, upgradeMultiplier);
  $('#upgradePreview').innerHTML = 'Ставка: <b>' + fmt(fee) + '</b> · Шанс: <b>' + chance + '%</b><br>Ценность результата: <b>' + fmt(upgradeTargetValue(source, upgradeMultiplier)) + '</b><br><span style="color:#ff8a8a">Проигрыш: исходный скин сгорает</span>';
}
function renderUpgrade() {
  getUpgradeSource();
  getUpgradeTarget();
  $('#upgradeInventoryCards').innerHTML = state.inventory.length ? state.inventory.map((item) => upgradeCardHtml(item, 'source')).join('') : '<div class="content-empty">Инвентарь пуст</div>';
  $('#upgradeTargetCards').innerHTML = upgradeTargets().map((item) => upgradeCardHtml(item, 'target')).join('');
  document.querySelectorAll('#upgradeMultipliers .multiplier-btn').forEach((button) => button.classList.toggle('active', button.dataset.multiplier === upgradeMultiplier));
  $('#upgradeBtn').disabled = isBusy() || !state.inventory.length || !upgradeTargetName;
  updateUpgradePreview();
}
function spinUpgrade() {
  if (isBusy()) return;
  const source = getUpgradeSource();
  const target = getUpgradeTarget();
  if (!source) { toast('Выберите скин из инвентаря'); return; }
  if (!target) { toast('Выберите желаемый скин'); return; }
  const fee = upgradeFee(source, upgradeMultiplier);
  if (state.balance < fee) { toast('Недостаточно средств для ставки'); return; }
  state.balance -= fee;
  saveState();
  renderHeader();
  upgradeSpinning = true;
  renderUpgrade();
  const chance = UPGRADE_CHANCES[upgradeMultiplier] || 50;
  const success = Math.random() * 100 < chance;
  const wheel = $('#upgradeWheel');
  wheel.style.transition = 'none';
  wheel.style.transform = 'rotate(0deg)';
  void wheel.offsetWidth;
  const successDeg = chance * 3.6;
  const angle = success ? Math.random() * successDeg : successDeg + Math.random() * (360 - successDeg);
  const rotation = 1800 - angle;
  wheel.style.transition = 'transform 3s cubic-bezier(0.12,0.75,0.08,1)';
  wheel.style.transform = 'rotate(' + rotation + 'deg)';
  playTick();
  setTimeout(() => finishUpgrade(source, target, upgradeMultiplier, success, fee), 3200);
}
function finishUpgrade(source, target, multiplier, success, fee) {
  upgradeSpinning = false;
  renderBattle();
  const idx = state.inventory.findIndex((item) => item.uid === source.uid);
  if (idx === -1) {
    renderInventory();
    renderUpgrade();
    toast('Исходный скин уже недоступен');
    return;
  }
  state.inventory.splice(idx, 1);
  if (success) {
    const value = upgradeTargetValue(source, multiplier);
    state.inventory.push({
      uid: Date.now() + '-' + Math.floor(Math.random() * 1e6),
      name: target.name, t: target.t, price: value, img: target.img, k: target.k
    });
    playWin(target.t);
    toast('Апгрейд успешен: ' + target.name + ' · ' + fmt(value));
  } else {
    playTick();
    toast('Не вышло. Ставка ' + fmt(fee) + ' и исходный скин сгорели');
  }
  saveState();
  renderHeader();
  renderInventory();
  renderUpgrade();
}
