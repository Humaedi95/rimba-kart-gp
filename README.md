# Rimba Kart GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Humaedi95/rimba-kart-gp/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Humaedi95/rimba-kart-gp/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original top-down kart racer for the desktop browser, built for the
[make.fun best kart racer game bounty](https://make.fun/c/best-kart-racer-game-20261222-1600).
Eight karts race the Coconut Coast Circuit: drift the sweepers to charge a
boost, grab `?` boxes for chili boosts, coconuts, peels, starfruit shields
and a monsoon gust, and find the bamboo shortcut through the hairpin.

## Play

Static files, no build step, no network. Serve `game/` with any static
server, or run:

```sh
node serve.ts   # http://localhost:8080
```

- **Drive:** Arrow keys / WASD
- **Drift + boost:** hold Shift through a corner, release for boost
- **Use item:** Space, E, or mouse click
- **Pause / restart / mute:** P / R / M · laps 1/2/3 on the title screen

## Layout

- `game/` — the playable game (`index.html` + `src/` modules: track, karts,
  items, AI, audio, input, render, main)
- `screenshots/` — real renders of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed. All art, names and sounds are original and generated in code.
