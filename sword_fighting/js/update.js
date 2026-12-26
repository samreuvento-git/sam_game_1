/* ---------------- UPDATE ---------------- */
/* ---------------- UPDATE ----------------
   One frame, in order. The ORDER IS LOAD-BEARING, not stylistic:
   separation runs before attacks are resolved, and the AI acts before the
   player, which is what decides who wins a simultaneous trade. If you move a
   phase, expect combat outcomes to change.
   ------------------------------------------------------------------------- */
function update(dt) {
  time += dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 30);
  if (crowdExcite > 0) crowdExcite = Math.max(0, crowdExcite - dt * 0.85);
  updateMusic(dt);

  // Outside a match only the KO finisher, intro battle cries, idle animation, menu music and effects move.
  if (!fighting()) {
    if (gameState === 'intro') updateIntro(dt);
    if (finisher) updateFinisher(dt);
    updateEffects(dt); refreshHUD(); return;
  }

  decayTimers(dt);
  if (!isFrozenByBarrage(player)) updatePlayer(dt); else player.moving = false;
  if (!isFrozenByBarrage(ai)) {
    if (gameMode === '2p') updatePlayer2(dt);
    else updateAI(dt);
  } else {
    ai.moving = false;
  }
  separateFighters();
  updateFacing();

  updateFighterSpecial(player, ai, dt);
  updateFighterSpecial(ai, player, dt);
  updateAttack(ai, dt, player);
  updateAttack(player, dt, ai);

  updateEffects(dt);
  refreshHUD();
}

// Cooldown, dagger combo, block, vulnerable and stun clocks for both fighters.
function decayFighterTimers(f, dt) {
  if (f.blockReadyPulse > 0) f.blockReadyPulse = Math.max(0, f.blockReadyPulse - dt);
  if (f.attackReadyPulse > 0) f.attackReadyPulse = Math.max(0, f.attackReadyPulse - dt);
  if (f.specialReadyPulse > 0) f.specialReadyPulse = Math.max(0, f.specialReadyPulse - dt);
  if (f.attackCooldown > 0) {
    f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    if (f.attackCooldown === 0) f.attackReadyPulse = READY_PULSE_TIME;
  }
  if (f.blockRecoil > 0) f.blockRecoil = Math.max(0, f.blockRecoil - dt);
  if (f.blockCooldown > 0) {
    f.blockCooldown = Math.max(0, f.blockCooldown - dt);
    if (f.blockCooldown === 0) f.blockReadyPulse = READY_PULSE_TIME;
  }
  if (f.comboWindow > 0) f.comboWindow = Math.max(0, f.comboWindow - dt);
  if (f.d2Unlock > 0) f.d2Unlock = Math.max(0, f.d2Unlock - dt);
  if (f.blockTime > 0) {
    f.blockTime -= dt;
    if (f.blockTime <= 0) {
      f.blockTime = 0;
      if (!f.blockSuccess) f.vulnTime = VULN_TIME;   // whiffed block = vulnerable
      f.blockSuccess = false;
      f.blockCooldown = BLOCK_COOLDOWN;              // same 2.0s cooldown for both fighters
    }
  }
  if (f.specialUsed && !f.special && f.specialFade > 0) {
    f.specialFade = Math.max(0, f.specialFade - dt / 2.0);
  }
  const spNowReady = isSpecialReady(f);
  if (spNowReady && !f.wasSpecialReady) f.specialReadyPulse = READY_PULSE_TIME;
  f.wasSpecialReady = spNowReady;
  if (f.staminaDelay > 0) {
    if (!f.special) f.staminaDelay = Math.max(0, f.staminaDelay - dt);
    f.staminaRegenRamp = 0;
  } else if (f.stamina < f.maxStamina && !f.ko && f.stunTime <= 0 && !f.special) {
    f.staminaRegenRamp = Math.min(1, f.staminaRegenRamp + dt * 2.8);
    const ease = f.staminaRegenRamp * f.staminaRegenRamp * (3 - 2 * f.staminaRegenRamp);
    f.stamina = Math.min(f.maxStamina, f.stamina + WEAPONS[f.weapon].staminaRegen * (0.25 + 0.75 * ease) * dt);
  }
  const stDelta = f.stamina - f.visStamina;
  if (Math.abs(stDelta) < 0.05) f.visStamina = f.stamina;
  else f.visStamina += stDelta * Math.min(1, dt * (stDelta < 0 ? 11 : 18));
  if (f.vulnTime > 0) f.vulnTime = Math.max(0, f.vulnTime - dt);
  if (f.stunTime > 0) {
    f.stunTime -= dt;
    if (f.stunTime <= 0) {
      f.stunTime = 0;
      if (f === ai && gameMode === 'ai') f.attackTimer = 0.4 + Math.random() * 0.4;   // AI: re-arm its swing
    }
  }
}

