// Building a play in the editor. The editing rules themselves are unit-tested
// (src/model/edit.test.ts); these check that the editor wires them up.
import { test, expect } from './fixtures';
import { TRAIL } from '../src/model/defenders';
import { createPlay } from '../src/model/defaults';
import { addStep, updateFrame } from '../src/model/edit';
import { createDemoPlay } from '../src/plays';

test('build a step: drag a run, bend it, and throw to the runner', async ({ app, page }) => {
  await app.open({ plays: [createPlay('Blank')] });
  await app.button('Add step').click();
  expect(await app.editingStep()).toBe(1);

  const start = await app.playerState('O5');
  const end = { x: start.x - 6, y: 32 };
  await app.dragPlayer('O5', end);
  expect(await app.playerState('O5')).toMatchObject({ x: expect.closeTo(end.x, 0), y: expect.closeTo(end.y, 0) });
  const route = app.field.getByTestId('route-O5');
  await expect(route).toBeVisible();

  const straight = await route.getAttribute('d');
  await app.dragHandle('O5', { x: (start.x + end.x) / 2 + 4, y: (start.y + end.y) / 2 - 4 });
  await expect(route).not.toHaveAttribute('d', straight!);
  await app.field.getByTestId('handle-O5').dblclick();
  await expect(route).toHaveAttribute('d', straight!);

  await app.dragDiscTo('O5');
  await expect(page.getByLabel(/Throw released/)).toBeVisible();
  const disc = await app.discState();
  expect(Math.hypot(disc.x - end.x, disc.y - end.y)).toBeLessThan(1.5);
});

test('holding the disc to stall 10 is flagged until the play is quick enough (decision #61)', async ({ app, page }) => {
  const play = addStep(createPlay('Blank'), 0);
  await app.open({ plays: [updateFrame(play, 1, { duration: 9.5 })] });
  const problem = page.getByRole('status').filter({ hasText: 'O1 still has the disc at stall 10' });
  await expect(problem).toBeVisible();
  await app.stepChip(1).click();
  await expect(page.getByTestId('stall')).toHaveText('10');

  await page.getByLabel(/^Length/).fill('2');
  await expect(problem).toHaveCount(0);
  await expect(page.getByTestId('stall')).toHaveText('3');
});

test('defenders follow the player they guard, unless placed by hand', async ({ app, page }) => {
  await app.open({ plays: [createPlay('Blank')] });
  await app.button('Add step').click();
  const o5 = await app.playerState('O5');
  const run = { x: o5.x + 12, y: 32 };
  await app.dragPlayer('O5', run);
  const following = await app.playerState('D5');
  expect(Math.hypot(following.x - run.x, following.y - run.y)).toBeCloseTo(TRAIL, 0); // a step behind

  await app.dragPlayer('D5', { x: run.x - 6, y: 25 });
  expect(await app.playerState('D5')).toMatchObject({ x: expect.closeTo(run.x - 6, 0), y: expect.closeTo(25, 0) });
  await page.getByRole('group', { name: 'Position mode' }).getByRole('button', { name: 'Automatic' }).click();
  expect(await app.playerState('D5')).toMatchObject({ x: expect.closeTo(following.x, 1), y: expect.closeTo(following.y, 1) });
});

test('show the force on the mark, flip it, and hide it', async ({ app, page }) => {
  await app.open({ plays: [createDemoPlay()] });
  await expect(app.field.getByTestId('force-label')).toHaveText(/force home \(flick\)/i);
  const arrow = app.field.getByTestId('force-arrow').locator('path');
  await expect(arrow).toHaveAttribute('transform', 'rotate(90)'); // down, toward the home sideline
  await expect(app.field.getByTestId('mark-arms')).toHaveCount(1); // only the mark has arms
  await expect(app.field.getByTestId('player-D1').getByTestId('mark-arms')).toHaveCount(1);
  await expect(app.field.getByTestId('force-break-side')).toBeVisible();
  const before = await app.playerState('D1');

  await app.button('Flip force').click();
  await expect(app.field.getByTestId('force-label')).toHaveText(/force away \(backhand\)/i);
  await expect(arrow).toHaveAttribute('transform', 'rotate(-90)');
  const o1 = await app.playerState('O1');
  expect((await app.playerState('D1')).y).toBeGreaterThan(o1.y); // the mark moved to the new break side
  await app.button('Undo').click();
  expect((await app.playerState('D1')).y).toBeCloseTo(before.y, 1);

  await page.getByLabel('Show force').uncheck();
  await expect(arrow).toHaveCount(0);
  await expect(app.field.getByTestId('mark-arms')).toHaveCount(0);
  await expect(app.field.getByTestId('force-break-side')).toHaveCount(0);
});

