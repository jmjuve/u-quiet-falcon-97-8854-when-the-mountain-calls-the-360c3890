# When the Mountain Calls — an ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/jmjuve/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/jmjuve/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

One adventurer (`@`) crosses a seeded mountain pass of nine connected
regions, one keyboard turn at a time. Each seed sets a single quest —
recover the Sunken Relic, break the Curse of Echoes, or drive out the
Mountain Beast. A true clue, carved on an inscribed stone at the
Trailhead, names the summit and the gear the gates demand. The gear you
find opens the next region: rope for the rapids, lantern for the dark,
cloak for the blizzard, ward for the wraiths, silver blade for the beast.
Finish the quest and the mountain answers — an avalanche seals two
corridors, fresh cracks open new ways home, and you must find the changed
pass back to the Trailhead. Death ends the run.

**Controls:** Arrows / WASD / HJKL — one step, one turn · Bump a foe to
fight it · T then a direction — throw a stone · `.` — wait · E — eat a
ration (+6) · X — work the summit shrine · `?` — help · P — pause.

Open `game/index.html` in a desktop browser — no build step, no network,
no sound. Every glyph is drawn in code; no external art is used.

## The pass

Nine regions on a 3×3 grid, walked in a snake route so each region's gear
opens the next gate:

1. Trailhead — the clue stone, the way home
2. Pinewood — wolves (a lit torch keeps them at arm's length)
3. The Crossing — rapids that cost 3 health without the rope
4. Dark Hollow — sight shrinks to 3 tiles without the lantern
5. White Ridge — the blizzard bites every third turn without the cloak
6. Shrine of Echoes — wraiths, halved by the ward charm
7. The Den — the wolf pack and a stone golem
8. Switchbacks — stone golems
9. The Summit — the shrine, the quest, and the way down

Foes hold their own ground and only chase close to home, so retreat
across a gate is a real tactic. Wolves circle a lit torch instead of
closing with it. An ordinary encounter is a choice: fight in the open,
throw a stone from two tiles out, or wait in a doorway and let the
mountain come to you.

## Files

- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (numbers and names), `random.js` (seeded RNG), `gen.js`
  (the pass, the gear chain, the avalanche plan), `world.js` (turns,
  combat, quests, the changed pass), `render.js` (ASCII canvas and HUD),
  `input.js` (keyboard), `shots.js` (the screenshot autopilot),
  `main.js` (boot and the loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — the four frames: title, an ordinary encounter with the
  choice still open, the changed pass on the way home, and the run's end.
- `serve.ts` — `node serve.ts`, then open http://localhost:8080 to play.
