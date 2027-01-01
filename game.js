import { DIGITS, Lock, wrap } from './lock.js';
import { createMotion } from './motion.js';
import { enableSound, play } from './sound.js';
import { createWheel } from './wheel.js';

const OPEN_LIFT = 46; // pixels the shackle rises when it opens
const LOCKED_GIVE = 9; // pixels of play in a locked shackle
const PULL_PIXELS = 26; // how far to drag the shackle before it counts as a pull
const FLIP_DEGREES_PER_PIXEL = 0.55;

const byId = (id) => document.getElementById(id);
const stage = byId('stage');
const lockElement = byId('lock');
const shackle = byId('shackle');
const status = byId('status');
const pullButton = byId('pull');
const HINTS = {
  front:
    'Drag, flick, scroll or tap a dial, then pull the shackle up. With a keyboard, use the arrow or number keys.',
  back: 'Each wheel has one slot. Turn all three to face the steel teeth, then flip the lock back and read the dials.',
};

let lock;
let flipped = false;

const dials = [0, 1, 2].map((dial) => {
  const wheel = createWheel({
    label: `Dial ${dial + 1}`,
    direction: 1,
    onTurn: (steps) => turn(dial, steps),
    onDigit: (digit) => turn(dial, shortestWay(lock.digit(dial), digit)),
  });
  wheel.faces.forEach((face, digit) => (face.textContent = digit));
  byId('dials').append(wheel.element);
  return wheel;
});

// From behind, the wheels are in the opposite order and turn the opposite way.
const cams = [0, 1, 2].map((dial) =>
  createWheel({
    label: `Wheel behind dial ${dial + 1}`,
    direction: -1,
    onTurn: (steps) => turn(dial, steps),
  }),
);
byId('cams').append(...cams.map((cam) => cam.element).reverse());

function turn(dial, steps) {
  lock.turn(dial, steps);
  if (!lock.open) play('click');
  render();
}

/** Steps from one digit to another, going backwards if that is quicker. */
function shortestWay(from, to) {
  const forwards = wrap(to - from);
  return forwards > DIGITS / 2 ? forwards - DIGITS : forwards;
}

// The shackle's height above its closed position, in pixels. The spring is loose, so it
// pops open and rattles when it is stuck.
const lift = createMotion({
  stiffness: 340,
  damping: 15,
  restAt: 0.05,
  onChange: (pixels) => lockElement.style.setProperty('--lift', pixels),
});

// The lock's rotation in degrees. It is face up at 0, 360 and so on.
const turned = createMotion({
  stiffness: 95,
  damping: 15,
  restAt: 0.05,
  onChange(degrees) {
    const radians = (degrees * Math.PI) / 180;
    lockElement.style.setProperty('--turn', `${degrees}deg`);
    // The lock comes up off the suitcase as it turns, and its shadow narrows.
    stage.style.setProperty('--rise', Math.sin(radians) ** 2);
    stage.style.setProperty('--facing', Math.abs(Math.cos(radians)));
  },
});
const showsBack = (degrees) => Math.abs(Math.round(degrees / 180)) % 2 === 1;

function pull() {
  if (lock.pull()) {
    play('open');
    lift.springTo(OPEN_LIFT);
    const tries = lock.tries === 1 ? 'the first try' : `try ${lock.tries}`;
    status.textContent = `Open! The code was ${lock.code.join('')}, and you got it on ${tries}.`;
  } else {
    play('jam');
    status.textContent = `Still locked. ${lock.tries} ${lock.tries === 1 ? 'try' : 'tries'} so far.`;
    lockElement.classList.add('jammed');
    lift.springTo(0, 150); // a tug upwards that the latch stops
  }
  render();
}

function setFlipped(next) {
  if (next === flipped) return;
  flipped = next;
  render();
}

function flip() {
  const goal = (Math.round(turned.goal / 180) + 1) * 180;
  turned.springTo(goal);
  setFlipped(showsBack(goal));
}

/** Describes what can be seen of a slot, for people using a screen reader. */
function slotPosition(dial) {
  const above = shortestWay(lock.digit(dial), lock.code[dial]);
  if (above === 0) return 'slot lined up';
  if (Math.abs(above) > 2) return 'slot out of sight';
  const steps = Math.abs(above) === 1 ? '1 step' : '2 steps';
  return `slot ${steps} ${above > 0 ? 'above' : 'below'} the tooth`;
}

function newLock() {
  lock = new Lock();
  lift.springTo(0);
  status.textContent = 'There are 1,000 possible codes.';
  render();
}

