# V.P.T.J.

A colony trading game for one to four players at one screen, and a close homage to the 1983 classic
M.U.L.E. by Dan Bunten and Ozark Softscape, published by Electronic Arts.

**Play:** open `index.html` in a browser. There is nothing to install or build.

Each round you claim land, buy and outfit V.P.T.J. robots, install them on your plots, and trade
food, energy, ore and crystal in live auctions. Press **Help** in the game for rules and keys.

| File | What it holds |
| --- | --- |
| `rules.js` | All game rules and the computer players; no drawing |
| `art.js` | Everything drawn on the board |
| `game.js` | Scenes, input, sound and panels |
| `test/` | Rule tests; run with `node --test` |

## What comes from M.U.L.E.

The design follows the original on purpose. It was recreated from general knowledge of the game,
without using its source code or that of any remake.

- **Structure:** the round order, land grab, timed turns, walking auctions, pub and mountain creature.
- **Numbers:** the map layout, outfitting costs, starting money, land yields and production bonuses,
  food needs, spoilage and starting stock match or come close to the original.
- **Events:** several random events are reworded versions of events in the original.

The program code, computer players, pricing formula, most character perks, art, music and text were
made for this project. The tests use mulberry32, a well-known public random number routine.

This is an unofficial fan project, not affiliated with or endorsed by the makers or owners of M.U.L.E.
