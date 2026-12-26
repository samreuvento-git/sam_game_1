/* ---------------- FULL-SCREEN CANVAS CHARACTER SELECT ---------------- */
const MENU_CHARS = [
  { weapon: 'sword',  title: 'Crusader', enemyTitle: 'Saracen', stat: '100 HP · 20/1.0s', trait: '1.0× Spd · Shield Parry' },
  { weapon: 'axe',    title: 'Norse',    enemyTitle: "Rus'",    stat: '120 HP · 21/1.6s', trait: '0.85× Spd · Long Reach' },
  { weapon: 'dagger', title: 'Shinobi',  enemyTitle: 'Samurai', stat: '90 HP · 11→17',     trait: '1.2× Spd · Twin Combo' }
];
const MENU_DIFF_ORDER = ['easy', 'normal', 'hard', 'master'];
const MENU_DIFF_COLORS = {
  easy: '#2ecc71', normal: '#5dade2', hard: '#f39c12', master: '#e74c3c'
};
const MENU_SWORD_ANGLES = [-0.78, 0.78];
// Reusable preview dummies so we draw REAL animated fighters without mutating player/ai.
const previewDummy = {
  phase: 0.7, moving: false, grounded: true, attacking: false, critAttack: false,
  attackTime: 0, attackDuration: 0.35, blockTime: 0, vulnTime: 0, stunTime: 0,
  hitFlash: 0, airY: 0, vy: 0, ko: false, walkPhase: 0, activeDagger: 0,
  weapon: 'sword', isPlayer: true, colors: null
};
let menuHover = null;
const menuCardPop   = [0, 0];
const menuPreviewSwing = [0, 0];
const carouselTarget = [0, 0];
const carouselVisual = [0, 0];
const bgFadeL = { from: 'sword', to: 'sword', t: 1 };
const bgFadeR = { from: 'sword', to: 'sword', t: 1 };
let bgLastTime = 0;

function menuSlotRects() {
  const rects = [];
  // Flanking < and > carousel arrow buttons around each side's center character.
  rects.push({ kind: 'cycle', side: 'player', dir: -1, x: 228 - 114, y: 342, w: 34, h: 44 });
  rects.push({ kind: 'cycle', side: 'player', dir: 1,  x: 228 + 80,  y: 342, w: 34, h: 44 });

  rects.push({ kind: 'cycle', side: 'ai',     dir: -1, x: 732 - 114, y: 342, w: 34, h: 44 });
  rects.push({ kind: 'cycle', side: 'ai',     dir: 1,  x: 732 + 80,  y: 342, w: 34, h: 44 });

  // Start Fight trigger right in the center between the two live fighters.
  rects.push({ kind: 'start', value: 'start', x: W / 2 - 114, y: 306, w: 228, h: 80 });
  // Difficulty strip cleanly across the wooden floor.
  const dw = 112, dh = 30, dgap = 12;
  const dx0 = W / 2 - (MENU_DIFF_ORDER.length * dw + (MENU_DIFF_ORDER.length - 1) * dgap) / 2;
  for (let i = 0; i < MENU_DIFF_ORDER.length; i++) {
    rects.push({ kind: 'diff', value: MENU_DIFF_ORDER[i],
                 x: dx0 + i * (dw + dgap), y: 472, w: dw, h: dh });
  }
  // Gamemodes toggle button centered at the top (below gear).
  rects.push({ kind: 'mode', value: 'toggle', x: W / 2 - 114, y: 66, w: 228, h: 36 });
  // Interactive click targets on center fighters (flourish) & flanking preview fighters (quick pick).
  rects.push({ kind: 'flourish', side: 'player', x: 174, y: 274, w: 108, h: 170 });
  rects.push({ kind: 'flourish', side: 'ai',     x: 678, y: 274, w: 108, h: 170 });
  rects.push({ kind: 'cycle', side: 'player', dir: -1, x: 46,  y: 318, w: 66, h: 122 });
  rects.push({ kind: 'cycle', side: 'player', dir: 1,  x: 342, y: 318, w: 66, h: 122 });
  rects.push({ kind: 'cycle', side: 'ai',     dir: -1, x: 550, y: 318, w: 66, h: 122 });
  rects.push({ kind: 'cycle', side: 'ai',     dir: 1,  x: 846, y: 318, w: 66, h: 122 });
  return rects;
}
const MENU_RECTS = menuSlotRects();
const MENU_START_RECT = MENU_RECTS.find(r => r.kind === 'start');
const MENU_MODE_RECT = MENU_RECTS.find(r => r.kind === 'mode');

function hitTestMenu(mx, my) {
  for (let i = 0; i < MENU_RECTS.length; i++) {
    const r = MENU_RECTS[i];
    if (r.kind === 'diff' && gameMode === '2p') continue;
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return r;
  }
  return null;
}

function canvasPointFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height)
  };
}

function playMenuTick() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.05);
    g.gain.setValueAtTime(0.10, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.08);
  } catch (e) {}
}

function drawPreviewCharacter(weapon, isPlayer, cx, feetY, scale, phaseOffset, swingProg) {
  previewDummy.weapon = weapon;
  previewDummy.isPlayer = isPlayer;
  previewDummy.colors = isPlayer ? player.colors : ai.colors;
  previewDummy.phase = phaseOffset !== undefined ? phaseOffset : (isPlayer ? 0.4 : 2.1);
  if (swingProg > 0) {
    previewDummy.menuIdle = false;
    previewDummy.attacking = true;
    previewDummy.attackDuration = WEAPONS[weapon].attackDuration;
    previewDummy.attackTime = (1 - swingProg) * previewDummy.attackDuration;
  } else {
    previewDummy.menuIdle = true;
    previewDummy.attacking = false;
    previewDummy.attackTime = 0;
  }
  ctx.save();
  ctx.translate(cx, feetY);
  ctx.scale((isPlayer ? 1 : -1) * scale, scale);
  drawFighterBody(previewDummy, previewDummy.colors);
  ctx.restore();
  previewDummy.attacking = false;
  previewDummy.menuIdle = true;
}

