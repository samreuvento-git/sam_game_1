# Online 2-player mode: implementation plan

Goal: two people on different computers fight each other in `sword_fighting.html`,
over the internet, with nothing to install: open a link, share a room code, fight.

Branch: `multi-player`. Each step below is one pull request into `main`, and keeps
`python3 tests/run.py` green.

## Status (2026-12-21)

Steps 3–5 and most of step 7 are built on this branch: Online mode with rooms,
nicknames, fighter picks, the full match over WebRTC, a ping badge, "connection lost"
handling and the match-result record. `python3 tests/online.py` plays a scripted online
match (26 checks, also over real PeerJS with `--peer`); the 91 existing checks still pass.

Changed from the plan while building:
- **Step 1 was not needed.** Local 2P already feeds Red through `p2Keys`,
  `p2JumpBuffer`, `tryFighterAttack(ai)` and `tryFighterBlock(ai)`, so the guest's
  messages drive exactly those. An online match *is* 2P mode with Red's keyboard far away.
- **Step 2 was not needed.** The guest blends snapshots by arrival time, so the host can
  keep its variable frame time. One frame's work moved into `frame()` (tests call it)
  and a negative frame time is now treated as zero.
- **Events are recorded by wrapping functions**: the `NET_REPLAYED` list (sounds,
  particles, text, intro / KO / menu flow). Only the outermost call is sent.

Tested by hand (2026-12-21): two laptops on the same home Wi-Fi, and one laptop on home
Wi-Fi with the other on a mobile hotspot, in both directions (either side creating the
room). All connected directly, without a relay. Delay is noticeable, more so over the
hotspot; speed work is deferred until the kids play from different homes.

Found and fixed while testing:
- PeerJS's built-in TURN relays (eu-0/us-0.turn.peerjs.com) and the free Open Relay no
  longer exist, so the game uses STUN only (`NET_ICE_SERVERS`). If a pair of networks
  can't connect, the error's Details line shows the routes each side offered; the fix
  then is a TURN relay (Cloudflare preferred: free tier, short-lived credentials).
- A room refused every join after one failed attempt. Fixed.
- A hidden host page (another window on top, another tab) froze the match for both
  players. A worker timer now keeps `frame()` running while hidden.
- `?net=tabs` (test mode) only connects tabs of one browser; the room window says so.

## Relay (TURN) for strict networks (2026-12-22)

On GitHub Pages, Sam on a mobile hotspot could not connect to Cuong at home: the
carrier's NAT blocks direct WebRTC, so a TURN relay is needed. Cloudflare and Metered
ask for a payment card, so the relay is **Turnix** (turnix.io, free plan, no card).

- The Turnix API token is a secret and never goes in the repo or the page. It is a
  GitHub repository secret, `TURNIX_API_TOKEN`.
- Turnix hands out **temporary relay passwords** (7 days). Each request gives a new
  set, so they are simply renewed: the workflow `.github/workflows/pages.yml` publishes
  the site on every push to main and every 2 days, each time with fresh passwords in
  `turn.json` (made by `tools/refresh-turn.sh`, not kept in git). That file is public
  on purpose: browsers always receive relay passwords; these only relay, until expiry.
- If Turnix is down the workflow fails, the site stays as it was (its passwords still
  have days left) and GitHub emails the owner.
- GitHub pauses scheduled workflows in a public repo after 60 days without any push
  (it emails first). Then: Actions → "Publish game" → Enable / "Run workflow".
- Once expired, the game quietly falls back to direct connections (the error's Details
  line says "relay passwords expired on …").
- One-time setup by Sam (owner only): add the secret, and Settings → Pages → Source:
  "GitHub Actions".
- The game loads `turn.json` when going online (4 s limit; without it: STUN only).
- `?relay=only` forces all traffic through the relay, to test that the relay works.
  Tested 2026-12-22: a full match between two Chromes, relay only (ping ~40 ms via
  Frankfurt).
