/* ---------------- DRAWING ---------------- */
function interpKey(key, p) {
  for (let i = 0; i < key.length - 1; i++) {
    if (p <= key[i + 1].p) {
      const t = (p - key[i].p) / (key[i + 1].p - key[i].p);
      return {
        hx: key[i].hx + (key[i + 1].hx - key[i].hx) * t,
        hy: key[i].hy + (key[i + 1].hy - key[i].hy) * t,
        a:  key[i].a  + (key[i + 1].a  - key[i].a)  * t
      };
    }
  }
  return key[key.length - 1];
}

/* One blocking stance per weapon, picked by WEAPONS[x].blockStance:
   'shield'        → sword angled up, the round shield drawn in front
   'vertical-haft' → the axe held straight up (identical drawing, new pose)
   'crossed'       → one blade of the X, the other is mirrored in
                     drawBlockingExtras, both handles pointing down          */
const BLOCK_POSE = {
  'shield':        { hx: 26, hy: -100, a: -0.5 },
  'vertical-haft': { hx: 30, hy: -96,  a: -Math.PI / 2 },
  'crossed':       { hx: 22, hy: -84,  a: -1.05 }
};

const POSES = {
  crit: [
    { p: 0,    hx: 24,  hy: -104, a: -0.65 },
    { p: 0.28, hx: -12, hy: -148, a: -2.1  },
    { p: 0.58, hx: 48,  hy: -64,  a: 1.32  },
    { p: 1,    hx: 24,  hy: -104, a: -0.65 }
  ],
  axe: [
    { p: 0,    hx: 18,  hy: -98,  a: -0.78 },
    { p: 0.36, hx: -8,  hy: -146, a: -2.18 },
    { p: 0.62, hx: 46,  hy: -70,  a: 0.95  },
    { p: 0.80, hx: 40,  hy: -74,  a: 1.05  },
    { p: 1,    hx: 18,  hy: -98,  a: -0.78 }
  ],
  sword: [
    { p: 0,    hx: 24,  hy: -104, a: -0.65 },
    { p: 0.32, hx: -14, hy: -136, a: -2.2  },
    { p: 0.60, hx: 44,  hy: -86,  a: 0.55  },
    { p: 0.78, hx: 40,  hy: -82,  a: 0.78  },
    { p: 1,    hx: 24,  hy: -104, a: -0.65 }
  ],
  // Dagger combo alternates ONE hand at a time:
  //   stab ① -> FRONT hand thrusts high (back hand stays ready behind)
  //   stab ② -> BACK hand thrusts low (front hand tucks back guarding)
  dagger0: [
    { p: 0,    hx: 24,  hy: -104, a: -0.65 },
    { p: 0.28, hx: 4,   hy: -116, a: -0.95 },
    { p: 0.55, hx: 46,  hy: -110, a: -0.05 },
    { p: 1,    hx: 24,  hy: -104, a: -0.65 }
  ],
  dagger1FrontHold: [
    { p: 0,    hx: 24,  hy: -104, a: -0.65 },
    { p: 0.35, hx: 12,  hy: -106, a: -1.18 },
    { p: 0.65, hx: 14,  hy: -108, a: -1.10 },
    { p: 1,    hx: 24,  hy: -104, a: -0.65 }
  ],
  dagger1Off: [
    { p: 0,    hx: -22, hy: -84,  a: 1.05  },
    { p: 0.26, hx: 2,   hy: -96,  a: -0.25 },
    { p: 0.55, hx: 48,  hy: -88,  a: 0.16  },
    { p: 1,    hx: -22, hy: -84,  a: 1.05  }
  ],
  // Falling crit: staggered front-then-back follow-through (never simultaneous!).
  daggerCritOff: [
    { p: 0,    hx: -22, hy: -84,  a: 1.05  },
    { p: 0.34, hx: -20, hy: -96,  a: -0.95 },
    { p: 0.58, hx: -8,  hy: -140, a: -1.95 },
    { p: 0.80, hx: 44,  hy: -72,  a: 1.15  },
    { p: 1,    hx: -22, hy: -84,  a: 1.05  }
  ]
};

function isDaggerSpecialCrouched(f) {
  return !!(f.special && f.special.kind === 'dagger');
}

function isBlockRecoiling(f) {
  return f.blockRecoil > 0 && !f.ko && !finisher && !f.attacking && !f.special;
}

function getOffDaggerPose(f) {
  if (f.weapon !== 'dagger') return null;
  if (isBlockRecoiling(f)) {
    return getBlockRecoilAnim(f).offPose;
  }
  if (!f.cryPose && f.menuIdle) return getMenuIdle(f).offPose || null;
  if (f.blockTime > 0) return null;
  if (isDaggerSpecialCrouched(f)) {
    return { hx: -8, hy: -88, a: 2.55 };
  }
  if (isExhausted(f)) {
    const pant = Math.sin(time * 7.2 + f.phase);
    return { hx: -10, hy: -72 + pant * 2.5, a: 1.75 + pant * 0.04 };
  }
  if (finisher && finisher.kind === 'dagger' && f === finisher.winner) {
    const t = finisher.t;
    if (t < 0.16) return smoothInterpKey(FINISHER_POSES.dagOff0, t / 0.16);
    if (t < 0.30) return smoothInterpKey(FINISHER_POSES.dagOff1, (t - 0.16) / 0.14);
    if (t < 0.44) return smoothInterpKey(FINISHER_POSES.dagOff2, (t - 0.30) / 0.14);
    if (t < 0.54) return smoothInterpKey(FINISHER_POSES.dagOff3, (t - 0.44) / 0.10);
    if (t < 0.88) return smoothInterpKey(FINISHER_POSES.dagOff4, (t - 0.54) / 0.34);
    const br = Math.sin((t - 0.88) * 3.8);
    return { hx: -18 - br * 1.5, hy: -82 + br * 2, a: 1.15 + br * 0.06 };
  }
  if (!f.attacking) return null;
  const p = Math.min(1, f.attackTime / f.attackDuration);
  if (f.critAttack) return interpKey(POSES.daggerCritOff, p);
  // Only the BACK hand attacks on stab ②!
  if (f.activeDagger === 1) return interpKey(POSES.dagger1Off, p);
  return null;
}

function getPose(f) {
  const fp = getFinisherPose(f);
  if (fp) return fp;
  if (f.blockTime > 0) return BLOCK_POSE[WEAPONS[f.weapon].blockStance];
  if (!f.attacking) {
    if (isFalling(f)) {
      return f.weapon === 'axe'
        ? { hx: 22, hy: -96 + Math.sin(time * 10) * 1.5, a: -0.35 }
        : { hx: 34, hy: -90 + Math.sin(time * 10) * 1.5, a: 0.45 };
    }
    const tIdle = isFrozenByBarrage(f) ? 0 : time;
    if (f.weapon === 'axe') {
      // Natural two-handed guard angle while idle.
      return {
        hx: 18, hy: -98 + Math.sin(tIdle * 3 + f.phase) * 2,
        a: -0.78 + Math.sin(tIdle * 2.2 + f.phase) * 0.06
      };
    }
    return {
      hx: 24, hy: -104 + Math.sin(tIdle * 3 + f.phase) * 2,
      a: -0.65 + Math.sin(tIdle * 2.2 + f.phase) * 0.07
    };
  }
  const p = Math.min(1, f.attackTime / f.attackDuration);
  if (f.critAttack) return interpKey(POSES.crit, p);
  if (f.weapon === 'dagger') return interpKey(f.activeDagger === 1 ? POSES.dagger1FrontHold : POSES.dagger0, p);
  return interpKey(POSES[f.weapon] || POSES.sword, p);
}

// Whole-body anticipation lean, forward lunge, follow-through, and hit recoil.
function getBodyMotion(f) {
  let dx = 0, lean = 0;
  if (finisher && finisher.kind === 'dagger') {
    const t = finisher.t;
    if (f === finisher.winner) {
      // Dynamic crouch wind-up -> low forward dash lean -> brake skid -> relaxed upright breathing.
      if (t < 0.16) {
        const k = settleCurve(t, 0, 0.16);
        return { dx: -8 * k, lean: 0.34 * k };
      }
      if (t < 0.52) {
        const k = (t - 0.16) / 0.36;
        return { dx: 6 * Math.sin(k * Math.PI), lean: 0.44 + Math.sin(k * Math.PI * 3) * 0.08 };
      }
      if (t < 0.88) {
        const k = settleCurve(t, 0.52, 0.36);
        return { dx: 6 * (1 - k), lean: 0.42 * (1 - k) + 0.08 * k };
      }
      const flick = Math.sin(clamp((t - 0.88) / 0.18, 0, 1) * Math.PI);
      const breathe = Math.sin((t - 0.88) * 3.8);
      return { dx: -3 * flick, lean: 0.08 - 0.10 * flick + breathe * 0.03 };
    }
    if (f === finisher.loser && !finisher.deathTriggered) {
      // Loser reacts with sharp staggered flinches on each of the 3 slashes instead of freezing stiff!
      let jolt = 0;
      if (t >= 0.20 && t < 0.34) jolt = Math.sin(((t - 0.20) / 0.14) * Math.PI) * -1.0;
      else if (t >= 0.34 && t < 0.48) jolt = Math.sin(((t - 0.34) / 0.14) * Math.PI) * 0.85;
      else if (t >= 0.48 && t < 0.88) {
        const hit3 = Math.max(0, 1 - (t - 0.48) / 0.22);
        const tremble = Math.sin(t * 42) * 0.18;
        jolt = -1.25 * hit3 + tremble;
      }
      return { dx: jolt * 6, lean: jolt * 0.18 };
    }
  }
  if (finisher && finisher.kind === 'sword' && f === finisher.winner) {
    const t = finisher.t;
    if (t < 0.16) {
      const k = settleCurve(t, 0, 0.16);
      return { dx: -7 * k, lean: -0.18 * k };
    }
    if (t < 0.30) {
      const k = settleCurve(t, 0.16, 0.14);
      return { dx: -7 + 19 * k, lean: -0.18 + 0.44 * k };
    }
    if (t < 0.46) {
      const k = settleCurve(t, 0.30, 0.16);
      return { dx: 12 + 6 * k, lean: 0.26 - 0.30 * k };
    }
    const rec = settleCurve(t, 0.46, 0.44);
    const br = Math.sin(Math.max(0, t - 0.90) * 3.4);
    return { dx: 18 * (1 - rec * 0.6), lean: -0.04 * (1 - rec) + 0.03 * rec + br * 0.02 };
  }
  if (finisher && finisher.kind === 'axe') {
    const t = finisher.t;
    if (f === finisher.winner) {
      if (t < 0.12) {
        const k = settleCurve(t, 0, 0.12);
        lean = 0.22 * k;
      } else if (t < 0.38) {
        const k = settleCurve(t, 0.12, 0.26);
        lean = 0.22 - 0.46 * k;
      } else if (t < 0.50) {
        const k = (t - 0.38) / 0.12;
        const snap = 1 - (1 - k) * (1 - k);
        dx = 14 * snap;
        lean = -0.24 + 0.82 * snap;
      } else if (t < 1.22) {
        const rec = settleCurve(t, 0.72, 0.50);
        dx = 14 * (1 - 0.55 * rec);
        lean = 0.58 * (1 - 0.74 * rec);
      } else {
        const br = Math.sin((t - 1.22) * 3.2);
        dx = 6;
        lean = 0.15 + br * 0.025;
      }
      return { dx, lean };
    }
    if (f === finisher.loser && !finisher.deathTriggered && t >= 0.48) {
      const k = clamp((t - 0.48) / 0.22, 0, 1);
      return { dx: -8 * k, lean: -0.45 * Math.sin(clamp((t - 0.48) / 0.48, 0, 1) * Math.PI) };
    }
  }
  if (isDaggerSpecialCrouched(f)) {
    const ph = f.special.phase;
    if (ph === 'crouch') return { dx: -4, lean: 0.44 };
    if (ph === 'dash') return { dx: 6, lean: 0.56 };
    return { dx: 0, lean: 0.38 };
  }
  if (f.attacking && f.blockTime <= 0) {
    const p = Math.min(1, f.attackTime / f.attackDuration);
    const power = f.critAttack ? 1.25 : f.weapon === 'axe' ? 1.15 : f.weapon === 'dagger' ? 0.85 : 1.0;
    if (p < 0.34) {
      const k = Math.sin((p / 0.34) * Math.PI * 0.5);
      dx = -5 * power * k;
      lean = -0.13 * power * k;
    } else if (p < 0.62) {
      const k = (p - 0.34) / 0.28;
      const snap = 1 - (1 - k) * (1 - k);
      dx = (-5 + 20 * snap) * power;
      lean = (-0.13 + 0.34 * snap) * power;
    } else {
      const k = (p - 0.62) / 0.38;
      const ease = 1 - k * k;
      dx = 15 * power * ease;
      lean = 0.21 * power * ease;
    }
  }
  if (f.hitFlash > 0) {
    dx -= f.hitFlash * 7;
    lean -= f.hitFlash * 0.14;
  }
  return { dx, lean };
}

