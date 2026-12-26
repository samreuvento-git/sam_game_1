/* ---------------- AI ---------------- */
// Picks a deliberate pause before the Enemy's next swing, scaled by difficulty.
function armAISwing(f) {
  const punish = player.vulnTime > 0 || player.stunTime > 0;
  const d = getDiff();
  // Dagger combo window open: follow up promptly with stab ②.
  if (hasCombo(f) && f.comboWindow > 0 && !punish) {
    f.attackTimer = Math.max(0.05, f.d2Unlock) + Math.random() * 0.12;
    return;
  }
  if (!inRange(f, player)) { f.attackTimer = 0.14 + Math.random() * 0.14; return; }
  if (punish) { f.attackTimer = 0.04 + Math.random() * 0.10; return; }
  f.attackTimer = d.attackPause[0] + Math.random() * d.attackPause[1];
}

/* The dagger ① -> ② combo, in ONE place.
   Both the human attack path and the AI attack path call this; what differs
   between them is only *when* they decide to swing, never *what* the combo
   does. It used to be duplicated, and the two copies had already drifted once
   (the AI re-armed its own swings and ignored the cooldowns, producing an
   endless flurry). Stab ② exists only inside the window that ① opened; miss
   it and the combo is gone and you start over on ①.
   Applies the combo state and the cooldown, and returns the slot used.      */
function startDaggerSwing(f, w) {
  if (f.d2Unlock <= 0 && f.comboWindow > 0) {   // window open -> stab ②
    f.comboWindow = 0;
    setAttackCooldown(f, w.d1Lockout);          // ① needs a moment to come back
    startSwing(f, false, 1);
    return 1;
  }
  f.comboWindow = w.comboWindow;                // stab ①, re-open the window
  f.d2Unlock = w.d2Unlock;
  setAttackCooldown(f, w.cooldown);
  startSwing(f, false, 0);
  return 0;
}

// The Enemy follows the same rules as the player and times swings smarter:
// never whiffs far out of range and usually waits out the player's block.
function spendStamina(f, cost, skipDelay) {
  f.stamina = Math.max(-100, f.stamina - cost);
  if (!skipDelay) {
    f.staminaDelay = STAMINA_DELAY;
    f.staminaRegenRamp = 0;
  }
}
function fighterSpeedMult(f) {
  if (f.special) {
    if (f.special.kind === 'sword') {
      // Ramp 0.5x -> 1.5x over TORNADO_DUR, capped by the stamina fraction at
      // use: at 60% the cap is 0.5x (no ramp), at 100% the full 1.5x is reached.
      const k = clamp(f.special.t / TORNADO_DUR, 0, 1);
      return 0.5 + (TORNADO_SPEED_MAX - 0.5) * k * f.special.stamFrac;
    }
    if (f.special.kind === 'axe') return WEAPONS.axe.speedMult * 1.5;
    if (f.special.kind === 'dagger') return 0;
  }
  return WEAPONS[f.weapon].speedMult * (f.stamina < 0 ? 0.5 : 1);
}

// Special moves (activated by E for P1 / O for P2) require >= 60% stamina;
// higher stamina directly extends their duration or strike count. Every
// special can be used ONCE per battle and costs ALL of the user's stamina,
// even when it misses or is blocked.
function isSpecialReady(f) {
  return !f.special && !f.specialUsed && f.stunTime <= 0 && f.blockTime <= 0 &&
         f.stamina >= f.maxStamina * SPECIAL_MIN_FRAC;
}

