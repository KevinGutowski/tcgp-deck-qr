export const DEFAULT_DATABASE_URL =
  "https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/cards.json";

export function normalizeName(value) {
  return String(value)
    .normalize("NFKC")
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseEntity(record) {
  const match = /^c(PK|TR)_\d+_(\d{6})_/i.exec(record.image ?? "");
  if (!match) return null;
  return {
    ...record,
    entityType: match[1].toUpperCase() === "PK" ? "pokemon" : "trainer",
    entityId: Number(match[2]),
  };
}

function uniqueById(records) {
  return [...new Map(records.map((record) => [record.entityId, record])).values()];
}

function preferredRecord(records) {
  return [...records].sort((left, right) => {
    const leftBase = /_[19]?10_/.test(left.image) || /^c(?:PK|TR)_10_/.test(left.image);
    const rightBase =
      /_[19]?10_/.test(right.image) || /^c(?:PK|TR)_10_/.test(right.image);
    if (leftBase !== rightBase) return leftBase ? -1 : 1;
    return String(left.set).localeCompare(String(right.set)) || left.number - right.number;
  })[0];
}

export class CardDatabase {
  constructor(rawRecords) {
    this.records = rawRecords.map(parseEntity).filter(Boolean);
    this.byEntity = new Map();
    this.byName = new Map();
    this.bySetNumber = new Map();

    for (const record of this.records) {
      const entityKey = `${record.entityType}:${record.entityId}`;
      const entityRecords = this.byEntity.get(entityKey) ?? [];
      entityRecords.push(record);
      this.byEntity.set(entityKey, entityRecords);

      const nameKey = `${record.entityType}:${normalizeName(record.name)}`;
      const nameRecords = this.byName.get(nameKey) ?? [];
      nameRecords.push(record);
      this.byName.set(nameKey, nameRecords);

      const setKey = `${record.entityType}:${String(record.set).toLowerCase()}:${record.number}`;
      const setRecords = this.bySetNumber.get(setKey) ?? [];
      setRecords.push(record);
      this.bySetNumber.set(setKey, setRecords);
    }
  }

  resolve(entry, entityType) {
    if (!["pokemon", "trainer"].includes(entityType)) {
      throw new Error(`Unknown card type ${entityType}`);
    }

    if (Number.isInteger(entry?.id)) {
      return { id: entry.id, record: this.describe(entry.id, entityType) };
    }

    const card = typeof entry === "string" ? { name: entry } : entry;
    if (!card || typeof card !== "object") {
      throw new TypeError(`Invalid ${entityType} deck entry`);
    }

    let matches = [];
    if (card.set != null && card.number != null) {
      matches =
        this.bySetNumber.get(
          `${entityType}:${String(card.set).toLowerCase()}:${Number(card.number)}`,
        ) ?? [];
      if (card.name) {
        matches = matches.filter(
          (record) => normalizeName(record.name) === normalizeName(card.name),
        );
      }
    } else if (card.name) {
      matches =
        this.byName.get(`${entityType}:${normalizeName(card.name)}`) ?? [];
    } else {
      throw new Error(
        `${entityType} entry must provide an id, a name, or set and number`,
      );
    }

    const unique = uniqueById(matches);
    if (unique.length === 0) {
      const label = card.name ?? `${card.set}-${card.number}`;
      throw new Error(`No ${entityType} card found for ${JSON.stringify(label)}`);
    }
    if (unique.length > 1) {
      const choices = unique
        .map(
          (record) =>
            `${record.name} (${record.set}-${record.number}, entity ${record.entityId})`,
        )
        .join("; ");
      throw new Error(
        `${JSON.stringify(card.name)} is ambiguous. Specify set and number: ${choices}`,
      );
    }

    return { id: unique[0].entityId, record: preferredRecord(matches) };
  }

  describe(entityId, entityType) {
    const records = this.byEntity.get(`${entityType}:${entityId}`) ?? [];
    if (records.length === 0) {
      return { entityId, entityType, name: `Unknown ${entityType} ${entityId}` };
    }
    return { ...preferredRecord(records), prints: records };
  }

  search(name, entityType) {
    const normalized = normalizeName(name);
    const results = this.records.filter(
      (record) =>
        (!entityType || record.entityType === entityType) &&
        normalizeName(record.name).includes(normalized),
    );
    return uniqueById(results).map((record) => ({
      id: record.entityId,
      type: record.entityType,
      name: record.name,
      set: record.set,
      number: record.number,
    }));
  }
}

async function fetchDatabase(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "tcgp-deck-qr" },
  });
  if (!response.ok) {
    throw new Error(`Card database request failed: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function loadCardDatabase({
  source = DEFAULT_DATABASE_URL,
} = {}) {
  return new CardDatabase(await fetchDatabase(source));
}
