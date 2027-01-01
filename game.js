import { DIGITS, Lock, wrap } from './lock.js';
import { createWheel } from './wheel.js';

const byId = (id) => document.getElementById(id);
const lockElement = byId('lock');
const status = byId('status');
const pullButton = byId('pull');

let lock;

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

function turn(dial, steps) {
  lock.turn(dial, steps);
  render();
}

/** Steps from one digit to another, going backwards if that is quicker. */
function shortestWay(from, to) {
  const forwards = wrap(to - from);
  return forwards > DIGITS / 2 ? forwards - DIGITS : forwards;
}

function pull() {
  if (lock.pull()) {
    const tries = lock.tries === 1 ? 'the first try' : `try ${lock.tries}`;
    status.textContent = `Open! The code was ${lock.code.join('')}, and you got it on ${tries}.`;
  } else {
    status.textContent = `Still locked. ${lock.tries} ${lock.tries === 1 ? 'try' : 'tries'} so far.`;
    lockElement.classList.add('jammed');
  }
  render();
}

function newLock() {
  lock = new Lock();
  status.textContent = 'There are 1,000 possible codes.';
  render();
}

function render() {
  lockElement.classList.toggle('open', lock.open);
  pullButton.disabled = lock.open;
  dials.forEach(({ element, setPosition }, dial) => {
    setPosition(lock.positions[dial]);
    element.ariaValueNow = lock.digit(dial);
    element.ariaDisabled = lock.open;
  });
}

lockElement.addEventListener('animationend', () => lockElement.classList.remove('jammed'));
pullButton.addEventListener('click', pull);
byId('new').addEventListener('click', newLock);
newLock();
