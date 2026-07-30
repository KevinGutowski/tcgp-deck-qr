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

test("encodes a known Pocket deck payload", () => {
  assert.equal(encodePayload(knownDeck), knownPayload);
});

test("decodes a known Pocket deck payload", () => {
  assert.deepEqual(decodePayload(knownPayload), knownDeck);
});

test("rejects malformed payloads", () => {
  assert.throws(() => decodePayload("not base64"), /valid Base64/);
});

test("accepts described energy entries when building a deck", () => {
  assert.equal(energyValue({ value: 4, name: "Lightning" }), 4);
  assert.equal(energyValue({ name: "Metal" }), 8);
  assert.throws(() => energyValue({ name: "Plasma" }), /Unknown energy/);
});