// Round steel shield (r=22) — Crusader cross shield (blue) vs Saracen crescent buckler (red).
function drawRoundShield(x, y, r, color, isSaracen) {
  ctx.fillStyle = color || PALETTE.shieldBlue;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r - 4, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();

  if (isSaracen) {
    // Saracen buckler/targe (~1187 AD): ornate brass rim, geometric ring & gold crescent.
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2); ctx.stroke();
    // Crescent emblem tucked left-of-boss.
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(x - 1, y, r * 0.48, 0.7, Math.PI * 2 - 0.7);
    ctx.arc(x + 3.5, y, r * 0.38, Math.PI * 2 - 0.85, 0.85, true);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#9a7d0a'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#d4ac0d';
    ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7d6608'; ctx.lineWidth = 1.4;
    ctx.stroke();
    return;
  }

  // Crusader round shield (~1150 AD): crisp white & gold cross + steel rim & boss.
  ctx.strokeStyle = '#f8f9fa'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(x, y - r + 3); ctx.lineTo(x, y + r - 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r + 3, y); ctx.lineTo(x + r - 3, y); ctx.stroke();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, y - r + 3); ctx.lineTo(x, y + r - 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r + 3, y); ctx.lineTo(x + r - 3, y); ctx.stroke();
  ctx.strokeStyle = '#566573'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#aab7b8';
  ctx.beginPath(); ctx.arc(x, y, r * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#566573'; ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Interlocking ring texture batched into a single path (no clip() overhead).
function drawChainmail(yTop, yBot) {
  const h = yBot - yTop;
  ctx.strokeStyle = '#4d5b66';
  ctx.lineWidth = 1;
  ctx.beginPath();
  let row = 0;
  for (let y = yTop + 5; y < yBot - 2; y += 6, row++) {
    const t = (y - yTop) / h;
    const xMin = -11 - 2 * t + 2.4;
    const xMax = 13 - 2 * t - 2.4;
    const off = (row & 1) ? 3 : 0;
    for (let x = -11 + off; x <= xMax; x += 6) {
      if (x < xMin) continue;
      ctx.moveTo(x + 2.4, y);
      ctx.arc(x, y, 2.4, 0, Math.PI);
    }
  }
  ctx.stroke();
}

function drawLegs(f, c) {
  const crouched = isDaggerSpecialCrouched(f);
  const hipY = crouched ? -42 : -68;
  let f1x, f1y, f2x, f2y;
  if (crouched) {
    // Low crouched stance: feet wide under deeply bent knees.
    f1x = 18; f1y = 0; f2x = -22; f2y = 0;
  } else if (f.moving && f.grounded) {
    const s = Math.sin(f.walkPhase);
    f1x = s * 20;  f1y = -Math.max(0, Math.cos(f.walkPhase)) * 6;
    f2x = -s * 20; f2y = -Math.max(0, -Math.cos(f.walkPhase)) * 6;
  } else if (!f.grounded) { f1x = 12; f1y = 6; f2x = -10; f2y = 14; }
  else { f1x = 17; f1y = 0; f2x = -15; f2y = 0; }

  const isShinobi = f.weapon === 'dagger' && f.isPlayer;
  const isSamurai = f.weapon === 'dagger' && !f.isPlayer;
  const isSaracen = f.weapon === 'sword' && !f.isPlayer;
  const isRus     = f.weapon === 'axe' && !f.isPlayer;

  ctx.lineCap = 'round';
  if (crouched) { ctx.save(); ctx.lineJoin = 'round'; }
  ctx.strokeStyle = isShinobi ? '#111922' : (isSamurai ? '#2c1215' : c.dark); ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(0, hipY);
  if (crouched) ctx.lineTo(-8, -22);
  ctx.lineTo(f2x, f2y); ctx.stroke();
  ctx.strokeStyle = isShinobi ? PALETTE.ninjaDark : (isSamurai ? '#4a1d22' : c.primary);
  ctx.beginPath(); ctx.moveTo(0, hipY);
  if (crouched) ctx.lineTo(24, -22);
  ctx.lineTo(f1x, f1y); ctx.stroke();
  if (crouched) ctx.restore();
  if (isShinobi) {
    // Blue cloth ankle wraps (kyahan).
    ctx.strokeStyle = c.primary; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(f1x - 3, f1y - 11); ctx.lineTo(f1x + 3, f1y - 11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f2x - 3, f2y - 11); ctx.lineTo(f2x + 3, f2y - 11); ctx.stroke();
  } else if (isSamurai) {
    // Crimson lacquered suneate shin guards laced with gold.
    ctx.strokeStyle = '#922b21'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(f1x * 0.72, -24); ctx.lineTo(f1x, f1y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f2x * 0.72, -24); ctx.lineTo(f2x, f2y - 4); ctx.stroke();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(f1x * 0.75 - 4, -20); ctx.lineTo(f1x * 0.75 + 4, -20); ctx.stroke();
  } else if (isRus) {
    // Gold-trimmed riding boot cuffs for Rus' Druzhina.
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(f1x - 4, f1y - 12); ctx.lineTo(f1x + 6, f1y - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f2x - 4, f2y - 12); ctx.lineTo(f2x + 6, f2y - 12); ctx.stroke();
  }
  if (isSaracen) {
    // Pointed curled leather boots.
    ctx.fillStyle = '#4e342e';
    ctx.beginPath(); ctx.moveTo(f1x - 4, f1y - 4); ctx.lineTo(f1x + 12, f1y - 4);
    ctx.quadraticCurveTo(f1x + 18, f1y - 8, f1x + 14, f1y + 2); ctx.lineTo(f1x - 4, f1y + 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(f2x - 4, f2y - 4); ctx.lineTo(f2x + 12, f2y - 4);
    ctx.quadraticCurveTo(f2x + 18, f2y - 8, f2x + 14, f2y + 2); ctx.lineTo(f2x - 4, f2y + 3); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#222';
    ctx.fillRect(f1x - 4, f1y - 4, 16, 7);
    ctx.fillRect(f2x - 4, f2y - 4, 16, 7);
  }
}

// Helper for lamellar scale rows (used by Kievan Rus' Druzhina & Saracen armor).
function drawLamellarRows(yTop, yBot, plateColor, laceColor) {
  ctx.fillStyle = plateColor;
  ctx.beginPath(); ctx.moveTo(-11, yTop); ctx.lineTo(13, yTop); ctx.lineTo(11, yBot); ctx.lineTo(-13, yBot); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = laceColor; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let y = yTop + 7; y < yBot - 2; y += 8) {
    const t = (y - yTop) / (yBot - yTop);
    ctx.moveTo(-11 - 2 * t, y);
    ctx.lineTo(13 - 2 * t, y);
    for (let x = -7; x <= 9; x += 6) {
      ctx.moveTo(x - t, y - 7);
      ctx.lineTo(x - t, y);
    }
  }
  ctx.stroke();
}

function drawTorsoAndHead(f, c, opts) {
  const dead = !!(opts && opts.dead);
  const headRot = (opts && opts.headRot) || 0;
  function beginHead() {
    if (headRot !== 0) {
      ctx.save();
      ctx.translate(2, -120);
      ctx.rotate(headRot);
      ctx.translate(-2, 120);
    }
  }
  function endHead() { if (headRot !== 0) ctx.restore(); }

  /* ════════════════════════════════════════════════════════════════════
     DAGGER RIVALRY — Sengoku Japan (~1550–1600 AD)
       Blue (Player): Shinobi / Ninja (Iga/Koga clan)
       Red  (Enemy):  Sengoku Samurai (crimson lacquered kabuto & do)
     ════════════════════════════════════════════════════════════════════ */
  if (f.weapon === 'dagger') {
    if (!f.isPlayer) {
      // Sengoku Samurai (~1570 AD): layered lacquered crimson do armor, gold odoshi lacing & sode.
      drawLamellarRows(-118, -64, '#7f1d1d', '#d4ac0d');
      // Gold-trimmed lacquered shoulder guard (sode) peeking on upper torso.
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-14, -120); ctx.lineTo(2, -120); ctx.lineTo(0, -104); ctx.lineTo(-16, -106); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Wide crimson obi sash + pleated waist skirt (kusazuri).
      ctx.fillStyle = '#450a0a'; ctx.fillRect(-13, -76, 26, 9);
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-13, -72); ctx.lineTo(13, -72); ctx.stroke();

      beginHead();
      // Head + dark iron menpo half-mask.
      ctx.fillStyle = PALETTE.skin; ctx.beginPath(); ctx.arc(4, -132, 11.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath(); ctx.arc(4, -130, 11.5, 0.15, Math.PI - 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-5, -126); ctx.lineTo(14, -126); ctx.stroke();
      if (dead) {
        ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(8, -134); ctx.lineTo(12.5, -133.5); ctx.stroke();
      } else {
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(10.5, -134, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      // Flared kabuto neck guard (shikoro) behind head.
      ctx.fillStyle = '#7f1d1d'; ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-6, -138); ctx.lineTo(-17, -122); ctx.lineTo(-4, -124); ctx.lineTo(2, -134);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Lacquered crimson kabuto bowl + brow visor (mabizashi).
      ctx.fillStyle = '#271215';
      ctx.beginPath(); ctx.arc(4, -136, 12.8, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8.5, -136); ctx.lineTo(18.5, -134); ctx.stroke();
      // Sweeping gold kuwagata crest horns (classic Sengoku silhouette!).
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(10, -141); ctx.quadraticCurveTo(22, -148, 20, -163); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -142); ctx.quadraticCurveTo(-4, -152, -7, -164); ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(9, -141, 3.2, 0, Math.PI * 2); ctx.fill();
      endHead();
      return;
    }

    // Blue Shinobi (~1570 AD): dark indigo zukin hood, fukumen mask, blue sash & tails.
    ctx.fillStyle = PALETTE.ninjaDark;
    ctx.beginPath(); ctx.moveTo(-11, -118); ctx.lineTo(13, -118); ctx.lineTo(11, -64); ctx.lineTo(-13, -64); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PALETTE.ninjaMid; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-9, -114); ctx.lineTo(9, -76); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -114); ctx.lineTo(-8, -76); ctx.stroke();
    ctx.fillStyle = c.primary; ctx.fillRect(-12, -73, 25, 7);
    ctx.strokeStyle = c.light; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -70);
    ctx.quadraticCurveTo(-22, -62, -26, -50 + (dead ? 4 : Math.sin(time * 5 + f.phase) * 3)); ctx.stroke();
    beginHead();
    ctx.fillStyle = PALETTE.ninjaDark;
    ctx.beginPath(); ctx.arc(4, -132, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.fillRect(2, -136, 12, 6);
    if (dead) {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8, -133); ctx.lineTo(12.5, -132.5); ctx.stroke();
    } else {
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(10.5, -133, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = c.primary; ctx.fillRect(-8, -141, 24, 5);
    ctx.strokeStyle = c.primary; ctx.lineWidth = 3.5;
    const wave = dead ? 8 : Math.sin(time * 6 + f.phase) * 3;
    ctx.beginPath(); ctx.moveTo(-8, -139);
    ctx.quadraticCurveTo(-22, -144 + wave, -32, -132 + wave * 1.4); ctx.stroke();
    ctx.strokeStyle = c.light; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -138);
    ctx.quadraticCurveTo(-20, -135 + (dead ? 10 : -wave * 0.7), -28, -124 + (dead ? 16 : wave * 0.8)); ctx.stroke();
    endHead();
    return;
  }

  /* ════════════════════════════════════════════════════════════════════
     AXE RIVALRY — Viking Age / Eastern Frontier (~1000–1100 AD)
       Blue (Player): Norse Huscarl (Gjermundbu helm, fur mantle, red beard)
       Red  (Enemy):  Kievan Rus' Druzhina (lamellar, pointed shishak helm)
     ════════════════════════════════════════════════════════════════════ */
  if (f.weapon === 'axe') {
    if (!f.isPlayer) {
      // Kievan Rus' Druzhina (~1050 AD): bronze-crimson lamellar armor, gilded belt, pointed shishak.
      drawLamellarRows(-118, -64, '#7b241c', '#d4ac0d');
      // Crimson caftan shoulder trim & gilded belt buckle.
      ctx.fillStyle = '#922b21';
      ctx.fillRect(-13, -118, 28, 7);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(-13, -113, 28, 2);
      ctx.fillStyle = '#4e342e'; ctx.fillRect(-12, -73, 25, 7);
      ctx.fillStyle = PALETTE.gold; ctx.fillRect(-2, -73, 7, 7);

      beginHead();
      // Mail aventail draped over neck.
      ctx.fillStyle = PALETTE.steel;
      ctx.beginPath(); ctx.moveTo(-9, -132); ctx.lineTo(14, -132); ctx.lineTo(10, -114); ctx.lineTo(-12, -114); ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.skin; ctx.beginPath(); ctx.arc(4, -132, 11.5, 0, Math.PI * 2); ctx.fill();
      if (dead) {
        ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(8.5, -133); ctx.lineTo(13, -132); ctx.stroke();
      } else {
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(11, -133, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      // Full dark beard (distinct from Norseman's red braided beard).
      ctx.fillStyle = '#2c221e';
      ctx.beginPath();
      ctx.moveTo(0, -129); ctx.quadraticCurveTo(5, -124, 15, -129);
      ctx.lineTo(15, -118); ctx.quadraticCurveTo(9, -111, 3, -112); ctx.quadraticCurveTo(-2, -115, -3, -122);
      ctx.closePath(); ctx.fill();
      // Pointed gilded Rus' shishak helmet with tall finial spike & crimson horsehair plume.
      ctx.fillStyle = '#b7950b'; ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, -134); ctx.quadraticCurveTo(-6, -150, 4, -162);
      ctx.quadraticCurveTo(14, -150, 17, -134); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = PALETTE.steelMid; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(4, -161); ctx.lineTo(4, -168); ctx.stroke();
      // Crimson horsehair crest flowing from the spire (droops when dead).
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(4, -166);
      ctx.quadraticCurveTo(-12, -164 + (dead ? 10 : Math.sin(time * 5 + f.phase) * 2), -18, -148 + (dead ? 14 : 0)); ctx.stroke();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-9.5, -134); ctx.lineTo(17.5, -134); ctx.stroke();
      // Nasal bar.
      ctx.strokeStyle = '#d4ac0d'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(12, -135); ctx.lineTo(14.5, -128); ctx.stroke();
      endHead();
      return;
    }

    // Norse Huscarl (~1050 AD): steel chainmail, fur mantle, blue tunic, red braided beard, Gjermundbu helm (no horns!).
    ctx.fillStyle = PALETTE.steel;
    ctx.beginPath(); ctx.moveTo(-11, -118); ctx.lineTo(13, -118); ctx.lineTo(11, -64); ctx.lineTo(-13, -64); ctx.closePath(); ctx.fill();
    drawChainmail(-118, -64);
    ctx.fillStyle = PALETTE.walnut;
    ctx.beginPath(); ctx.moveTo(-13, -118); ctx.lineTo(15, -118); ctx.lineTo(13, -108); ctx.lineTo(-12, -108); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.primary; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-9, -112); ctx.lineTo(10, -72); ctx.stroke();
    ctx.fillStyle = PALETTE.walnut; ctx.fillRect(-12, -73, 25, 7);
    ctx.fillStyle = PALETTE.gold; ctx.fillRect(-2, -73, 7, 7);

    beginHead();
    ctx.fillStyle = PALETTE.skin; ctx.beginPath(); ctx.arc(4, -132, 12, 0, Math.PI * 2); ctx.fill();
    if (dead) {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8.5, -133); ctx.lineTo(13, -132); ctx.stroke();
    } else {
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(11, -133, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#922b21'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, -136); ctx.lineTo(13.5, -135); ctx.stroke();
    ctx.fillStyle = PALETTE.redDark;
    ctx.beginPath();
    ctx.moveTo(-1, -129);
    ctx.quadraticCurveTo(4, -124, 15, -129);
    ctx.lineTo(16, -117);
    ctx.quadraticCurveTo(10, -107, 4, -108);
    ctx.quadraticCurveTo(-2, -109, -4, -120);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d35400';
    ctx.beginPath();
    ctx.moveTo(3, -127); ctx.lineTo(11, -127); ctx.lineTo(8, -114); ctx.lineTo(3, -118);
    ctx.closePath(); ctx.fill();
    // Historically accurate Gjermundbu iron spectacle/spangenhelm (no horns!).
    ctx.fillStyle = PALETTE.steelMid;
    ctx.beginPath(); ctx.arc(4, -135, 12.6, Math.PI, 0); ctx.fill();
    // Iron dome cross-ribs & central boss.
    ctx.strokeStyle = '#566573'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-9, -135); ctx.lineTo(17, -135); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -148); ctx.lineTo(4, -135); ctx.stroke();
    // Riveted spectacle eye guard + nasal.
    ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(10.5, -133, 4.2, Math.PI * 0.15, Math.PI * 1.15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, -135); ctx.lineTo(15, -128); ctx.stroke();
    endHead();
    return;
  }

  /* ════════════════════════════════════════════════════════════════════
     SWORD & SHIELD RIVALRY — The Crusades (~1100–1291 AD)
       Blue (Player): Crusader Knight (Great Helm, cross surcoat & shield)
       Red  (Enemy):  Saracen Warrior (turbaned conical helm, kaftan)
     ════════════════════════════════════════════════════════════════════ */
  if (!f.isPlayer) {
    // Saracen Ghazi / Ayyubid Warrior (~1187 AD): crimson quilted kaftan + brass lamellar vest + gold sash.
    ctx.fillStyle = '#7b241c';
    ctx.beginPath(); ctx.moveTo(-11, -118); ctx.lineTo(13, -118); ctx.lineTo(11, -64); ctx.lineTo(-13, -64); ctx.closePath(); ctx.fill();
    // Quilted gold vertical trim & diagonal crimson/gold sash.
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(1, -118); ctx.lineTo(1, -64); ctx.stroke();
    ctx.strokeStyle = '#d4ac0d'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-10, -112); ctx.lineTo(11, -76); ctx.stroke();
    // Ornate layered waist sash.
    ctx.fillStyle = '#c0392b'; ctx.fillRect(-13, -75, 26, 8);
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-13, -71); ctx.lineTo(13, -71); ctx.stroke();

    beginHead();
    // Draped chainmail aventail protecting neck/cheeks.
    ctx.fillStyle = PALETTE.steel;
    ctx.beginPath(); ctx.moveTo(-9, -131); ctx.lineTo(14, -131); ctx.lineTo(10, -116); ctx.lineTo(-11, -116); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.skin; ctx.beginPath(); ctx.arc(4, -132, 11.5, 0, Math.PI * 2); ctx.fill();
    // Trimmed dark mustache & short beard.
    ctx.fillStyle = '#2c221e';
    ctx.beginPath(); ctx.arc(8, -126, 6.2, 0.2, Math.PI - 0.15); ctx.fill();
    if (dead) {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8.5, -132); ctx.lineTo(13, -131); ctx.stroke();
    } else {
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(11, -132, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    // Conical steel spangenhelm + tall brass finial spike.
    ctx.fillStyle = PALETTE.steelMid; ctx.strokeStyle = '#566573'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-8, -138); ctx.quadraticCurveTo(-2, -152, 4, -159);
    ctx.quadraticCurveTo(10, -152, 16, -138); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -158); ctx.lineTo(4, -165); ctx.stroke();
    // Thick wrapped crimson & gold turban around helmet base.
    ctx.fillStyle = '#922b21';
    ctx.beginPath(); ctx.ellipse(4, -137, 15.2, 5.8, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-9, -137); ctx.quadraticCurveTo(4, -142, 17, -136); ctx.stroke();
    // Trailing turban tail behind head.
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-10, -136);
    ctx.quadraticCurveTo(-20, -132 + (dead ? 10 : Math.sin(time * 5 + f.phase) * 2.5), -24, -121 + (dead ? 14 : 0)); ctx.stroke();
    endHead();
    return;
  }

  // Blue Crusader Knight (~1187 AD): steel chainmail, blue surcoat with white/gold cross, Great Helm.
  ctx.fillStyle = PALETTE.steel;
  ctx.beginPath(); ctx.moveTo(-11, -118); ctx.lineTo(13, -118); ctx.lineTo(11, -64); ctx.lineTo(-13, -64); ctx.closePath(); ctx.fill();
  drawChainmail(-118, -64);

  ctx.fillStyle = c.primary;
  ctx.beginPath(); ctx.moveTo(-6, -116); ctx.lineTo(9, -116); ctx.lineTo(8, -66); ctx.lineTo(-7, -66); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.8;
  ctx.strokeRect(-6, -116, 15, 50);
  // Crusader white cross on surcoat.
  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(0, -108, 3.2, 22);
  ctx.fillRect(-5, -100, 13.5, 3.2);
  // Shoulder trim & gold belt studs.
  ctx.fillStyle = c.light;
  ctx.fillRect(-11, -118, 24, 6);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-12, -73, 25, 6);
  ctx.beginPath(); ctx.arc(-7, -115, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(9, -115, 2, 0, Math.PI * 2); ctx.fill();

  // Flat-topped Crusader Great Helm with cruciform gold face-band & eye slit.
  beginHead();
  ctx.fillStyle = PALETTE.steelMid; ctx.strokeStyle = '#566573'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-8, -147, 25, 26, [4, 4, 6, 6]) : ctx.rect(-8, -147, 25, 26);
  ctx.fill(); ctx.stroke();
  // Dark eye slit.
  ctx.fillStyle = '#111';
  ctx.fillRect(3, -135, 13, dead ? 1.5 : 3);
  // Cruciform gold reinforcing band.
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(9, -146); ctx.lineTo(9, -122); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, -134); ctx.lineTo(17, -134); ctx.stroke();
  // Blue flowing plume.
  ctx.strokeStyle = c.light; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(-6, -145);
  ctx.quadraticCurveTo(-20, -149 + (dead ? 8 : Math.sin(time * 4 + f.phase) * 2), -24, -132 + (dead ? 10 : 0)); ctx.stroke();
  endHead();
}

