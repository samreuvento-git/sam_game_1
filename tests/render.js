 /* tests/render.js — asserts on the ACTUAL draw calls, not on pixels.
   ---------------------------------------------------------------------------
   The rules these lock down are the ones a refactor is most likely to break
   silently (idea.txt):
     - the round steel shield belongs to the sword ONLY, and it MOVES to the
       front while blocking (never blue, never on the axe/dagger fighter)
     - the axe blocks by POSE only — its drawing is not re-created
     - the daggers block as an X with both handles pointing DOWN
   Colours are asserted by hex because the palette refactor (C9) must keep
   producing the very same values.
   Run with:  python3 tests/run.py                                             */
function run() {
  const ok = T.ok, len = T.len;

  // Draw only the player, recording every stroke()/fill() with its colour.
  function strokesFor(weapon, blocking) {
    T.pose(weapon, blocking ? 'block' : 'idle');
    return T.recordDraw(() => { ctx.save(); drawFighter(player); ctx.restore(); });
  }
  const arcsNear = (recs, x, y, r) =>
    recs.some(o => o.arcs.some(a => Math.abs(a.x - x) < 0.01 &&
                                    Math.abs(a.y - y) < 0.01 &&
                                    Math.abs(a.r - r) < 0.01));

  /* ---------- the round blue steel shield: sword only, in front, and it raises on block ---------- */
  const BACK = { x: 10, y: -88, r: 22 };     // held in front of torso while idle
  const FRONT = { x: 32, y: -104, r: 22 };   // raised forward while blocking (same size)

  ['sword', 'axe', 'dagger'].forEach(w => {
    const idle = strokesFor(w, false);
    const blk = strokesFor(w, true);
    const backIdle = arcsNear(idle, BACK.x, BACK.y, BACK.r);
    const backBlock = arcsNear(blk, BACK.x, BACK.y, BACK.r);
    const frontBlock = arcsNear(blk, FRONT.x, FRONT.y, FRONT.r);

    if (w === 'sword') {
      ok('sword: back-arm shield while idle', backIdle);
      ok('sword: back-arm shield GONE while blocking', !backBlock);
      ok('sword: shield held in FRONT while blocking', frontBlock);
    } else {
      ok(w + ': no round shield at all (idle)', !backIdle);
      ok(w + ': no round shield at all (blocking)', !backBlock && !frontBlock);
    }
    // every blocker wears the pointed silver-rimmed wooden chest shield
    ok(w + ': wooden chest shield while blocking',
       blk.some(o => o.kind === 'fill' && o.color === '#bc7a4f') &&
       blk.some(o => o.kind === 'fill' && o.color === '#9b5f3a'));
  });

  /* ---------- axe: blocking changes the pose, never the drawing ---------- */
  const axeIdle = strokesFor('axe', false);
  const axeBlock = strokesFor('axe', true);
  const longest = (recs, color) =>
    recs.filter(o => o.color === color && o.segs.length)
        .reduce((a, b) => (a && len(a.segs[0]) > len(b.segs[0]) ? a : b), null);

  const hi = longest(axeIdle, '#8b5a2b');    // the wooden haft
  const hb = longest(axeBlock, '#8b5a2b');
  ok('axe: haft found in both poses', !!hi && !!hb);
  if (hb) {
    const s = hb.segs[0];
    const dx = Math.abs(s.to[0] - s.from[0]), dy = Math.abs(s.to[1] - s.from[1]);
    ok('axe block: haft is VERTICAL', dy > dx * 3, 'dx=' + dx.toFixed(1) + ' dy=' + dy.toFixed(1));
  }
  if (hi) {
    const s = hi.segs[0];
    const dx = Math.abs(s.to[0] - s.from[0]), dy = Math.abs(s.to[1] - s.from[1]);
    ok('axe idle: haft is NOT vertical (the pose really changed)',
       dy < dx * 3, 'dx=' + dx.toFixed(1) + ' dy=' + dy.toFixed(1));
  }
  const headStrokes = r => r.filter(o => o.kind === 'stroke' && o.color === '#7f8c8d').length;
  ok('axe: the head is not redrawn when blocking (same head-stroke count)',
     headStrokes(axeIdle) === headStrokes(axeBlock) && headStrokes(axeIdle) > 0,
     headStrokes(axeIdle) + ' vs ' + headStrokes(axeBlock));

  const fists = axeBlock.filter(o => o.kind === 'fill' && o.color === '#f1c27d')
                        .flatMap(o => o.arcs).filter(a => Math.abs(a.x - 30) < 0.01);
  const ys = fists.map(a => a.y).sort((p, q) => p - q);
  ok('axe block: one fist at the TOP and one at the BOTTOM of the haft',
     ys.length >= 2 && ys[0] < -140 && ys[ys.length - 1] > -100, ys.join(','));

  /* ---------- daggers: crossed blades, handles pointing down ---------- */
  const dBlock = strokesFor('dagger', true);
  const bladeSegs = dBlock.filter(o => o.color === '#ecf0f1' || o.color === '#bdc3c7')
                          .flatMap(o => o.segs).filter(s => len(s) > 30);
  ok('dagger block: both blades are drawn', bladeSegs.length >= 2, bladeSegs.length);
  const slopes = bladeSegs.map(s => (s.to[1] - s.from[1]) / (s.to[0] - s.from[0]));
  ok('dagger block: the blades cross (one up, one down)',
     slopes.some(v => v < 0) && slopes.some(v => v > 0),
     slopes.map(v => v.toFixed(2)).join(','));
  const grips = dBlock.filter(o => o.color === '#5d4037').flatMap(o => o.segs)
                      .filter(s => len(s) > 5 && len(s) < 25);
  ok('dagger block: every grip hangs DOWNWARD (handles at the bottom)',
     grips.length >= 2 && grips.every(s => s.to[1] > s.from[1]),
     grips.map(s => s.from[1].toFixed(0) + '->' + s.to[1].toFixed(0)).join(' '));

  /* ---------- misc pose rules ---------- */
  T.pose('dagger', 'idle');
  const idleRecs = T.recordDraw(() => { ctx.save(); drawFighter(player); ctx.restore(); });
  ok('dagger idle: the off-hand blade is drawn (a dagger, not a shield)',
     idleRecs.some(o => o.segs.some(s => Math.abs(s.from[0] + 22) < 0.01 &&
                                         Math.abs(s.from[1] + 84) < 0.01)));

  T.pose('axe', 'crit');
  const p = getPose(player);
  ok('crit pose swings DOWN (a falling strike)', p.a > 0, p.a.toFixed(2));
}
