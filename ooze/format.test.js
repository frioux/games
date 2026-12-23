import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duration, length } from './format.js';

test('sizes run from millimetres to kilometres', () => {
  assert.deepEqual(
    [6, 6.2, 12, 99, 250, 1234, 45_600, 250_000, 3_400_000, 5e8].map(length),
    ['6 mm', '6.2 mm', '1.2 cm', '9.9 cm', '25 cm', '1.2 m', '45.6 m', '250 m', '3.4 km', '500 km'],
  );
});

test('times are minutes and seconds', () => {
  assert.deepEqual([duration(0), duration(65.9), duration(65.94, true)], ['0:00', '1:05', '1:05.9']);
});
