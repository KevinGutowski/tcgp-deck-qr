import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { SAMPLE_DECK } from "../demo/samples.js";

const run = promisify(execFile);
const cli = fileURLToPath(new URL("../bin/tcgp-qr.js", import.meta.url));
// The bundled snapshot resolves every card in SAMPLE_DECK, so these stay offline.
const database = fileURLToPath(
  new URL("../demo/sample-cards.json", import.meta.url),
);

async function create(energy) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "tcgp-deck-qr-cli-"));
  const deckFile = path.join(directory, "deck.json");
  const output = path.join(directory, "deck.png");
  await writeFile(deckFile, JSON.stringify({ ...SAMPLE_DECK, energy }));
  try {
    const { stdout } = await run("node", [
      cli, "create", deckFile, "--database", database, "-o", output,
    ]);
    return { ok: true, stdout, output };
  } catch (error) {
    return { ok: false, stderr: error.stderr, code: error.code };
  }
}

test("the CLI creates a QR for a selectable energy", async () => {
  const result = await create(["Lightning"]);
  assert.ok(result.ok, `expected success, got: ${result.stderr}`);
  assert.match(result.stdout, /Energy: Lightning/);
  assert.ok((await stat(result.output)).size > 0);
});

test("the CLI refuses Dragon energy and names the consequence", async () => {
  const result = await create(["Dragon"]);
  assert.equal(result.ok, false);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Dragon energy \(10\) is not selectable/);
  assert.match(result.stderr, /crashes the game on entering a battle/);
});

test("the CLI refuses Colorless energy for its own reason", async () => {
  const result = await create(["Colorless"]);
  assert.equal(result.ok, false);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Colorless energy \(11\) is not selectable/);
  assert.match(result.stderr, /the editor cannot build it/);
});
