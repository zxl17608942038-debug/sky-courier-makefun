# Sky Courier — Dawn Post

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zxl17608942038-debug/sky-courier-makefun/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zxl17608942038-debug/sky-courier-makefun/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original flight game built for the
[make.fun bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
You fly the dawn post between sky stations across five legs — First Light,
Amber Coast, Rose Cliffs, Violet Reach and the Night Post — each faster and
stormier than the last.

## How to play

- **Steer** with the mouse, touch, WASD or the arrow keys. Hold **Space**
  (or the mouse button) to boost; star-stamps and rings refill the tank.
- Thread the **golden rings** for points — dead centre pays a bonus and
  every ring in a row grows the combo. Gather **star-stamps** (+25).
- **Storm clouds** and **startled geese** cost one of your three hull
  hearts. Wind gusts are always telegraphed ("WIND RISING") before the
  updraft or downdraft shoves you.
- Reach the next station to deliver the mail (+250, plus 50 per spare
  heart) and fly the next, harder leg. Deliver all five legs to win.
- **P** pauses, **M** mutes the synthesised sounds, **R** restarts,
  **Enter**/click takes off and advances. Best score is kept locally.

## Run it

Plain static files, no build step, no network. Serve `game/` any way, e.g.:

```sh
node serve.ts        # then open http://localhost:8080
```

| File | Job |
| --- | --- |
| `game/index.html` | Page frame |
| `game/style.css` | Page styling |
| `game/src/main.js` | The whole game: flight model, spawns, weather, rendering, synthesised audio, screenshot states (`?shot=title\|play\|clear\|over`) |
| `main.ts` | Hand-in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The make.fun kit library, unchanged |

Verify the hand-in locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

Licensed under the MIT License (see `LICENSE`).
