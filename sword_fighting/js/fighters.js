/* ---------------- FIGHTERS ---------------- */
/* A fighter carries its own copy of every string and colour the UI needs, so
   neither the combat code nor the renderer has to ask "is this the player?".
   That question used to be answered by `f === player` in six different places,
   which meant every new combat effect had to be written twice. */
function createFighter(x, facing, colors, weapon, maxHp, isPlayer, labels) {
  const w = WEAPONS[weapon];
  return {
    isPlayer,                            // only the human side shakes the camera
    x, facing, colors, weapon, labels,
    hp: maxHp, maxHp, stamina: w.maxStamina, visStamina: w.maxStamina, maxStamina: w.maxStamina, staminaDelay: 0, staminaRegenRamp: 0, special: null, specialUsed: false, specialFade: 0, specialReadyPulse: 0, wasSpecialReady: true, walkPhase: 0, moving: false,
    attackTimer: 0.6 + Math.random(), attackTime: 0,
    attackDuration: w.attackDuration, attacking: false, hasHit: false,
    hitFlash: 0, phase: Math.random() * 6.28, ko: false,
    airY: 0, vy: 0, kbVx: 0, grounded: true,
    critAttack: false,
    blockTime: 0, blockRecoil: 0, blockRecoilPower: 1, vulnTime: 0, blockSuccess: false, blockCooldown: 0,
    stunTime: 0, attackCooldown: 0, attackCooldownMax: 0,
    blockReadyPulse: 0, attackReadyPulse: 0,
    deadFade: 1, deathRelic: null,
    jumpTimer: 1.5 + Math.random() * 2,
    activeDagger: 0, patrolTimer: 0, patrolDir: Math.random() < 0.5 ? -1 : 1,
    aiMode: 'approach', aiModeTimer: 0,
    swingReacted: false, expectBlockTimer: 0,
    hits: 0, crits: 0, blocks: 0,
    comboWindow: 0, d2Unlock: 0      // dagger combo state (① = 0, ② = 1)
  };
}

// Wraps a fighter smoothly when it walks off the left or right edge of the arena.
function wrapX(x) {
  const m = ARENA.wrapMargin;
  const span = W + m * 2;
  if (x < -m) return x + span;
  if (x > W + m) return x - span;
  return x;
}

// Both fighters always turn to face each other (including after wrapping sides).
function isDaggerSpecialLock(f) {
  return !!(f.special && f.special.kind === 'dagger' && (f.special.phase === 'dash' || f.special.phase === 'barrage'));
}
function isFrozenByBarrage(f) {
  const opp = f === player ? ai : player;
  return !!(opp.special && opp.special.kind === 'dagger' && opp.special.phase === 'barrage');
}

function updateFacing() {
  if (isDaggerSpecialLock(player) || isDaggerSpecialLock(ai)) return;
  if (player.x === ai.x) return;
  player.facing = ai.x > player.x ? 1 : -1;
  ai.facing = -player.facing;
}

// YOU on the left (facing right), the Enemy on the right (facing left).
const player = createFighter(300, 1, {
  primary: '#2471a3', dark: '#154360', light: PALETTE.blueLight, accent: PALETTE.steelLight, bar: PALETTE.blueLight
}, 'sword', 100, true, {
  blocked: '🛡️ BLOCKED! ENEMY STUNNED!',
  critPrefix: '💥 CRITICAL! -',
  winTitle: 'YOU WIN!',
  winText: 'The blue swordsman defeats the Enemy!'
});
const ai = createFighter(660, -1, {
  primary: PALETTE.redDark, dark: '#7b241c', light: PALETTE.redLight, accent: PALETTE.gold, bar: PALETTE.redLight
}, 'sword', AI_MAX_HP, false, {
  blocked: '🛡️ BLOCKED! YOU ARE STUNNED!',
  critPrefix: '💥 ENEMY CRITICAL! -',
  winTitle: 'ENEMY WINS!',
  winText: 'The red Enemy swordsman defeats you. Try a different weapon!'
});

// The axe reaches further than the sword; the daggers reach least of all.
function fighterReach(f) { return ATTACK_RANGE + WEAPONS[f.weapon].reach; }
function inRange(a, b) { return Math.abs(b.x - a.x) < fighterReach(a); }
function isFalling(f) { return !f.grounded && f.vy < -50; }

// Daggers are the only weapon with a second blade, and therefore the only one
// with a combo. Asking the weapon keeps that fact in the data table instead of
// spread over six `weapon === 'dagger'` comparisons in combat, AI and HUD code.
function hasCombo(f) { return WEAPONS[f.weapon].daggerCombo === true; }

// Which blade of the dagger pair this swing lands with (② is the heavier one).
function hasRage(f) { return !!(f.special && f.special.kind === 'axe'); }

function swingDamage(f) {
  const w = WEAPONS[f.weapon];
  const base = (hasCombo(f) && f.activeDagger === 1) ? w.dmg2 : w.dmg;
  return hasRage(f) ? Math.round(base * 1.3) : base;
}

// Critical hits cost 1.5x the weapon's normal cooldown.
function critCooldown(w) { return w.cooldown * CRIT_COOLDOWN_MULT; }

// Keeps attackCooldownMax in sync so the HP-bar stopwatch shows exact progress.
function setAttackCooldown(f, seconds) {
  const cd = hasRage(f) ? seconds / 1.5 : seconds;
  f.attackCooldown = cd;
  f.attackCooldownMax = cd;
}

