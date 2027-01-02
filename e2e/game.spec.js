import { expect, test } from '@playwright/test';

/** Makes every random number 0, so the code is 000 and the dials start on 111. */
const fixCode = (page) =>
  page.addInitScript(() => {
    crypto.getRandomValues = (array) => array.fill(0);
  });
const dial = (page, n) => page.getByRole('spinbutton', { name: `Dial ${n}`, exact: true });
const pull = (page) => page.getByRole('button', { name: 'Pull the shackle' }).click();

test('scrolling, dragging, tapping and keys all turn a dial', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  const first = dial(page, 1);
  await expect(first).toHaveAttribute('aria-valuenow', '1');

  await first.hover();
  await page.mouse.wheel(0, 100);
  await expect(first).toHaveAttribute('aria-valuenow', '2');
  await page.waitForTimeout(400); // let it come to rest, because a drag starts from where it is

  const box = await first.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 100, { steps: 5 });
  await page.waitForTimeout(150); // come to a stop, so that it is a drag and not a flick
  await page.mouse.up();
  await expect(first).toHaveAttribute('aria-valuenow', '4');

  await page.mouse.click(x, y - 50);
  await expect(first).toHaveAttribute('aria-valuenow', '3');

  await first.press('ArrowUp');
  await expect(first).toHaveAttribute('aria-valuenow', '4');
  await first.press('9');
  await expect(first).toHaveAttribute('aria-valuenow', '9');
});

test('the lock stays shut until the code is right', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  await pull(page);
  await expect(page.getByRole('status')).toHaveText('Still locked. 1 try so far.');
  for (const n of [1, 2, 3]) await dial(page, n).press('0');
  await pull(page);
  await expect(page.getByRole('status')).toContainText('The code was 000');

  await page.getByRole('button', { name: 'New lock' }).click();
  await expect(page.getByRole('button', { name: 'Pull the shackle' })).toBeEnabled();
});

test('the digit in the middle of the dial is the one that counts', async ({ page }) => {
  await page.goto('/');
  for (const digit of ['0', '3', '7']) {
    await dial(page, 2).press(digit);
    await expect
      .poll(() =>
        dial(page, 2).evaluate((wheel) => {
          const box = wheel.getBoundingClientRect();
          const faces = [...wheel.querySelectorAll('span')].map((face) => {
            const { top, height } = face.getBoundingClientRect();
            return { text: face.textContent, height, middle: top + height / 2 };
          });
          const middle = box.top + box.height / 2;
          // The face opposite is also in the middle, but is further away and so smaller.
          return faces
            .filter((face) => Math.abs(face.middle - middle) < 3)
            .sort((a, b) => b.height - a.height)[0]?.text;
        }),
      )
      .toBe(digit);
  }
});

test('the code can be worked out from the inside', async ({ page }) => {
  await page.goto('/'); // a real random code
  await page.getByRole('button', { name: 'Flip it over' }).click();
  for (const n of [1, 2, 3]) {
    const wheel = page.getByRole('spinbutton', { name: `Wheel behind dial ${n}` });
    for (let i = 0; i < 10; i++) {
      if ((await wheel.getAttribute('aria-valuetext')) === 'slot lined up') break;
      await wheel.press('ArrowUp');
    }
    // The slot must really be level with the tooth, and not just described that way.
    await expect
      .poll(() =>
        wheel.evaluate((element) => {
          const middle = ({ top, height }) => top + height / 2;
          const slot = element.querySelector('.slot').getBoundingClientRect();
          return Math.abs(middle(slot) - middle(element.getBoundingClientRect()));
        }),
      )
      .toBeLessThan(2);
  }
  await page.getByRole('button', { name: 'Flip it back' }).click();
  const code = [];
  for (const n of [1, 2, 3]) code.push(await dial(page, n).getAttribute('aria-valuenow'));
  await pull(page);
  await expect(page.getByRole('status')).toContainText(`The code was ${code.join('')}`);
});

test('wheels inside follow the pointer, like the dials', async ({ page }) => {
  await fixCode(page); // dials on 111 and slots at 0, so each slot is one step away
  await page.goto('/');
  await page.getByRole('button', { name: 'Flip it over' }).click();
  await page.waitForTimeout(900);
  const wheel = page.getByRole('spinbutton', { name: 'Wheel behind dial 3' });
  await expect(wheel).toHaveAttribute('aria-valuetext', 'slot 1 step below the tooth');
  const box = await wheel.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 50, { steps: 5 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(wheel).toHaveAttribute('aria-valuetext', 'slot lined up');
});

test('a flicked dial keeps spinning and stops on a digit', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  const first = dial(page, 1);
  const box = await first.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y + 30);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) {
    await page.mouse.move(x, y + 30 - i * 15);
    await page.waitForTimeout(8);
  }
  await page.mouse.up();
  // Dragged one step, so anything more is the spin.
  await expect
    .poll(async () => Number(await first.getAttribute('aria-valuenow')))
    .toBeGreaterThan(3);
  // Once it is at rest, the digit in the middle is the one the game has.
  await expect
    .poll(async () => {
      const angle = await first.evaluate(
        (wheel) => parseFloat(wheel.querySelector('.drum').style.getPropertyValue('--angle')) / 36,
      );
      return angle - Number(await first.getAttribute('aria-valuenow'));
    })
    .toBe(0);
});

