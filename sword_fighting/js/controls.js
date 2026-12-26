/* ---------------- CONTROLS ---------------- */
canvas.addEventListener('pointermove', e => {
  if (gameState === 'map_select') {
    const pt = canvasPointFromEvent(e);
    mapHover = hitTestMapSelect(pt.x, pt.y);
    canvas.style.cursor = mapHover ? 'pointer' : 'default';
    return;
  }
  if (gameState !== 'setup') {
    if (menuHover) { menuHover = null; canvas.style.cursor = 'crosshair'; }
    return;
  }
  const pt = canvasPointFromEvent(e);
  menuHover = hitTestMenu(pt.x, pt.y);
  canvas.style.cursor = menuHover ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => {
  menuHover = null;
  mapHover = null;
  canvas.style.cursor = (gameState === 'setup' || gameState === 'map_select') ? 'default' : 'crosshair';
});
// In setup: click live character slots, difficulty tabs, or START MATCH directly.
// In combat: left-click attacks.
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  ensureAudio();
  if (net.role === 'guest' && net.connected) { netGuestPointer(e); return; }
  if (gameState === 'intro') {
    if (introPhaseTime >= 0.14) advanceIntro();
    return;
  }
  if (gameState === 'map_select') {
    const pt = canvasPointFromEvent(e);
    const hit = hitTestMapSelect(pt.x, pt.y);
    if (!hit) return;
    if (hit.kind === 'map_cycle') {
      const oldMap = currentMap;
      mapCarouselTarget += hit.dir;
      const nextIdx = ((mapCarouselTarget % ARENA_MAPS.length) + ARENA_MAPS.length) % ARENA_MAPS.length;
      currentMap = ARENA_MAPS[nextIdx].id;
      if (oldMap !== currentMap) {
        mapBgFade.from = oldMap; mapBgFade.to = currentMap; mapBgFade.t = 0;
      }
      playMenuTick();
    } else if (hit.kind === 'map_fight') {
      playMenuTick();
      startMatchIntro();
    } else if (hit.kind === 'map_back') {
      playMenuTick();
      closeMapSelect();
    }
    return;
  }
  if (gameState === 'setup') {
    const pt = canvasPointFromEvent(e);
    const hit = hitTestMenu(pt.x, pt.y);
    if (!hit) return;
    if (hit.kind === 'cycle' && hit.side === 'ai' && netOnline()) return;   // online: Red is the friend's
    if (hit.kind === 'flourish') {
      const s = hit.side === 'player' ? 0 : 1;
      menuPreviewSwing[s] = 1;
      menuCardPop[s] = 0.7;
      playSlash();
    } else if (hit.kind === 'cycle') {
      const s = hit.side === 'player' ? 0 : 1;
      carouselTarget[s] += hit.dir;
      const nextIdx = ((carouselTarget[s] % MENU_CHARS.length) + MENU_CHARS.length) % MENU_CHARS.length;
      menuCardPop[s] = 1;
      selectWeapon(hit.side, MENU_CHARS[nextIdx].weapon);
      playMenuTick();
    } else if (hit.kind === 'diff') {
      selectDifficulty(hit.value);
      playMenuTick();
    } else if (hit.kind === 'mode') {
      playMenuTick();
      setGamemodeOpen(true);
    } else if (hit.kind === 'start') {
      playMenuTick();
      openMapSelect();
    }
    return;
  }
  tryPlayerAttack();
});

// Typing a name or room code must not move the fighter.
const isTyping = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');

