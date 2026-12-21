# Session Handoff Summary — `sam_game_1` (`sword_fighting.html`)

Generated for another LLM to continue work seamlessly on `/home/samto/wsp/GAMES/sam_game_1/`.

---

## 1. Repository & Key Files
- **`/home/samto/wsp/GAMES/sam_game_1/sword_fighting.html`** — Single-file self-contained 1v1 2D fighting game (HTML/CSS/Canvas/WebAudio).
- **`/home/samto/wsp/GAMES/sam_game_1/idea.txt`** — Authoritative `AS BUILT` design & balance specification (kept in sync with `sword_fighting.html`).
- **`/home/samto/wsp/GAMES/sam_game_1/tests/`** — Automated Chrome headless test suite (`run.py`, `harness.js`, `combat.js`, `render.js`, `keyboard.js`, `soak.js`, `visual.js`, `golden.json`).

---

## 2. What the User Requested Today (Chronological)

1. **Per-character HP & initial DPS balance + sync `idea.txt`**
   - Requested Knight = `100 HP`, Viking = `125 HP`, Ninja = `85 HP`, balanced DPS, and documenting all changes in `idea.txt`.
2. **Full rebalance across all characters**
   - Reported that Ninja felt weak (*"low hp and LOW DPS"*) while Viking felt overpowered (*"HIGH HP AND HIGH DMG"*).
3. **Equalize Enemy HP across all difficulties**
   - Requested: *"make every difficulty have 100 hp"* (remove HP multipliers on Easy / Normal / Hard / Master).
4. **Stop Enemy from mindlessly charging**
   - Requested: *"the enemy now just charges at me, change that"*.
5. **UI cleanup & full-viewport layout**
   - Requested: remove `"CHOOSE YOUR FIGHT"`, add a gear icon button (`⚙️`) that reveals **Controls** and **Sound**, and make the game screen fill the whole website screen.
6. **Fix stretched canvas**
   - Reported *"the screen is strechted, fix that"*.
7. **Historically accurate Blue vs Red character designs (~1000–1700 AD)**
   - Requested distinct opposing historical factions for Blue (Player) and Red (Enemy) around `1000–1700 AD`.
8. **Historically accurate weapons (same weapon type & damage)**
   - Requested matching historical weapons for each faction without changing weapon types or damage.
9. **Menu idle animations**
   - Requested unique idle animations for each character in the menu.
10. **Dramatic match-start intro**
    - Requested: when starting a match, all customization UI disappears (difficulty, gear, character slots), picked characters grow, the center divider becomes ragged, and both do unique battle cries.
11. **Two-beat spotlight battle-cry intro**
    - Refined intro so Blue grows and does its battle cry first; then after pressing `Space` or waiting `1.5s`, Blue shrinks and Red grows to do its battle cry.
12. **Natural dagger KO & death animations**
    - Reported: *"make the death and kill animation more natural: the daggers just stand their stiffly"*.
13. **Alternating one-hand-at-a-time dagger attacks**
    - Corrected twin-dagger strikes: *"now it attacks both at a time, it has te be ONE AT A TIME first the front hand and THEN the back one"*.
14. **Win / Lose screen upgrade *(PENDING — NOT YET IMPLEMENTED)***
    - Requested: *"when you win or lose, the winning screen is lame, cheer it up and make it cool"*.
    - Only inspected (`#winner` CSS/HTML and `endMatch(winner)`); no edits were made before this summary was requested.

---

## 3. What Was Decided & Implemented

### A. Character Balance (`WEAPONS`, `updatePlayer`, `updateAI`)
- Real-fight simulation (with `BLOCK_COOLDOWN = 2.0s` and `STUN_TIME = 1.5s`) showed the old `100/125/85` setup left Ninja (`85 HP`, `7/11 dmg`) ~27% weaker than Viking (`125 HP`, `28 dmg`).
- Decided to balance on **real-fight effectiveness (`HP × Normal real DPS`)** plus reach & movement speed (`speedMult` applied symmetrically to both player and Enemy):
  - **Crusader / Saracen (`sword`)**: `hp: 100`, `dmg: 20`, `critDmg: 30`, `attackDuration: 0.35`, `cooldown: 1.0`, `reach: 0`, `speedMult: 1.0` (`20.0` raw DPS, `14.5` vs Normal, `HP×N = 1445`).
  - **Norse / Rus' (`axe`)**: `hp: 120`, `dmg: 24`, `critDmg: 36`, `attackDuration: 0.5`, `cooldown: 1.5`, `reach: 25`, `speedMult: 0.9` (`16.0` raw DPS, `12.0` vs Normal, `HP×N = 1443`).
  - **Shinobi / Samurai (`dagger`)**: `hp: 90`, `dmg: 9`, `dmg2: 13`, `critDmg: 14`, `attackDuration: 0.25`, `cooldown: 0.3`, `d2Unlock: 0.3`, `comboWindow: 0.75`, `d1Lockout: 0.45`, `reach: -15`, `speedMult: 1.15` (`30.0 / 29.3` raw DPS, `16.1` vs Normal, `HP×N = 1452`).
