import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CardDatabase } from "../src/database.js";
import { describePayload, resolveDeck } from "../src/deck.js";
import { parseLimitlessDeckText } from "../src/limitless.js";
import { decodePayload, encodePayload } from "../src/payload.js";
import { decodeQrPng } from "../src/node/qr-png.js";
import {
  SAMPLE_DECK,
  SAMPLE_LIMITLESS_EXPORT,
} from "../demo/samples.js";

const EXPECTED_CREATION_PAYLOAD =
  "C5iWqJiWqJicApiaXpiXwJiaaJiahpiXKpiWnpiWnpiXogkAM+oAM+oAA9QAA9QAM/4AR6QAR6QAHPIAHPIBBA==";
const EXPECTED_SCREENSHOT_PAYLOAD =
  "C5iWnpiWnpiXopiWqJiWqJiXwJiahpiYLpiaXpiaaJicAgkAM+oAM+oAA9QAA9QAM/4AM/4AR6QAGUYAGUYBBA==";

const records = JSON.parse(
  await readFile(new URL("../demo/sample-cards.json", import.meta.url), "utf8"),
);
const database = new CardDatabase(records);

test("the bundled JSON example creates the known deck payload", () => {
  assert.equal(
    encodePayload(resolveDeck(SAMPLE_DECK, database)),
    EXPECTED_CREATION_PAYLOAD,
  );
});

test("the bundled Limitless example creates the same known deck payload", () => {
  const deck = parseLimitlessDeckText(SAMPLE_LIMITLESS_EXPORT);
  assert.equal(
    encodePayload(resolveDeck(deck, database)),
    EXPECTED_CREATION_PAYLOAD,
  );
});

test("a decoded deck description rebuilds the same payload", () => {
  const description = describePayload(
    decodePayload(EXPECTED_SCREENSHOT_PAYLOAD),
    database,
  );
  const deck = {
    pokemon: description.pokemon,
    trainers: description.trainers,
    energy: description.energy,
  };
  assert.equal(
    encodePayload(resolveDeck(deck, database)),
    EXPECTED_SCREENSHOT_PAYLOAD,
  );
});

test("the in-game sample screenshot decodes without cropping", async () => {
  const decoded = await decodeQrPng(
    new URL("../demo/sample-pocket-screenshot.png", import.meta.url),
  );
  assert.equal(decoded.method, "pocket-decorated");
  assert.equal(decoded.payload, EXPECTED_SCREENSHOT_PAYLOAD);
});

test("the hosted demo uses its deployed card snapshot before the live database", async () => {
  const app = await readFile(
    new URL("../demo/app.js", import.meta.url),
    "utf8",
  );
  assert.match(app, /new URL\("\.\/cards\.json", import\.meta\.url\)/);
  assert.ok(
    app.indexOf("loadCardDatabase({ source: CURRENT_DATABASE_URL })") <
      app.indexOf("return loadCardDatabase();"),
  );
});
