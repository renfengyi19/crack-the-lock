import { expect, test } from '@playwright/test';

/** Makes every random number 0, so the code is 000 and the dials start on 111. */
const fixCode = (page) =>
  page.addInitScript(() => {
    crypto.getRandomValues = (array) => array.fill(0);
  });
const dial = (page, n) => page.getByRole('spinbutton', { name: `Dial ${n}` });
const pull = (page) => page.getByRole('button', { name: 'Pull the shackle' }).click();

test('scrolling, dragging, tapping and keys all turn a dial', async ({ page }) => {
  await fixCode(page);
  await page.goto('/');
  const first = dial(page, 1);
  await expect(first).toHaveAttribute('aria-valuenow', '1');

  await first.hover();
  await page.mouse.wheel(0, 100);
  await expect(first).toHaveAttribute('aria-valuenow', '2');

  const box = await first.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 100, { steps: 5 });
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

test('the page fits a phone without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 700 });
  await page.goto('/');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
