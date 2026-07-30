const ENERGY_NAMES = [
  "Grass",
  "Fire",
  "Water",
  "Lightning",
  "Psychic",
  "Fighting",
  "Darkness",
  "Metal",
  "Dragon",
  "Colorless",
];

function decodeEntities(value) {
  const named = {
    amp: "&",
    apos: "'",
    quot: '"',
    lt: "<",
    gt: ">",
    nbsp: " ",
    "#39": "'",
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (_, entity) => {
      if (entity.toLowerCase().startsWith("#x")) {
        return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
      }
      if (entity.startsWith("#")) {
        return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
      }
      return named[entity.toLowerCase()] ?? `&${entity};`;
    });
}

function decodeHtml(value) {
  return decodeEntities(value)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSet(set) {
  if (set === "P-A") return "PROMO-A";
  if (set === "P-B") return "PROMO-B";
  return set;
}

function parseExportLine(text) {
  const match = /^(\d+)\s+(.+)\s+([A-Za-z0-9-]+)\s+(\d+)$/.exec(text.trim());
  if (!match) return null;
  const [, count, name, set, number] = match;
  return {
    name,
    count: Number(count),
    set: normalizeSet(set),
    number: Number(number),
  };
}

export function parseLimitlessDeckText(text, { name = "Limitless deck" } = {}) {
  const sections = text.trim().split(/\r?\n\s*\r?\n/);
  if (sections.length < 3) {
    throw new Error("Expected Pokémon, Trainer, and Energy sections");
  }

  const parseSection = (section, label) => {
    const cards = section
      .split(/\r?\n/)
      .filter(Boolean)
      .map(parseExportLine);
    if (cards.some((card) => !card)) {
      throw new Error(`Could not parse the ${label} section`);
    }
    return cards;
  };

  const pokemon = parseSection(sections[0], "Pokémon");
  const trainers = parseSection(sections[1], "Trainer");
  const energyMatch = /^Energy:\s*(.+)$/im.exec(sections.slice(2).join("\n\n"));
  if (!energyMatch) throw new Error("Could not parse the Energy section");
  const energy = energyMatch[1]
    .split(/[,\s/]+/)
    .filter(Boolean)
    .map((value) => {
      const canonical = ENERGY_NAMES.find(
        (candidate) => candidate.toLowerCase() === value.toLowerCase(),
      );
      if (!canonical) throw new Error(`Unknown Limitless energy ${value}`);
      return canonical;
    });

  return { name, pokemon, trainers, energy };
}

export function parseLimitlessDecklist(html, sourceUrl = undefined) {
  const exportMatch = /const\s+decklist\s*=\s*`([\s\S]*?)`/i.exec(html);
  if (!exportMatch) {
    throw new Error("Could not find the copyable deck list on this Limitless page");
  }

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const sourceTitle = titleMatch ? decodeHtml(titleMatch[1]) : "Limitless deck";
  const archetypeMatch =
    /class=["']deck["'][^>]*data-tooltip=["']([^"']+)["']/i.exec(html);
  const name = archetypeMatch
    ? decodeHtml(archetypeMatch[1])
    : sourceTitle.replace(/^Decklist:\s*/i, "").replace(/\s*\|\s*Limitless$/i, "");
  const deck = parseLimitlessDeckText(decodeEntities(exportMatch[1]), { name });

  return {
    ...deck,
    source: {
      provider: "Limitless",
      url: sourceUrl,
      title: sourceTitle,
    },
  };
}

export async function fetchLimitlessDecklist(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "play.limitlesstcg.com") {
    throw new Error("Expected an https://play.limitlesstcg.com decklist URL");
  }
  if (!/\/decklist\/?$/.test(parsed.pathname)) {
    throw new Error("The Limitless URL must point to a player decklist page");
  }

  const response = await fetch(parsed, {
    headers: { "user-agent": "tcgp-deck-qr" },
  });
  if (!response.ok) {
    throw new Error(`Limitless request failed: ${response.status} ${response.statusText}`);
  }
  return parseLimitlessDecklist(await response.text(), parsed.href);
}