test('re-space the stack from the setup', async ({ app, page }) => {
  await app.open({ plays: [createPlay('Blank')] });
  const gap = async () => (await app.playerState('O4')).x - (await app.playerState('O3')).x;
  expect(await gap()).toBeCloseTo(5, 0);
  await page.getByLabel('Space between cutters').fill('7');
  expect(await gap()).toBeCloseTo(7, 0);
  await app.button('Undo').click();
  expect(await gap()).toBeCloseTo(5, 0);
});

test('undo and redo a drag from the keyboard and the toolbar', async ({ app, page }) => {
  await app.open({ plays: [createPlay('History')] });
  await expect(app.button('Undo')).toBeDisabled();
  const start = await app.playerState('O6');
  await app.dragPlayer('O6', { x: start.x + 8, y: 6 });

  await page.keyboard.press('Control+z');
  expect(await app.playerState('O6')).toMatchObject({ x: start.x, y: start.y });
  await app.button('Redo').click();
  expect((await app.playerState('O6')).y).toBeCloseTo(6, 0);
  await app.button('Undo').click();
  expect(await app.playerState('O6')).toMatchObject({ x: start.x, y: start.y });
});

test('set facing by hand and change who a defender guards', async ({ app, page }) => {
  await app.open({ plays: [createPlay('Blank')] });
  await page.keyboard.press('Digit4');
  const auto = (await app.playerState('O4')).facing;
  await page.keyboard.press('e'); // turn 15° to the right
  expect(((await app.playerState('O4')).facing - auto + 360) % 360).toBeCloseTo(15, 0);
  await app.button('Automatic').click();
  expect((await app.playerState('O4')).facing).toBeCloseTo(auto, 0);

  await page.keyboard.press('Shift+Digit3');
  await page.getByLabel('Guarding').selectOption({ label: 'Offense 7' });
  const d3 = await app.playerState('D3');
  const o7 = await app.playerState('O7');
  const toO7 = ((Math.atan2(o7.y - d3.y, o7.x - d3.x) * 180) / Math.PI + 360) % 360;
  expect(d3.facing).toBeCloseTo(toO7, 0);
});

test('rename, reorder and delete steps', async ({ app, page }) => {
  const play = createDemoPlay();
  await app.open({ plays: [play] });
  await app.stepChip(1).click();
  const name = page.getByLabel('Step name');
  await name.fill('First cut');
  await name.press('n'); // typing never triggers shortcuts ("n" adds a step)
  await name.press('Tab');
  await expect(app.stepChip(1)).toContainText('First cutn');

  await app.button('Move later').click();
  await expect(app.stepChip(2)).toContainText('First cutn');
  await app.button('Delete step').click();
  await app.button('Confirm delete').click();
  // The setup, the steps left after deleting one, and "Add step".
  await expect(page.locator('.steps .step-chip')).toHaveCount(play.frames.length);
});

test('the player with the disc cannot be removed', async ({ app, page }) => {
  await app.open({ plays: [createPlay('Blank')] });
  await app.button('Remove a offense player').click();
  await expect(app.player('O7')).toHaveCount(0);
  await page.keyboard.press('Digit1');
  await expect(app.button('Remove player')).toBeDisabled();
});

test('check a play in 3D while building it, and share it so it opens in 3D (decision #39)', async ({ app, page }) => {
  const play = createDemoPlay();
  await app.open({ plays: [play] });
  await app.button('3D').click();
  const canvas = page.getByRole('img', { name: `${play.title} in 3D` });
  await expect(canvas).toBeVisible();
  await expect(app.field).toHaveCount(0);

  // Editing carries on around it.
  await app.button('Add step').click();
  await expect(app.stepChip(play.frames.length)).toBeVisible();

  await app.button('Share').click();
  await expect(page.getByLabel('Open in 3D')).toBeChecked();
  const link = page.getByLabel('Link to this play');
  await expect(link).toHaveValue(/#play=[A-Za-z0-9_-]+&view=3d$/);
  await page.goto(await link.inputValue());
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(play.title);
  await expect(canvas).toBeVisible();

  // Players are moved on the board, so a copy opens there.
  await app.button('Make my own copy').click();
  await expect(app.field).toBeVisible();
});