- Also fixed: a join that failed early now says why, with the Details line (it used to
  say only "Connection lost."), and the host keeps its room open (it used to close it).
  The guest now waits 25 s instead of 15 s.

Still open: guest movement prediction (lag), and a test between two real homes.

---

## 1. Key decisions

| Question | Choice | Why |
| --- | --- | --- |
| Who runs the fight? | **Host-authoritative.** The player who creates the room (the *host*, Blue) runs the real game. The other player (the *guest*, Red) only sends key presses and draws what the host sends back. | The game uses `Math.random` in ~50 places and a variable frame time, so two copies of the game would drift apart. With one copy there is nothing to keep in sync and no cheating. |
| How do the two computers talk? | **WebRTC data channel**, through the free [PeerJS](https://peerjs.com) library and its free public matchmaking server. | Direct computer-to-computer connection, low delay, no server of our own to run or pay for. |
| Where is the game hosted? | **GitHub Pages** from this repo (it is public). | Free, and gives a link to send to a friend. WebRTC needs `https://`, which Pages provides. |
| Stay a single HTML file? | **Yes.** PeerJS is loaded from a CDN only when someone picks "Online", so the offline game and the tests never need the internet. | Keeps the project simple and the tests offline. |

**Trade-offs we accept for version 1**
- The host has a small advantage: their actions apply instantly, the guest's arrive
  one network trip later (typically 20–80 ms in Europe). Fine between friends; step 7
  softens it for the guest's own movement.
- About 1 connection in 10 fails on strict networks (some school or company Wi-Fi)
  without a relay ("TURN") server. Version 1 shows a clear error; a relay can be added later.
- WebRTC lets the two players see each other's IP address. Only share room codes
  with people you know.

---

## 2. How it works

```
   HOST (Blue)                                   GUEST (Red)
   ───────────                                   ───────────
   keyboard ─► Blue inputs ─┐                    keyboard ─► Red inputs
                            ▼                                    │
   Red inputs ◄──────── network ◄──────── { left, right, jump, attack, block } (every frame)
        │
        ▼
   update(1/60)  ← the only real game
        │
        ├─► draw() on host screen
        └─► snapshot { fighters, gameState, intro, finisher, events } ──► network ──► apply snapshot
                                     (30 times a second)                           draw() on guest screen
```

- **Inputs, not positions**, travel from guest to host: "left is held", "attack was
  pressed". The host feeds them to Red exactly like local 2P does today
  (`updateHumanFighter(ai, p2Keys, …)`, `tryFighterAttack(ai)`).
- **Snapshots** travel from host to guest: both fighters' fields, `gameState`, intro and
  finisher state, plus a list of one-off **events** since the last snapshot (hit sound,
  battle cry, particles, floating text). The guest replays events locally, so it gets
  the same sounds and effects without syncing every particle.
- The guest blends between the last two snapshots so movement looks smooth at 60 fps.

---

## 3. Steps

Each step lists what changes and how we know it works.

### Step 1: Inputs as data (no network yet)
Today the keyboard handler calls game functions directly (`tryFighterAttack(ai)` on `'`).
Change it so each side has an **input record** that `update()` reads:
`{ left, right, jump, attack, block }` for Blue and for Red.
- Keyboard → fills the record. AI → fills Red's record. Later, network → fills Red's record.
- Online, both players use the normal 1P controls (A/D/W, J or click, F) on their own
  keyboard; whose fighter they drive depends only on host or guest.
- **Done when:** all existing tests pass unchanged; new `combat` checks drive both
  fighters only through input records.

### Step 2: Fixed 60 Hz game clock
`loop()` passes a variable `dt` today. Run `update(1/60)` a whole number of times per
frame (an "accumulator"), and draw once.
- Makes host and guest agree on what "one frame" is, and makes snapshots line up.
- **Done when:** tests pass; the game feels the same on 60 Hz and 144 Hz screens.

### Step 3: Snapshot and events
- `saveSnapshot()` → a plain object with everything the screen depends on;
  `applySnapshot(s)` → puts it back. Keep it small: only fields that change.
- Route effects through one `emit(event)` function (`playHit`, `playBattleCry`,
  `floatText`, `spawnParticles`, `startFinisher`), so the host can record them.
- **Done when:** a new `net` test suite checks that saving, changing, then applying a
  snapshot redraws the exact same pixels (same hash), at several moments of a match.

### Step 4: Connection layer with a test version
One small interface: `connect(roomCode)`, `send(msg)`, `onMessage(fn)`, `onClose(fn)`.
Two implementations:
- **Tab-to-tab** (`BroadcastChannel`): two tabs of the same browser on one computer.
  For development: test online play with no internet and no second computer.
- **PeerJS** (WebRTC): the real one.
- **Done when:** a full match plays between two tabs on one laptop.

### Step 5: Online lobby in the menu
- Game-mode menu gets a third choice: **Online**, then **Create room** or **Join room**.
- Create: shows a short room code (e.g. `SWORD-4821`) and "Waiting for friend…".
- Join: type the code.
- Each player picks **their own** character in their own menu; choices are sent across;
  both press **Ready**; the host starts the battle-cry intro for both.
- Difficulty is hidden (as in local 2P). **Rematch** returns both to the lobby.
- **Done when:** two people on different networks can connect, pick, fight and rematch.

### Step 6: Publish on GitHub Pages
- Sam turns on Pages: repo **Settings → Pages → Deploy from branch `main`**.
- Link to share: `https://samreuvento-git.github.io/sam_game_1/sword_fighting.html`
  (optionally rename to `index.html` for a shorter link).
- **Done when:** the link works on both computers.

### Step 7: Make it feel good
- **Ping display** in the corner (e.g. `42 ms`) and a "Connection lost" screen
  with **Back to menu**, instead of a frozen game.
- **Guest movement prediction:** the guest moves their own fighter immediately, then
  gently corrects to the host's position. Attacks and hits stay host-decided.
- Pause the match if one side's tab is hidden for more than a few seconds.
- **Done when:** a 10-minute session between two homes has no freezes and the guest
  says it feels responsive.

### Later (not in version 1)
- Relay (TURN) server for strict networks.
- Fairer timing for the host (delay their inputs by half the ping).
- Spectators, best-of-3, public room list.

### Prepare for idea-2: high-score board with player ratings
Idea-2 (accounts plus an Elo-style rating board) comes after this plan is done. It needs a
hosted backend (e.g. Supabase or Firebase: login, database, security rules, free tier).
Three things to build in now, so it slots in later without a rewrite:
1. **Nickname in the lobby** (step 5). Each online player types a name; later it
   becomes their account name.
2. **One "match finished" message** at the end of every online match:
   `{ blue: {nick, character}, red: {nick, character}, winner, durationSec }`.
   Later the same message is stored and fed into the rating calculation.
3. **Connection code stays in one module** (step 4), so the backend could later also
   do the matchmaking and replace the PeerJS server.

Points to settle when idea-2 starts:
- **Rating formula:** Elo (simple, ~20 lines) or Glicko-2 (fairer with few games).
- **Cheating:** a page can be edited to report fake wins. Count a result only when both
  players' games report the same one.
- **Children's data (GDPR):** prefer nicknames without email, or "Sign in with Google".

---

## 4. Testing

- Existing suites stay green after every step (they never touch the network).
- New `net` suite (step 3): snapshot round-trips and event replay, offline.
- Manual check for steps 4–7: two tabs on one laptop, then two computers on two
  different home networks, then one player on a phone hotspot (a "hard" network).

## 5. Open questions for Sam and Cuong

1. Is it OK to depend on the free PeerJS matchmaking server? (No account needed;
   if it is ever down, online mode is down until we switch to another.)
2. Should the host always be Blue, or can each player pick a side?
3. Turn on GitHub Pages for the repo (step 6)? This makes the game playable by
   anyone with the link.
