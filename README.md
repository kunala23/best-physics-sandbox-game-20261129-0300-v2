# best-physics-sandbox-game-20261129-0300-v2

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kunala23/best-physics-sandbox-game-20261129-0300-v2/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kunala23/best-physics-sandbox-game-20261129-0300-v2/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Tumbang! is a physics sandbox game: build towers, bridges and machines from beams, planks, boxes, balls, wheels, ropes and bombs on a hand-written Verlet particle engine, then knock them down, drive a cart across your own bridge, or just play in free mode.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome and play. No build step, no network: every file the game loads sits under game/.

## How it plays

- **Menara Runtuh** — knock every gold block off the pedestal with 3 bombs and 5 balls.
- **Jembatan** — build a bridge across the chasm within a 26-part budget, then send the cart across.
- **Bebas** — free play: unlimited parts, a rope swing, and things to break.
- Build with the toolbar (keys 1–9), drag beams and ropes, grab any part with the mouse and pull it, click a bomb to light its fuse. Constraints glow red as they strain and snap when overloaded; bombs throw a radial blast with fire and screen shake.

## Layout

- `game/` — the playable game as static files (`index.html`, `style.css`, `src/` one file per job: config, random, physics, parts, world, audio, input, render, shots, main).
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`, then re-reads the dossier to verify it.
- `screenshots/` — 4 real renders of the game's own code (collapse, build, flight, free play), taken in headless Chrome via `shots.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=t1ajmem7&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
