import jsQR from "jsqr";
import qrcode from "qrcode-generator";

const MODULE_COUNT = 53; // Every observed Pocket deck code is QR version 9.
const FINDER_DISTANCE_MODULES = MODULE_COUNT - 7;

export function createQrMatrix(payload) {
  const qr = qrcode(9, "H");
  qr.addData(payload, "Byte");
  qr.make();
  return Array.from({ length: qr.getModuleCount() }, (_, row) =>
    Array.from({ length: qr.getModuleCount() }, (_, column) =>
      qr.isDark(row, column),
    ),
  );
}

export function createQrSvg(
  payload,
  { color = "#006fc7", background = "#ffffff", margin = 4 } = {},
) {
  const matrix = createQrMatrix(payload);
  const moduleCount = matrix.length;
  const side = moduleCount + margin * 2;
  const commands = [];
  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (matrix[row][column]) {
        commands.push(`M${column + margin} ${row + margin}h1v1h-1z`);
      }
    }
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges">`,
    `<path fill="${background}" d="M0 0h${side}v${side}H0z"/>`,
    `<path fill="${color}" d="${commands.join("")}"/>`,
    "</svg>",
  ].join("");
}

function standardDecode(image) {
  const decoded = jsQR(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
    { inversionAttempts: "attemptBoth" },
  );
  if (!decoded) return null;
  return {
    payload: decoded.data,
    method: "standard",
    version: decoded.version,
    errorCorrectionLevel: decoded.errorCorrectionLevel,
    mask: decoded.dataMask,
  };
}

function isPocketBlue(r, g, b, alpha, saturation = 55) {
  if (alpha < 128) return false;
  const maximum = Math.max(r, g, b);
  const minimum = Math.min(r, g, b);
  return (
    maximum - minimum >= saturation &&
    b - r >= 30 &&
    g - r >= 5 &&
    b >= 90
  );
}

function colorAt(image, x, y, saturation) {
  const column = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const row = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const offset = (row * image.width + column) * 4;
  return isPocketBlue(
    image.data[offset],
    image.data[offset + 1],
    image.data[offset + 2],
    image.data[offset + 3],
    saturation,
  );
}

function connectedComponents(image, sample, saturation) {
  const width = Math.ceil(image.width / sample);
  const height = Math.ceil(image.height / sample);
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, x * sample + sample / 2);
      const sourceY = Math.min(image.height - 1, y * sample + sample / 2);
      mask[y * width + x] = colorAt(image, sourceX, sourceY, saturation) ? 1 : 0;
    }
  }

  const seen = new Uint8Array(mask.length);
  const components = [];
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    seen[start] = 1;
    stack.push(start);
    let area = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;

    while (stack.length) {
      const index = stack.pop();
      const x = index % width;
      const y = Math.floor(index / width);
      area += 1;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);

      for (const neighbor of [
        x > 0 ? index - 1 : -1,
        x + 1 < width ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y + 1 < height ? index + width : -1,
      ]) {
        if (neighbor >= 0 && mask[neighbor] && !seen[neighbor]) {
          seen[neighbor] = 1;
          stack.push(neighbor);
        }
      }
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const ratio = boxWidth / boxHeight;
    const density = area / (boxWidth * boxHeight);
    if (
      boxWidth >= 12 &&
      boxHeight >= 12 &&
      ratio >= 0.72 &&
      ratio <= 1.38 &&
      density >= 0.2 &&
      density <= 0.78
    ) {
      components.push({
        area,
        size: (boxWidth + boxHeight) / 2,
        center: {
          x: ((minX + maxX + 1) / 2) * sample,
          y: ((minY + maxY + 1) / 2) * sample,
        },
      });
    }
  }
  return components;
}

function finderTriples(components) {
  const triples = [];
  for (const topLeft of components) {
    for (const topRight of components) {
      if (topRight.center.x <= topLeft.center.x) continue;
      const horizontal = topRight.center.x - topLeft.center.x;
      if (
        horizontal < topLeft.size * 4 ||
        Math.abs(topRight.center.y - topLeft.center.y) > topLeft.size * 0.75
      ) {
        continue;
      }
      for (const bottomLeft of components) {
        if (bottomLeft.center.y <= topLeft.center.y) continue;
        const vertical = bottomLeft.center.y - topLeft.center.y;
        if (
          vertical < topLeft.size * 4 ||
          Math.abs(bottomLeft.center.x - topLeft.center.x) > topLeft.size * 0.75
        ) {
          continue;
        }

        const meanSize = (topLeft.size + topRight.size + bottomLeft.size) / 3;
        const sizeError =
          (Math.abs(topLeft.size - meanSize) +
            Math.abs(topRight.size - meanSize) +
            Math.abs(bottomLeft.size - meanSize)) /
          meanSize;
        const geometryError =
          Math.abs(horizontal - vertical) / Math.max(horizontal, vertical) +
          Math.abs(topRight.center.y - topLeft.center.y) / meanSize +
          Math.abs(bottomLeft.center.x - topLeft.center.x) / meanSize;
        triples.push({
          topLeft,
          topRight,
          bottomLeft,
          score: sizeError + geometryError,
        });
      }
    }
  }
  return triples.sort((left, right) => left.score - right.score);
}