// While blocking, EVERY weapon moves its back arm to the front in
// drawBlockingExtras; axe uses both hands on the haft, and sword holds its
// round blue shield in front of the body (drawn after the torso).
function drawBackArm(f, c) {
  if ((f.blockTime > 0 && !isBlockRecoiling(f)) || f.weapon === 'axe' || WEAPONS[f.weapon].shield === 'round') return;
  const offPose = getOffDaggerPose(f);
  if (offPose) {
    // Active twin-dagger strike: back arm drives the second blade forward!
    ctx.strokeStyle = f.isPlayer ? '#111922' : '#3b1519'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(offPose.hx, offPose.hy); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(offPose.hx, offPose.hy, 4.8, 0, Math.PI * 2); ctx.fill();
    drawRoundedDagger(offPose, WEAPONS.dagger.bladeLen, PALETTE.bronzeDark, 8, !f.isPlayer);
    return;
  }
  ctx.strokeStyle = f.weapon === 'dagger' ? (f.isPlayer ? '#111922' : '#3b1519') : c.dark; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(-19, -92); ctx.stroke();
  ctx.fillStyle = PALETTE.skin;
  ctx.beginPath(); ctx.arc(-20, -90, 5, 0, Math.PI * 2); ctx.fill();
}

// Dynamic weapon-specific slash trails — two-layer glow peaking at impact.
function drawSlashArc(f) {
  if (!f.attacking) return;
  const p = f.attackTime / f.attackDuration;
  if (p <= 0.30 || p >= 0.82) return;
  const peak = 1 - Math.abs(p - 0.56) / 0.26;
  const alpha = Math.max(0, 0.35 + 0.55 * peak);
  ctx.save();
  ctx.lineCap = 'round';
  if (f.weapon === 'dagger' && !f.critAttack) {
    // Single forward stab streak matching whichever hand is striking (front ① high, back ② low).
    const sy = f.activeDagger === 1 ? -88 : -110;
    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = PALETTE.sparkGold;
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(14, sy + 2); ctx.lineTo(74 + peak * 18, sy - 2); ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(22, sy + 1); ctx.lineTo(80 + peak * 18, sy - 1); ctx.stroke();
  } else {
    const r = WEAPONS[f.weapon].slashRadius + (f.critAttack ? 8 : 2);
    const startA = f.weapon === 'axe' ? -2.5 : -2.1;
    const endA = f.critAttack ? 1.32 : f.weapon === 'axe' ? 1.1 : 0.72;
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = f.critAttack ? PALETTE.brightYellow : (f.weapon === 'axe' ? PALETTE.sparkGold : PALETTE.steelLight);
    ctx.lineWidth = f.critAttack ? 18 : f.weapon === 'axe' ? 15 : 11;
    ctx.beginPath();
    ctx.arc(8, -108, r, startA, endA);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = f.critAttack ? 6.5 : 5;
    ctx.beginPath();
    ctx.arc(8, -108, r + 2, startA + 0.35, endA);
    ctx.stroke();
  }
  ctx.restore();
}

