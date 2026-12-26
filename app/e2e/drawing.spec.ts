// Drawing on a play to show what should change. What a line means is unit-tested
// (src/model/drawing.test.ts); this checks the journey, from drawing it to someone else opening it.
import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });

test('draw a run and a throw on a phone, copy them, and open the link they come with', async ({ app, page }) => {
  await app.openLink('playbook=vertical-stack-dump-and-swing');
  await app.button('Draw').click();

  /** Draw through these spots, given in yards from a player or the disc. */
  const draw = async (from: string, ...by: [number, number][]) => {
    const box = (await app.watchField.getByTestId(from).boundingBox())!;
    const yard = (await app.watchField.locator('.boundary').boundingBox())!.width / 40;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Upright, ahead is up the screen and the home side is on the right.
    for (const [ahead, home] of by) await page.mouse.move(x + home * yard, y - ahead * yard, { steps: 8 });
    await page.mouse.up();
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

  // Someone else opens the link: the same lines, on the same play.
  const other = await page.context().newPage();
  await other.goto(message.split('\n').at(-1)!);
  await expect(other.getByTestId('mark-2')).toBeVisible();
  await expect(other.getByRole('listitem').getByText(/O7 runs from/)).toBeVisible();
  await expect(other.getByLabel('Note on line 2')).toHaveValue('Let it hang');

  await app.button('Done').click();
  await expect(app.button('Draw (2)')).toBeVisible();
});
