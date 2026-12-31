import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALM, FULL, createPacer, sharpness } from './frames.js';

// Pictures drawn in the last of `seconds` on a screen of `hertz`, whose clock wavers by up to `waver` ms.
function drawn(hertz, rate, { seconds = 4, waver = 0, pacer = createPacer() } = {}) {
  const at = [];
  for (let i = 0; i < hertz * seconds; i++) {
    const now = (i * 1000) / hertz + Math.sin(i * 12.9) * waver;
    if (pacer(now, rate)) at.push(i);
  }
  return at.filter((i) => i >= hertz * (seconds - 1));
}

test('a 60 Hz screen gets every frame in play and every other one when calm', () => {
  assert.equal(drawn(60, FULL).length, 60);
  assert.equal(drawn(60, CALM).length, 30);
  assert.equal(drawn(60, FULL, { waver: 1.5 }).length, 60);
  assert.equal(drawn(60, CALM, { waver: 1.5 }).length, 30);
});

test('fast screens are held back, with the pictures evenly spaced', () => {
  for (const [hertz, rate, each] of [[120, FULL, 2], [144, FULL, 2], [240, FULL, 4], [120, CALM, 4], [144, CALM, 4]]) {
    const at = drawn(hertz, rate);
    for (let i = 1; i < at.length; i++) assert.equal(at[i] - at[i - 1], each, `${hertz} Hz at ${rate}`);
  }
});

test('a device that cannot keep up is not slowed any further', () => {
  assert.equal(drawn(30, FULL).length, 30);
  assert.equal(drawn(30, CALM).length, 30);
  assert.equal(drawn(20, CALM).length, 20);
});

test('the first frame is always due, and so is the next when play begins', () => {
  const pacer = createPacer();
  assert.equal(pacer(5000, CALM), true);
  assert.equal(pacer(5000 + 1000 / 60, CALM), false);
  assert.equal(pacer(5000 + 2000 / 60, FULL), true);
});

test('a canvas is as sharp as its screen, up to 2, unless it is huge', () => {
  assert.equal(sharpness(390, 844, 3), 2);
  assert.equal(sharpness(1280, 800, 2), 2);
  assert.equal(sharpness(1280, 800, 1.5), 1.5);
  assert.equal(sharpness(3840, 2160, 1), 1);
  assert.equal(sharpness(3840, 2160, 2), 1);
  const big = sharpness(1920, 1080, 2);
  assert.ok(big > 1.3 && big < 1.5);
  assert.equal(sharpness(1280, 800, 0.8), 0.8); // a page zoomed out
});
