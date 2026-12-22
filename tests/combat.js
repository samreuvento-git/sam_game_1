/* tests/combat.js — behaviour of the duel: flow, damage, combo, blocking, AI.
   Run with:  python3 tests/run.py                                              */
function run() {
  const ok = T.ok, F = T.F;

  /* ---------- match flow ---------- */
  ok('boots into setup', gameState === 'setup', gameState);
  ok('player 100 / ai 100', player.hp === 100 && ai.hp === 100, player.hp + '/' + ai.hp);
  ok('weapons unlocked in setup', !weaponSelect.classList.contains('locked'));
  keys.right = true; T.frames(30); keys.right = false;
  ok('world frozen before START', player.x === 300, player.x);
  tryPlayerAttack();
  ok('cannot attack before START', !player.attacking);

  selectWeapon('player', 'axe'); selectWeapon('ai', 'dagger');
  ok('choosing weapons works in setup', player.weapon === 'axe' && ai.weapon === 'dagger',
     player.weapon + '/' + ai.weapon);

  startMatchBtn.click();
  ok('START begins the match', gameState === 'fighting', gameState);
  ok('weapons locked during the match', weaponSelect.classList.contains('locked'));
  selectWeapon('player', 'sword');
  ok('weapon swap ignored mid-match', player.weapon === 'axe', player.weapon);

  /* ---------- flat damage per weapon (AI frozen, so nothing can block) ---------- */
  T.fresh('sword'); T.freezeAI();
  tryPlayerAttack(); T.frames(30);
  ok('sword hit = 20 flat', ai.hp === 100 - 20, ai.hp);

  T.fresh('axe'); T.freezeAI();
  tryPlayerAttack(); T.frames(30);
  ok('axe hit = 21 flat', ai.hp === 100 - 21, ai.hp);

  T.fresh('dagger'); T.freezeAI();
  tryPlayerAttack(); T.frames(20);
  ok('dagger stab ① = 11', ai.hp === 100 - 11, ai.hp);

  /* ---------- criticals (1.5x dmg) + 1.5x weapon cooldown ---------- */
  [['sword', 30, 1.5], ['axe', 32, 2.4], ['dagger', 17, 0.45]].forEach(spec => {
    T.fresh(spec[0]); T.freezeAI();
    player.grounded = false; player.airY = 150; player.vy = -200;
    tryPlayerAttack();
    while (!player.grounded && player.attacking) update(F);
    ok(spec[0] + ': falling crit = 1.5x dmg', ai.hp === 100 - spec[1], spec[0] + ' -> ' + (100 - ai.hp) + ' dmg');
    ok(spec[0] + ': crit sets ~1.5x weapon cooldown',
       Math.abs(player.attackCooldown - spec[2]) < 0.25,
       player.attackCooldown.toFixed(2) + ' vs ' + spec[2]);
  });

  // Falling dagger crit cancels an open combo window immediately.
  T.fresh('dagger'); T.freezeAI();
  player.comboWindow = 0.5; player.d2Unlock = 0;
  player.grounded = false; player.airY = 150; player.vy = -200;
  tryPlayerAttack();
  ok('dagger falling crit cancels combo', player.critAttack && player.comboWindow === 0,
     'crit=' + player.critAttack + ' win=' + player.comboWindow);

  /* ---------- the dagger ① -> ② combo ---------- */
  T.fresh('dagger'); T.freezeAI();
  tryPlayerAttack();
  ok('first stab is ①', player.activeDagger === 0, player.activeDagger);
  ok('stab ① opens the combo window', player.comboWindow > 0, player.comboWindow.toFixed(2));

  // Too early: ② is not unlocked yet, so a click can only re-stab ①.
  player.attacking = false; player.attackCooldown = 0;
  tryPlayerAttack();
  ok('before d2Unlock a click re-stabs ①', player.activeDagger === 0, player.activeDagger);

  // Inside the window: ② lands, for its own bigger damage.
  player.comboWindow = 0.5; player.d2Unlock = 0;
  player.attacking = false; player.attackCooldown = 0;
  tryPlayerAttack();
  ok('② sets a d1Lockout cooldown immediately',
     Math.abs(player.attackCooldown - WEAPONS.dagger.d1Lockout) < 0.001,
     player.attackCooldown.toFixed(2));
  T.frames(20);
  ok('inside the window the stab is ②', player.activeDagger === 1, player.activeDagger);
  ok('stab ② deals exactly 17', ai.hp === 100 - 17, ai.hp);
  ok('② closes the combo window', player.comboWindow === 0, player.comboWindow);

  // Window expired (you waited past comboWindow) -> the combo restarts on ①.
  T.fresh('dagger'); T.freezeAI();
  tryPlayerAttack();                        // stab ① opens a 0.75s window
  T.tick(70);                               // 1.17s: let it lapse
  ok('the combo window lapses on its own', player.comboWindow === 0, player.comboWindow);
  player.attacking = false; player.attackCooldown = 0;
  tryPlayerAttack();
  ok('after the window you stab ① again', player.activeDagger === 0, player.activeDagger);

  /* ---------- blocking ---------- */
  T.fresh('sword');
  player.x = 300; ai.x = 420;
  ai.stunTime = 0; ai.blockCooldown = 999;          // no reactive AI block here
  tryBlock();
  ok('block raises the guard for 0.75s', player.blockTime > 0.7, player.blockTime.toFixed(2));
  const php = player.hp;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS[ai.weapon].attackDuration;
  T.tick(15);                                       // past the 0.55 hit frame
  ok('a blocked hit deals no damage', player.hp === php, php + ' -> ' + player.hp);
  ok('a blocked hit stuns the attacker 1.5s', ai.stunTime > 1.0, ai.stunTime.toFixed(2));

  T.fresh('sword');
  tryBlock();
  T.tick(60);                                       // block expires, nothing lands
  ok('a whiffed block leaves you vulnerable ~1.0s',
     player.vulnTime > 0.65 && player.vulnTime <= 1.0, player.vulnTime.toFixed(2));
  ok('block triggers a ~2.0s cooldown for the player',
     player.blockCooldown > 1.65 && player.blockCooldown <= 2.0, player.blockCooldown.toFixed(2));
  player.vulnTime = 0;
  tryBlock();
  ok('player cannot spam-block during cooldown', player.blockTime === 0, player.blockTime.toFixed(2));

  T.fresh('sword'); T.freezeAI();
  ai.vulnTime = VULN_TIME;
  tryPlayerAttack(); T.frames(30);
  ok('hit on a vulnerable target = 1.5x (20 -> 30)', 100 - ai.hp === 30, 100 - ai.hp);

  /* ---------- AI obeys the same weapon attackCooldown rule ---------- */
  T.fresh('axe', 'axe');                            // fresh() defaults the AI to a sword
  ai.x = 400; player.x = 300; ai.stunTime = 0; ai.blockCooldown = 999;
  ai.attackTimer = 0; ai.attackCooldown = 0;
  update(F);
  ok('AI axe sets weapon attackCooldown', ai.attacking && ai.attackCooldown > 1.2,
     ai.attackCooldown.toFixed(2));

  /* ---------- the AI actually fights ---------- */
  resetMatch(true);
  player.x = 200; ai.x = 850; ai.stunTime = 0;
  // The arena wraps at its edges, so distance is the shorter way round. The AI
  // now backs off to safe spacing after each swing, so judge the closest it
  // got rather than where it happens to stand on the last frame.
  const wrapSpan = W + ARENA.wrapMargin * 2;
  const gap = () => { const d = Math.abs(ai.x - player.x); return Math.min(d, wrapSpan - d); };
  let swung = false, closest = gap();
  for (let i = 0; i < 420 && gameState === 'fighting'; i++) {
    player.hp = 100; player.ko = false;             // keep the dummy alive
    update(F);
    if (ai.attacking) swung = true;
    closest = Math.min(closest, gap());
  }
  ok('AI closes the distance', closest < 300, Math.round(closest));
  ok('AI attacks you', swung);

  /* ---------- regression: AI daggers used to chain forever ---------- */
  resetMatch(true);
  T.forceWeapon('ai', 'dagger');
  ai.attackDuration = WEAPONS.dagger.attackDuration;
  ai.x = 420; player.x = 330; ai.attackTimer = 0; ai.attackCooldown = 0;
  let swings = 0, wasAtt = false;
  for (let i = 0; i < 600; i++) {                   // 10 seconds
    player.hp = 100; player.ko = false;
    update(F);
    if (ai.attacking && !wasAtt) swings++;
    wasAtt = ai.attacking;
  }
  ok('AI dagger swings are paced, not infinite (8-25 / 10s)',
     swings >= 8 && swings <= 25, swings);

  /* ---------- KO ends the match and unlocks weapons ---------- */
  T.fresh('axe'); T.freezeAI();
  ai.hp = 5;
  tryPlayerAttack(); T.frames(40);
  ok('a KO ends the match', gameState === 'over' && ai.hp === 0, gameState + ' hp=' + ai.hp);
  ok('winner banner shown', winnerEl.style.display === 'flex', winnerEl.style.display);
  ok('weapons unlocked after the match', !weaponSelect.classList.contains('locked'));
  ok('button becomes NEXT MATCH', startMatchBtn.textContent.indexOf('NEXT') > -1,
     startMatchBtn.textContent);

  playAgainBtn.click();
  ok('play again returns to setup', gameState === 'setup', gameState);
  ok('hp restored for the next match', player.hp === WEAPONS[player.weapon].hp && ai.hp === enemyMaxHp(),
     player.hp + '/' + ai.hp);

  /* ---------- the HUD restructure (status table priority order) ---------- */
  // Priority order of the status table: stun > block > cooldown.
  // Read through T.hud() — the string the player actually sees — rather than a
  // helper name, so this suite can still grade builds that predate the split.
  T.fresh('sword');
  player.stunTime = 1; player.blockTime = 0.5; player.attackCooldown = 0.5;
  ok('HUD: stun outranks block and cooldown', /STUNNED/.test(T.hud()), T.hud());
  player.stunTime = 0;
  ok('HUD: block outranks cooldown', /BLOCKING/.test(T.hud()), T.hud());
  player.blockTime = 0;
  ok('HUD: cooldown is the fallback of the three', /recovering/.test(T.hud()), T.hud());
  player.attackCooldown = 0;
  ok('HUD: idle fallback mentions J', /J/.test(T.hud()), T.hud());

  /* ---------- stamina hit & guard drain, negative exhaustion & 2x slower move ---------- */
  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 420;
  ai.stunTime = 0; ai.blockCooldown = 999;
  player.stamina = 10; player.staminaDelay = 1; player.blockTime = 0.75; player.blockSuccess = false;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS.sword.attackDuration;
  T.tick(15);
  ok('blocking 15-drain sword attack with 10 stamina yields -5', player.stamina === -5, player.stamina);
  player.blockTime = 0; player.attacking = false; player.attackCooldown = 0;
  tryPlayerAttack();
  ok('cannot attack while stamina is negative', !player.attacking, 'stamina=' + player.stamina);
  ai.x = 660;
  const xSlow0 = player.x;
  keys.right = true; T.tick(6); keys.right = false;
  const dxSlow = player.x - xSlow0;
  player.stamina = player.maxStamina;
  const xFast0 = player.x;
  keys.right = true; T.tick(6); keys.right = false;
  const dxFast = player.x - xFast0;
  ok('negative stamina moves 2x slower', Math.abs(dxSlow * 2 - dxFast) < 1.5,
     dxSlow.toFixed(1) + ' vs ' + dxFast.toFixed(1));
  ok('axe drains more guard & hit stamina than sword and daggers',
     WEAPONS.axe.hitDrain === 25 && WEAPONS.axe.blockDrain === 20 &&
     WEAPONS.sword.hitDrain === 18 && WEAPONS.sword.blockDrain === 15 &&
     WEAPONS.dagger.hitDrain === 10 && WEAPONS.dagger.blockDrain === 7);

  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 380;
  ai.stunTime = 0; ai.blockCooldown = 999;
  player.stamina = 10; player.staminaDelay = 1; player.blockTime = 0;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS.sword.attackDuration;
  T.tick(15);
  ok('unblocked 18-drain sword hit with 10 stamina yields -8', player.stamina === -8, player.stamina);
  // While already exhausted (< 0), incoming hit stamina drain is halved (18 -> 9).
  player.stamina = -10; player.staminaDelay = 1; player.blockTime = 0;
  ai.stunTime = 0; ai.attackCooldown = 0; ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  T.tick(15);
  ok('while exhausted, incoming 18-drain hit drains half (9 -> -19)', player.stamina === -19, player.stamina);

  /* ---------- special moves (60% stam gate, Sword Tornado, Axe Rage, Dagger Barrage) ---------- */
  T.fresh('sword', 'sword'); T.freezeAI();
  player.stamina = 59;
  tryFighterSpecial(player);
  ok('special blocked below 60% stamina', !player.special, player.stamina);
  player.stamina = 60;
  tryFighterSpecial(player);
  ok('sword tornado starts at 60% stamina', player.special && player.special.kind === 'sword');
  ok('tornado initial speed mult is 0.5x', Math.abs(fighterSpeedMult(player) - 0.5) < 0.05, fighterSpeedMult(player));
  ai.x = 300 + 120; ai.hp = 100; ai.blockTime = 0; ai.blockCooldown = 999;
  for (let i = 0; i < 60; i++) update(F); // 1.0s
  ok('tornado hits for 5 dmg every 0.2s (~25 dmg in 1s)', ai.hp <= 75 && ai.hp >= 70, 'ai.hp=' + ai.hp);
  ok('tornado drains ~25 stamina/sec', Math.abs(player.stamina - 35) < 2, player.stamina.toFixed(1));
  for (let i = 0; i < 60; i++) update(F); // 2.0s total -> 2.0x speed
  ok('tornado speed ramps up to 2.0x by 2s', fighterSpeedMult(player) >= 1.9, fighterSpeedMult(player).toFixed(2));

  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 390; ai.stunTime = 0; ai.blockCooldown = 999; ai.attackCooldown = 999;
  ai.blockTime = 0.75; ai.stamina = 50; ai.staminaDelay = 1; ai.hp = 100;
  tryFighterSpecial(player);
  for (let i = 0; i < 24; i++) update(F); // 0.4s
  ok('blocking tornado stops HP damage without parrying spinner',
     ai.hp === 100 && player.stunTime === 0, 'hp=' + ai.hp + ' stun=' + player.stunTime);
  ok('blocking tornado drains 3 stam/0.1s (12 stam over 0.4s)',
     ai.stamina <= 38.5 && ai.stamina >= 37.5, ai.stamina.toFixed(1));

  T.fresh('axe', 'sword'); T.freezeAI();
  player.stamina = Math.round(WEAPONS.axe.maxStamina * 0.60);
  tryFighterSpecial(player);
  ok('axe rage activates at 60% stamina and boosts speed 1.5x',
     hasRage(player) && Math.abs(fighterSpeedMult(player) - WEAPONS.axe.speedMult * 1.5) < 0.01,
     fighterSpeedMult(player).toFixed(3));
  ok('axe rage increases swing damage 1.3x', swingDamage(player) === 27, swingDamage(player));
  tryPlayerAttack();
  ok('axe rage speeds attack cooldown 1.5x',
     Math.abs(player.attackCooldown - WEAPONS.axe.cooldown / 1.5) < 0.02,
     player.attackCooldown.toFixed(2));
  player.attacking = false; player.attackCooldown = 0;
  for (let i = 0; i < 175; i++) update(F); // ~2.92s < 3.0s
  ok('axe rage still active just before 3.0s', hasRage(player), player.special ? player.special.t.toFixed(2) : 'ended');
  for (let i = 0; i < 15; i++) update(F);  // past 3.0s
  ok('axe rage ends cleanly at ~3.0s', !hasRage(player));

  T.fresh('dagger', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 400; ai.hp = 100;
  tryFighterSpecial(player);
  ok('dagger special starts with dash', player.special && player.special.kind === 'dagger');
  for (let i = 0; i < 120 && player.special; i++) update(F);
  ok('dagger dash hit triggers barrage dealing full combo dmg', ai.hp <= 52, 'ai.hp=' + ai.hp);

  /* ---------- a long unattended run must not throw ---------- */
  resetMatch(true);
  let threw = null;
  try {
    for (let i = 0; i < 3000 && gameState === 'fighting'; i++) {
      player.hp = 100; ai.hp = 100;
      update(F); draw();
      if (i % 90 === 0) tryPlayerAttack();
    }
  } catch (e) { threw = e.message; }
  ok('50s of simulated combat, no exceptions', !threw, threw);
  refreshHUD();
  ok('status line is populated', statusEl.textContent.length > 5, statusEl.textContent);
}