// Long haft (L=82): Norse double-headed bearded axe (blue) vs Rus' Berdiche poleaxe (red).
function drawAxe(pose, isRus) {
  const L = WEAPONS.axe.bladeLen;
  const ax = Math.cos(pose.a), ay = Math.sin(pose.a);
  const tipX = pose.hx + ax * L;
  const tipY = pose.hy + ay * L;
  const perp = pose.a + Math.PI / 2;
  const px = Math.cos(perp), py = Math.sin(perp);

  // Ash wood haft.
  ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pose.hx - ax * 12, pose.hy - ay * 12);
  ctx.lineTo(tipX, tipY); ctx.stroke();

  const hx2 = pose.hx + ax * (L - 14);
  const hy2 = pose.hy + ay * (L - 14);

  if (isRus) {
    // Kievan Rus' / Muscovite Berdiche poleaxe (~1050–1600s): sweeping crescent moon blade
    // riveted lower on the haft with an upper thrusting point & brass socket bands.
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(pose.hx + ax * (L - 36), pose.hy + ay * (L - 36));
    ctx.lineTo(pose.hx + ax * (L - 30), pose.hy + ay * (L - 30));
    ctx.moveTo(pose.hx + ax * (L - 14), pose.hy + ay * (L - 14));
    ctx.lineTo(pose.hx + ax * (L - 8), pose.hy + ay * (L - 8));
    ctx.stroke();

    // Sweeping crescent berdiche head (upper point + long curving beard fastened lower on haft).
    ctx.fillStyle = PALETTE.steelPale; ctx.strokeStyle = PALETTE.steel; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx2 + px * 3 + ax * 2, hy2 + py * 3 + ay * 2);
    ctx.quadraticCurveTo(hx2 + px * 15 + ax * 16, hy2 + py * 15 + ay * 16,
                         hx2 + px * 22 + ax * 22, hy2 + py * 22 + ay * 22); // top point
    ctx.quadraticCurveTo(hx2 + px * 27 + ax * 0, hy2 + py * 27 + ay * 0,
                         hx2 + px * 16 - ax * 22, hy2 + py * 16 - ay * 22); // sweeping belly
    ctx.quadraticCurveTo(hx2 + px * 7 - ax * 26, hy2 + py * 7 - ay * 26,
                         hx2 + px * 3 - ax * 20, hy2 + py * 3 - ay * 20);  // lower socket tang
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Small rear brass spike/lug opposing the blade.
    ctx.fillStyle = '#b7950b'; ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx2 - px * 3 + ax * 4, hy2 - py * 3 + ay * 4);
    ctx.lineTo(hx2 - px * 11 + ax * 1, hy2 - py * 11 + ay * 1);
    ctx.lineTo(hx2 - px * 3 - ax * 4, hy2 - py * 3 - ay * 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Brass socket cap at top.
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2); ctx.fill();
    return;
  }

  // Norse double-headed bearded crescent axe with iron socket langets & brass rings.
  ctx.strokeStyle = '#566573'; ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(hx2 - ax * 9, hy2 - ay * 9);
  ctx.lineTo(hx2 + ax * 7, hy2 + ay * 7);
  ctx.stroke();
  ctx.fillStyle = PALETTE.steelPale; ctx.strokeStyle = PALETTE.steel; ctx.lineWidth = 2;
  for (let s = 1; s >= -1; s -= 2) {
    ctx.beginPath();
    ctx.moveTo(hx2 + px * s * 3 + ax * 6, hy2 + py * s * 3 + ay * 6);
    ctx.quadraticCurveTo(hx2 + px * s * 16 + ax * 12, hy2 + py * s * 16 + ay * 12,
                         hx2 + px * s * 22 + ax * 10, hy2 + py * s * 22 + ay * 10);
    ctx.quadraticCurveTo(hx2 + px * s * 26 - ax * 2, hy2 + py * s * 26 - ay * 2,
                         hx2 + px * s * 18 - ax * 13, hy2 + py * s * 18 - ay * 13);
    ctx.quadraticCurveTo(hx2 + px * s * 10 - ax * 7, hy2 + py * s * 10 - ay * 7,
                         hx2 + px * s * 3 - ax * 5, hy2 + py * s * 3 - ay * 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(hx2, hy2, 3.2, 0, Math.PI * 2); ctx.fill();
}

// Crusader Arming Sword (blue, straight Oakeshott Type XII) vs Saracen Shamshir/Kilij (red, curved).
function drawBlade(pose, L, guardColor, gripLen, isSaracen) {
  const ax = Math.cos(pose.a), ay = Math.sin(pose.a);
  const perp = pose.a + Math.PI / 2;
  const px = Math.cos(perp), py = Math.sin(perp);
  const tipX = pose.hx + ax * L;
  const tipY = pose.hy + ay * L;

  if (isSaracen) {
    // Saracen curved Shamshir / Kilij sabre (~1180–1600 AD): swept single-edged curve,
    // flared tip (yalman), brass quillon cross-guard & angled horn grip.
    ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(pose.hx, pose.hy);
    ctx.quadraticCurveTo(pose.hx + ax * L * 0.56 + px * 11, pose.hy + ay * L * 0.56 + py * 11,
                         tipX - px * 6, tipY - py * 6);
    ctx.stroke();
    // Subtle steel back-edge gleam.
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pose.hx + ax * 10, pose.hy + ay * 10);
    ctx.quadraticCurveTo(pose.hx + ax * L * 0.56 + px * 12, pose.hy + ay * L * 0.56 + py * 12,
                         tipX - px * 6, tipY - py * 6);
    ctx.stroke();
    // Brass cross-guard with turned quillon tips.
    const gx = pose.hx + ax * 5, gy = pose.hy + ay * 5;
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(gx + px * 9 + ax * 2, gy + py * 9 + ay * 2);
    ctx.lineTo(gx + px * 6, gy + py * 6);
    ctx.lineTo(gx - px * 6, gy - py * 6);
    ctx.lineTo(gx - px * 9 + ax * 2, gy - py * 9 + ay * 2);
    ctx.stroke();
    // Slightly curved dark horn grip + rounded brass pommel.
    const pomX = pose.hx - ax * (gripLen + 1) + px * 3;
    const pomY = pose.hy - ay * (gripLen + 1) + py * 3;
    ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(pomX, pomY); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(pomX, pomY, 2.8, 0, Math.PI * 2); ctx.fill();
    return;
  }

  // Crusader Arming Sword (~1180 AD): straight double-edged blade, central fuller,
  // wide straight brass cross-guard & iconic steel disc pommel.
  ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 5.4;
  ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pose.hx + ax * 10, pose.hy + ay * 10);
  ctx.lineTo(pose.hx + ax * (L - 12), pose.hy + ay * (L - 12));
  ctx.stroke();
  const gx = pose.hx + ax * 6, gy = pose.hy + ay * 6;
  ctx.strokeStyle = guardColor; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gx + px * 10, gy + py * 10);
  ctx.lineTo(gx - px * 10, gy - py * 10);
  ctx.stroke();
  const pomX = pose.hx - ax * gripLen, pomY = pose.hy - ay * gripLen;
  ctx.strokeStyle = PALETTE.walnut; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(pomX, pomY); ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(pomX, pomY, 3.2, 0, Math.PI * 2); ctx.fill();
}

// Shinobi broad leaf-blade Kunai (blue) vs Samurai curved Tanto w/ gold tsuba (red).
function drawRoundedDagger(pose, L, guardColor, gripLen, isSamurai) {
  const ax = Math.cos(pose.a), ay = Math.sin(pose.a);
  const px = Math.cos(pose.a + Math.PI / 2), py = Math.sin(pose.a + Math.PI / 2);
  const tipX = pose.hx + ax * L;
  const tipY = pose.hy + ay * L;

  if (isSamurai) {
    // Sengoku Tanto: slim single-edged curved blade, bright hamon, round gold tsuba & crimson tsuka.
    const midX = pose.hx + ax * (L * 0.56) + px * 6.5;
    const midY = pose.hy + ay * (L * 0.56) + py * 6.5;
    ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pose.hx + ax * 4, pose.hy + ay * 4);
    ctx.quadraticCurveTo(midX + px * 1.4, midY + py * 1.4, tipX, tipY); ctx.stroke();
    // Gold round disc tsuba guard.
    const gx = pose.hx + ax * 5, gy = pose.hy + ay * 5;
    ctx.fillStyle = PALETTE.gold; ctx.strokeStyle = '#7d6608'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(gx, gy, 3.4, 6.8, pose.a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Crimson diamond-wrapped tsuka hilt + gold kashira cap.
    const pomX = pose.hx - ax * (gripLen + 2), pomY = pose.hy - ay * (gripLen + 2);
    ctx.strokeStyle = '#922b21'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(pomX, pomY); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(pomX, pomY, 2.5, 0, Math.PI * 2); ctx.fill();
    return;
  }

  // Shinobi Leaf Kunai: broad double-edged diamond leaf blade, central ridge & big iron ring pommel.
  const baseX = pose.hx + ax * 4, baseY = pose.hy + ay * 4;
  const wideX = pose.hx + ax * (L * 0.42), wideY = pose.hy + ay * (L * 0.42);
  ctx.fillStyle = PALETTE.steelLight; ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(wideX + px * 6.8, wideY + py * 6.8, tipX, tipY);
  ctx.quadraticCurveTo(wideX - px * 6.8, wideY - py * 6.8, baseX, baseY);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Full-length steel spine + subtle ridge highlight.
  ctx.strokeStyle = PALETTE.steelLight; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(baseX + ax * 2, baseY + ay * 2); ctx.lineTo(tipX - ax * 3, tipY - ay * 3); ctx.stroke();

  // Walnut grip + blue cloth wrap + big iron ring pommel.
  const pomX = pose.hx - ax * gripLen, pomY = pose.hy - ay * gripLen;
  ctx.strokeStyle = PALETTE.walnut; ctx.lineWidth = 4.2;
  ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(pomX, pomY); ctx.stroke();
  ctx.strokeStyle = '#2471a3'; ctx.lineWidth = 4.2;
  ctx.beginPath(); ctx.moveTo(pose.hx - ax * 2, pose.hy - ay * 2); ctx.lineTo(pose.hx - ax * 6, pose.hy - ay * 6); ctx.stroke();
  ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(pomX - ax * 3.8, pomY - ay * 3.8, 3.6, 0, Math.PI * 2); ctx.stroke();
}

// The off-hand dagger, hanging low (leaf kunai for Shinobi vs curved tanto for Samurai).
function drawIdleSecondDagger(isSamurai) {
  if (isSamurai) {
    ctx.strokeStyle = PALETTE.steelPale; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, -84); ctx.quadraticCurveTo(-11, -80, -8, -68); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(-20, -82, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#922b21'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, -84); ctx.lineTo(-30, -93); ctx.stroke();
  } else {
    // Broad leaf kunai pointing down-right behind Shinobi + blue wrap & iron ring.
    ctx.fillStyle = PALETTE.steelPale; ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-22, -84);
    ctx.quadraticCurveTo(-11, -84, -8, -68);
    ctx.quadraticCurveTo(-20, -73, -22, -84);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#2471a3'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, -84); ctx.lineTo(-29, -92); ctx.stroke();
    ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(-32, -95, 3.2, 0, Math.PI * 2); ctx.stroke();
  }
}

/* One entry per weapon; adding a fourth means adding one row here rather than
   editing a conditional ladder. */
const WEAPON_DRAW = {
  sword:  (pose, f) => drawBlade(pose, WEAPONS.sword.bladeLen, PALETTE.gold, 11, !f.isPlayer),
  axe:    (pose, f) => drawAxe(pose, !f.isPlayer),
  dagger: (pose, f) => {
    drawRoundedDagger(pose, WEAPONS.dagger.bladeLen, PALETTE.bronzeDark, 8, !f.isPlayer);
    if (f.blockTime <= 0 && !getOffDaggerPose(f)) drawIdleSecondDagger(!f.isPlayer);
  }
};

function drawWeapon(f, pose) { WEAPON_DRAW[f.weapon](pose, f); }

