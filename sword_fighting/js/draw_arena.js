// Selectable historical arena maps (Colosseum, Pillaged Village, Naval Battle)
// with cached static layers + lightweight animated background action.
const ARENA_MAPS = [
  { id: 'colosseum', title: 'COLOSSEUM',        desc: 'Roaring spectators & sun-baked arena sand' },
  { id: 'village',   title: 'PILLAGED VILLAGE', desc: 'Burning homes, ruined fortress wall & smoke-filled sky' },
  { id: 'boat',      title: 'NAVAL BATTLE',     desc: 'Deck duel amid clashing war galleys' }
];
let currentMap = 'colosseum';
let mapCarouselTarget = 0, mapCarouselVisual = 0;
const mapStaticCache = {};

function ensureMapStatic(mapId) {
  if (mapStaticCache[mapId]) return mapStaticCache[mapId];
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { alpha: false });

  if (mapId === 'colosseum') {
    // 1) COLOSSEUM — 3D curved amphitheater tiers, colonnade depth & sun-baked sand
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#1d63b8'); sky.addColorStop(0.55, '#4ea3e0'); sky.addColorStop(1, '#ffbe76');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    const sun = g.createRadialGradient(480, 110, 14, 480, 110, 185);
    sun.addColorStop(0, 'rgba(255, 248, 200, 0.96)'); sun.addColorStop(1, 'rgba(255, 190, 95, 0)');
    g.fillStyle = sun; g.beginPath(); g.arc(480, 110, 185, 0, Math.PI * 2); g.fill();

    // 3D curved elliptical amphitheater tiers (higher at sides, sweeping down at center).
    const drawTier = (ySide, yMid, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, ySide); g.quadraticCurveTo(W / 2, yMid, W, ySide);
      g.lineTo(W, GROUND); g.lineTo(0, GROUND); g.closePath(); g.fill();
    };
    drawTier(148, 210, '#d4a674');
    drawTier(228, 278, '#b58454');
    drawTier(308, 344, '#8f6239');
    drawTier(376, 398, '#694626');

    // Stepped stone seating risers & radial aisle stairways for real 3D amphitheater depth!
    g.strokeStyle = 'rgba(42, 24, 10, 0.35)'; g.lineWidth = 2;
    g.beginPath();
    for (let s = 0; s < 10; s++) {
      const yS = 166 + s * 21, yM = 224 + s * 17;
      g.moveTo(0, yS); g.quadraticCurveTo(W / 2, yM, W, yS);
    }
    // Radial aisle stairways converging toward the arena.
    for (let a = 1; a <= 7; a++) {
      const ax = (a / 8) * W;
      g.moveTo(ax, 175); g.lineTo(W / 2 + (ax - W / 2) * 0.88, 392);
    }
    g.stroke();

    // Perspective-foreshortened arches with dark inner vault depth & stone rim.
    for (let i = 0; i < 15; i++) {
      const u = (i + 0.5) / 15;
      const ax = u * W;
      const dist = Math.abs(u - 0.5) * 2;
      const aw = 24 - dist * 10;
      const curveY = (1 - dist * dist);
      const y1 = 186 + curveY * 44;
      [y1].forEach(ay => {
        g.fillStyle = '#26190e';
        g.beginPath();
        g.arc(ax, ay, aw * 0.5, Math.PI, 0);
        g.lineTo(ax + aw * 0.5, ay + 34); g.lineTo(ax - aw * 0.5, ay + 34);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255, 224, 178, 0.28)'; g.lineWidth = 1.5; g.stroke();
      });
    }

    // Imperial Royal Box (Pulvinar) at center with purple & gold canopy.
    g.fillStyle = '#6c3483';
    g.fillRect(428, 344, 104, 48);
    g.fillStyle = '#8e44ad';
    g.beginPath(); g.moveTo(418, 344); g.lineTo(480, 322); g.lineTo(542, 344); g.closePath(); g.fill();
    g.strokeStyle = '#f4d03f'; g.lineWidth = 2.5; g.strokeRect(428, 344, 104, 48);

    // Curved Roman banners along the inner arena balustrade.
    const banCols = ['#c0392b', '#8e44ad', '#2980b9', '#c0392b', '#d35400'];
    for (let i = 0; i < 5; i++) {
      if (i === 2) continue; // keep royal box center clear
      const bx = 95 + i * 185;
      const dist = Math.abs(bx / W - 0.5) * 2;
      const by = 378 + (1 - dist * dist) * 20;
      g.fillStyle = banCols[i];
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 34, by); g.lineTo(bx + 34, by + 50); g.lineTo(bx + 17, by + 62); g.lineTo(bx, by + 50); g.closePath(); g.fill();
      g.strokeStyle = '#f9d423'; g.lineWidth = 2.2; g.stroke();
    }

    // Curved arena rim wall + cast shadow onto the sand.
    g.strokeStyle = '#e5be90'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(0, 376); g.quadraticCurveTo(W / 2, 398, W, 376); g.stroke();
    const rimShade = g.createLinearGradient(0, GROUND - 24, 0, GROUND + 18);
    rimShade.addColorStop(0, 'rgba(40, 22, 8, 0.45)'); rimShade.addColorStop(1, 'rgba(40, 22, 8, 0)');
    g.fillStyle = rimShade; g.fillRect(0, GROUND - 24, W, 42);

    // Sun-baked golden arena sand floor with radial perspective lines.
    const sand = g.createLinearGradient(0, GROUND, 0, H);
    sand.addColorStop(0, '#eab868'); sand.addColorStop(1, '#a86e28');
    g.fillStyle = sand; g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(130, 78, 24, 0.25)'; g.lineWidth = 2;
    g.beginPath();
    for (let x = -120; x <= W + 120; x += 120) {
      g.moveTo(W / 2 + (x - W / 2) * 0.72, GROUND);
      g.lineTo(x, H);
    }
    g.stroke();
  } else if (mapId === 'village') {
    // 2) PILLAGED VILLAGE — Smoke & fire sky, destroyed castle wall, temple, houses, paths & barrels
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#22090d'); sky.addColorStop(0.45, '#6e1918'); sky.addColorStop(0.8, '#c9461d'); sky.addColorStop(1, '#f08a24');
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);
    // Fiery horizon glow.
    const fg = g.createRadialGradient(480, 380, 40, 480, 380, 460);
    fg.addColorStop(0, 'rgba(255, 195, 77, 0.45)'); fg.addColorStop(1, 'rgba(180, 40, 10, 0)');
    g.fillStyle = fg; g.fillRect(0, 120, W, GROUND - 120);

    // Destroyed castle wall in the far background with collapsed breaches & rubble!
    g.fillStyle = '#2d242c';
    g.fillRect(0, 240, 190, GROUND - 240);
    g.fillRect(245, 275, 175, GROUND - 275);
    g.fillRect(520, 255, 195, GROUND - 255);
    g.fillRect(775, 230, 185, GROUND - 230);
    // Jagged broken crenellations & shattered tower.
    g.beginPath();
    g.moveTo(190, 240); g.lineTo(220, 295); g.lineTo(245, 275); g.lineTo(245, GROUND); g.lineTo(190, GROUND); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(420, 275); g.lineTo(455, 340); g.lineTo(495, 325); g.lineTo(520, 255); g.lineTo(520, GROUND); g.lineTo(420, GROUND); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(715, 255); g.lineTo(745, 310); g.lineTo(775, 230); g.lineTo(775, GROUND); g.lineTo(715, GROUND); g.closePath(); g.fill();
    // Fallen stone rubble mounds at wall breaches.
    g.fillStyle = '#1e171e';
    [[215, 420], [468, 415], [742, 418]].forEach(([rx, ry]) => {
      g.beginPath(); g.arc(rx, ry, 28, Math.PI, 0); g.fill();
    });

    // Curved S-bend dirt & cobblestone village road in front of the houses & temple!
    g.fillStyle = '#3b281a';
    g.fillRect(0, 418, W, GROUND - 418);
    g.fillStyle = '#6b4c30';
    g.beginPath();
    g.moveTo(0, GROUND - 4);
    g.bezierCurveTo(220, 434, 380, 422, 540, 436);
    g.bezierCurveTo(700, 450, 820, 428, W, 438);
    g.lineTo(W, GROUND);
    g.lineTo(0, GROUND);
    g.closePath(); g.fill();

    // Grand Sacred Temple (right-center) sitting cleanly behind the road (y=318..422)!
    g.fillStyle = '#6b5e62';
    g.fillRect(584, 390, 156, 32); // temple stone base & steps ending above the road
    g.fillStyle = '#85777b';
    g.fillRect(592, 322, 140, 68);
    g.fillStyle = '#4a3f43';
    g.beginPath(); g.moveTo(576, 322); g.lineTo(662, 274); g.lineTo(748, 322); g.closePath(); g.fill();
    g.strokeStyle = '#d4ac0d'; g.lineWidth = 2.2; g.stroke();
    // Glowing sun-god emblem on temple pediment.
    g.fillStyle = '#f4d03f';
    g.beginPath(); g.arc(662, 302, 9, 0, Math.PI * 2); g.fill();
    // Fluted temple columns.
    g.fillStyle = '#a8999d';
    [602, 628, 686, 712].forEach(px => g.fillRect(px, 324, 10, 66));
    // Sacred golden altar & glowing brazier inside the temple!
    g.fillStyle = '#2b1d20'; g.fillRect(642, 342, 40, 48);
    g.fillStyle = '#f39c12'; g.fillRect(654, 370, 16, 20);
    g.fillStyle = '#ffe066';
    g.beginPath(); g.arc(662, 364, 8, 0, Math.PI * 2); g.fill();

    // Background & foreground medieval houses (sitting above the road so peasants never run through them!).
    const drawHouse = (hx, hy, hw, hh, big, bg) => {
      g.fillStyle = bg ? '#362419' : '#4a3222'; g.fillRect(hx, hy, hw, hh);
      g.strokeStyle = '#21140c'; g.lineWidth = bg ? 2 : 3;
      g.strokeRect(hx, hy, hw, hh);
      if (big) {
        g.beginPath(); g.moveTo(hx, hy + hh * 0.48); g.lineTo(hx + hw, hy + hh * 0.48); g.stroke();
      }
      g.fillStyle = bg ? '#21130d' : '#2c1b12';
      g.beginPath(); g.moveTo(hx - 8, hy); g.lineTo(hx + hw / 2, hy - (big ? 36 : 22)); g.lineTo(hx + hw + 8, hy); g.closePath(); g.fill();
      g.fillStyle = '#ffab00';
      g.fillRect(hx + hw * 0.22, hy + hh * 0.2, bg ? 8 : 13, bg ? 10 : 15);
      if (big) g.fillRect(hx + hw * 0.6, hy + hh * 0.2, bg ? 8 : 13, bg ? 10 : 15);
    };
    // Extra distant background houses nestled in front of the ruined castle wall.
    drawHouse(115, 344, 54, 42, false, true);
    drawHouse(308, 340, 58, 46, false, true);
    drawHouse(438, 332, 68, 54, true, true);
    drawHouse(518, 342, 56, 44, false, true);
    drawHouse(742, 340, 52, 46, false, true);
    // Foreground large & small houses ending at y=420 (behind the village road!).
    drawHouse(175, 298, 118, 122, true, false);   // large house left
    drawHouse(765, 294, 122, 126, true, false);   // large house right
    drawHouse(26, 352, 78, 68, false, false);     // small house far left
    drawHouse(355, 356, 74, 64, false, false);    // small house mid-left
    drawHouse(902, 358, 52, 62, false, false);    // small house far right

    // Charred wooden barrels along the edge of the village road.
    const drawVBarrel = (bx, by) => {
      g.fillStyle = '#75441d';
      g.beginPath(); g.ellipse(bx, by - 14, 11, 15, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2b190d'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = '#566573'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(bx - 10, by - 19); g.lineTo(bx + 10, by - 19); g.moveTo(bx - 10, by - 9); g.lineTo(bx + 10, by - 9); g.stroke();
    };
    drawVBarrel(132, 424); drawVBarrel(154, 424);
    drawVBarrel(558, 424); drawVBarrel(746, 424);

    // Scorched dirt & cobblestone village path ground.
    const vfl = g.createLinearGradient(0, GROUND, 0, H);
    vfl.addColorStop(0, '#5c432d'); vfl.addColorStop(1, '#261a10');
    g.fillStyle = vfl; g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = 'rgba(255, 160, 60, 0.14)'; g.fillRect(0, GROUND, W, 6);
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= W; x += 64) { g.moveTo(x, GROUND); g.lineTo(x - 16, H); }
    g.moveTo(0, GROUND + 36); g.lineTo(W, GROUND + 36);
    g.stroke();
  } else {
    // 3) NAVAL BATTLE — Full galleon deck with crow's nest, sails, ratlines, barrels & helm
    const sky = g.createLinearGradient(0, 0, 0, 365);
    sky.addColorStop(0, '#1155a6'); sky.addColorStop(0.6, '#3895d3'); sky.addColorStop(1, '#9ce3ff');
    g.fillStyle = sky; g.fillRect(0, 0, W, 365);
    const sun = g.createRadialGradient(480, 330, 10, 480, 330, 170);
    sun.addColorStop(0, 'rgba(255, 244, 179, 0.85)'); sun.addColorStop(1, 'rgba(255, 210, 120, 0)');
    g.fillStyle = sun; g.beginPath(); g.arc(480, 330, 170, 0, Math.PI * 2); g.fill();
    // Deep turquoise-to-cobalt ocean backdrop.
    const sea = g.createLinearGradient(0, 365, 0, GROUND);
    sea.addColorStop(0, '#1a8fb8'); sea.addColorStop(1, '#0d4b7a');
    g.fillStyle = sea; g.fillRect(0, 365, W, GROUND - 365);

    // Foreground ship mainmasts, yardarms, furled sails & crow's nests!
    [96, 864].forEach((mx, idx) => {
      g.fillStyle = '#5c3419';
      g.fillRect(mx - 8, 36, 16, GROUND - 36);
      // Horizontal yardarm & billowing furled canvas sail.
      g.fillRect(mx - 64, 128, 128, 8);
      g.fillStyle = '#f5efe6';
      g.beginPath();
      g.moveTo(mx - 58, 134); g.quadraticCurveTo(mx - 28, 154, mx, 136);
      g.quadraticCurveTo(mx + 28, 154, mx + 58, 134); g.closePath(); g.fill();
      g.strokeStyle = '#d5c8b8'; g.lineWidth = 1.5; g.stroke();
      // Crow's nest lookout basket near top of mast!
      g.fillStyle = '#6e3f1f';
      g.beginPath();
      g.moveTo(mx - 22, 82); g.lineTo(mx + 22, 82); g.lineTo(mx + 16, 102); g.lineTo(mx - 16, 102);
      g.closePath(); g.fill();
      g.strokeStyle = '#3a1f0e'; g.lineWidth = 2; g.stroke();
      // Rope ratlines (rigging ladders) descending to the gunwale.
      g.strokeStyle = 'rgba(245, 222, 185, 0.58)'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(mx, 102); g.lineTo(mx - 68, GROUND - 36);
      g.moveTo(mx, 102); g.lineTo(mx + 68, GROUND - 36);
      for (let ry = 175; ry < GROUND - 45; ry += 32) {
        const spread = ((ry - 102) / (GROUND - 138)) * 68;
        g.moveTo(mx - spread, ry); g.lineTo(mx + spread, ry);
      }
      g.stroke();
      // Bright naval pennants flying from mastheads.
      g.fillStyle = idx === 0 ? '#e74c3c' : '#f4d03f';
      g.beginPath();
      if (idx === 0) { g.moveTo(mx + 8, 42); g.lineTo(mx + 64, 54); g.lineTo(mx + 8, 66); }
      else { g.moveTo(mx - 8, 42); g.lineTo(mx - 64, 54); g.lineTo(mx - 8, 66); }
      g.closePath(); g.fill();
    });

    // Raised bow forecastle (left) & stern quarterdeck (right) with curved 3D gunwales!
    g.fillStyle = '#5c3419';
    g.fillRect(0, GROUND - 66, 138, 66);
    g.fillRect(822, GROUND - 66, 138, 66);
    g.fillStyle = '#784523';
    g.fillRect(0, GROUND - 72, 142, 8);
    g.fillRect(818, GROUND - 72, 142, 8);
    // Sloped curved ship railing dipping gracefully across the waist deck.
    g.fillStyle = '#4a2914';
    g.beginPath();
    g.moveTo(136, GROUND - 64); g.quadraticCurveTo(W / 2, GROUND - 24, 824, GROUND - 64);
    g.lineTo(824, GROUND); g.lineTo(136, GROUND); g.closePath(); g.fill();
    g.strokeStyle = '#8d5524'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(136, GROUND - 64); g.quadraticCurveTo(W / 2, GROUND - 24, 824, GROUND - 64); g.stroke();
    g.fillStyle = '#6e3f1f';
    for (let x = 160; x < 810; x += 48) {
      const u = (x - 136) / (824 - 136);
      const ry = GROUND - 64 + 4 * u * (1 - u) * 40;
      g.fillRect(x, ry, 7, GROUND - ry);
    }
    // Brass stern lantern on quarterdeck.
    g.fillStyle = '#f4d03f'; g.fillRect(928, GROUND - 92, 10, 14);
    g.fillStyle = '#3e2723'; g.fillRect(931, GROUND - 78, 4, 10);

    // Ship deck props: cannons on carriages, cannonballs, cargo hatch, barrels, crates & helm!
    const drawBarrel = (bx, by) => {
      g.fillStyle = '#8d5524';
      g.beginPath(); g.ellipse(bx, by - 16, 13, 17, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#3e2723'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = '#566573'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(bx - 12, by - 22); g.lineTo(bx + 12, by - 22); g.moveTo(bx - 12, by - 10); g.lineTo(bx + 12, by - 10); g.stroke();
    };
    drawBarrel(44, GROUND - 66); drawBarrel(72, GROUND - 66);
    drawBarrel(166, GROUND); drawBarrel(794, GROUND);
    drawBarrel(902, GROUND - 66);
    // Wooden cargo hatch grate in center deck.
    g.fillStyle = '#3e2211'; g.fillRect(425, GROUND - 8, 110, 8);
    // Two naval cannons on wheeled oak carriages + cannonball stacks.
    [[260, 1], [700, -1]].forEach(([cx, dir]) => {
      g.fillStyle = '#2c3e50';
      g.fillRect(cx - 14, GROUND - 22, 28, 11);
      g.fillStyle = '#5c3419'; g.fillRect(cx - 10, GROUND - 13, 20, 9);
      g.fillStyle = '#1c2833';
      g.beginPath(); g.arc(cx - 6, GROUND - 4, 4.5, 0, Math.PI * 2); g.arc(cx + 6, GROUND - 4, 4.5, 0, Math.PI * 2); g.fill();
      // Stacked cannonballs beside cannon.
      g.fillStyle = '#1c2833';
      g.beginPath(); g.arc(cx + dir * 22, GROUND - 3, 3.5, 0, Math.PI * 2); g.arc(cx + dir * 29, GROUND - 3, 3.5, 0, Math.PI * 2); g.arc(cx + dir * 25.5, GROUND - 8, 3.5, 0, Math.PI * 2); g.fill();
    });
    // Coiled rope & wooden crate.
    g.fillStyle = '#a06834'; g.fillRect(194, GROUND - 24, 26, 24);
    g.strokeStyle = '#4e342e'; g.lineWidth = 2; g.strokeRect(194, GROUND - 24, 26, 24);
    g.strokeStyle = '#d7b899'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(755, GROUND - 4, 14, 4.5, 0, 0, Math.PI * 2); g.stroke();
    // Ship's wooden helm wheel on the raised quarterdeck (right).
    g.strokeStyle = '#5c3419'; g.lineWidth = 3.5;
    g.beginPath(); g.arc(845, GROUND - 90, 16, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      g.beginPath(); g.moveTo(845, GROUND - 90); g.lineTo(845 + Math.cos(ang) * 20, GROUND - 90 + Math.sin(ang) * 20); g.stroke();
    }

    // Rich sunlit timber ship deck floor with perspective plank seams.
    const deck = g.createLinearGradient(0, GROUND, 0, H);
    deck.addColorStop(0, '#a36032'); deck.addColorStop(1, '#572c12');
    g.fillStyle = deck; g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = '#c47d48'; g.fillRect(0, GROUND, W, 8);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2;
    g.beginPath();
    for (let x = -60; x <= W + 60; x += 68) {
      g.moveTo(W / 2 + (x - W / 2) * 0.84, GROUND);
      g.lineTo(x, H);
    }
    g.moveTo(0, GROUND + 26); g.lineTo(W, GROUND + 26);
    g.moveTo(0, GROUND + 54); g.lineTo(W, GROUND + 54);
    g.stroke();
  }

  mapStaticCache[mapId] = c;
  return c;
}

