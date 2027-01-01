/** A drum that turns by dragging, flicking, scrolling, tapping or keyboard. */

import { DIGITS } from './lock.js';
import { createMotion } from './motion.js';

const STEP_DEGREES = 360 / DIGITS;
// One step of the drum's surface, so a digit stays under the finger that drags it.
const DRAG_PIXELS_PER_STEP = 56;
const SCROLL_PIXELS_PER_STEP = 40;
const SCROLL_PAUSE_MS = 140;
const TAP_PIXELS = 5;
// Speeds are in steps per second.
const FLICK_SPEED = 2.5;
const TOP_SPEED = 45;
const VELOCITY_WINDOW_MS = 90;

/**
 * `direction` is 1 if the next digit comes up from below, or -1 if it comes down from
 * above. `onTurn(steps)` is called with whole steps, each time the drum passes a digit.
 */
export function createWheel({ label, direction, onTurn, onDigit }) {
  const element = document.createElement('div');
  element.className = 'wheel';
  element.tabIndex = 0;
  element.role = 'spinbutton';
  element.ariaLabel = label;
  element.ariaValueMin = '0';
  element.ariaValueMax = '9';
  const drum = document.createElement('div');
  drum.className = 'drum';
  drum.ariaHidden = 'true';
  for (let i = 0; i < DIGITS; i++) {
    const face = document.createElement('span');
    face.style.setProperty('--at', `${-i * direction * STEP_DEGREES}deg`);
    drum.append(face);
  }
  element.append(drum);

  // The whole position that the game knows about. The drum itself can be between two.
  let settled = 0;
  // While the visitor moves the drum, the game is told about each digit that passes.
  let following = false;

  const motion = createMotion({
    friction: 2.5,
    onChange(position) {
      drum.style.setProperty('--angle', `${position * direction * STEP_DEGREES}deg`);
      if (following) report(Math.round(position));
    },
  });

  const report = (position) => {
    if (position === settled) return;
    const steps = position - settled;
    settled = position;
    onTurn(steps);
  };

  const disabled = () => element.ariaDisabled === 'true';

  /** Come to rest on a digit, carrying on a little in the direction of travel. */
  const settle = (velocity = 0) => {
    const rest = Math.round(motion.value + velocity * 0.12);
    report(rest);
    following = false;
    motion.springTo(rest, velocity);
  };

  let scrollGoal = null;
  let scrollTimer;
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (disabled()) return;
      // A mouse wheel sends one big jump per notch. Limit it to one step.
      const limit = SCROLL_PIXELS_PER_STEP;
      const pixels = Math.max(-limit, Math.min(limit, event.deltaY));
      scrollGoal = (scrollGoal ?? settled) + (pixels / SCROLL_PIXELS_PER_STEP) * direction;
      following = false;
      report(Math.round(scrollGoal));
      motion.springTo(scrollGoal);
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        scrollGoal = null;
        motion.springTo(settled);
      }, SCROLL_PAUSE_MS);
    },
    { passive: false },
  );

  let drag = null;
  const dragged = (event) =>
    drag.from + ((drag.y - event.clientY) / DRAG_PIXELS_PER_STEP) * direction;

  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || disabled()) return;
    clearTimeout(scrollTimer);
    scrollGoal = null;
    // Catches the drum if it is still spinning.
    motion.hold();
    drag = { y: event.clientY, from: motion.value, moved: false, trail: [] };
    following = true;
    element.setPointerCapture(event.pointerId);
    element.classList.add('dragging');
  });
  element.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (Math.abs(event.clientY - drag.y) >= TAP_PIXELS) drag.moved = true;
    const position = dragged(event);
    drag.trail.push({ time: event.timeStamp, position });
    if (drag.trail.length > 8) drag.trail.shift();
    motion.hold(position);
  });
  element.addEventListener('pointerup', (event) => {
    if (!drag) return;
    const { moved, trail } = drag;
    drag = null;
    element.classList.remove('dragging');
    if (!moved) {
      following = false;
      motion.springTo(settled);
      // Bring the half that was tapped into the middle.
      const { top, height } = element.getBoundingClientRect();
      onTurn(event.clientY > top + height / 2 ? direction : -direction);
      return;
    }
    const velocity = releaseVelocity(trail, event.timeStamp);
    if (Math.abs(velocity) < FLICK_SPEED) settle(velocity);
    else motion.coast(velocity, FLICK_SPEED, settle);
  });
  element.addEventListener('pointercancel', () => {
    if (!drag) return;
    drag = null;
    element.classList.remove('dragging');
    settle();
  });

  element.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') onTurn(1);
    else if (event.key === 'ArrowDown') onTurn(-1);
    else if (/^[0-9]$/.test(event.key) && !event.metaKey && !event.ctrlKey) {
      onDigit?.(Number(event.key));
    } else return;
    event.preventDefault();
  });

  return {
    element,
    faces: [...drum.children],
    /** Called by the game with the position it has. The drum turns there if it is elsewhere. */
    setPosition(next) {
      if (next === settled) return;
      settled = next;
      following = false;
      scrollGoal = null;
      motion.springTo(next);
    },
  };
}

/** How fast the drum was moving when it was let go, from the last moments of the drag. */
function releaseVelocity(trail, now) {
  const recent = trail.filter(({ time }) => now - time <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0; // the finger had stopped before it lifted
  const first = recent[0];
  const last = recent.at(-1);
  if (last.time === first.time) return 0;
  const velocity = ((last.position - first.position) / (last.time - first.time)) * 1000;
  return Math.max(-TOP_SPEED, Math.min(TOP_SPEED, velocity));
}
