import { access, readFile } from "node:fs/promises";
import path from "node:path";
import {
  decodePayload,
  describePayload,
  encodePayload,
  fetchLimitlessDecklist,
  parseLimitlessDeckText,
  resolveDeck,
} from "../index.js";
import { loadCardDatabaseNode } from "./database.js";
import { readDeckFile, writeDeckFile } from "./files.js";
import { createQrPng, decodeQrPng } from "./qr-png.js";

const HELP = `tcgp-qr — read and create Pokémon TCG Pocket deck QR codes

Usage:
  tcgp-qr decode <screenshot.png|payload> [--json] [--raw]
  tcgp-qr create <deck.json> [-o deck.png]
  tcgp-qr limitless <decklist-url|export.txt> [-o deck.png]
  tcgp-qr lookup <card name> [--type pokemon|trainer]
  tcgp-qr database [--refresh]

Common options:
  -o, --output <path>       QR image output
      --deck-output <path>  JSON output for a Limitless import
      --database <source>   cards.json path or URL
      --refresh             refresh the cached community database
      --color <hex>         QR color (default: #006fc7)
      --size <pixels>       approximate PNG size (default: 1220)
      --json                machine-readable output
      --raw                 decode IDs without resolving card names
  -h, --help                show help
  -v, --version             show version
`;

const VALUE_OPTIONS = new Map([
  ["-o", "output"],
  ["--output", "output"],
  ["--deck-output", "deckOutput"],
  ["--database", "database"],
  ["--color", "color"],
  ["--size", "size"],
  ["--type", "type"],
]);

const FLAG_OPTIONS = new Map([
  ["--json", "json"],
  ["--raw", "raw"],
  ["--refresh", "refresh"],
  ["--no-deck", "noDeck"],
  ["-h", "help"],
  ["--help", "help"],
  ["-v", "version"],
  ["--version", "version"],
]);

function parseArguments(argv) {
  const [command, ...tokens] = argv;
  const options = {};
  const positionals = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const equals = /^(--[^=]+)=(.*)$/.exec(token);
    const optionToken = equals?.[1] ?? token;
    if (VALUE_OPTIONS.has(optionToken)) {
      const value = equals?.[2] ?? tokens[++index];
      if (value == null) throw new Error(`${optionToken} requires a value`);
      options[VALUE_OPTIONS.get(optionToken)] = value;
    } else if (FLAG_OPTIONS.has(optionToken)) {
      options[FLAG_OPTIONS.get(optionToken)] = true;
    } else if (token.startsWith("-")) {
      throw new Error(`Unknown option ${token}`);
    } else {
      positionals.push(token);
    }
  }
  return { command, positionals, options };
}

function slug(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "tcgp-deck";
}

function databaseOptions(options) {
  return {
    ...(options.database ? { source: options.database } : {}),
    refresh: Boolean(options.refresh),
  };
}

function printableDescription(description) {
  const cards = (items) =>
    items.map(({ id, count, name, set, number }) => ({
      id,
      count,
      name,
      ...(set != null && number != null ? { set, number } : {}),
    }));
  return {
    pokemon: cards(description.pokemon),
    trainers: cards(description.trainers),
    energy: description.energy,
  };
}

