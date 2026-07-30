import { readFile, writeFile } from "node:fs/promises";
import { PNG } from "pngjs";
import {
  createQrMatrix,
  decodeQrPixels,
} from "../qr.js";

function hexColor(value) {
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  if (!match) throw new Error(`Expected a six-digit hex color; received ${value}`);
  const number = Number.parseInt(match[1], 16);
  return {
    r: (number >>> 16) & 0xff,
    g: (number >>> 8) & 0xff,
    b: number & 0xff,
    a: 0xff,
  };
}

export async function createQrPng(
  payload,
  outputPath,
  { color = "#006fc7", background = "#ffffff", size = 1220, margin = 4 } = {},
) {
  const matrix = createQrMatrix(payload);
  const sideModules = matrix.length + margin * 2;
  const scale = Math.max(1, Math.floor(size / sideModules));
  const side = sideModules * scale;
  const dark = hexColor(color);
  const light = hexColor(background);
  const png = new PNG({ width: side, height: side });

  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const moduleX = Math.floor(x / scale) - margin;
      const moduleY = Math.floor(y / scale) - margin;
      const isDark =
        moduleX >= 0 &&
        moduleY >= 0 &&
        moduleX < matrix.length &&
        moduleY < matrix.length &&
        matrix[moduleY][moduleX];
      const pixel = isDark ? dark : light;
      const offset = (y * side + x) * 4;
      png.data[offset] = pixel.r;
      png.data[offset + 1] = pixel.g;
      png.data[offset + 2] = pixel.b;
      png.data[offset + 3] = pixel.a;
    }
  }

  await writeFile(outputPath, PNG.sync.write(png));
  return outputPath;
}

export async function decodeQrPng(input) {
  const buffer = Buffer.isBuffer(input) ? input : await readFile(input);
  let image;
  try {
    image = PNG.sync.read(buffer);
  } catch (error) {
    throw new Error(`Could not read PNG image: ${error.message}`, { cause: error });
  }
  const decoded = decodeQrPixels(image);
  if (!decoded) {
    throw new Error("No readable QR code found in the PNG");
  }
  return decoded;
}