function decayTimers(dt) {
  decayFighterTimers(player, dt);
  decayFighterTimers(ai, dt);
}

// Sword Tornado momentum: must brake through 0 before reversing direction, bending the funnel on turns.
function updateTornadoMove(f, wantDir, baseSpeed, dt) {
  const sp = f.special;
  const spdMult = fighterSpeedMult(f);
  const maxSpd = baseSpeed * spdMult * (f.grounded ? 1 : 0.85);
  const targetVx = wantDir * maxSpd;
  const reversing = wantDir !== 0 && sp.vx * wantDir < 0;
  // Higher tornado speed yields tighter, faster braking/turning responsiveness.
  const turnGain = 2.2 + Math.max(0, spdMult - 0.5) * 4.2;
  const rate = reversing ? maxSpd * turnGain * 1.15
    : wantDir === 0 ? maxSpd * turnGain * 0.85
    : maxSpd * turnGain;
  const diff = targetVx - sp.vx;
  const step = rate * dt;
  if (Math.abs(diff) <= step) sp.vx = targetVx;
  else sp.vx += Math.sign(diff) * step;

  f.x += sp.vx * dt;
  f.moving = Math.abs(sp.vx) > 6;
  if (f.moving && f.grounded) f.walkPhase += dt * WALK_RATE * spdMult;
  if (reversing && Math.abs(sp.vx) > 35 && f.grounded) {
    sp.skidTimer -= dt;
    if (sp.skidTimer <= 0) {
      sp.skidTimer = 0.045;
      spawnParticles(f.x, GROUND, 2, '#d7ccc8');
    }
  }
  const wantBend = clamp(-sp.vx * 0.095 + (targetVx - sp.vx) * 0.055, -54, 54);
  sp.bend += (wantBend - sp.bend) * Math.min(1, dt * 11);
}

// Shared human movement + buffered jump (used by Player 1 and, in 2P mode, Player 2).
function updateHumanFighter(f, inp, jBuf, dt) {
  f.moving = false;
  const spdMult = fighterSpeedMult(f);
  const wantDir = (inp.right && !inp.left) ? 1 : (inp.left && !inp.right) ? -1 : 0;
  if (f.special && f.special.kind === 'sword' && f.stunTime <= 0) {
    updateTornadoMove(f, wantDir, PLAYER_SPEED, dt);
  } else {
    if (f.blockTime <= 0 && f.stunTime <= 0) {
      const moveSpeed = PLAYER_SPEED * spdMult;
      const speed = f.grounded ? moveSpeed : moveSpeed * 0.85;
      if (wantDir !== 0) { f.x += wantDir * speed * dt; f.moving = true; }
    }
    if (f.moving && f.grounded) f.walkPhase += dt * WALK_RATE * spdMult;
  }
  f.x = wrapX(f.x);

  if (jBuf > 0) jBuf -= dt;
  if (jBuf > 0 && f.grounded && f.blockTime <= 0 && f.stunTime <= 0 && f.stamina >= 0 && (!f.special || f.special.kind === 'axe')) {
    requestJump(f);
    jBuf = 0;
  }
  updateBody(f, dt);
  return jBuf;
}