// Pointed two-tone heater shield path (half = -1 left, +1 right, 0 full).
function traceHeaterHalf(g, cx, cy, rx, ry, half) {
  g.beginPath();
  g.moveTo(cx, cy - ry);
  if (half >= 0) {
    g.lineTo(cx + rx, cy - ry * 0.54);
    g.bezierCurveTo(cx + rx * 0.98, cy + ry * 0.25,
                    cx + rx * 0.62, cy + ry * 0.72,
                    cx, cy + ry);
  }
  if (half <= 0) {
    if (half === 0) {
      g.bezierCurveTo(cx - rx * 0.62, cy + ry * 0.72,
                      cx - rx * 0.98, cy + ry * 0.25,
                      cx - rx, cy - ry * 0.54);
    } else {
      g.lineTo(cx - rx, cy - ry * 0.54);
      g.bezierCurveTo(cx - rx * 0.98, cy + ry * 0.25,
                      cx - rx * 0.62, cy + ry * 0.72,
                      cx, cy + ry);
    }
  }
  g.closePath();
}

// Draws the pointed silver-rimmed wooden heater shield at (cx, cy).
function drawHeaterShield(g, cx, cy, rx, ry, strokeW) {
  const irx = rx * 0.69, iry = ry * 0.70, icy = cy + ry * 0.01;
  g.lineJoin = 'round';
  // Outer steel rim (split light left / shaded right).
  traceHeaterHalf(g, cx, cy, rx, ry, -1);
  g.fillStyle = PALETTE.shieldRimL; g.fill();
  traceHeaterHalf(g, cx, cy, rx, ry, 1);
  g.fillStyle = PALETTE.shieldRimR; g.fill();
  traceHeaterHalf(g, cx, cy, rx, ry, 0);
  g.strokeStyle = '#000'; g.lineWidth = strokeW; g.stroke();
  // Inner wood center (split light left / shaded right).
  traceHeaterHalf(g, cx, icy, irx, iry, -1);
  g.fillStyle = PALETTE.shieldWoodL; g.fill();
  traceHeaterHalf(g, cx, icy, irx, iry, 1);
  g.fillStyle = PALETTE.shieldWoodR; g.fill();
  traceHeaterHalf(g, cx, icy, irx, iry, 0);
  g.strokeStyle = '#000'; g.lineWidth = strokeW * 0.92; g.stroke();
}

// Worn by EVERY blocking fighter, whatever weapon they hold.
function drawChestShield() {
  drawHeaterShield(ctx, 1, -98, 12.5, 14.5, 2.2);
}

// Cached sprites for the HP-bar block cooldown shield icon (zero clip() per frame).
const HUD_SHIELD_W = 20, HUD_SHIELD_H = 22, HUD_SHIELD_SCALE = 6;
const HUD_SHIELD_CY = (HUD_SHIELD_H * HUD_SHIELD_SCALE) / 2;
const HUD_SHIELD_RY = (HUD_SHIELD_H * HUD_SHIELD_SCALE) * 0.43;
const HUD_WOOD_TOP = HUD_SHIELD_CY + HUD_SHIELD_RY * 0.01 - HUD_SHIELD_RY * 0.70;
const HUD_WOOD_H = HUD_SHIELD_RY * 1.40;
let hudShieldBase = null, hudShieldWood = null, hudShieldInner = null, hudShieldFull = null;
function ensureHudShieldCache() {
  if (hudShieldBase) return;
  const cw = HUD_SHIELD_W * HUD_SHIELD_SCALE;
  const ch = HUD_SHIELD_H * HUD_SHIELD_SCALE;
  const cx = cw / 2, cy = HUD_SHIELD_CY;
  const rx = cw * 0.42, ry = HUD_SHIELD_RY;
  const irx = rx * 0.69, iry = ry * 0.70, icy = cy + ry * 0.01;
  const sw = 2.1 * HUD_SHIELD_SCALE;

  hudShieldBase = document.createElement('canvas');
  hudShieldBase.width = cw; hudShieldBase.height = ch;
  const gb = hudShieldBase.getContext('2d');
  gb.lineJoin = 'round';
  traceHeaterHalf(gb, cx, cy, rx, ry, -1);
  gb.fillStyle = PALETTE.shieldRimL; gb.fill();
  traceHeaterHalf(gb, cx, cy, rx, ry, 1);
  gb.fillStyle = PALETTE.shieldRimR; gb.fill();
  traceHeaterHalf(gb, cx, icy, irx, iry, 0);
  gb.fillStyle = PALETTE.shieldEmpty; gb.fill();
  traceHeaterHalf(gb, cx, cy, rx, ry, 0);
  gb.strokeStyle = '#000'; gb.lineWidth = sw; gb.stroke();

  hudShieldWood = document.createElement('canvas');
  hudShieldWood.width = cw; hudShieldWood.height = ch;
  const gw = hudShieldWood.getContext('2d');
  traceHeaterHalf(gw, cx, icy, irx, iry, -1);
  gw.fillStyle = PALETTE.shieldWoodL; gw.fill();
  traceHeaterHalf(gw, cx, icy, irx, iry, 1);
  gw.fillStyle = PALETTE.shieldWoodR; gw.fill();

  hudShieldInner = document.createElement('canvas');
  hudShieldInner.width = cw; hudShieldInner.height = ch;
  const gi = hudShieldInner.getContext('2d');
  gi.lineJoin = 'round';
  traceHeaterHalf(gi, cx, icy, irx, iry, 0);
  gi.strokeStyle = '#000'; gi.lineWidth = sw * 0.9; gi.stroke();

  hudShieldFull = document.createElement('canvas');
  hudShieldFull.width = cw; hudShieldFull.height = ch;
  const gf = hudShieldFull.getContext('2d');
  gf.drawImage(hudShieldBase, 0, 0);
  gf.drawImage(hudShieldWood, 0, 0);
  gf.drawImage(hudShieldInner, 0, 0);
}

function drawBlockingExtras(f, c) {
  const stance = WEAPONS[f.weapon].blockStance;

  if (stance === 'vertical-haft') {
    // The axe is NOT redrawn — only the pose changed. The free hand reaches up
    // so one fist grips the TOP of the haft and the other grips the BOTTOM.
    ctx.strokeStyle = c.primary; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(30, -150); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(30, -150, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -96, 5.5, 0, Math.PI * 2); ctx.fill();
  } else if (stance === 'crossed') {
    // The second rounded blade mirrors the first to close the X, handle at the bottom.
    ctx.strokeStyle = PALETTE.steelPale; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(40, -84); ctx.quadraticCurveTo(22, -101, 16, -126); ctx.stroke();
    if (!f.isPlayer) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(41, -86, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#922b21'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(40, -84); ctx.lineTo(47, -72); ctx.stroke();
      ctx.strokeStyle = '#4a1d22'; ctx.lineWidth = 8;
    } else {
      ctx.strokeStyle = PALETTE.bronzeDark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(37, -92); ctx.lineTo(49, -86); ctx.stroke();
      ctx.strokeStyle = PALETTE.walnut; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(40, -84); ctx.lineTo(47, -72); ctx.stroke();
      ctx.strokeStyle = PALETTE.ninjaDark; ctx.lineWidth = 8;
    }
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(46, -76); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath(); ctx.arc(46, -76, 5, 0, Math.PI * 2); ctx.fill();
  } else {
    // Sword & shield: BOTH the back arm and the round shield guard in front.
    ctx.strokeStyle = c.dark; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(30, -104); ctx.stroke();
    drawRoundShield(32, -104, 22, f.isPlayer ? PALETTE.shieldBlue : PALETTE.redDark, !f.isPlayer);
  }

  drawChestShield();
}

// Reusable offscreen buffers for the vulnerable red-outline glow (allocated once).
const VULN_W = 260, VULN_H = 290, VULN_OX = 100, VULN_OY = 255;
let vulnCanvas = null, vulnCtx = null, vulnGlowCanvas = null, vulnGlowCtx = null;
function ensureVulnBuffers() {
  if (vulnCanvas) return;
  vulnCanvas = document.createElement('canvas');
  vulnCanvas.width = VULN_W; vulnCanvas.height = VULN_H;
  vulnCtx = vulnCanvas.getContext('2d');
  vulnGlowCanvas = document.createElement('canvas');
  vulnGlowCanvas.width = VULN_W; vulnGlowCanvas.height = VULN_H;
  vulnGlowCtx = vulnGlowCanvas.getContext('2d');
}

// Unique looping idle animations for each of the 6 historical warriors in the menu.
// Returns { bob, lean, dx, headRot, pose: { hx, hy, a }, shieldDx, shieldDy }.
function smooth01(u) {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}

