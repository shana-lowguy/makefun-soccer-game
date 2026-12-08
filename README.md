# makefun-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/shana-lowguy/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/shana-lowguy/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Harbor Lights Soccer — an original five-a-side arcade soccer game. Harbor Lights (blue) host the Cliff Rovers (red) under the floodlights for a 2:00 match: dribble, pass, shoot, press, and mind your stamina — sprinting drains it, and tired legs shoot wide and run slow. The crowd in the stands bounces when the ball crosses the line, the keeper reads shots and dives at them, and the full-time whistle brings a result screen with the final score and match stats.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static server and open `game/index.html`. No build step, no network requests, no assets beyond the files in `game/`.

## Controls

- **WASD / Arrow keys** — move your player (gold ring)
- **SHIFT** — sprint (drains stamina; the bar above your player shows it)
- **SPACE** — pass to a teammate (click a spot to pass toward it with right-click)
- **CLICK or X** — shoot at goal (aims at the goal mouth where your mouse points)
- **TAB** — switch to another player
- **P** — pause, **ENTER** — kick off / play again

## How it plays

- 5v5 including keepers, 2:00 on the clock, goals pause the clock for a celebration, kickoff restarts after each goal.
- Your teammates hold a formation, make runs, and press when you lose the ball; the opposition dribbles, sidesteps a tackle, passes out of trouble, and shoots when it gets a sight of goal.
- Tackles can win the ball back; keepers rush out, smother carriers, and dive at shots — a well-placed corner beats them.
- Screenshots in `screenshots/` are real renders of the game itself (`?shot=cover|goal|end&seed=1`).

All art is drawn in code and all sound is synthesised with WebAudio. No real teams, players, or leagues — every name is invented.

---

<sub>Entered on [make.fun](https://make.fun/?ref=shana-lowguy&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