function updatePlayer(dt) { jumpBuffer = updateHumanFighter(player, keys, jumpBuffer, dt); }
function updatePlayer2(dt) { p2JumpBuffer = updateHumanFighter(ai, p2Keys, p2JumpBuffer, dt); }

// Everything the Enemy decides this frame: hop, space around cooldowns, bait
// player swings/blocks, hold ground, step back, or wrap off edges to flank.
function updateAI(dt) {
  aiTryJump(dt);
  ai.expectBlockTimer = Math.max(0, ai.expectBlockTimer - dt);
  if (!player.attacking) ai.swingReacted = false;

  // React to active incoming swings or anticipate an expected blockable attack in range.
  if (canAIBlockNow()) {
    const gap = Math.abs(ai.x - player.x);
    const pThreatRange = fighterReach(player) + 22;
    const d = getDiff();
    if (player.attacking && !player.hasHit && !ai.swingReacted && gap <= pThreatRange) {
      ai.swingReacted = true;
      if (Math.random() < d.blockChance * (isFalling(player) ? 0.72 : 1)) {
        tryFighterBlock(ai);
      }
    } else if (!player.attacking && player.attackCooldown <= 0.12 &&
               player.stunTime <= 0 && player.blockTime <= 0 &&
               gap <= pThreatRange && (player.moving || !player.grounded || ai.attackCooldown > 0.25)) {
      if (ai.expectBlockTimer <= 0) {
        ai.expectBlockTimer = 0.28 + Math.random() * 0.24;
        if (Math.random() < d.blockChance * 0.50) tryFighterBlock(ai);
      }
    }
  }

  aiMove = 0;
  let moveDir = 0;
  let speedScale = 1.0;

  if (ai.stunTime <= 0 && ai.blockTime <= 0) {
    const d = getDiff();
    const directDir = player.x >= ai.x ? 1 : -1;
    const directDist = Math.abs(player.x - ai.x);
    const wrapSpan = W + ARENA.wrapMargin * 2;
    const wrapDist = wrapSpan - directDist;
    // Take the shortest route when closing a big gap — happily wrap off edges!
    const useWrap = directDist > 380 && wrapDist + 40 < directDist;
    const dirToPlayer = useWrap ? -directDir : directDir;
    const dist = useWrap ? wrapDist : directDist;

    const ideal = fighterReach(ai) - 25;                 // just inside its own reach
    const safeDist = Math.min(fighterReach(ai) + 8, Math.max(ideal + 20, fighterReach(player) + 12));
    const punish = player.vulnTime > 0 || player.stunTime > 0;
    const comboReady = hasCombo(ai) && ai.comboWindow > 0 && ai.attackCooldown <= 0.35;
    const cooling = ai.attackCooldown > 0.25 && !comboReady;
    const nearEdge = ai.x < 130 || ai.x > W - 130;

    if (ai.special && ai.special.kind === 'sword') {
      moveDir = dirToPlayer; aiMove = -1;
    } else if (punish || comboReady) {
      // Real opening (stun/vuln or dagger ② follow-up): commit forward.
      ai.aiMode = 'approach';
      ai.aiModeTimer = 0;
      if (dist > ideal - 10) { moveDir = dirToPlayer; aiMove = -1; }
    } else if (player.blockTime > 0 && dist < safeDist + 10) {
      // Wait out an active block instead of running straight into the shield.
      moveDir = dist < ideal + 18 ? -dirToPlayer : 0;
      speedScale = 0.65;
      aiMove = moveDir !== 0 ? 1 : 0;
    } else if (player.attacking && dist < fighterReach(player) + 25 && !cooling) {
      // Respect an incoming swing by briefly stepping back.
      moveDir = -dirToPlayer;
      speedScale = 0.85;
      aiMove = 1;
    } else if (cooling) {
      // On weapon cooldown: disengage toward safe spacing instead of face-tanking.
      if (dist < safeDist) {
        moveDir = -dirToPlayer;
        speedScale = 0.72 + d.blockRespect * 0.16;
        aiMove = 1;
      } else if (dist > safeDist + 55) {
        // Don't drift across the entire arena — stay ready just outside range.
        moveDir = dirToPlayer;
        speedScale = 0.55;
        aiMove = -1;
      } else {
        moveDir = 0;
        aiMove = 0;
      }
    } else if (dist > ideal + 95) {
      // Far away with weapon ready: close in with brief feint/pause rhythm.
      ai.aiModeTimer -= dt;
      if (ai.aiModeTimer <= 0) {
        if (Math.random() < 0.18) {
          ai.aiMode = 'hold';
          ai.aiModeTimer = 0.25 + Math.random() * 0.30;
        } else {
          ai.aiMode = 'approach';
          ai.aiModeTimer = 0.55 + Math.random() * 0.65;
        }
      }
      if (ai.aiMode === 'hold') { moveDir = 0; aiMove = 0; }
      else { moveDir = dirToPlayer; speedScale = 0.88; aiMove = -1; }
    } else {
      // Neutral footsies around attack range: mix hold, retreat, advance & edge flank.
      ai.aiModeTimer -= dt;
      if (ai.aiModeTimer <= 0) {
        const r = Math.random();
        if (nearEdge && r < d.wrapChance) {
          ai.aiMode = 'flank';
          ai.patrolDir = ai.x < W / 2 ? -1 : 1;
          ai.aiModeTimer = 0.60 + Math.random() * 0.25;
        } else if (dist > fighterReach(ai) - 8) {
          ai.aiMode = 'approach';
          ai.aiModeTimer = 0.25 + Math.random() * 0.25;
        } else if (dist < MIN_DIST + 30) {
          ai.aiMode = 'retreat';
          ai.aiModeTimer = 0.35 + Math.random() * 0.40;
        } else if (r < 0.34) {
          ai.aiMode = 'hold';
          ai.aiModeTimer = 0.30 + Math.random() * 0.45;
        } else if (r < 0.66) {
          ai.aiMode = 'retreat';
          ai.aiModeTimer = 0.35 + Math.random() * 0.45;
        } else {
          ai.aiMode = 'approach';
          ai.aiModeTimer = 0.30 + Math.random() * 0.40;
        }
      }

      if (ai.aiMode === 'flank') {
        moveDir = ai.patrolDir; speedScale = 0.90; aiMove = 1;
      } else if (ai.aiMode === 'retreat') {
        moveDir = -dirToPlayer; speedScale = 0.68; aiMove = 1;
      } else if (ai.aiMode === 'approach' && dist > MIN_DIST + 20) {
        moveDir = dirToPlayer; speedScale = 0.72; aiMove = -1;
      } else {
        moveDir = 0; aiMove = 0;
      }
    }
  }
  if (ai.special && ai.special.kind === 'sword' && ai.stunTime <= 0) {
    updateTornadoMove(ai, moveDir, getDiff().speed * speedScale, dt);
  } else {
    ai.moving = moveDir !== 0;
    const aiSpdMult = fighterSpeedMult(ai);
    const baseSpeed = getDiff().speed * aiSpdMult * speedScale;
    const aiSpeed = ai.grounded ? baseSpeed : baseSpeed * 0.85;
    if (ai.moving) { ai.x += moveDir * aiSpeed * dt; if (ai.grounded) ai.walkPhase += dt * WALK_RATE * aiSpdMult; }
  }
  if (ai.stunTime <= 0 && ai.blockTime <= 0 && !ai.special && !ai.attacking &&
      (player.moving || player.attacking || player.blockTime > 0 || ai.hp < ai.maxHp) &&
      ai.stamina >= ai.maxStamina * 0.76 && Math.abs(ai.x - player.x) <= fighterReach(ai) + (ai.weapon === 'dagger' ? 140 : 40)) {
    const chance = enemyDifficulty === 'easy' ? 0.002 : enemyDifficulty === 'normal' ? 0.008 : enemyDifficulty === 'hard' ? 0.014 : 0.022;
    if (Math.random() < chance) tryFighterSpecial(ai);
  }
  ai.x = wrapX(ai.x);
  updateBody(ai, dt);
}

