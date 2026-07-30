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
import { SAMPLE_DECK, SAMPLE_LIMITLESS_EXPORT } from "./samples.js";

const elements = {
  status: document.querySelector("#status"),
  screenshot: document.querySelector("#screenshot"),
  decodeResult: document.querySelector("#decode-result"),
  sampleQr: document.querySelector("#sample-qr"),
  useSample: document.querySelector("#use-sample"),
  downloadSample: document.querySelector("#download-sample"),
  deckJson: document.querySelector("#deck-json"),
  build: document.querySelector("#build"),
  qr: document.querySelector("#qr"),
  qrOutput: document.querySelector(".qr-output"),
  download: document.querySelector("#download"),
  limitless: document.querySelector("#limitless"),
  importLimitless: document.querySelector("#import-limitless"),
};

const SAMPLE_QR_URL = new URL("./sample-pocket-screenshot.png", import.meta.url).href;
const CURRENT_DATABASE_URL = new URL("./cards.json", import.meta.url).href;

let sampleDatabasePromise;
function sampleDatabase() {
  if (!sampleDatabasePromise) {
    const source = new URL("./sample-cards.json", import.meta.url).href;
    sampleDatabasePromise = loadCardDatabase({ source }).then((value) => {
      elements.status.textContent =
        "Examples ready · current card database loads when needed";
      return value;
    });
  }
  return sampleDatabasePromise;
}

let currentDatabasePromise;
function currentDatabase() {
  if (!currentDatabasePromise) {
    elements.status.textContent = "Loading the current card database…";
    currentDatabasePromise = loadCardDatabase({ source: CURRENT_DATABASE_URL })
      .catch(() => {
        elements.status.textContent =
          "Deployed card snapshot unavailable · trying the live database…";
        return loadCardDatabase();
      })
      .then((value) => {
        elements.status.textContent = `Ready · ${value.records.length.toLocaleString()} printable cards indexed`;
        return value;
      })
      .catch((error) => {
        currentDatabasePromise = undefined;
        elements.status.textContent = `Card database unavailable · ${error.message}`;
        throw error;
      });
  }
  return currentDatabasePromise;
}

function scrollQrOutputIntoView() {
  if (matchMedia("(max-width: 720px)").matches) {
    elements.qrOutput.scrollIntoView({ block: "start", behavior: "smooth" });
  }
}

function buildErrorMessage(error) {
  if (error instanceof SyntaxError) {
    return "We couldn't read the JSON. Check for missing commas, quotes, or braces, then try again.";
  }
  return `We couldn't create a QR. ${error.message}`;
}

async function resolveForBuild(deck) {
  try {
    const resolved = resolveDeck(deck, await sampleDatabase());
    elements.status.textContent =
      "Examples ready · current card database loads when needed";
    return resolved;
  } catch {
    return resolveDeck(deck, await currentDatabase());
  }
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
    energy: description.energy.map(({ name }) => name),
  };
}

async function imageData(source) {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function containsUnknownCards(description) {
  return [...description.pokemon, ...description.trainers].some(({ name }) =>
    name.startsWith("Unknown "),
  );
}

async function readQr(source) {
  elements.decodeResult.textContent = "Reading QR geometry…";
  try {
    const qr = decodeQrPixels(await imageData(source));
    if (!qr) throw new Error("No readable QR code found");
    const payload = decodePayload(qr.payload);
    let description = describePayload(payload, await sampleDatabase());
    let databaseWarning;
    if (containsUnknownCards(description)) {
      try {
        description = describePayload(payload, await currentDatabase());
      } catch (error) {
        databaseWarning =
          `Card names could not be loaded (${error.message}). ` +
          "The decoded card IDs below are still valid.";
      }
    }
    elements.decodeResult.textContent = JSON.stringify(
      {
        decoder: qr.method,
        payload: qr.payload,
        ...(databaseWarning ? { warning: databaseWarning } : {}),
        deck: concise(description),
      },
      null,
      2,
    );
  } catch (error) {
    elements.decodeResult.textContent = `Error: ${error.message}`;
  }
}

elements.screenshot.addEventListener("change", async () => {
  const [file] = elements.screenshot.files;
  if (!file) return;
  await readQr(file);
});

elements.useSample.addEventListener("click", async () => {
  elements.decodeResult.textContent = "Loading sample image…";
  try {
    const response = await fetch(SAMPLE_QR_URL);
    if (!response.ok) {
      throw new Error(`Sample image request failed: ${response.status}`);
    }
    await readQr(await response.blob());
  } catch (error) {
    elements.decodeResult.textContent = `Error: ${error.message}`;
  }
});

async function renderDeck(deck) {
  if (elements.download.href.startsWith("blob:")) {
    URL.revokeObjectURL(elements.download.href);
  }
  elements.download.hidden = true;
  elements.download.removeAttribute("href");
  elements.qr.textContent = "Creating QR…";
  const resolved = await resolveForBuild(deck);
  const payload = encodePayload(resolved);
  const svg = createQrSvg(payload);
  elements.qr.innerHTML = svg;
  const blob = new Blob([svg], { type: "image/svg+xml" });
  elements.download.href = URL.createObjectURL(blob);
  elements.download.download = `${resolved.name.toLowerCase().replace(/[^\w]+/g, "-")}.svg`;
  elements.download.hidden = false;
  scrollQrOutputIntoView();
}

function showBuildError(error) {
  elements.download.hidden = true;
  elements.download.removeAttribute("href");
  elements.qr.textContent = buildErrorMessage(error);
  scrollQrOutputIntoView();
}

function parseDeckJson(text) {
  const parsed = JSON.parse(text);
  // Accept the reader's full output, which nests the deck under a "deck" key.
  if (parsed && typeof parsed === "object" && !parsed.pokemon && !parsed.trainers && parsed.deck) {
    return parsed.deck;
  }
  return parsed;
}

elements.build.addEventListener("click", () => {
  try {
    const deck = parseDeckJson(elements.deckJson.value);
    renderDeck(deck).catch(showBuildError);
  } catch (error) {
    showBuildError(error);
  }
});

elements.importLimitless.addEventListener("click", async () => {
  try {
    const deck = parseLimitlessDeckText(elements.limitless.value);
    elements.deckJson.value = JSON.stringify(deck, null, 2);
    await renderDeck(deck);
  } catch (error) {
    showBuildError(error);
  }
});

elements.deckJson.value = JSON.stringify(SAMPLE_DECK, null, 2);
elements.limitless.value = SAMPLE_LIMITLESS_EXPORT;
elements.sampleQr.src = SAMPLE_QR_URL;
elements.downloadSample.href = SAMPLE_QR_URL;
