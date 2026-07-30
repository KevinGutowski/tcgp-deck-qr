import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { PNG } from "pngjs";
import {
  createQrMatrix,
  decodeQrPixels,
} from "../src/qr.js";
import {
  createQrPng,
  decodeQrPng,
} from "../src/node/qr-png.js";

const payload =
  "C5iWqJiWqJicApiaXpiXwJiaaJiahpiXKpiWnpiWnpiXogkAM+oAM+oAA9QAA9QAM/4AR6QAR6QAHPIAHPIBBA==";

test("generates a standard QR that decodes to the same payload", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "tcgp-deck-qr-"));
  const output = path.join(directory, "deck.png");
  await createQrPng(payload, output);
  const decoded = await decodeQrPng(output);
  assert.equal(decoded.payload, payload);
});

function decoratedScreenshot() {
  const matrix = createQrMatrix(payload);
  const pitch = 10;
  const originX = 100;
  const originY = 180;
  const png = new PNG({ width: 760, height: 900 });
  png.data.fill(255);

  const setPixel = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
    const offset = (y * png.width + x) * 4;
    png.data[offset] = r;
    png.data[offset + 1] = g;
    png.data[offset + 2] = b;
    png.data[offset + 3] = 255;
  };

  for (let row = 0; row < matrix.length; row += 1) {
    for (let column = 0; column < matrix.length; column += 1) {
      if (!matrix[row][column]) continue;
      const inFinder =
        (row <= 6 && column <= 6) ||
        (row <= 6 && column >= 46) ||
        (row >= 46 && column <= 6);
      const inset = inFinder ? 0 : 2;
      for (let y = inset; y < pitch - inset; y += 1) {
        for (let x = inset; x < pitch - inset; x += 1) {
          setPixel(
            originX + column * pitch + x,
            originY + row * pitch + y,
            0,
            115,
            205,
          );
        }
      }
    }
  }

  // Match the game's center decoration by obscuring a square of data modules.
  for (let y = originY + 20 * pitch; y < originY + 33 * pitch; y += 1) {
    for (let x = originX + 20 * pitch; x < originX + 33 * pitch; x += 1) {
      setPixel(x, y, 255, 255, 255);
    }
  }
  return png;
}

test("recovers a dotted, center-obscured Pocket-style QR", () => {
  const decoded = decodeQrPixels(decoratedScreenshot());
  assert.equal(decoded?.payload, payload);
});