function render() {
  lockElement.classList.toggle('open', lock.open);
  lockElement.classList.toggle('flipped', flipped);
  byId('front').inert = flipped;
  byId('back').inert = !flipped;
  byId('flip').textContent = flipped ? 'Flip it back' : 'Flip it over';
  byId('hint').textContent = flipped ? HINTS.back : HINTS.front;
  pullButton.disabled = lock.open;
  dials.forEach(({ element, setPosition }, dial) => {
    setPosition(lock.positions[dial]);
    element.ariaValueNow = lock.digit(dial);
    element.ariaDisabled = lock.open;
  });
  cams.forEach(({ element, faces, setPosition }, dial) => {
    setPosition(lock.positions[dial]);
    faces.forEach((face, digit) => face.classList.toggle('slot', digit === lock.code[dial]));
    element.ariaValueText = slotPosition(dial);
    element.ariaDisabled = lock.open;
  });
}

// Pulling the shackle itself. A tap on it counts too.
let pullFrom = null;
shackle.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || lock.open) return;
  event.preventDefault();
  pullFrom = event.clientY;
  shackle.setPointerCapture(event.pointerId);
});
shackle.addEventListener('pointermove', (event) => {
  if (pullFrom === null) return;
  const up = Math.max(0, pullFrom - event.clientY);
  if (up < PULL_PIXELS) {
    // It gives a little and then resists.
    lift.hold(LOCKED_GIVE * (1 - Math.exp(-up / 20)));
  } else {
    pullFrom = null;
    pull();
  }
});
shackle.addEventListener('pointerup', () => {
  if (pullFrom === null) return;
  pullFrom = null;
  pull();
});
shackle.addEventListener('pointercancel', () => {
  pullFrom = null;
  if (!lock.open) lift.springTo(0);
});

// Dragging the body sideways turns the lock over.
let flipDrag = null;
const flipDragged = (event) =>
  flipDrag.from + (event.clientX - flipDrag.x) * FLIP_DEGREES_PER_PIXEL;
lockElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || event.target.closest('.wheel, .shackle')) return;
  flipDrag = { x: event.clientX, from: turned.value, moved: false, trail: [] };
});
lockElement.addEventListener('pointermove', (event) => {
  if (!flipDrag) return;
  if (!flipDrag.moved) {
    if (Math.abs(event.clientX - flipDrag.x) < 8) return;
    flipDrag.moved = true;
    flipDrag.x = event.clientX;
    lockElement.setPointerCapture(event.pointerId);
    lockElement.classList.add('turning');
  }
  const degrees = flipDragged(event);
  flipDrag.trail.push({ time: event.timeStamp, degrees });
  if (flipDrag.trail.length > 6) flipDrag.trail.shift();
  turned.hold(degrees);
  setFlipped(showsBack(degrees));
});
const endFlipDrag = (event) => {
  if (!flipDrag) return;
  const { moved, trail } = flipDrag;
  flipDrag = null;
  if (!moved) return;
  lockElement.classList.remove('turning');
  const first = trail[0];
  const last = trail.at(-1);
  const stale = event.timeStamp - last.time > 90 || last.time === first.time;
  const velocity = stale ? 0 : ((last.degrees - first.degrees) / (last.time - first.time)) * 1000;
  // A quick swipe carries it over, even if it was let go before halfway.
  const goal = Math.round((turned.value + velocity * 0.18) / 180) * 180;
  turned.springTo(goal, velocity);
  setFlipped(showsBack(goal));
};
lockElement.addEventListener('pointerup', endFlipDrag);
lockElement.addEventListener('pointercancel', endFlipDrag);

// The lock leans towards the pointer, and the light on it moves.
if (
  matchMedia('(hover: hover)').matches &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches
) {
  addEventListener('pointermove', (event) => {
    if (event.buttons !== 0) return; // stay still while something is being dragged
    const box = stage.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / 420));
    const y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / 420));
    stage.style.setProperty('--lean-x', x);
    stage.style.setProperty('--lean-y', y);
  });
}

lockElement.addEventListener('animationend', (event) => {
  if (event.animationName === 'jam') lockElement.classList.remove('jammed');
});
pullButton.addEventListener('click', pull);
byId('flip').addEventListener('click', flip);
byId('new').addEventListener('click', newLock);
byId('sound').addEventListener('click', ({ currentTarget: button }) => {
  const on = button.ariaPressed !== 'true';
  button.ariaPressed = on;
  enableSound(on);
});
newLock();
// Disabled in the HTML, so that a click before this point is not silently lost.
for (const id of ['flip', 'new', 'sound']) byId(id).disabled = false;