window.addEventListener('keydown', e => {
  if (isTyping(e)) return;
  if (net.role === 'guest' && net.connected) { netGuestKey(e, true); return; }
  if (gameState === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
    if (!e.repeat && introPhaseTime >= 0.12) advanceIntro();
    e.preventDefault();
    return;
  }
  if (gameState === 'map_select') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      const oldMap = currentMap;
      mapCarouselTarget -= 1;
      const nextIdx = ((mapCarouselTarget % ARENA_MAPS.length) + ARENA_MAPS.length) % ARENA_MAPS.length;
      currentMap = ARENA_MAPS[nextIdx].id;
      if (oldMap !== currentMap) { mapBgFade.from = oldMap; mapBgFade.to = currentMap; mapBgFade.t = 0; }
      playMenuTick(); e.preventDefault();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      const oldMap = currentMap;
      mapCarouselTarget += 1;
      const nextIdx = ((mapCarouselTarget % ARENA_MAPS.length) + ARENA_MAPS.length) % ARENA_MAPS.length;
      currentMap = ARENA_MAPS[nextIdx].id;
      if (oldMap !== currentMap) { mapBgFade.from = oldMap; mapBgFade.to = currentMap; mapBgFade.t = 0; }
      playMenuTick(); e.preventDefault();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      playMenuTick(); startMatchIntro(); e.preventDefault();
    } else if (e.code === 'Escape') {
      playMenuTick(); closeMapSelect(); e.preventDefault();
    }
    return;
  }
  if (gameState === 'over' && !finisher) {
    if (e.code === 'Enter' && !e.repeat) {
      playMenuTick();
      if (net.role === 'guest' && net.connected) netAct('menu');
      else startMatchIntro();
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      playMenuTick();
      if (net.role === 'guest' && net.connected) netAct('menu');
      else backToMenu();
      e.preventDefault();
      return;
    }
    return;
  }
  if (e.code === 'Enter' && gameState === 'setup') {
    playMenuTick();
    openMapSelect();
    e.preventDefault();
    return;
  }
  if (gameMode === '2p' && !net.role) {
    // Blue (P1, left half): A / D / W + F (block) / G (attack)
    if (e.code === 'KeyA') { keys.left = true; e.preventDefault(); ensureAudio(); }
    if (e.code === 'KeyD') { keys.right = true; e.preventDefault(); ensureAudio(); }
    if (e.code === 'KeyW') { if (!e.repeat) jumpBuffer = 0.15; e.preventDefault(); ensureAudio(); }
    if (e.code === 'KeyF' && !e.repeat) { tryFighterBlock(player); e.preventDefault(); }
    if (e.code === 'KeyG' && !e.repeat) { tryFighterAttack(player); e.preventDefault(); }
    if (e.code === 'KeyE' && !e.repeat) { tryFighterSpecial(player); e.preventDefault(); }
    // Red (P2, right half): J / L / I + ; (block) / ' (attack) / O (special)
    if (e.code === 'KeyJ') { p2Keys.left = true; e.preventDefault(); ensureAudio(); }
    if (e.code === 'KeyL') { p2Keys.right = true; e.preventDefault(); ensureAudio(); }
    if (e.code === 'KeyI') { if (!e.repeat) p2JumpBuffer = 0.15; e.preventDefault(); ensureAudio(); }
    if (e.code === 'Semicolon' && !e.repeat) { tryFighterBlock(ai); e.preventDefault(); }
    if (e.code === 'Quote' && !e.repeat) { tryFighterAttack(ai); e.preventDefault(); }
    if (e.code === 'KeyO' && !e.repeat) { tryFighterSpecial(ai); e.preventDefault(); }
    return;
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; e.preventDefault(); ensureAudio(); }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; e.preventDefault(); ensureAudio(); }
  if (e.code === 'Space' || e.code === 'KeyW') {       // jump = W or Space Bar
    if (!e.repeat) jumpBuffer = 0.15;
    e.preventDefault(); ensureAudio();
  }
  if (e.code === 'KeyJ' && !e.repeat) { tryPlayerAttack(); e.preventDefault(); }   // attack
  if (e.code === 'KeyF' && !e.repeat) { tryBlock(); e.preventDefault(); }
  if (e.code === 'KeyE' && !e.repeat) { tryFighterSpecial(player); e.preventDefault(); }
});
window.addEventListener('keyup', e => {
  if (net.role === 'guest' && net.connected) { netGuestKey(e, false); return; }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'KeyJ') p2Keys.left = false;
  if (e.code === 'KeyL') p2Keys.right = false;
});

