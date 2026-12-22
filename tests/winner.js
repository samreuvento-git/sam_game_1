/* tests/winner.js — the Win/Lose celebration card.
   ---------------------------------------------------------------------------
   endMatch() is the single choke point for a KO, so a test can drive the
   whole celebration by zeroing a fighter's HP through resolveHit().
   Run with:  python3 tests/run.py winner                                          */
function run() {
  const ok = T.ok;

  // Helper: stage a one-hit KO (player sword vs a frozen AI at point-blank
  // range), then step the clock until the finisher has revealed the card.
  function stageKO(winnerIsPlayer, playerWeapon, aiWeapon) {
    resetMatch(true);
    T.forceWeapon('player', playerWeapon);
    T.forceWeapon('ai', aiWeapon);
    player.maxHp = WEAPONS[player.weapon].hp;
    ai.maxHp = enemyMaxHp();
    player.x = 300; ai.x = 400;
    [player, ai].forEach(f => {
      f.hp = f.maxHp; f.ko = false; f.attacking = false; f.attackTime = 0;
      f.hasHit = false; f.critAttack = false; f.stunTime = 0; f.blockTime = 0;
      f.blockSuccess = false; f.vulnTime = 0; f.attackCooldown = 0;
      f.grounded = true; f.airY = 0; f.vy = 0; f.blockCooldown = 0;
      f.deadFade = 1; f.deathRelic = null;
    });
    ai.blockCooldown = 999;                 // the AI must not block the kill
    const loser = winnerIsPlayer ? ai : player;
    loser.hp = 1;                           // one hit ends it
    loser.blockTime = 0;
    if (winnerIsPlayer) {
      startSwing(player, false); resolveHit(player, ai);
    } else {
      // The player dies to a swing from a forced in-range AI strike.
      startSwing(ai, false); resolveHit(ai, player);
    }
    let t = 0;
    while (finisher && t < 8) { update(T.F); draw(); t += T.F; }
    return loser;
  }

  // --- Player wins vs AI: gold card, celebration fires once, stats filled ---
  stageKO(true, 'sword', 'axe');
  ok('player win ends the match', gameState === 'over', gameState);
  ok('player win shows the card', winnerEl.style.display === 'flex', winnerEl.style.display);
  ok('card is revealed after the finisher', !winnerEl.classList.contains('delay-show'));
  ok('card is gold for a player win', winnerEl.classList.contains('win'));
  ok('player win title', winnerTitle.textContent.indexOf('YOU WIN') >= 0, winnerTitle.textContent);
  ok('winner stat names the character', winnerWinnerStat.textContent.indexOf('Crusader') >= 0, winnerWinnerStat.textContent);
  ok('survivor stat shows HP left', /^\d+ HP$/.test(winnerSurvivorStat.textContent), winnerSurvivorStat.textContent);
  ok('duration stat is a number of seconds', /^\d+s$/.test(winnerDurationStat.textContent), winnerDurationStat.textContent);
  ok('player win medal', winnerMedal.textContent === '🏆', winnerMedal.textContent);

  // --- Enemy wins vs AI: red card, loser side named ---
  stageKO(false, 'dagger', 'sword');
  ok('enemy win ends the match', gameState === 'over', gameState);
  ok('enemy win shows the card', winnerEl.style.display === 'flex');
  ok('card is red for an enemy win', winnerEl.classList.contains('lose'));
  ok('enemy win title', winnerTitle.textContent.indexOf('ENEMY WINS') >= 0, winnerTitle.textContent);
  ok('enemy win stat names the enemy title', winnerWinnerStat.textContent.indexOf('Saracen') >= 0, winnerWinnerStat.textContent);
  ok('enemy win crest uses crossed swords (no skull)', winnerMedal.textContent === '⚔️', winnerMedal.textContent);

  // --- 2P: the side that wins is announced, gold vs red by side ---
  gameMode = '2p';
  stageKO(false, 'axe', 'dagger');         // red (P2) wins
  ok('2P red win announces P2', winnerTitle.textContent.indexOf('RED (P2)') >= 0, winnerTitle.textContent);
  ok('2P red win uses the red side name', winnerWinnerStat.textContent.indexOf('Samurai') >= 0, winnerWinnerStat.textContent);
  ok('2P red win is red-themed', winnerEl.classList.contains('lose'));
  stageKO(true, 'sword', 'axe');           // blue (P1) wins
  ok('2P blue win announces P1', winnerTitle.textContent.indexOf('BLUE (P1)') >= 0, winnerTitle.textContent);
  ok('2P blue win is gold-themed', winnerEl.classList.contains('win'));
  gameMode = 'ai';

  // --- Keyboard: Enter rematches, Escape goes to the menu ---
  stageKO(true, 'sword', 'sword');
  ok('card is up before Enter', winnerEl.style.display === 'flex');
  T.press('Enter');
  ok('Enter starts a rematch intro', gameState === 'intro', gameState);
  stageKO(true, 'sword', 'sword');
  T.press('Escape');
  ok('Escape returns to the menu', gameState === 'setup', gameState);
  ok('menu hides the card', winnerEl.style.display === 'none');

  // --- resetMatch clears the celebration state for the next match ---
  stageKO(true, 'axe', 'dagger');
  ok('axe winner card up', winnerEl.classList.contains('win'));
  resetMatch(false);
  ok('reset hides the card', winnerEl.style.display === 'none');
  ok('reset clears the finisher', finisher === null);
  ok('reset restores the default medal', winnerMedal.textContent === '🏆');
  ok('reset restores KO camera zoom', koCam.zoom === 1 && koCam.bar === 0);

  // --- KO finisher zooms the camera in on the winning animation ---
  resetMatch(true);
  T.forceWeapon('player', 'sword'); T.forceWeapon('ai', 'axe');
  player.x = 300; ai.x = 380; ai.hp = 1; ai.blockTime = 0; ai.blockCooldown = 999;
  startSwing(player, false); resolveHit(player, ai);
  for (let i = 0; i < 40; i++) { update(T.F); draw(); }
  ok('KO finisher zooms in on the animation', koCam.zoom > 1.2, koCam.zoom.toFixed(2) + 'x');
  ok('winner deeds track combat stats', /Hit/.test(winnerDeeds.textContent), winnerDeeds.textContent);
}