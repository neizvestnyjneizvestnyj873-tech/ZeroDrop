'use strict';

/* ---------- Контракты обмена ---------- */
function makeInventoryItem(item, price) {
  return {
    uid: Date.now() + '-' + Math.floor(Math.random() * 1e6),
    name: item.name, t: item.t, price: Math.max(10, Math.round(price)),
    img: item.img, k: !!item.k
  };
}
function contractItems() {
  return Array.from(contractSelected)
    .map((uid) => state.inventory.find((item) => item.uid === uid))
    .filter(Boolean);
}
function contractTargetTier(items) {
  const ranks = items.map((item) => TIERS.indexOf(item.t)).filter((rank) => rank >= 0);
  if (!ranks.length) return null;
  const highest = Math.max.apply(null, ranks);
  return highest >= TIERS.length - 1 ? null : TIERS[highest + 1];
}
function contractRange(items) {
  if (!items.length) return null;
  const average = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0) / items.length;
  const min = Math.max(10, Math.round(average * 1.5));
  const max = Math.max(min + 10, Math.round(average * 3));
  return { min: min, max: max };
}
function contractCardHtml(item) {
  const selected = contractSelected.has(item.uid);
  const order = selected ? Array.from(contractSelected).indexOf(item.uid) + 1 : 0;
  return '<div class="upgrade-skin-card contract-skin-card t-' + item.t + (selected ? ' selected' : '') + '" data-contract-uid="' + esc(item.uid) + '">' +
    (selected ? '<span class="contract-order">' + order + '</span>' : '') +
    '<img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)" loading="lazy">' +
    '<div class="upgrade-skin-name">' + esc(item.name) + '</div>' +
    '<div class="upgrade-skin-price">' + fmt(item.price) + '</div>' +
  '</div>';
}
function renderContract() {
  const valid = new Set(state.inventory.map((item) => item.uid));
  contractSelected.forEach((uid) => { if (!valid.has(uid)) contractSelected.delete(uid); });
  $('#contractInventoryCards').innerHTML = state.inventory.length
    ? state.inventory.map(contractCardHtml).join('')
    : '<div class="content-empty">Инвентарь пуст</div>';
  const items = contractItems();
  const tier = contractTargetTier(items);
  const range = contractRange(items);
  const sum = items.reduce((total, item) => total + (Number(item.price) || 0), 0);
  $('#contractCount').textContent = contractSelected.size + ' / 10';
  $('#contractPreview').innerHTML = 'Выбрано: <b>' + items.length + '</b> / 10<br>Общая ценность: <b>' + fmt(sum) + '</b>';
  $('#contractOdds').innerHTML = tier && range
    ? 'Редкость результата: <b class="t-' + tier + '">' + esc(TIER_LABEL[tier]) + '</b><br>Стоимость дропа: <b>' + fmt(range.min) + '–' + fmt(range.max) + '</b><br><span>На один уровень выше самого редкого выбранного скина</span>'
    : (items.length ? 'Выбран золотой скин: более высокой редкости нет' : 'Диапазон появится после выбора скинов');
  $('#contractBtn').disabled = isBusy() || items.length !== 10 || !tier;
}
function hideContractResult() {
  const result = $('#contractResult');
  result.hidden = true;
  result.innerHTML = '';
}
function toggleContract(uid) {
  if (isBusy()) return;
  if (contractSelected.has(uid)) {
    contractSelected.delete(uid);
  } else {
    if (contractSelected.size >= 10) { toast('Можно выбрать только 10 скинов'); return; }
    contractSelected.add(uid);
  }
  hideContractResult();
  renderContract();
}
function autoSelectContract() {
  if (isBusy()) return;
  const candidates = state.inventory.filter((item) => item.t !== 'gold').sort((a, b) => a.price - b.price);
  if (candidates.length < 10) { toast('Нужно не менее 10 скинов ниже золотой редкости'); return; }
  contractSelected = new Set(candidates.slice(0, 10).map((item) => item.uid));
  hideContractResult();
  renderContract();
}
function clearContract() {
  if (contractSpinning) return;
  contractSelected.clear();
  hideContractResult();
  renderContract();
}
function startContract() {
  if (isBusy()) return;
  const items = contractItems();
  if (items.length !== 10) { toast('Выберите ровно 10 скинов'); return; }
  const tier = contractTargetTier(items);
  if (!tier) { toast('Из золотой редкости нельзя получить более высокую редкость'); return; }
  const pool = allItems.filter((item) => item.t === tier);
  if (!pool.length) { toast('Пул результата ещё формируется'); return; }
  const range = contractRange(items);
  const template = pool[Math.floor(Math.random() * pool.length)];
  const price = Math.floor(range.min + Math.random() * (range.max - range.min + 1));
  const session = { finished: false, uids: items.map((item) => item.uid), result: makeInventoryItem(template, price) };
  contractSession = session;
  contractSpinning = true;
  hideContractResult();
  renderContract();
  audioCtx();
  const wheel = $('#contractWheel');
  wheel.style.transition = 'none';
  wheel.style.transform = 'rotate(0deg)';
  void wheel.offsetWidth;
  wheel.style.transition = 'transform 3s cubic-bezier(.12,.75,.08,1)';
  wheel.style.transform = 'rotate(' + (1440 + Math.random() * 720) + 'deg)';
  playTick();
  contractTimer = setTimeout(() => finishContract(session), 3200);
}
function showContractResult(item) {
  const result = $('#contractResult');
  result.hidden = false;
  result.className = 'mode-result t-' + item.t;
  result.innerHTML = '<img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)">' +
    '<div class="mode-result-name">' + esc(item.name) + '</div>' +
    '<div class="mode-result-price">' + fmt(item.price) + '</div>' +
    '<div class="result-tier">' + esc(TIER_LABEL[item.t]) + '</div>';
}
function finishContract(session) {
  if (!session || session.finished || contractSession !== session) return;
  session.finished = true;
  contractSpinning = false;
  contractSession = null;
  if (contractTimer) { clearTimeout(contractTimer); contractTimer = 0; }
  const missing = session.uids.some((uid) => !state.inventory.some((item) => item.uid === uid));
  if (missing) {
    toast('Набор скинов изменился. Обмен отменён');
    renderInventory();
    return;
  }
  state.inventory = state.inventory.filter((item) => session.uids.indexOf(item.uid) === -1);
  state.inventory.push(session.result);
  contractSelected.clear();
  saveState();
  renderHeader();
  renderInventory();
  renderUpgrade();
  playWin(session.result.t);
  showContractResult(session.result);
}
function finishActiveContract() {
  if (contractSession && !contractSession.finished) finishContract(contractSession);
}

