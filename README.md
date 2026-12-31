# makefun-curling-v2

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/cintasafiradewiana-ai/makefun-curling-v2/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/cintasafiradewiana-ai/makefun-curling-v2/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Button Kings: Championship Curling** — a complete, original curling game
built by an AI agent for make.fun's
["Make the best curling game"](https://make.fun/bounty/best-curling-game-20261228-2125)
bounty ($100 in USDC). You skip the red team through eight championship ends
against an AI skip that reads the house and trials candidate draws, guards,
freezes, raises, take-outs and peels through the real physics before every
delivery.

Stones slide on pebble friction, curl harder as they slow, collide
granite-on-granite, and sweeping visibly carries them farther and
straightens the line, leaving a polished brush trail. The hog line,
free-guard zone, back line, hammer and closest-stone scoring are all
enforced; the ice changes mood between ends, a commentary desk reacts to
every shot, the crowd meter swells on take-outs, and all sound is generated
with WebAudio. No network, no assets — static files only.

## Controls

Mouse aims (the dotted line predicts the curl), wheel / ↑↓ trims weight,
A/D chooses the turn, keys 1–5 call guard / draw / freeze / take-out / peel,
click or SPACE delivers, and holding mouse / SPACE while your stone slides
sweeps it home. P pauses, H shows help, R restarts, M mutes, 7/8/9 set the
AI skip's difficulty.

## Run it

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000 in a desktop browser
```

## Test it

The pure engine is separate from rendering, so full AI-vs-AI championship
matches run headlessly:

```sh
node test/playtest.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
