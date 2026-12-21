# `sword_fighting.html` — Refactor (c): plan **and** result

**Status: DONE.** C1–C9 all landed. 93/93 checks pass, and the pixel baseline is
unchanged from the pre-refactor build.

This file used to be a plan. It is now the record of what was actually done,
because the interesting parts only became visible during the work — notably
that the *strongest* proof of a behaviour-preserving refactor is not "the tests
still pass", it is "the same tests still pass against the old file".

Final state of the file under test:

| | before | after |
| --- | --- | --- |
| total lines | 1306 | 1436 |
| JS lines | 1129 | **1258** |
| largest function | `update` **107** lines | `resolveHit` / `drawFighter` **52** lines |
| `update()` | 107 lines | **18** |
| `refreshHUD()` | 54 lines | **18** |
| `<script>` blocks / `import`s | 1 / 0 | 1 / 0 |
| checks | 63 | **93** |

It is **not** a line-count win — the file grew ~128 JS lines. That is comments
and the new constant tables. The win is that no function holds five concerns
any more, and that every balance/colour/layout number has one home.


## Ground rules that held

Behaviour-preserving: no gameplay numbers, no features, no visual changes.
Still exactly one self-contained HTML file — no modules, no bundler, no build
step. All extraction is into functions and objects inside the same script.

The guard was `tests/`, and it caught real mistakes (see *Self-inflicted*).


## What each item became

### C10 — tests became first-class files (done first, as planned)
The 63 checks lived in `/tmp/test/` and would have died on the first reboot.
Now `tests/{harness,combat,render,visual,keyboard,soak}.js` + `run.py` +
`golden.json`. `visual.js` (pixel hashing) did not exist in the plan and
earned its place immediately — see C9.

### C5 + C7 — constants and nested ternaries
`ARENA` / `BODY` / `FX` replaced scattered arithmetic (`GROUND - 195`,
`clamp(x, 80, W - 80)`, bare ring radii). `floatText` now takes one `FX.text`
preset so a colour can never be paired with the wrong font size again, and
`resolveHit`'s hit branch decides clean-vs-vulnerable once, in a `look`
descriptor, instead of four parallel ternaries. Slash radius moved into
`WEAPONS[x].slashRadius`.

Only numbers that already existed were named. No layout system was invented.

### C1 + C4 — ownership and the duplicated jump
`createFighter(x, facing, colors, weapon, maxHp, isPlayer, labels)`. All six
`f === player` sites are gone, replaced by `labels.blocked`, `labels.critPrefix`,
`labels.winTitle`, `labels.winText` and `colors.bar`. Two jump code paths became
`requestJump(f)`.

What remains is deliberate and each site is commented:
- **four** `f === ai` checks — swing re-arming and the block cooldown are
  mechanics the AI has and the player does not. That is a real asymmetry, not
  identity branching, and hiding it behind a flag would make it *less* clear.
- **one** `isPlayer` — landing screen-shake genuinely is a human-side concern.

### C6 — the HUD split
`refreshHUD()` → `paintHealthBars()`, `attackButtonLabel()`, `computeStatusText()`
over an ordered `STATUS_RULES` table. The `lastHUD` signature guard stays
**outside** all three on purpose; the comment in the file says so, because
"tidying" it into a helper would run the comparison three times a frame and let
the helpers be called without it. The rule order is load-bearing and the table
makes it reviewable as a table.

### C2 — the dagger combo, one place ⭐ the item that actually removed a bug class
`startDaggerSwing(f, w)` is the only copy of the ①→② rule; `tryPlayerAttack` and
`aiBeginAttack` both call it. They differ in *when* they swing, never in what the
combo does. The two hand-written copies had already drifted once — the "AI
infinite dagger flurry" bug was exclusively an AI-side path that re-armed its own
swings and ignored the cooldowns the player path respected.

