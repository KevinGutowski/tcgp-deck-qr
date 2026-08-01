# Pocket deck payload format

The QR symbol contains an ordinary Base64 string. Decoding that string produces:

```text
u8 trainer_count
trainer_count × u24be (trainer entity ID + 10,000,000)
u8 pokemon_count
pokemon_count × u24be Pokémon entity ID
u8 energy_count
energy_count × u8 EnergyType
```

All 24-bit integers are unsigned and big-endian.

## Energy values

| Value | Type |
| ---: | --- |
| 1 | Grass |
| 2 | Fire |
| 3 | Water |
| 4 | Lightning |
| 5 | Psychic |
| 6 | Fighting |
| 7 | Darkness |
| 8 | Metal |
| 10 | Dragon |
| 11 | Colorless |

A deck selects between one and three of these values, and the deck screen shows
them in payload order rather than sorting them.

Every name in the table is confirmed against the game. `4` and `8` appear in
captured deck codes; `1`–`3`, `5`–`7`, `10`, and `11` were each verified by
scanning a generated code and reading the energy icons it produced.

The game's energy picker offers only `1`–`8`, laid out in exactly that order.
Dragon and Colorless are absent, so no deck built in-game can carry them.

A scanned code can nonetheless put `10` or `11` on a deck, reaching a state the
editor cannot build. The two behave differently once there:

| Value | Scanned in |
| ---: | --- |
| `10` Dragon | Imports and saves, then crashes the game on entering a battle. |
| `11` Colorless | Imports, saves, and plays — the deck simply cannot be built in the editor. |

The crash is specific to the energy, not to scanned decks or to any particular
card: the same twenty cards carrying Metal (`8`) import and play normally.

`encodePayload` refuses both by default: one crashes whoever scans it, and the
other relies on what looks like an oversight in the game. Pass
`{ allowUnselectableEnergy: true }` to override, which exists so the
experiments above can be reproduced. `0` is a placeholder and `9` has no name,
so neither is an energy and the override does not cover them.

Decoding stays permissive throughout, so a deck code carrying any of these can
still be read and inspected.

## Card identities

The payload stores semantic entity IDs, not exact card-print IDs. Alternate artwork and rarity variants of the same playable card share the entity ID. A receiving account resolves the entity to an available printing.

The entity ID appears in the game asset filename used by the community database:

```text
cPK_10_018340_00_MIRAIDONex_RR.webp
       ^^^^^^
       018340 → entity ID 18340
```

Trainer IDs use the same filename convention, but the binary payload adds `10,000,000`.

## QR symbol

Observed deck codes are QR version 9 with high error correction. The in-game presentation replaces part of the center with a deck icon and uses dotted modules. High error correction allows the original data to be recovered.

This project emits a conventional version 9 QR with high error correction. It is visually simpler and carries the same payload.
