/* ---------------- MATCH FLOW & KO FINISHERS ---------------- */
const FINISHER_DUR = { sword: 2.00, axe: 2.05, dagger: 2.15 };
const DEATH_START  = { sword: 0.44, axe: 0.96, dagger: 0.94 };

function startFinisher(winner) {
  const loser = winner === player ? ai : player;
  const dir = winner.facing;
  const startX = winner.x;
  const loserStartX = loser.x;
  // Ninja dashes past the loser (stays comfortably inside the arena).
  const dashTarget = clamp(loserStartX + dir * 135, ARENA.minX + 10, ARENA.maxX - 10);
  const hitX = loserStartX;
  const hitY = GROUND - 105;
  winner.attacking = false; winner.blockTime = 0; winner.stunTime = 0; winner.vulnTime = 0;
  winner.grounded = true; winner.airY = 0; winner.vy = 0;
  loser.attacking = false; loser.blockTime = 0; loser.stunTime = 0; loser.vulnTime = 0;
  loser.hitFlash = 0;                   // never leave a frozen red circle on a KO'd fighter
  loser.grounded = true; loser.airY = 0; loser.vy = 0;
  loser.deadFade = 1; loser.deathRelic = null;
  finisher = {
    kind: winner.weapon, winner, loser,
    t: 0, dur: FINISHER_DUR[winner.weapon] || 1.75,
    deathStart: DEATH_START[winner.weapon] || 0.30,
    deathTriggered: false, deathT: 0, deathX: loserStartX,
    phase: 0, dir, startX, loserStartX, dashTarget, hitX, hitY,
    slammed: false, flash: 0, bounceDone: false,
    afterimages: [],
    deathFx: []                         // smoke puffs / embers / golden motes
  };
}

// Triggers the loser's grounded weapon-class defeat animation right on impact.
function triggerDeathAnim(fn) {
  const l = fn.loser;
  fn.deathTriggered = true;
  fn.deathT = 0;
  fn.deathX = l.x;
  l.hitFlash = 0;
  l.deadFade = 1;
  l.deathRelic = { kind: l.weapon, x: l.x, facing: l.facing, t: 0, kneeHit: false };

  if (l.weapon === 'sword') {
    // Fallen Knight: subtle golden glints as he drops onto one knee.
    for (let i = 0; i < 16; i++) {
      fn.deathFx.push({
        kind: 'mote',
        x: fn.deathX + (Math.random() - 0.5) * 34,
        y: GROUND - 20 - Math.random() * 110,
        vx: (Math.random() - 0.5) * 38,
        vy: -35 - Math.random() * 75,
        size: 2 + Math.random() * 3,
        life: 0.75 + Math.random() * 0.45, max: 1.2,
        color: i % 2 === 0 ? PALETTE.gold : PALETTE.steelLight
      });
    }
    spawnParticles(fn.deathX, GROUND - 95, 14, PALETTE.gold);
  } else if (l.weapon === 'axe') {
    // Heavy Viking: fiery embers erupt as he falls hard to both knees.
    for (let i = 0; i < 20; i++) {
      fn.deathFx.push({
        kind: 'ember',
        x: fn.deathX + (Math.random() - 0.5) * 40,
        y: GROUND - 15 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 85,
        vy: -60 - Math.random() * 130,
        size: 2.5 + Math.random() * 3.5,
        life: 0.7 + Math.random() * 0.5, max: 1.2,
        color: i % 2 === 0 ? PALETTE.sparkGold : PALETTE.redLight
      });
    }
    spawnParticles(fn.deathX, GROUND - 95, 14, '#ff9800');
  } else {
    // Ninja Shadow Smoke Collapse: dense layered billowing smoke burst + sparks.
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 24 + Math.random() * 88;
      fn.deathFx.push({
        kind: 'smoke',
        x: fn.deathX + Math.cos(ang) * 14,
        y: GROUND - 66 + Math.sin(ang) * 32,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.42 - 18 - Math.random() * 14,
        r: 18 + Math.random() * 18,
        life: 0.9 + Math.random() * 0.45, max: 1.35,
        color: i % 3 === 0 ? '#cfd8dc' : (i % 2 === 0 ? '#455a64' : '#1c262b')
      });
    }
    spawnParticles(fn.deathX, GROUND - 88, 16, PALETTE.steelLight);
  }
}

function updateDeathAnim(fn, dt) {
  const l = fn.loser;
  fn.deathT += dt;
  l.deadFade = 1;                       // keep the defeated fighter in the arena
  if (l.deathRelic) {
    l.deathRelic.t += dt;
    const wpnTime = l.weapon === 'axe' ? 0.52 : (l.weapon === 'sword' ? 0.44 : 0.42);
    if (!l.deathRelic.wpnHit && l.deathRelic.t >= wpnTime) {
      l.deathRelic.wpnHit = true;
      const sx = l.x + l.facing * (l.weapon === 'axe' ? 36 : 38);
      spawnParticles(sx, GROUND - 4, 8, PALETTE.sparkGold);
    }
    const hitTime = l.weapon === 'axe' ? 0.42 : (l.weapon === 'sword' ? 0.46 : 0.44);
    if (!l.deathRelic.kneeHit && l.deathRelic.t >= hitTime) {
      l.deathRelic.kneeHit = true;
      shake = Math.max(shake, l.weapon === 'axe' ? 11 : 6);
      if (l.weapon === 'axe') {
        // Double dust puff right where BOTH lower legs hit the floor together.
        spawnParticles(l.x - 16, GROUND - 2, 12, '#bcaaa4');
        spawnParticles(l.x + 14, GROUND - 2, 12, '#bcaaa4');
      } else {
        spawnParticles(l.x, GROUND - 2, 14, '#bcaaa4');
      }
    }
  }

  for (let i = fn.deathFx.length - 1; i >= 0; i--) {
    const e = fn.deathFx[i];
    e.life -= dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.kind === 'smoke') {
      e.vx *= 0.90; e.vy *= 0.90;
      e.r += dt * 20;
    } else if (e.kind === 'ember') {
      e.vx += Math.sin(time * 12 + i) * 140 * dt;
    }
    if (e.life <= 0) {
      fn.deathFx[i] = fn.deathFx[fn.deathFx.length - 1];
      fn.deathFx.pop();
    }
  }
}

