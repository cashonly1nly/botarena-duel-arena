# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cashonly1nly/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cashonly1nly/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

BotArena is a complete, offline browser app where two autonomous bot
strategies duel over sealed-bid delivery orders. Watch a duel order by order,
replay a loss from its seed, check the round-robin leaderboard, and compare
two versions of your bot on identical opponents and seeds. No network
requests, no build step, no libraries.

## The duel

- 30 delivery orders, each 1–5 capacity units with a price ceiling of 8–28.
- Each bot starts each playing with 24 capacity units; cost is 3 points/unit.
- Both bots see the size, the ceiling and their own remaining capacity, then
  submit one hidden integer bid or pass.
- A bid is valid only if `cost < bid ≤ ceiling` and capacity suffices.
  The lowest valid bid wins; equal bids go to Seat A (fixed tie priority,
  shown in the app). The winner spends the capacity and earns `bid − cost`.
  No valid bid → the order goes to nobody.
- The same 30 orders are played twice with seats swapped and capacity reset
  to 24. Higher total wins; equal totals are a draw.
- Same seed + same two bots = exactly the same duel log. The seed and a short
  log hash are shown large on the Arena and Replay screens.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (30 × 2 playings) with both bids,
   winner, capacity left and running score visible.
2. **Replay** — open any finished duel from its seed, step order by order, and
   read why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, league seeds 11/42/97) with W/D/L, league points (3/1/0) and
   average score.
4. **Version comparison** — run version X and Y against the same three
   opponents on the same seeds; see the score difference and every order
   where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import verifies the log hash).

Built-in bots (deterministic): **Sprint** (cost+1 volume), **Marge** (margin),
**Taktik** (adapts to capacity vs orders left), **Zufall-fix** (seeded
pseudo-random), **Sniper** (only fat orders), **Anchor** (steady mid-price).

## Open the app

Serve `game/` with any static HTTP server and open it in desktop Chrome:

```sh
node serve.ts          # http://localhost:8080
```

(ES modules need http(s); opening `game/index.html` by double-click will not
load them in Chrome.)

## Bot interface — add your own bot

A bot is a JavaScript object in `game/src/bots.js` with a
`bid(visibleState, rng)` function. It sees only the order and its own
capacity; it returns a whole-number bid or `null` to pass. Use the seeded
`rng()` instead of `Math.random()` so duels stay replayable:

```js
export const myBot = {
  id: "my-bot",
  name: "MyBot",
  blurb: "What it does, in one line.",
  bid(state, rng) {
    // state: { orderIndex, ordersTotal, ordersLeft, size, ceiling,
    //          costPerUnit, cost, capacityLeft, seat }
    if (state.capacityLeft < state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 2) return null;
    return state.cost + Math.ceil(headroom / 2);
  },
};
// then add myBot to BUILT_IN_BOTS in the same file
```

## Layout

- `game/index.html` + `game/src/` — the app (plain ES modules, no build step):
  `duel-engine.js` (rules, `runDuel`, log hash), `bots.js` (bot interface +
  built-ins), `leaderboard-and-compare.js`, `duel-log-export-import.js`,
  `app.js` (the five screens).
- `main.ts` — Node 22 entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via the vendored make.fun library
  (`vendor/makefun-game.ts`, unchanged). Local check:
  `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- `serve.ts` — tiny static server for local play. `shots.json` — screenshot
  presets (`?shot=arena|replay|leaderboard|compare&seed=42`).

## License

MIT — see [LICENSE](LICENSE). No third-party libraries are used; the only
vendored file is make.fun's own `vendor/makefun-game.ts` dossier library.