- Note on `d1Lockout`: kept `0.45s` in code (documented in `idea.txt`) so combo DPS stays high enough to match Knight/Viking.

### B. Difficulty HP (`DIFFICULTIES`, `enemyMaxHp`)
- Set `hpMult: 1.00` on all four tiers (`easy`, `normal`, `hard`, `master`) and `AI_MAX_HP = 100`.
- `enemyMaxHp()` computes `Math.round(WEAPONS[ai.weapon].hp * getDiff().hpMult)` — so Enemy HP equals the chosen character's base HP (`100` Knight, `120` Viking, `90` Ninja) on every difficulty, while AI speed, block rate, block respect, crit rate, attack pause, punish multiplier, and edge-wrap chance still scale by difficulty.
- *(Note for next LLM: if the user literally wants flat `100 HP` even for Viking/Ninja enemies, change `enemyMaxHp()` to return `100`.)*

### C. Smarter Enemy Spacing (`updateAI`, `createFighter`, `resetMatch`)
- Replaced constant forward charging with a tactical footsie state machine (`aiMode`, `aiModeTimer`):
  - Commits forward when `player.vulnTime > 0 || player.stunTime > 0` or when dagger ② follow-up is ready.
  - Holds or steps back (`-dirToPlayer`) when `player.blockTime > 0` or `player.attacking`.
  - Disengages to safe spacing (`fighterReach(player) + 18`, capped at `340px`) while `attackCooldown > 0.25s`.
  - Cycles between `hold`, `retreat`, `approach`, and `flank` (edge-wrapping) in neutral range.
  - Uses `-dirToPlayer` for all retreats so backing off stays wrap-safe near arena edges.

### D. Full-Viewport 16:9 Layout & Gear Menu
- Hid `<h1>` and `.status` (`display: none`; `#status` kept in DOM for `refreshHUD()` / tests).
- Locked `.stage` to exact `16:9` centered in `.container` (`width: min(100vw, 177.7778vh); height: min(100vh, 56.25vw);` on `#070d1c`) to fill the viewport without stretching.
- Removed `"CHOOSE YOUR FIGHT"` banner from `drawFullMenu()`.
- Added top-center `#settingsWrap` with circular gold gear button (`#settingsBtn`) toggling `#settingsMenu` containing `#keybindsBtn` (`⌨️ Controls`), `#soundBtn` (`🔊 Sound`), and `#restartBtn` (`↻ Restart`). Stops pointer propagation so clicking it never triggers an attack.

### E. Historical Factions & Weapons (~1000–1700 AD)
Implemented distinct Blue vs Red silhouettes (`drawTorsoAndHead`, `drawLegs`, `drawLamellarRows`, `drawRoundShield`) and faction-matched weapons (`drawBlade`, `drawAxe`, `drawRoundedDagger`, `drawIdleSecondDagger`, `drawBlockingExtras`), reflected in `MENU_CHARS`:
- **Sword & Shield (~1100–1291 AD, Crusades):**
  - Blue **Crusader**: chainmail, blue surcoat w/ white & gold cross, Great Helm, cross shield (`r = 22`), straight Arming Sword.
  - Red **Saracen**: crimson kaftan w/ gold sash, conical spangenhelm + mail aventail + crimson/gold turban, crescent buckler (`r = 22`), pointed boots, curved Shamshir/Kilij sabre.
- **Two-Handed Axe (~1000–1100 AD):**
  - Blue **Norse**: chainmail, wolf-fur mantle, braided red beard, Gjermundbu spectacle helm (no horns), double-headed bearded axe w/ iron langets.
  - Red **Rus'**: crimson/bronze lamellar armor, pointed gilded shishak w/ crimson horsehair crest & mail aventail, dark beard, Rus' Berdiche crescent poleaxe.
