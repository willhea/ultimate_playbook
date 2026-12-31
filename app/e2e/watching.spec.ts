// Watching and sharing plays: teammates mostly watch on phones,
// from links. Link packing is unit-tested (src/model/share.test.ts); these check the journeys.
import { test, expect } from './fixtures';
import { encodePlay } from '../src/model/share';
import { createDemoPlay } from '../src/plays';

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('open a shared play, step through it, keep a copy, and browse the playbook', async ({ app, page }) => {
    const play = createDemoPlay();
    await app.openLink(`play=${await encodePlay(play)}`, { fakeClock: true });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(play.title);
    await expect(page.getByText(play.frames[0].notes)).toBeVisible();
    await expect(app.button('Phone preview')).toHaveCount(0); // already on a phone
    await expect(page.getByTestId('stall')).toHaveText('1'); // O1 has the disc

    // Upright, the play attacks up the screen; turn the phone and it attacks to the right.
    await expect(app.watchField).toContainText('ATTACKING ↑');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(app.watchField).toContainText('ATTACKING →');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(app.watchField).toContainText('ATTACKING ↑');

    await app.button('Next step').click();
    await page.clock.runFor(4000);
    await expect(page.getByText(`Step 1 of ${play.frames.length - 1}`)).toBeVisible();
    await expect(page.getByText(play.frames[1].notes)).toBeVisible();

    await app.button('Make my own copy').click();
    await expect(page.getByRole('status')).toContainText('Saved to your plays');
    await expect.poll(async () => (await app.savedPlays()).map((p) => p.title)).toContain(play.title);

    await app.button('Plays').click();
    await page.getByRole('button', { name: /Horizontal stack: poppers split/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horizontal stack: poppers split');
    await expect(page).toHaveURL(/#playbook=horizontal-stack-poppers-split$/);
  });
});

test('a link that was cut off when copied is explained, and the app still works', async ({ app, page }) => {
  const code = await encodePlay(createDemoPlay());
  await app.openLink(`play=${code.slice(0, code.length / 2)}`);
  await expect(page.getByRole('status')).toContainText('cut off');
  await app.button('Plays').click();
  await page.getByRole('button', { name: /Vertical stack: dump and swing/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vertical stack: dump and swing');
});

test('share a play from the editor; the link opens it for anyone', async ({ app, page }) => {
  const play = { ...createDemoPlay(), title: 'Our end-of-game play' };
  await app.open({ plays: [play] });
  await app.button('Share').click();
  const link = page.getByLabel('Link to this play');
  await expect(link).toHaveValue(/#play=[A-Za-z0-9_-]+$/);
  const url = await link.inputValue();

  await page.goto(url);
  await expect(app.watchField).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our end-of-game play');
  await app.button('Make my own copy').click();
  await expect(page.getByLabel('Ultimate Playbook')).toHaveValue('Our end-of-game play'); // on a computer, straight into the editor
});

test('preview a play on a phone, upright and sideways, from a computer', async ({ app, page }) => {
  const play = { ...createDemoPlay(), title: 'Draft: dump and swing' };
  await app.openLink(`play=${await encodePlay(play)}`);
  await app.button('Phone preview').click();

  const preview = page.getByRole('dialog', { name: 'Phone preview' });
  const screen = preview.locator('iframe');
  const phone = page.frameLocator('.phone-screen');
  // The real app runs inside, laid out for a phone held upright.
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText('Draft: dump and swing');
  await expect(phone.getByTestId('field')).toContainText('ATTACKING ↑');
  await expect(phone.getByRole('button', { name: 'Phone preview' })).toHaveCount(0);
  await expect(screen).toHaveAttribute('width', '390');

  await preview.getByRole('button', { name: 'Sideways' }).click();
  await expect(screen).toHaveAttribute('width', '844');
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText('Draft: dump and swing');
  await expect(phone.getByTestId('field')).toContainText('ATTACKING →');

  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft: dump and swing');
});

test('rotate the field on a computer; the pick is remembered until it is rotated back', async ({ app, page }) => {
  await app.openLink('playbook=vertical-stack-dump-and-swing');
  await expect(app.watchField).toContainText('ATTACKING →');
  await app.button('Rotate the field').click();
  await expect(app.watchField).toContainText('ATTACKING ↑');
  await expect(page.getByRole('navigation', { name: 'Playback' })).toBeInViewport({ ratio: 1 });

  await page.reload();
  await expect(app.watchField).toContainText('ATTACKING ↑');
  // The phone preview shows what the team will see, not this viewer's pick.
  await app.button('Phone preview').click();
  await page.getByRole('dialog', { name: 'Phone preview' }).getByRole('button', { name: 'Sideways' }).click();
  await expect(page.frameLocator('.phone-screen').getByTestId('field')).toContainText('ATTACKING →');
  await page.keyboard.press('Escape');

  await app.button('Rotate the field').click();
  await expect(app.watchField).toContainText('ATTACKING →');
});

test('watch a play in 3D: look around, step through it, and go back to the board', async ({ app, page }) => {
  const play = createDemoPlay();
  await app.openLink(`play=${await encodePlay(play)}`);
  await app.button('3D').click();
  const canvas = page.getByRole('img', { name: `${play.title} in 3D` });
  await expect(canvas).toBeVisible();
  await expect(app.watchField).toHaveCount(0);
  await expect(page.getByTestId('stall')).toBeVisible();

  // The picture is drawn, and changes when the camera or the play moves (what it shows is for `npm run screenshots`).
  const picture = async () => (await canvas.screenshot()).toString('base64');
  /** Do something, and wait for the picture to change. */
  const changes = async (act: () => Promise<unknown>) => {
    const before = await picture();
    await act();
    await expect.poll(picture).not.toBe(before);
  };
  await changes(() => app.button('Sideline').click());
  await expect(app.button('Sideline')).toHaveAttribute('aria-pressed', 'true');

  await changes(() => app.button('Thrower’s eyes').click());
  await changes(() => app.button('With the cutter').click());

  // Taking hold of the picture frees the camera from wherever it is.
  const box = (await canvas.boundingBox())!;
  await changes(async () => {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
  });
  await expect(app.button('Free')).toHaveAttribute('aria-pressed', 'true');

  await changes(() => app.button('Next step').click());
  await expect(page.getByText(`Step 1 of ${play.frames.length - 1}`)).toBeVisible();

  await app.button('Board').click();
  await expect(app.watchField).toBeVisible();
  await expect(page.getByText(`Step 1 of ${play.frames.length - 1}`)).toBeVisible();
});

test('read the credits from a shared play, and come back to it where you left off', async ({ app, page }) => {
  const play = createDemoPlay();
  await app.openLink(`play=${await encodePlay(play)}`);
  const step = page.getByText(`Step 1 of ${play.frames.length - 1}`);
  await app.button('Next step').click();
  await expect(step).toBeVisible();

  await app.button('Plays').click();
  await page.getByRole('link', { name: 'Credits and licenses' }).click();
  await expect(page.getByText('Ultimate Playbook is not affiliated with USA Ultimate.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'three' })).toBeVisible();

  await app.button('Back to the app').click();
  await expect(step).toBeVisible();

  // A link straight to the credits works too.
  await page.goto('/#credits');
  await page.reload();
  await app.button('Back to the app').click();
  await expect(page).not.toHaveURL(/#/);
  await expect(page.getByRole('heading', { name: 'Credits' })).toHaveCount(0);
});
