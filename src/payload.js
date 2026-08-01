const TRAINER_ID_OFFSET = 10_000_000;
const MAX_U24 = 0xff_ff_ff;

export const ENERGY_NAMES = new Map([
  [0, "Invalid"],
  [1, "Grass"],
  [2, "Fire"],
  [3, "Water"],
  [4, "Lightning"],
  [5, "Psychic"],
  [6, "Fighting"],
  [7, "Darkness"],
  [8, "Metal"],
  [10, "Dragon"],
  [11, "Colorless"],
]);

// Every named value is one a deck can hold: a code carrying Dragon (10) does
// import in-game. 0 is a placeholder and 9 has no name, so neither is an energy.
export const VALID_ENERGY = new Set(
  [...ENERGY_NAMES.keys()].filter((value) => value !== 0),
);

// The game's own energy picker offers exactly these eight, in this order, and
// no others.
export const SELECTABLE_ENERGY = new Set([1, 2, 3, 4, 5, 6, 7, 8]);

// A scanned code can still put an unselectable energy on a deck, reaching a
// state the editor cannot build. What happens next differs per value, so say
// which rather than lumping them together.
const UNSELECTABLE_NOTES = new Map([
  [10, "the deck imports and saves, then crashes the game on entering a battle"],
  [11, "the deck imports and plays, but the editor cannot build it"],
]);

export const ENERGY_VALUES = new Map(
  [...ENERGY_NAMES]
    .filter(([value]) => VALID_ENERGY.has(value))
    .map(([value, name]) => [name.toLowerCase(), value]),
);

function assertByte(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new RangeError(`${label} must be an integer from 0 to 255`);
  }
}

function writeU24(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > MAX_U24) {
    throw new RangeError(`${label} must fit in an unsigned 24-bit integer`);
  }
  return [(value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function readU24(buffer, offset, label) {
  if (offset + 3 > buffer.length) {
    throw new Error(`Truncated ${label} at byte offset ${offset}`);
  }
  return {
    value:
      buffer[offset] * 0x1_00_00 +
      buffer[offset + 1] * 0x1_00 +
      buffer[offset + 2],
    offset: offset + 3,
  };
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function encodePayload(
  { trainerIds = [], pokemonIds = [], energyTypes = [] },
  { allowUnselectableEnergy = false } = {},
) {
  for (const [label, values] of [
    ["Trainer", trainerIds],
    ["Pokémon", pokemonIds],
    ["Energy", energyTypes],
  ]) {
    assertByte(values.length, `${label} count`);
  }

  const bytes = [trainerIds.length];
  for (const trainerId of trainerIds) {
    bytes.push(
      ...writeU24(trainerId + TRAINER_ID_OFFSET, "Encoded Trainer ID"),
    );
  }

  bytes.push(pokemonIds.length);
  for (const pokemonId of pokemonIds) {
    bytes.push(...writeU24(pokemonId, "Pokémon ID"));
  }

  bytes.push(energyTypes.length);
  for (const energyType of energyTypes) {
    assertByte(energyType, "Energy type");
    if (!VALID_ENERGY.has(energyType)) {
      throw new RangeError(
        `Energy type ${energyType} is not a known energy; valid values are ${[...VALID_ENERGY].join(", ")}`,
      );
    }
    if (!allowUnselectableEnergy && !SELECTABLE_ENERGY.has(energyType)) {
      throw new RangeError(
        `${ENERGY_NAMES.get(energyType)} energy (${energyType}) is not selectable in the game's deck editor: ${UNSELECTABLE_NOTES.get(energyType)}. Pass { allowUnselectableEnergy: true } to encode it anyway.`,
      );
    }
    bytes.push(energyType);
  }

  return bytesToBase64(bytes);
}

export function decodePayload(payload) {
  if (typeof payload !== "string" || !payload.trim()) {
    throw new TypeError("Payload must be a non-empty Base64 string");
  }

  const normalized = payload.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) || normalized.length % 4 !== 0) {
    throw new Error("Payload is not valid Base64");
  }

  const buffer = base64ToBytes(normalized);
  let offset = 0;

  const readCount = (label) => {
    if (offset >= buffer.length) {
      throw new Error(`Missing ${label} count at byte offset ${offset}`);
    }
    return buffer[offset++];
  };

  const trainerCount = readCount("Trainer");
  const trainerIds = [];
  for (let index = 0; index < trainerCount; index += 1) {
    const decoded = readU24(buffer, offset, "Trainer ID");
    offset = decoded.offset;
    const trainerId = decoded.value - TRAINER_ID_OFFSET;
    if (trainerId < 0) {
      throw new Error(`Invalid encoded Trainer ID ${decoded.value}`);
    }
    trainerIds.push(trainerId);
  }

  const pokemonCount = readCount("Pokémon");
  const pokemonIds = [];
  for (let index = 0; index < pokemonCount; index += 1) {
    const decoded = readU24(buffer, offset, "Pokémon ID");
    offset = decoded.offset;
    pokemonIds.push(decoded.value);
  }

  const energyCount = readCount("Energy");
  if (offset + energyCount > buffer.length) {
    throw new Error(
      `Energy section needs ${energyCount} bytes, but only ${buffer.length - offset} remain`,
    );
  }
  const energyTypes = [...buffer.subarray(offset, offset + energyCount)];
  offset += energyCount;

  if (offset !== buffer.length) {
    throw new Error(`${buffer.length - offset} unexpected trailing byte(s)`);
  }

  return { trainerIds, pokemonIds, energyTypes };
}

export function energyValue(value) {
  if (Number.isInteger(value)) {
    assertByte(value, "Energy type");
    return value;
  }
  if (value && typeof value === "object" && ("value" in value || "name" in value)) {
    return energyValue(value.value ?? value.name);
  }
  const key = String(value).trim().toLowerCase();
  if (!ENERGY_VALUES.has(key)) {
    throw new Error(
      `Unknown energy ${JSON.stringify(value)}. Expected one of: ${[
        ...ENERGY_VALUES.keys(),
      ].join(", ")}`,
    );
  }
  return ENERGY_VALUES.get(key);
}
