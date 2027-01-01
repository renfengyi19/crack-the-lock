import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lock } from '../lock.js';

test('opens only when every digit is right', () => {
  const lock = new Lock();
  lock.code.forEach((digit, dial) => {
    assert.equal(lock.pull(), false);
    lock.turn(dial, digit - lock.digit(dial));
  });
  assert.equal(lock.pull(), true);
  assert.equal(lock.tries, 4);
});

test('a new lock has a valid code and every dial on a wrong digit', () => {
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const lock = new Lock();
    assert.ok(lock.code.every((digit) => Number.isInteger(digit) && digit >= 0 && digit <= 9));
    assert.ok(lock.code.every((digit, dial) => digit !== lock.digit(dial)));
    lock.code.forEach((digit, dial) => seen.add(`${dial}:${digit}`));
  }
  assert.equal(seen.size, 30, 'every digit should turn up on every dial');
});

test('dials wrap around in both directions', () => {
  const lock = new Lock(() => 0); // the code is 000 and the dials start on 111
  lock.turn(0, -2);
  lock.turn(1, 9);
  assert.deepEqual([lock.digit(0), lock.digit(1)], [9, 0]);
});

test('an open lock does not turn or count more tries', () => {
  const lock = new Lock(() => 0);
  for (const dial of [0, 1, 2]) lock.turn(dial, -1);
  lock.pull();
  lock.turn(0, 5);
  lock.pull();
  assert.equal(lock.digit(0), 0);
  assert.equal(lock.tries, 1);
});
