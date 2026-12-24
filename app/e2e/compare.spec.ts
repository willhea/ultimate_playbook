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