function tryFighterSpecial(f) {
  if (!fighting() || player.ko || ai.ko) return;
  if (!isSpecialReady(f)) return;
  f.specialReadyPulse = 0; f.wasSpecialReady = false;
  f.specialUsed = true;
  f.specialFade = 1;

  f.attacking = false;
  f.critAttack = false;
  ensureAudio();

  if (f.weapon === 'sword') {
    // Speed-ramp cap: the fraction of stamina the tornado was started with.
    const stamFrac = clamp((f.stamina / f.maxStamina - SPECIAL_MIN_FRAC) / (1 - SPECIAL_MIN_FRAC), 0, 1);
    f.special = { kind: 'sword', t: 0, dmgTimer: 0.199, dmgDealt: 0, blkDrainTimer: 0.099, spin: 0, blkCount: 0,
                  dur: TORNADO_DUR, startStam: f.stamina, stamFrac, vx: 0, bend: 0, skidTimer: 0 };
    playSpecialTornado();
    floatText(f.x, FX.y.block - 10, '🌀 TORNADO!', FX.text.crit);
  } else if (f.weapon === 'axe') {
    const frac = clamp((f.stamina / f.maxStamina - SPECIAL_MIN_FRAC) / (1 - SPECIAL_MIN_FRAC), 0, 1);
    const dur = 3.0 + 2.0 * frac; // 3.0s at 60% stamina -> 5.0s at 100% stamina
    f.special = { kind: 'axe', t: 0, dur, startStam: f.stamina, emberTimer: 0 };
    shake = Math.max(shake, 7);
    playSpecialRage();
    spawnParticles(f.x, FX.y.torso, 22, PALETTE.flashRed);
    floatText(f.x, FX.y.block - 10, '🔥 RAGE!', FX.text.crit);
  } else {
    // Dagger Dash Barrage: crouch 0.5s (vulnerable), then dash through for 0.1s.
    // Drains ALL stamina down to -10 up front — hit, blocked, or whiffed.
    f.stamina = -10;
    f.staminaDelay = STAMINA_DELAY;
    f.staminaRegenRamp = 0;
    f.special = {
      kind: 'dagger', phase: 'crouch', t: 0, dashT: 0, passedUnblocked: false, dir: f.facing,
      dashDist: W * DAGGER_DASH_DIST_FRAC, dashStartX: f.x,
      hitsLeft: DAGGER_BARRAGE_HITS, hitTimer: 0, afterimages: [], slashFx: []
    };
    playSpecialDaggerCrouch();
    floatText(f.x, FX.y.block - 10, '⚡ DASH BARRAGE!', FX.text.crit);
  }
}

function drainSpecialStamina(f, sp, drainTo, endAt) {
  const k = clamp(sp.t / sp.dur, 0, 1);
  f.stamina = Math.max(-100, Math.min(f.stamina, sp.startStam - (sp.startStam - drainTo) * k));
  f.staminaDelay = STAMINA_DELAY;
  f.staminaRegenRamp = 0;
  if (sp.t >= sp.dur) {
    f.stamina = Math.max(-100, Math.min(f.stamina, endAt));
    f.special = null;
    return true;
  }
  return false;
}

