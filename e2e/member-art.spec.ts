import { expect, test } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
test.use({ hasTouch: true });

test('private member card: Chinese ID, compressed images and full artwork', async ({ page }) => {
  test.skip(!url, 'Requires a build with member UI enabled');
  const origin = new URL(url!).origin;
  const id = '00000000-0000-4000-8000-000000000001';
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(({ key, id }) => {
    localStorage.setItem(key, JSON.stringify({
      user: { id, email: 'test@example.invalid' }, access_token: 'mock', refresh_token: 'mock',
      expires_at: Math.floor(Date.now()/1000) + 3600, token_type: 'bearer',
    }));
  }, { key: 'sb-' + new URL(origin).hostname.split('.')[0] + '-auth-token', id });
  await page.route('**/api/member/contributions', route => route.fulfill({ json: { items: [] } }));
  const images = new Map<string, Buffer>();
  let frame: { x: number; y: number; zoom: number } | null = null;
  let profile = { handle: 'before' };
  await page.route(origin + '/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/rpc/member_cover_frame')) return route.fulfill({ body: JSON.stringify(frame), contentType: 'application/json' });
    if (path.endsWith('/member_profiles')) {
      if (req.method() === 'PATCH') profile = req.postDataJSON();
      return route.fulfill({ json: [profile] });
    }
    if (!path.startsWith('/storage/')) return route.fulfill({ json: [] });
    const bucket = path.includes('member-avatars') ? 'member-avatars' : 'member-art';
    if (path.includes('/list/')) return route.fulfill({ json: images.has(bucket) ? [{ name: 'image.webp' }] : [] });
    if (req.method() === 'DELETE') {
      images.delete(bucket);
      return route.fulfill({ json: [] });
    }
    expect(path.endsWith('/' + id + '/image.webp')).toBe(true);
    if (req.method() === 'GET') return route.fulfill({ body: images.get(bucket), contentType: 'image/webp' });
    const body = req.postDataBuffer()!;
    if (bucket === 'member-art') {
      const metadata = body.toString().match(/name="metadata"\r\n\r\n([^\r]+)/);
      frame = JSON.parse(metadata![1]).frame;
    }
    const start = body.indexOf('RIFF');
    expect(start).toBeGreaterThanOrEqual(0);
    const webp = body.subarray(start, start + 8 + body.readUInt32LE(start + 4));
    expect(webp.length).toBeLessThanOrEqual(bucket === 'member-avatars' ? 100000 : 800000);
    images.set(bucket, webp);
    return route.fulfill({ json: { Key: path } });
  });
  await page.goto('/member');
  await page.getByRole('button', { name: '编辑会员资料' }).click();
  const handle = page.locator('#member-handle');
  await handle.fill('羊!');
  expect(await handle.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  await handle.fill('羚羊');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('@羚羊')).toBeVisible();
  const edit = page.getByRole('button', { name: '编辑头像与设定图' });
  await edit.click();
  const modal = page.getByRole('dialog', { name: '头像与设定图' });
  const inputs = modal.locator('input[type=file]');
  await inputs.first().setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') });
  await expect(modal.getByText(/无法读取图片/)).toBeVisible();
  const crop = page.getByRole('dialog', { name: '调整取景' });
  const confirm = crop.getByRole('button', { name: '确认保存' });
  await inputs.first().setInputFiles('public/locations/york.png');
  await crop.getByRole('button', { name: '取消' }).click();
  expect(images.size).toBe(0);
  for (const [index, label] of ['头像', '设定图'].entries()) {
    await inputs.nth(index).setInputFiles('public/locations/york.png');
    await expect(crop).toBeVisible();
    const canvas = crop.locator('canvas');
    const box = (await canvas.boundingBox())!;
    await crop.screenshot({ path: test.info().outputPath('crop-' + index + '.png') });
    expect(box.width / box.height).toBeCloseTo(index + 1, 1);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const slider = crop.getByRole('slider');
    if (!index) {
      const cdp = await page.context().newCDPSession(page);
      const fingers = (d: number) => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(25) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(50) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(1);
      await crop.getByRole('button', { name: '重置' }).click();
      await expect(slider).toHaveValue('1');
    }
    await slider.press('End');
    await expect(slider).toHaveValue('4');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y - 40, { steps: 4 });
    await page.mouse.up();
    await canvas.press('ArrowRight');
    await confirm.click();
    await expect(modal.getByText(label + '已保存。')).toBeVisible();
  }
  expect(frame).toMatchObject({ zoom: 4, x: expect.any(Number) });
  expect(frame).not.toMatchObject({ x: 0.5 });
  await page.reload();
  await expect(page.getByAltText('我的头像')).toBeVisible();
  await expect(page.getByRole('button', { name: '查看完整设定图' }).locator('img')).toHaveCSS('transform', 'matrix(4, 0, 0, 4, 0, 0)');
  await page.getByRole('button', { name: '查看完整设定图' }).click();
  await expect(page.getByAltText('我的完整设定图')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await edit.click();
  const previous = images.get('member-avatars');
  await page.setViewportSize({ width: 1440, height: 900 });
  await inputs.first().setInputFiles('public/locations/edinburgh.png');
  await crop.getByRole('slider').press('ArrowRight');
  await crop.locator('canvas').press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(crop).not.toBeVisible();
  expect(images.get('member-avatars')).toBe(previous);
  await inputs.first().setInputFiles('public/locations/edinburgh.png');
  await confirm.click();
  await expect(modal.getByText('头像已保存。')).toBeVisible();
  expect(images.get('member-avatars')?.equals(previous!)).toBe(false);
  expect(images.size).toBe(2);
  page.on('dialog', dialog => dialog.accept());
  await modal.getByRole('button', { name: '移除头像' }).click();
  await expect(modal.getByText('头像已移除。')).toBeVisible();
  expect([...images.keys()]).toEqual(['member-art']);
});
