/**
 * A number that moves like a physical thing. It can be held still, pulled to a goal by a
 * spring, or thrown and left to slow down.
 */

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const LONGEST_STEP = 1 / 120; // seconds; short steps keep a stiff spring stable

/**
 * `onChange(value)` is called every time the value moves. `restAt` is how close to the goal
 * counts as having arrived, in the same units as the value.
 */
export function createMotion({
  value = 0,
  stiffness = 260,
  damping = 24,
  friction = 4,
  restAt = 0.001,
  onChange,
}) {
  let goal = value;
  let velocity = 0;
  let mode = null; // 'spring', 'coast', or null when still
  let frame = 0;
  let last = 0;
  let slowSpeed = 0;
  let onSlow = null;

  const halt = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    mode = null;
  };

  const run = (next) => {
    mode = next;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const jumpTo = (next) => {
    halt();
    value = goal = next;
    velocity = 0;
    onChange(value);
  };

  function tick(now) {
    frame = 0;
    // After a pause, such as a hidden tab, continue instead of jumping ahead.
    let left = Math.min(Math.max(0, (now - last) / 1000), 0.05);
    last = now;
    while (left > 0 && mode) {
      const dt = Math.min(left, LONGEST_STEP);
      left -= dt;
      if (mode === 'spring') {
        velocity += (stiffness * (goal - value) - damping * velocity) * dt;
        value += velocity * dt;
        if (Math.abs(goal - value) < restAt && Math.abs(velocity) < restAt * 20) {
          value = goal;
          velocity = 0;
          mode = null;
        }
      } else {
        velocity *= Math.exp(-friction * dt);
        value += velocity * dt;
        if (Math.abs(velocity) < slowSpeed) {
          mode = null;
          onChange(value);
          onSlow(velocity); // usually starts a spring, which uses the rest of this frame
        }
      }
    }
    onChange(value);
    if (mode && !frame) frame = requestAnimationFrame(tick);
  }

  return {
    get value() {
      return value;
    },
    get goal() {
      return goal;
    },
    /** Put the value somewhere and keep it there, as a finger does. */
    hold(next = value) {
      jumpTo(next);
    },
    /** Let a spring pull the value to `next`, optionally starting with some speed. */
    springTo(next, startVelocity) {
      if (reduceMotion.matches) return jumpTo(next);
      goal = next;
      if (startVelocity !== undefined) velocity = startVelocity;
      run('spring');
    },
    /** Keep moving at `startVelocity`, slowing down. `then(velocity)` is called once it is slow. */
    coast(startVelocity, slowerThan, then) {
      if (reduceMotion.matches) return then(0);
      velocity = startVelocity;
      slowSpeed = slowerThan;
      onSlow = then;
      run('coast');
    },
  };
}