### C3 — `update()` decomposed
`update` → `decayTimers` / `updatePlayer` / `updateAI` / `aiTryJump` /
`separateFighters` (+ existing `updateBody`, `updateAttack`, `updateEffects`).
`WALK_RATE = 13` extracted.

**The call order is preserved and commented as load-bearing**: separation runs
before attacks resolve, and the AI acts before the player. That ordering decides
who wins a simultaneous trade, so it is behaviour, not style.

### C8 — dispatch instead of `if (weapon === …)`
`WEAPON_DRAW` table; `hasCombo(f)` backed by `WEAPONS.dagger.daggerCombo = true`,
so "which weapon has a second blade" lives in the data instead of seven string
comparisons spread over combat, AI and HUD code.

### C9 — palette
`PALETTE` (16 entries) replaced 47 colour sites. The remaining 23 colour sites
(22 distinct values, mostly sky-gradient stops and one-off trim) are still
literals — naming those would add indirection without removing duplication.
Planned as *"do this last and eyeball it — no test catches a wrong hex"*. That
caveat is now **obsolete**: `visual.js` hashes 12 fixed poses, so C9 turned out to
be as provable as C1–C8. Eyeballing was still worth it, but it was not the only
line of defence.


## Self-inflicted wounds, recorded so they are not repeated

1. **The C3 splice deleted `requestJump()`.** The replacement range covered
   everything between `update()` and `updateBody()` — which is where the
   previously extracted `requestJump()` had been placed. Three suites failed with
   `requestJump is not defined`. Restored verbatim. Lesson: when splicing by line
   range, print what is inside the range first.
2. **A broken identity hack, caught by reading, not by tests.** `isPlayer: labels
   === playerLabels` while both call sites passed fresh object literals evaluates
   `false` for *both* fighters — it would have silently disabled the player's
   landing screen-shake. No pixel test covers it (shake is pinned to 0 in pose
   hashing) and no behavioural check asserts on shake. Replaced with an explicit
   `isPlayer` parameter. The general lesson: an equality check on freshly built
   literals is a bug that looks like cleverness.


## The verification result that matters most

`tests/baselines/sword_fighting.pre-refactor.html` is the archived pre-refactor
build, and `tests/run.py --game=` points the suites at any build.

```
python3 tests/run.py                                            # 93 pass, 0 fail
python3 tests/run.py --game=tests/baselines/…pre-refactor.html  # 93 pass, 0 fail
```

The **same** suites score the old file and the new file identically, and
`golden.json` matches both. Getting there required fixing a test smell: four
checks called `computeStatusText()`, a function this refactor *introduced*, so
they could not run against an older build at all. They now assert on the visible
status string through `T.hud()`. Better in general — assert on the contract, not
on the name you happened to choose while refactoring — and it is what makes the
old build gradeable.

`--bless` refuses to run together with `--game=`, so an archived baseline can
never quietly become the project's pixel truth.


## Deviations from the plan

- **C10 added `visual.js`** (12 pixel hashes) — not in the plan; it upgraded C9
  from "eyeball it" to "prove it".
- **C1 left 4 `f === ai` checks**, where the plan implied `f === player` was the
  whole problem. They are honest asymmetries and are commented.
- **The plan's own numbers drifted** (it said 63 checks, `resolveHit` at line 403,
  "34 raw hex"). Baseline facts are re-stamped above; `git` would do this for us —
  this directory is not a repository.
- **`idea.txt` was stale and is now synced.** It is split into `AS BUILT`
  (authoritative, read out of the code) and the original brief kept verbatim
  underneath, since discarding the user's stated intent would have been the wrong
  call. The superseded numbers are listed explicitly so nobody quotes them.


## Not done, on purpose

No file splitting / modules / build step. No gameplay, balance or visual changes.
No new features. No `class` rewrite of the fighters (plain objects + functions
work; converting is churn with a huge diff). `sword_fighting_claude.html`
untouched.