const settingsWrap = document.getElementById('settingsWrap');
const settingsBtn = document.getElementById('settingsBtn');
function setSettingsOpen(open) {
  settingsWrap.classList.toggle('open', open);
  settingsBtn.setAttribute('aria-expanded', String(open));
}
settingsBtn.addEventListener('click', e => {
  e.stopPropagation();
  ensureAudio();
  setSettingsOpen(!settingsWrap.classList.contains('open'));
});
settingsWrap.addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('click', e => {
  if (settingsWrap.classList.contains('open') && !settingsWrap.contains(e.target)) {
    setSettingsOpen(false);
  }
});

document.getElementById('restartBtn').addEventListener('click', () => {
  ensureAudio();
  setSettingsOpen(false);
  if (net.role === 'guest') return;   // online: the host runs the match
  resetMatch(fighting());        // Restart re-runs the current match setup
});
function backToMenu() {
  resetMatch(false);             // back to the weapon screen
  startMatchBtn.innerHTML = iconHtml('sword') + ' START MATCH';
}
rematchBtn.addEventListener('click', () => {
  ensureAudio();
  setSettingsOpen(false);
  playMenuTick();
  if (net.role === 'guest' && net.connected) { netAct('menu'); return; }
  startMatchIntro();
});
document.getElementById('playAgainBtn').addEventListener('click', () => {
  ensureAudio();
  setSettingsOpen(false);
  playMenuTick();
  if (net.role === 'guest' && net.connected) { netAct('menu'); return; }
  backToMenu();
});
winnerEl.addEventListener('click', e => {
  if (e.target.closest('button')) return;
  ensureAudio();
  playMenuTick();
  const rect = winnerEl.getBoundingClientRect();
  const cx = ((e.clientX - rect.left) / rect.width) * W;
  const cy = ((e.clientY - rect.top) / rect.height) * H;
  const wx = koCam.x + (cx - W * 0.5) / koCam.zoom;
  const wy = koCam.y + (cy - H * 0.5) / koCam.zoom;
  spawnParticles(wx, wy, 20, winnerEl.classList.contains('win') ? PALETTE.gold : PALETTE.flashRed);
});

const soundBtn = document.getElementById('soundBtn');
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  soundBtn.textContent = soundOn ? '🔊 Sound' : '🔇 Muted';
  if (soundOn) ensureAudio();
});

const keybindsModal = document.getElementById('keybindsModal');
const keybindsBtn = document.getElementById('keybindsBtn');
const closeKeybindsBtn = document.getElementById('closeKeybindsBtn');
function setKeybindsOpen(open) {
  keybindsModal.classList.toggle('open', open);
}
keybindsBtn.addEventListener('click', () => {
  setSettingsOpen(false);
  setKeybindsOpen(!keybindsModal.classList.contains('open'));
});
closeKeybindsBtn.addEventListener('click', () => setKeybindsOpen(false));
keybindsModal.addEventListener('click', e => {
  if (e.target === keybindsModal) setKeybindsOpen(false);
});
const gamemodeModal = document.getElementById('gamemodeModal');
const closeGamemodeBtn = document.getElementById('closeGamemodeBtn');
function setGamemodeOpen(open) {
  gamemodeModal.classList.toggle('open', open);
}
function refreshModeButtons() {
  const active = net.role ? 'online' : gameMode;
  document.querySelectorAll('#gamemodeModal .mode-opt').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.mode === active);
  });
}
function selectGamemode(mode) {
  setGamemodeOpen(false);
  if (mode === 'online') { setOnlineOpen(true); return; }
  if (net.role) netLeave();
  gameMode = mode === '2p' ? '2p' : 'ai';
  refreshModeButtons();
}
document.querySelectorAll('#gamemodeModal .mode-opt').forEach(btn => {
  btn.addEventListener('click', () => {
    ensureAudio();
    playMenuTick();
    selectGamemode(btn.dataset.mode);
  });
});
closeGamemodeBtn.addEventListener('click', () => setGamemodeOpen(false));
gamemodeModal.addEventListener('click', e => {
  if (e.target === gamemodeModal) setGamemodeOpen(false);
});

