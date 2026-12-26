/* ---------------- HUD ----------------
   Writing the DOM every frame thrashes layout, so a cheap signature string
   guards every update: if nothing meaningful changed, touch nothing.        */
/* HUD STATUS LINE
   The message is chosen by the first matching rule, so this list IS the
   priority order and that order is load-bearing: a stun has to be reported
   before the block that caused it, and both before the attack cooldown that
   the block then triggered. Reordering these rows changes what the player is
   told, so treat them like a table, not like a chain to tidy up.          */
const STATUS_RULES = [
  [() => gameState === 'setup',
   () => '🛡️ Pick your weapon and the Enemy weapon, then press START MATCH.'],
  [() => gameState === 'over',
   () => winnerTitle.textContent + ' Pick new weapons, then NEXT MATCH.'],
  [() => player.stunTime > 0, () => '⭐ YOU ARE STUNNED!'],
  [() => ai.stunTime > 0, () => '⭐ ENEMY STUNNED! Hit it now!'],
  [() => player.blockTime > 0, () => '🛡️ BLOCKING — waiting for the Enemy to strike!'],
  [() => ai.blockTime > 0, () => '🛡️ ENEMY IS BLOCKING! Hitting it will stun YOU!'],
  [() => player.vulnTime > 0, () => '⚠️ YOU ARE VULNERABLE — the Enemy is pouncing!'],
  [() => ai.vulnTime > 0, () => '⚠️ ENEMY IS VULNERABLE — you deal 1.5× damage!'],
  [() => isFalling(player), () => '💥 Falling — press J now for a CRITICAL!'],
  [() => hasCombo(player) && player.comboWindow > 0 && player.d2Unlock > 0,
   () => iconHtml('dagger') + ' Combo open — stab ② is almost ready...'],
  [() => hasCombo(player) && player.comboWindow > 0,
   () => iconHtml('dagger') + ' STAB ② NOW — or the combo resets to ①!'],
  [() => player.attackCooldown > 0,
   () => iconHtml(player.weapon) + ' Attack recovering... ' + player.attackCooldown.toFixed(1) + 's'],
  [() => aiMove < 0, () => '🔴 The Enemy is closing in!'],
  [() => aiMove > 0, () => '🔴 The Enemy is backing off.']
];

function computeStatusText() {
  const rule = STATUS_RULES.find(r => r[0]());
  return rule ? rule[1]() : iconHtml(player.weapon) + ' Attack ready — press J to strike!';
}

/* Writing the DOM every frame thrashes layout, so one cheap signature string
   guards the whole HUD: if nothing meaningful changed, touch nothing. */
