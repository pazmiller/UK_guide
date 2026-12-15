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
  const frames: Record<string, { x?: number; y?: number; zoom?: number }> = {};
  const first = 'member-art/' + id + '/image.webp';
  let profile = { handle: 'before' };
  await page.route(origin + '/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/rpc/member_image_frames')) return route.fulfill({ json: frames });
    if (path.endsWith('/member_profiles')) {
      if (req.method() === 'PATCH') profile = req.postDataJSON();
      return route.fulfill({ json: [profile] });
    }
    if (!path.startsWith('/storage/')) return route.fulfill({ json: [] });
    const key = path.slice(path.indexOf('member-'));
    const bucket = key.split('/')[0];
    if (req.method() === 'DELETE') {
      const removed = bucket + '/' + req.postDataJSON().prefixes[0];
      images.delete(removed);
      delete frames[removed];
      return route.fulfill({ json: [] });
    }
    expect(key.split('/')[1]).toBe(id);
    if (req.method() === 'GET') return route.fulfill({ body: images.get(key), contentType: 'image/webp' });
    const body = req.postDataBuffer()!;
    frames[key] = {};
    if (bucket !== 'member-avatars') {
      const metadata = body.toString().match(/name="metadata"\r\n\r\n([^\r]+)/);
      frames[key] = JSON.parse(metadata![1]).frame;
    }
    const start = body.indexOf('RIFF');
    expect(start).toBeGreaterThanOrEqual(0);
    const webp = body.subarray(start, start + 8 + body.readUInt32LE(start + 4));
    expect(webp.length).toBeLessThanOrEqual(bucket === 'member-avatars' ? 100000 : bucket === 'member-art' ? 800000 : 1500000);
    images.set(key, webp);
    return route.fulfill({ json: { Key: path } });
  });
  await page.goto('/member');
  const account = page.getByRole('button', {name: '我的账户'});
  const thumbnail = account.locator('img');
  await expect(account).toBeVisible();
  await expect(thumbnail).toHaveCount(0);
  const card = page.getByRole('complementary', {name: '会员资料'});
  const grip = page.getByRole('group', {name: /拖动会员卡/});
  const reset = page.getByRole('button', {name: '恢复会员卡默认位置'});
  await expect(page.getByText('@before')).toBeVisible();
  const originBox = (await card.boundingBox())!;
  const handleBox = (await grip.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const finger = { x: handleBox.x + 30, y: handleBox.y + 20 };
  await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [finger]});
  await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: finger.x + 160, y: finger.y + 200}]});
  await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await expect.poll(async () => (await card.boundingBox())!.x).toBeGreaterThan(originBox.x + 10);
  const moved = (await card.boundingBox())!;
  expect(moved.y).toBeGreaterThan(originBox.y + 30);
  expect(moved.y + moved.height).toBeLessThanOrEqual((await page.getByRole('tablist').boundingBox())!.y);
  await page.reload();
  await expect(page.getByText('@before')).toBeVisible();
  expect((await card.boundingBox())!.x).toBeCloseTo(moved.x);
  expect((await card.boundingBox())!.y).toBeCloseTo(moved.y);
  await reset.click();
  expect((await card.boundingBox())!.x).toBeCloseTo(originBox.x);
  await grip.press('ArrowDown');
  expect((await card.boundingBox())!.y).toBeGreaterThan(originBox.y);
  await grip.press('Home');
  expect((await card.boundingBox())!.y).toBeCloseTo(originBox.y);
  await page.getByRole('button', { name: '编辑会员资料' }).click();
  const handle = page.locator('#member-handle');
  await handle.fill('羊!');
  expect(await handle.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  await handle.fill('羚羊');
  await page.getByRole('radio', {name: 'femboi'}).check();
  await page.getByRole('radio', {name: '已有对象'}).check();
  await page.getByLabel('联系方式类型').selectOption({label: 'Discord'});
  await page.locator('#member-contact').fill('test_member');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('@羚羊')).toBeVisible();
  expect(profile).toMatchObject({gender: 'femboi', seeking: 'taken', contact_kind: 'discord'});
  const beforeImages = profile;
  const edit = page.getByRole('button', { name: '编辑会员资料' });
  await edit.click();
  const modal = page.getByRole('dialog', { name: /编辑会员资料/ });
  const inputs = modal.locator('input[type=file]');
  const save = modal.getByRole('button', {name: '保存', exact: true});
  await expect(save).toBeDisabled();
  await expect(inputs).toHaveCount(5);
  await inputs.first().setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') });
  await expect(modal.getByText(/无法读取图片/)).toBeVisible();
  const crop = page.getByRole('dialog', { name: '调整取景' });
  const confirm = crop.getByRole('button', { name: '确认保存' });
  await inputs.first().setInputFiles('public/locations/york.png');
  await crop.getByRole('button', { name: '取消' }).click();
  expect(images.size).toBe(0);
  await expect(save).toBeDisabled();
  for (const [index, label] of ['头像', '设定图 1'].entries()) {
    await inputs.nth(index * 2).setInputFiles('public/locations/york.png');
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
    await expect(modal.getByRole('status').filter({hasText:label + '已保存。'})).toBeVisible();
    if (!index) await expect(thumbnail).toHaveCount(1);
  }
  expect(frames[first]).toMatchObject({ zoom: 4, x: expect.any(Number) });
  expect(frames[first]).not.toMatchObject({ x: 0.5 });
  for (const [i, file] of [[1,'edinburgh'],[3,'paris'],[4,'southampton']] as const) {
    await inputs.nth(i).setInputFiles('public/locations/' + file + '.png');
    await confirm.click();
    await expect(crop).not.toBeVisible();
  }
  expect(images.size).toBe(5);
  await modal.screenshot({path: test.info().outputPath('editor.png')});
  await save.click();
  await expect(modal).not.toBeVisible();
  expect(profile).toBe(beforeImages);
  await page.reload();
  await expect(card).toContainText('femboi');
  await expect(card).toContainText('已有对象');
  await expect(card).toContainText('Discord · test_member');
  await expect(page.getByAltText('我的头像')).toBeVisible();
  await expect(thumbnail).toBeVisible();
  const previousSrc = await thumbnail.getAttribute('src');
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({width, height: 812});
    const box = (await account.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.width).toBeGreaterThanOrEqual(44);
    await expect(thumbnail).toHaveCSS('width', width >= 1024 ? '28px' : '32px');
    await expect(account.getByText('我的')).toBeVisible({visible: width >= 1024});
    await account.click();
    await expect(page.getByRole('link', {name: '进入我的主页'})).toHaveAttribute('href', '/member');
    await expect(page.getByRole('button', {name: '编辑资料', exact: true})).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width: 375, height: 812});
  const stack = page.getByRole('button', { name: '浏览设定图，共 3 张' });
  await expect(stack.locator('img').first()).toHaveCSS('object-fit', 'contain');
  await expect(stack.locator('img').first()).toHaveCSS('transform', 'none');
  const background = page.locator('main header > [aria-hidden=true] img');
  await expect(background).toHaveCSS('height', '187.5px');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', {name:'调整背景'}).click();
  await page.getByLabel('背景图缩放').press('End');
  const surface = page.getByRole('group', {name:/拖动背景图/});
  const initial = await background.evaluate(el => getComputedStyle(el).objectPosition);
  const y = Math.round((await surface.boundingBox())!.y + 100);
  for (const [type, x] of [['touchStart', 180], ['touchMove', 245], ['touchEnd', 0]] as const) {
    await touch.send('Input.dispatchTouchEvent', {type, touchPoints: x ? [{x, y}] : []});
  }
  await expect(background).not.toHaveCSS('object-position', initial);
  const movedPosition = await background.evaluate(el => getComputedStyle(el).objectPosition);
  await page.getByRole('button', {name:'完成', exact:true}).click();
  await page.reload();
  await expect(background).toHaveCSS('object-position', movedPosition);
  await page.getByRole('button', {name:'调整背景'}).click();
  await page.getByRole('button', {name:'复位', exact:true}).click();
  await expect(background).toHaveCSS('object-position', initial);
  await page.getByRole('button', {name:'完成', exact:true}).click();
  await stack.locator('img').evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
  await expect(page.getByText(/MY FILE/)).toHaveCount(0);
  for (const tab of ['我的评价', '我的投稿']) {
    await page.getByRole('tab', { name: new RegExp(tab) }).click();
    const gallery = (await stack.boundingBox())!;
    expect(gallery.y + gallery.height).toBeLessThan((await page.getByRole('tablist').boundingBox())!.y);
  }
  await page.screenshot({path: test.info().outputPath('mobile.png'), fullPage: true});
  await stack.click();
  const full = page.getByAltText('我的完整设定图');
  await expect(full).toBeVisible();
  const original = await full.getAttribute('src');
  await page.getByRole('button', {name:'下一张'}).click();
  await expect(full).not.toHaveAttribute('src', original!);
  await full.evaluate((img: HTMLImageElement) => img.decode());
  await expect(page.getByText('2 / 3')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(full).toHaveAttribute('src', original!);
  await expect(page.getByText('1 / 3')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const avatar = 'member-avatars/' + id + '/image.webp';
  const previous = images.get(avatar);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(stack.locator('img').first()).toHaveCSS('transform', 'matrix(4, 0, 0, 4, 0, 0)');
  await grip.scrollIntoViewIfNeeded();
  await grip.hover();
  await page.mouse.down();
  await page.mouse.move(1420, 700, {steps: 5});
  await page.mouse.up();
  const desktopCard = (await card.boundingBox())!;
  expect(desktopCard.x).toBeGreaterThan(700);
  expect(desktopCard.x + desktopCard.width).toBeLessThanOrEqual(1440);
  await reset.click();
  await page.screenshot({path: test.info().outputPath('desktop.png'), fullPage: true});
  // Simulate a browser that can display WebP but only exports PNG.
  await page.evaluate(() => {
    const native = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback) {
      native.call(this, callback, 'image/png');
    };
  });
  await edit.click();
  await expect(save).toBeDisabled();
  await inputs.first().setInputFiles('public/locations/edinburgh.png');
  await crop.getByRole('slider').press('ArrowRight');
  await crop.locator('canvas').press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(crop).not.toBeVisible();
  expect(images.get(avatar)).toBe(previous);
  await inputs.first().setInputFiles('public/locations/edinburgh.png');
  await confirm.click();
  await expect(modal.getByText('头像已保存。')).toBeVisible();
  await expect(thumbnail).not.toHaveAttribute('src', previousSrc!);
  await expect(save).toBeEnabled();
  await modal.getByRole('radio', {name: 'protogen'}).check();
  await save.click();
  await expect(card).toContainText('protogen');
  await edit.click();
  await expect(save).toBeDisabled();
  expect(images.get(avatar)?.equals(previous!)).toBe(false);
  expect(images.size).toBe(5);
  page.on('dialog', dialog => dialog.accept());
  await modal.getByRole('button', { name: '移除头像' }).click();
  await expect(modal.getByText('头像已移除。')).toBeVisible();
  await expect(thumbnail).toHaveCount(0);
  await modal.getByRole('button', { name: '移除设定图 2' }).click();
  await expect(modal.getByText('设定图 2已移除。')).toBeVisible();
  await modal.getByRole('button', { name: '移除背景图' }).click();
  await expect(modal.getByText('背景图已移除。')).toBeVisible();
  await save.click();
  await expect(modal).not.toBeVisible();
  expect([...images.keys()]).toEqual([first, 'member-art/' + id + '/image-3.webp']);
  await page.reload();
  await page.getByRole('button', { name: '浏览设定图，共 2 张' }).click();
  await page.getByRole('button', {name:'上一张'}).click();
  await expect(page.getByText('2 / 2')).toBeVisible();
});
