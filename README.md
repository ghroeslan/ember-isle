[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/ghroeslan/ember-isle/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/ghroeslan/ember-isle/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Ember Isle — Survive Three Days

A complete, original 2D survival game that runs offline in a desktop browser from
static files. You are shipwrecked on Ember Isle: chop wood, mine stone, pick berries,
build a campfire before night falls — and keep the wolves away until dawn. Survive
three days to win.

## How to play

- **Move:** WASD or arrow keys.
- **Chop / mine / fight:** click near a tree, rock, bush or wolf (or press Space to swing).
- **Build:** `1` campfire (3 wood, 2 stone) · `2` wooden wall (4 wood, 2 fibre).
- **Eat:** `E` eats berries, then cooked meat, then raw meat.
- **Cook:** `C` cooks raw meat at a campfire. **`F`** feeds a campfire with wood.
- **Pause:** `P` or `Esc`.

Watch your health and hunger bars. Hunger drains over time; eat to stay alive. At
night the island goes dark — your campfire's light keeps the wolves at bay. Wolves
drop meat when driven off.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no libraries: `game/index.html` and its ES
modules under `game/src/`.

## Entry

Built for make.fun's ["Make the best survival game"](https://make.fun/bounty/best-survival-game-20261130-2200)
bounty ($100). `main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged renders of the game's own code (`game/src/shots.js`,
`?shot=start|day|night|end&seed=1`): the title screen, a day of gathering, a night
by the campfire with a wolf closing in, and the three-day survival ending.

## License

MIT — see [LICENSE](LICENSE).
