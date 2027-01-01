/** A drum that turns by scrolling, dragging, tapping or keyboard. */

import { DIGITS } from './lock.js';

const STEP_DEGREES = 360 / DIGITS;
const DRAG_PIXELS_PER_STEP = 50;
const SCROLL_PIXELS_PER_STEP = 40;
const TAP_PIXELS = 5;

/**
 * `direction` is 1 if the next digit comes up from below, or -1 if it comes down from
 * above. `onTurn(steps)` is called with whole steps.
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

  let position = 0;
  const show = (offset = 0) => {
    drum.style.setProperty('--angle', `${(position + offset) * direction * STEP_DEGREES}deg`);
  };

  let scrolled = 0;
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // A mouse wheel sends one big jump per notch. Limit it to one step.
      const limit = SCROLL_PIXELS_PER_STEP;
      scrolled += Math.max(-limit, Math.min(limit, event.deltaY));
      const steps = Math.trunc(scrolled / SCROLL_PIXELS_PER_STEP);
      if (steps === 0) return;
      scrolled = 0;
      onTurn(steps * direction);
    },
    { passive: false },
  );

  let startY = null;
  const dragged = (event) => ((startY - event.clientY) / DRAG_PIXELS_PER_STEP) * direction;
  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    startY = event.clientY;
    element.setPointerCapture(event.pointerId);
    element.classList.add('dragging');
  });
  element.addEventListener('pointermove', (event) => {
    if (startY !== null && element.ariaDisabled !== 'true') show(dragged(event));
  });
  const release = (event) => {
    if (startY === null) return;
    const isTap = Math.abs(event.clientY - startY) < TAP_PIXELS;
    let steps = Math.round(dragged(event));
    if (isTap) {
      // Bring the half that was tapped into the middle.
      const { top, height } = element.getBoundingClientRect();
      steps = event.clientY > top + height / 2 ? direction : -direction;
    }
    startY = null;
    element.classList.remove('dragging');
    show();
    if (steps !== 0) onTurn(steps);
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', () => {
    startY = null;
    element.classList.remove('dragging');
    show();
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
    setPosition(next) {
      position = next;
      show();
    },
  };
}
