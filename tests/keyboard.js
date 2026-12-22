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
  ok('the J attack lands for full damage', ai.hp === 100 - 21, ai.hp);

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

  // Local P1 vs P2 right-handed split controls: Blue (A/D/W + F/G) vs Red (J/L/I + ;/').
  gameMode = '2p';
  T.fresh('sword', 'sword');
  T.press('KeyG');
  ok('2P: G starts Blue attack', player.attacking, player.attacking);
  T.press('Quote');
  ok("2P: ' starts Red attack", ai.attacking, ai.attacking);
  player.attacking = false; player.attackCooldown = 0;
  ai.attacking = false; ai.attackCooldown = 0;

  T.press('KeyF');
  ok('2P: F blocks for Blue', player.blockTime > 0, player.blockTime.toFixed(2));
  T.press('Semicolon');
  ok('2P: ; blocks for Red', ai.blockTime > 0, ai.blockTime.toFixed(2));
  player.blockTime = 0; ai.blockTime = 0;
  T.press('KeyE');
  ok('2P: E starts Blue special', player.special && player.special.kind === 'sword');
  T.press('KeyO');
  ok('2P: O starts Red special', ai.special && ai.special.kind === 'sword');
  player.special = null; ai.special = null;

  // Clear block state before testing movement & jump (fighters cannot move while blocking).
  player.blockTime = 0; ai.blockTime = 0;
  const p2x0 = ai.x;
  T.press('KeyJ'); T.frames(15);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true }));
  ok('2P: J moves Red left and keyup stops it', ai.x < p2x0 && !p2Keys.left,
     Math.round(ai.x - p2x0) + 'px');
  const p2x1 = ai.x;
  T.press('KeyL'); T.frames(15);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL', bubbles: true }));
  ok('2P: L moves Red right and keyup stops it', ai.x > p2x1 && !p2Keys.right,
     Math.round(ai.x - p2x1) + 'px');
  T.press('KeyI'); T.tick(2);
  ok('2P: I jumps Red', !ai.grounded, 'airY=' + ai.airY.toFixed(0));
  gameMode = 'ai';
}
