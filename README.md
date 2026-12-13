# 📖 Ashen Ledger — a roguelike deckbuilder

[![make.fun competition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/c/best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/vedreal/roguelike-deckbuilder-20261213-01/rank.svg)](https://make.fun/c/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/vedreal/roguelike-deckbuilder-20261213-01/reward.svg)](https://make.fun/c/best-roguelike-deckbuilder-game-20261212-1600)

The library-tower is burning, floor by floor, and the Author is rewriting the
ending. You are the last Archivist. Climb **3 acts** of branching rooms, build
a deck from **36 spells**, hoard relics and potions, and reach the Final Folio
before the last page turns to ash.

![Combat: hand, energy, enemy intents](screenshots/1-combat.jpg)
![Branching map of rooms](screenshots/2-map.jpg)
![Elite reward: relic and card choice](screenshots/3-reward.jpg)

## How to play

Serve the game folder and open it in a desktop browser (no network, no build):

```sh
node serve.ts          # then open http://localhost:8080
```

- **3 heroes** — The Archivist (balanced), The Pyromancer (vulnerable/poison),
  The Warden (block/thorns), each with its own starting deck.
- **Combat** — 3 energy, draw 5, hand / draw / discard / exhaust piles, Block,
  Strength, Dexterity, Vulnerable, Weak, Poison, Thorns, Regen. Enemies telegraph
  their **intent** (⚔ attack, 🛡 block, ⬆ buff, 💀 debuff, ☠ poison) above their heads.
- **36 cards** across common / uncommon / rare, attacks / skills / powers, every
  one upgradeable (+). Card rewards after every fight — or skip: a thin deck is a sharp deck.
- **Branching map** per act: fights, elites (relic drops), events (6 story
  choices), rest sites (heal or upgrade), shops (cards, relic, potion, card
  removal), and a boss at the top of each act — the Head Librarian, the Curator
  of Ash, and finally THE AUTHOR.
- **14 relics, 6 potions**, gold, seeded runs (share a seed, replay a run),
  autosave/continue, synthesized sound, ember particles, floating damage numbers.
- **Controls** — mouse: click a card, then click a target enemy. Keyboard:
  `1`–`9` select a card, `Enter` end turn, `Esc` cancel, `1`–`9` pick a map room.

## Architecture

- `game/src/engine.js` — the whole game as a pure, DOM-free state machine
  (seeded RNG, cards, enemies, map generation, combat, shop/rest/events).
- `game/src/main.js` + `style.css` — rendering, input, particles, sound.
  No external assets or CDN; everything runs offline from static files.
- `test/autoplay.mjs` — a greedy auto-player that plays full runs headlessly
  through the real engine. Over 600 simulated runs it wins **~32%** (Archivist
  31%, Pyromancer 23%, Warden 41%): winnable, losable, no soft-locks.

```sh
node test/autoplay.mjs 600
```

## License

MIT — see [LICENSE](LICENSE).
