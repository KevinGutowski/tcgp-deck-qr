import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const output = new URL("../_site/", import.meta.url);
const outputDist = new URL("./dist/", output);

await rm(output, { recursive: true, force: true });
await mkdir(outputDist, { recursive: true });

await copyFile(new URL("../demo/index.html", import.meta.url), new URL("./index.html", output));
await copyFile(
  new URL("../dist/tcgp-deck-qr.js", import.meta.url),
  new URL("./tcgp-deck-qr.js", outputDist),
);

const appSource = await readFile(new URL("../demo/app.js", import.meta.url), "utf8");
const hostedApp = appSource.replace(
  '"../dist/tcgp-deck-qr.js"',
  '"./dist/tcgp-deck-qr.js"',
);

if (hostedApp === appSource) {
  throw new Error("Could not rewrite the demo bundle import for GitHub Pages");
}

await writeFile(new URL("./app.js", output), hostedApp);
await writeFile(new URL("./.nojekyll", output), "");