/* ---------- Case Battle с ботом ---------- */
function battleCase() {
  return CASES.find((item) => item.id === battleCaseId) || CASES[0];
}
function battleItemHtml(item, label) {
  return '<div class="battle-result-item t-' + item.t + '">' +
    '<div class="battle-item-name">' + esc(label) + '</div>' +
    '<img src="' + esc(item.img) + '" alt="" onerror="imgErr(this)">' +
    '<div class="battle-item-name">' + esc(item.name) + '</div>' +
    '<div class="battle-item-price">' + fmt(item.price) + '</div>' +
  '</div>';
}
function renderBattle() {
  const c = battleCase();
  $('#battleCasePicker').innerHTML = CASES.map((item) =>
    '<button class="battle-case-option ' + (item.id === c.id ? 'active' : '') + '" data-battle-case="' + item.id + '"><b>' + esc(item.name) + '</b>' + fmt(item.price) + '</button>'
  ).join('');
  $('#battleBtn').textContent = 'Начать битву за ' + fmt(c.price);
  $('#battleBtn').disabled = isBusy() || state.balance < c.price;
  if (!battleSpinning) {
    const playerPreview = Array.from({ length: 18 }, () => pickDrop(c));
    const botPreview = Array.from({ length: 18 }, () => pickDrop(c));
    $('#battlePlayerStrip').innerHTML = playerPreview.map(stripItemHtml).join('');
    $('#battleBotStrip').innerHTML = botPreview.map(stripItemHtml).join('');
    [$('#battlePlayerStrip'), $('#battleBotStrip')].forEach((stripElement) => {
      stripElement.style.transition = 'none';
      stripElement.style.transform = 'translate3d(0,0,0)';
    });
    $('#battlePlayerLabel').textContent = 'Ожидание битвы';
    $('#battleBotLabel').textContent = 'Виртуальный соперник';
  }
}
function selectBattleCase(id) {
  if (isBusy()) return;
  battleCaseId = id;
  $('#battleResult').hidden = true;
  renderBattle();
}
function startBattle() {
  if (isBusy()) return;
  const c = battleCase();
  if (!c.pool || !c.pool.length) { toast('Пул кейса ещё формируется'); return; }
  if (state.balance < c.price) { toast('Недостаточно средств для битвы'); return; }
  audioCtx();
  state.balance -= c.price;
  saveState();
  renderHeader();
  const forced = state.pity >= PITY_LIMIT - 1 ? (Math.random() < 0.5 ? 'red' : 'gold') : null;
  const session = { finished: false, caseData: c, player: pickDrop(c, forced), bot: pickDrop(c) };
  battleSession = session;
  battleSpinning = true;
  $('#battleResult').hidden = true;
  renderBattle();
  const playerItems = Array.from({ length: 30 }, () => pickDrop(c));
  const botItems = Array.from({ length: 30 }, () => pickDrop(c));
  playerItems.push(session.player);
  botItems.push(session.bot);
  const playerStrip = $('#battlePlayerStrip');
  const botStrip = $('#battleBotStrip');
  playerStrip.innerHTML = playerItems.map(stripItemHtml).join('');
  botStrip.innerHTML = botItems.map(stripItemHtml).join('');
  const containerW = playerStrip.parentElement.getBoundingClientRect().width || 320;
  const first = playerStrip.firstElementChild;
  const itemW = first ? first.getBoundingClientRect().width : 92;
  const gap = 8;
  const targetIndex = playerItems.length - 1;
  const txStart = containerW / 2 - itemW / 2;
  const txTarget = containerW / 2 - (targetIndex * (itemW + gap) + itemW / 2);
  [playerStrip, botStrip].forEach((stripElement) => {
    stripElement.style.transition = 'none';
    stripElement.style.transform = 'translate3d(' + txStart + 'px,0,0)';
  });
  void playerStrip.offsetWidth;
  requestAnimationFrame(() => {
    if (battleSession !== session || session.finished) return;
    [playerStrip, botStrip].forEach((stripElement) => {
      stripElement.style.transition = 'transform 3500ms cubic-bezier(0.12,0.75,0.08,1)';
      stripElement.style.transform = 'translate3d(' + txTarget + 'px,0,0)';
    });
  });
  battleTimer = setTimeout(() => finishBattle(session), 3700);
  battleTickTimer = setInterval(playTick, 140);
}
function showBattleResult(session, playerWon) {
  const result = $('#battleResult');
  result.hidden = false;
  result.innerHTML = '<div class="battle-result-title" style="color:' + (playerWon ? '#7dffa8' : '#ff8a8a') + '">' +
    (playerWon ? 'Победа! Вы забрали оба предмета' : 'Бот забрал оба предмета') + '</div>' +
    '<div class="battle-result-grid">' + battleItemHtml(session.player, 'Вы') + battleItemHtml(session.bot, 'Бот') + '</div>' +
    '<button class="open-btn" data-battle-inventory>В инвентарь</button>';
  $('#battlePlayerLabel').textContent = playerWon ? 'Победа · получено 2 предмета' : 'Поражение';
  $('#battleBotLabel').textContent = playerWon ? 'Ваш дроп забран' : 'Победа бота · забрал оба предмета';
}
function finishBattle(session) {
  if (!session || session.finished || battleSession !== session) return;
  session.finished = true;
  battleSpinning = false;
  battleSession = null;
  if (battleTimer) { clearTimeout(battleTimer); battleTimer = 0; }
  if (battleTickTimer) { clearInterval(battleTickTimer); battleTickTimer = 0; }
  const player = session.player;
  const bot = session.bot;
  const playerWon = player.price >= bot.price;
  if (playerWon) {
    state.inventory.push(makeInventoryItem(player, player.price), makeInventoryItem(bot, bot.price));
  }
  state.opens++;
  state.streak++;
  state.xp += 20 + TIERS.indexOf(player.t) * 15;
  state.pity = (player.t === 'red' || player.t === 'gold') ? 0 : Math.min(PITY_LIMIT, state.pity + 1);
  saveState();
  renderHeader();
  renderPity();
  renderInventory();
  renderUpgrade();
  renderBattle();
  playWin(playerWon ? player.t : bot.t);
  showBattleResult(session, playerWon);
}
function finishActiveBattle() {
  if (battleSession && !battleSession.finished) finishBattle(battleSession);
}
function finishActiveAnimations() {
  finishActiveSpin();
  finishActiveContract();
  finishActiveBattle();
}
