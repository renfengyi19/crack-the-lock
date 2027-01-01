# Crack the lock

A 3-digit luggage lock to play with in the browser. Guess the code, or flip the lock over, look at
the mechanism, and work it out.

**[Play it](https://renfengyi19.github.io/crack-the-lock/)**

## How the lock works

Behind each dial is a wheel with one slot cut into it. The latch has three teeth, one beside each
wheel. It can only slide when every slot is facing its tooth, and sliding pulls its hook out of the
shackle. So if you line up the slots from behind, the dials on the front show the code.

## Code

Plain HTML, CSS and JavaScript, with no libraries and no build step.

- [`lock.js`](lock.js): the rules, with no knowledge of the page
- [`wheel.js`](wheel.js): a drum that turns by scrolling, dragging, tapping or keyboard. The dials and
  the wheels behind them both use it.
- [`game.js`](game.js): connects the two
- [`sound.js`](sound.js): optional sounds, off until you turn them on
- [`styles.css`](styles.css): the 3D lock

## Development

```sh
npm install
npm start          # then open http://localhost:8000
npm test           # the rules
npm run test:e2e   # the game in a browser; needs Google Chrome
```

The heading font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), under the
[SIL Open Font License](fonts/LICENSE.txt).
