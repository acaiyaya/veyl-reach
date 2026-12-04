# VEYL REACH

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/acaiyaya/veyl-reach/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/acaiyaya/veyl-reach/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

In 2187, the **SSV Kestrel** is the Meridian Survey’s last ship. Chart all ten sites in the Veyl system, keep the ship flying with salvage and station upgrades, and find out what happened to the colony ship *Aurora’s Promise*.

## Run locally

Run `node serve.ts` with Node 22.18+ and open http://localhost:8080. Any static server can also serve `game/index.html`. Use `?seed=N` to set the asteroid and flare seed, which defaults to 1.

## Controls

| Input | Action |
| --- | --- |
| Enter or click | Launch |
| WASD or arrow keys | Thrust in the chosen direction. Release to coast. |
| Space | Brake and disengage autopilot |
| Click space, a site, or the minimap | Set a waypoint or fly to survey range |
| E | Scan or dock nearby. Hold to mine at low speed in Korrin’s Belt. E or Esc closes the station panel. |
| F / R / S at the station | Refuel / repair / sell ore. Use the down arrow to thrust down while the panel is open. |
| 1–4 or click at the station | Buy an upgrade with its number key, or click any available station service |
| Tab | Open the named system chart |
| P / M | Pause / mute |
| R after the mission | Restart |

Hold position near a site to survey it. Return to Haven Anchorage to refuel, repair, sell ore, and buy upgrades. The Silent Choir requires the Scanner Mk II.

## Hand-in

After adding the captures named in `shots.json` to `screenshots/`, run `MAKEFUN_OUTPUT_DIR=out node main.ts`. The kit requires a cover image to produce `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=5ttpknjz&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
