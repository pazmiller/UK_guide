import { expect, test } from '@playwright/test';

test.describe('touch interaction', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('tap the poster itself to pause and resume; the back link still navigates', async ({ page }) => {
    await page.goto('/othercities/york');
    const video = page.locator('main video');
    const toggle = page.getByRole('button', { name: /约克海报动画/ });
    await expect(toggle).toHaveAccessibleName('暂停约克海报动画');
    await expect(toggle.locator('svg')).toHaveCount(0);
    const box = (await video.boundingBox())!;
    const tapPoster = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tapPoster();
    await expect(video).toHaveJSProperty('paused', true);
    await tapPoster();
    await expect(video).toHaveJSProperty('paused', false);
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(video).toHaveJSProperty('paused', true);
    await page.keyboard.press('Enter');
    await expect(video).toHaveJSProperty('paused', false);
    await page.getByRole('region', { name: /约克/ }).getByRole('link', { name: 'Other Cities' }).tap();
    await expect(page).toHaveURL(/\/othercities$/);
  });
});

test('York plays inline and respects an explicit pause across scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/othercities/york');
  const video = page.locator('video').filter({ visible: true }).first();
  await expect(page.getByRole('button', { name: '暂停约克海报动画' })).toBeVisible();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await video.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: '暂停约克海报动画' }).click();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('paused', true);
  await page.getByRole('button', { name: '播放约克海报动画' }).click();
  await expect(video).toHaveJSProperty('paused', false);
});

test('reduced motion keeps the original York photo without requesting the clip', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname));
  await page.goto('/othercities/york');
  await expect(page.locator('[style*="/locations/york-poster.webp"]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /约克海报动画/ })).toHaveCount(0);
  expect(requests.filter(path => path.endsWith('-ascii.mp4'))).toEqual([]);
});

test('a failed video leaves the photo visible', async ({ page }) => {
  await page.route('**/york*-ascii.mp4', route => route.abort());
  await page.goto('/othercities/york');
  await expect.poll(() => page.locator('video').first().evaluate((v: HTMLVideoElement) => !!v.error)).toBe(true);
  await expect(page.locator('[style*="/locations/york-poster.webp"]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /约克海报动画/ })).toHaveCount(0);
});

for (const [directory, slugs] of Object.entries({
  othercities: ['york', 'edinburgh', 'glasgow', 'nottingham', 'southampton', 'swansea', 'colchester', 'bath', 'oxford', 'wiltshire', 'middlesbrough'],
  europa: ['copenhagen', 'paris', 'poland', 'iceland', 'stockholm', 'koln'],
})) {
  test(`${directory} index does not load poster videos`, async ({ page }) => {
    const clips: string[] = [];
    page.on('request', req => { if (req.url().endsWith('-ascii.mp4')) clips.push(req.url()); });
    await page.goto('/' + directory);
    await expect(page.locator('main h1').first()).toBeAttached();
    await expect(page.locator('main video')).toHaveCount(0);
    expect(clips).toEqual([]);
  });
  for (const slug of slugs) {
    for (const profile of [
      { width: 1440, height: 900, suffix: '-hd', videoWidth: 1280, videoHeight: 560 },
      { width: 390, height: 844, suffix: '', videoWidth: 576, videoHeight: 384 },
    ]) {
      test(`${directory}/${slug} plays only its ${profile.width}px viewport clip without the old ribbon`, async ({ page }) => {
        await page.setViewportSize({ width: profile.width, height: profile.height });
        const requested = new Set<string>();
        page.on('request', req => {
          const path = new URL(req.url()).pathname;
          if (path.endsWith('-ascii.mp4')) requested.add(path);
        });
        await page.goto(`/${directory}/${slug}`, { waitUntil: 'domcontentloaded' });
        const video = page.locator('main video');
        await video.scrollIntoViewIfNeeded();
        await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
        await expect(video).toHaveJSProperty('loop', true);
        await expect(video.locator('..').locator('svg[viewBox="0 0 1200 90"]')).toHaveCount(0);
        expect([...requested]).toEqual([`/locations/${slug}${profile.suffix}-ascii.mp4`]);
        await expect(video).toHaveJSProperty('videoWidth', profile.videoWidth);
        await expect(video).toHaveJSProperty('videoHeight', profile.videoHeight);
      });
    }
  }
}

test('resizing across the HD breakpoint preserves the active lightweight export', async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 844 });
  const clips = new Set<string>();
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path.endsWith('-ascii.mp4')) clips.add(path);
  });
  await page.goto('/othercities/edinburgh');
  const video = page.locator('main video');
  const currentTime = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(currentTime).toBeGreaterThan(0);
  const beforeResize = await currentTime();
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect.poll(currentTime).toBeGreaterThan(beforeResize);
  await expect(video).toHaveJSProperty('videoWidth', 576);
  expect([...clips]).toEqual(['/locations/edinburgh-ascii.mp4']);
});

test('reduced motion on wide Edinburgh does not fetch either video', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', req => { if (req.url().endsWith('-ascii.mp4')) requests.push(req.url()); });
  await page.goto('/othercities/edinburgh');
  await expect(page.locator('[style*="edinburgh-poster.webp"]')).toBeVisible();
  await expect(page.locator('main video')).not.toHaveAttribute('src', /.+/);
  expect(requests).toEqual([]);
});