// Tornado ends with a 360-degree windy burst and launches nearby foes smoothly away into the air.
function burstTornadoEnd(f, target, sp) {
  const baseY = GROUND - f.airY;
  const bend = sp.bend || 0;
  const gusts = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const hFrac = (i % 5) / 4;
    const horiz = i < 10;
    const ang = horiz
      ? (side > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.65
      : (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    gusts.push({
      x0: bend * hFrac * hFrac + side * (12 + Math.random() * 20),
      y0: -18 - hFrac * 136,
      ang,
      speed: horiz ? (290 + Math.random() * 210) : (200 + Math.random() * 190),
      len: horiz ? (46 + Math.random() * 44) : (32 + Math.random() * 34),
      curl: (Math.random() - 0.5) * 26,
      w: horiz ? 2.6 : 2.0,
      col: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#dff4ff' : '#8ed2f7')
    });
  }
  tornadoEvaps.push({ x: f.x, y: baseY, bend, spin: sp.spin, gusts, t: 0, dur: 0.56 });

  const colors = ['#ffffff', '#e8f7ff', '#9ed9f7', '#d7ccc8', '#6e4726'];
  const count = 44;
  const room = MAX_PARTICLES - particles.length;
  const n = count < room ? count : room;
  for (let i = 0; i < n; i++) {
    const hFrac = (i % 6) / 5;
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const spd = 210 + Math.random() * 300;
    const bx = f.x + bend * hFrac * hFrac + (Math.random() - 0.5) * 26;
    const by = baseY - 14 - hFrac * 144;
    const life = 0.40 + Math.random() * 0.30;
    particles.push({
      x: bx, y: by,
      vx: Math.cos(ang) * spd * 1.18,
      vy: Math.sin(ang) * spd - 55,
      life, max: life,
      size: 2.2 + Math.random() * 3.4,
      color: colors[i % colors.length],
      gravity: 110
    });
  }
  playSlash();
  shake = Math.max(shake, 5);

  if (target && !target.ko) {
    const direct = Math.abs(target.x - f.x);
    const span = W + ARENA.wrapMargin * 2;
    const gap = Math.min(direct, span - direct);
    if (gap <= fighterReach(f) + 35) {
      const pushDir = (direct <= span - direct)
        ? (target.x >= f.x ? 1 : -1)
        : (target.x >= f.x ? -1 : 1);
      if (target.blockTime > 0) {
        // Blocking stops the tornado blowback completely.
        target.blockSuccess = true;
        playTun();
        spawnParticles(target.x, FX.y.torso, 14, PALETTE.blockBlue);
        floatText(target.x, FX.y.block, '🛡️ BLOCKED!', FX.text.block);
      } else {
        const wt = WEAPONS[target.weapon].weight;
        const dist = 52 / wt;
        target.kbVx = pushDir * dist * 7.5;
        const launchVy = Math.round(390 / Math.sqrt(wt));
        target.vy = Math.max(target.vy, launchVy);
        target.airY = Math.max(target.airY, 2);
        target.grounded = false;
        spawnParticles(target.x, FX.y.landing, 12, '#dff4ff');
      }
    }
  }
}

function updateFighterSpecial(f, target, dt) {
  const sp = f.special;
  if (!sp || !fighting() || f.ko || target.ko || f.stunTime > 0) {
    if (f.special && f.stunTime > 0) f.special = null;
    return;
  }
  sp.t += dt;

  if (sp.kind === 'sword') {
    sp.spin += dt * 22 * fighterSpeedMult(f);
    // Fixed 2.5s spin: drains ALL stamina smoothly down to -10 (exhausted on expiry).
    if (drainSpecialStamina(f, sp, -10, -10)) { burstTornadoEnd(f, target, sp); return; }

    if (inRange(f, target)) {
      if (target.blockTime > 0) {
        // Blocking stops tornado damage without parrying/stunning spinner, at 3 stam per 0.1s.
        target.blockSuccess = true;
        sp.blkDrainTimer -= dt;
        while (sp.blkDrainTimer <= 0) {
          sp.blkDrainTimer += 0.1;
          spendStamina(target, 3);
          spawnParticles(target.x, FX.y.torso, 4, PALETTE.blockBlue);
          sp.blkCount++;
          if (sp.blkCount % 2 === 0) playTun();
          if (target.stamina < 0) {
            target.blockTime = 0;
            target.blockCooldown = BLOCK_COOLDOWN;
            break;
          }
        }
      } else {
        const hitCd = 0.36 / (0.5 + fighterSpeedMult(f)); // 0.36s at 0.5x -> 0.18s at 1.5x (50 dmg max in 2.5s)
        sp.dmgTimer -= dt;
        while (sp.dmgTimer <= 0) {
          sp.dmgTimer += hitCd;
          if (!inRange(f, target) || target.blockTime > 0 || sp.dmgDealt >= TORNADO_MAX_DMG) break;
          const dmg = Math.min(5, TORNADO_MAX_DMG - sp.dmgDealt);
          sp.dmgDealt += dmg;
          target.hp = Math.max(0, target.hp - dmg);
          f.hits++;
          target.hitFlash = Math.min(1, target.hitFlash + 0.6);
          shake = Math.max(shake, 3);
          spawnParticles(target.x, FX.y.torso, 7, PALETTE.sparkGold);
          floatText(target.x, FX.y.hit, '-' + dmg, FX.text.hit);
          playSlash();
          if (target.hp <= 0) { target.ko = true; f.special = null; endMatch(f); return; }
        }
      }
    }
    return;
  }

  if (sp.kind === 'axe') {
    // Rage lasts 3.0s-5.0s, drains stamina smoothly to 0, then immediately drops to -10 on expiry.
    sp.emberTimer -= dt;
    if (sp.emberTimer <= 0) {
      sp.emberTimer = 0.08;
      spawnParticles(f.x + (Math.random() - 0.5) * 28, GROUND - 40 - Math.random() * 60, 2, PALETTE.flashRed);
    }
    drainSpecialStamina(f, sp, 0, -10);
    return;
  }

  // Daggers special: Crouch (0.5s) -> Dash through (0.1s) -> Barrage (still crouching).
  for (let i = sp.afterimages.length - 1; i >= 0; i--) {
    sp.afterimages[i].alpha -= dt * 2.4;
    if (sp.afterimages[i].alpha <= 0) sp.afterimages.splice(i, 1);
  }

  if (sp.phase === 'crouch') {
    // Wind-up: the ninja crouches low in place for 0.5s and can be hit.
    f.moving = false;
    if (sp.t >= DAGGER_DASH_CROUCH_TIME) {
      sp.phase = 'dash';
      sp.t = 0;
      sp.dashT = 0;
      sp.dashStartX = f.x; // fixed distance measured from dash start
      sp.dir = f.facing;
      playSpecialDaggerDash();
    }
    return;
  }

  // Advance the fixed 0.1s pass-through dash continuously across dash -> barrage
  // so switching into barrage never resets dash progress or teleports backwards.
  let passed = false;
  if (sp.dashT < DAGGER_DASH_TIME) {
    const prevX = f.x;
    sp.dashT = Math.min(DAGGER_DASH_TIME, sp.dashT + dt);
    const k = sp.dashT / DAGGER_DASH_TIME;
    f.x = wrapX(sp.dashStartX + sp.dir * sp.dashDist * k);
    f.moving = k < 1;
    if (sp.afterimages.length < 6 && sp.afterimages.length * 0.018 <= sp.dashT) {
      sp.afterimages.push({ x: f.x, dir: sp.dir, alpha: 0.6 });
    }
    const span = W + ARENA.wrapMargin * 2;
    let relCurr = f.x;
    if (f.x - prevX > W * 0.5) relCurr -= span;
    else if (prevX - f.x > W * 0.5) relCurr += span;
    passed = (sp.dir > 0 && prevX < target.x && relCurr >= target.x) ||
             (sp.dir < 0 && prevX > target.x && relCurr <= target.x) ||
             (Math.abs(f.x - target.x) < 18 && sp.phase === 'dash');
  } else {
    f.moving = false;
  }

  if (sp.phase === 'dash') {
    if (passed) {
      if (target.blockTime > 0) {
        playTun();
        target.blockSuccess = true;
        target.blockRecoil = BLOCK_RECOIL_TIME;
        target.blockRecoilPower = 1.0;
        gainBlockStamina(target);
        shake = Math.max(shake, 5);
        spawnParticles(target.x, FX.y.torso, 14, PALETTE.blockBlue);
        floatText(target.x, FX.y.block, '🛡️ BLOCKED!', FX.text.block);
        f.moving = false;
        f.special = null;
        return;
      }
      sp.passedUnblocked = true;
    }
    if (sp.dashT >= DAGGER_DASH_TIME) {
      f.moving = false;
      if (sp.passedUnblocked) {
        // After the 0.1s dash finishes, freeze the opponent in place (not turned around) for the 1.0s slashes.
        sp.phase = 'barrage';
        sp.t = 0;
        sp.hitTimer = 0;
        target.moving = false;
        target.attacking = false;
        shake = Math.max(shake, 8);
        playHit();
      } else {
        // Dash ended without passing the opponent: a whiff.
        f.special = null;
        updateFacing();
      }
    }
    return;
  }

  // Barrage: hold crouched behind the opponent while super-fast dagger stabs shred them.
  sp.hitTimer -= dt;
  while (sp.hitTimer <= 0 && sp.hitsLeft > 0) {
    if (target.blockTime > 0) {
      playTun();
      target.blockSuccess = true;
      target.blockRecoil = BLOCK_RECOIL_TIME;
      target.blockRecoilPower = 1.0;
      gainBlockStamina(target);
      f.moving = false;
      f.special = null;
      return;
    }
    sp.hitTimer += DAGGER_BARRAGE_DUR / DAGGER_BARRAGE_HITS;
    sp.hitsLeft--;
    f.activeDagger = sp.hitsLeft % 2;
    if (sp.hitsLeft === DAGGER_BARRAGE_HITS - 1 && target.stamina >= 0) {
      target.stamina = 0;
      target.staminaDelay = STAMINA_DELAY;
      target.staminaRegenRamp = 0;
    }
    target.hp = Math.max(0, target.hp - DAGGER_BARRAGE_DMG / DAGGER_BARRAGE_HITS);
    f.hits++;
    target.hitFlash = 0.85;
    shake = Math.max(shake, 5);
    playSpecialDaggerSlash(DAGGER_BARRAGE_HITS - 1 - sp.hitsLeft);
    spawnParticles(target.x, FX.y.torso, 10, sp.hitsLeft % 2 ? PALETTE.steelLight : PALETTE.flashRed);
    floatText(target.x + (Math.random() - 0.5) * 18, FX.y.hit,
      '-' + (DAGGER_BARRAGE_DMG / DAGGER_BARRAGE_HITS), FX.text.hit);
    const slashAngles = [-0.42, 0.85, -1.28, 1.52, 0.22];
    const baseAng = slashAngles[sp.hitsLeft % slashAngles.length];
    sp.slashFx.push({
      x: target.x + (Math.random() - 0.5) * 26,
      y: FX.y.torso + (Math.random() - 0.5) * 56,
      ang: baseAng + (Math.random() - 0.5) * 0.34,
      dir: sp.hitsLeft % 2 ? 1 : -1
    });
    if (target.hp <= 0) { target.ko = true; f.special = null; endMatch(f); return; }
  }
  if (sp.t >= DAGGER_BARRAGE_DUR && sp.dashT >= DAGGER_DASH_TIME && sp.hitsLeft <= 0) {
    f.special = null;
  }
}

function aiBeginAttack(f) {
  const w = WEAPONS[f.weapon];
  if (f.special && f.special.kind !== 'axe') return;
  if (f.attackCooldown > 0) return;
  // Already exhausted (stamina < 0): cannot attack. Swinging with 0 <= stamina < cost is allowed and pushes negative.
  if (!hasRage(f) && f.stamina < 0) { f.attackTimer = 0.14; return; }

  // Don't swing blindly at thin air from across the map.
  if (!inRange(f, player)) {
    f.attackTimer = 0.14 + Math.random() * 0.12;
    return;
  }

  // Wait out an active player block according to difficulty.
  if (player.blockTime > 0 && !isFalling(f) && Math.random() < getDiff().blockRespect) {
    f.attackTimer = 0.14 + Math.random() * 0.18;
    return;
  }

  // Falling on top of the player → throw a critical, just like the player can.
  if (isFalling(f) && Math.random() < getDiff().critChance) {
    if (!hasRage(f)) spendStamina(f, Math.round(w.atkStamina * 1.2));
    startSwing(f, true);
    setAttackCooldown(f, critCooldown(w));
    f.comboWindow = 0;
    return;
  }
  if (!hasRage(f)) spendStamina(f, w.atkStamina);
  if (!hasCombo(f)) {
    startSwing(f, false);
    setAttackCooldown(f, w.cooldown);
    return;
  }

  startDaggerSwing(f, w);
}

function canAIBlockNow() {
  return gameMode !== '2p' && fighting() &&
    ai.stunTime <= 0 && ai.blockTime <= 0 && ai.vulnTime <= 0 &&
    ai.blockCooldown <= 0 && !ai.attacking && !ai.ko && !player.ko;
}

// The AI reacts to blockable attacks (including falling crits) when in or entering range.
function maybeAIBlock(isCrit) {
  if (!canAIBlockNow()) return;
  if (Math.abs(ai.x - player.x) > fighterReach(player) + 26) return;
  ai.swingReacted = true;
  const chance = getDiff().blockChance * (isCrit ? 0.72 : 1);
  if (Math.random() < chance) tryFighterBlock(ai);
}

function tryFighterAttack(f) {
  if (!fighting() || player.ko || ai.ko) return;
  if (f.blockTime > 0 || f.stunTime > 0) return;
  if (f.special && f.special.kind !== 'axe') return;
  if (f.attacking || f.attackCooldown > 0) return;

  const w = WEAPONS[f.weapon];
  // Already exhausted (stamina < 0): cannot attack. Swinging with 0 <= stamina < cost is allowed and pushes negative.
  if (!hasRage(f) && f.stamina < 0) return;
  const isCrit = isFalling(f);
  if (!hasRage(f)) spendStamina(f, isCrit ? Math.round(w.atkStamina * 1.2) : w.atkStamina);

  if (hasCombo(f)) {
    if (isCrit) {
      startSwing(f, true);
      setAttackCooldown(f, critCooldown(w));
      f.comboWindow = 0;           // a critical hit cancels the combo outright
      if (f === player) maybeAIBlock(true);
      return;
    }
    startDaggerSwing(f, w);
    if (f === player) maybeAIBlock(false);
    return;
  }

  startSwing(f, isCrit);
  setAttackCooldown(f, isCrit ? critCooldown(w) : w.cooldown);
  if (f === player) maybeAIBlock(isCrit);
}

function tryFighterBlock(f) {
  if (!fighting() || player.ko || ai.ko) return;
  if (f.attacking || f.blockTime > 0 ||
      (f.special && f.special.kind !== 'axe') ||
      f.blockCooldown > 0 || f.vulnTime > 0 || f.stunTime > 0) return;
  if (f.stamina < 0 || f.stamina < BLOCK_STAMINA) return;
  spendStamina(f, BLOCK_STAMINA);
  f.blockTime = BLOCK_TIME;
  f.blockSuccess = false;
  ensureAudio();
  playTing();
}

function tryPlayerAttack() { tryFighterAttack(player); }
function tryBlock() { tryFighterBlock(player); }

