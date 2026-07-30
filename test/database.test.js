import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CardDatabase } from "../src/database.js";

const records = JSON.parse(
  await readFile(new URL("./fixtures/cards.json", import.meta.url), "utf8"),
);
const database = new CardDatabase(records);

test("resolves an exact set and collector number to its entity ID", () => {
  assert.equal(
    database.resolve({ name: "Magnemite", set: "B1a", number: 24 }, "pokemon").id,
    13290,
  );
});

test("normalizes straight and curly apostrophes", () => {
  assert.equal(
    database.resolve("Professor's Research", "trainer").id,
    40,
  );
});

test("requires set and number for ambiguous card names", () => {
  assert.throws(
    () => database.resolve("Magnemite", "pokemon"),
    /ambiguous.*Specify set and number/i,
  );
});

test("describes an entity using a matching printable card", () => {
  assert.equal(database.describe(18340, "pokemon").name, "Miraidon ex");
});
