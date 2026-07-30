import { readFile, writeFile } from "node:fs/promises";

export async function readDeckFile(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export async function writeDeckFile(filePath, deck) {
  await writeFile(filePath, `${JSON.stringify(deck, null, 2)}\n`);
}
