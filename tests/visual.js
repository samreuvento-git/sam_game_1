/* tests/visual.js — deterministic canvas fingerprints.
   ---------------------------------------------------------------------------
   These are NOT pass/fail assertions. Each line is the FNV-1a hash of the
   exact pixels of one fixed pose. tests/run.py compares them against
   tests/golden.json and fails the refactor if any hash moves.

   Why this exists: the palette consolidation (C9) cannot be checked by the
   behavioural suites — a wrong hex is still a plausible colour. A pixel hash
   turns "looks the same to me" into a byte-exact comparison.

   Determinism: drawBackground() is time-driven (clouds, torch flicker) and
   drawFighter() jitters when shake > 0, so T.pose() pins time/shake/particles
   and the AI is parked off-canvas so only the player is hashed.
   --------------------------------------------------------------------------- */
function run() {
  const got = [];                       // hashes in a fixed order, for the checks below
  ['sword', 'axe', 'dagger'].forEach(w => {
    ['idle', 'block', 'attack', 'crit'].forEach(mode => {
      T.pose(w, mode);
      const aiX = ai.x;
      ai.x = 99999;                       // keep the AI out of the frame
      ctx.save();
      drawBackground();
      drawFighter(player);
      ctx.restore();
      ai.x = aiX;
      const h = T.canvasHash();
      got.push(h);
      T.addHash(w + '/' + mode, h);
    });
  });

  // Sanity: the three block stances must be visually distinct from each other
  // and from idle. If a refactor collapses them, the hashes collapse too and
  // this catches it without knowing the golden values.
  T.ok('the 3 block stances render differently from each other',
       new Set([got[1], got[5], got[9]]).size === 3,
       [got[1], got[5], got[9]].join(','));
  ['sword', 'axe', 'dagger'].forEach((w, i) => {
    T.ok(w + ': blocking looks different from idle', got[i * 4] !== got[i * 4 + 1]);
  });
}