// The Enemy hops when close — which is also how it sets up its own criticals.
function aiTryJump(dt) {
  if (ai.jumpTimer > 0) { ai.jumpTimer -= dt; return; }
  ai.jumpTimer = 2.0 + Math.random() * 2.5;
  if (ai.grounded && ai.stunTime <= 0 && ai.blockTime <= 0 && !ai.attacking &&
      (!ai.special || ai.special.kind === 'axe') && ai.attackCooldown <= 0.35 && ai.stamina >= 50 &&
      player.vulnTime <= 0 && Math.abs(ai.x - player.x) < 300) {
    requestJump(ai);
  }
}

// The fighters never overlap, whichever side each is on. Stays inside wrap bounds
// so a separation push never ping-pongs a fighter back across the screen edge.
function separateFighters() {
  if (isDaggerSpecialLock(player) || isDaggerSpecialLock(ai)) return;
  const dx = ai.x - player.x;
  if (Math.abs(dx) >= MIN_DIST) return;
  const side = dx >= 0 ? 1 : -1;     // +1: Enemy right of player, -1: Enemy left of player
  const minB = -ARENA.wrapMargin, maxB = W + ARENA.wrapMargin;
  if (ai.stunTime > 0 || ai.blockTime > 0) {
    player.x = clamp(ai.x - side * MIN_DIST, minB, maxB);
    return;
  }
  const mid = (player.x + ai.x) / 2;
  const half = MIN_DIST / 2;
  let px = mid - side * half;
  let ax = mid + side * half;
  if (px < minB) { ax += minB - px; px = minB; }
  else if (px > maxB) { ax -= px - maxB; px = maxB; }
  if (ax < minB) { px += minB - ax; ax = minB; }
  else if (ax > maxB) { px -= ax - maxB; ax = maxB; }
  player.x = px;
  ai.x = ax;
}

