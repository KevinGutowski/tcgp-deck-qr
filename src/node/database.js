import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  CardDatabase,
  DEFAULT_DATABASE_URL,
} from "../database.js";

const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function defaultCachePath() {
  const root =
    process.env.XDG_CACHE_HOME ??
    (process.platform === "win32" ? process.env.LOCALAPPDATA : undefined) ??
    path.join(os.homedir(), ".cache");
  return path.join(root, "tcgp-deck-qr", "cards.json");
}

async function readRecords(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export async function loadCardDatabaseNode({
  source = DEFAULT_DATABASE_URL,
  refresh = false,
  cachePath = defaultCachePath(),
} = {}) {
  if (!/^https?:\/\//i.test(source)) {
    return new CardDatabase(await readRecords(path.resolve(source)));
  }

  if (!refresh && source === DEFAULT_DATABASE_URL) {
    try {
      const cacheStat = await stat(cachePath);
      if (Date.now() - cacheStat.mtimeMs < CACHE_MAX_AGE_MS) {
        return new CardDatabase(await readRecords(cachePath));
      }
    } catch {
      // A missing or stale cache simply triggers a download.
    }
  }

  const response = await fetch(source, {
    headers: { "user-agent": "tcgp-deck-qr" },
  });
  if (!response.ok) {
    throw new Error(`Card database request failed: ${response.status} ${response.statusText}`);
  }
  const records = await response.json();
  if (source === DEFAULT_DATABASE_URL) {
    await mkdir(path.dirname(cachePath), { recursive: true });
    await writeFile(cachePath, `${JSON.stringify(records)}\n`);
  }
  return new CardDatabase(records);
}
