'use strict';

/* ---------- События ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) finishActiveAnimations();
});
window.addEventListener('blur', finishActiveAnimations);

$('#mainNav').addEventListener('click', (e) => {
  const button = e.target.closest('[data-tab]');
  if (button) switchTab(button.dataset.tab);
});
$('#categoryTabs').addEventListener('click', (e) => {
  const button = e.target.closest('[data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  renderCases();
});
$('#casesGrid').addEventListener('click', (e) => {
  const card = e.target.closest('[data-case]');
  if (card) openCaseScreen(CASES.find((c) => c.id === card.dataset.case));
});
$('#casesGrid').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const card = e.target.closest('[data-case]');
  if (card) { e.preventDefault(); openCaseScreen(CASES.find((c) => c.id === card.dataset.case)); }
});
$('#backToCases').addEventListener('click', showCasesCatalog);
$('#bigOpenBtn').addEventListener('click', () => { if (currentCase) openCase(currentCase); });
$('#gameContentBtn').addEventListener('click', () => showContent(currentCase));
$('#contentClose').addEventListener('click', closeContent);
$('#contentModal').addEventListener('click', (e) => { if (e.target.id === 'contentModal') closeContent(); });
$('#invGrid').addEventListener('click', (e) => {
  const button = e.target.closest('[data-sell]');
  if (button) sellItem(button.dataset.sell);
});
$('#sellAllBtn').addEventListener('click', sellAll);
$('#bonusBtn').addEventListener('click', claimBonus);
$('#promoBtn').addEventListener('click', claimPromo);
$('#promoInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') claimPromo(); });
$('#closeBtn').addEventListener('click', () => { closeModal(); switchTab('inventory'); });
$('#againBtn').addEventListener('click', () => { closeModal(); if (currentCase) openCase(currentCase); });
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
$('#soundBtn').addEventListener('click', () => {
  state.muted = !state.muted;
  saveState();
  renderHeader();
  if (!state.muted) playTick();
});
$('#upgradeInventoryCards').addEventListener('click', (e) => {
  const card = e.target.closest('[data-upgrade-source]');
  if (!card || upgradeSpinning) return;
  upgradeSourceUid = card.dataset.upgradeSource;
  renderUpgrade();
});
$('#upgradeTargetCards').addEventListener('click', (e) => {
  const card = e.target.closest('[data-upgrade-target]');
  if (!card || upgradeSpinning) return;
  upgradeTargetName = card.dataset.upgradeTarget;
  renderUpgrade();
});
$('#upgradeMultipliers').addEventListener('click', (e) => {
  const button = e.target.closest('[data-multiplier]');
  if (!button || upgradeSpinning) return;
  upgradeMultiplier = button.dataset.multiplier;
  renderUpgrade();
});
$('#upgradeBtn').addEventListener('click', spinUpgrade);
$('#contractInventoryCards').addEventListener('click', (e) => {
  const card = e.target.closest('[data-contract-uid]');
  if (card) toggleContract(card.dataset.contractUid);
});
$('#contractAutoBtn').addEventListener('click', autoSelectContract);
$('#contractClearBtn').addEventListener('click', clearContract);
$('#contractBtn').addEventListener('click', startContract);
$('#battleCasePicker').addEventListener('click', (e) => {
  const button = e.target.closest('[data-battle-case]');
  if (button) selectBattleCase(button.dataset.battleCase);
});
$('#battleBtn').addEventListener('click', startBattle);
$('#battleResult').addEventListener('click', (e) => {
  if (e.target.closest('[data-battle-inventory]')) switchTab('inventory');
});
setInterval(renderBonus, 1000);

/* ---------- Старт ---------- */
buildCasePools();
renderHeader();
renderPity();
renderCases();
renderInventory();
renderBonus();
renderUpgrade();
renderContract();
renderBattle();
switchTab('cases');
loadCrates();
loadItems().then((ok) => {
  if (!ok) return;
  buildCasePools();
  renderCases();
  if (currentCase && !$('#caseDetail').hidden) renderCaseDetail(currentCase);
  renderUpgrade();
  renderContract();
  renderBattle();
});
