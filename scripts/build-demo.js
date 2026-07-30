import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import {
  CardDatabase,
  DEFAULT_DATABASE_URL,
} from "../src/database.js";

const output = new URL("../_site/", import.meta.url);
const outputDist = new URL("./dist/", output);

await rm(output, { recursive: true, force: true });
await mkdir(outputDist, { recursive: true });

await copyFile(new URL("../demo/index.html", import.meta.url), new URL("./index.html", output));
await copyFile(
  new URL("../demo/sample-cards.json", import.meta.url),
  new URL("./sample-cards.json", output),
);
await copyFile(new URL("../demo/samples.js", import.meta.url), new URL("./samples.js", output));
await copyFile(
  new URL("../demo/sample-pocket-screenshot.png", import.meta.url),
  new URL("./sample-pocket-screenshot.png", output),
);

const databaseResponse = await fetch(DEFAULT_DATABASE_URL);
if (!databaseResponse.ok) {
  throw new Error(
    `Could not download the card database: ${databaseResponse.status} ${databaseResponse.statusText}`,
  );
}
const databaseRecords = await databaseResponse.json();
const database = new CardDatabase(databaseRecords);
if (database.records.length < 1000) {
  throw new Error(
    `Refusing to deploy an incomplete card database (${database.records.length} records)`,
  );
}
await writeFile(
  new URL("./cards.json", output),
  JSON.stringify(databaseRecords),
);

await copyFile(
  new URL("../dist/tcgp-deck-qr.js", import.meta.url),
  new URL("./tcgp-deck-qr.js", outputDist),
);

const appSource = await readFile(new URL("../demo/app.js", import.meta.url), "utf8");
if (!appSource.includes('"../dist/tcgp-deck-qr.js"')) {
  throw new Error("Could not find the demo asset paths needed for GitHub Pages");
}

const hostedApp = appSource.replace(
  '"../dist/tcgp-deck-qr.js"',
  '"./dist/tcgp-deck-qr.js"',
);

await writeFile(new URL("./app.js", output), hostedApp);
await writeFile(new URL("./.nojekyll", output), "");