test('the shackle can be pulled by hand', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  const shackle = page.locator('#shackle');
  const tug = async () => {
    const { width } = await shackle.boundingBox();
    // The top of the arch. hover() first waits for it to stop moving after the last tug.
    await expect(page.locator('.jammed')).toHaveCount(0);
    await shackle.hover({ position: { x: width / 2, y: 10 } });
    const box = await shackle.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + 10];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 40, { steps: 4 });
    await page.mouse.up();
  };
  await tug();
  await expect(page.getByRole('status')).toHaveText('Still locked. 1 try so far.');
  for (const n of [1, 2, 3]) await dial(page, n).press('0');
  await tug();
  await expect(page.getByRole('status')).toContainText('you got it on try 2');
});

test('dragging the body sideways turns the lock over', async ({ page }) => {
  await page.goto('/');
  const box = await page.locator('#front').boundingBox();
  const [x, y] = [box.x + 20, box.y + box.height - 12]; // a corner, clear of the dials
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 250, y, { steps: 10 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Flip it back' })).toBeVisible();
  await page.getByRole('button', { name: 'Flip it back' }).click();
  await expect(page.getByRole('button', { name: 'Flip it over' })).toBeVisible();
});

test('only the side facing you can be used', async ({ page }) => {
  await page.goto('/');
  const canFocus = (label) =>
    page.getByLabel(label, { exact: true }).evaluate((element) => {
      element.focus();
      return document.activeElement === element;
    });
  expect(await canFocus('Dial 1')).toBe(true);
  expect(await canFocus('Wheel behind dial 1')).toBe(false);
  await page.getByRole('button', { name: 'Flip it over' }).click();
  expect(await canFocus('Dial 1')).toBe(false);
  expect(await canFocus('Wheel behind dial 1')).toBe(true);
});

test('sound is off until it is turned on', async ({ page }) => {
  await page.addInitScript(() => {
    window.played = 0;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played++;
      return start.apply(this, args);
    };
  });
  await page.goto('/');
  const played = () => page.evaluate(() => window.played);
  await dial(page, 1).press('ArrowUp');
  expect(await played()).toBe(0);

  const button = page.getByRole('button', { name: 'Sound' });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(async () => {
    await dial(page, 1).press('ArrowUp');
    expect(await played()).toBeGreaterThan(0);
  }).toPass();

  await button.click();
  await page.waitForTimeout(200);
  const before = await played();
  await dial(page, 1).press('ArrowUp');
  expect(await played()).toBe(before);
});

test('a click while the game is still loading is not lost', async ({ page }) => {
  await page.route('**/game.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  const flip = page.getByRole('button', { name: 'Flip it over' });
  await expect(flip).toBeDisabled();
  await flip.click(); // waits until the button is enabled
  await expect(page.getByRole('button', { name: 'Flip it back' })).toBeVisible();
});

test('a drag that the system interrupts does no harm', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  const first = dial(page, 1);
  const box = await first.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 50, { steps: 5 });
  await expect(first).toHaveClass(/dragging/);
  await first.dispatchEvent('pointercancel');
  await expect(first).not.toHaveClass(/dragging/);
  const digit = await first.getAttribute('aria-valuenow');
  await page.mouse.move(x, y - 200, { steps: 5 });
  await page.mouse.up();
  await expect(first).toHaveAttribute('aria-valuenow', digit);

  const shackle = page.locator('#shackle');
  const arch = await shackle.boundingBox();
  await page.mouse.move(arch.x + arch.width / 2, arch.y + 10);
  await page.mouse.down();
  await page.mouse.move(arch.x + arch.width / 2, arch.y + 5);
  const before = await page.getByRole('status').textContent();
  await shackle.dispatchEvent('pointercancel');
  await page.mouse.up();
  await expect(page.getByRole('status')).toHaveText(before); // not counted as a try
});

test('the lock can jam again after a wrong guess, and other keys are ignored', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  for (let tries = 1; tries <= 2; tries++) {
    await pull(page);
    await expect(page.locator('.jammed')).toHaveCount(1);
    await expect(page.locator('.jammed')).toHaveCount(0);
  }
  await expect(page.getByRole('status')).toHaveText('Still locked. 2 tries so far.');
  for (const key of ['a', 'Home', 'Control+5']) await dial(page, 1).press(key);
  await expect(dial(page, 1)).toHaveAttribute('aria-valuenow', '1');
});

test('the page fits a phone without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 700 });
  await page.goto('/');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