function getMenuIdle(f) {
  const t = time + f.phase;
  if (f.weapon === 'sword') {
    if (f.isPlayer) {
      // Crusader Knight (4.4s cycle): dignified breath -> double shield knock -> devout cross-hilt prayer oath.
      const s = Math.sin(t * 1.9), s2 = Math.sin(t * 0.95);
      const cyc = ((t % 4.4) + 4.4) % 4.4;
      let bob = s * 1.8, dx = s2 * 1.5, lean = 0.03 + s * 0.025, headRot = -0.02 + s2 * 0.03;
      let hx = 22 + s2 * 3, hy = -102 + s * 4, a = -0.78 + s2 * 0.16;
      let shieldDx = s * 2, shieldDy = -s * 2.5;
      if (cyc >= 1.25 && cyc < 2.15) {
        // Two crisp rhythmic shield-thumps with sword hilt/pommel.
        const u = (cyc - 1.25) / 0.90;
        const env = Math.sin(Math.PI * u);
        const beat = Math.pow(Math.abs(Math.sin(u * Math.PI * 2)), 2);
        bob += 1.6 * beat;
        hx = 22 - 8 * env + 4 * beat;
        hy = -102 + 8 * env;
        a = -0.78 - 0.52 * env + 0.14 * beat;
        shieldDx += 8 * env - 3 * beat;
        shieldDy -= 6 * env;
      } else if (cyc >= 2.15 && cyc < 3.70) {
        // Cross-hilt oath: sword held straight upright before visor, head bows respectfully.
        const u = (cyc - 2.15) / 1.55;
        const hold = u < 0.22 ? smooth01(u / 0.22) : (u > 0.78 ? smooth01((1 - u) / 0.22) : 1);
        hx = 22 + (14 - 22) * hold;
        hy = -102 + (-96 - (-102)) * hold;
        a = -0.78 + (-Math.PI * 0.5 - (-0.78)) * hold;
        lean = 0.03 * (1 - hold) + 0.08 * hold;
        headRot = -0.02 + 0.20 * hold;
        shieldDx = s * 2 * (1 - hold) - 6 * hold;
        shieldDy = -s * 2.5 * (1 - hold) + 4 * hold;
      }
      return { bob, dx, lean, headRot, pose: { hx, hy, a }, shieldDx, shieldDy };
    }
    // Saracen Warrior (4.0s cycle): agile sway -> raise curved sabre & inspect/wipe edge -> sharp duelist point.
    const s = Math.sin(t * 2.3), fl = Math.sin(t * 1.15);
    const cyc = ((t % 4.0) + 4.0) % 4.0;
    let bob = s * 2.0, dx = fl * 2.8, lean = -0.02 + s * 0.035, headRot = -0.03 - fl * 0.03;
    let hx = 24 + fl * 4, hy = -96 + s * 5, a = -0.35 + fl * 0.22;
    let shieldDx = -fl * 3, shieldDy = s * 3;
    if (cyc >= 1.10 && cyc < 2.75) {
      const u = (cyc - 1.10) / 1.65;
      const raise = u < 0.18 ? smooth01(u / 0.18) : (u > 0.82 ? smooth01((1 - u) / 0.18) : 1);
      const wipe = clamp((u - 0.20) / 0.58, 0, 1);
      const swipe = Math.sin(wipe * Math.PI);
      hx = 24 + (-4 * raise);
      hy = -96 + (-12 * raise);
      a = -0.35 + (-0.06 - (-0.35)) * raise; // curved blade held level across chest
      headRot = -0.03 + 0.14 * raise;
      lean = -0.02 - 0.04 * raise;
      shieldDx = 12 * raise + 14 * swipe; // gauntlet sweeps along steel edge
      shieldDy = -16 * raise - 2 * swipe;
    } else if (cyc >= 2.75 && cyc < 3.45) {
      // Confident outward sabre point & lean forward.
      const u = (cyc - 2.75) / 0.70, lunge = Math.sin(Math.PI * u);
      hx += 16 * lunge; hy -= 4 * lunge; a = -0.35 + 0.28 * lunge;
      lean += 0.12 * lunge; dx += 6 * lunge; shieldDx -= 8 * lunge;
    }
    return { bob, dx, lean, headRot, pose: { hx, hy, a }, shieldDx, shieldDy };
  }
  if (f.weapon === 'axe') {
    if (f.isPlayer) {
      // Norse Huscarl (4.4s cycle): ready guard -> releases off-hand to hip & drapes heavy axe head one-handed over shoulder.
      const s = Math.sin(t * 1.7), h = Math.sin(t * 0.85);
      const cyc = ((t % 4.4) + 4.4) % 4.4;
      let bob = s * 2.0, dx = h * 1.8, lean = 0.04 + h * 0.04, headRot = 0.02 + s * 0.03;
      let hx = 17 + h * 4, hy = -102 + h * 5, a = -1.18 + h * 0.20;
      let backHand = null;
      if (cyc >= 1.15 && cyc < 3.45) {
        const u = (cyc - 1.15) / 2.30;
        const rest = u < 0.22 ? smooth01(u / 0.22) : (u > 0.78 ? smooth01((1 - u) / 0.22) : 1);
        const br = Math.sin(u * Math.PI * 2) * 0.5;
        // One-handed lower-haft grip in front while top blade drapes cleanly behind shoulder.
        hx = hx + (19 - hx) * rest;
        hy = hy + (-96 + br * 2.5 - hy) * rest;
        a  = a  + (-2.68 - 0.03 * br - a) * rest;
        lean = lean * (1 - rest) - 0.04 * rest;
        dx = dx * (1 - rest) - 2 * rest;
        headRot = headRot * (1 - rest) + (0.04 * br) * rest;
        bob += 1.5 * rest;
        // Left hand drops casually down to belt/hip (one-handed wield!).
        const defGx = hx - Math.cos(a) * 10, defGy = hy - Math.sin(a) * 10;
        backHand = {
          x: defGx + (-17 - defGx) * rest,
          y: defGy + (-74 - defGy) * rest
        };
      }
      return { bob, dx, lean, headRot, pose: { hx, hy, a }, backHand, shieldDx: 0, shieldDy: 0 };
    }
    // Rus' Druzhina (4.2s cycle): ready guard -> lets bottom of poleaxe fall onto floor -> leans/rests weight on top.
    const s = Math.sin(t * 1.85), sw = Math.sin(t * 0.92);
    const cyc = ((t % 4.2) + 4.2) % 4.2;
    let bob = s * 1.8, dx = -sw * 1.8, lean = -0.02 + sw * 0.035, headRot = s * 0.025;
    let hx = 20 + sw * 4, hy = -99 + s * 4, a = -1.05 - sw * 0.18;
    let wpnOffset = null, backHand = null;
    if (cyc >= 1.10 && cyc < 3.45) {
      const u = (cyc - 1.10) / 2.35;
      const drop = u < 0.18 ? smooth01(u / 0.18) : (u > 0.80 ? smooth01((1 - u) / 0.20) : 1);
      const thud = (u >= 0.15 && u < 0.28) ? Math.sin(((u - 0.15) / 0.13) * Math.PI) : 0;
      const breathe = Math.sin(clamp((u - 0.18) / 0.62, 0, 1) * Math.PI * 2);
      // Hands move comfortably onto upper socket cap (~24, -90) while poleaxe butt hits floor (32, 0).
      hx = hx + (24 - hx) * drop;
      hy = hy + (-90 + breathe * 1.5 - hy) * drop;
      a  = a  + (-1.66 - a) * drop;
      // Slide axe smoothly downward so butt rests at floor y=0 (wpn hy = -12 relative to floor).
      wpnOffset = {
        dx: (31 - hx) * drop,
        dy: (-12 - hy) * drop,
        da: 0
      };
      // Lean forward & dip knees slightly as Rus' rests weight onto top of planted poleaxe.
      lean = lean * (1 - drop) + (0.16 + 0.025 * breathe) * drop;
      dx = dx * (1 - drop) + 5 * drop;
      bob += 2.2 * drop + 2.8 * thud;
      headRot = headRot * (1 - drop) + (0.08 + 0.03 * breathe) * drop;
      const defGx = hx - Math.cos(a) * 10, defGy = hy - Math.sin(a) * 10;
      backHand = {
        x: defGx + (22 - defGx) * drop,
        y: defGy + (-94 + breathe * 1.5 - defGy) * drop
      };
    }
    return { bob, dx, lean, headRot, pose: { hx, hy, a }, wpnOffset, backHand, shieldDx: 0, shieldDy: 0 };
  }
  if (f.isPlayer) {
    // Blue Shinobi (3.8s cycle): stealth bounce -> deep crouch & crossed-X mask peek -> spring up + quick kunai toss swap.
    const s = Math.sin(t * 3.8), flick = Math.pow(Math.max(0, Math.sin(t * 1.9)), 6);
    const cyc = ((t % 3.8) + 3.8) % 3.8;
    let bob = 1.5 + s * 2.2, dx = s * 1.5 + flick * 2.0, lean = 0.14 + s * 0.03, headRot = -0.08 + s * 0.02;
    let hx = 26 + flick * 5, hy = -92 + s * 3, a = -0.18 - flick * 0.32;
    let offPose = { hx: -18 - s * 2, hy: -86 + s * 2.5, a: 1.12 + Math.sin(t * 2.2) * 0.14 };
    let wpnOffset = null;
    if (cyc >= 0.90 && cyc < 2.20) {
      // Deep ninja floor crouch with blades crossed tight in front of mask while peeking alertly.
      const u = (cyc - 0.90) / 1.30;
      const crouch = u < 0.22 ? smooth01(u / 0.22) : (u > 0.78 ? smooth01((1 - u) / 0.22) : 1);
      const peek = Math.sin(clamp((u - 0.22) / 0.56, 0, 1) * Math.PI * 2);
      bob = 1.5 + 15 * crouch;
      lean = 0.14 + 0.24 * crouch;
      headRot = -0.08 + 0.16 * peek * crouch;
      hx = 26 - 8 * crouch;
      hy = -92 - 4 * crouch;
      a = -0.18 - 1.10 * crouch;
      offPose = { hx: -18 + 38 * crouch, hy: -86 - 10 * crouch, a: 1.12 - 2.95 * crouch };
    } else if (cyc >= 2.25 && cyc < 3.00) {
      // Single nimble spring hop + quick one-flip kunai palm toss.
      const u = (cyc - 2.25) / 0.75, arc = Math.sin(Math.PI * u);
      bob -= 6 * arc; hy -= 8 * arc; headRot -= 0.18 * arc;
      wpnOffset = { dx: 4 * arc, dy: -46 * arc, da: -Math.PI * 2 * smooth01(u) };
      offPose = { hx: -18 - 10 * arc, hy: -86 + 6 * arc, a: 1.12 + 0.45 * arc };
    }
    return { bob, dx, lean, headRot, pose: { hx, hy, a }, offPose, shieldDx: 0, shieldDy: 0, wpnOffset };
  }
  // Sengoku Samurai (4.2s cycle): poised stillness -> slow Noto belt sheathe & bow -> blinding Iai draw-slash & chiburi flick.
  const s = Math.sin(t * 2.1), pulse = Math.pow(Math.max(0, Math.sin(t * 1.05)), 4);
  const cyc = ((t % 4.2) + 4.2) % 4.2;
  let bob = 1.5 + s * 1.3, dx = pulse * 1.8, lean = 0.05 + pulse * 0.04, headRot = -0.02 + s * 0.015;
  let hx = 23 + pulse * 4, hy = -98 - pulse * 3 + s * 2, a = -0.52 + pulse * 0.25;
  let offPose = { hx: -18, hy: -86 + s * 1.8, a: 1.05 + s * 0.08 };
  if (cyc >= 1.00 && cyc < 2.35) {
    // Calm Noto ritual: draws both hands smoothly back to belt scabbard & bows head slightly in stillness.
    const u = (cyc - 1.00) / 1.35;
    const sheathe = u < 0.34 ? smooth01(u / 0.34) : 1;
    hx = hx + (-10 - hx) * sheathe;
    hy = hy + (-72 - hy) * sheathe;
    a = a + (2.75 - a) * sheathe;
    offPose = {
      hx: offPose.hx + (-12 - offPose.hx) * sheathe,
      hy: offPose.hy + (-72 - offPose.hy) * sheathe,
      a:  offPose.a  + (0.6 - offPose.a)  * sheathe
    };
    lean = lean + (0.13 - lean) * sheathe;
    headRot = headRot + (0.10 - headRot) * sheathe;
    dx *= (1 - sheathe);
  } else if (cyc >= 2.35 && cyc < 3.45) {
    // Explosive lightning-fast Iai draw-slash forward -> crisp downward chiburi flick!
    const u = (cyc - 2.35) / 1.10;
    if (u < 0.30) {
      const k = smooth01(u / 0.30);
      hx = -10 + 54 * k; hy = -72 - 36 * k; a = 2.75 - 2.95 * k;
      dx = 10 * k; lean = 0.13 + 0.14 * k; headRot = 0.10 * (1 - k) - 0.04 * k;
      offPose = { hx: -12 - 12 * k, hy: -72 - 8 * k, a: 0.6 + 0.7 * k };
    } else {
      const k = smooth01((u - 0.30) / 0.70);
      const flick = Math.sin(Math.PI * clamp((u - 0.30) / 0.45, 0, 1));
      hx = 44 + (hx - 44) * k;
      hy = -108 + (hy - (-108)) * k + 14 * flick;
      a = -0.20 + (a - (-0.20)) * k + 1.25 * flick;
      dx = 10 * (1 - k) + dx * k; lean = 0.27 * (1 - k) + lean * k;
      headRot = -0.04 * (1 - k) + headRot * k;
      offPose = { hx: -24 + (offPose.hx + 24) * k, hy: -80 + (offPose.hy + 80) * k, a: 1.3 + (offPose.a - 1.3) * k };
    }
  }
  return { bob, dx, lean, headRot, pose: { hx, hy, a }, offPose, shieldDx: 0, shieldDy: 0 };
}

function isExhausted(f) {
  return !finisher && gameState !== 'over' && f.stamina < 0 && !f.ko && !f.attacking && f.blockTime <= 0;
}

// Blocker recoil animation: single smooth C1-continuous bell curve starting directly
// from the active block stance, flinging torso, head & both arms back, then easing home.
function getBlockRecoilAnim(f) {
  const u = clamp((BLOCK_RECOIL_TIME - f.blockRecoil) / BLOCK_RECOIL_TIME, 0, 1);
  const pw = clamp(f.blockRecoilPower || 1, 0.85, 1.25);
  const rec = Math.sin(Math.PI * (1 - Math.pow(1 - u, 2.2)));
  const amp = rec * pw;
  const inBlk = clamp(f.blockTime / 0.18, 0, 1);
  const bp = BLOCK_POSE[WEAPONS[f.weapon].blockStance];
  const idleHx = f.weapon === 'axe' ? 18 : 24;
  const idleHy = f.weapon === 'axe' ? -98 : -104;
  const idleA  = f.weapon === 'axe' ? -0.78 : -0.65;
  const baseHx = idleHx + (bp.hx - idleHx) * inBlk;
  const baseHy = idleHy + (bp.hy - idleHy) * inBlk;
  const baseA  = idleA  + (bp.a  - idleA)  * inBlk;
  const offStartHx = -22 + (40 - (-22)) * inBlk;
  const offStartA  = 1.05 + (-2.25 - 1.05) * inBlk;
  return {
    bob: 2.0 * rec,
    dx: -6 * amp,
    lean: -0.20 * amp,
    headRot: -0.22 * amp,
    pose: {
      hx: baseHx + (-12 - baseHx) * amp,
      hy: baseHy + (-112 - baseHy) * amp,
      a:  baseA  + (-1.65 - baseA) * amp
    },
    offPose: {
      hx: offStartHx + (-26 - offStartHx) * amp,
      hy: -84 + (-106 - (-84)) * amp,
      a:  offStartA  + (-1.60 - offStartA) * amp
    },
    shieldDx: 22 * inBlk * (1 - rec) - 20 * amp,
    shieldDy: -16 * inBlk * (1 - rec) - 10 * amp,
    chestAlpha: inBlk * Math.max(0, 1 - rec * 2.4)
  };
}

// Exhausted posture: hunched shoulders, drooped head, heavy panting chest heave & hanging arms.
function getExhaustedAnim(f) {
  const pant = Math.sin(time * 7.2 + f.phase);
  return {
    bob: 5 + pant * 2.6,
    dx: 0,
    lean: 0.24 + pant * 0.045,
    headRot: 0.34 + pant * 0.05,
    pose: f.weapon === 'axe'
      ? { hx: 12, hy: -72 + pant * 2.8, a: 0.72 + pant * 0.05 }
      : { hx: 14, hy: -74 + pant * 2.6, a: 0.88 + pant * 0.06 },
    shieldDx: -2,
    shieldDy: 22 + pant * 2.2
  };
}