function drawDeathFx(fn) {
  if (!fn || !fn.deathFx.length) return;
  for (let i = 0; i < fn.deathFx.length; i++) {
    const e = fn.deathFx[i];
    const a = clamp(e.life / e.max, 0, 1);
    ctx.globalAlpha = e.kind === 'smoke' ? a * 0.65 : a;
    ctx.fillStyle = e.color;
    if (e.kind === 'smoke') {
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(e.x, e.y, e.size * (0.4 + 0.6 * a), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Smooth physical helpers: weighty gravity drop, cubic ease, and damped bounce settle.
function fallCurve(t, start, dur) {
  const k = clamp((t - start) / dur, 0, 1);
  return k * k * (0.35 + 0.65 * k);
}
function settleCurve(t, start, dur) {
  const k = clamp((t - start) / dur, 0, 1);
  return k * k * (3 - 2 * k);
}
function dampedBounce(t, start, dur, amp) {
  if (t < start || t >= start + dur) return 0;
  const k = (t - start) / dur;
  return -Math.sin(k * Math.PI * 1.5) * Math.exp(-3.4 * k) * amp;
}

// Draws three distinct, natural, lifeless defeat animations inside the arena:
//   axe    -> Viking staggers, drops with BOTH lower legs hitting the floor at once,
//             slumps forward, drops axe, arms go limp, and HANGS his head dead.
//   sword  -> Knight staggers back, crashes seated, then rolls back flat-ish with
//             head rolled limp, shield slack, and sword clattered to the floor.
//   dagger -> Ninja pops smoke, skids back and collapses chest-down limp with
//             head hung dead and headband slack on the floor.
function drawKneelingDeath(f, c) {
  const t = f.deathRelic ? f.deathRelic.t : 2.0;

  ctx.lineCap = 'round';
  ctx.lineWidth = 10;

  if (f.weapon === 'axe') {
    // Beat 1: weighted recoil & knee bend (0..0.16s)
    // Beat 2: BOTH knees + shins drop smoothly onto floor together (0.14..0.44s)
    // Beat 3: damped impact settle + heavy forward torso & head slump (0.40..0.90s)
    const recoil = t < 0.16 ? settleCurve(t, 0, 0.16) : Math.max(0, 1 - settleCurve(t, 0.16, 0.18));
    const buckle = settleCurve(t, 0.02, 0.16);
    const drop = fallCurve(t, 0.14, 0.30);
    const bounce = dampedBounce(t, 0.44, 0.28, 4.2);
    const slump = settleCurve(t, 0.36, 0.48);
    const headHang = settleCurve(t, 0.34, 0.50);

    const dropY = 38 * drop + 6 * buckle * (1 - drop) + bounce;
    const hipY = -68 + dropY;
    const torsoLean = -0.11 * recoil + 0.34 * slump + 0.02 * dampedBounce(t, 0.44, 0.34, 1);
    const kneeY = -34 * (1 - drop) - 4 * drop + 4 * buckle * (1 - drop);
    const bkX = -15 * (1 - drop) - 4 * drop;
    const fkX = 17 * (1 - drop) + 8 * drop;
    const shinBack = 20 * drop;
    const bFootY = -2 * (1 - drop) - 4 * drop;
    const fFootY = -2 * (1 - drop) - 4 * drop;

    ctx.strokeStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(-2, hipY); ctx.lineTo(bkX, kneeY); ctx.lineTo(bkX - shinBack, bFootY); ctx.stroke();
    ctx.strokeStyle = c.primary;
    ctx.beginPath(); ctx.moveTo(2, hipY); ctx.lineTo(fkX, kneeY); ctx.lineTo(fkX - shinBack, fFootY); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.fillRect(bkX - shinBack - 6, bFootY - 4, 14, 7);
    ctx.fillRect(fkX - shinBack - 6, fFootY - 4, 14, 7);

    // Heavy axe slips forward and settles with damped bounce.
    const axeDrop = fallCurve(t, 0.26, 0.28);
    const axeBounce = dampedBounce(t, 0.54, 0.24, 5.5);
    const axX = 24 + axeDrop * 14;
    const axY = -92 * (1 - axeDrop) - 4 * axeDrop + axeBounce;
    const axA = -0.78 * (1 - axeDrop) + 0.04 * axeDrop;
    drawAxe({ hx: axX, hy: axY, a: axA });

    // Slumped torso + dead hanging head.
    ctx.save();
    ctx.translate(0, dropY);
    ctx.translate(0, -68);
    ctx.rotate(torsoLean);
    ctx.translate(0, 68);
    const armDrop = settleCurve(t, 0.20, 0.44);
    const baElbX = -11 * armDrop - 14 * (1 - armDrop);
    const baElbY = -92 * (1 - armDrop) - 86 * armDrop;
    const baX = -16 * (1 - armDrop) - 8 * armDrop;
    const baY = -92 * (1 - armDrop) - 64 * armDrop;
    ctx.strokeStyle = c.dark; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(baElbX, baElbY); ctx.lineTo(baX, baY); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(baX, baY, 4.8, 0, Math.PI * 2); ctx.fill();

    drawTorsoAndHead(f, c, { dead: t >= 0.26, headRot: 0.78 * headHang });

    const faElbX = 14 * armDrop + 16 * (1 - armDrop);
    const faElbY = -96 * (1 - armDrop) - 84 * armDrop;
    const faX = 18 * (1 - armDrop) + 12 * armDrop;
    const faY = -96 * (1 - armDrop) - 60 * armDrop;
    ctx.strokeStyle = c.primary; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(7, -112); ctx.lineTo(faElbX, faElbY); ctx.lineTo(faX, faY); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(faX, faY, 4.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  if (f.weapon === 'sword') {
    // Beat 1: stagger back with knee yield (0..0.18s)
    // Beat 2: smooth gravity seat drop + forward splayed legs (0.16..0.46s)
    // Beat 3: damped impact bounce + upper body rolls lifelessly back + articulated arm slump
    const stagger = settleCurve(t, 0, 0.18);
    const drop = fallCurve(t, 0.16, 0.30);
    const bounce = dampedBounce(t, 0.46, 0.26, 4.0);
    const slump = settleCurve(t, 0.30, 0.48);
    const headLoll = settleCurve(t, 0.38, 0.42);
    const armDrop = settleCurve(t, 0.16, 0.48);

    const dropY = 60 * drop + bounce;
    const hipY = -68 + dropY;
    const torsoLean = -0.18 * stagger - 0.78 * slump - 0.02 * dampedBounce(t, 0.46, 0.32, 1);

    // Legs yield then splay naturally forward on the floor.
    const legEase = settleCurve(t, 0.16, 0.36);
    const bKneeX = -15 * (1 - legEase) + 24 * legEase;
    const fKneeX = 17 * (1 - legEase) + 32 * legEase;
    const bFootX = -15 * (1 - legEase) + 46 * legEase;
    const fFootX = 17 * (1 - legEase) + 56 * legEase;
    const legY = -4 * drop;
    ctx.strokeStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(bKneeX, legY - 4 * drop); ctx.lineTo(bFootX, legY); ctx.stroke();
    ctx.strokeStyle = c.primary;
    ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(fKneeX, legY - 2 * drop); ctx.lineTo(fFootX, legY); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.fillRect(bFootX - 4, legY - 9, 9, 13);
    ctx.fillRect(fFootX - 4, legY - 9, 9, 13);

    // Sword drops and settles cleanly with damped floor bounce.
    const swDrop = fallCurve(t, 0.20, 0.26);
    const swBounce = dampedBounce(t, 0.46, 0.22, 5.5);
    ctx.save();
    ctx.translate(22 + swDrop * 16, -90 * (1 - swDrop) - 3 * swDrop + swBounce);
    ctx.rotate(-0.65 * (1 - swDrop) + 0.05 * swDrop);
    ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(58, -2); ctx.stroke();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(6, -9); ctx.lineTo(6, 7); ctx.stroke();
    ctx.strokeStyle = PALETTE.walnut; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-11, 1); ctx.stroke();
    ctx.restore();

    // Torso rolled far back with animated sagging arms & shield drop.
    ctx.save();
    ctx.translate(0, dropY);
    ctx.translate(0, -68);
    ctx.rotate(torsoLean);
    ctx.translate(0, 68);
    const bx = -12 * (1 - armDrop) - 24 * armDrop;
    const by = -94 * (1 - armDrop) - 68 * armDrop;
    ctx.strokeStyle = c.dark; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-6, -110); ctx.lineTo(-14 - 6 * armDrop, -90 + 4 * armDrop); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(bx, by, 4.8, 0, Math.PI * 2); ctx.fill();
    drawTorsoAndHead(f, c, { dead: t >= 0.28, headRot: -0.45 * headLoll });
    const fx = 16 * (1 - armDrop) + 4 * armDrop;
    const fy = -92 * (1 - armDrop) - 74 * armDrop;
    ctx.strokeStyle = c.primary; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(7, -108); ctx.lineTo(14, -84); ctx.lineTo(fx, fy); ctx.stroke();
    drawRoundShield(fx + 6 * armDrop, fy - 2, 22, f.isPlayer ? PALETTE.shieldBlue : PALETTE.redDark, !f.isPlayer);
    ctx.restore();
    return;
  }

  // 3) NINJA / SAMURAI — Shadow Smoke Collapse:
  //    natural knee buckle -> lagging arm trail -> gravity drop onto back ->
  //    damped floor bounce & limp settle (faction-accurate blades scatter!).
  const stagger = settleCurve(t, 0, 0.16);
  const buckle = fallCurve(t, 0.04, 0.24);
  const drop = fallCurve(t, 0.16, 0.28);
  const bounce = dampedBounce(t, 0.44, 0.28, 5.5);
  const flatBack = settleCurve(t, 0.20, 0.34);
  const headWhip = Math.sin(clamp(t / 0.24, 0, 1) * Math.PI) * -0.22;
  const headLoll = settleCurve(t, 0.36, 0.34);
  const armLag = Math.sin(clamp((t - 0.12) / 0.32, 0, 1) * Math.PI);
  const armSettle = settleCurve(t, 0.34, 0.32);

  const skidX = -24 * settleCurve(t, 0, 0.48);
  const dropY = 62 * drop + bounce;
  const hipY = -68 + dropY;
  const lean = -0.16 * stagger - 1.24 * flatBack;

  const isSamurai = !f.isPlayer;
  const legBackCol = isSamurai ? '#2c1215' : '#111922';
  const legFrontCol = isSamurai ? '#4a1d22' : PALETTE.ninjaDark;
  const armBackCol = isSamurai ? '#3b1519' : '#111922';
  const armFrontCol = isSamurai ? '#4a1d22' : PALETTE.ninjaDark;

  ctx.save();
  ctx.translate(skidX, 0);

  // Two-joint bent legs that buckle first, then relax sprawled on the floorboards.
  const relax = settleCurve(t, 0.42, 0.34);
  const bKneeX = -10 * (1 - buckle) + 18 * buckle + 12 * relax;
  const bKneeY = -34 * (1 - buckle) - 18 * buckle + 12 * relax;
  const bFootX = -15 * (1 - drop) + 40 * drop + 8 * relax;
  const fKneeX = 12 * (1 - buckle) + 26 * buckle + 8 * relax;
  const fKneeY = -34 * (1 - buckle) - 22 * buckle + 14 * relax;
  const fFootX = 17 * (1 - drop) + 48 * drop + 8 * relax;
  ctx.strokeStyle = legBackCol;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(bKneeX, bKneeY); ctx.lineTo(bFootX, -3 * drop); ctx.stroke();
  ctx.strokeStyle = legFrontCol;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(fKneeX, fKneeY); ctx.lineTo(fFootX, -3 * drop); ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.fillRect(bFootX - 4, -8 * drop, 10, 11);
  ctx.fillRect(fFootX - 4, -8 * drop, 10, 11);

  // Both faction-accurate blades fly free, tumble in air, and bounce to rest.
  const dgDrop = fallCurve(t, 0.14, 0.30);
  const dgAir = Math.sin(clamp((t - 0.14) / 0.30, 0, 1) * Math.PI) * 18;
  const dgBounce = (t >= 0.44 && t < 0.60) ? -Math.sin(((t - 0.44) / 0.16) * Math.PI) * 6 : 0;
  ctx.save();
  ctx.translate(18 + dgDrop * 44, -74 * (1 - dgDrop) - 3 * dgDrop - dgAir + dgBounce);
  ctx.rotate(-2.1 * (1 - dgDrop) + 0.14 * dgDrop + (1 - dgDrop) * t * 6);
  drawRoundedDagger({ hx: 0, hy: 0, a: 0.08 }, 32, PALETTE.bronzeDark, 8, isSamurai);
  ctx.restore();
  ctx.save();
  ctx.translate(-14 - dgDrop * 46, -66 * (1 - dgDrop) - 3 * dgDrop - dgAir * 0.8 + dgBounce * 0.8);
  ctx.rotate(1.9 * (1 - dgDrop) - 0.16 * dgDrop - (1 - dgDrop) * t * 5.2);
  drawRoundedDagger({ hx: 0, hy: 0, a: 2.9 }, 30, PALETTE.bronzeDark, 8, isSamurai);
  ctx.restore();

  // Falling torso with inertial lagging arms flopping slack onto the floor.
  ctx.save();
  ctx.translate(0, dropY);
  ctx.translate(0, -68);
  ctx.rotate(lean);
  ctx.translate(0, 68);
  // Back arm trails slightly upward during drop, then drops limp outward.
  const bElbX = -16 - armLag * 10 - armSettle * 6;
  const bElbY = -98 - armLag * 18 + armSettle * 8;
  const bHandX = -24 - armLag * 14 - armSettle * 10;
  const bHandY = -88 - armLag * 26 + armSettle * 16;
  ctx.strokeStyle = armBackCol; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-5, -110); ctx.lineTo(bElbX, bElbY); ctx.lineTo(bHandX, bHandY); ctx.stroke();

  drawTorsoAndHead(f, c, { dead: t >= 0.18, headRot: headWhip - 0.36 * headLoll });

  // Front arm throws wide briefly on hit, then settles slack across the ground.
  const fElbX = 16 + armLag * 10 + armSettle * 6;
  const fElbY = -96 - armLag * 14 + armSettle * 10;
  const fHandX = 24 + armLag * 14 + armSettle * 8;
  const fHandY = -82 - armLag * 22 + armSettle * 14;
  ctx.strokeStyle = armFrontCol; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(7, -110); ctx.lineTo(fElbX, fElbY); ctx.lineTo(fHandX, fHandY); ctx.stroke();
  ctx.fillStyle = PALETTE.skin;
  ctx.beginPath();
  ctx.arc(bHandX, bHandY, 4.5, 0, Math.PI * 2);
  ctx.moveTo(fHandX + 4.5, fHandY); ctx.arc(fHandX, fHandY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function updateFinisher(dt) {
  const fn = finisher;
  if (!fn) return;
  fn.t += dt;
  const t = fn.t;
  if (fn.flash > 0) fn.flash = Math.max(0, fn.flash - dt * 3.5);

  if (fn.kind === 'sword') {
    // Royal Cross Execution: slash ① downward -> slash ② upward reverse cross -> golden royal salute.
    if (fn.phase === 0 && t >= 0.26) {
      fn.phase = 1;
      fn.flash = 0.38;
      shake = 10;
      playSlash();
      spawnParticles(fn.hitX, fn.hitY - 6, 18, PALETTE.gold);
    }
    if (fn.phase === 1 && t >= 0.44) {
      fn.phase = 2;
      fn.flash = 0.82;
      fn.impactZoom = 0.09;
      shake = 18;
      playSlash(); playHit();
      spawnParticles(fn.hitX, fn.hitY, 36, PALETTE.gold);
      spawnParticles(fn.hitX, fn.hitY, 18, '#fff');
    }
    if (t >= 0.44 && t < 0.98) {
      const k = clamp((t - 0.44) / 0.46, 0, 1);
      fn.loser.x = clamp(fn.loserStartX + fn.dir * 42 * (1 - (1 - k) * (1 - k)), ARENA.minX, ARENA.maxX);
    }
    if (t >= 0.76 && fn.phase === 2) {
      fn.phase = 3;
      spawnParticles(fn.winner.x + fn.dir * 12, GROUND - 142, 24, PALETTE.gold);
    }
  } else if (fn.kind === 'axe') {
    // Viking Groundbreaker: spring coil -> high overhead leap -> meteoric fissure slam -> launch & knee crash.
    if (t >= 0.12 && t < 0.48) {
      const k = (t - 0.12) / 0.36;
      const ke = k * k * (3 - 2 * k);
      fn.winner.airY = Math.sin(ke * Math.PI) * 116;
      fn.winner.x = clamp(fn.startX + fn.dir * 44 * ke, ARENA.minX, ARENA.maxX);
    } else if (t >= 0.48) {
      fn.winner.airY = 0;
      if (!fn.slammed) {
        fn.slammed = true; fn.phase = 1;
        fn.hitX = clamp(fn.winner.x + fn.dir * 66, ARENA.minX, ARENA.maxX);
        fn.flash = 0.78;
        fn.impactZoom = 0.11;
        shake = 24;
        playHit(); playTun();
        spawnParticles(fn.hitX, GROUND - 6, 36, PALETTE.sparkGold);
        spawnParticles(fn.hitX, GROUND - 6, 24, PALETTE.flashRed);
        spawnParticles(fn.hitX, GROUND - 4, 22, '#d7ccc8');
      }
      const lt = t - 0.48;
      if (lt < 0.50) {
        const lk = lt / 0.50;
        const out = 1 - (1 - lk) * (1 - lk);
        fn.loser.airY = Math.sin(lk * Math.PI) * 96;
        fn.loser.x = clamp(fn.loserStartX + fn.dir * 68 * out, ARENA.minX, ARENA.maxX);
      } else if (lt < 0.68) {
        const bk = (lt - 0.50) / 0.18;
        fn.loser.airY = Math.sin(bk * Math.PI) * 14;
        if (!fn.bounceDone) {
          fn.bounceDone = true;
          shake = Math.max(shake, 9);
          spawnParticles(fn.loser.x, GROUND - 2, 18, '#bcaaa4');
        }
      } else {
        fn.loser.airY = 0;
      }
      if (lt < 0.65 && Math.random() < 0.55) {
        particles.push({
          x: fn.hitX + (Math.random() - 0.5) * 52, y: GROUND - 6,
          vx: (Math.random() - 0.5) * 110, vy: -95 - Math.random() * 125,
          life: 0.48, max: 0.48, size: 2 + Math.random() * 2.8, color: PALETTE.sparkGold, gravity: -45
        });
      }
    }
  } else if (fn.kind === 'dagger') {
    // Shadow Flurry: deep coil -> blinding S-dash + 4 silhouettes & 3 crescent slices -> skid & turn -> crimson rupture.
    if (t >= 0.16 && t <= 0.54) {
      const k = (t - 0.16) / 0.38;
      const sk = k * k * (3 - 2 * k);
      fn.winner.x = fn.startX + (fn.dashTarget - fn.startX) * sk;
      fn.winner.moving = true;
      fn.winner.walkPhase += dt * 36;
      const marks = [0.12, 0.36, 0.60, 0.84];
      if (fn.afterimages.length < 4 && k > marks[fn.afterimages.length]) {
        fn.afterimages.push({ x: fn.winner.x, dir: fn.dir, alpha: 0.58 - fn.afterimages.length * 0.09 });
      }
    } else if (t > 0.54 && t < 0.72) {
      const sk = (t - 0.54) / 0.18;
      fn.winner.moving = false;
      fn.winner.x = clamp(fn.dashTarget + fn.dir * 16 * (1 - (1 - sk) * (1 - sk)), ARENA.minX + 10, ARENA.maxX - 10);
    } else {
      fn.winner.moving = false;
    }
    if (t >= 0.74) fn.winner.facing = -fn.dir; // turns smoothly back toward vanquished foe as blades flick
    if (fn.phase === 0 && t >= 0.20) { fn.phase = 1; playSlash(); spawnParticles(fn.hitX, fn.hitY - 14, 12, '#fff'); }
    if (fn.phase === 1 && t >= 0.34) { fn.phase = 2; playSlash(); spawnParticles(fn.hitX, fn.hitY, 12, PALETTE.steelLight); }
    if (fn.phase === 2 && t >= 0.48) { fn.phase = 3; playSlash(); spawnParticles(fn.hitX, fn.hitY + 14, 12, PALETTE.flashRed); }
    if (fn.phase === 3 && t >= 0.94) {
      fn.phase = 4;
      fn.flash = 0.78;
      fn.impactZoom = 0.10;
      shake = 20;
      playHit();
      spawnParticles(fn.hitX, fn.hitY, 38, PALETTE.flashRed);
      spawnParticles(fn.hitX, fn.hitY, 22, PALETTE.steelLight);
      spawnParticles(fn.hitX, fn.hitY, 14, '#fff');
    }
    for (let i = fn.afterimages.length - 1; i >= 0; i--) {
      fn.afterimages[i].alpha -= dt * 0.85;
      if (fn.afterimages[i].alpha <= 0) {
        fn.afterimages[i] = fn.afterimages[fn.afterimages.length - 1];
        fn.afterimages.pop();
      }
    }
  }

  if (fn.impactZoom > 0) fn.impactZoom = Math.max(0, fn.impactZoom - dt * 0.26);
  if (t >= fn.deathStart && !fn.deathTriggered) triggerDeathAnim(fn);
  if (fn.deathTriggered) updateDeathAnim(fn, dt);

  // Smooth KO camera zoom following the finisher strike, punching on climax, then framing the victor.
  const heroFocus = t >= fn.dur * 0.72;
  const targetZoom = (heroFocus ? 1.32 : 1.38) + (fn.impactZoom || 0);
  const halfW = (W * 0.5) / targetZoom, halfH = (H * 0.5) / targetZoom;
  const rawX = heroFocus ? (fn.winner.x * 0.65 + fn.loser.x * 0.35) : (fn.winner.x * 0.56 + fn.loser.x * 0.44);
  const targetCamX = clamp(rawX, halfW, W - halfW);
  const targetCamY = clamp(GROUND - 96, halfH, H - halfH);
  const camRate = Math.min(1, dt * 6.5);
  koCam.zoom += (targetZoom - koCam.zoom) * camRate;
  koCam.x += (targetCamX - koCam.x) * camRate;
  koCam.y += (targetCamY - koCam.y) * camRate;
  koCam.bar += ((t < fn.dur ? 20 : 12) - koCam.bar) * Math.min(1, dt * 7);

  // Reveal winner overlay smoothly once the finisher completes.
  if (t >= fn.dur) {
    if (!fn.celebrated) { fn.celebrated = true; celebrateWinner(fn.winner); }
    winnerEl.classList.remove('delay-show');
    if (fn.kind === 'axe') fn.winner.airY = 0;
    fn.loser.airY = 0;
    if (t >= fn.dur + 0.35 && fn.deathFx.length === 0) finisher = null;
  }
}

const FINISHER_POSES = {
  sword0: [{ p: 0, hx: 24, hy: -104, a: -0.65 }, { p: 1, hx: -12, hy: -146, a: -2.28 }],
  sword1: [{ p: 0, hx: -12, hy: -146, a: -2.28 }, { p: 1, hx: 48, hy: -68, a: 0.92 }],
  sword2: [{ p: 0, hx: 48, hy: -68, a: 0.92 }, { p: 1, hx: 36, hy: -140, a: -1.85 }],
  sword3: [{ p: 0, hx: 36, hy: -140, a: -1.85 }, { p: 1, hx: 26, hy: -150, a: -1.52 }],
  axe0:   [{ p: 0, hx: 18, hy: -98, a: -0.78 }, { p: 1, hx: -6, hy: -146, a: -2.38 }],
  axe1:   [{ p: 0, hx: -6, hy: -146, a: -2.38 }, { p: 1, hx: 22, hy: -84, a: 0.72 }],
  dag0:   [{ p: 0, hx: 20, hy: -96, a: -0.42 }, { p: 1, hx: -8, hy: -88, a: -2.45 }],
  dag1:   [{ p: 0, hx: -8, hy: -88, a: -2.45 }, { p: 1, hx: 44, hy: -108, a: -0.25 }],
  dag2:   [{ p: 0, hx: 44, hy: -108, a: -0.25 }, { p: 1, hx: 40, hy: -78, a: 0.52 }],
  dag3:   [{ p: 0, hx: 40, hy: -78, a: 0.52 }, { p: 1, hx: 46, hy: -98, a: -0.08 }],
  dag4:   [{ p: 0, hx: 46, hy: -98, a: -0.08 }, { p: 0.45, hx: 22, hy: -112, a: -1.45 }, { p: 1, hx: 10, hy: -86, a: -2.28 }],
  dag5:   [{ p: 0, hx: 10, hy: -86, a: -2.28 }, { p: 1, hx: 24, hy: -80, a: -2.72 }],
  dagOff0:[{ p: 0, hx: -22, hy: -84, a: 1.05 }, { p: 1, hx: -16, hy: -102, a: -2.25 }],
  dagOff1:[{ p: 0, hx: -16, hy: -102, a: -2.25 }, { p: 1, hx: -12, hy: -90, a: -1.4 }],
  dagOff2:[{ p: 0, hx: -12, hy: -90, a: -1.4 }, { p: 1, hx: 46, hy: -90, a: 0.14 }],
  dagOff3:[{ p: 0, hx: 46, hy: -90, a: 0.14 }, { p: 1, hx: -16, hy: -88, a: 1.05 }],
  dagOff4:[{ p: 0, hx: -16, hy: -88, a: 1.05 }, { p: 1, hx: -18, hy: -82, a: 1.15 }]
};

// Smooth cubic-eased keyframe interpolation dedicated to finishers (keeps combat/visual interpKey identical).
function smoothInterpKey(key, p) {
  const c = clamp(p, 0, 1);
  return interpKey(key, c * c * (3 - 2 * c));
}

function getFinisherPose(f) {
  const fn = finisher;
  if (!fn || f !== fn.winner) return null;
  const t = fn.t;
  if (fn.kind === 'sword') {
    if (t < 0.16) return smoothInterpKey(FINISHER_POSES.sword0, t / 0.16);
    if (t < 0.30) return smoothInterpKey(FINISHER_POSES.sword1, (t - 0.16) / 0.14);
    if (t < 0.46) return smoothInterpKey(FINISHER_POSES.sword2, (t - 0.30) / 0.16);
    if (t < 0.78) return smoothInterpKey(FINISHER_POSES.sword3, (t - 0.46) / 0.32);
    const br = Math.sin((t - 0.78) * 3.4);
    return { hx: 26 + br * 1.2, hy: -150 + br * 2.2, a: -1.52 + br * 0.04 };
  }
  if (fn.kind === 'axe') {
    if (t < 0.38) return smoothInterpKey(FINISHER_POSES.axe0, t / 0.38);
    if (t < 0.50) return smoothInterpKey(FINISHER_POSES.axe1, (t - 0.38) / 0.12);
    if (t < 1.22) {
      const rec = settleCurve(t, 0.72, 0.50);
      return { hx: 22 - 2 * rec, hy: -84 - 12 * rec, a: 0.72 - 0.45 * rec };
    }
    const br = Math.sin((t - 1.22) * 3.2);
    return { hx: 20, hy: -96 + br * 2.0, a: 0.27 + br * 0.05 };
  }
  if (t < 0.16) return smoothInterpKey(FINISHER_POSES.dag0, t / 0.16);
  if (t < 0.30) return smoothInterpKey(FINISHER_POSES.dag1, (t - 0.16) / 0.14);
  if (t < 0.42) return smoothInterpKey(FINISHER_POSES.dag2, (t - 0.30) / 0.12);
  if (t < 0.54) return smoothInterpKey(FINISHER_POSES.dag3, (t - 0.42) / 0.12);
  if (t < 0.88) return smoothInterpKey(FINISHER_POSES.dag4, (t - 0.54) / 0.34);
  if (t < 1.04) return smoothInterpKey(FINISHER_POSES.dag5, (t - 0.88) / 0.16);
  const br = Math.sin((t - 1.04) * 3.8);
  return { hx: 24 + br * 2, hy: -80 + br * 2.5, a: -2.72 + br * 0.08 };
}

function getFinisherKoRotation(f) {
  // Defeated fighters now drop to their knees inside drawKneelingDeath() instead
  // of tipping over flat like a board.
  return 0;
}

function drawFinisherBehind() {
  const fn = finisher;
  if (!fn) return;
  const t = fn.t;
  if (fn.kind === 'sword' && t >= 0.48) {
    // Radiant golden victory cathedral rays fanning behind the winner.
    const a = clamp((t - 0.48) / 0.34, 0, 1) * clamp(1 - (t - 1.30) / 0.70, 0, 1);
    if (a > 0) {
      ctx.save();
      ctx.translate(fn.winner.x, GROUND - 112);
      ctx.globalAlpha = a * 0.30;
      ctx.fillStyle = PALETTE.gold;
      for (let i = 0; i < 8; i++) {
        const ang = time * 0.45 + i * (Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang - 0.11) * 200, Math.sin(ang - 0.11) * 200);
        ctx.lineTo(Math.cos(ang + 0.11) * 200, Math.sin(ang + 0.11) * 200);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  } else if (fn.kind === 'axe' && fn.slammed) {
    // Twin expanding shockwave rings + glowing molten earth fissures at the slam point.
    const lt = t - 0.48;
    const waveA = clamp(1 - lt / 0.90, 0, 1);
    if (waveA > 0) {
      const r1 = 22 + lt * 290;
      const r2 = 12 + lt * 190;
      ctx.save();
      ctx.globalAlpha = waveA * 0.75;
      ctx.strokeStyle = PALETTE.sparkGold;
      ctx.lineWidth = 6.5 * waveA + 1;
      ctx.beginPath(); ctx.ellipse(fn.hitX, GROUND + 6, r1, r1 * 0.20, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = waveA * 0.48;
      ctx.strokeStyle = '#ff6d00';
      ctx.lineWidth = 4 * waveA + 1;
      ctx.beginPath(); ctx.ellipse(fn.hitX, GROUND + 6, r2, r2 * 0.18, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const crackA = clamp(1 - lt / 1.45, 0, 1);
    if (crackA > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      // Glowing molten ember core inside fractured earth seams.
      ctx.globalAlpha = crackA * 0.65 * (0.75 + 0.25 * Math.sin(time * 12));
      ctx.strokeStyle = '#ff6d00';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(fn.hitX - 8, GROUND + 4); ctx.lineTo(fn.hitX - 30, GROUND + 13); ctx.lineTo(fn.hitX - 58, GROUND + 25);
      ctx.moveTo(fn.hitX + 6, GROUND + 5); ctx.lineTo(fn.hitX + 34, GROUND + 15); ctx.lineTo(fn.hitX + 62, GROUND + 29);
      ctx.moveTo(fn.hitX - 2, GROUND + 7); ctx.lineTo(fn.hitX - 18, GROUND + 36);
      ctx.moveTo(fn.hitX + 8, GROUND + 2); ctx.lineTo(fn.hitX + 40, GROUND + 9);
      ctx.stroke();
      ctx.globalAlpha = crackA;
      ctx.strokeStyle = '#1f130d';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }
  } else if (fn.kind === 'dagger') {
    // Deep shadow veil across arena during the shinobi execution flurry.
    const a = t < 0.16 ? t / 0.16
      : t < 0.94 ? 1
      : clamp(1 - (t - 0.94) / 0.45, 0, 1);
    if (a > 0) {
      ctx.fillStyle = 'rgba(8, 12, 24, ' + (0.48 * a).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // Silhouetted crouched shadow afterimages + trailing headband scarf & dual gleam streaks.
    for (let i = 0; i < fn.afterimages.length; i++) {
      const g = fn.afterimages[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, g.alpha);
      ctx.translate(g.x, GROUND);
      ctx.scale(g.dir, 1);
      ctx.fillStyle = fn.winner.isPlayer ? PALETTE.ninjaDark : '#4a1d22';
      ctx.beginPath(); ctx.ellipse(-4, -56, 13, 24, 0.50, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, -86, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = fn.winner.colors.light; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-2, -90); ctx.quadraticCurveTo(-22, -98, -36, -88); ctx.stroke();
      ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(4, -76); ctx.lineTo(-44, -74); ctx.moveTo(0, -58); ctx.lineTo(-34, -56); ctx.stroke();
      ctx.restore();
    }
  }
}

function drawFinisherFront() {
  const fn = finisher;
  if (!fn) return;
  const t = fn.t;
  if (fn.kind === 'sword') {
    // Sweeping golden crescent blade trail on slash ① (0.16..0.44s) & slash ② (0.30..0.60s)
    if (t >= 0.16 && t < 0.60) {
      ctx.save();
      ctx.translate(fn.winner.x, GROUND - 108);
      ctx.scale(fn.dir, 1);
      ctx.lineCap = 'round';
      if (t < 0.44) {
        const a1 = clamp(1 - (t - 0.24) / 0.20, 0, 1) * clamp((t - 0.16) / 0.06, 0, 1);
        ctx.globalAlpha = a1 * 0.72;
        ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.arc(8, 0, 74, -2.0, 0.85); ctx.stroke();
        ctx.globalAlpha = a1;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(8, 0, 76, -1.65, 0.85); ctx.stroke();
      }
      if (t >= 0.30) {
        const a2 = clamp(1 - (t - 0.42) / 0.18, 0, 1) * clamp((t - 0.30) / 0.06, 0, 1);
        ctx.globalAlpha = a2 * 0.78;
        ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 16;
        ctx.beginPath(); ctx.arc(10, -4, 78, 0.85, -1.85, true); ctx.stroke();
        ctx.globalAlpha = a2;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(10, -4, 80, 0.55, -1.85, true); ctx.stroke();
      }
      ctx.restore();
    }
    // Staggered tapered golden X-cross beams slicing through the loser.
    if (t >= 0.24 && t < 1.32) {
      const beams = [
        { start: 0.24, ang: 0.62 },
        { start: 0.42, ang: -0.62 }
      ];
      ctx.save();
      ctx.translate(fn.hitX, fn.hitY);
      ctx.lineCap = 'round';
      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        if (t < b.start) continue;
        const lt = t - b.start;
        const grow = clamp(lt / 0.08, 0, 1);
        const a = clamp(1 - lt / 0.88, 0, 1);
        const len = (100 + lt * 48) * grow;
        const w = (13 * a + 2);
        ctx.save();
        ctx.rotate(b.ang);
        ctx.globalAlpha = a * 0.72;
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.moveTo(-len, 0); ctx.lineTo(-len * 0.2, -w * 0.55); ctx.lineTo(len, 0); ctx.lineTo(-len * 0.2, w * 0.55);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(-len * 0.9, 0); ctx.lineTo(-len * 0.15, -w * 0.24); ctx.lineTo(len * 0.9, 0); ctx.lineTo(-len * 0.15, w * 0.24);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  } else if (fn.kind === 'axe' && t >= 0.36 && t < 0.82) {
    // Meteoric fiery orange-gold downward axe cleave arc!
    const lt = t - 0.36;
    const a = clamp(lt / 0.06, 0, 1) * clamp(1 - (t - 0.52) / 0.30, 0, 1);
    if (a > 0) {
      ctx.save();
      ctx.translate(fn.winner.x, GROUND - fn.winner.airY - 102);
      ctx.scale(fn.dir, 1);
      ctx.lineCap = 'round';
      ctx.globalAlpha = a * 0.65;
      ctx.strokeStyle = '#ff6d00'; ctx.lineWidth = 22;
      ctx.beginPath(); ctx.arc(10, 0, 86, -2.25, 0.78); ctx.stroke();
      ctx.globalAlpha = a * 0.95;
      ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(10, 0, 88, -1.95, 0.78); ctx.stroke();
      ctx.restore();
    }
  } else if (fn.kind === 'dagger' && t >= 0.20 && t < 1.32) {
    // 3 tapered razor-crescent wounds suspended across target, erupting cleanly at 0.94s!
    const slashes = [
      { start: 0.20, ang: -0.56, oy: -16, color: '#fff' },
      { start: 0.34, ang: 0.50,  oy: 0,   color: PALETTE.steelLight },
      { start: 0.48, ang: -0.18, oy: 16,  color: PALETTE.flashRed }
    ];
    const burst = t >= 0.94;
    const ba = burst ? clamp(1 - (t - 0.94) / 0.38, 0, 1) : 1;
    ctx.save();
    for (let i = 0; i < slashes.length; i++) {
      const s = slashes[i];
      if (t < s.start) continue;
      const drawProg = clamp((t - s.start) / 0.06, 0, 1);
      const len = (burst ? 112 + (t - 0.94) * 200 : 86) * drawProg;
      const w = burst ? 11 * ba + 1.5 : 4.2;
      ctx.save();
      ctx.translate(fn.hitX, fn.hitY + s.oy);
      ctx.rotate(s.ang);
      ctx.globalAlpha = ba * 0.85;
      ctx.fillStyle = burst ? PALETTE.flashRed : s.color;
      ctx.beginPath();
      ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -w * 0.75, len, 0); ctx.quadraticCurveTo(0, w * 0.42, -len, 0);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = ba;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-len * 0.92, 0); ctx.quadraticCurveTo(0, -w * 0.34, len * 0.92, 0); ctx.quadraticCurveTo(0, w * 0.20, -len * 0.92, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawDeathFx(fn);

  if (fn.flash > 0) {
    ctx.fillStyle = fn.kind === 'axe'
      ? 'rgba(255, 190, 90, ' + (fn.flash * 0.35).toFixed(3) + ')'
      : fn.kind === 'dagger'
      ? 'rgba(255, 70, 70, ' + (fn.flash * 0.30).toFixed(3) + ')'
      : 'rgba(255, 245, 190, ' + (fn.flash * 0.40).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

// The celebration fires when the overlay actually appears (end of the KO
// finisher, see updateFinisher), not when endMatch hides it — so the confetti
// and fanfare land on the card, never behind it.
function celebrateWinner(winner) {
  if (winnerEl.classList.contains('win')) {
    const palette = [PALETTE.gold, PALETTE.brightYellow, PALETTE.sparkGold, PALETTE.steelLight, PALETTE.blueLight];
    for (let i = 0; i < 4; i++)
      spawnParticles(winner.x + (Math.random() - 0.5) * 420, FX.y.victory - Math.random() * 90, 26, palette[i % palette.length]);
    spawnParticles(W / 2, H * 0.28, 60, PALETTE.gold);
  } else {
    spawnParticles(winner.x, FX.y.victory, 16, PALETTE.flashRed);
    spawnParticles(winner.x, FX.y.victory, 12, PALETTE.redLight);
  }
  playFanfare(winnerEl.classList.contains('win'));
}

// Win/Lose celebration card. The winner/loser judgement is per mode:
//   online — "you" is the host's blue side; the guest is told who won.
//   2P     — either side may win; neither is "you", so the card is gold
//            for the winner's side (blue / red accent via the winner's HP bar).
//   vs AI  — a player win celebrates; an enemy win sags the card.
function endMatch(winner) {
  const loser = winner === player ? ai : player;
  const winnerMeta = MENU_CHARS.find(c => c.weapon === winner.weapon) || MENU_CHARS[0];
  const loserMeta = MENU_CHARS.find(c => c.weapon === loser.weapon) || MENU_CHARS[0];
  // Character title, side-aware: Crusader on the blue side, Saracen on red.
  const titleOf = (f, meta) => f.isPlayer ? meta.title : meta.enemyTitle;
  const sideTag = f => f.isPlayer ? 'BLUE' : 'RED';
  const isPlayerWin = winner === player;
  // Online: "you" is the host's blue side. 2P: both sides are local players.
  const isLocalWin = netOnline() ? isPlayerWin === (net.role === 'host') : true;
  const durationSec = net.matchStartedAt
    ? Math.max(0, Math.round(performance.now() / 1000 - net.matchStartedAt))
    : 0;

  player.special = null; ai.special = null;
  gameState = 'over';
  crowdExcite = 1;
  startFinisher(winner);
  spawnParticles(winner.x, FX.y.victory, 40, PALETTE.gold);
  netMatchFinished(winner);
  winnerDeeds.textContent = winner.hits + ' Hit' + (winner.hits === 1 ? '' : 's') +
    ' · ' + winner.crits + ' Crit' + (winner.crits === 1 ? '' : 's') +
    ' · ' + winner.blocks + ' Parr' + (winner.blocks === 1 ? 'y' : 'ies');
  rematchBtn.style.display = (net.role === 'guest' && net.connected) ? 'none' : '';
  if (netOnline()) {
    const name = netSideName(winner === player ? 'blue' : 'red');
    const mine = isLocalWin;
    winnerTitle.textContent = mine ? 'YOU WIN!' : name.toUpperCase() + ' WINS!';
    winnerText.textContent = mine ? 'Victory over ' + net.peerNick + '!' : name + ' claims the duel.';
    winnerWinnerStat.textContent = titleOf(winner, winnerMeta);
    winnerSurvivorStat.textContent = Math.max(0, Math.round(winner.hp)) + ' HP';
    winnerDurationStat.textContent = durationSec + 's';
    winnerMedal.textContent = mine ? '🏆' : '⚔️';
    winnerEl.classList.toggle('win', mine);
    winnerEl.classList.toggle('lose', !mine);
  } else if (gameMode === '2p') {
    const sideName = sideTag(winner) + ' (P' + (winner.isPlayer ? 1 : 2) + ') ' + titleOf(winner, winnerMeta);
    winnerTitle.textContent = sideTag(winner) + ' (P' + (winner.isPlayer ? 1 : 2) + ') WINS!';
    winnerText.textContent = titleOf(winner, winnerMeta) + ' triumphs over ' + titleOf(loser, loserMeta) + '!';
    winnerWinnerStat.textContent = sideName;
    winnerSurvivorStat.textContent = Math.max(0, Math.round(winner.hp)) + ' HP';
    winnerDurationStat.textContent = durationSec + 's';
    winnerMedal.textContent = '🏆';
    winnerEl.classList.toggle('win', winner.isPlayer);
    winnerEl.classList.toggle('lose', !winner.isPlayer);
  } else {
    winnerTitle.textContent = winner.labels.winTitle;
    winnerText.textContent = isPlayerWin
      ? titleOf(winner, winnerMeta) + ' triumphs over ' + titleOf(loser, loserMeta) + '!'
      : titleOf(winner, winnerMeta) + ' claims the duel.';
    winnerWinnerStat.textContent = titleOf(winner, winnerMeta);
    winnerSurvivorStat.textContent = Math.max(0, Math.round(winner.hp)) + ' HP';
    winnerDurationStat.textContent = durationSec + 's';
    winnerMedal.textContent = isPlayerWin ? '🏆' : '⚔️';
    winnerEl.classList.toggle('win', isPlayerWin);
    winnerEl.classList.toggle('lose', !isPlayerWin);
  }
  winnerEl.style.display = 'flex';
  winnerEl.classList.add('delay-show');
  setWeaponsLocked(false);          // free to re-pick before the next match
  startMatchBtn.innerHTML = iconHtml('sword') + ' NEXT MATCH';
  lastHUD = '';
}

// Resets both fighters. start=true begins a match (and hides the menu).
function resetMatch(start) {
  player.maxHp = WEAPONS[player.weapon].hp;
  ai.maxHp = enemyMaxHp();
  player.x = 300; ai.x = 660;
  player.facing = 1; ai.facing = -1;
  [player, ai].forEach(f => {
    f.hp = f.maxHp; f.maxStamina = WEAPONS[f.weapon].maxStamina;
    f.stamina = f.maxStamina; f.visStamina = f.maxStamina; f.staminaDelay = 0; f.staminaRegenRamp = 0; f.special = null; f.specialUsed = false; f.specialFade = 0; f.specialReadyPulse = 0; f.wasSpecialReady = true;
    f.ko = false; f.attacking = false; f.attackTime = 0;
    f.hitFlash = 0; f.moving = false;
    f.airY = 0; f.vy = 0; f.kbVx = 0; f.grounded = true;
    f.critAttack = false;
    f.blockTime = 0; f.blockRecoil = 0; f.blockRecoilPower = 1; f.vulnTime = 0; f.blockSuccess = false; f.blockCooldown = 0;
    f.stunTime = 0; f.attackCooldown = 0; f.attackCooldownMax = 0;
    f.blockReadyPulse = 0; f.attackReadyPulse = 0;
    f.deadFade = 1; f.deathRelic = null;
    f.attackDuration = WEAPONS[f.weapon].attackDuration;
    f.jumpTimer = 1.5 + Math.random() * 2;
    f.activeDagger = 0; f.patrolTimer = 0;
    f.aiMode = 'approach'; f.aiModeTimer = 0;
    f.swingReacted = false; f.expectBlockTimer = 0;
    f.hits = 0; f.crits = 0; f.blocks = 0;
    f.comboWindow = 0; f.d2Unlock = 0;
  });
  ai.attackTimer = 1.2; player.attackTimer = 1.0;
  particles = []; texts = []; tornadoEvaps = []; shake = 0; crowdExcite = 0;
  koCam.zoom = 1; koCam.x = W / 2; koCam.y = H / 2; koCam.bar = 0;
  jumpBuffer = 0; p2JumpBuffer = 0; aiMove = 0;
  keys.left = false; keys.right = false;
  p2Keys.left = false; p2Keys.right = false;
  finisher = null;
  winnerEl.style.display = 'none';
  winnerEl.classList.remove('delay-show');
  winnerEl.classList.remove('win', 'lose');
  winnerEl.classList.add('win');
  winnerMedal.textContent = '🏆';
  winnerWinnerStat.textContent = '—';
  winnerSurvivorStat.textContent = '—';
  winnerDurationStat.textContent = '—';
  playAgainBtn.textContent = '↻ Back to Menu';
  gameState = start ? 'fighting' : 'setup';
  if (start) net.matchStartedAt = performance.now() / 1000;
  introTime = 0; introPhase = 0; introPhaseTime = 0;
  introCryP = false; introCryA = false;
  introBlueFocus = 0; introRedFocus = 0;
  introCryAgeP = -1; introCryAgeA = -1;
  if (typeof settingsWrap !== 'undefined' && settingsWrap) settingsWrap.style.display = '';
  menuOverlay.classList.toggle('hidden', !!start);
  setWeaponsLocked(!!start);
  lastHUD = '';
}

// Dramatic two-beat battle-cry intro when the player presses START MATCH / Enter:
//   Beat 0 (Blue): all UI disappears, ragged seam rips open, Blue grows & roars.
//   Beat 1 (Red):  after Space or 1.5s, Blue shrinks, Red grows & roars.
//   After Space or 1.5s more: flashes straight into the duel.
function startMatchIntro() {
  if (net.role && !net.connected) return;     // online: wait for the friend to join
  ensureAudio();
  menuHover = null;
  canvas.style.cursor = 'crosshair';
  setSettingsOpen(false);
  settingsWrap.style.display = 'none';
  finisher = null;
  koCam.zoom = 1; koCam.x = W / 2; koCam.y = H / 2; koCam.bar = 0;
  winnerEl.style.display = 'none';
  winnerEl.classList.remove('delay-show', 'lose');
  winnerEl.classList.add('win');
  gameState = 'intro';
  introTime = 0; introPhase = 0; introPhaseTime = 0;
  introCryP = false; introCryA = false;
  introBlueFocus = 0.2; introRedFocus = 0;
  introCryAgeP = -1; introCryAgeA = -1;
  shake = 6;
  playTing();
}

function advanceIntro() {
  if (gameState !== 'intro') return;
  stopBattleCry();
  if (introPhase === 0) {
    introPhase = 1;
    introPhaseTime = 0;
    shake = Math.max(shake, 5);
  } else {
    resetMatch(true);
  }
}

function updateIntro(dt) {
  introTime += dt;
  introPhaseTime += dt;

  // Smooth spotlight grow/shrink even if the player presses Space early.
  const bTarget = introPhase === 0 ? 1 : 0;
  const rTarget = introPhase === 1 ? 1 : 0;
  const rate = Math.min(1, dt * 7.5);
  introBlueFocus += (bTarget - introBlueFocus) * rate;
  introRedFocus  += (rTarget - introRedFocus)  * rate;

  if (introPhase === 0) {
    if (!introCryP && introPhaseTime >= 0.14) {
      introCryP = true;
      introCryAgeP = 0;
      shake = Math.max(shake, 8);
      playBattleCry(player.weapon, true);
    }
    if (introCryP) introCryAgeP += dt;
    if (introPhaseTime >= INTRO_BEAT_DUR) advanceIntro();
  } else {
    if (introCryP) introCryAgeP += dt;
    if (!introCryA && introPhaseTime >= 0.16) {
      introCryA = true;
      introCryAgeA = 0;
      shake = Math.max(shake, 9);
      playBattleCry(ai.weapon, false);
    }
    if (introCryA) introCryAgeA += dt;
    if (introPhaseTime >= INTRO_BEAT_DUR) advanceIntro();
  }
}

function setWeaponsLocked(locked) {
  weaponSelect.classList.toggle('locked', locked);
}

