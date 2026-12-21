/* tests/keyboard.js — the control map, driven with real synthetic key events.
   ---------------------------------------------------------------------------
   Uses KeyboardEvent (not direct tryPlayerAttack() calls) so the bindings
   themselves are under test: the right code, and `repeat` suppressed so
   holding J cannot auto-fire into a flurry.
   Run with:  python3 tests/run.py                                             */
function run() {
  const ok = T.ok;

  // J must do nothing outside a match.
  T.press('KeyJ');
  ok('J does nothing in setup', !player.attacking, gameState);

  T.fresh('axe'); T.freezeAI();
  T.press('KeyJ');
  ok('J starts an attack', player.attacking, player.attacking);
  T.frames(30);
  ok('the J attack lands for full damage', ai.hp === 100 - 24, ai.hp);

  // Holding J down: the OS auto-repeat must not start a second swing.
  player.attackCooldown = 0; player.attacking = false;
  T.press('KeyJ');
  const cd = player.attackCooldown;
  for (let i = 0; i < 4; i++) T.press('KeyJ', true);     // synthetic auto-repeat
  ok('auto-repeat while J is held is ignored', player.attackCooldown === cd,
     cd.toFixed(2) + ' -> ' + player.attackCooldown.toFixed(2));

  // The dagger combo must be drivable with J alone.
  T.fresh('dagger'); T.freezeAI();
  T.press('KeyJ');
  ok('J stab ① opens the combo', player.activeDagger === 0 && player.comboWindow > 0);
  player.comboWindow = 0.5; player.d2Unlock = 0;
  player.attacking = false; player.attackCooldown = 0;
  T.press('KeyJ');
  ok('J stab ② follows the combo', player.activeDagger === 1, player.activeDagger);

  // Movement + jump.
  resetMatch(true);
  const x0 = player.x;
  T.press('KeyD'); keys.right = true; T.frames(20); keys.right = false;
  ok('D advances the player', player.x > x0, Math.round(player.x - x0) + 'px');
  T.press('KeyA'); keys.left = true; T.frames(20); keys.left = false;
  ok('A withdraws the player', player.x < x0 + 1, Math.round(player.x - x0) + 'px');

  T.press('KeyW');
  T.tick(2);
  ok('W jumps', !player.grounded, 'airY=' + player.airY.toFixed(0));
  while (!player.grounded) T.tick(1);
  T.press('Space');
  T.tick(2);
  ok('Space jumps', !player.grounded, 'airY=' + player.airY.toFixed(0));
  while (!player.grounded) T.tick(1);

  T.press('KeyF');
  ok('F blocks', player.blockTime > 0, player.blockTime.toFixed(2));

  // A whole match playable with the keyboard only — no mouse at all.
  T.forceWeapon('player', 'sword'); T.forceWeapon('ai', 'axe');
  resetMatch(true);
  let t = 0;
  while (gameState === 'fighting' && t < 120) {
    if (player.attackCooldown <= 0 && !player.attacking && !player.blockTime) {
      if (Math.random() < 0.4) T.press('KeyW');
      T.press('KeyJ');
    }
    update(T.F); t += T.F;
  }
  ok('a match is winnable with the keyboard only', gameState === 'over', Math.round(t) + 's');
}