function drawFighterBody(f, c) {
  const cry = f.cryPose || null;
  const idle = (!cry && f.menuIdle) ? getMenuIdle(f) : null;
  const sp = (!cry && !idle) ? f.special : null;
  const blkRec = (!cry && !idle && !sp && isBlockRecoiling(f)) ? getBlockRecoilAnim(f) : null;
  const exh = (!cry && !idle && !sp && !blkRec && isExhausted(f)) ? getExhaustedAnim(f) : null;
  const act = cry || idle || blkRec || exh;
  const m = cry ? { dx: cry.dx, lean: cry.lean } : (idle ? { dx: idle.dx, lean: idle.lean } : (blkRec ? { dx: blkRec.dx, lean: blkRec.lean } : (exh ? { dx: 0, lean: exh.lean } : getBodyMotion(f))));
  const crouchDrop = isDaggerSpecialCrouched(f) ? 26 : 0;
  const yOff = act ? act.bob : crouchDrop;
  ctx.save();
  if (!idle && !cry && m.dx !== 0) ctx.translate(m.dx, 0);
  drawLegs(f, c);

  // Upper body leans into the swing / slumps when exhausted / crouches low / breathes in menu idle.
  ctx.save();
  const bodyDx = (idle || cry) ? m.dx : 0;
  if (bodyDx !== 0 || yOff !== 0) ctx.translate(bodyDx, yOff);
  if (m.lean !== 0) {
    ctx.translate(0, -68);
    ctx.rotate(m.lean);
    ctx.translate(0, 68);
  }
  drawBackArm(f, c);
  const headOpt = act ? { headRot: act.headRot } : undefined;
  drawTorsoAndHead(f, c, headOpt);
  drawSlashArc(f);

  const pose = (sp && sp.kind === 'sword')
    ? { hx: Math.cos(sp.spin) * 44, hy: -96 + Math.sin(sp.spin) * 10, a: Math.sin(sp.spin) * 0.55 }
    : (sp && sp.kind === 'dagger' && sp.phase === 'dash')
    ? { hx: 22, hy: -92, a: 0.15 }
    : (sp && sp.kind === 'dagger')
    ? { hx: 16, hy: -84, a: -0.45 }
    : (act ? act.pose : getPose(f));
  ctx.strokeStyle = f.weapon === 'dagger' ? (f.isPlayer ? PALETTE.ninjaDark : '#4a1d22') : c.primary;
  ctx.lineWidth = 9; // weapon arm
  ctx.beginPath(); ctx.moveTo(7, -112); ctx.lineTo(pose.hx, pose.hy); ctx.stroke();
  const wpnPose = (idle && idle.wpnOffset)
    ? { hx: pose.hx + idle.wpnOffset.dx, hy: pose.hy + idle.wpnOffset.dy, a: pose.a + idle.wpnOffset.da }
    : pose;
  drawWeapon(f, wpnPose);

  // Two-handed axe grip: back hand stays locked at a steady lower grip point (-10px)
  // along the haft, or waits open below when tossing the axe into the air.
  if (f.weapon === 'axe' && (f.blockTime <= 0 || blkRec)) {
    const tossing = !!(idle && idle.wpnOffset && Math.abs(idle.wpnOffset.dy) > 3);
    const ax = Math.cos(pose.a), ay = Math.sin(pose.a);
    const gx2 = (idle && idle.backHand) ? idle.backHand.x : (tossing ? pose.hx - 8 : pose.hx - ax * 10);
    const gy2 = (idle && idle.backHand) ? idle.backHand.y : (tossing ? pose.hy + 6 : pose.hy - ay * 10);
    ctx.strokeStyle = c.dark; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(gx2, gy2); ctx.stroke();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(pose.hx, pose.hy, 5, 0, Math.PI * 2);
    ctx.moveTo(gx2 + 5, gy2);
    ctx.arc(gx2, gy2, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sword round steel shield sits in front of the character while idle / battle cry / hanging low when exhausted.
  if (WEAPONS[f.weapon].shield === 'round' && (f.blockTime <= 0 || blkRec)) {
    let sdx = act ? act.shieldDx : 0;
    let sdy = act ? act.shieldDy : 0;
    if (!act && finisher && finisher.kind === 'sword' && f === finisher.winner) {
      const ft = finisher.t;
      if (ft < 0.46) {
        const k = clamp(ft / 0.20, 0, 1);
        sdx = 6 * k; sdy = -6 * k;
      } else {
        const k = settleCurve(ft, 0.46, 0.34);
        sdx = 6 * (1 - k) - 4 * k;
        sdy = -6 * (1 - k) + 5 * k;
      }
    }
    ctx.strokeStyle = c.dark; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-5, -112); ctx.lineTo(8 + sdx, -90 + sdy); ctx.stroke();
    drawRoundShield(10 + sdx, -88 + sdy, 22, f.isPlayer ? PALETTE.shieldBlue : PALETTE.redDark, !f.isPlayer);
  }

  if (f.blockTime > 0 && !blkRec) drawBlockingExtras(f, c);
  else if (blkRec && blkRec.chestAlpha > 0.02) {
    ctx.globalAlpha = blkRec.chestAlpha;
    drawChestShield();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.restore();
}

const TORNADO_RINGS = Array.from({ length: 8 }, (_, i) => {
  const k = i / 7;
  return {
    y: -12 - k * 146,
    swayAmp: 4 + 2 * k,
    swayPhase: (1 - k) * 1.1,
    bendK2: k * k,
    k,
    rxBase: 15 + Math.pow(k, 0.85) * 63,
    ry: 4.5 + k * 11,
    spinMult: 1.2 + (i % 2) * 0.35,
    phaseOff: i * 1.05,
    darkAlpha: 0.58 + (1 - k) * 0.22,
    darkCol: i % 2 === 0 ? '#4d9fd6' : '#8fd3f7',
    darkLw: 6 + k * 5,
    lightAlpha: 0.78 + (1 - k) * 0.16,
    lightCol: i % 3 === 0 ? '#ffffff' : '#dff4ff',
    lightLw: 2.6 + (1 - k) * 1.8
  };
});

function drawSpecialFX(f) {
  const sp = f.special;
  if (!sp || f.ko) return;
  ctx.save();
  if (sp.kind === 'sword') {
    ctx.translate(f.x, GROUND - f.airY);
    const bend = sp.bend || 0;
    const swayTop = Math.sin(sp.spin * 0.35) * 6 + bend;
    const swayMid = Math.sin(sp.spin * 0.35 + 1.1) * 4 + bend * 0.35;
    const bendTilt = bend * 0.0055;

    // Kicked-up ground dust base at the foot of the vortex
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#c8b498';
    ctx.beginPath(); ctx.ellipse(0, 2, 34, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.80;
    ctx.fillStyle = '#e7eff6';
    ctx.beginPath(); ctx.ellipse(-10 + Math.cos(sp.spin) * 6, -3, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12 - Math.cos(sp.spin) * 6, -2, 16, 5.5, 0, 0, Math.PI * 2); ctx.fill();

    // Translucent tapered tornado funnel curving smoothly along bend on acceleration/turns
    if (!drawSpecialFX._funnelGrad) {
      const fg = ctx.createLinearGradient(0, -170, 0, 0);
      fg.addColorStop(0, 'rgba(130, 198, 240, 0.72)');
      fg.addColorStop(0.42, 'rgba(186, 229, 252, 0.78)');
      fg.addColorStop(0.80, 'rgba(110, 182, 232, 0.84)');
      fg.addColorStop(1, 'rgba(225, 242, 255, 0.88)');
      drawSpecialFX._funnelGrad = fg;
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = drawSpecialFX._funnelGrad;
    ctx.beginPath();
    ctx.moveTo(-78 + swayTop, -166);
    ctx.bezierCurveTo(-56 + swayMid, -108, -28 + bend * 0.12, -56, -13, -4);
    ctx.quadraticCurveTo(0, 4, 13, -4);
    ctx.bezierCurveTo(28 + bend * 0.12, -56, 56 + swayMid, -108, 78 + swayTop, -166);
    ctx.quadraticCurveTo(swayTop, -148, -78 + swayTop, -166);
    ctx.closePath();
    ctx.fill();

    // Dark steel-blue inner core contour + swirling funnel shadow bands
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const r = TORNADO_RINGS[i];
      const sway = Math.sin(sp.spin * 0.35 + r.swayPhase) * r.swayAmp + bend * r.bendK2;
      const tilt = bendTilt * r.k;
      const rx = r.rxBase + Math.sin(sp.spin * 1.4 + i) * 3;
      const a0 = sp.spin * r.spinMult + r.phaseOff;
      ctx.globalAlpha = r.darkAlpha;
      ctx.strokeStyle = r.darkCol;
      ctx.lineWidth = r.darkLw;
      ctx.beginPath(); ctx.ellipse(sway, r.y, rx, r.ry, tilt, a0, a0 + Math.PI * 1.25); ctx.stroke();
      ctx.globalAlpha = r.lightAlpha;
      ctx.strokeStyle = r.lightCol;
      ctx.lineWidth = r.lightLw;
      ctx.beginPath(); ctx.ellipse(sway, r.y - 2, rx * 0.96, r.ry * 0.9, tilt, a0 + 0.35, a0 + Math.PI * 1.15); ctx.stroke();
    }

    // Wide horizontal sword-slash cyclone gleams slicing outward along the bent waist
    ctx.globalAlpha = 0.90;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(bend * 0.38, -104, 88, 17, bendTilt * 0.65 - 0.05, sp.spin * 1.6, sp.spin * 1.6 + Math.PI * 1.15); ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(bend * 0.32, -94, 96, 18, bendTilt * 0.55 + 0.04, -sp.spin * 1.3, -sp.spin * 1.3 + Math.PI * 0.95); ctx.stroke();

    // Small kicked-up earth debris chips swirling in the funnel
    ctx.fillStyle = '#6e4726';
    ctx.strokeStyle = '#1b1108';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const ang = sp.spin * 1.1 + i * 1.047;
      const k = (i % 3) * 0.32 + 0.15;
      const rx = 22 + k * 56;
      const dx = bend * (k * k) + Math.cos(ang) * rx;
      const dy = -18 - k * 112 + Math.sin(ang) * 10;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.translate(dx, dy);
      ctx.rotate(sp.spin + i);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.strokeRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }
  } else if (sp.kind === 'axe') {
    ctx.translate(f.x, GROUND - f.airY);
    const pulse = 0.75 + 0.25 * Math.sin(time * 14);
    ctx.globalAlpha = 0.26 * pulse;
    ctx.fillStyle = PALETTE.flashRed;
    ctx.beginPath(); ctx.ellipse(0, -82, 42, 74, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.70 * pulse;
    ctx.strokeStyle = PALETTE.sparkGold;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, -2, 34, 8, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (sp.kind === 'dagger') {
    ctx.lineCap = 'round';
    for (let i = 0; i < sp.afterimages.length; i++) {
      const g = sp.afterimages[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, g.alpha);
      ctx.translate(g.x, GROUND);
      ctx.scale(g.dir, 1);
      ctx.fillStyle = f.isPlayer ? PALETTE.ninjaDark : '#4a1d22';
      ctx.beginPath(); ctx.ellipse(-4, -58, 14, 25, 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(10, -88, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-18, -68); ctx.lineTo(-42, -68); ctx.moveTo(-14, -52); ctx.lineTo(-34, -52); ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < sp.slashFx.length; i++) {
      const sl = sp.slashFx[i];
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.ang);
      ctx.scale(sl.dir || 1, 1);
      // Persistent crisp white slash with subtle white outer glow (never fades during barrage)
      ctx.globalAlpha = 0.40;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-112, 0); ctx.lineTo(118, 0); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-108, -1.8);
      ctx.lineTo(76, -3.8);
      ctx.lineTo(128, 0);
      ctx.lineTo(76, 3.8);
      ctx.lineTo(-108, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawFighter(f) {
  ctx.save();
  const shadowScale = clamp(1 - f.airY / 260, 0.55, 1);
  ctx.fillStyle = 'rgba(0,0,0,' + clamp(0.35 - f.airY * 0.0009, 0.12, 0.35) + ')';
  ctx.beginPath(); ctx.ellipse(f.x, GROUND + 8, 42 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();

  const bob = (!f.moving && f.grounded && !f.ko && !isFrozenByBarrage(f)) ? Math.sin(time * 2 + f.phase) * 1.5 : 0;
  ctx.translate(f.x, GROUND - f.airY + bob);
  const spinFlip = (f.special && f.special.kind === 'sword') ? (Math.cos(f.special.spin) >= 0 ? 1 : -1) : 1;
  ctx.scale(f.facing * spinFlip, 1); // flips cleanly while spinning tornado!
  const c = f.colors;

  if (f.ko && f.deathRelic) {
    drawKneelingDeath(f, c);
    ctx.restore();
    return;
  }

  const rageGlow = hasRage(f);
  if (f.vulnTime > 0 || rageGlow) {
    // Offscreen silhouette buffer handles both vulnerable outline glow and red-hot Axe Rage body glow.
    ensureVulnBuffers();
    const pulse = Math.sin(time * (rageGlow ? 14 : 8));
    const wave = 0.75 + 0.25 * pulse;
    vulnCtx.clearRect(0, 0, VULN_W, VULN_H);
    vulnCtx.save();
    vulnCtx.translate(VULN_OX, VULN_OY);
    const prev = ctx;
    ctx = vulnCtx;
    try { drawFighterBody(f, c); } finally { ctx = prev; }
    vulnCtx.restore();

    // Tint the full character silhouette red-hot orange-red (Rage) or crimson (Vulnerable).
    vulnGlowCtx.globalCompositeOperation = 'source-over';
    vulnGlowCtx.clearRect(0, 0, VULN_W, VULN_H);
    vulnGlowCtx.drawImage(vulnCanvas, 0, 0);
    vulnGlowCtx.globalCompositeOperation = 'source-in';
    vulnGlowCtx.fillStyle = rageGlow ? '#ff2a00' : '#ff2a2a';
    vulnGlowCtx.fillRect(0, 0, VULN_W, VULN_H);

    // Draw outer heat / aura silhouette without slow software shadowBlur.
    const dx = -VULN_OX, dy = -VULN_OY;
    const rad = rageGlow ? 4 : 3;
    ctx.globalAlpha = wave * (rageGlow ? 0.55 : 0.42);
    ctx.drawImage(vulnGlowCanvas, dx - rad, dy);
    ctx.drawImage(vulnGlowCanvas, dx + rad, dy);
    ctx.drawImage(vulnGlowCanvas, dx, dy - rad);
    ctx.drawImage(vulnGlowCanvas, dx, dy + rad);
    ctx.globalAlpha = 1;
    ctx.drawImage(vulnCanvas, dx, dy);
    if (rageGlow) {
      // Layer glowing red-hot heat directly across the entire character & axe.
      ctx.globalAlpha = 0.46 + 0.14 * pulse;
      ctx.drawImage(vulnGlowCanvas, dx, dy);
      ctx.globalAlpha = 1;
    }
  } else if (f.special && f.special.kind === 'sword') {
    // Draw fighter into offscreen buffer once and composite softly so they fade cleanly inside the tornado.
    ensureVulnBuffers();
    vulnCtx.clearRect(0, 0, VULN_W, VULN_H);
    vulnCtx.save();
    vulnCtx.translate(VULN_OX, VULN_OY);
    const prev = ctx;
    ctx = vulnCtx;
    try { drawFighterBody(f, c); } finally { ctx = prev; }
    vulnCtx.restore();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(vulnCanvas, -VULN_OX, -VULN_OY);
    ctx.globalAlpha = 1;
  } else {
    drawFighterBody(f, c);
  }

  if (f.blockTime > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-18, -172, 36, 6);   // block timer
    ctx.fillStyle = PALETTE.blueLight;
    ctx.fillRect(-18, -172, 36 * clamp(f.blockTime / BLOCK_TIME, 0, 1), 6);
  }

  if (f.stunTime > 0) {
    for (let i = 0; i < 3; i++) {
      const ang = time * 4 + i * 2.094;
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = '#7d6608'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(4 + Math.cos(ang) * 18, -148 + Math.sin(ang) * 6, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  if (f.hitFlash > 0 && !f.ko) {
    ctx.globalAlpha = Math.min(1, f.hitFlash);
    ctx.strokeStyle = PALETTE.flashRed; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -BODY.torsoY, BODY.hitRing, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Draws a growing 80%-opacity ghost echo behind a HUD icon when its cooldown finishes.
// Grows from 1.0x to 2.5x while fading smoothly to 0% opacity at full size.
function drawReadyPulse(sprite, x, y, w, h, pulse) {
  if (pulse <= 0) return;
  const p = 1 - pulse / READY_PULSE_TIME;
  const ease = 1 - (1 - p) * (1 - p);
  const scale = 1 + ease * 1.5;
  const gw = w * scale, gh = h * scale;
  ctx.globalAlpha = 0.8 * (1 - ease);
  ctx.drawImage(sprite, x + (w - gw) / 2, y + (h - gh) / 2, gw, gh);
  ctx.globalAlpha = 1;
}

function drawShieldWidget(f, sx, sy, scale) {
  ensureHudShieldCache();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const w = HUD_SHIELD_W * scale, h = HUD_SHIELD_H * scale;
  drawReadyPulse(hudShieldFull, sx, sy, w, h, f.blockReadyPulse);
  ctx.drawImage(hudShieldBase, sx, sy, w, h);
  const woodFill = f.blockTime > 0 ? 0
    : f.blockCooldown > 0 ? clamp(1 - f.blockCooldown / BLOCK_COOLDOWN, 0, 1)
    : 1;
  if (woodFill > 0) {
    const fillPx = Math.round(HUD_WOOD_H * woodFill);
    if (fillPx > 0) {
      const srcY = HUD_WOOD_TOP + HUD_WOOD_H - fillPx;
      ctx.drawImage(hudShieldWood, 0, srcY, hudShieldWood.width, fillPx,
                    sx, sy + (srcY / HUD_SHIELD_SCALE) * scale, w, (fillPx / HUD_SHIELD_SCALE) * scale);
    }
  }
  ctx.drawImage(hudShieldInner, sx, sy, w, h);
}

function drawTimerWidget(f, tx, ty, scale) {
  ensureHudTimerCache();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const w = HUD_TIMER_W * scale, h = HUD_TIMER_H * scale;
  drawReadyPulse(hudTimerReady, tx, ty, w, h, f.attackReadyPulse);
  ctx.drawImage(hudTimerBase, tx, ty, w, h);
  const dcx = tx + w / 2;
  const dcy = ty + h * 0.59;
  const dr = 6.0 * scale;
  if (f.attackCooldown > 0) {
    const cdMax = f.attackCooldownMax > 0
      ? Math.max(f.attackCooldownMax, f.attackCooldown)
      : WEAPONS[f.weapon].cooldown;
    const frac = clamp(f.attackCooldown / cdMax, 0, 1);
    const startAng = -Math.PI / 2 + (1 - frac) * Math.PI * 2;
    const endAng = -Math.PI / 2 + Math.PI * 2;
    ctx.fillStyle = 'rgba(126, 200, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(dcx, dcy);
    ctx.arc(dcx, dcy, dr, startAng, endAng);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dcx, dcy);
    ctx.lineTo(dcx + Math.cos(startAng) * (dr - 0.8 * scale), dcy + Math.sin(startAng) * (dr - 0.8 * scale));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(dcx, dcy, 1.3 * scale, 0, Math.PI * 2); ctx.fill();
  } else {
    // Ready state: crisp white hands matching the uploaded stopwatch icon.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.7 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(dcx, dcy - 4.7 * scale);
    ctx.lineTo(dcx, dcy);
    ctx.lineTo(dcx + 3.2 * scale, dcy + 2.8 * scale);
    ctx.stroke();
  }
}

// HP bar floating above each fighter, with the block-cooldown shield and attack timer beside it.
function drawFighterHPBar(f) {
  const w = 76, h = 8, stH = 5, stY = GROUND - f.airY - 205;
  const x = f.x - w / 2, y = GROUND - f.airY - 198;

  // Combined dark backing framing Stamina bar on top of HP bar.
  ctx.fillStyle = 'rgba(0,0,0,0.70)';
  ctx.fillRect(x - 2, stY - 2, w + 4, stH + 2 + h + 4);

  // Smooth stamina bar directly above the overhead HP bar (crimson pulse when < 0).
  const stamVis = f.visStamina !== undefined ? f.visStamina : f.stamina;
  const stamFrac = clamp(stamVis / f.maxStamina, 0, 1);
  ctx.fillStyle = '#241b05'; ctx.fillRect(x, stY, w, stH);
  if (stamVis < 0) {
    const negFrac = clamp(-stamVis / 100, 0, 1);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x, stY, w * negFrac, stH);
  } else {
    ctx.fillStyle = stamFrac < 0.25 ? '#e67e22' : '#f1c40f';
    ctx.fillRect(x, stY, w * stamFrac, stH);
  }
  ctx.strokeStyle = f.stamina < 0 ? 'rgba(231, 76, 60, 0.75)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, stY + 0.5, w - 1, stH - 1);

  // HP bar underneath Stamina.
  ctx.fillStyle = '#3d0806'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = f.colors.bar;
  ctx.fillRect(x, y, w * clamp(f.hp / f.maxHp, 0, 1), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Player: [shield] [Stam+HP] [timer].  Enemy: [timer] [Stam+HP] [shield] (reversed).
  const midY = (stY + y + h) / 2;
  const sx = f.isPlayer ? x - HUD_SHIELD_W - 5 : x + w + 5;
  const sy = midY - HUD_SHIELD_H / 2;
  drawShieldWidget(f, sx, sy, 1);

  const tx = f.isPlayer ? x + w + 5 : x - HUD_TIMER_W - 5;
  const ty = midY - HUD_TIMER_H / 2;
  drawTimerWidget(f, tx, ty, 1);
}

// Cached stopwatch silhouette (dark navy body, flat top knob, angled side button — 6x vector smooth).
const HUD_TIMER_W = 20, HUD_TIMER_H = 22, HUD_TIMER_SCALE = 6;
let hudTimerBase = null, hudTimerReady = null;
function ensureHudTimerCache() {
  if (hudTimerBase) return;
  const cw = HUD_TIMER_W * HUD_TIMER_SCALE;
  const ch = HUD_TIMER_H * HUD_TIMER_SCALE;
  const ts = HUD_TIMER_SCALE / 2;
  const cx = cw / 2;
  const cy = ch * 0.59;
  const r = cw * 0.40;

  hudTimerBase = document.createElement('canvas');
  hudTimerBase.width = cw; hudTimerBase.height = ch;
  const g = hudTimerBase.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#142438';

  // Angled side button (upper right, ~1:30).
  g.save();
  g.translate(cx + r * 0.68, cy - r * 0.68);
  g.rotate(Math.PI / 4);
  g.beginPath();
  g.roundRect
    ? g.roundRect(-3.6 * ts, -5.2 * ts, 7.2 * ts, 6.2 * ts, 1.2 * ts)
    : g.rect(-3.6 * ts, -5.2 * ts, 7.2 * ts, 6.2 * ts);
  g.fill();
  g.restore();

  // Short top neck + rounded flat crown button.
  g.fillRect(cx - 4.0 * ts, cy - r - 5.2 * ts, 8.0 * ts, 6.4 * ts);
  g.beginPath();
  g.roundRect
    ? g.roundRect(cx - 8.6 * ts, cy - r - 9.0 * ts, 17.2 * ts, 5.2 * ts, 1.8 * ts)
    : g.rect(cx - 8.6 * ts, cy - r - 9.0 * ts, 17.2 * ts, 5.2 * ts);
  g.fill();

  // Round stopwatch body.
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();

  // Cached ready-state stopwatch (body + white hands) for the 80%->0% pulse echo.
  hudTimerReady = document.createElement('canvas');
  hudTimerReady.width = cw; hudTimerReady.height = ch;
  const gr = hudTimerReady.getContext('2d');
  gr.imageSmoothingEnabled = true;
  gr.imageSmoothingQuality = 'high';
  gr.drawImage(hudTimerBase, 0, 0);
  gr.strokeStyle = '#ffffff';
  gr.lineWidth = 1.7 * HUD_TIMER_SCALE;
  gr.lineCap = 'round';
  gr.lineJoin = 'round';
  gr.beginPath();
  gr.moveTo(cx, cy - 4.7 * HUD_TIMER_SCALE);
  gr.lineTo(cx, cy);
  gr.lineTo(cx + 3.2 * HUD_TIMER_SCALE, cy + 2.8 * HUD_TIMER_SCALE);
  gr.stroke();
}

