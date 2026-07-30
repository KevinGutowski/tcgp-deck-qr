import {
  decodePayload,
  decodeQrPixels,
  describePayload,
  encodePayload,
  loadCardDatabase,
  parseLimitlessDeckText,
  resolveDeck,
  createQrSvg,
} from "../dist/tcgp-deck-qr.js";

const elements = {
  status: document.querySelector("#status"),
  screenshot: document.querySelector("#screenshot"),
  decodeResult: document.querySelector("#decode-result"),
  deckJson: document.querySelector("#deck-json"),
  build: document.querySelector("#build"),
  qr: document.querySelector("#qr"),
  download: document.querySelector("#download"),
  limitless: document.querySelector("#limitless"),
  importLimitless: document.querySelector("#import-limitless"),
};

let databasePromise;
function database() {
  if (!databasePromise) {
    elements.status.textContent = "Loading the current card database…";
    databasePromise = loadCardDatabase()
      .then((value) => {
        elements.status.textContent = `Ready · ${value.records.length.toLocaleString()} printable cards indexed`;
        return value;
      })
      .catch((error) => {
        databasePromise = undefined;
        elements.status.textContent = `Database error · ${error.message}`;
        throw error;
      });
  }
  return databasePromise;
}

function concise(description) {
  const cards = (items) =>
    items.map(({ id, count, name, set, number }) => ({
      id,
      count,
      name,
      ...(set && number ? { set, number } : {}),
    }));
  return {
    pokemon: cards(description.pokemon),
    trainers: cards(description.trainers),
    energy: description.energy,
  };
}

async function imageData(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

elements.screenshot.addEventListener("change", async () => {
  const [file] = elements.screenshot.files;
  if (!file) return;
  elements.decodeResult.textContent = "Reading QR geometry…";
  try {
    const qr = decodeQrPixels(await imageData(file));
    if (!qr) throw new Error("No readable QR code found");
    const description = describePayload(decodePayload(qr.payload), await database());
    elements.decodeResult.textContent = JSON.stringify(
      { decoder: qr.method, payload: qr.payload, deck: concise(description) },
      null,
      2,
    );
  } catch (error) {
    elements.decodeResult.textContent = `Error: ${error.message}`;
  }
});

async function build() {
  const deck = JSON.parse(elements.deckJson.value);
  const resolved = resolveDeck(deck, await database());
  const payload = encodePayload(resolved);
  const svg = createQrSvg(payload);
  elements.qr.innerHTML = svg;
  const blob = new Blob([svg], { type: "image/svg+xml" });
  elements.download.href = URL.createObjectURL(blob);
  elements.download.download = `${deck.name.toLowerCase().replace(/[^\w]+/g, "-")}.svg`;
  elements.download.hidden = false;
}

elements.build.addEventListener("click", () => {
  build().catch((error) => {
    elements.qr.textContent = `Error: ${error.message}`;
  });
});

elements.importLimitless.addEventListener("click", () => {
  try {
    const deck = parseLimitlessDeckText(elements.limitless.value);
    elements.deckJson.value = JSON.stringify(deck, null, 2);
    build();
  } catch (error) {
    elements.status.textContent = `Limitless import error · ${error.message}`;
  }
});

elements.deckJson.value = JSON.stringify(
  {
    name: "Example deck",
    pokemon: [
      { name: "Magnemite", set: "B1a", number: 24, count: 2 },
      { name: "Magneton", set: "A1", number: 98, count: 2 },
      { name: "Magnezone", set: "B1a", number: 26 },
      { name: "Miraidon ex", set: "B3a", number: 19, count: 2 },
      { name: "Zeraora", set: "A3a", number: 21, count: 2 },
    ],
    trainers: [
      { name: "Professor's Research", count: 2 },
      { name: "Professor Turo" },
      { name: "Copycat" },
      { name: "Cyrus" },
      { name: "Lisia" },
      { name: "Clemont" },
      { name: "Sabrina" },
      { name: "Poké Ball", count: 2 },
      { name: "Giant Cape" },
    ],
    energy: ["Lightning"],
  },
  null,
  2,
);
