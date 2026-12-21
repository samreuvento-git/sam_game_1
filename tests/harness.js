/* Shared test helpers for the sword_fighting.html suites.
   ---------------------------------------------------------------------------
   This file is concatenated INTO the game's <script> scope by tests/run.py,
   so it may reference the game's top-level bindings (player, ai, WEAPONS,
   update, draw, ...) by bare name. Those references are only evaluated when
   a helper is CALLED, which is always after the game script has run.

   A suite defines global.run(); the report is written at the end.
   --------------------------------------------------------------------------- */
(function () {
  const lines = [];
  let pass = 0, fail = 0;

  function ok(name, cond, extra) {
    if (cond) { pass++; lines.push('PASS ' + name + (extra === undefined ? '' : '  [' + extra + ']')); }
    else { fail++; lines.push('FAIL ' + name + (extra === undefined ? '' : '  [' + extra + ']')); }
  }

  const F = 1 / 60;
  const frames = n => { for (let i = 0; i < n; i++) { update(F); draw(); } };
  const tick = n => { for (let i = 0; i < n; i++) update(F); };

  // A real synthetic key event, so keyboard bindings are tested as the browser
  // delivers them (including the `repeat` flag).
  function press(code, repeat) {
    const ev = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    if (repeat) Object.defineProperty(ev, 'repeat', { value: true });
    window.dispatchEvent(ev);
  }

  // A clean fighting state with the AI present but passive, so one sub-test
  // measures exactly one thing.
  function fresh(playerWeapon, aiWeapon) {
    resetMatch(true);
    forceWeapon('player', playerWeapon);
    forceWeapon('ai', aiWeapon || 'sword');
    player.maxHp = WEAPONS[player.weapon].hp;
    ai.maxHp = enemyMaxHp();
    player.x = 300; ai.x = 400;
    [player, ai].forEach(f => {
      f.hp = f.maxHp; f.ko = false; f.attacking = false; f.attackTime = 0; f.hasHit = false;
      f.critAttack = false; f.stunTime = 0; f.blockTime = 0; f.blockSuccess = false;
      f.vulnTime = 0; f.attackCooldown = 0; f.grounded = true; f.airY = 0; f.vy = 0;
    });
    ai.blockCooldown = 0;
  }
  // Weapon switch that bypasses the (separately tested) mid-match lock.
  function forceWeapon(which, w) {
    applyWeapon(which, w);
    WEAPON_BUTTONS[which].forEach(p =>
      document.getElementById(p[0]).classList.toggle('selected', p[1] === w));
  }
  // AI frozen in place: no swings, no reactive blocks.
  function freezeAI() { ai.stunTime = 999; ai.blockCooldown = 999; }

  // Force a HUD repaint and hand back the status line the player would read.
  // `lastHUD` is the signature guard that stops 60Hz DOM writes, so it has to
  // be cleared to observe a change made behind the harness's back.
  // Assert through THIS rather than a helper like computeStatusText(): the
  // visible string is the contract, and naming a refactor-introduced internal
  // here would stop the suite being able to run against older builds.
  function hud() {
    lastHUD = '';
    refreshHUD();
    return statusEl.textContent;
  }

  // Put one fighter into a fixed, fully deterministic pose for rendering tests.
  function pose(weapon, mode) {
    resetMatch(true);
    applyWeapon('player', weapon);
    player.phase = 1.0;                       // idle bob depends on it
    player.x = 300;
    player.stunTime = player.vulnTime = player.blockTime = 0;
    player.attacking = false; player.critAttack = false;
    player.attackCooldown = 0; player.grounded = true; player.airY = 0;
    player.moving = false; player.walkPhase = 0; player.hitFlash = 0;
    player.activeDagger = 0;
    time = 0.3; shake = 0; particles = []; texts = [];
    if (mode === 'block') player.blockTime = 0.5;
    if (mode === 'attack') {
      player.attacking = true;
      player.attackTime = WEAPONS[weapon].attackDuration * 0.62;
      player.hasHit = true;
    }
    if (mode === 'crit') {
      player.attacking = true; player.critAttack = true;
      player.attackTime = WEAPONS[weapon].critDuration * 0.55;
      player.attackDuration = WEAPONS[weapon].critDuration;
      player.hasHit = true;
    }
  }

  // Wrap the 2d context and record each stroke()/fill() together with the
  // colour used, so a specific part of the weapon can be isolated instead of
  // guessed from segment lengths.
  function recordDraw(fn) {
    const recs = [];
    let path = [], last = null;
    const NAME = { m: 'moveTo', l: 'lineTo', a: 'arc', q: 'quadraticCurveTo',
                   s: 'stroke', f: 'fill', b: 'beginPath', r: 'rect' };
    const orig = {};
    Object.keys(NAME).forEach(k => { orig[k] = ctx[NAME[k]]; });
    ctx.beginPath = function () { path = []; last = null; orig.b.apply(ctx, arguments); };
    ctx.moveTo = function (x, y) { last = [x, y]; path.push({ kind: 'M', pts: [x, y] }); orig.m.apply(ctx, arguments); };
    ctx.lineTo = function (x, y) { if (last) path.push({ kind: 'L', from: last, to: [x, y] }); last = [x, y]; orig.l.apply(ctx, arguments); };
    ctx.quadraticCurveTo = function (cx, cy, x, y) { if (last) path.push({ kind: 'Q', from: last, to: [x, y] }); last = [x, y]; orig.q.apply(ctx, arguments); };
    ctx.arc = function (x, y, r) { path.push({ kind: 'A', x, y, r }); last = null; orig.a.apply(ctx, arguments); };
    ctx.rect = function (x, y, w, h) { path.push({ kind: 'R', x, y, w, h }); orig.r.apply(ctx, arguments); };
    ctx.stroke = function () { recs.push({ kind: 'stroke', color: ctx.strokeStyle, segs: path.filter(p => p.kind === 'L' || p.kind === 'Q'), arcs: path.filter(p => p.kind === 'A') }); orig.s.apply(ctx, arguments); };
    ctx.fill = function () { recs.push({ kind: 'fill', color: ctx.fillStyle, segs: path.filter(p => p.kind === 'L' || p.kind === 'Q'), arcs: path.filter(p => p.kind === 'A') }); orig.f.apply(ctx, arguments); };
    try { fn(); } finally { Object.keys(NAME).forEach(k => { ctx[NAME[k]] = orig[k]; }); }
    return recs;
  }

  // Pixel fingerprints collected by tests/visual.js; compared by run.py
  // against tests/golden.json.
  const hashes = [];
  const addHash = (name, value) => hashes.push(name + ' ' + value);

  let reported = false;

  window.T = {
    ok, frames, tick, press, fresh, forceWeapon, freezeAI, pose, recordDraw, F, hud,
    addHash,
    len: s => Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]),
    // exact canvas hash — see tests/README.md
    canvasHash() {
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let h = 0x811c9dc5;
      for (let i = 0; i < d.length; i += 4) {
        h = ((h ^ d[i]) * 0x01000193) >>> 0;
        h = ((h ^ d[i + 1]) * 0x01000193) >>> 0;
        h = ((h ^ d[i + 2]) * 0x01000193) >>> 0;
      }
      return ('0000000' + h.toString(16)).slice(-8);
    },
    // Writing the report is the runner's job, not each suite's: a suite that
    // forgets to call it would silently report nothing. report() is therefore
    // idempotent, and run.py calls it again after run() no matter what.
    report() {
      if (reported) return fail;
      reported = true;
      const head = 'RESULT-BEGIN\n' + lines.join('\n');
      const tail = hashes.length
        ? '\nHASHES-BEGIN\n' + hashes.join('\n') + '\nHASHES-END' : '';
      document.getElementById('results').textContent =
        head + tail + '\nRESULT-END\nTOTAL ' + pass + ' pass, ' + fail + ' fail';
      return fail;
    }
  };
})();
