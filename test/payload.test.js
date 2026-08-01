import assert from "node:assert/strict";
import test from "node:test";
import {
  decodePayload,
  encodePayload,
  energyValue,
} from "../src/payload.js";

const knownDeck = {
  trainerIds: [40, 40, 1410, 990, 320, 1000, 1030, 170, 30, 30, 290],
  pokemonIds: [13290, 13290, 980, 980, 13310, 18340, 18340, 7410, 7410],
  energyTypes: [4],
};

const knownPayload =
  "C5iWqJiWqJicApiaXpiXwJiaaJiahpiXKpiWnpiWnpiXogkAM+oAM+oAA9QAA9QAM/4AR6QAR6QAHPIAHPIBBA==";

// Captured from an in-game Dragon deck code: 20 Pokémon, no Trainers, Metal energy.
const dragonDeck = {
  trainerIds: [],
  pokemonIds: [
    20770, 20770, 20780, 20780, 20890, 17900, 17900, 19460, 19460, 19470,
    19470, 19480, 19480, 18700, 18700, 18670, 18670, 18690, 18690, 18680,
  ],
  energyTypes: [8],
};

const dragonPayload =
  "ABQAUSIAUSIAUSwAUSwAUZoARewARewATAQATAQATA4ATA4ATBgATBgASQwASQwASO4ASO4ASQIASQIASPgBCA==";

test("encodes a known Pocket deck payload", () => {
  assert.equal(encodePayload(knownDeck), knownPayload);
});

test("decodes a known Pocket deck payload", () => {
  assert.deepEqual(decodePayload(knownPayload), knownDeck);
});

test("round-trips a Dragon deck that carries no Trainers", () => {
  assert.equal(encodePayload(dragonDeck), dragonPayload);
  assert.deepEqual(decodePayload(dragonPayload), dragonDeck);
});

test("rejects malformed payloads", () => {
  assert.throws(() => decodePayload("not base64"), /valid Base64/);
});

test("accepts described energy entries when building a deck", () => {
  assert.equal(energyValue({ value: 4, name: "Lightning" }), 4);
  assert.equal(energyValue({ name: "Metal" }), 8);
  assert.throws(() => energyValue({ name: "Plasma" }), /Unknown energy/);
});

test("keeps multiple energies in payload order", () => {
  // Verified in-game: scanning these two produced decks whose energy icons read
  // Grass/Fire/Water and Psychic/Fighting/Darkness, left to right, unsorted.
  for (const energyTypes of [[1, 2, 3], [5, 6, 7]]) {
    const payload = encodePayload({ pokemonIds: [1], energyTypes });
    assert.deepEqual(decodePayload(payload).energyTypes, energyTypes);
  }
});

test("refuses to encode an energy the deck editor cannot select", () => {
  // The in-game picker offers only 1-8. A scanned code can still force 10 or 11
  // onto a deck: Dragon then crashes on entering a battle, while Colorless
  // plays but reaches a deck the editor could never build. Both are refused by
  // default, and the message says which case it is.
  assert.equal(energyValue("Dragon"), 10, "still a nameable energy");
  assert.equal(energyValue("Colorless"), 11, "still a nameable energy");

  assert.throws(
    () => encodePayload({ pokemonIds: [1], energyTypes: [10] }),
    /crashes the game on entering a battle/,
  );
  assert.throws(
    () => encodePayload({ pokemonIds: [1], energyTypes: [11] }),
    /the editor cannot build it/,
  );

  for (const value of [10, 11]) {
    const payload = encodePayload(
      { pokemonIds: [1], energyTypes: [value] },
      { allowUnselectableEnergy: true },
    );
    assert.deepEqual(decodePayload(payload).energyTypes, [value]);
  }
});

test("refuses energy values that name no known type", () => {
  // 0 is the "Invalid" placeholder and 9 has no name; neither is an energy, so
  // the opt-out does not apply to them.
  assert.throws(() => energyValue("Invalid"), /Unknown energy/);
  for (const value of [0, 9, 12, 255]) {
    assert.throws(
      () => encodePayload({ pokemonIds: [1], energyTypes: [value] },
        { allowUnselectableEnergy: true }),
      /not a known energy/,
    );
  }
});
