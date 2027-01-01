import { DIGITS, Lock, wrap } from './lock.js';
import { enableSound, play } from './sound.js';
import { createWheel } from './wheel.js';

const byId = (id) => document.getElementById(id);
const lockElement = byId('lock');
const status = byId('status');
const pullButton = byId('pull');
const HINTS = {
  front: 'Scroll, drag or tap a dial. With a keyboard, use the arrow or number keys.',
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

function pull() {
  if (lock.pull()) {
    play('open');
    const tries = lock.tries === 1 ? 'the first try' : `try ${lock.tries}`;
    status.textContent = `Open! The code was ${lock.code.join('')}, and you got it on ${tries}.`;
  } else {
    play('jam');
    status.textContent = `Still locked. ${lock.tries} ${lock.tries === 1 ? 'try' : 'tries'} so far.`;
    lockElement.classList.add('jammed');
  }
  render();
}

function flip() {
  flipped = !flipped;
  render();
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

lockElement.addEventListener('animationend', () => lockElement.classList.remove('jammed'));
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