let lastHUD = '';
function updateSpecialIconEl(el, f, side, showIcons, showKey) {
  if (!el) return;
  const show = showIcons && (!f.specialUsed || !!f.special || f.specialFade > 0.005);
  if (!show) {
    if (el._vis !== false) { el.style.display = 'none'; el._vis = false; }
    return;
  }
  if (el._vis !== true) { el.style.display = 'block'; el._vis = true; }
  const echoEl = el.children[0];
  const img = el.children[1];
  const keyEl = el.children[2];
  const isBurning = !!(f.special || f.specialUsed);
  const ready = isSpecialReady(f);
  const ic = SPECIAL_ICONS[f.weapon];
  const useDimBake = !isBurning && !ready && !!ic.idleDim;
  const wantSrc = isBurning ? ic.burn : useDimBake ? ic.idleDim : ic.idle;
  if (el._src !== wantSrc) { img.src = wantSrc; el._src = wantSrc; }
  const cls = 'special-hud ' + side + (isBurning ? ' active' : ready ? ' ready' : (useDimBake ? ' dim' : ' dim filter-fallback'));
  if (el._cls !== cls) { el.className = cls; el._cls = cls; }
  const op = (f.specialUsed && !f.special) ? f.specialFade.toFixed(3) : '';
  if (el._op !== op) { el.style.opacity = op; el._op = op; }
  const kVis = (!isBurning && showKey) ? '' : 'none';
  if (el._kVis !== kVis) { keyEl.style.display = kVis; el._kVis = kVis; }

  // Ready pulse echo on special ability icon (1.0x -> 1.5x, 80% -> 0% over 0.42s).
  if (!isBurning && f.specialReadyPulse > 0) {
    const p = 1 - f.specialReadyPulse / READY_PULSE_TIME;
    const ease = 1 - (1 - p) * (1 - p);
    const scale = 1 + ease * 0.5;
    const eOp = (0.8 * (1 - ease)).toFixed(3);
    const eTf = 'scale(' + scale.toFixed(3) + ')';
    if (el._eSrc !== SPECIAL_ICONS[f.weapon].idle) { echoEl.src = SPECIAL_ICONS[f.weapon].idle; el._eSrc = SPECIAL_ICONS[f.weapon].idle; }
    if (el._eVis !== true) { echoEl.style.display = 'block'; el._eVis = true; }
    echoEl.style.transform = eTf;
    echoEl.style.opacity = eOp;
  } else if (el._eVis !== false) {
    echoEl.style.display = 'none';
    el._eVis = false;
  }
}

const hudPrev = {
  php: -1, ahp: -1, acd: -1, bcd: -1, pw: '', aw: '', gs: '',
  cw: false, d2: false, ps: false, as: false, pb: false, ab: false,
  pv: false, av: false, pf: false, am: 99
};
function refreshHUD() {
  const blackout = (player.special && player.special.kind === 'dagger' && player.special.phase === 'barrage') ||
                   (ai.special && ai.special.kind === 'dagger' && ai.special.phase === 'barrage');
  const showSp = fighting() && !finisher && !blackout;
  updateSpecialIconEl(pSpecialHud, player, 'left', showSp, true);
  updateSpecialIconEl(aSpecialHud, ai, 'right', showSp, gameMode === '2p' && !net.role);

  const php = Math.ceil(player.hp), ahp = Math.ceil(ai.hp);
  const acd = Math.round(player.attackCooldown * 10);
  const bcd = Math.round(player.blockCooldown * 10);
  const cw = player.comboWindow > 0, d2 = player.d2Unlock > 0;
  const ps = player.stunTime > 0, as = ai.stunTime > 0;
  const pb = player.blockTime > 0, ab = ai.blockTime > 0;
  const pv = player.vulnTime > 0, av = ai.vulnTime > 0;
  const pf = isFalling(player);
  if (lastHUD && hudPrev.php === php && hudPrev.ahp === ahp &&
      hudPrev.acd === acd && hudPrev.bcd === bcd &&
      hudPrev.pw === player.weapon && hudPrev.aw === ai.weapon &&
      hudPrev.gs === gameState && hudPrev.cw === cw && hudPrev.d2 === d2 &&
      hudPrev.ps === ps && hudPrev.as === as && hudPrev.pb === pb &&
      hudPrev.ab === ab && hudPrev.pv === pv && hudPrev.av === av &&
      hudPrev.pf === pf && hudPrev.am === aiMove) return;
  lastHUD = '1';
  hudPrev.php = php; hudPrev.ahp = ahp; hudPrev.acd = acd; hudPrev.bcd = bcd;
  hudPrev.pw = player.weapon; hudPrev.aw = ai.weapon; hudPrev.gs = gameState;
  hudPrev.cw = cw; hudPrev.d2 = d2; hudPrev.ps = ps; hudPrev.as = as;
  hudPrev.pb = pb; hudPrev.ab = ab; hudPrev.pv = pv; hudPrev.av = av;
  hudPrev.pf = pf; hudPrev.am = aiMove;

  const status = computeStatusText();
  if (statusEl.innerHTML !== status) statusEl.innerHTML = status;
}