- **Twin Daggers (~1550–1600 AD, Sengoku Japan):**
  - Blue **Shinobi**: dark indigo tunic, *zukin* hood & *fukumen* mask, blue *obi* & *kyahan* wraps, curved *kunai*-style blades w/ iron ring pommels.
  - Red **Samurai**: crimson lacquered *do* lamellar w/ gold *odoshi* & *sode*, dark iron *menpo*, *kabuto* w/ gold *kuwagata* horns & *shikoro*, *suneate* shin guards, curved *wakizashi/tanto* blades w/ gold *tsuba* discs & crimson *tsuka* hilts.

### F. Menu Idle Animations & Two-Beat Intro
- **Menu idle (`getMenuIdle()`):** all 6 warriors have distinct looping idle motions (`previewDummy.menuIdle = true`), keeping legs planted while torso/head/arms/weapons/shields animate.
- **Two-beat battle-cry intro (`gameState === 'intro'`, `startMatchIntro()`, `advanceIntro()`, `updateIntro()`, `drawIntro()`, `drawRaggedSeam()`, `playBattleCry()`, `getCryPose()`, `BATTLE_CRIES`):**
  - Triggered by canvas `START MATCH` / `Enter` (hidden `#startMatchBtn.click()` still jumps directly to `'fighting'` for tests).
  - Hides `#settingsWrap` and all menu UI; splits the center divider into a ragged crackling lightning rift.
  - **Beat 0 (Blue):** Blue grows (`0.94× → 1.98×`) and shouts (`DEUS VULT!`, `VALHALLA!`, `KIAI!`) with WebAudio synth; advances on `Space`/`Enter`/click or `1.5s`.
  - **Beat 1 (Red):** Blue smoothly shrinks via `introBlueFocus`/`introRedFocus` while Red grows (`0.94× → 1.98×`) and shouts (`FOR SALADIN!`, `ZA RUS'!`, `KAKUGO!`); advances on `Space`/`Enter`/click or `1.5s` into `'fighting'`.

### G. Dagger KO/Death & Alternating One-Hand Attacks
- **Dagger KO finisher (`Shadow Flurry` in `getBodyMotion`, `updateFinisher`, `getFinisherPose`, `drawFinisherBehind`):** added coiled crouch wind-up, pumping-leg dash with crouched blade-streak afterimages, braking skid, sheathing arc, snap-burst flick, and hit-flinches on the loser during slashes (`0.20s`, `0.34s`, `0.48s`).
- **Dagger death (`drawKneelingDeath`):** upgraded Shadow Smoke Collapse with two-joint knee buckle, head whip lag, inertial arm lag before limp settle, secondary bounce, and faction-accurate dropped blades (`isSamurai`).
- **Alternating stabs (`POSES.dagger0`, `dagger1FrontHold`, `dagger1Off`, `daggerCritOff`, `getOffDaggerPose`):**
  - Stab ① (`activeDagger === 0`): front hand thrusts high, back hand stays coiled behind.
  - Stab ② (`activeDagger === 1`): back hand thrusts low, front hand tucks back guarding.
  - Falling crit: staggered front-then-back follow-through.

---

## 4. Constraints & Test Notes
- **Preserved hooks for `tests/`:** hidden `#menuOverlay`, `#weaponSelect`, `#startMatchBtn`, `#winner`, `#winnerTitle`, `#winnerText`, `#playAgainBtn`, `#status`, `BOOT_TAIL` (`resetMatch(false);\nrequestAnimationFrame(loop);`), `r = 22` round shield coordinates, idle off-hand dagger at `(-22, -84)`, and zero `ctx.clip()` calls.
- **`tests/combat.js` & `tests/keyboard.js`:** updated expected flat/crit damages (`20/24/9/13`), axe crit cooldown (`2.25s`), and `100` Enemy HP assertions.
- **Verification environment limitation:** Chrome/Chromium is not on `PATH` in this sandbox, so `python3 tests/run.py` could not run. All JS edits were verified via Python syntax/bracket/token checks. Local run needed: `python3 tests/run.py --bless`.

---

## 5. Immediate Next Task for the Next LLM
1. **Implement the pending Win / Lose screen redesign** in `sword_fighting.html` (`#winner` CSS/HTML + `endMatch(winner)` + `idea.txt` update), keeping `#winner` (`display: flex` on KO, `.delay-show` during finisher), `#winnerTitle`, `#winnerText`, and `#playAgainBtn` intact for tests.
2. Have the user (or a local environment with Chrome) run `python3 tests/run.py --bless` to verify all tests and update visual baselines.
