# Tests for `sword_fighting.html`

```bash
python3 tests/run.py            # every suite, and diff pixels against golden.json
python3 tests/run.py combat     # one suite
python3 tests/run.py --bless    # re-record the pixel baseline (only for intended changes)
python3 tests/run.py --game=F   # run the suites against a different build
```

`--game` is how you prove a refactor changed nothing: point it at
`tests/baselines/sword_fighting.pre-refactor.html` and the same 93 checks plus all
12 pixel hashes must still pass. It refuses to combine with `--bless`, so an
archived build can never quietly become the project's baseline.

Requires Google Chrome or Chromium on `PATH`. No other dependencies, no build step.
Exit code is `0` when green, `1` on any failure **or** any pixel regression.

### Online play

```bash
python3 tests/online.py           # a scripted online match, no internet needed (~5 s)
python3 tests/online.py --peer    # the same over the real PeerJS/WebRTC connection
```

`online.py` serves the project on a local web server and opens
`online_e2e.html`, which loads the game twice (host + guest) in iframes,
connects them, and plays a match with real key presses: lobby, fighter picks,
map screen, intro, movement, hits on both sides, KO, winner messages, back to menu, leaving
(32 checks). Headless Chrome hardly ever paints, so the page drives each copy's
`frame()` itself instead of relying on `requestAnimationFrame`.

## Layout

| File | Checks | Covers |
| --- | --- | --- |
| `harness.js` | — | shared helpers, exposed as `T`. Not a suite. |
| `combat.js` | 50 | match flow, weapon lock, flat damage, crits + 1.5s cost, the dagger ①→② combo ladder, blocking/stun/vulnerability, AI aggression, KO, restart, HUD priority order |
| `render.js` | 20 | asserts on the actual canvas **draw calls**: shield ownership and its move to the front, axe haft verticality, crossed daggers with handles down, crit angle |
| `visual.js` | 4 + 12 hashes | FNV-1a fingerprint of 12 fixed poses, compared to `golden.json` |
| `keyboard.js` | 15 | the control map via real `KeyboardEvent`s, auto-repeat suppression, a match winnable with no mouse |
| `soak.js` | 4 | all 8 weapon pairs reach a KO, turtling loses, < 6 ms/frame |

## How it works

The game is one self-contained HTML file with no module system, so `run.py`
**concatenates each suite into the game's `<script>` scope**. That gives suites bare
access to `player`, `ai`, `WEAPONS`, `update`, `draw`, `tryPlayerAttack`, … with no
changes to the game. A throwaway file is written to `/tmp`; the real file is never
modified.

The game's boot tail (`resetMatch(false); requestAnimationFrame(loop);`) is replaced so
the render loop does **not** run. Suites drive `update(1/60)` / `draw()` by hand, which
is what makes them deterministic. Results are written to a `<pre id="results">` element
and scraped from `--dump-dom`.

Two gotchas already paid for — do not reintroduce them:

- The `<pre id="results">` must be inserted **before** the game's `<script>`, or
  `getElementById` returns null and the suite silently reports nothing.
- Reporting is the runner's job. `T.report()` is idempotent and `run.py` always calls it
  after `run()`, even if the suite threw part-way, so a crash yields partial results
  rather than an empty, misleading page.

## Writing a suite

Define a global `function run()`, assert with `T.ok(name, cond, extraValue)`, and let the
runner report.

```js
function run() {
  T.fresh('axe');            // clean fighting state, AI present but passive
  T.freezeAI();              // AI cannot swing or counter-block
  tryPlayerAttack();
  T.frames(30);              // update + draw at exactly 1/60s
  T.ok('axe hit = 28', ai.hp === 150 - 28, ai.hp);
}
```

Helpers on `T`: `ok frames tick press fresh forceWeapon freezeAI pose recordDraw
canvasHash addHash report len F hud`. See `harness.js`.

**Assert on what the player sees, not on a helper's name.** Read the status line
through `T.hud()` rather than calling something like `computeStatusText()`. The
visible string is the contract; naming a function that a refactor merely introduced
makes the suite unable to run against any earlier build. This happened for real and
cost the ability to score the pre-refactor file until it was fixed.

## The pixel baseline (`golden.json`)

`visual.js` renders 12 fixed poses (`sword|axe|dagger` × `idle|block|attack|crit`) and
hashes the RGB canvas. This is what makes colour/layout refactors provable: a wrong hex
is still a plausible colour, so `render.js` cannot catch it, but a hash moves.

- **Determinism is load-bearing.** `drawBackground()` is time-driven (clouds, torch
  flicker) and `drawFighter()` jitters while `shake > 0`, so `T.pose()` pins `time`,
  `shake`, `particles`, `texts` and the fighter's `phase`, and the AI is parked at
  `x = 99999` so only the player is in frame. Verified stable across separate Chrome
  processes.
- **Only bless intentional visual change.** `--bless` silently overwrites the baseline,
  which can erase a regression you just introduced. Check the diff of `golden.json`.
- Verified to actually catch things: changing the axe haft from `#8b5a2b` to `#8b5a2c`
  fails 4 axe poses and leaves sword/dagger untouched.

## Relationship to the refactor, and `baselines/`

These suites are the definition of "behaviour preserved" for the items in
`sword_fighting.refactoringIdea.md`. A refactor is correct when every check passes
with the same observed **values** — not just the same PASS count. If a number moves
(axe hit stops being exactly 28, a soak match stops resolving in 4–7s), the refactor
changed behaviour and is wrong.

`baselines/` archives the build from before that refactor, together with the
`golden.json` recorded from it (the two files are identical to today's hashes —
the refactor moved no pixels). Two things keep it honest rather than decorative:

```bash
python3 tests/run.py --game=tests/baselines/sword_fighting.pre-refactor.html
diff tests/baselines/golden.pre-refactor.json tests/golden.json
```

If a future refactor wants to claim the same thing, it can run the same experiment
instead of asserting it. `--bless` is refused when `--game` is used, so archiving a
build can never mutate the project's baseline.
