# tcgp-deck-qr

<a href="https://kevingutowski.github.io/tcgp-deck-qr/" target="_blank" rel="noopener noreferrer"><strong>Open the live browser demo ↗</strong></a>

Read and create Pokémon TCG Pocket deck QR codes—in a browser, in JavaScript, or from a terminal.

The project handles the game’s dotted, center-obscured QR screenshots, resolves internal card entities against the community card database, imports Limitless decklists, and generates standard QR codes that carry the same deck payload.

> Fan-made research utility. Not affiliated with, endorsed by, or sponsored by Nintendo, Creatures, Game Freak, The Pokémon Company, or Limitless.

## What it does

- Decodes an unedited Pocket screenshot without manually cropping the QR.
- Generates a scanner-friendly QR from a 20-card JSON deck.
- Imports a Limitless decklist URL or its “Copy to Clipboard” text.
- Resolves card names and collector numbers to the game’s semantic entity IDs.
- Runs entirely in the browser when given `ImageData`.
- Exposes the binary codec separately, with no database or image requirement.

## Try it

Open the [hosted browser demo](https://kevingutowski.github.io/tcgp-deck-qr/). Screenshots and deck data stay in your browser.

Both editors are preloaded with the same tested 20-card deck: one as JSON and one as a Limitless clipboard export. The deployment includes a current snapshot of the community card database, so reading and creating codes does not depend on a cross-origin request from your browser. The small example index remains as an offline fallback.

The reader also includes a real in-game screenshot demonstrating recovery of Pocket’s dotted, center-obscured QR design.

Or clone the repository and run the demo locally:

```bash
npm install
npm run build
npx serve .
```

Then open `/demo/`. The demo processes screenshots locally in your browser.

The hosted demo is rebuilt and deployed to GitHub Pages automatically whenever `main` changes.

## CLI

Install directly from GitHub:

```bash
npm install --global github:KevinGutowski/tcgp-deck-qr
```

Decode an in-game screenshot:

```bash
tcgp-qr decode screenshot.png
```

Create a QR from JSON:

```bash
tcgp-qr create examples/miraidon-magnezone.json -o deck.png
```

Import a Limitless player decklist:

```bash
tcgp-qr limitless \
  "https://play.limitlesstcg.com/tournament/.../player/.../decklist"
```

That writes both an editable JSON deck and a PNG QR. To avoid browser CORS restrictions, URL fetching is intentionally a CLI/server feature. Browser integrations can parse the text returned by Limitless’s **Copy to Clipboard** button:

```bash
tcgp-qr limitless copied-deck.txt
```

Other useful commands:

```bash
tcgp-qr lookup "Magnemite"
tcgp-qr database --refresh
tcgp-qr decode BASE64_PAYLOAD --raw --json
```

The card database is cached for 24 hours by the CLI. Pass `--database ./cards.json` for a pinned or offline copy.

## JSON deck format

```json
{
  "name": "Miraidon ex Magnezone",
  "pokemon": [
    { "name": "Magnemite", "set": "B1a", "number": 24, "count": 2 },
    { "name": "Magneton", "set": "A1", "number": 98, "count": 2 },
    { "name": "Magnezone", "set": "B1a", "number": 26, "count": 1 },
    { "name": "Miraidon ex", "set": "B3a", "number": 19, "count": 2 },
    { "name": "Zeraora", "set": "A3a", "number": 21, "count": 2 }
  ],
  "trainers": [
    { "name": "Professor's Research", "count": 2 },
    { "name": "Professor Turo" },
    { "name": "Copycat" },
    { "name": "Cyrus" },
    { "name": "Lisia" },
    { "name": "Clemont" },
    { "name": "Sabrina" },
    { "name": "Poké Ball", "count": 2 },
    { "name": "Giant Cape" }
  ],
  "energy": ["Lightning"]
}
```

`count` defaults to `1`. Set and number are optional when a card name maps to one entity, but specifying them prevents ambiguity between cards that share a name and have different effects.

You can also supply a raw entity directly:

```json
{ "id": 18340, "count": 2 }
```

## Browser library

The default package entry is browser-safe. It does not import Node filesystem APIs or PNG libraries.

```js
import {
  CardDatabase,
  createQrSvg,
  decodeQrPixels,
  encodePayload,
  resolveDeck
} from "tcgp-deck-qr";

const records = await fetch("/cards.json").then((response) => response.json());
const database = new CardDatabase(records);
const deck = await fetch("/deck.json").then((response) => response.json());
const resolved = resolveDeck(deck, database);
const payload = encodePayload(resolved);

document.querySelector("#qr").innerHTML = createQrSvg(payload);
```

For a no-build page, import the checked-in browser bundle:

```html
<script type="module">
  import {
    decodePayload,
    createQrSvg
  } from "https://cdn.jsdelivr.net/gh/KevinGutowski/tcgp-deck-qr/dist/tcgp-deck-qr.js";
</script>
```

To read a browser file input, draw it to a canvas and pass `context.getImageData(...)` to `decodeQrPixels`. See [`demo/app.js`](demo/app.js) for a complete example.

## Limitless integration

There are three entry points:

```js
import {
  fetchLimitlessDecklist,
  parseLimitlessDecklist,
  parseLimitlessDeckText
} from "tcgp-deck-qr";
```

- `fetchLimitlessDecklist(url)` fetches a player decklist page in Node or another environment where CORS permits it.
- `parseLimitlessDecklist(html)` parses HTML your backend has already fetched.
- `parseLimitlessDeckText(text)` parses the clipboard export and works anywhere, including a static website.

All three return the regular JSON deck shape.

## Node helpers

PNG and filesystem helpers live behind a separate export, keeping the main browser bundle clean:

```js
import {
  createQrPng,
  decodeQrPng,
  loadCardDatabaseNode
} from "tcgp-deck-qr/node";
```

## Library layers

You can use only the layer you need:

1. `encodePayload` / `decodePayload` — binary codec.
2. `CardDatabase` / `resolveDeck` — names and collector numbers.
3. `createQrSvg` / `decodeQrPixels` — browser QR operations.
4. `tcgp-deck-qr/node` — PNG, filesystem, and cache helpers.
5. `tcgp-qr` — end-user CLI.

The package has three small runtime dependencies: `jsqr`, `qrcode-generator`, and `pngjs`. There are no native modules or framework dependencies.

## How it works

The QR contains a Base64 string encoding Trainer IDs, Pokémon IDs, and selected Energy types. Trainer IDs have a fixed offset; card IDs are unsigned 24-bit integers. The payload stores a playable card entity, not a particular rarity or artwork.

A deck carries one to three energies, and the game’s deck editor only offers eight of them — Dragon and Colorless are absent. `encodePayload` refuses those two, because a code carrying Dragon crashes the game when the imported deck enters a battle. To generate one anyway, for research or to reproduce that behaviour:

```js
encodePayload(resolved, { allowUnselectableEnergy: true });
```

Decoding is always permissive, so an existing code carrying either value still reads back normally.

See [the documented payload format](docs/format.md) for the byte layout and energy values.

## Current limitations

- The Node CLI accepts PNG input. Browser consumers can decode any image format the browser can draw to a canvas.
- Screenshot recovery targets the blue/cyan, version 9 deck code design observed in Pocket 1.7.0.
- Generated codes are conventional square-module QRs rather than replicas of the game’s visual treatment. The game scans them: a generated code has been imported in-game and produced the expected deck.
- Because the payload stores semantic entities, it cannot force a specific card artwork or rarity.
- Limitless HTML is third-party markup and may require parser updates if that site changes.

## Data and acknowledgements

Card resolution defaults to [`flibustier/pokemon-tcg-pocket-database`](https://github.com/flibustier/pokemon-tcg-pocket-database). The library and CLI fetch it at runtime; the hosted demo snapshots it during deployment to avoid a fragile browser-time connection.

Tournament deck imports are sourced from [Limitless](https://play.limitlesstcg.com/decks/?game=pocket). This project is not associated with Limitless.

## Development

```bash
npm install
npm run check
```

Tests cover the binary format, card resolution, Limitless clipboard and HTML parsing, standard QR round-tripping, and recovery of a synthetic center-obscured Pocket-style code. CI runs on Node 20, 22, and 24.

## License

MIT
