import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOES, BOSSES } from '../content.js';

const read = (file) => readFileSync(new URL(file, import.meta.url));
const atlas = JSON.parse(read('atlas.json'));
const png = read('atlas.png');
const [wide, tall] = [png.readUInt32BE(16), png.readUInt32BE(20)];

test('everyone in the game has been drawn, walking, at a ladder of sizes', () => {
  for (const kind of ['keeper', 'sealedShut', ...Object.keys(FOES), ...BOSSES.map((boss) => boss.id)]) {
    const sizes = atlas.sprites[kind];
    assert.ok(sizes?.length > 3, kind);
    for (const size of sizes) assert.equal(size.at.length, 3, kind);
    if (kind !== 'keeper') assert.equal(atlas.ramps[kind].length, 5, kind);
  }
});

test('every cel lies on the sheet', () => {
  const records = [...Object.values(atlas.sprites).flat(), ...Object.values(atlas.fonts).flatMap(Object.values)];
  for (const { w, h, at } of records) for (const [x, y] of at) assert.ok(x >= 0 && y >= 0 && x + w <= wide && y + h <= tall);
});

test('whatever the game writes can be lettered', () => {
  for (const char of '0123456789+.kMBe∞') assert.ok(atlas.fonts.small[char] && atlas.fonts.mid[char] && atlas.fonts.large[char], char);
  for (const char of '−!pearlssnatched') assert.ok(atlas.fonts.mid[char], char);
});
