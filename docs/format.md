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
