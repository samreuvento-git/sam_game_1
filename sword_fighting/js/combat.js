function spawnParticles(x, y, count, color) {
  const room = MAX_PARTICLES - particles.length;
  const n = count < room ? count : room;
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 320,
      vy: -Math.random() * 220 - 40,
      life: 0.4 + Math.random() * 0.3, max: 0.7,
      size: 2 + Math.random() * 3, color, gravity: 520
    });
  }
}
// style is one of FX.text — colour, size and lifetime travel together.
function floatText(x, y, text, style) {
  texts.push({
    x, y, text,
    color: style.color, size: style.size,
    life: style.life, max: style.life, vy: -60
  });
}

/* ---------------- COMBAT ---------------- */
function startSwing(f, isCrit, daggerSlot) {
  const w = WEAPONS[f.weapon];
  f.attacking = true;
  f.attackTime = 0;
  const dur = isCrit ? w.critDuration : w.attackDuration;
  f.attackDuration = hasRage(f) ? dur / 1.5 : dur;
  f.hasHit = false;
  f.critAttack = isCrit;
  if (daggerSlot !== undefined) f.activeDagger = daggerSlot;
}

function gainBlockStamina(target) {
  target.stamina = Math.min(target.maxStamina, target.stamina + BLOCK_GAIN_STAMINA);
}

// Shared defender stamina drain used on hits (and kept callable with blocked=true).
function drainDefenderStamina(target, attacker, isCrit, blocked) {
  const wAtk = WEAPONS[attacker.weapon];
  let drain = blocked ? wAtk.blockDrain : wAtk.hitDrain;
  if (hasRage(attacker)) drain = Math.round(drain * 1.2);
  if (isCrit) drain = Math.round(drain * CRIT_MULT);
  const wasNeg = target.stamina < 0;
  // While already exhausted (< 0), incoming hits deal 0.2x stamina drain and
  // the 1.0s stamina-regen delay rule does not apply/reset.
  if (wasNeg) drain = Math.round(drain * 0.2);
  spendStamina(target, drain, wasNeg);
  if (target.stamina < 0 && !wasNeg && target.hp > 0) {
    floatText(target.x, FX.y.block - 26, '⚡ EXHAUSTED (' + Math.round(target.stamina) + ')', FX.text.crit);
  }
}

// Applies the damage of a swing once its active frame arrives.
function resolveHit(f, target) {
  playSlash();
  if (!inRange(f, target)) return;
  const crit = f.critAttack || isFalling(f);

  // --- Blocked: the defender takes 0 HP and gains 20 stamina; parries stun unless attacker is in Axe Rage ---
  if (target.blockTime > 0) {
    gainBlockStamina(target);
    target.blockSuccess = true;
    target.blockRecoil = BLOCK_RECOIL_TIME;
    target.blockRecoilPower = (crit || f.weapon === 'axe' || hasRage(f)) ? 1.18 : (f.weapon === 'dagger' ? 0.88 : 1.0);
    const parried = !hasRage(f);
    if (parried) {
      target.blocks++;
      f.stunTime = STUN_TIME;
      f.attacking = false; f.critAttack = false;
    }
    crowdExcite = Math.min(1, crowdExcite + 0.55);
    shake = 4;
    spawnParticles(target.x, FX.y.torso, 16, PALETTE.blockBlue);
    floatText(target.x, FX.y.block,
      parried ? target.labels.blocked : '🛡️ BLOCKED! (NO PARRY)', FX.text.block);
    playTun();
    return;
  }

  const w = WEAPONS[f.weapon];
  let dmg = crit ? Math.round(swingDamage(f) * CRIT_MULT) : swingDamage(f);
  // The tornado spinner takes 0.5x incoming damage (crits and vuln included).
  if (target.special && target.special.kind === 'sword') dmg = Math.max(1, Math.round(dmg * TORNADO_DMG_TAKEN));
  f.hits++;

  if (crit) {
    f.crits++;
    crowdExcite = Math.min(1, crowdExcite + 0.75);
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 1;
    shake = 14;
    spawnParticles(target.x, FX.y.torso, 28, PALETTE.sparkGold);
    spawnParticles(target.x, FX.y.torso, 12, PALETTE.flashRed);
    floatText(target.x, FX.y.crit,
      f.labels.critPrefix + dmg, FX.text.crit);
    playHit();
    setAttackCooldown(f, critCooldown(w)); // using a critical costs 1.5x weapon cooldown
    f.comboWindow = 0;                  // and it cancels the dagger combo
    target.x = wrapX(target.x + Math.round(28 / WEAPONS[target.weapon].weight) * f.facing);
    if (!f.grounded) f.vy = 320;        // bounce off the victim
  } else {
    const vuln = target.vulnTime > 0;
    if (vuln) dmg = Math.round(dmg * 1.5);
    // Everything that differs between a clean hit and a hit on an open
    // opponent is decided once, here, instead of by four parallel ternaries.
    const look = vuln
      ? { shake: 9, sparks: 22, spark: PALETTE.vulnOrange, label: 'VULNERABLE! -', style: FX.text.vuln }
      : { shake: 7, sparks: 16, spark: PALETTE.sparkGold, label: '-', style: FX.text.hit };
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 1;
    if (vuln) target.x = wrapX(target.x + Math.round(12 / WEAPONS[target.weapon].weight) * f.facing);
    shake = look.shake;
    spawnParticles(target.x, FX.y.torso, look.sparks, look.spark);
    floatText(target.x, FX.y.hit, look.label + dmg, look.style);
    playHit();
  }

  drainDefenderStamina(target, f, crit, false);
  if (target.hp <= 0) { target.ko = true; endMatch(f); }
}

function updateAttack(f, dt, target) {
  if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 3);
  if (f.ko || target.ko || f.stunTime > 0 || f.blockTime > 0 || isFrozenByBarrage(f)) { f.attacking = false; return; }

  if (f.attacking) {
    f.attackTime += dt;
    const p = f.attackTime / f.attackDuration;
    if (!f.hasHit && p >= HIT_TIMING) { f.hasHit = true; resolveHit(f, target); }

    if (p >= 1 && f.attacking) {
      f.attacking = false;
      f.critAttack = false;
      f.attackDuration = WEAPONS[f.weapon].attackDuration;
      if (f === ai && gameMode === 'ai') armAISwing(f);
    }
  } else if (f === ai && gameMode === 'ai') {
    // Wait for cooldown before ticking the next-swing rhythm (unless punishing an opening),
    // so the Enemy times deliberate attacks instead of firing frame-1 off cooldown.
    const punish = player.vulnTime > 0 || player.stunTime > 0;
    if (f.attackCooldown <= 0 || punish) {
      f.attackTimer -= dt * (punish ? getDiff().punishMult : 1);
      if (f.attackTimer <= 0) aiBeginAttack(f);
    }
  }
}