// Both fighters leave the ground the same way; only the decision to do so
// differs (the player presses a key, the AI hops on its own timer).
function requestJump(f) {
  spendStamina(f, Math.min(f.stamina, JUMP_STAMINA));
  f.grounded = false;
  f.vy = JUMP_VELOCITY;
  f.airY = 1;
  spawnParticles(f.x, FX.y.takeoff, 8, '#d7ccc8');
}

function updateBody(f, dt) {
  if (f.kbVx) {
    f.x = wrapX(f.x + f.kbVx * dt);
    f.kbVx *= Math.exp(-7.5 * dt);
    if (Math.abs(f.kbVx) < 6) f.kbVx = 0;
  }
  if (f.grounded) return;
  f.vy -= GRAVITY * dt;
  f.airY += f.vy * dt;
  if (f.airY <= 0) {
    f.airY = 0; f.vy = 0; f.kbVx = 0; f.grounded = true;
    spawnParticles(f.x, FX.y.landing, 10, '#bcaaa4');
    if (f.isPlayer) shake = Math.max(shake, 2);   // camera feedback, human side only
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.gravity || 0) * dt;
    if (p.life <= 0) {
      particles[i] = particles[particles.length - 1];
      particles.pop();
    }
  }
  for (let i = tornadoEvaps.length - 1; i >= 0; i--) {
    tornadoEvaps[i].t += dt;
    if (tornadoEvaps[i].t >= tornadoEvaps[i].dur) {
      tornadoEvaps[i] = tornadoEvaps[tornadoEvaps.length - 1];
      tornadoEvaps.pop();
    }
  }
  for (let i = texts.length - 1; i >= 0; i--) {
    texts[i].life -= dt; texts[i].y += texts[i].vy * dt;
    if (texts[i].life <= 0) {
      texts[i] = texts[texts.length - 1];
      texts.pop();
    }
  }
}

