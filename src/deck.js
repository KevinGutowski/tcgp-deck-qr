import { ENERGY_NAMES, energyValue } from "./payload.js";

function normalizedEntries(entries, label) {
  if (!Array.isArray(entries)) {
    throw new Error(`${label} must be an array`);
  }
  return entries.map((entry) => {
    const card = typeof entry === "string" ? { name: entry } : { ...entry };
    const count = card.count == null ? 1 : Number(card.count);
    if (!Number.isInteger(count) || count < 1 || count > 2) {
      throw new Error(`${label} card count must be 1 or 2`);
    }
    delete card.count;
    return { card, count };
  });
}

export function normalizeDeck(deck) {
  if (!deck || typeof deck !== "object") {
    throw new TypeError("Deck must be an object");
  }
  const pokemon = normalizedEntries(deck.pokemon ?? [], "pokemon");
  const trainers = normalizedEntries(deck.trainers ?? [], "trainers");
  const energy = (deck.energy ?? []).map(energyValue);
  const cardCount =
    pokemon.reduce((sum, entry) => sum + entry.count, 0) +
    trainers.reduce((sum, entry) => sum + entry.count, 0);

  if (cardCount !== 20) {
    throw new Error(`A Pocket deck must contain exactly 20 cards; found ${cardCount}`);
  }
  if (energy.length < 1 || energy.length > 3) {
    throw new Error(`A deck must select between 1 and 3 energy types; found ${energy.length}`);
  }
  if (new Set(energy).size !== energy.length) {
    throw new Error("Energy types must not be duplicated");
  }

  return { name: deck.name ?? "Untitled deck", pokemon, trainers, energy };
}

export function resolveDeck(deck, database) {
  const normalized = normalizeDeck(deck);
  const resolveSection = (entries, entityType) =>
    entries.map(({ card, count }) => ({
      ...database.resolve(card, entityType),
      count,
    }));

  const pokemon = resolveSection(normalized.pokemon, "pokemon");
  const trainers = resolveSection(normalized.trainers, "trainer");
  return {
    name: normalized.name,
    pokemon,
    trainers,
    energyTypes: normalized.energy,
    pokemonIds: pokemon.flatMap(({ id, count }) => Array(count).fill(id)),
    trainerIds: trainers.flatMap(({ id, count }) => Array(count).fill(id)),
  };
}

function compactIds(ids, entityType, database) {
  const grouped = new Map();
  for (const id of ids) {
    const current = grouped.get(id) ?? {
      id,
      count: 0,
      ...database?.describe(id, entityType),
    };
    current.count += 1;
    grouped.set(id, current);
  }
  return [...grouped.values()];
}

export function describePayload(decoded, database) {
  return {
    pokemon: compactIds(decoded.pokemonIds, "pokemon", database),
    trainers: compactIds(decoded.trainerIds, "trainer", database),
    energy: decoded.energyTypes.map((value) => ({
      value,
      name: ENERGY_NAMES.get(value) ?? `Unknown ${value}`,
    })),
    raw: decoded,
  };
}
