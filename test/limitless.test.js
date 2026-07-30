import assert from "node:assert/strict";
import test from "node:test";
import {
  parseLimitlessDecklist,
  parseLimitlessDeckText,
} from "../src/limitless.js";

const exportText = `2 Magnemite B1a 24
2 Magneton A1 98
1 Magnezone B1a 26
2 Miraidon ex B3a 19
2 Zeraora A3a 21

2 Professor's Research P-A 7
1 Professor Turo B3a 73
1 Copycat B1 225
1 Cyrus A2 150
1 Lisia B1 226
1 Clemont B1a 68
1 Sabrina A1 225
2 Poké Ball P-A 5
1 Giant Cape A2 147

Energy: Lightning`;

test("parses Limitless clipboard exports without an HTML dependency", () => {
  const deck = parseLimitlessDeckText(exportText);
  assert.equal(deck.pokemon[0].set, "B1a");
  assert.equal(deck.trainers[0].set, "PROMO-A");
  assert.deepEqual(deck.energy, ["Lightning"]);
});

test("extracts the copyable export and archetype from a Limitless page", () => {
  const html = `
    <title>Decklist: Player - Tournament | Limitless</title>
    <div class="deck" data-tooltip="Miraidon ex Magnezone"></div>
    <script>const decklist = \`${exportText}\`</script>
  `;
  const deck = parseLimitlessDecklist(html, "https://play.limitlesstcg.com/example/decklist");
  assert.equal(deck.name, "Miraidon ex Magnezone");
  assert.equal(deck.pokemon.length, 5);
  assert.equal(deck.trainers.length, 9);
  assert.equal(deck.source.provider, "Limitless");
});