window.addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    if (onlineModal.classList.contains('open')) document.getElementById('closeOnlineBtn').click();
    else if (gamemodeModal.classList.contains('open')) setGamemodeOpen(false);
    else if (keybindsModal.classList.contains('open')) setKeybindsOpen(false);
    else if (settingsWrap.classList.contains('open')) setSettingsOpen(false);
  }
});

/* ---------------- WEAPON SELECTION ---------------- */
const WEAPON_BUTTONS = {
  player: [['pSwordBtn', 'sword'], ['pAxeBtn', 'axe'], ['pDaggerBtn', 'dagger']],
  ai:     [['aSwordBtn', 'sword'], ['aAxeBtn', 'axe'], ['aDaggerBtn', 'dagger']]
};

function applyWeapon(which, weapon) {
  const f = which === 'player' ? player : ai;
  f.weapon = weapon;
  f.attackDuration = WEAPONS[weapon].attackDuration;
  f.activeDagger = 0; f.comboWindow = 0; f.d2Unlock = 0;
  f.maxStamina = WEAPONS[weapon].maxStamina;
  f.stamina = f.maxStamina;
  f.visStamina = f.maxStamina;
  f.staminaDelay = 0;
  f.staminaRegenRamp = 0;
  f.special = null;
  f.specialUsed = false;
  f.specialFade = 0;
  f.specialReadyPulse = 0;
  f.wasSpecialReady = true;
  if (!fighting()) {
    f.maxHp = which === 'player' ? WEAPONS[weapon].hp : enemyMaxHp();
    f.hp = f.maxHp;
    difficultyDescEl.textContent = difficultySummary();
  }
  lastHUD = '';                  // force the HUD/status line to refresh
}

function selectWeapon(which, weapon) {
  if (fighting()) return;        // locked for the entire match
  const oldW = which === 'player' ? player.weapon : ai.weapon;
  if (oldW !== weapon) {
    const fade = which === 'player' ? bgFadeL : bgFadeR;
    fade.from = oldW;
    fade.to = weapon;
    fade.t = 0;
  }
  applyWeapon(which, weapon);
  WEAPON_BUTTONS[which].forEach(pair =>
    document.getElementById(pair[0]).classList.toggle('selected', pair[1] === weapon));
}

Object.keys(WEAPON_BUTTONS).forEach(which => {
  WEAPON_BUTTONS[which].forEach(pair => {
    document.getElementById(pair[0]).addEventListener('click', () => {
      ensureAudio();
      selectWeapon(which, pair[1]);
    });
  });
});

function selectDifficulty(diff) {
  if (fighting() || !DIFFICULTIES[diff]) return;
  enemyDifficulty = diff;
  ai.maxHp = enemyMaxHp();
  ai.hp = ai.maxHp;
  difficultyDescEl.textContent = difficultySummary();
  document.querySelectorAll('.diff-opt').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.diff === diff);
  });
  lastHUD = '';
}
document.querySelectorAll('.diff-opt').forEach(btn => {
  btn.addEventListener('click', () => {
    ensureAudio();
    selectDifficulty(btn.dataset.diff);
  });
});
selectDifficulty('normal');

startMatchBtn.addEventListener('click', () => {
  ensureAudio();
  startMatchBtn.innerHTML = iconHtml('sword') + ' START MATCH';
  resetMatch(true);
});

