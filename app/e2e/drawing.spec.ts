// Drawing on a play to show what should change. What a line means is unit-tested
// (src/model/drawing.test.ts); this checks the journey, from drawing it to someone else opening it.
import { deflateRawSync } from 'node:zlib';
import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });

test('draw a run and a throw on a phone, copy them, and open the link they come with', async ({ app, page }) => {
  await app.openLink('playbook=vertical-stack-dump-and-swing');
  await app.button('Draw').click();

  // Partway through a step, not only at its start.
  await page.getByRole('slider', { name: 'Moment of the play to draw on' }).fill('0.5');

  /** Draw through these spots with a finger, given in yards from a player or the disc. */
  const finger = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number }[]) =>
    finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  const draw = async (from: string, ...by: [number, number][]) => {
    const box = (await app.watchField.getByTestId(from).boundingBox())!;
    const yard = (await app.watchField.locator('.boundary').boundingBox())!.width / 40;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touch('touchStart', { x, y });
    let last = { x, y };
    // Upright, ahead is up the screen and the home side is on the right.
    for (const [ahead, home] of by) {
      const to = { x: x + home * yard, y: y - ahead * yard };
      for (let k = 1; k <= 8; k++) await touch('touchMove', { x: last.x + ((to.x - last.x) * k) / 8, y: last.y + ((to.y - last.y) * k) / 8 });
      last = to;
    }
    await touch('touchEnd');
  };
  await draw('player-O7', [1, 7], [-9, 11]);
  await expect(page.getByRole('listitem').getByText(/O7 runs from .* plants at .* toward the open side/)).toBeVisible();

  await app.button('Throw').click();
  await draw('disc', [10, 6], [22, 6]);
  await page.getByRole('slider', { name: 'How high throw 2 goes' }).press('ArrowUp');
  await expect(page.getByRole('listitem').getByText(/A throw from .* highest point is/)).toBeVisible();
  await page.getByLabel('Note on line 2').fill('Let it hang');

  await app.button('Copy drawing').click();
  await expect(page.getByText('Copied.')).toBeVisible();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain('Note: Let it hang');

  // Someone else opens the link: the same lines, on the same play, where they can see them.
  const height = page.getByRole('slider', { name: 'How high throw 2 goes' });
  const drawn = await height.getAttribute('aria-valuetext');
  const other = await page.context().newPage();
  await other.goto(message.split('\n').at(-1)!);
  await expect(other.getByRole('slider', { name: 'Moment of the play to draw on' })).toHaveValue('0.5');
  for (const n of [1, 2]) {
    const line = other.getByTestId(`mark-${n}`).locator('.mark');
    await expect(line).toHaveCSS('stroke', 'rgb(255, 79, 195)');
    await expect(line).toHaveAttribute('marker-end', /arrow-mark/);
    await expect(line).toHaveAttribute('d', (await app.watchField.getByTestId(`mark-${n}`).locator('.mark').getAttribute('d'))!);
  }
  await expect(other.getByRole('slider', { name: 'How high throw 2 goes' })).toHaveAttribute('aria-valuetext', drawn!);
  await expect(other.getByRole('listitem').getByText(/O7 runs from/)).toBeVisible();
  await expect(other.getByLabel('Note on line 2')).toHaveValue('Let it hang');

  await app.button('Done').click();
  await expect(app.button('Draw (2)')).toBeVisible();
});

test('a drawing waits on its own play while you look at, and draw on, another', async ({ app, page }) => {
  await app.openLink('playbook=vertical-stack-dump-and-swing');
  const drawLine = async (note: string) => {
    await app.button(/^Draw/).click();
    await app.button('Pen').click();
    const box = (await app.watchField.getByTestId('disc').boundingBox())!;
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y - 60, { steps: 5 });
    await page.mouse.up();
    await page.getByLabel('Note on line 1').fill(note);
    // Share sends the play without the drawing, so it isn't offered here.
    await expect(app.button('Share')).toBeHidden();
    await app.button('Done').click();
    await expect(app.button('Draw (1)')).toBeVisible();
  };
  await drawLine('Mine');
  const plays = page.getByRole('dialog').getByRole('button');
  await app.button('Plays').click();
  await plays.filter({ hasNotText: /swing/i }).filter({ hasText: /under/i }).first().click();
  await expect(app.button('Draw')).toBeVisible();
  await drawLine('Another');
  await app.button('Plays').click();
  await plays.filter({ hasText: /swing/i }).first().click();
  await expect(app.button('Draw (1)')).toBeVisible();
  await app.button('Draw (1)').click();
  await expect(page.getByLabel('Note on line 1')).toHaveValue('Mine');

  // Someone's drawing on the same play, opened in this tab, doesn't replace it either.
  const code = deflateRawSync(JSON.stringify([{ tool: 'pen', step: 1, part: 0, points: [{ x: 50, y: 10 }, { x: 60, y: 20 }], note: 'Theirs' }])).toString('base64url');
  await page.evaluate((hash) => (location.hash = hash), `playbook=vertical-stack-dump-and-swing&draw=${code}`);
  await expect(page.getByLabel('Note on line 1')).toHaveValue('Theirs');
  await app.button('Plays').click();
  await plays.filter({ hasText: /swing/i }).first().click();
  await app.button('Draw (1)').click();
  await expect(page.getByLabel('Note on line 1')).toHaveValue('Mine');
});

test('arrow keys on the slider pick the moment to draw on, without playing', async ({ app, page }) => {
  await app.openLink('playbook=vertical-stack-dump-and-swing');
  await app.button('Draw').click();
  const moment = page.getByRole('slider', { name: 'Moment of the play to draw on' });
  await moment.fill('0.5');
  await moment.press('ArrowRight');
  await page.waitForTimeout(200);
  await expect(moment).toHaveValue('0.55');
});

test('a drawing that loads slowly does not open over the play picked meanwhile', async ({ app, page }) => {
  // Hold back the first thing read, which is the drawing in the link, until the test lets it go.
  await page.addInitScript(() => {
    const read = ReadableStreamDefaultReader.prototype.read;
    const held = new Promise<void>((go) => Object.assign(window, { letGo: go }));
    ReadableStreamDefaultReader.prototype.read = async function (this: ReadableStreamDefaultReader) {
      await held;
      return read.call(this);
    } as typeof read;
  });
  const points = [{ x: 50, y: 10 }, { x: 60, y: 20 }];
  const code = deflateRawSync(JSON.stringify([{ tool: 'pen', step: 2, part: 0.5, points }])).toString('base64url');
  await app.openLink(`playbook=vertical-stack-dump-and-swing&draw=${code}`);
  await app.button('Plays').click();
  await page.getByRole('dialog').getByRole('button').filter({ hasText: /under/i }).first().click();
  await page.evaluate(() => (window as unknown as { letGo: () => void }).letGo());
  await page.waitForTimeout(300);
  await expect(page.locator('.watch-title')).toContainText(/under/i);
  await expect(app.button('Done')).toBeHidden();
  await expect(page.locator('.watch-step .eyebrow')).toHaveText('Setup');
});
