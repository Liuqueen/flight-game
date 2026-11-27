# Coastal Courier

A dawn mail run in a small red-and-cream plane, the Kite. Take off from
North Field, thread eight rings down a coastal valley — sea on the left,
a river, patchwork fields and Harrow Town below, the far ridge ahead —
then set her down gently on South Field before the fuel runs out.

- **Fly:** arrow keys or WASD to pitch and bank, Shift / Ctrl for throttle,
  mouse steers too, B for airbrakes. P pauses, R restarts, M mutes.
- **Score:** 100 points a ring, plus a landing bonus, what fuel is left,
  and time under the 300-second par. A hard touchdown damages the Kite;
  three of those end the run. The best score is kept in the browser.
- **Under the hood:** plain Canvas 2D and ES modules, no libraries, no
  network, no assets — the terrain, the town, the rings and the instruments
  are all drawn by the code in `game/src/`. Sound is procedural WebAudio.

Play it with any static server, for example from this directory:

```console
node serve.ts   # serves game/ on http://localhost:8080
```

Hand it in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`,
which copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`.

Built for make.fun's "Make the best flight game" bounty:
[the bounty page](https://make.fun/bounty/best-flight-game-20261126-0057).

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Liuqueen/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Liuqueen/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
