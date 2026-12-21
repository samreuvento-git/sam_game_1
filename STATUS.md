# STATUS – sam_game_1 (sword fighting duel)

_Last updated: 2026-12-22_

## Current state
- **Live:** https://samreuvento-git.github.io/sam_game_1/ (short link via `index.html`).
  Published by the GitHub Actions workflow "Publish game" (`.github/workflows/pages.yml`)
  on every push to `main` and every 2 days.
- **Modes:** vs AI, local 2P, and **Online** (rooms with a 4-letter code, PeerJS/WebRTC,
  host-authoritative). Design and details: `MULTIPLAYER_PLAN.md`.
- **Relay (TURN):** Turnix free plan. The workflow fetches fresh 7-day relay passwords
  into `turn.json` at each publish; the API token is the repo secret `TURNIX_API_TOKEN`.
  Tested 2026-12-22: Sam on a mobile hotspot joined a room at home (worked), plus a
  relay-only match on the live site (`?relay=only`).
- **Tests:** `python3 tests/run.py` (91 checks) and `python3 tests/online.py`
  (32 checks, `--peer` for real PeerJS). All green.
- **Git:** `main` is Sam's playable version. Feature work on short branches, PR, Sam merges.

## Next items
1. Guest lag: client-side prediction for the guest's own fighter (deferred until kids
   play from different homes regularly).
2. Idea-2: Elo high-score board with player accounts (notes in `MULTIPLAYER_PLAN.md`).
3. Delete merged remote branches (`multi-player`, `tests-match-new-game`, `short-link`,
   `turn-relay`) if Sam agrees.
4. Watch Turnix usage (free 10 GB/month) once friends play often.

## Waiting for Cuong / Sam
- If GitHub emails that the scheduled workflow was paused (60 days without pushes):
  Actions → "Publish game" → Enable / Run workflow.

## Last change
- 2026-12-22: PR #4 merged: Turnix relay, auto-refresh workflow, clearer join errors,
  host keeps its room after a failed join, guest timeout 25 s.
