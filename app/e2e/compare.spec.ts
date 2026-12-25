// The hidden page that shows the same cut with different defender timings (decision #26).
import { test, expect } from './fixtures';

test('the defender-timing comparison shows six versions of the cut on one clock', async ({ page }) => {
  await page.clock.install();
  await page.goto('/#compare=defense');

  const cells = page.locator('.compare-cell');
  await expect(cells).toHaveCount(6);
  await expect(cells.first()).toHaveAccessibleName(/^A: 0\.2 s late, chases at full speed$/);
  await expect(page.locator('.compare-cell.is-current')).toHaveCount(1);
  await expect(page.locator('.compare-cell.is-current .compare-key')).toHaveText('B');
  await expect(cells.locator('.compare-result')).toHaveCount(6);
  await expect(cells.locator('.compare-result').first()).toContainText('Beaten by');

  // Slow it down, play, and every field moves on the same clock.
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '½' }).click();
  await expect(page.getByRole('button', { name: '½' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Play' }).click();
  await page.clock.runFor(2000);
  await expect(page.locator('.compare-time')).toHaveText('1.0 s');
  const times = await page.getByTestId('field').evaluateAll((fields) => fields.map((f) => f.getAttribute('data-time')));
  expect(times).toHaveLength(6);
  expect(new Set(times).size).toBe(1);
  await page.getByRole('button', { name: 'Pause' }).click();
});

test('the release comparison shows the throw released late and on the plant', async ({ page }) => {
  await page.goto('/#compare=release');
  const cells = page.locator('.compare-cell');
  await expect(cells).toHaveCount(4);
  await expect(cells.first()).toHaveAccessibleName('A: Released late, as the plays are now');
  await expect(cells.nth(2)).toHaveAccessibleName('C: On the plant, a normal lead pass');
  await expect(page.locator('.compare-cell.is-current .compare-key')).toHaveText('A');
  await expect(cells.locator('.compare-result').nth(1)).toContainText('In the air');
});

test('watch one example of each throw on a phone, from above and from the side (decision #42)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#compare=throws');
  await expect(page.locator('.compare-cell')).toHaveCount(6);
  await expect(page.locator('.throw-side')).toHaveCount(6);
  const disc = page.locator('.throw-side-disc').first();
  const before = await disc.getAttribute('transform');
  await page.getByRole('slider', { name: 'Time' }).fill('1.2');
  expect(await disc.getAttribute('transform')).not.toBe(before);
  // Nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