function printDeck(description) {
  const section = (title, cards) => {
    const total = cards.reduce((sum, card) => sum + card.count, 0);
    console.log(`${title} (${total})`);
    for (const card of cards) console.log(`  ${card.count}× ${card.name}`);
  };
  section("Pokémon", description.pokemon);
  console.log("");
  section("Trainers", description.trainers);
  console.log("");
  console.log(`Energy: ${description.energy.map(({ name }) => name).join(", ")}`);
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function commandDecode(input, options) {
  let payload = input;
  let qr;
  if (await fileExists(input)) {
    qr = await decodeQrPng(input);
    payload = qr.payload;
  }
  const decoded = decodePayload(payload);
  if (options.raw) {
    const result = { payload, qr, ...decoded };
    console.log(options.json ? JSON.stringify(result, null, 2) : JSON.stringify(result, null, 2));
    return;
  }

  const database = await loadCardDatabaseNode(databaseOptions(options));
  const description = describePayload(decoded, database);
  if (options.json) {
    console.log(
      JSON.stringify(
        { payload, qr, deck: printableDescription(description) },
        null,
        2,
      ),
    );
  } else {
    printDeck(description);
    console.log(`\nPayload: ${payload}`);
    if (qr) console.log(`Decoder: ${qr.method}`);
  }
}

async function createFromDeck(deck, options) {
  const database = await loadCardDatabaseNode(databaseOptions(options));
  const resolved = resolveDeck(deck, database);
  const payload = encodePayload(resolved);
  const output = path.resolve(options.output ?? `${slug(deck.name)}.png`);
  await createQrPng(payload, output, {
    color: options.color,
    size: options.size == null ? undefined : Number(options.size),
  });
  const decoded = describePayload(decodePayload(payload), database);
  return { output, payload, resolved, decoded };
}

async function commandCreate(filePath, options) {
  const deck = await readDeckFile(filePath);
  const result = await createFromDeck(deck, options);
  if (options.json) {
    console.log(
      JSON.stringify(
        {
          output: result.output,
          payload: result.payload,
          deck: printableDescription(result.decoded),
        },
        null,
        2,
      ),
    );
  } else {
    printDeck(result.decoded);
    console.log(`\nQR: ${result.output}`);
    console.log(`Payload: ${result.payload}`);
  }
}

async function commandLimitless(source, options) {
  const deck = /^https:\/\//i.test(source)
    ? await fetchLimitlessDecklist(source)
    : parseLimitlessDeckText(await readFile(source, "utf8"));
  const baseName = slug(deck.name);
  const deckOutput = path.resolve(options.deckOutput ?? `${baseName}.json`);
  const result = await createFromDeck(deck, {
    ...options,
    output: options.output ?? `${baseName}.png`,
  });
  if (!options.noDeck) await writeDeckFile(deckOutput, deck);

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          qr: result.output,
          deck: options.noDeck ? undefined : deckOutput,
          payload: result.payload,
          source: deck.source,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`${deck.name}\n`);
    printDeck(result.decoded);
    console.log(`\nQR: ${result.output}`);
    if (!options.noDeck) console.log(`JSON: ${deckOutput}`);
    console.log(`Payload: ${result.payload}`);
  }
}

async function commandLookup(query, options) {
  const database = await loadCardDatabaseNode(databaseOptions(options));
  const results = database.search(query, options.type);
  if (options.json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  if (results.length === 0) {
    console.log("No matching cards.");
    return;
  }
  for (const result of results) {
    console.log(
      `${result.name} — ${result.set}-${result.number} — ${result.type} entity ${result.id}`,
    );
  }
}

export async function main(argv) {
  const { command, positionals, options } = parseArguments(argv);
  if (!command || options.help) {
    console.log(HELP);
    return;
  }
  if (options.version) {
    console.log("0.1.0");
    return;
  }

  if (command === "decode") {
    if (positionals.length !== 1) throw new Error("decode requires one PNG or payload");
    await commandDecode(positionals[0], options);
  } else if (command === "create") {
    if (positionals.length !== 1) throw new Error("create requires one deck.json file");
    await commandCreate(positionals[0], options);
  } else if (command === "limitless") {
    if (positionals.length !== 1) {
      throw new Error("limitless requires one decklist URL or export text file");
    }
    await commandLimitless(positionals[0], options);
  } else if (command === "lookup") {
    if (positionals.length === 0) throw new Error("lookup requires a card name");
    await commandLookup(positionals.join(" "), options);
  } else if (command === "database") {
    const database = await loadCardDatabaseNode({
      ...databaseOptions(options),
      refresh: true,
    });
    console.log(`Card database ready: ${database.records.length} printable records`);
  } else {
    throw new Error(`Unknown command ${command}\n\n${HELP}`);
  }
}
