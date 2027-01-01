/** The rules of the lock, with no knowledge of the page. */

export const DIGITS = 10;

/** `random(n)` returns a whole number from 0 up to, but not including, n. */
export class Lock {
  constructor(random = randomBelow) {
    this.code = [0, 1, 2].map(() => random(DIGITS));
    // Every dial starts on a wrong digit, so a new lock is never already solved.
    // Positions are not limited to 0-9, which lets a dial keep turning the same way.
    this.positions = this.code.map((digit) => digit + 1 + random(DIGITS - 1));
    this.tries = 0;
    this.open = false;
  }

  digit(dial) {
    return wrap(this.positions[dial]);
  }

  turn(dial, steps) {
    if (!this.open) this.positions[dial] += steps;
  }

  /** Pull the shackle. Returns whether the lock opened. */
  pull() {
    if (this.open) return true;
    this.tries++;
    this.open = this.code.every((digit, dial) => digit === this.digit(dial));
    return this.open;
  }
}

export function wrap(position) {
  return ((position % DIGITS) + DIGITS) % DIGITS;
}

function randomBelow(n) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}
