/* tests/soak.js — long unattended runs: the duel must always resolve, fast.
   These catch the failure modes a unit check cannot: an AI that strolls and
   never attacks, a fight that can never end, a frame budget that drifts up.
   Run with:  python3 tests/run.py                                             */
function run() {
  const ok = T.ok, F = T.F;

  /* ---------- every weapon pair must reach a KO on its own ---------- */
  const pairs = [['sword', 'sword'], ['axe', 'axe'], ['dagger', 'dagger'],
                 ['sword', 'axe'], ['axe', 'dagger'], ['dagger', 'sword'],
                 ['sword', 'dagger'], ['axe', 'sword']];
  let stalls = [], secs = [];
  pairs.forEach(p => {
    T.forceWeapon('player', p[0]);
    T.forceWeapon('ai', p[1]);
    resetMatch(true);
    let t = 0;
    while (gameState === 'fighting' && t < 180) { update(F); draw(); t += F; }
    if (gameState !== 'over') { stalls.push(p[0] + ' vs ' + p[1]); secs.push(null); }
    else secs.push(Math.round(t));
  });
  ok('every unattended match reaches a KO', stalls.length === 0, 'stalls: ' + stalls.join(', '));
  ok('matches last a sensible length (3-90s)',
     secs.length === 8 && secs.every(s => s !== null && s > 3 && s < 90), secs.join('s ') + 's');

  /* ---------- turtling must lose, not draw forever ---------- */
  T.forceWeapon('player', 'sword'); T.forceWeapon('ai', 'axe');
  resetMatch(true);
  let t2 = 0;
  while (gameState === 'fighting' && t2 < 120) {
    update(F);
    if (player.blockTime <= 0) tryBlock();
    t2 += F;
  }
  ok('a turtling player still loses eventually', gameState === 'over', Math.round(t2) + 's');

  /* ---------- frame budget ---------- */
  resetMatch(true);
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) { update(F); draw(); }
  const ms = (performance.now() - t0) / 600;
  ok('frame cost under 6ms (update + draw)', ms < 6, ms.toFixed(2) + 'ms/frame');
}