// Draws a faction-specific historical backdrop onto offscreen context `g` (width W, height GROUND).
function drawWarriorBackdrop(g, weapon, isPlayer) {
  const sky = g.createLinearGradient(0, 0, 0, GROUND);

  if (weapon === 'sword' && isPlayer) {
    // 1) CRUSADER (Left) — Gothic Fortress & Stained-Glass Cathedral Arch
    sky.addColorStop(0, '#0c224d');
    sky.addColorStop(0.55, '#1d4f91');
    sky.addColorStop(1, '#3b82c4');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    const rg = g.createRadialGradient(235, 225, 16, 235, 225, 205);
    rg.addColorStop(0, 'rgba(133, 214, 255, 0.58)');
    rg.addColorStop(0.55, 'rgba(245, 176, 65, 0.24)');
    rg.addColorStop(1, 'rgba(21, 67, 96, 0)');
    g.fillStyle = rg; g.fillRect(0, 0, W / 2 + 70, GROUND);
    // Castle battlements & keep towers with stone rim highlight.
    g.fillStyle = '#12233f';
    g.fillRect(0, 260, 190, GROUND - 260);
    g.fillRect(280, 290, 195, GROUND - 290);
    g.fillRect(45, 165, 86, GROUND - 165);
    for (let x = 0; x < 480; x += 26) g.fillRect(x, (x < 190 ? 246 : 276), 14, 16);
    g.strokeStyle = 'rgba(174, 214, 241, 0.30)'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(45, 165); g.lineTo(131, 165);
    g.moveTo(0, 260); g.lineTo(190, 260);
    g.moveTo(280, 290); g.lineTo(475, 290);
    g.stroke();
    // Warm lit arrow-slit windows & colorful Gothic stained-glass arch + rose window.
    g.fillStyle = 'rgba(247, 220, 111, 0.85)';
    g.fillRect(72, 265, 6, 18); g.fillRect(98, 265, 6, 18);
    g.fillStyle = 'rgba(52, 152, 219, 0.32)';
    g.beginPath();
    g.moveTo(175, GROUND); g.lineTo(175, 245);
    g.quadraticCurveTo(235, 165, 295, 245); g.lineTo(295, GROUND);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(214, 234, 248, 0.65)'; g.lineWidth = 2.8;
    g.stroke();
    // Stained-glass rose window petals.
    g.fillStyle = 'rgba(231, 76, 60, 0.65)';
    g.beginPath(); g.arc(88, 225, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(244, 208, 63, 0.78)';
    g.beginPath(); g.arc(88, 225, 11, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(214, 234, 248, 0.75)'; g.lineWidth = 2;
    g.beginPath(); g.arc(88, 225, 22, 0, Math.PI * 2); g.stroke();
    // Crusader banner.
    g.fillStyle = '#2980b9';
    g.beginPath(); g.moveTo(132, 190); g.lineTo(164, 190); g.lineTo(164, 278); g.lineTo(148, 296); g.lineTo(132, 278); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(244, 208, 63, 0.75)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#f4d03f';
    g.fillRect(146, 204, 4, 58); g.fillRect(137, 222, 22, 4);
    // Castle flagstone ground.
    const gf = g.createLinearGradient(0, GROUND, 0, H);
    gf.addColorStop(0, '#365070'); gf.addColorStop(1, '#162336');
    g.fillStyle = gf; g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(174, 214, 241, 0.22)'; g.lineWidth = 1.5;
    g.beginPath();
    for (let x = 0; x <= 520; x += 65) { g.moveTo(x, GROUND); g.lineTo(x - 16, H); }
    g.moveTo(0, GROUND + 36); g.lineTo(520, GROUND + 36);
    g.stroke();
    return;
  }

  if (weapon === 'sword' && !isPlayer) {
    // 2) SARACEN (Right) — Desert Dunes, Oasis Palms, Crescent Moon & Minaret Skyline
    // Landmarks framed on BOTH sides of the fighter (x=500..665 and x=790..950) so nothing is hidden!
    sky.addColorStop(0, '#230b1a');
    sky.addColorStop(0.55, '#641e22');
    sky.addColorStop(1, '#c0522a');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    const sg = g.createRadialGradient(730, 260, 25, 730, 260, 240);
    sg.addColorStop(0, 'rgba(245, 176, 65, 0.48)');
    sg.addColorStop(1, 'rgba(123, 36, 28, 0)');
    g.fillStyle = sg; g.fillRect(W / 2 - 70, 0, W / 2 + 70, GROUND);

    // Mosque & tall Minaret clearly visible to the LEFT of the Saracen fighter (x=505..660).
    g.fillStyle = '#220b12';
    g.fillRect(515, 290, 125, GROUND - 290);
    g.beginPath(); g.arc(578, 290, 40, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(244, 208, 63, 0.65)'; g.lineWidth = 2;
    g.beginPath(); g.arc(578, 290, 40, Math.PI, 0); g.stroke();
    g.fillStyle = '#220b12';
    g.fillRect(634, 205, 22, GROUND - 205); // tall minaret
    g.beginPath(); g.moveTo(631, 205); g.lineTo(645, 170); g.lineTo(659, 205); g.closePath(); g.fill();
    g.fillStyle = 'rgba(244, 208, 63, 0.65)';
    g.fillRect(560, 315, 8, 22); g.fillRect(588, 315, 8, 22);

    // Glowing Crescent Moon + Oasis Palm Trees to the RIGHT of the fighter (x=815..945).
    g.fillStyle = '#fef5e7';
    g.beginPath(); g.arc(885, 205, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4c171f';
    g.beginPath(); g.arc(894, 199, 19.5, 0, Math.PI * 2); g.fill();
    // Palm silhouettes.
    g.strokeStyle = '#1f090f'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(860, GROUND); g.quadraticCurveTo(850, 360, 868, 290); g.stroke();
    g.lineWidth = 3.5;
    [[-26, -10], [-22, 6], [24, -12], [22, 6], [0, -18]].forEach(([dx, dy]) => {
      g.beginPath(); g.moveTo(868, 290); g.quadraticCurveTo(868 + dx * 0.6, 282 + dy * 0.4, 868 + dx, 294 + dy); g.stroke();
    });

    // Sweeping desert sand dunes across the entire right foreground.
    g.fillStyle = '#3b1414';
    g.beginPath();
    g.moveTo(430, GROUND); g.quadraticCurveTo(610, 365, 760, 398);
    g.quadraticCurveTo(865, 362, W, 388); g.lineTo(W, GROUND); g.closePath(); g.fill();
    // Warm golden desert sand ground.
    const sf = g.createLinearGradient(0, GROUND, 0, H);
    sf.addColorStop(0, '#9c6428'); sf.addColorStop(1, '#4a2c11');
    g.fillStyle = sf; g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(245, 203, 128, 0.22)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(430, GROUND + 28); g.quadraticCurveTo(650, GROUND + 18, W, GROUND + 32);
    g.moveTo(430, GROUND + 58); g.quadraticCurveTo(720, GROUND + 48, W, GROUND + 62);
    g.stroke();
    return;
  }

  if (weapon === 'axe' && isPlayer) {
    // 3) NORSE (Left) — Arctic Fjord, Aurora Borealis & Viking Longship
    sky.addColorStop(0, '#071d3d');
    sky.addColorStop(0.52, '#114b7a');
    sky.addColorStop(1, '#267cb5');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    // Vivid multi-band Aurora Borealis ribbons.
    const aur = g.createLinearGradient(20, 75, 460, 220);
    aur.addColorStop(0, 'rgba(46, 204, 113, 0.28)');
    aur.addColorStop(0.45, 'rgba(46, 238, 178, 0.68)');
    aur.addColorStop(0.75, 'rgba(93, 173, 226, 0.52)');
    aur.addColorStop(1, 'rgba(165, 105, 189, 0.42)');
    g.fillStyle = aur;
    g.beginPath();
    g.moveTo(0, 175); g.quadraticCurveTo(130, 70, 260, 148);
    g.quadraticCurveTo(380, 208, 490, 110); g.lineTo(490, 205);
    g.quadraticCurveTo(360, 275, 235, 210); g.quadraticCurveTo(110, 155, 0, 235);
    g.closePath(); g.fill();
    const aur2 = g.createLinearGradient(0, 110, 440, 180);
    aur2.addColorStop(0, 'rgba(165, 105, 189, 0.20)');
    aur2.addColorStop(0.5, 'rgba(26, 188, 156, 0.45)');
    aur2.addColorStop(1, 'rgba(82, 240, 180, 0.18)');
    g.fillStyle = aur2;
    g.beginPath();
    g.moveTo(0, 125); g.quadraticCurveTo(160, 45, 310, 115);
    g.quadraticCurveTo(410, 155, 490, 82); g.lineTo(490, 140);
    g.quadraticCurveTo(380, 195, 285, 150); g.quadraticCurveTo(150, 100, 0, 168);
    g.closePath(); g.fill();
    // Jagged snow-capped fjord peaks.
    g.fillStyle = '#10263f';
    g.beginPath();
    g.moveTo(0, GROUND); g.lineTo(0, 285); g.lineTo(90, 205); g.lineTo(175, 295);
    g.lineTo(275, 220); g.lineTo(375, 315); g.lineTo(485, 260); g.lineTo(485, GROUND);
    g.closePath(); g.fill();
    // Snow caps on the peaks.
    g.fillStyle = 'rgba(214, 240, 255, 0.72)';
    [[90, 205, 28], [275, 220, 26], [485, 260, 20]].forEach(([px, py, pw]) => {
      g.beginPath();
      g.moveTo(px, py); g.lineTo(px - pw, py + 28); g.lineTo(px - pw * 0.3, py + 22);
      g.lineTo(px, py + 31); g.lineTo(px + pw * 0.35, py + 22); g.lineTo(px + pw, py + 28);
      g.closePath(); g.fill();
    });
    // Fjord water with shimmering aurora reflection & Drakkar longship.
    g.fillStyle = '#0b2540'; g.fillRect(0, 388, W / 2 + 60, GROUND - 388);
    g.strokeStyle = 'rgba(46, 238, 178, 0.28)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(30, 408); g.lineTo(190, 408);
    g.moveTo(240, 424); g.lineTo(410, 424);
    g.moveTo(80, 440); g.lineTo(300, 440);
    g.stroke();
    // Drakkar hull.
    g.fillStyle = '#5c341d';
    g.beginPath();
    g.moveTo(85, 390); g.quadraticCurveTo(145, 405, 215, 390);
    g.lineTo(205, 376); g.quadraticCurveTo(145, 388, 95, 376); g.closePath(); g.fill();
    g.fillStyle = '#3e2110';
    g.fillRect(148, 310, 4, 72);
    // Painted blue & gold striped Viking sail.
    g.fillStyle = '#2e86de';
    g.beginPath(); g.moveTo(122, 322); g.quadraticCurveTo(152, 336, 180, 322);
    g.lineTo(178, 360); g.quadraticCurveTo(152, 368, 124, 360); g.closePath(); g.fill();
    g.fillStyle = 'rgba(244, 208, 63, 0.85)';
    g.fillRect(137, 328, 7, 34); g.fillRect(157, 328, 7, 34);
    // Round painted shields along gunwale.
    ['#e74c3c', '#f4d03f', '#3498db', '#f4d03f', '#e74c3c'].forEach((sc, idx) => {
      g.fillStyle = sc;
      g.beginPath(); g.arc(114 + idx * 18, 386, 4.5, 0, Math.PI * 2); g.fill();
    });
    // Frosty snow & ice ground.
    const nf = g.createLinearGradient(0, GROUND, 0, H);
    nf.addColorStop(0, '#7fa8c9'); nf.addColorStop(0.35, '#365d80'); nf.addColorStop(1, '#183049');
    g.fillStyle = nf; g.fillRect(0, GROUND, W, H - GROUND);
    return;
  }

  if (weapon === 'axe' && !isPlayer) {
    // 4) RUS' (Right) — Kievan Golden-Domed Cathedral (left) & Timber Watchtower (right)
    sky.addColorStop(0, '#180c18');
    sky.addColorStop(0.55, '#421922');
    sky.addColorStop(1, '#752c31');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    const rg = g.createRadialGradient(725, 250, 20, 725, 250, 220);
    rg.addColorStop(0, 'rgba(231, 76, 60, 0.42)');
    rg.addColorStop(1, 'rgba(123, 36, 28, 0)');
    g.fillStyle = rg; g.fillRect(W / 2 - 70, 0, W / 2 + 70, GROUND);

    // Golden-domed Kievan Cathedral clearly visible LEFT of the Rus' fighter (x=510..655).
    g.fillStyle = '#381b23';
    g.fillRect(520, 275, 126, GROUND - 275);
    g.fillStyle = '#f4d03f';
    [[583, 240, 24], [542, 260, 15], [624, 260, 15]].forEach(([dx, dy, dr]) => {
      g.beginPath(); g.arc(dx, dy + 14, dr, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(dx - dr * 0.65, dy + 2); g.lineTo(dx, dy - dr * 1.15); g.lineTo(dx + dr * 0.65, dy + 2); g.closePath(); g.fill();
    });

    // Timber watchtower & pine trees RIGHT of the fighter (x=805..945).
    g.fillStyle = '#180a11';
    [810, 895].forEach(px => {
      g.beginPath(); g.moveTo(px, 380); g.lineTo(px + 20, 285); g.lineTo(px + 40, 380); g.closePath(); g.fill();
    });
    g.fillStyle = '#241016';
    g.fillRect(838, 250, 56, GROUND - 250);
    g.beginPath(); g.moveTo(828, 250); g.lineTo(866, 200); g.lineTo(904, 250); g.closePath(); g.fill();
    g.fillStyle = 'rgba(244, 208, 63, 0.7)';
    g.fillRect(860, 274, 12, 18);

    // Timber log palisade wall across the foreground.
    g.fillStyle = '#14080d';
    for (let x = 440; x < W; x += 18) {
      g.beginPath(); g.moveTo(x, GROUND); g.lineTo(x, 376); g.lineTo(x + 8, 362); g.lineTo(x + 16, 376); g.lineTo(x + 16, GROUND); g.closePath(); g.fill();
    }
    // Frost-dusted timber & crimson-slate ground.
    const rf = g.createLinearGradient(0, GROUND, 0, H);
    rf.addColorStop(0, '#5a434a'); rf.addColorStop(0.35, '#2f1f26'); rf.addColorStop(1, '#170d12');
    g.fillStyle = rf; g.fillRect(0, GROUND, W, H - GROUND);
    return;
  }

  if (weapon === 'dagger' && isPlayer) {
    // 5) SHINOBI (Left) — Moonlit Bamboo Grove & Grounded Multi-Tiered Pagoda
    sky.addColorStop(0, '#091a3e');
    sky.addColorStop(0.55, '#16427a');
    sky.addColorStop(1, '#2672ad');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    // Soft twilight mist glow near horizon.
    const mist = g.createLinearGradient(0, 330, 0, GROUND);
    mist.addColorStop(0, 'rgba(72, 201, 176, 0)');
    mist.addColorStop(1, 'rgba(72, 201, 176, 0.24)');
    g.fillStyle = mist; g.fillRect(0, 330, W / 2 + 70, GROUND - 330);
    // Glowing full moon & halo.
    const mg = g.createRadialGradient(135, 155, 18, 135, 155, 145);
    mg.addColorStop(0, 'rgba(214, 240, 255, 0.72)');
    mg.addColorStop(0.5, 'rgba(133, 193, 233, 0.26)');
    mg.addColorStop(1, 'rgba(21, 67, 96, 0)');
    g.fillStyle = mg; g.fillRect(0, 10, 300, 300);
    g.fillStyle = '#f8fcff';
    g.beginPath(); g.arc(135, 155, 34, 0, Math.PI * 2); g.fill();
    // Grounded pagoda: stone plinth & ground-floor hall resting solidly on GROUND!
    g.fillStyle = '#1b2e47';
    g.fillRect(252, GROUND - 16, 136, 16);
    g.fillStyle = '#4a6b8c';
    g.fillRect(250, GROUND - 18, 140, 3);
    g.fillStyle = '#101d36';
    g.fillRect(262, 376, 116, GROUND - 16 - 376);
    // Pagoda spire (sorin) at top.
    g.fillStyle = '#d4ac0d';
    g.fillRect(318, 212, 4, 38);
    // Pagoda upper tiers + eaves + warm lit shoji windows.
    [376, 335, 290, 248].forEach((py, idx) => {
      const pw = idx === 0 ? 116 : 96 - (idx - 1) * 20;
      if (idx > 0) {
        g.fillStyle = '#101d36';
        g.fillRect(320 - pw / 2, py, pw, 44);
      }
      // Deep crimson-lacquer eave trim.
      g.fillStyle = '#922b21';
      g.beginPath();
      g.moveTo(320 - pw * 0.72, py + 4); g.quadraticCurveTo(320, py - 11, 320 + pw * 0.72, py + 4);
      g.lineTo(320 + pw * 0.54, py + 13); g.lineTo(320 - pw * 0.54, py + 13); g.closePath(); g.fill();
      // Warm amber shoji window glow on each tier.
      g.fillStyle = 'rgba(255, 206, 84, 0.82)';
      const wy = py + 18;
      if (idx === 0) {
        g.fillRect(284, wy, 14, 24); g.fillRect(313, wy, 14, 24); g.fillRect(342, wy, 14, 24);
      } else {
        g.fillRect(320 - pw * 0.22, wy, pw * 0.44, 14);
      }
    });
    // Rich emerald-jade bamboo stalks & leaf clusters.
    g.strokeStyle = '#0f4c3a';
    [36, 72, 205, 395, 430].forEach((bx, idx) => {
      g.lineWidth = idx % 2 === 0 ? 7 : 5;
      const topX = bx + (idx % 2 === 0 ? -8 : 10);
      g.beginPath(); g.moveTo(bx, GROUND); g.lineTo(topX, 40); g.stroke();
      g.fillStyle = '#196f54';
      [120, 210, 300].forEach((ly, li) => {
        const lx = bx + (topX - bx) * ((GROUND - ly) / (GROUND - 40));
        g.beginPath();
        g.ellipse(lx + (li % 2 === 0 ? 12 : -12), ly, 12, 3.2, li % 2 === 0 ? -0.35 : 0.35, 0, Math.PI * 2);
        g.fill();
      });
    });
    // Moonlit fireflies.
    g.fillStyle = 'rgba(163, 247, 191, 0.82)';
    [[60, 340], [180, 310], [235, 395], [405, 285], [445, 370]].forEach(([fx, fy]) => {
      g.beginPath(); g.arc(fx, fy, 2.5, 0, Math.PI * 2); g.fill();
    });
    // Moonlit shrine stone ground.
    const sf = g.createLinearGradient(0, GROUND, 0, H);
    sf.addColorStop(0, '#264466'); sf.addColorStop(1, '#0f1d33');
    g.fillStyle = sf; g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(133, 193, 233, 0.20)'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, GROUND + 32); g.lineTo(520, GROUND + 32);
    for (let x = 40; x <= 480; x += 80) { g.moveTo(x, GROUND); g.lineTo(x - 14, H); }
    g.stroke();
    return;
  }

  // 6) SAMURAI (Right) — Snow-Capped Mount Fuji (left) & Vermilion Torii Gate (right)
  sky.addColorStop(0, '#1c0815');
  sky.addColorStop(0.55, '#661528');
  sky.addColorStop(1, '#b02833');
  g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
  const fg = g.createRadialGradient(725, 240, 20, 725, 240, 220);
  fg.addColorStop(0, 'rgba(255, 138, 128, 0.44)');
  fg.addColorStop(1, 'rgba(123, 36, 28, 0)');
  g.fillStyle = fg; g.fillRect(W / 2 - 70, 0, W / 2 + 70, GROUND);
  // Mount Fuji clearly visible LEFT of the Samurai fighter (peak at x=585, y=215!).
  g.fillStyle = '#240812';
  g.beginPath();
  g.moveTo(430, GROUND); g.quadraticCurveTo(535, 360, 568, 215);
  g.lineTo(604, 215); g.quadraticCurveTo(645, 360, 760, GROUND); g.closePath(); g.fill();
  g.fillStyle = 'rgba(253, 237, 236, 0.88)';
  g.beginPath();
  g.moveTo(568, 215); g.lineTo(604, 215); g.lineTo(618, 255);
  g.lineTo(596, 245); g.lineTo(586, 259); g.lineTo(574, 245); g.lineTo(554, 255);
  g.closePath(); g.fill();
  // Iconic vermilion Torii gate clearly visible RIGHT of the Samurai (x=800..938).
  g.fillStyle = '#c0392b';
  g.fillRect(816, 245, 14, GROUND - 245);
  g.fillRect(910, 245, 14, GROUND - 245);
  g.fillRect(798, 240, 144, 12);
  g.fillRect(808, 270, 124, 9);
  g.beginPath();
  g.moveTo(788, 234); g.quadraticCurveTo(870, 248, 952, 234);
  g.lineTo(944, 244); g.lineTo(796, 244); g.closePath(); g.fill();
  // Dark temple stone ground with scattered sakura petals.
  const samF = g.createLinearGradient(0, GROUND, 0, H);
  samF.addColorStop(0, '#3e1a22'); samF.addColorStop(1, '#190a0f');
  g.fillStyle = samF; g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = 'rgba(255, 183, 197, 0.55)';
  [[520, 480], [600, 495], [710, 474], [835, 488], [900, 472]].forEach(([px, py]) => {
    g.beginPath(); g.ellipse(px, py, 5, 2.5, 0.4, 0, Math.PI * 2); g.fill();
  });
}

const menuHalfCache = {};
function getMenuHalfCanvas(weapon, isPlayer) {
  const key = weapon + '|' + (isPlayer ? 1 : 0);
  if (menuHalfCache[key]) return menuHalfCache[key];
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  drawWarriorBackdrop(g, weapon, isPlayer);
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = '#000';
  const splitTop = W / 2 + 48, splitBot = W / 2 - 64;
  g.beginPath();
  if (isPlayer) {
    g.moveTo(0, 0); g.lineTo(splitTop, 0); g.lineTo(splitBot, H); g.lineTo(0, H);
  } else {
    g.moveTo(splitTop, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(splitBot, H);
  }
  g.closePath(); g.fill();
  menuHalfCache[key] = c;
  return c;
}

function drawMenuHalf(fade, curWeapon, isPlayer) {
  if (fade.t < 1 && fade.from !== fade.to) {
    const t = fade.t;
    ctx.drawImage(getMenuHalfCanvas(fade.from, isPlayer), 0, 0);
    ctx.globalAlpha = t * t * (3 - 2 * t);
    ctx.drawImage(getMenuHalfCanvas(fade.to, isPlayer), 0, 0);
    ctx.globalAlpha = 1;
  } else {
    ctx.drawImage(getMenuHalfCanvas(curWeapon, isPlayer), 0, 0);
  }
}

function drawMenuBackground() {
  const mdt = Math.min(0.05, Math.max(0, time - bgLastTime));
  bgLastTime = time;
  if (bgFadeL.t < 1) bgFadeL.t = Math.min(1, bgFadeL.t + mdt * 1.15);
  if (bgFadeR.t < 1) bgFadeR.t = Math.min(1, bgFadeR.t + mdt * 1.15);

  ctx.fillStyle = '#070d1c';
  ctx.fillRect(0, 0, W, H);

  drawMenuHalf(bgFadeL, player.weapon, true);
  drawMenuHalf(bgFadeR, ai.weapon, false);

  // Crisp gold horizon line where both warriors stand + diagonal center seam.
  const splitTop = W / 2 + 48, splitBot = W / 2 - 64;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, GROUND, W, 2.5);
  ctx.strokeStyle = 'rgba(244, 208, 63, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(splitTop, 0); ctx.lineTo(splitBot, H); ctx.stroke();

  // Subtle drifting ambient motes batched into 3 color passes (left blue, center gold, right red).
  ctx.globalAlpha = 0.28;
  for (let pass = 0; pass < 3; pass++) {
    ctx.fillStyle = pass === 0 ? '#7ec8ff' : (pass === 1 ? PALETTE.gold : '#ff7675');
    ctx.beginPath();
    for (let i = 0; i < 18; i++) {
      const x = (i * 59 + Math.sin(time * 0.7 + i * 1.9) * 18) % W;
      const bucket = x < W * 0.42 ? 0 : (x > W * 0.58 ? 2 : 1);
      if (bucket !== pass) continue;
      const y = GROUND - 10 - ((time * (14 + (i % 4) * 5) + i * 73) % (GROUND - 20));
      const r = (i % 3 === 0) ? 2.4 : 1.6;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

let menuGrads = null;
function ensureMenuGrads() {
  if (menuGrads) return;
  const mhh = 18, hh = 26;
  const make = (c0, c1, y0, y1) => {
    const gr = ctx.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, c0); gr.addColorStop(1, c1);
    return gr;
  };
  const goldPill = ctx.createLinearGradient(0, -hh, 0, hh);
  goldPill.addColorStop(0, '#ebd07e'); goldPill.addColorStop(0.5, '#c89b3c'); goldPill.addColorStop(1, '#8a6214');
  const goldPillHover = ctx.createLinearGradient(0, -hh, 0, hh);
  goldPillHover.addColorStop(0, '#f5e1a0'); goldPillHover.addColorStop(0.5, '#dab04e'); goldPillHover.addColorStop(1, '#a3751a');
  const vsGlow = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
  vsGlow.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
  vsGlow.addColorStop(0.55, 'rgba(231, 76, 60, 0.22)');
  vsGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  const vsGrad = ctx.createLinearGradient(0, -20, 0, 20);
  vsGrad.addColorStop(0, '#fff9c4'); vsGrad.addColorStop(0.5, '#f4d03f'); vsGrad.addColorStop(1, '#c87f0a');
  menuGrads = {
    modeAI:      make('#233554', '#101a2d', -mhh, mhh),
    modeAIHover: make('#34495e', '#101a2d', -mhh, mhh),
    mode2P:      make('#239b56', '#145a32', -mhh, mhh),
    mode2PHover: make('#2ecc71', '#145a32', -mhh, mhh),
    goldPill, goldPillHover, vsGlow, vsGrad
  };
}

const SERIF_FONT_CACHE = {};
function getSerifFont(size) {
  let f = SERIF_FONT_CACHE[size];
  if (!f) { f = 'bold ' + size + 'px Georgia, serif'; SERIF_FONT_CACHE[size] = f; }
  return f;
}

const PLAQUE_GOLD_BTN_IMG = new Image();
PLAQUE_GOLD_BTN_IMG.src = assetUrl('images/plaque-gold-btn.webp');

function traceBannerPlaque(hw, hh, ch) {
  ctx.beginPath();
  ctx.moveTo(-hw + ch, -hh);
  ctx.lineTo(hw - ch, -hh);
  ctx.lineTo(hw, -hh + ch);
  ctx.lineTo(hw, hh - ch);
  ctx.lineTo(hw - ch, hh);
  ctx.lineTo(-hw + ch, hh);
  ctx.lineTo(-hw, hh - ch);
  ctx.lineTo(-hw, -hh + ch);
  ctx.closePath();
}

function drawGoldActionPill(x, y, w, h, label, fontSize, hovered, pulseScale) {
  ensureMenuGrads();
  const hw = w / 2, hh = h / 2, ch = 8;
  ctx.save();
  ctx.translate(x + hw, y + hh);
  ctx.scale(pulseScale, pulseScale);

  // Subtle warm torch glow on hover.
  if (hovered) {
    traceBannerPlaque(hw + 4, hh + 3, ch + 2);
    ctx.fillStyle = 'rgba(235, 195, 70, 0.34)';
    ctx.fill();
  }

  if (PLAQUE_GOLD_BTN_IMG.complete && PLAQUE_GOLD_BTN_IMG.naturalWidth) {
    // Drop shadow under the wooden plaque.
    ctx.save();
    ctx.translate(2, 5);
    traceBannerPlaque(hw - 4, hh - 4, ch + 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fill();
    ctx.restore();

    ctx.drawImage(PLAQUE_GOLD_BTN_IMG, -hw, -hh, w, h);

    if (hovered) {
      traceBannerPlaque(hw - 10, hh - 10, ch + 2);
      ctx.fillStyle = 'rgba(255, 238, 175, 0.14)';
      ctx.fill();
    }

    // Subtle blade gleam across the wood plank center.
    const sweepPhase = (time * 0.42) % 1;
    if (sweepPhase < 0.6) {
      const sx = -hw + 24 + (sweepPhase / 0.6) * (w - 68);
      ctx.beginPath();
      ctx.moveTo(sx + 8, -hh + 10); ctx.lineTo(sx + 24, -hh + 10);
      ctx.lineTo(sx + 10, hh - 10); ctx.lineTo(sx - 6, hh - 10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 244, 200, 0.16)';
      ctx.fill();
    }

    // Crisp chiseled serif title over the center wood plank.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = getSerifFont(fontSize);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b0d04'; ctx.lineWidth = 5;
    ctx.strokeText(label, 0, 1);
    ctx.fillStyle = hovered ? '#fff8dc' : '#f7e5ab';
    ctx.fillText(label, 0, 1);
  } else {
    // Fallback if sprite has not decoded yet on tick 0.
    traceBannerPlaque(hw, hh, ch);
    ctx.fillStyle = hovered ? menuGrads.goldPillHover : menuGrads.goldPill;
    ctx.fill();
    ctx.strokeStyle = '#1c1205'; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = getSerifFont(fontSize);
    ctx.fillStyle = '#1c1205';
    ctx.fillText(label, 0, 0.5);
  }
  ctx.restore();
}

function drawFullMenu() {
  ensureMenuGrads();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Online: whose fighter is whose, over each side's carousel.
  if (netOnline()) {
    ctx.font = getFont(13);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000';
    ctx.textAlign = 'left';
    const p1Head = 'BLUE · ' + netSideName('blue').toUpperCase();
    const p2Head = 'RED · ' + netSideName('red').toUpperCase();
    ctx.strokeText(p1Head, 26, 44);
    ctx.fillStyle = '#7ec8ff';
    ctx.fillText(p1Head, 26, 44);
    ctx.textAlign = 'right';
    ctx.strokeText(p2Head, W - 26, 44);
    ctx.fillStyle = '#ff7675';
    ctx.fillText(p2Head, W - 26, 44);
    ctx.textAlign = 'center';
  }

  // Rounded pill GAMEMODES button centered between the two character selectors.
  const mr = MENU_MODE_RECT;
  const mHover = menuHover === mr;
  const is2p = gameMode === '2p';
  const mPulse = mHover ? 1.06 : 1;
  const mhw = mr.w / 2, mhh = mr.h / 2, mRad = mhh;
  ctx.save();
  ctx.translate(mr.x + mhw, mr.y + mhh);
  ctx.scale(mPulse, mPulse);

  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-mhw + 2, -mhh + 4, mr.w, mr.h, mRad) : ctx.rect(-mhw + 2, -mhh + 4, mr.w, mr.h);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.60)';
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-mhw, -mhh, mr.w, mr.h, mRad) : ctx.rect(-mhw, -mhh, mr.w, mr.h);
  ctx.fillStyle = is2p
    ? (mHover ? menuGrads.mode2PHover : menuGrads.mode2P)
    : (mHover ? menuGrads.modeAIHover : menuGrads.modeAI);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-mhw + mRad, -mhh + 2.5); ctx.lineTo(mhw - mRad, -mhh + 2.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-mhw, -mhh, mr.w, mr.h, mRad) : ctx.rect(-mhw, -mhh, mr.w, mr.h);
  ctx.strokeStyle = mHover ? '#fff' : PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.moveTo(-mhw + 14, 0); ctx.lineTo(-mhw + 19, -4); ctx.lineTo(-mhw + 24, 0); ctx.lineTo(-mhw + 19, 4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(mhw - 14, 0); ctx.lineTo(mhw - 19, -4); ctx.lineTo(mhw - 24, 0); ctx.lineTo(mhw - 19, 4); ctx.closePath(); ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = getFont(13);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 3.5;
  ctx.strokeText('GAMEMODES', 0, -5);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('GAMEMODES', 0, -5);
  ctx.font = 'bold 10px Arial';
  ctx.fillStyle = '#eaf2f8';
  ctx.fillText(netOnline() ? 'ONLINE · ROOM ' + net.room : is2p ? 'P1 VS P2' : 'P1 VS AI', 0, 9);
  ctx.restore();

  // Character Carousel Controls: flanking < / > arrow buttons + 3-character rotating ring!
  const pIdx = player.weapon === 'sword' ? 0 : player.weapon === 'axe' ? 1 : 2;
  const aIdx = ai.weapon === 'sword' ? 0 : ai.weapon === 'axe' ? 1 : 2;
  const pMeta = MENU_CHARS[pIdx], aMeta = MENU_CHARS[aIdx];

  if (((carouselTarget[0] % 3) + 3) % 3 !== pIdx) carouselTarget[0] = pIdx;
  if (((carouselTarget[1] % 3) + 3) % 3 !== aIdx) carouselTarget[1] = aIdx;
  carouselVisual[0] += (carouselTarget[0] - carouselVisual[0]) * 0.16;
  carouselVisual[1] += (carouselTarget[1] - carouselVisual[1]) * 0.16;
  if (menuCardPop[0] > 0.005) menuCardPop[0] *= 0.84; else menuCardPop[0] = 0;
  if (menuCardPop[1] > 0.005) menuCardPop[1] *= 0.84; else menuCardPop[1] = 0;
  if (menuPreviewSwing[0] > 0) menuPreviewSwing[0] = Math.max(0, menuPreviewSwing[0] - 0.055);
  if (menuPreviewSwing[1] > 0) menuPreviewSwing[1] = Math.max(0, menuPreviewSwing[1] - 0.055);

  // Draw the 3-character rotating carousel for Blue (left) and Red (right).
  for (let side = 0; side < 2; side++) {
    const isP = side === 0;
    const cx0 = isP ? 228 : 732;
    const pop = menuCardPop[side];
    const activeIdx = isP ? pIdx : aIdx;

    ctx.fillStyle = isP ? 'rgba(93, 173, 226, 0.24)' : 'rgba(231, 76, 60, 0.24)';
    ctx.beginPath(); ctx.ellipse(cx0, GROUND + 8, 72, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(cx0, GROUND + 8, 46, 9, 0, 0, Math.PI * 2); ctx.fill();

    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < 3; k++) {
        const isCenter = k === activeIdx;
        if ((pass === 0 && isCenter) || (pass === 1 && !isCenter)) continue;
        const rel = ((k - carouselVisual[side]) % 3 + 4.5) % 3 - 1.5;
        const ang = rel * (Math.PI * 0.56);
        const depth = Math.cos(ang);
        const posDepth = depth > 0 ? depth : 0;
        const px = cx0 + Math.sin(ang) * 160;
        const py = GROUND - (1 - posDepth) * 6;
        const sc = 0.48 + posDepth * 0.70 + (isCenter ? pop * 0.08 : 0);

        if (!isCenter) {
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath(); ctx.ellipse(px, py + 4, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
        }
        drawPreviewCharacter(MENU_CHARS[k].weapon, isP, px, py, sc, (isP ? 0.4 : 2.1) + k * 1.1, isCenter ? menuPreviewSwing[side] : 0);
      }
    }
  }

  // Draw the flanking < and > arrow buttons around each center fighter (no slow shadowBlur).
  for (let i = 0; i < 4; i++) {
    const r = MENU_RECTS[i];
    const isP = r.side === 'player';
    const hovered = menuHover === r;
    const accent = isP ? '#7ec8ff' : '#ff7675';

    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    if (hovered) ctx.scale(1.12, 1.12);

    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, 11) : ctx.rect(-r.w / 2, -r.h / 2, r.w, r.h);
    ctx.fillStyle = hovered ? (isP ? 'rgba(41, 128, 185, 0.90)' : 'rgba(192, 57, 43, 0.90)') : 'rgba(10, 18, 34, 0.72)';
    ctx.fill();
    ctx.strokeStyle = hovered ? '#fff' : accent;
    ctx.lineWidth = hovered ? 2.6 : 1.8;
    ctx.stroke();

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    const dx = r.dir < 0 ? 4.5 : -4.5;
    ctx.moveTo(dx, -8.5); ctx.lineTo(-dx, 0); ctx.lineTo(dx, 8.5);
    ctx.stroke();
    ctx.restore();
  }

  // Full-size fighter nameplates + medieval trait pills right above their heads.
  ctx.textAlign = 'center';
  ctx.font = getFont(19);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
  ctx.strokeText(pMeta.title.toUpperCase(), 228, 228);
  ctx.fillStyle = '#7ec8ff';
  ctx.fillText(pMeta.title.toUpperCase(), 228, 228);
  ctx.strokeText(aMeta.enemyTitle.toUpperCase(), 732, 228);
  ctx.fillStyle = '#ff7675';
  ctx.fillText(aMeta.enemyTitle.toUpperCase(), 732, 228);
  ctx.font = 'bold 11px Arial';
  ctx.fillStyle = 'rgba(235, 242, 250, 0.95)';
  ctx.strokeText(pMeta.stat, 228, 247);
  ctx.fillText(pMeta.stat, 228, 247);
  ctx.strokeText(aMeta.stat, 732, 247);
  ctx.fillText(aMeta.stat, 732, 247);
  ctx.font = 'bold 10px Arial';
  ctx.fillStyle = '#f4d03f';
  ctx.strokeText(pMeta.trait, 228, 263);
  ctx.fillText(pMeta.trait, 228, 263);
  ctx.strokeText(aMeta.trait, 732, 263);
  ctx.fillText(aMeta.trait, 732, 263);

  // Cool forged-gold VS emblem with crossed swords, battle flare & metallic gradient!
  const vsPulse = 1 + Math.sin(time * 3.5) * 0.04;
  ctx.save();
  ctx.translate(W / 2, 248);
  ctx.scale(vsPulse, vsPulse);

  ctx.fillStyle = menuGrads.vsGlow;
  ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate(MENU_SWORD_ANGLES[i]);
    ctx.fillStyle = '#d5dbdb';
    ctx.beginPath();
    ctx.moveTo(-4, 24); ctx.lineTo(-3, -36); ctx.lineTo(0, -46); ctx.lineTo(3, -36); ctx.lineTo(4, 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c3e50'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#f4d03f';
    ctx.fillRect(-10, 22, 20, 4);
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(-2.5, 26, 5, 13);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(12, 18, 34, 0.90)';
  ctx.beginPath();
  ctx.moveTo(-26, -22); ctx.lineTo(0, -30); ctx.lineTo(26, -22);
  ctx.lineTo(30, 6); ctx.lineTo(0, 30); ctx.lineTo(-30, 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6; ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = getFont(38);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
  ctx.strokeText('VS', 0, 2);
  ctx.fillStyle = menuGrads.vsGrad;
  ctx.fillText('VS', 0, 2);
  ctx.restore();

  const sr = MENU_START_RECT;
  const sHover = menuHover === sr;
  drawGoldActionPill(sr.x, sr.y, sr.w, sr.h, 'START MATCH', 22, sHover,
    sHover ? 1.07 : 1 + Math.sin(time * 4) * 0.022);

  if (gameMode === '2p') {
    // 2P mode: display clean Blue & Red controls across the floor instead of AI difficulty.
    ctx.textAlign = 'center';
    ctx.font = getFont(14);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    const p1Line = netOnline() ? 'YOU:  A / D Move  ·  W Jump  ·  F Block  ·  E Special  ·  J or Click Attack'
      : 'BLUE (P1):  A / D Move  ·  W Jump  ·  F Block  ·  E Special  ·  G Attack';
    const p2Line = !netOnline() ? "RED (P2):   J / L Move  ·  I Jump  ·  ; Block  ·  O Special  ·  ' Attack"
      : net.role === 'host' ? 'Press START MATCH when you are both ready'
      : 'Pick your Red fighter · ' + net.peerNick + ' starts the match';
    ctx.strokeText(p1Line, W / 2, 488);
    ctx.fillStyle = '#7ec8ff';
    ctx.fillText(p1Line, W / 2, 488);
    ctx.strokeText(p2Line, W / 2, 514);
    ctx.fillStyle = '#ff7675';
    ctx.fillText(p2Line, W / 2, 514);
  } else {
    // Difficulty strip cleanly across the wooden floor + live description.
    for (const r of MENU_RECTS) {
      if (r.kind !== 'diff') continue;
      const selected = enemyDifficulty === r.value;
      const hovered = menuHover && menuHover.kind === 'diff' && menuHover.value === r.value;
      const col = MENU_DIFF_COLORS[r.value];
      ctx.beginPath();
      ctx.moveTo(r.x + 8, r.y);
      ctx.lineTo(r.x + r.w, r.y);
      ctx.lineTo(r.x + r.w - 8, r.y + r.h);
      ctx.lineTo(r.x, r.y + r.h);
      ctx.closePath();
      ctx.fillStyle = selected ? col : hovered ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.72)';
      ctx.fill();
      ctx.strokeStyle = selected ? '#fff' : hovered ? col : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.stroke();
      ctx.font = getFont(13);
      ctx.fillStyle = selected ? '#111' : '#fff';
      ctx.fillText(DIFFICULTIES[r.value].label.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 + 1);
    }

    // Live description of the selected difficulty right underneath the tabs.
    ctx.font = 'bold 14px Arial';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    const desc = difficultySummary();
    ctx.strokeText(desc, W / 2, 520);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillText(desc, W / 2, 520);
  }

  // Browser autoplay policies may hold WebAudio suspended after a fresh page load until input.
  if (soundOn && (!audioCtx || audioCtx.state !== 'running')) {
    const hint = '🔊 Click or press any key for music';
    ctx.font = 'bold 12px Arial';
    const pw = ctx.measureText(hint).width + 20;
    const px = W - pw - 12, py = H - 30;
    ctx.fillStyle = 'rgba(5, 10, 22, 0.65)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(px, py, pw, 22, 11) : ctx.rect(px, py, pw, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 208, 63, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4d03f';
    ctx.fillText(hint, px + pw / 2, py + 11.5);
  }

  ctx.restore();
}

const MAP_RECTS = [
  { kind: 'map_cycle', dir: -1, x: W / 2 - 204, y: 222, w: 40, h: 52 },
  { kind: 'map_cycle', dir: 1,  x: W / 2 + 164, y: 222, w: 40, h: 52 },
  { kind: 'map_fight',          x: W / 2 - 116, y: 422, w: 232, h: 82 },
  { kind: 'map_back',           x: 22,          y: 20,  w: 42,  h: 42 },
  { kind: 'map_cycle', dir: -1, x: 90,          y: 185, w: 170, h: 128 },
  { kind: 'map_cycle', dir: 1,  x: W - 260,     y: 185, w: 170, h: 128 }
];
let mapHover = null;
const mapBgFade = { from: 'colosseum', to: 'colosseum', t: 1 };
let mapBgLastTime = 0;
const mapThumbCache = {};
function ensureMapThumb(id) {
  if (mapThumbCache[id]) return mapThumbCache[id];
  const c = document.createElement('canvas');
  c.width = 296; c.height = 176;
  c.getContext('2d', { alpha: false }).drawImage(ensureMapStatic(id), 0, 0, W, H, 0, 0, 296, 176);
  mapThumbCache[id] = c;
  return c;
}

function hitTestMapSelect(mx, my) {
  for (let i = 0; i < MAP_RECTS.length; i++) {
    const r = MAP_RECTS[i];
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return r;
  }
  return null;
}

function openMapSelect() {
  setGamemodeOpen(false);
  setSettingsOpen(false);
  settingsWrap.style.display = 'none';
  const idx = Math.max(0, ARENA_MAPS.findIndex(m => m.id === currentMap));
  mapCarouselTarget = idx;
  mapCarouselVisual = idx;
  mapBgFade.from = currentMap; mapBgFade.to = currentMap; mapBgFade.t = 1;
  mapBgLastTime = time;
  mapHover = null;
  gameState = 'map_select';
}

// Back from the map screen to the character menu.
function closeMapSelect() {
  gameState = 'setup';
  settingsWrap.style.display = '';
}

function drawMapSelect() {
  const mdt = Math.min(0.05, Math.max(0, time - mapBgLastTime));
  mapBgLastTime = time;
  if (mapBgFade.t < 1) mapBgFade.t = Math.min(1, mapBgFade.t + mdt * 1.15);

  // Full-screen background slowly transforming into the selected map + live action!
  if (mapBgFade.t < 1 && mapBgFade.from !== mapBgFade.to) {
    const t = mapBgFade.t;
    ctx.drawImage(ensureMapStatic(mapBgFade.from), 0, 0);
    ctx.globalAlpha = t * t * (3 - 2 * t);
    ctx.drawImage(ensureMapStatic(mapBgFade.to), 0, 0);
    ctx.globalAlpha = 1;
  } else {
    ctx.drawImage(ensureMapStatic(currentMap), 0, 0);
  }
  drawMapDynamic(currentMap, ctx, time);
  ctx.fillStyle = 'rgba(6, 10, 22, 0.42)';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Rotating 3-map carousel: two small maps left/right, active map large in center.
  const curIdx = Math.max(0, ARENA_MAPS.findIndex(m => m.id === currentMap));
  if (((mapCarouselTarget % 3) + 3) % 3 !== curIdx) mapCarouselTarget = curIdx;
  mapCarouselVisual += (mapCarouselTarget - mapCarouselVisual) * 0.16;

  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 3; k++) {
      const isCenter = k === curIdx;
      if ((pass === 0 && isCenter) || (pass === 1 && !isCenter)) continue;
      const rel = ((k - mapCarouselVisual) % 3 + 4.5) % 3 - 1.5;
      const ang = rel * (Math.PI * 0.56);
      const depth = Math.cos(ang);
      const posDepth = depth > 0 ? depth : 0;
      const cx = W / 2 + Math.sin(ang) * 295;
      const cy = 248 + (1 - posDepth) * 14;
      const sc = 0.52 + posDepth * 0.48;
      const mw = 296 * sc, mh = 176 * sc;
      const m = ARENA_MAPS[k];

      ctx.save();
      ctx.globalAlpha = 0.72 + posDepth * 0.28;
      ctx.translate(cx, cy);
      if (isCenter) {
        ctx.fillStyle = 'rgba(244, 208, 63, 0.22)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-mw / 2 - 6, -mh / 2 - 6, mw + 12, mh + 12, 18) : ctx.rect(-mw / 2 - 6, -mh / 2 - 6, mw + 12, mh + 12);
        ctx.fill();
      }
      ctx.fillStyle = '#091020';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-mw / 2, -mh / 2, mw, mh, 14) : ctx.rect(-mw / 2, -mh / 2, mw, mh);
      ctx.fill();

      ctx.drawImage(ensureMapThumb(m.id), 0, 0, 296, 176, -mw / 2 + 4, -mh / 2 + 4, mw - 8, mh - 8);
      ctx.strokeStyle = isCenter ? PALETTE.gold : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isCenter ? 3.5 : 2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-mw / 2, -mh / 2, mw, mh, 14) : ctx.rect(-mw / 2, -mh / 2, mw, mh);
      ctx.stroke();

      ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
      ctx.fillRect(-mw / 2 + 4, mh / 2 - 34 * sc, mw - 8, 30 * sc);
      ctx.font = getFont(Math.round(16 * sc));
      ctx.fillStyle = isCenter ? PALETTE.gold : '#fff';
      ctx.fillText(m.title, 0, mh / 2 - 19 * sc);
      ctx.restore();
    }
  }

  // Selected map description below center card.
  const curMeta = ARENA_MAPS[curIdx];
  ctx.font = 'bold 14px Arial';
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
  ctx.strokeText(curMeta.desc, W / 2, 368);
  ctx.fillStyle = '#eaf2f8';
  ctx.fillText(curMeta.desc, W / 2, 368);

  // Flanking < and > arrows + FIGHT! + BACK buttons.
  for (let i = 0; i < 4; i++) {
    const r = MAP_RECTS[i];
    const hovered = mapHover === r;
    if (r.kind === 'map_cycle') {
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      if (hovered) ctx.scale(1.12, 1.12);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, 12) : ctx.rect(-r.w / 2, -r.h / 2, r.w, r.h);
      ctx.fillStyle = hovered ? 'rgba(244, 208, 63, 0.28)' : 'rgba(10, 18, 34, 0.78)';
      ctx.fill();
      ctx.strokeStyle = hovered ? '#fff' : PALETTE.gold;
      ctx.lineWidth = hovered ? 2.6 : 2;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const dx = r.dir < 0 ? 5 : -5;
      ctx.beginPath(); ctx.moveTo(dx, -9); ctx.lineTo(-dx, 0); ctx.lineTo(dx, 9); ctx.stroke();
      ctx.restore();
    } else if (r.kind === 'map_fight') {
      drawGoldActionPill(r.x, r.y, r.w, r.h, 'FIGHT!', 23, hovered,
        hovered ? 1.07 : 1 + Math.sin(time * 4) * 0.022);
    } else if (r.kind === 'map_back') {
      // Clean white exit icon (doorway + exit arrow).
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      if (hovered) ctx.scale(1.12, 1.12);
      ctx.beginPath();
      ctx.arc(0, 0, r.w / 2, 0, Math.PI * 2);
      ctx.fillStyle = hovered ? 'rgba(255,255,255,0.22)' : 'rgba(10, 18, 34, 0.72)';
      ctx.fill();
      ctx.strokeStyle = hovered ? '#fff' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2; ctx.stroke();
      // White exit doorway frame + left exit arrow.
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -8); ctx.lineTo(8, -8); ctx.lineTo(8, 8); ctx.lineTo(-2, 8);
      ctx.moveTo(3, 0); ctx.lineTo(-9, 0);
      ctx.moveTo(-5, -4); ctx.lineTo(-9, 0); ctx.lineTo(-5, 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function getCryPose(weapon, isPlayer, cryAge) {
  // Punchy rear-back roar then hold fierce raised stance.
  const rise = clamp(cryAge / 0.16, 0, 1);
  const e = 1 - Math.pow(1 - rise, 3);
  const jitter = cryAge > 0 && cryAge < 0.7 ? Math.sin(cryAge * 48) * 1.4 : 0;
  if (weapon === 'sword') {
    if (isPlayer) {
      // Crusader raises straight arming sword high to the sky!
      return {
        bob: -3 * e + jitter * 0.4, dx: 4 * e, lean: -0.14 * e, headRot: -0.18 * e,
        pose: { hx: 22 + 2 * e, hy: -102 - 26 * e, a: -0.78 - 0.62 * e },
        shieldDx: -4 * e, shieldDy: -10 * e
      };
    }
    // Saracen sweeps Shamshir skyward roaring!
    return {
      bob: -3.5 * e + jitter * 0.4, dx: 6 * e, lean: -0.16 * e, headRot: -0.16 * e,
      pose: { hx: 24 + 5 * e, hy: -96 - 30 * e, a: -0.35 - 0.92 * e },
      shieldDx: 2 * e, shieldDy: -12 * e
    };
  }
  if (weapon === 'axe') {
    // Norse & Rus' both heave their massive polearms high overhead!
    return {
      bob: -2 * e + jitter * 0.6, dx: (isPlayer ? 3 : 5) * e,
      lean: -0.20 * e, headRot: -0.22 * e,
      pose: { hx: 18 + 6 * e, hy: -102 - 24 * e, a: -1.18 - 0.28 * e },
      shieldDx: 0, shieldDy: 0
    };
  }
  if (isPlayer) {
    // Shinobi crouches fierce & whips twin curved kunai sharp forward!
    return {
      bob: 4 * e + jitter * 0.4, dx: 10 * e, lean: 0.26 * e, headRot: -0.16 * e,
      pose: { hx: 26 + 12 * e, hy: -92 - 12 * e, a: -0.18 - 0.16 * e },
      shieldDx: 0, shieldDy: 0
    };
  }
  // Samurai pulls wakizashi up sharply across his front, kabuto blazing!
  return {
    bob: -1 * e + jitter * 0.4, dx: 6 * e, lean: -0.08 * e, headRot: -0.12 * e,
    pose: { hx: 23 + 8 * e, hy: -98 - 22 * e, a: -0.52 - 0.58 * e },
    shieldDx: 0, shieldDy: 0
  };
}

// Draws the center diagonal divider transformed into a ragged crackling lightning rift.
function drawRaggedSeam(prog) {
  const splitTop = W / 2 + 48, splitBot = W / 2 - 48;
  const segs = 24;
  const jitterAmp = 8 + prog * 26;
  const gapHalf = 2 + prog * 14;
  const leftPts = [], rightPts = [], midPts = [];
  const seed = Math.floor(time * 24);
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const baseX = splitTop + (splitBot - splitTop) * f;
    const y = H * f;
    const h = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const n = (h - Math.floor(h)) * 2 - 1;
    const edge = (i === 0 || i === segs) ? 0.4 : 1;
    const off = n * jitterAmp * edge;
    midPts.push([baseX + off, y]);
    leftPts.push([baseX + off - gapHalf * (0.65 + 0.55 * Math.abs(n)), y]);
    rightPts.push([baseX + off + gapHalf * (0.65 + 0.55 * Math.abs(n)), y]);
  }

  ctx.save();
  // Dark ripped tear chasm between the two warriors.
  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i <= segs; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  for (let i = segs; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#050811';
  ctx.fill();

  // Blue crackle on left edge, crimson crackle on right edge.
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.5 + prog * 3;
  ctx.strokeStyle = 'rgba(93, 173, 226, 0.9)';
  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i <= segs; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(231, 76, 60, 0.9)';
  ctx.beginPath();
  ctx.moveTo(rightPts[0][0], rightPts[0][1]);
  for (let i = 1; i <= segs; i++) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  ctx.stroke();

  // Blazing gold-white lightning bolt down the jagged core (outer halo + core, zero shadowBlur).
  ctx.beginPath();
  ctx.moveTo(midPts[0][0], midPts[0][1]);
  for (let i = 1; i <= segs; i++) ctx.lineTo(midPts[i][0], midPts[i][1]);
  ctx.strokeStyle = 'rgba(255, 235, 120, 0.28)';
  ctx.lineWidth = 10 + prog * 8;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3.5 + prog * 3.5;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.6 + prog * 1.4;
  ctx.stroke();

  // Small jagged side forks leaping outward off the rift.
  ctx.strokeStyle = 'rgba(255, 245, 190, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 3; i < segs - 2; i += 4) {
    const dir = (i % 8 === 3) ? -1 : 1;
    const p = midPts[i];
    const forkLen = 16 + prog * 32;
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(p[0] + dir * forkLen * 0.55, p[1] + 8);
    ctx.lineTo(p[0] + dir * forkLen, p[1] - 6);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBattleCryLabel(text, x, y, color, age) {
  if (age <= 0) return;
  const pop = clamp(age / 0.14, 0, 1);
  const scale = 0.55 + (1 - Math.pow(1 - pop, 3)) * 0.55;
  const alpha = age > 0.95 ? clamp(1 - (age - 0.95) / 0.55, 0, 1) : 1;
  ctx.save();
  ctx.translate(x, y - Math.min(18, age * 14));
  ctx.scale(scale, scale);
  ctx.rotate(x < W / 2 ? -0.08 : 0.08);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = getFont(30);
  ctx.strokeStyle = color; ctx.lineWidth = 12;
  ctx.strokeText(text, 0, 0);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 7;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawIntro() {
  const prog = clamp(introTime / (INTRO_BEAT_DUR * 2), 0, 1);
  const bScale = 0.94 + introBlueFocus * 1.04;   // 0.94x waiting -> 1.98x spotlight!
  const rScale = 0.94 + introRedFocus  * 1.04;
  const px = 220 + introBlueFocus * 36;
  const ax = W - 220 - introRedFocus * 36;

  // Background halves leaning brighter on whichever warrior currently holds the spotlight.
  drawMenuBackground();
  ctx.save();
  ctx.fillStyle = 'rgba(52, 152, 219, ' + (0.14 + introBlueFocus * 0.28).toFixed(3) + ')';
  ctx.fillRect(0, 0, W / 2, H);
  ctx.fillStyle = 'rgba(231, 76, 60, ' + (0.14 + introRedFocus * 0.28).toFixed(3) + ')';
  ctx.fillRect(W / 2, 0, W / 2, H);
  ctx.restore();

  // Jagged glowing rift tearing the center seam apart!
  drawRaggedSeam(0.45 + prog * 0.55);

  // Ground spotlights grow/shrink with each fighter.
  ctx.fillStyle = 'rgba(93, 173, 226, ' + (0.14 + introBlueFocus * 0.22).toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(px, GROUND + 10, 56 + introBlueFocus * 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(231, 76, 60, ' + (0.14 + introRedFocus * 0.22).toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(ax, GROUND + 10, 56 + introRedFocus * 74, 15, 0, 0, Math.PI * 2); ctx.fill();

  // Blue warrior (grows & shouts in Beat 0, shrinks smoothly in Beat 1).
  const pActive = introPhase === 0;
  previewDummy.menuIdle = !pActive;
  previewDummy.cryPose = (pActive && introCryAgeP >= 0) ? getCryPose(player.weapon, true, introCryAgeP) : null;
  previewDummy.weapon = player.weapon;
  previewDummy.isPlayer = true;
  previewDummy.colors = player.colors;
  previewDummy.phase = 0.4;
  ctx.save();
  ctx.globalAlpha = 0.62 + introBlueFocus * 0.38;
  ctx.translate(px, GROUND + 14 * introBlueFocus);
  ctx.scale(bScale, bScale);
  drawFighterBody(previewDummy, previewDummy.colors);
  ctx.restore();

  // Red warrior (waits smaller in Beat 0, grows & shouts in Beat 1).
  const rActive = introPhase === 1;
  previewDummy.menuIdle = !rActive;
  previewDummy.cryPose = (rActive && introCryAgeA >= 0) ? getCryPose(ai.weapon, false, introCryAgeA) : null;
  previewDummy.weapon = ai.weapon;
  previewDummy.isPlayer = false;
  previewDummy.colors = ai.colors;
  previewDummy.phase = 2.1;
  ctx.save();
  ctx.globalAlpha = 0.62 + introRedFocus * 0.38;
  ctx.translate(ax, GROUND + 14 * introRedFocus);
  ctx.scale(-rScale, rScale);
  drawFighterBody(previewDummy, previewDummy.colors);
  ctx.restore();
  previewDummy.cryPose = null;

  // Center VS emblem stays softly framed over the ragged rift.
  ctx.save();
  ctx.translate(W / 2, 260);
  ctx.scale(1.12, 1.12);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = getFont(52);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 8;
  ctx.strokeText('VS', 0, 0);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('VS', 0, 0);
  ctx.restore();

  // Battle-cry shout above the active giant warrior!
  if (pActive && introCryAgeP >= 0) {
    drawBattleCryLabel(BATTLE_CRIES[player.weapon].player, px + 8, 128, '#5dade2', introCryAgeP);
  }
  if (rActive && introCryAgeA >= 0) {
    drawBattleCryLabel(BATTLE_CRIES[ai.weapon].enemy, ax - 8, 128, '#e74c3c', introCryAgeA);
  }

  // Subtle skip hint during intro.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px Arial';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.fillText('Press SPACE or Click to skip', W / 2, H - 16);
  ctx.restore();

  // Brief gold-white flash at the very end of Red's beat before entering the arena.
  if (introPhase === 1 && introPhaseTime > INTRO_BEAT_DUR - 0.24) {
    const fa = clamp((introPhaseTime - (INTRO_BEAT_DUR - 0.24)) / 0.24, 0, 1);
    ctx.fillStyle = 'rgba(255, 248, 215, ' + (fa * fa * 0.95).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawTornadoEvaps() {
  if (!tornadoEvaps.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < tornadoEvaps.length; i++) {
    const ev = tornadoEvaps[i];
    const k = clamp(ev.t / ev.dur, 0, 1);
    const ease = 1 - (1 - k) * (1 - k);
    const expand = 1 + ease * 1.55;
    const fade = (1 - k) * (1 - k);

    // Expanding ground & waist gale shockwaves sweeping outward left & right
    for (let gIdx = 0; gIdx < 2; gIdx++) {
      const gR = (gIdx === 0 ? 52 : 76) + ease * (gIdx === 0 ? 185 : 150);
      const gY = ev.y - (gIdx === 0 ? 6 : 36) - ease * gIdx * 18;
      ctx.globalAlpha = (gIdx === 0 ? 0.52 : 0.40) * fade;
      ctx.strokeStyle = gIdx === 0 ? '#ffffff' : '#bfe8ff';
      ctx.lineWidth = (5.5 - k * 3.5);
      ctx.beginPath();
      ctx.ellipse(ev.x, gY, gR, 10 + gIdx * 5 + ease * 8, 0, -0.35, 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(ev.x, gY, gR, 10 + gIdx * 5 + ease * 8, 0, Math.PI - 0.38, Math.PI + 0.35);
      ctx.stroke();
    }

    // 360-degree howling wind ribbons streaming radially outward
    const gusts = ev.gusts;
    for (let gIdx = 0; gIdx < gusts.length; gIdx++) {
      const g = gusts[gIdx];
      const travel = g.speed * ev.t * (1 - k * 0.25);
      const ca = Math.cos(g.ang), sa = Math.sin(g.ang);
      const tx = ev.x + g.x0 + ca * travel;
      const ty = ev.y + g.y0 + sa * travel - ease * 14;
      const len = g.len * (0.65 + ease * 0.65) * (1 - k * 0.35);
      const hx = tx - ca * len, hy = ty - sa * len;
      const mx = (tx + hx) * 0.5 - sa * g.curl * (0.4 + k);
      const my = (ty + hy) * 0.5 + ca * g.curl * (0.4 + k);
      ctx.globalAlpha = 0.72 * fade;
      ctx.strokeStyle = g.col;
      ctx.lineWidth = g.w * (1.2 - k * 0.6);
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();
    }

    // Shattering vortex wind rings spiraling outward and upward
    for (let r = 0; r < 6; r++) {
      const h = r / 5;
      const rx = (18 + h * 62) * expand;
      const ry = (5 + h * 11) * (1 + ease * 0.65);
      const y = ev.y - 14 - h * 144 - ease * (20 + h * 34);
      const cx = ev.x + ev.bend * h * h * (1 - k * 0.4);
      ctx.globalAlpha = 0.58 * fade;
      ctx.strokeStyle = r % 2 === 0 ? '#ffffff' : '#9ed9f7';
      ctx.lineWidth = (4.2 - k * 2.4);
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, ry, 0, ev.spin + r * 0.9 + k * 2.6, ev.spin + r * 0.9 + k * 2.6 + Math.PI * 1.15);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawParticlesAndTexts() {
  if (particles.length) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (texts.length) {
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    let lastFontSize = -1;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const fSize = t.size || 20;
      if (fSize !== lastFontSize) { ctx.font = getFont(fSize); lastFontSize = fSize; }
      ctx.globalAlpha = clamp(t.life / t.max, 0, 1);
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}

function draw() {
  const shaking = shake > 0;
  if (shaking) {
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  if (gameState === 'setup') {
    drawMenuBackground();
    drawFullMenu();
    if (shaking) ctx.restore();
    return;
  }
  if (gameState === 'map_select') {
    drawMapSelect();
    if (shaking) ctx.restore();
    return;
  }
  if (gameState === 'intro') {
    drawIntro();
    if (shaking) ctx.restore();
    return;
  }
  const barrageCaster = fighting() ? (
    (player.special && player.special.kind === 'dagger' && player.special.phase === 'barrage' && !player.ko) ? player :
    (ai.special && ai.special.kind === 'dagger' && ai.special.phase === 'barrage' && !ai.ko) ? ai : null
  ) : null;
  if (barrageCaster) {
    const target = barrageCaster === player ? ai : player;
    const span = W + ARENA.wrapMargin * 2;
    let casterDrawX = barrageCaster.x;
    if (casterDrawX - target.x > W * 0.5) casterDrawX -= span;
    else if (target.x - casterDrawX > W * 0.5) casterDrawX += span;
    const dist = Math.abs(target.x - casterDrawX);
    const bZoom = clamp(Math.min(1.56, W / Math.max(dist + 220, 420)), 1.15, 1.56);
    const midX = (target.x + casterDrawX) * 0.5;
    const focusY = GROUND - Math.max(target.airY, barrageCaster.airY) * 0.5 - 64;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(bZoom, bZoom);
    ctx.translate(-midX, -focusY);
    if (!draw._haloTarget) {
      const mkHalo = (r, c0, c1) => {
        const cv = document.createElement('canvas'); cv.width = r * 2; cv.height = r * 2;
        const hg = cv.getContext('2d'), rg = hg.createRadialGradient(r, r, r * 0.08, r, r, r);
        rg.addColorStop(0, c0); if (c1) rg.addColorStop(0.55, c1); rg.addColorStop(1, 'rgba(0,0,0,0)');
        hg.fillStyle = rg; hg.fillRect(0, 0, r * 2, r * 2);
        return cv;
      };
      draw._haloTarget = mkHalo(125, 'rgba(185, 24, 34, 0.34)', 'rgba(40, 8, 16, 0.14)');
      draw._haloBlue   = mkHalo(95, 'rgba(60, 120, 200, 0.28)');
      draw._haloRed    = mkHalo(95, 'rgba(170, 45, 55, 0.28)');
    }
    ctx.drawImage(draw._haloTarget, target.x - 125, GROUND - target.airY - 76 - 125);
    ctx.drawImage(barrageCaster.isPlayer ? draw._haloBlue : draw._haloRed, casterDrawX - 95, GROUND - barrageCaster.airY - 52 - 95);
    drawFighter(target);
    const savedCasterX = barrageCaster.x;
    barrageCaster.x = casterDrawX;
    drawFighter(barrageCaster);
    barrageCaster.x = savedCasterX;
    drawSpecialFX(barrageCaster);
    drawParticlesAndTexts();
    ctx.restore();
    if (shaking) ctx.restore();
    return;
  }

  const zooming = gameState === 'over' && koCam.zoom > 1.002;
  if (zooming) {
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(koCam.zoom, koCam.zoom);
    ctx.translate(-koCam.x, -koCam.y);
  }
  drawBackground();
  if (finisher) drawFinisherBehind();
  drawFighter(player);
  drawFighter(ai);
  drawSpecialFX(player);
  drawSpecialFX(ai);
  drawTornadoEvaps();
  if (finisher) drawFinisherFront();
  if (!player.ko) drawFighterHPBar(player);
  if (!ai.ko) drawFighterHPBar(ai);

  drawParticlesAndTexts();

  if (zooming) {
    ctx.restore();
    // Cinematic letterbox bars framing the zoomed-in KO animation.
    if (koCam.bar > 0.5) {
      ctx.fillStyle = 'rgba(4, 7, 15, 0.88)';
      ctx.fillRect(0, 0, W, koCam.bar);
      ctx.fillRect(0, H - koCam.bar, W, koCam.bar);
    }
  }
  if (!finisher) {
    drawCornerHPBar(player, 'left');
    drawCornerHPBar(ai, 'right');
  }

  if (shaking) ctx.restore();
}

// One frame of the game (tests/online_e2e.html calls this directly).
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.033);   // never negative, at most 2 frames
  last = now;
  if (net.role === 'guest' && net.connected) netGuestFrame(dt);   // the host simulates
  else update(dt);
  netTick(dt);
  if (document.hidden) return;        // online & hidden: keep playing, skip the drawing
  draw();
  netDrawOverlay();
}
let hiDpiDirty = true, canvasHiDpiScale = 1;
window.addEventListener('resize', () => { hiDpiDirty = true; });
document.addEventListener('fullscreenchange', () => { hiDpiDirty = true; });
function syncHiDPICanvas() {
  if (hiDpiDirty) {
    hiDpiDirty = false;
    const dpr = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
    const tw = Math.round(W * dpr), th = Math.round(H * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw; canvas.height = th;
    }
    canvasHiDpiScale = tw / W;
    mainCtx.imageSmoothingEnabled = true;
    mainCtx.imageSmoothingQuality = 'medium';
  }
  mainCtx.setTransform(canvasHiDpiScale, 0, 0, canvasHiDpiScale, 0, 0);
}

function loop(now) {
  syncHiDPICanvas();
  frame(now);
  requestAnimationFrame(loop);
}