function drawMiniKnightDuel(g, cx, baseY, t, phase) {
  const clash = Math.sin(t * 5.2 + phase);
  const swing = Math.sin(t * 10.4 + phase);
  const sep = 14 + Math.abs(clash) * 8;
  // Left mini-knight (blue)
  const lx = cx - sep * 0.5, rx = cx + sep * 0.5;
  g.fillStyle = '#2980b9';
  g.fillRect(lx - 4, baseY - 18, 8, 12);
  g.fillStyle = '#bdc3c7';
  g.beginPath(); g.arc(lx, baseY - 21, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ecf0f1'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(lx + 3, baseY - 14); g.lineTo(lx + 11 + swing * 4, baseY - 20 + clash * 5); g.stroke();
  // Right mini-knight (red)
  g.fillStyle = '#c0392b';
  g.fillRect(rx - 4, baseY - 18, 8, 12);
  g.fillStyle = '#bdc3c7';
  g.beginPath(); g.arc(rx, baseY - 21, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ecf0f1'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(rx - 3, baseY - 14); g.lineTo(rx - 11 - swing * 4, baseY - 20 - clash * 5); g.stroke();
  // Sword clash sparks when blades meet!
  if (Math.abs(clash) < 0.28) {
    g.fillStyle = '#ffe066';
    g.beginPath(); g.arc(cx, baseY - 19, 3.5, 0, Math.PI * 2); g.fill();
  }
}

// Precomputed Colosseum crowd & hoisted dynamic arena tables (zero per-frame allocs).
const COLOSSEUM_CROWD = (() => {
  const colors = ['#e74c3c', '#f4d03f', '#3498db', '#ecf0f1', '#e67e22', '#9b59b6'];
  const tierSide  = [164, 214, 272, 340];
  const tierMid   = [222, 264, 312, 366];
  const tierScale = [0.68, 0.86, 1.06, 1.28];
  const out = [];
  for (let tier = 0; tier < 4; tier++) {
    const baseSc = tierScale[tier];
    for (let i = 0; i < 32; i++) {
      const h1 = Math.sin(i * 12.9898 + tier * 78.233) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 39.346 + tier * 11.135) * 24634.6345;
      const r2 = h2 - Math.floor(h2);
      const px = 14 + i * 30 + (tier % 2) * 13 + (r1 - 0.5) * 14;
      if (tier === 3 && px > 420 && px < 540) continue;
      const u = Math.max(0, Math.min(1, px / W));
      const curveY = tierSide[tier] + 2 * u * (1 - u) * (tierMid[tier] - tierSide[tier]);
      const sc = baseSc * (0.9 + r2 * 0.22);
      out.push({
        px,
        basePy: curveY + (r2 - 0.5) * 8,
        sc,
        col: colors[(i + tier * 2) % colors.length],
        freq: 3.8 + (i % 3) * 0.7,
        jumpPhase: i * 0.8 + tier * 1.1,
        wavePhase: i * 1.3 + tier
      });
    }
  }
  return out;
})();
const SMOKE_VILLAGE_COLS = Array.from({ length: 16 }, (_, i) => 'rgba(38, 32, 36, ' + ((1 - i / 15) * 0.48).toFixed(3) + ')');
const SMOKE_BOAT_COLS    = Array.from({ length: 16 }, (_, i) => 'rgba(35, 35, 40, ' + ((1 - i / 15) * 0.50).toFixed(3) + ')');
const VILLAGE_FIRES = [
  [66, 344, 1.0], [234, 282, 1.4], [392, 348, 0.9],
  [664, 294, 1.15], [826, 276, 1.45], [926, 352, 0.85]
];
const VILLAGE_PRAYERS = [608, 636, 706];
const VILLAGE_CHASE = [[0, 0.0], [1, 0.52]];
const BOAT_SHIPS = [
  { x: 265, y: 386, phase: 0.4, sailCol: '#c0392b', burning: false },
  { x: 485, y: 392, phase: 1.3, sailCol: '#4a235a', burning: true },
  { x: 695, y: 384, phase: 2.1, sailCol: '#2980b9', burning: false }
];

function drawMapDynamic(mapId, g, t) {
  // Subtle drifting sky clouds across all outdoor maps.
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const x = ((t * 10 * (i % 2 + 1) + i * 260) % (W + 240)) - 120;
    const y = 44 + i * 26;
    g.moveTo(x + 42, y); g.ellipse(x, y, 42, 11, 0, 0, Math.PI * 2);
  }
  g.fill();

  if (mapId === 'colosseum') {
    const jumpBoost = 4.5 + crowdExcite * 4.5;
    const waveSpeed = 9.5 + crowdExcite * 7.0;
    const waveAmp = 2.8 + crowdExcite * 2.2;
    for (let k = 0; k < COLOSSEUM_CROWD.length; k++) {
      const sp = COLOSSEUM_CROWD[k];
      const sc = sp.sc, px = sp.px;
      const py = sp.basePy - Math.abs(Math.sin(t * sp.freq + sp.jumpPhase)) * jumpBoost * sc;
      g.fillStyle = sp.col;
      g.fillRect(px - 3.5 * sc, py - 11 * sc, 7 * sc, 11 * sc);
      g.fillStyle = '#f5cba7';
      g.beginPath(); g.arc(px, py - 13.5 * sc, 3 * sc, 0, Math.PI * 2); g.fill();
      const wave = Math.sin(t * waveSpeed + sp.wavePhase) * waveAmp * sc;
      g.strokeStyle = '#f5cba7'; g.lineWidth = 1.8 * sc;
      g.beginPath();
      g.moveTo(px - 3 * sc, py - 9 * sc); g.lineTo(px - 6.5 * sc, py - 16 * sc + wave);
      g.moveTo(px + 3 * sc, py - 9 * sc); g.lineTo(px + 6.5 * sc, py - 16 * sc - wave);
      g.stroke();
    }
    g.fillStyle = 'rgba(248, 224, 170, 0.34)';
    for (let c = 0; c < 6; c++) {
      const sx = ((t * (28 + (c % 3) * 14) + c * 190) % (W + 160)) - 80;
      const sy = GROUND + 4 + (c % 3) * 9 + Math.sin(t * 2.5 + c) * 2;
      g.beginPath();
      g.ellipse(sx, sy, 22, 6, 0, 0, Math.PI * 2);
      g.ellipse(sx - 14, sy + 2, 14, 4.5, 0, 0, Math.PI * 2);
      g.ellipse(sx + 15, sy + 1.5, 13, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (mapId === 'village') {
    for (let i = 0; i < VILLAGE_FIRES.length; i++) {
      const fx = VILLAGE_FIRES[i][0], fy = VILLAGE_FIRES[i][1], sc = VILLAGE_FIRES[i][2];
      const flick = Math.sin(t * 14 + i * 1.9) * 5 * sc;
      for (let s = 0; s < 4; s++) {
        const prog = ((t * 0.35 + s * 0.25 + i * 0.17) % 1);
        g.fillStyle = SMOKE_VILLAGE_COLS[Math.min(15, (prog * 15) | 0)];
        g.beginPath();
        g.arc(fx + Math.sin(t * 1.8 + s + i) * 14, fy - 24 - prog * 190, (12 + prog * 28) * sc, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ff5722';
      g.beginPath(); g.ellipse(fx, fy, (16 + flick * 0.4) * sc, (26 + flick) * sc, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffca28';
      g.beginPath(); g.ellipse(fx, fy + 4, 8 * sc, (15 + flick * 0.5) * sc, 0, 0, Math.PI * 2); g.fill();
    }
    // Floating glowing embers batched into one fill().
    g.fillStyle = 'rgba(255, 200, 80, 0.85)';
    g.beginPath();
    for (let e = 0; e < 18; e++) {
      const ex = (e * 57 + Math.sin(t * 1.9 + e) * 28) % W;
      const ey = GROUND - 20 - ((t * (38 + (e % 4) * 12) + e * 61) % 390);
      const r = (e % 2) + 1.5;
      g.moveTo(ex + r, ey); g.arc(ex, ey, r, 0, Math.PI * 2);
    }
    g.fill();
    for (let idx = 0; idx < VILLAGE_PRAYERS.length; idx++) {
      const vx = VILLAGE_PRAYERS[idx];
      const bow = Math.sin(t * 2.8 + idx * 1.3) * 2.5;
      g.fillStyle = idx === 1 ? '#d4ac0d' : '#aed6f1';
      g.fillRect(vx - 3.5, 384, 7, 10);
      g.fillStyle = '#f5cba7';
      g.beginPath(); g.arc(vx + 2, 382 + bow, 3.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f5cba7'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(vx + 2, 386 + bow); g.lineTo(vx + 8, 381 + bow); g.stroke();
    }
    for (let c = 0; c < VILLAGE_CHASE.length; c++) {
      const ci = VILLAGE_CHASE[c][0], offset = VILLAGE_CHASE[c][1];
      const prog = ((t * 0.22 + offset) % 1);
      const px = 80 + prog * 740;
      const py = 452 - Math.sin(prog * Math.PI * 2) * 5;
      const rx = px - 36, ry = py + 1;
      const flail = Math.sin(t * 14 + ci) * 4;
      g.fillStyle = ci === 0 ? '#a9dfbf' : '#f9e79f';
      g.fillRect(px - 3.5, py - 15, 7, 11);
      g.fillStyle = '#f5cba7';
      g.beginPath(); g.arc(px, py - 18, 3.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f5cba7'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px + 2, py - 12); g.lineTo(px + 9, py - 18 + flail);
      g.moveTo(px - 2, py - 12); g.lineTo(px - 7, py - 17 - flail);
      g.stroke();
      const slash = Math.sin(t * 11 + ci);
      g.fillStyle = '#c0392b';
      g.fillRect(rx - 4, ry - 17, 8, 12);
      g.fillStyle = '#7f8c8d';
      g.beginPath(); g.arc(rx, ry - 20, 3.8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ecf0f1'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(rx + 3, ry - 13); g.lineTo(rx + 14, ry - 18 + slash * 6); g.stroke();
    }
  } else {
    g.strokeStyle = 'rgba(174, 226, 255, 0.32)'; g.lineWidth = 2;
    g.beginPath();
    for (let row = 0; row < 2; row++) {
      const wy = 372 + row * 12;
      const off = ((t * (18 + row * 6)) % 90);
      for (let x = -90 + off; x < W; x += 90) {
        g.moveTo(x, wy); g.quadraticCurveTo(x + 22, wy - 4, x + 45, wy);
      }
    }
    g.stroke();

    for (let idx = 0; idx < BOAT_SHIPS.length; idx++) {
      const s = BOAT_SHIPS[idx];
      const bobY = Math.sin(t * 2.2 + s.phase) * 4;
      const tilt = (s.burning ? 0.14 : 0) + Math.sin(t * 1.8 + s.phase) * 0.045;
      g.save();
      g.translate(s.x, s.y + bobY);
      g.rotate(tilt);
      g.fillStyle = '#3e2211'; g.fillRect(-3, -78, 6, 76);
      g.fillStyle = s.sailCol;
      g.beginPath(); g.moveTo(-26, -72); g.quadraticCurveTo(0, -64, 26, -72);
      g.lineTo(24, -36); g.quadraticCurveTo(0, -30, -24, -36); g.closePath(); g.fill();
      g.fillStyle = '#5c3419';
      g.beginPath();
      g.moveTo(-58, -10); g.lineTo(58, -10); g.lineTo(44, 12); g.lineTo(-44, 12);
      g.closePath(); g.fill();
      g.fillStyle = '#3a1f0e'; g.fillRect(-62, -13, 124, 4);
      if (s.burning) {
        for (let sm = 0; sm < 3; sm++) {
          const prog = ((t * 0.4 + sm * 0.33) % 1);
          g.fillStyle = SMOKE_BOAT_COLS[Math.min(15, (prog * 15) | 0)];
          g.beginPath(); g.arc(-10 + Math.sin(t * 2 + sm) * 10, -30 - prog * 95, 9 + prog * 16, 0, Math.PI * 2); g.fill();
        }
        const flick = Math.sin(t * 14) * 3;
        g.fillStyle = '#ff5722'; g.beginPath(); g.ellipse(-8, -22, 14 + flick * 0.4, 20 + flick, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffca28'; g.beginPath(); g.ellipse(-8, -18, 7, 11 + flick * 0.4, 0, 0, Math.PI * 2); g.fill();
      } else {
        drawMiniKnightDuel(g, 0, -13, t, s.phase);
      }
      g.restore();
    }
  }
}

function drawBackground() {
  ctx.drawImage(ensureMapStatic(currentMap), 0, 0);
  drawMapDynamic(currentMap, ctx, time);
}

function drawSetupHint() {
  ctx.save();
  ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center';
  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 3);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
  ctx.strokeText('PICK YOUR WEAPONS', W / 2, 92);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('PICK YOUR WEAPONS', W / 2, 92);
  ctx.restore();
}

const FONT_CACHE = {};
function getFont(size) {
  let f = FONT_CACHE[size];
  if (!f) { f = 'bold ' + size + 'px Arial'; FONT_CACHE[size] = f; }
  return f;
}

// Top-left (blue) & top-right (red) 45-degree angled HP bars flush against the edges.
const CORNER_HP = { padX: 0, padY: 0, w: 392, h: 46 };
let cornerBlueGrad = null, cornerRedGrad = null, cornerStamGrad = null;
function ensureCornerGrads() {
  if (cornerBlueGrad) return;
  const y0 = CORNER_HP.padY, y1 = y0 + CORNER_HP.h;
  cornerBlueGrad = ctx.createLinearGradient(0, y0, 0, y1);
  cornerBlueGrad.addColorStop(0, '#26588c');
  cornerBlueGrad.addColorStop(1, '#0d2240');
  cornerRedGrad = ctx.createLinearGradient(0, y0, 0, y1);
  cornerRedGrad.addColorStop(0, '#9c2a24');
  cornerRedGrad.addColorStop(1, '#4d0f0c');
  const sy0 = y1 + 13, sy1 = sy0 + 22;
  cornerStamGrad = ctx.createLinearGradient(0, sy0, 0, sy1);
  cornerStamGrad.addColorStop(0, '#f5d04c');
  cornerStamGrad.addColorStop(1, '#b87a0e');
}

function traceCornerBar(side, y, w, h, slant, fillFrac) {
  const fw = w * fillFrac;
  const fs = Math.min(slant, fw);
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(0, y);
    ctx.lineTo(fw, y);
    ctx.lineTo(Math.max(0, fw - fs), y + h);
    ctx.lineTo(0, y + h);
  } else {
    ctx.moveTo(W, y);
    ctx.lineTo(W - fw, y);
    ctx.lineTo(W - Math.max(0, fw - fs), y + h);
    ctx.lineTo(W, y + h);
  }
  ctx.closePath();
}

function drawCornerHPBar(f, side) {
  ensureCornerGrads();
  const y = CORNER_HP.padY, h = CORNER_HP.h, w = CORNER_HP.w;
  const slant = h;   // dx === dy => exact 45-degree slanted edge
  const frac = clamp(f.hp / f.maxHp, 0, 1);
  const label = netOnline() ? netSideName(side === 'left' ? 'blue' : 'red').toUpperCase()
    : side === 'left'
    ? (gameMode === '2p' ? 'P1 BLUE' : 'YOU')
    : (gameMode === '2p' ? 'P2 RED' : 'ENEMY · ' + getDiff().label.toUpperCase());
  const ceilHp = Math.ceil(f.hp);
  if (f._hpVal !== ceilHp || f._hpMax !== f.maxHp) {
    f._hpVal = ceilHp; f._hpMax = f.maxHp;
    f._hpStr = ceilHp + ' / ' + f.maxHp + ' HP';
  }
  const hpText = f._hpStr;

  ctx.save();
  // Deep dark obsidian backing frame flush against the corner.
  traceCornerBar(side, y, w, h, slant, 1);
  ctx.fillStyle = 'rgba(5, 7, 13, 0.94)';
  ctx.fill();

  // Darker Blue / Crimson HP fill with matching 45° inner edge.
  if (frac > 0) {
    traceCornerBar(side, y, w, h, slant, frac);
    ctx.fillStyle = side === 'left' ? cornerBlueGrad : cornerRedGrad;
    ctx.fill();
    // Subtle top bevel sheen.
    const glossH = h * 0.32;
    const fw = w * frac;
    const fs = Math.min(glossH, fw);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    if (side === 'left') {
      ctx.moveTo(0, y);
      ctx.lineTo(fw, y);
      ctx.lineTo(Math.max(0, fw - fs), y + glossH);
      ctx.lineTo(0, y + glossH);
    } else {
      ctx.moveTo(W, y);
      ctx.lineTo(W - fw, y);
      ctx.lineTo(W - Math.max(0, fw - fs), y + glossH);
      ctx.lineTo(W, y + glossH);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Gilded medieval trim along the bottom & 45° slanted edge.
  ctx.strokeStyle = 'rgba(244, 208, 63, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(0, y + h);
    ctx.lineTo(w - slant, y + h);
    ctx.lineTo(w, y);
  } else {
    ctx.moveTo(W, y + h);
    ctx.lineTo(W - w + slant, y + h);
    ctx.lineTo(W - w, y);
  }
  ctx.stroke();

  // Corner brass rivet stud.
  ctx.fillStyle = '#f4d03f';
  ctx.beginPath();
  ctx.arc(side === 'left' ? w - slant - 5 : W - w + slant + 5, y + h - 6, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Fighter tag + HP text drawn cleanly INSIDE the angled rectangle.
  ctx.textBaseline = 'middle';
  const ty = y + h / 2 + 1;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3.5;
  ctx.font = getFont(16);
  if (side === 'left') {
    ctx.textAlign = 'left';
    ctx.strokeText(label, 16, ty);
    ctx.fillStyle = '#dcebfa';
    ctx.fillText(label, 16, ty);
    ctx.textAlign = 'right';
    ctx.strokeText(hpText, w - slant - 16, ty);
    ctx.fillStyle = '#fff';
    ctx.fillText(hpText, w - slant - 16, ty);
  } else {
    ctx.textAlign = 'right';
    ctx.strokeText(label, W - 16, ty);
    ctx.fillStyle = '#f8dcd8';
    ctx.fillText(label, W - 16, ty);
    ctx.textAlign = 'left';
    ctx.strokeText(hpText, W - w + slant + 16, ty);
    ctx.fillStyle = '#fff';
    ctx.fillText(hpText, W - w + slant + 16, ty);
  }

  // Cooldown shield & attack stopwatch dock neatly underneath each corner HP bar.
  const icScale = 1.35;
  const sw = HUD_SHIELD_W * icScale, sh = HUD_SHIELD_H * icScale;
  const tw = HUD_TIMER_W * icScale;
  const dockW = 84, dockH = 38;
  const dockX = side === 'left' ? 10 : W - 10 - dockW;
  const dockY = y + h + 5;
  ctx.fillStyle = 'rgba(202, 212, 228, 0.88)';
  ctx.strokeStyle = 'rgba(212, 169, 62, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(dockX, dockY, dockW, dockH, 7) : ctx.rect(dockX, dockY, dockW, dockH);
  ctx.fill(); ctx.stroke();

  const iconY = dockY + (dockH - sh) / 2;
  if (side === 'left') {
    drawShieldWidget(f, dockX + 10, iconY, icScale);
    drawTimerWidget(f, dockX + 10 + sw + 10, iconY, icScale);
  } else {
    drawTimerWidget(f, dockX + 10, iconY, icScale);
    drawShieldWidget(f, dockX + 10 + tw + 10, iconY, icScale);
  }

  // Smooth weapon stamina bar placed cleanly right NEXT TO the shield/timer dock box.
  const stW = 164, stH = 22;
  const stX = side === 'left' ? dockX + dockW + 8 : dockX - 8 - stW;
  const stY = dockY + (dockH - stH) / 2;
  const stVis = f.visStamina !== undefined ? f.visStamina : f.stamina;
  const stFrac = clamp(stVis / f.maxStamina, 0, 1);
  const exhausted = f.stamina < 0;
  ctx.fillStyle = 'rgba(5, 7, 13, 0.90)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(stX, stY, stW, stH, 5) : ctx.rect(stX, stY, stW, stH);
  ctx.fill();
  if (stVis < 0) {
    const negFrac = clamp(-stVis / 100, 0, 1);
    const fw = (stW - 4) * negFrac;
    const fx = side === 'left' ? stX + 2 : stX + stW - 2 - fw;
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(fx, stY + 2, fw, stH - 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(fx, stY + 2, fw, (stH - 4) * 0.35);
  } else if (stFrac > 0) {
    const fw = Math.max(0, (stW - 4) * stFrac);
    const fx = side === 'left' ? stX + 2 : stX + stW - 2 - fw;
    ctx.fillStyle = stFrac < 0.25 ? '#e67e22' : cornerStamGrad;
    ctx.fillRect(fx, stY + 2, fw, stH - 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(fx, stY + 2, fw, (stH - 4) * 0.35);
  }
  ctx.strokeStyle = exhausted ? 'rgba(231, 76, 60, 0.90)' : 'rgba(212, 169, 62, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(stX, stY, stW, stH, 5) : ctx.rect(stX, stY, stW, stH);
  ctx.stroke();

  // 60% stamina threshold marker for Special attack activation.
  const tickX = side === 'left'
    ? stX + 2 + (stW - 4) * SPECIAL_MIN_FRAC
    : stX + stW - 2 - (stW - 4) * SPECIAL_MIN_FRAC;
  ctx.strokeStyle = f.stamina >= f.maxStamina * SPECIAL_MIN_FRAC ? '#fff8dc' : 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(tickX, stY + 2); ctx.lineTo(tickX, stY + stH - 2); ctx.stroke();

  const spReady = !f.special && !f.specialUsed && f.stamina >= f.maxStamina * SPECIAL_MIN_FRAC;
  const spKey = f.isPlayer ? 'E' : (gameMode === '2p' && !net.role ? 'O' : '');
  const rndStam = Math.round(f.stamina);
  const stMode = exhausted ? 1 : f.special ? 2 : (spReady && spKey) ? 3 : 0;
  if (f._stVal !== rndStam || f._stMax !== f.maxStamina || f._stMode !== stMode || f._stKey !== spKey) {
    f._stVal = rndStam; f._stMax = f.maxStamina; f._stMode = stMode; f._stKey = spKey;
    f._stStr = stMode === 1 ? (rndStam + ' / ' + f.maxStamina + ' · SLOW')
      : stMode === 2 ? (rndStam + ' · SPECIAL')
      : stMode === 3 ? (rndStam + ' / ' + f.maxStamina + ' · [' + spKey + ']')
      : (rndStam + ' / ' + f.maxStamina);
  }
  const stText = f._stStr;
  ctx.font = getFont(11);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  ctx.strokeText(stText, stX + stW / 2, stY + stH / 2 + 0.5);
  ctx.fillStyle = exhausted ? '#ff9e98' : '#fff8dc';
  ctx.fillText(stText, stX + stW / 2, stY + stH / 2 + 0.5);
  ctx.restore();
}

