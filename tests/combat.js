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
  T.tick(3); // advance to peak blocker recoil (~0.10s after impact)
  const blkPose = getBlockRecoilAnim(player);
  ok('blocker throws arms & torso backward after absorbing a heavy blow',
     player.blockRecoil > 0.25 && blkPose.lean < -0.14 && blkPose.pose.hx < -5 && blkPose.shieldDx < -12,
     'recoil=' + player.blockRecoil.toFixed(2) + ' lean=' + blkPose.lean.toFixed(2) + ' hx=' + blkPose.pose.hx.toFixed(1));
  const prevWpn = player.weapon;
  player.weapon = 'dagger';
  const blkOff = getOffDaggerPose(player);
  ok('dagger blocker throws off-hand arm backward after blocking a blow',
     blkOff && blkOff.hx < -16 && blkOff.hy < -98,
     blkOff ? ('hx=' + blkOff.hx.toFixed(1) + ' hy=' + blkOff.hy.toFixed(1)) : 'null');
  player.weapon = prevWpn;

  T.fresh('sword');
  tryBlock();
  T.freezeAI();                                     // the live AI could hit the block and set blockSuccess, so the whiff is not guaranteed
  T.tick(60);                                       // block expires, nothing lands
  ok('a whiffed block leaves you vulnerable ~1.0s',
     player.vulnTime > 0.65 && player.vulnTime <= 1.0, player.vulnTime.toFixed(2));
  ok('block triggers a ~2.0s cooldown for the player',
     player.blockCooldown > 1.65 && player.blockCooldown <= 2.0, player.blockCooldown.toFixed(2));
  player.vulnTime = 0;
  tryBlock();
  ok('player cannot spam-block during cooldown', player.blockTime === 0, player.blockTime.toFixed(2));

  /* ---------- blocking while jumping ---------- */
  T.fresh('sword'); T.freezeAI();
  player.x = 300; ai.x = 420;
  requestJump(player);
  T.tick(5);                                        // mid-air
  ok('player is airborne before mid-air block', !player.grounded && player.airY > 10, player.airY.toFixed(1));
  tryBlock();
  ok('can block while jumping in mid-air', player.blockTime > 0.7, player.blockTime.toFixed(2));
  const airPhp = player.hp;
  ai.stunTime = 0; ai.blockCooldown = 999;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS[ai.weapon].attackDuration;
  T.tick(15);
  ok('mid-air block stops incoming hit & stuns attacker',
     player.hp === airPhp && ai.stunTime > 1.0, 'hp=' + player.hp + ' stun=' + ai.stunTime.toFixed(2));
  T.fresh('sword');
  ai.grounded = false; ai.airY = 40; ai.stunTime = 0; ai.blockCooldown = 0;
  ok('AI can block while airborne too', canAIBlockNow());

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
  ok('winner does not play exhausted pose if stamina is negative at KO', (() => {
    player.stamina = -25;
    return !isExhausted(player);
  })());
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

  /* ---------- blocking gains +20 stam; exhausted regen delay & negative 2x slow ---------- */
  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 420;
  ai.stunTime = 0; ai.blockCooldown = 999;
  player.stamina = 10; player.staminaDelay = 1; player.blockTime = 0.75; player.blockSuccess = false;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS.sword.attackDuration;
  T.tick(15);
  ok('blocking an attack gains 20 stamina (10 -> 30)', player.stamina === 30, player.stamina);
  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 420; ai.stunTime = 0; ai.blockCooldown = 999;
  player.stamina = 90; player.blockTime = 0.75; player.blockSuccess = false;
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS.sword.attackDuration;
  T.tick(15);
  ok('block stamina gain is capped at maxStamina (90 + 20 -> 100)', player.stamina === 100, player.stamina);

  player.stamina = -5; player.blockTime = 0; player.attacking = false; player.attackCooldown = 0;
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
  // While already exhausted (< 0), incoming hit stamina drain is 0.2x (18 * 0.2 = 4) and skips the 1.0s regen delay.
  player.stamina = -10; player.staminaDelay = 0; player.staminaRegenRamp = 0.5; player.blockTime = 0;
  ai.stunTime = 0; ai.attackCooldown = 0; ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  T.tick(15);
  ok('while exhausted, incoming 18-drain hit drains 0.2x (4) and does not trigger 1.0s regen delay',
     player.staminaDelay === 0 && player.stamina >= -14 && player.stamina < -10,
     'stam=' + player.stamina.toFixed(2) + ' delay=' + player.staminaDelay.toFixed(2));
  const stamAfterHit = player.stamina;
  T.tick(10);
  ok('stamina continues regenerating uninterrupted when hit while exhausted',
     player.stamina > stamAfterHit, stamAfterHit.toFixed(2) + ' -> ' + player.stamina.toFixed(2));
  player.stamina = -10; player.staminaDelay = 0.4; player.blockTime = 0;
  ai.stunTime = 0; ai.attackCooldown = 0; ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  T.tick(10); // past 0.55*0.35 hit frame while delay shrinks below 0.4
  ok('existing exhausted regen delay is not reset back to 1.0s on incoming hit',
     player.staminaDelay < 0.3, 'delay=' + player.staminaDelay.toFixed(2));

  /* ---------- special moves (60% stam gate, Sword Tornado, Axe Rage, Dagger Barrage) ---------- */
  T.fresh('sword', 'sword'); T.freezeAI();
  player.stamina = 59;
  update(F);
  ok('unusable special icon is dimmed below 60% stamina',
     pSpecialHud.classList.contains('dim') && !pSpecialHud.classList.contains('ready'));
  tryFighterSpecial(player);
  ok('special blocked below 60% stamina', !player.special, player.stamina);
  player.stamina = 60;
  update(F);
  const echoScaleMatch = pSpecialHud.children[0].style.transform.match(/scale\(([\d.]+)\)/);
  ok('becoming ready triggers shield-style 0.42s ready pulse echo on special icon (1.0x->1.5x)',
     player.specialReadyPulse > 0.35 &&
     pSpecialHud.children[0].style.display === 'block' &&
     parseFloat(pSpecialHud.children[0].style.opacity) > 0.6 &&
     echoScaleMatch && parseFloat(echoScaleMatch[1]) <= 1.5);
  for (let i = 0; i < 28; i++) update(F); // past 0.42s
  ok('special icon echo completes fade-out after 0.42s',
     player.specialReadyPulse === 0 && pSpecialHud.children[0].style.display === 'none');
  ok('ready special icon shown cleanly below dock before activation',
     pSpecialHud.style.display === 'block' && pSpecialHud.classList.contains('ready') &&
     pSpecialHud.children[1].src === SPECIAL_ICONS.sword.idle);
  player.stamina = 60;
  tryFighterSpecial(player);
  refreshHUD();
  ok('sword tornado starts at 60% stamina', player.special && player.special.kind === 'sword');
  ok('activated special icon switches to animated burning WebP',
     pSpecialHud.classList.contains('active') && pSpecialHud.children[1].src === SPECIAL_ICONS.sword.burn);
  ok('tornado initial speed mult is 0.5x', Math.abs(fighterSpeedMult(player) - 0.5) < 0.05, fighterSpeedMult(player));
  ai.x = 300 + 120; ai.hp = 100; ai.blockTime = 0; ai.blockCooldown = 999;
  for (let i = 0; i < 60; i++) update(F); // 1.0s
  ok('tornado at 60% stamina hits for 5 dmg every 0.36s (~15 dmg in 1s)', ai.hp <= 85 && ai.hp >= 80, 'ai.hp=' + ai.hp);
  ok('tornado drains stamina smoothly toward -10 (60 -> ~32 at 1s)', Math.abs(player.stamina - 32) < 2, player.stamina.toFixed(1));
  // At 60% stamina the ramp is capped: still 0.5x after 1.5s.
  for (let i = 0; i < 90; i++) update(F); // 2.5s total
  ok('tornado at 60% stamina stays 0.5x (no ramp)', Math.abs(fighterSpeedMult(player) - 0.5) < 0.05,
     player.special ? fighterSpeedMult(player).toFixed(2) : 'ended');
  for (let i = 0; i < 2; i++) update(F);
  ok('tornado lasts a fixed 2.5s even at 60% stamina', !player.special, player.special ? player.special.t.toFixed(2) : 'ended');
  ok('tornado expiry drains stamina all the way to -10', player.stamina === -10, player.stamina.toFixed(1));
  ok('tornado evaporation spawns windy 360 burst, launches enemy into air smoothly (no teleport)',
     tornadoEvaps.length === 1 && tornadoEvaps[0].gusts.length === 16 &&
     particles.some(p => p.vx < -80) && particles.some(p => p.vx > 80) &&
     !ai.grounded && ai.airY > 3 && ai.kbVx > 80 &&
     ai.x > 420 && ai.x < 448,
     'evaps=' + tornadoEvaps.length + ' airY=' + ai.airY.toFixed(1) + ' ai.x=' + ai.x.toFixed(1));
  for (let i = 0; i < 25; i++) update(F);
  ok('tornado blowback lands enemy further away smoothly',
     ai.grounded && ai.x > 455 && ai.x <= 480, 'ai.x=' + ai.x.toFixed(1));

  // At 100% stamina the ramp reaches the full 1.5x by 2.5s, and attack cooldown drops from 0.36s -> 0.18s.
  T.fresh('sword', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 380; ai.hp = 120; ai.maxHp = 120;
  player.stamina = 100;
  tryFighterSpecial(player);
  update(F);
  const spinSlow = player.special.spin;
  for (let i = 0; i < 47; i++) update(F); // 0.80s total (slow phase)
  const dmgSlowPhase = 120 - ai.hp;
  for (let i = 0; i < 26; i++) update(F); // 1.23s
  ok('tornado at 100% stamina ramps past 0.5x mid-spin', fighterSpeedMult(player) > 0.9,
     fighterSpeedMult(player).toFixed(2));
  for (let i = 0; i < 27; i++) update(F); // 1.68s
  const hpBeforeFast = ai.hp;
  for (let i = 0; i < 48; i++) update(F); // 2.48s (+0.80s fast phase near 1.5x)
  const dmgFastPhase = hpBeforeFast - ai.hp;
  ok('tornado attack cooldown decreases as speed increases (more hits in last 0.8s than first 0.8s)',
     dmgFastPhase > dmgSlowPhase, 'slow=' + dmgSlowPhase + ' fast=' + dmgFastPhase);
  const spinBeforeLast = player.special.spin;
  update(F); // 2.50s: just at expiry
  const spinFast = player.special.spin - spinBeforeLast;
  ok('visible tornado spin accelerates ~3x from 0.5x start to 1.5x end',
     spinFast > spinSlow * 2.7, (spinFast / spinSlow).toFixed(2) + 'x');
  ok('tornado at 100% stamina reaches ~1.5x by 2.5s', player.special && fighterSpeedMult(player) > 1.4,
     player.special ? fighterSpeedMult(player).toFixed(2) : 'ended');
  for (let i = 0; i < 2; i++) update(F); // past 2.5s
  ok('tornado at 100% stamina also ends at 2.5s', !player.special, player.special ? player.special.t.toFixed(2) : 'ended');
  ok('tornado at 100% stamina also drains all stamina down to -10', player.stamina === -10, player.stamina.toFixed(1));
  ok('tornado deals 50 damage in total over full 2.5s at 100% stamina', 120 - ai.hp === 50,
     'dealt=' + (120 - ai.hp));

  // Blocking stops the tornado expiry blowback completely (no launch or pushback).
  T.fresh('sword', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 420; ai.stamina = 60; ai.blockCooldown = 999;
  tryFighterSpecial(player);
  for (let i = 0; i < 140; i++) update(F);
  ai.blockTime = 0.75; ai.blockSuccess = false;
  for (let i = 0; i < 15; i++) update(F); // crosses 2.5s expiry while blocking
  ok('blocking stops tornado blowback cleanly (no air launch or pushback)',
     ai.grounded && ai.airY === 0 && ai.kbVx === 0 && ai.x === 420 && ai.blockSuccess,
     'x=' + ai.x + ' airY=' + ai.airY + ' grounded=' + ai.grounded);
  ok('special icon is fading out after use',
     pSpecialHud.style.display === 'block' && player.specialFade > 0.9 &&
     pSpecialHud.children[1].src === SPECIAL_ICONS.sword.burn,
     'fade=' + player.specialFade.toFixed(2));
  for (let i = 0; i < 60; i++) update(F); // ~1.0s post-special fade
  ok('special icon partially faded at ~1.0s post-use',
     player.specialFade > 0.35 && player.specialFade < 0.65 && parseFloat(pSpecialHud.style.opacity) < 0.65,
     player.specialFade.toFixed(2));
  for (let i = 0; i < 65; i++) update(F); // past 2.0s fade
  ok('special icon completely disappears after ~2.0s post-use',
     player.specialFade === 0 && pSpecialHud.style.display === 'none', pSpecialHud.style.display);

  // Tornado steering requires braking before turning and visibly bends the funnel.
  T.fresh('sword', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 760; player.stamina = 100;
  tryFighterSpecial(player);
  keys.right = true;
  for (let i = 0; i < 30; i++) update(F); // build right momentum for 0.5s
  const vxRight = player.special.vx;
  const bendRight = player.special.bend;
  ok('tornado builds rightward speed and bends funnel',
     vxRight > 80 && Math.abs(bendRight) > 6, 'vx=' + vxRight.toFixed(1) + ' bend=' + bendRight.toFixed(1));
  keys.right = false; keys.left = true;
  for (let i = 0; i < 4; i++) update(F); // 0.067s into reversal: still braking rightward
  ok('cannot immediately reverse tornado: must brake first',
     player.special.vx > 0 && player.special.vx < vxRight,
     'vxRight=' + vxRight.toFixed(1) + ' now=' + player.special.vx.toFixed(1));
  for (let i = 0; i < 30; i++) update(F); // finish brake & speed up left
  keys.left = false;
  ok('tornado speeds up in opposite direction after braking and bends opposite way',
     player.special.vx < -80 && player.special.bend * bendRight < 0,
     'vx=' + player.special.vx.toFixed(1) + ' bend=' + player.special.bend.toFixed(1));
  // Higher tornado speed turns noticeably faster than low initial speed.
  ok('tornado reverses faster at high speed (1.5x) than low speed (0.5x)', (() => {
    const measureBrakeFrames = (advanceFrames) => {
      T.fresh('sword', 'sword'); T.freezeAI();
      player.x = 300; ai.x = 800; player.stamina = 100;
      tryFighterSpecial(player);
      keys.right = true;
      for (let i = 0; i < advanceFrames; i++) update(F);
      player.special.vx = PLAYER_SPEED * fighterSpeedMult(player);
      keys.right = false; keys.left = true;
      let f = 0;
      while (player.special && player.special.vx > 0 && f < 60) { update(F); f++; }
      keys.left = false;
      return f;
    };
    const slowFrames = measureBrakeFrames(2);
    const fastFrames = measureBrakeFrames(125);
    return fastFrames < slowFrames && fastFrames >= 4;
  })());

  // While spinning, the tornado takes 0.5x incoming damage.
  T.fresh('sword', 'sword');
  player.x = 300; ai.x = 390; ai.hp = 100; player.hp = 100; player.stamina = 100;
  ai.stunTime = 0; ai.blockCooldown = 999; ai.attackCooldown = 999;
  tryFighterSpecial(player);
  ai.attacking = true; ai.attackTime = 0; ai.hasHit = false;
  ai.attackDuration = WEAPONS[ai.weapon].attackDuration;
  T.tick(15);
  ok('tornado takes 0.5x incoming damage (20 -> 10)', player.hp === 90, player.hp);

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
  // Axe Rage is immune to parries: blocked hit deals 0 HP, blocker gains +20 stam, does NOT stun attacker.
  ai.x = 300 + 140; ai.hp = 100; ai.blockTime = 0.75; ai.stamina = 50; ai.staminaDelay = 1; ai.blockCooldown = 999;
  tryPlayerAttack();
  T.tick(15);
  ok('axe rage immune to parry: attacker not stunned & blocker gains 20 stam',
     ai.hp === 100 && player.stunTime === 0 && ai.stamina === 70,
     'hp=' + ai.hp + ' stun=' + player.stunTime + ' stam=' + ai.stamina);
  player.attacking = false; player.attackCooldown = 0; ai.blockTime = 0;
  for (let i = 0; i < 160; i++) update(F); // ~2.92s < 3.0s
  ok('axe rage still active just before 3.0s and stays >= 0 stamina', hasRage(player) && player.stamina >= 0,
     (player.special ? player.special.t.toFixed(2) : 'ended') + ' stam=' + player.stamina.toFixed(1));
  for (let i = 0; i < 15; i++) update(F);  // past 3.0s
  ok('axe rage ends cleanly at ~3.0s', !hasRage(player));
  ok('axe rage drops immediately to -10 stamina on expiry', player.stamina === -10, player.stamina.toFixed(1));

  /* ---------- Ninja Dash Barrage: crouch 0.5s -> dash 0.1s -> 5 hits / 40 dmg ---------- */
  // The crouch is vulnerable: the opponent can hit the ninja during it.
  T.fresh('dagger', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 400; ai.hp = 100; ai.stamina = 90; ai.staminaDelay = 1;
  player.stamina = 90;
  tryFighterSpecial(player);
  ok('dagger special starts with a crouch', player.special && player.special.kind === 'dagger' && player.special.phase === 'crouch',
     player.special ? player.special.phase : 'none');
  ok('dagger special drains stamina to -10 up front', player.stamina === -10, player.stamina);
  ok('dagger special marks the special as used', player.specialUsed === true);
  ok('dagger special leaves crouch just after 0.5s', (() => {
    for (let i = 0; i < 31; i++) update(F); // 0.517s
    return player.special && player.special.phase !== 'crouch';
  })(), player.special ? player.special.phase : 'none');
  ok('crouch lasts exactly 0.5s: still crouching at 0.48s', (() => {
    T.fresh('dagger', 'sword'); T.freezeAI();
    player.x = 300; ai.x = 400; player.stamina = 90;
    tryFighterSpecial(player);
    for (let i = 0; i < 29; i++) update(F); // 0.483s
    return player.special && player.special.phase === 'crouch';
  })(), player.special ? player.special.phase : 'none');
  // A hit during the crouch stuns and cancels the special (like any stun).
  T.fresh('dagger', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 400; ai.hp = 100; player.stamina = 90;
  tryFighterSpecial(player);
  for (let i = 0; i < 10; i++) update(F); // 0.167s into the crouch
  player.stunTime = 1.5;
  update(F);
  ok('a hit during the crouch cancels the special', !player.special, player.special ? player.special.phase : 'none');
  ok('a cancelled special still left stamina at -10', player.stamina === -10, player.stamina);

  // Unblocked pass-through: 5 hits for 40 total, opponent stamina drained, static & un-turned during dash+barrage.
  T.fresh('dagger', 'sword');
  player.x = 280; ai.x = 400; ai.hp = 100; ai.stamina = 90; ai.staminaDelay = 1; player.stamina = 90;
  ai.stunTime = 0; ai.blockCooldown = 999; ai.attackCooldown = 999;
  tryFighterSpecial(player);
  let dashMono = true, sawBarrageCrouch = false, turnedDuringSpecial = false, aiMovedInBarrage = false,
      wasInBarrage = false, barrageStartX = 0,
      barrageFrames = 0, maxSlashes = 0, slashSpan = 0, barrageAfterDash = true, prevDashX = player.x;
  for (let i = 0; i < 150 && player.special; i++) {
    update(F);
    if (player.special && (player.special.phase === 'dash' || player.special.phase === 'barrage') && ai.facing !== -1) {
      turnedDuringSpecial = true;
    }
    if (player.special && player.special.phase !== 'crouch') {
      if (player.x < prevDashX) dashMono = false;
      prevDashX = player.x;
      if (player.special.phase === 'barrage') {
        if (!wasInBarrage) { wasInBarrage = true; barrageStartX = ai.x; }
        else if (Math.abs(ai.x - barrageStartX) > 0.01 || ai.moving) aiMovedInBarrage = true;
        if (player.special.dashT < DAGGER_DASH_TIME) barrageAfterDash = false;
        barrageFrames++;
        maxSlashes = Math.max(maxSlashes, player.special.slashFx.length);
        if (player.special.slashFx.length >= 2) {
          const angs = player.special.slashFx.map(s => s.ang);
          slashSpan = Math.max(slashSpan, Math.max(...angs) - Math.min(...angs));
        }
        if (isDaggerSpecialCrouched(player)) sawBarrageCrouch = true;
      }
    }
  }
  update(F);
  ok('dash-through deals exactly 40 damage in 5 hits', ai.hp === 60, 'ai.hp=' + ai.hp);
  ok('enemy does not turn around during dash or barrage', !turnedDuringSpecial);
  ok('enemy stays completely static during barrage slashes', wasInBarrage && !aiMovedInBarrage);
  ok('enemy turns around once the barrage finishes', ai.facing === 1, ai.facing);
  ok('barrage slashes start only after the 0.1s dash completes', barrageAfterDash);
  ok('all 5 white slashes stay visible without disappearing', maxSlashes === 5, maxSlashes);
  ok('white slashes cut across wide different angles', slashSpan > 1.8, slashSpan.toFixed(2));
  ok('barrage hits window lasts ~1.0s (58-62 frames)', barrageFrames >= 58 && barrageFrames <= 62, barrageFrames + ' frames');
  ok('dash-through advances monotonically without teleporting back', dashMono, 'endX=' + player.x.toFixed(1));
  ok('dash-through finishes behind the opponent', player.x > barrageStartX, player.x + ' vs ' + barrageStartX);
  ok('ninja stays crouched while opponent receives the barrage', sawBarrageCrouch);
  ok('dash-through ends BEHIND the opponent', player.x > ai.x, player.x + ' vs ' + ai.x);
  ok('dash-through drains ALL of the opponent\'s stamina', ai.stamina === 0, ai.stamina);
  ok('ninja stamina is -10 after barrage finishes', player.stamina === -10, player.stamina);
  ok('special is spent after a hit', player.special === null && player.specialUsed === true);
  player.stamina = 90;
  tryFighterSpecial(player);
  ok('special cannot be used again this battle', !player.special, 'special=' + (player.special ? player.special.kind : 'none'));

  // Blocked: no HP damage, dash stops, stamina still spent.
  T.fresh('dagger', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 400; ai.hp = 100; ai.stamina = 90; ai.staminaDelay = 1; player.stamina = 90;
  ai.blockTime = 0.75; ai.blockCooldown = 999; // frozen AI never whiffs its block
  tryFighterSpecial(player);
  for (let i = 0; i < 120 && player.special; i++) update(F);
  ok('blocked dash deals no HP damage', ai.hp === 100, 'ai.hp=' + ai.hp);
  ok('blocked dash still leaves ninja stamina at -10', player.stamina === -10, player.stamina);
  ok('blocked dash ends the special', player.special === null);

  // Whiff: opponent too far away for the fixed 40%-of-map dash.
  T.fresh('dagger', 'sword'); T.freezeAI();
  player.x = 300; ai.x = 800; ai.hp = 100; ai.stamina = 90; ai.staminaDelay = 1; player.stamina = 90;
  tryFighterSpecial(player);
  for (let i = 0; i < 120 && player.special; i++) update(F);
  ok('whiffed dash deals no damage', ai.hp === 100, 'ai.hp=' + ai.hp);
  ok('whiffed dash still leaves ninja stamina at -10', player.stamina === -10, player.stamina);
  ok('whiffed dash travels ~40% of the map', Math.abs(player.x - (300 + 384)) <= 2, player.x);
  ok('whiffed dash ends the special', player.special === null);
  resetMatch(true);
  ok('special is available again after a new match', player.specialUsed === false && player.stamina === player.maxStamina);

  /* ---------- special ability sounds don't throw (with or without WebAudio) ---------- */
  let sfxErr = null;
  try {
    ensureAudio();
    playSpecialTornado();
    playSpecialRage();
    playSpecialDaggerCrouch();
    playSpecialDaggerDash();
    for (let i = 0; i < 5; i++) playSpecialDaggerSlash(i);
  } catch (e) { sfxErr = e.message; }
  ok('all special ability audio synthesizers run cleanly', !sfxErr, sfxErr);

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