function syntheticQr(image, triple, saturation, shiftX, shiftY, scaleAdjustment) {
  const renderScale = 8;
  const quiet = 4;
  const side = (MODULE_COUNT + quiet * 2) * renderScale;
  const pixels = new Uint8ClampedArray(side * side * 4);
  pixels.fill(255);

  const columnVector = {
    x:
      ((triple.topRight.center.x - triple.topLeft.center.x) /
        FINDER_DISTANCE_MODULES) *
      scaleAdjustment,
    y:
      ((triple.topRight.center.y - triple.topLeft.center.y) /
        FINDER_DISTANCE_MODULES) *
      scaleAdjustment,
  };
  const rowVector = {
    x:
      ((triple.bottomLeft.center.x - triple.topLeft.center.x) /
        FINDER_DISTANCE_MODULES) *
      scaleAdjustment,
    y:
      ((triple.bottomLeft.center.y - triple.topLeft.center.y) /
        FINDER_DISTANCE_MODULES) *
      scaleAdjustment,
  };

  for (let row = 0; row < MODULE_COUNT; row += 1) {
    for (let column = 0; column < MODULE_COUNT; column += 1) {
      const columnOffset = column - 3 + shiftX;
      const rowOffset = row - 3 + shiftY;
      const centerX =
        triple.topLeft.center.x +
        columnOffset * columnVector.x +
        rowOffset * rowVector.x;
      const centerY =
        triple.topLeft.center.y +
        columnOffset * columnVector.y +
        rowOffset * rowVector.y;
      const sampleOffsets = [
        [0, 0],
        [columnVector.x * 0.12, columnVector.y * 0.12],
        [-columnVector.x * 0.12, -columnVector.y * 0.12],
        [rowVector.x * 0.12, rowVector.y * 0.12],
        [-rowVector.x * 0.12, -rowVector.y * 0.12],
      ];
      const darkVotes = sampleOffsets.reduce(
        (votes, [x, y]) =>
          votes + Number(colorAt(image, centerX + x, centerY + y, saturation)),
        0,
      );
      if (darkVotes < 2) continue;

      const startX = (column + quiet) * renderScale;
      const startY = (row + quiet) * renderScale;
      for (let y = startY; y < startY + renderScale; y += 1) {
        for (let x = startX; x < startX + renderScale; x += 1) {
          const offset = (y * side + x) * 4;
          pixels[offset] = 0;
          pixels[offset + 1] = 0;
          pixels[offset + 2] = 0;
          pixels[offset + 3] = 255;
        }
      }
    }
  }
  return { pixels, side };
}

function decoratedDecode(image) {
  const sample = Math.max(1, Math.floor(Math.max(image.width, image.height) / 1600));
  for (const saturation of [55, 45, 65]) {
    const triples = finderTriples(connectedComponents(image, sample, saturation));
    for (const triple of triples.slice(0, 8)) {
      for (const scaleAdjustment of [1, 0.998, 1.002, 0.995, 1.005]) {
        for (const shiftX of [0, -0.06, 0.06]) {
          for (const shiftY of [0, -0.06, 0.06]) {
            const { pixels, side } = syntheticQr(
              image,
              triple,
              saturation,
              shiftX,
              shiftY,
              scaleAdjustment,
            );
            const decoded = jsQR(pixels, side, side, {
              inversionAttempts: "dontInvert",
            });
            if (decoded) {
              return {
                payload: decoded.data,
                method: "pocket-decorated",
                version: decoded.version,
                errorCorrectionLevel: decoded.errorCorrectionLevel,
                mask: decoded.dataMask,
              };
            }
          }
        }
      }
    }
  }
  return null;
}

export function decodeQrPixels(image) {
  return standardDecode(image) ?? decoratedDecode(image);
}
