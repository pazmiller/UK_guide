import { expect, test } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

test('opt-in directory, responsive cards, reversible likes and private defaults', async ({page}) => {
  test.skip(!url, 'Member UI disabled');
  const origin = new URL(url!).origin;
  const id = '00000000-0000-4000-8000-000000000001';
  await page.addInitScript(({id,key}) => {
    localStorage.setItem(key, JSON.stringify({user:{id,email:'test@example.invalid'},access_token:'mock',
      refresh_token:'mock',expires_at:Date.now()/1000+3600,token_type:'bearer'}));
  }, {id,key:'sb-'+new URL(origin).hostname.split('.')[0]+'-auth-token'});
  await page.route('**/api/member/contributions', route => route.fulfill({json:{items:[]}}));
  let settings = {listed:false,share_art:false,share_background:false,card_city:'',share_gender:false,share_reviews:false,share_seeking:false,
    card_avatar:null,card_background:null,card_art:[]};
  let liked = false, fail = false;
  let bumped = false, visible = true;
  let reviews: unknown[] = [];
  await page.route(origin+'/**', route => {
    const req = route.request();
    const endpoint = new URL(req.url()).pathname.split('/').pop();
    function json(value:unknown) { return route.fulfill({json:value}); }
    if (endpoint === 'member_profiles') {
      if (req.method() === 'PATCH') {
        settings = {...settings,...req.postDataJSON()};
        return json({listed:settings.listed});
      }
      return json([req.url().includes('card_city') ? settings : {handle:'Owner',contact:'private'}]);
    }
    if (endpoint === 'my_card_likes') return json(3);
    if (endpoint === 'member_image_frames') return json({['member-avatars/'+id+'/image.webp']:{}});
    if (endpoint === 'image.webp') return route.fulfill({path:'public/locations/york.png',contentType:'image/png'});
    if (endpoint === 'member_directory') {
      const {q,city,shuffle} = req.postDataJSON();
      const cards = ['Sky','Moon','Crow','LongHandleUnder20'].map((handle,i) => ({
        id:String(i),handle,city:i ? 'Bath':'York',avatar:null,gender:'protogen',seeking:'taken',
        likes:i ? 0 : liked ? 6 : 5,liked:!i && liked,fists:bumped?1:0,bumped,
      })).filter(c => c.handle.includes(q) && (!city || c.city === city));
      return json({cards:shuffle ? cards.slice(-1):cards,cities:['Bath','York'],total:cards.length});
    }
    if (endpoint === 'set_member_fist') {
      bumped = req.postDataJSON().bumped;
      return json(bumped ? 1 : 0);
    }
    if (endpoint === 'member_feedback') return json(req.postDataJSON().target === null
      ? [{id:'received',mine:false,visible,stars:5,note:'很友好',tags:['好学']}] : reviews);
    if (endpoint === 'show_member_feedback') {
      expect(req.postDataJSON().review_id).toBe('received');
      visible = req.postDataJSON().display;
      return json(true);
    }
    if (endpoint === 'save_member_feedback') {
      expect(req.postDataJSON()).toEqual({target:'0',stars:4,note:'一起画画',tags:['画触','水彩']});
      reviews = [{...req.postDataJSON(),mine:true,id:'one',visible:true}];
      return json(null);
    }
    if (endpoint === 'delete_member_feedback') {
      reviews = [];
      return json(true);
    }
    if (endpoint === 'set_member_like') {
      expect(req.postDataJSON().target).toBe('0');
      if (fail) return route.fulfill({status:403,json:{message:'unavailable'}});
      liked = req.postDataJSON().liked;
      return json(liked ? 6 : 5);
    }
    if (endpoint === 'member_card_detail') return json({art:[],reviews:[{restaurant:'test',body:'好吃',rating_steps:9}]});
    return json([]);
  });
  await page.goto('/member');
  await page.getByRole('tab',{name:/偷看别人/}).click();
  const panel = page.getByRole('tabpanel');
  const cards = panel.getByRole('article');
  await expect(cards).toHaveCount(4);
  await expect(cards.first()).toContainText('性别：protogen');
  await expect(cards.first()).toContainText('寻找对象：已有对象');
  for (const width of [320,375,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const first = (await cards.first().boundingBox())!;
    expect((await cards.nth(1).boundingBox())!.y).toBe(first.y);
    expect((await cards.nth(2).boundingBox())!.y === first.y).toBe(width > 700);
    await panel.screenshot({path:test.info().outputPath(width+'.png')});
  }
  await page.getByLabel('搜索用户名').fill('Moon');
  await expect(cards).toHaveCount(1);
  await page.getByLabel('搜索用户名').clear();
  await page.getByLabel('筛选城市').selectOption('York');
  await expect(cards.first()).toContainText('Sky');
  const heart = panel.getByRole('button',{name:'给 @Sky 点赞'});
  await heart.click();
  await expect(heart).toHaveText('6');
  const fist = panel.getByRole('button',{name:'给 @Sky 碰拳'});
  await fist.click();
  await expect(fist).toHaveAttribute('aria-pressed','true');
  await expect(heart).toHaveText('6');
  await page.getByRole('button',{name:'随机偷看'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('好吃');
  await dialog.getByRole('button',{name:/碰拳/}).click();
  await dialog.getByText('写点评').click();
  await dialog.getByLabel('4 星').click();
  await dialog.getByLabel('点评内容').fill('一起画画');
  await dialog.getByText('画触').click();
  await dialog.getByLabel('自定义标签').fill('水彩');
  await dialog.getByText('＋ 添加').click();
  await dialog.getByText('提交点评').click();
  await expect(dialog).toContainText('我的点评 · 已展示');
  await expect(dialog).toContainText('#水彩');
  await dialog.getByText('修改点评').click();
  await expect(dialog.getByLabel('点评内容')).toHaveValue('一起画画');
  await dialog.getByText('取消').click();
  await dialog.getByText('删除点评').click();
  await expect(dialog.getByText('写点评')).toBeVisible();
  await expect(dialog).toContainText('寻找对象：已有对象');
  await dialog.getByRole('button',{name:/点赞/}).click();
  await page.keyboard.press('Escape');
  await expect(heart).toHaveText('5');
  await expect(fist).toHaveAttribute('aria-pressed','false');
  fail = true;
  await heart.click();
  await expect(panel.getByRole('alert')).toContainText('未能保存');
  await expect(heart).toHaveAttribute('aria-pressed','false');
  await expect(panel.getByText('我的展示卡')).toHaveCount(0);
  await page.setViewportSize({width:320,height:812});
  await panel.getByText('收到的点评').click();
  await expect(dialog).toContainText('很友好');
  await dialog.getByText('停止展示').click();
  await dialog.getByText('展示在我的卡片').click();
  await expect(dialog.getByText('停止展示')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:375,height:812});
  await page.getByRole('button',{name:'我的账户'}).click();
  await page.getByRole('button',{name:'设置',exact:true}).click();
  await page.getByText('管理可见范围 →').click();
  await dialog.getByRole('switch').check();
  await dialog.getByLabel('展示城市').fill('York');
  await dialog.getByRole('checkbox',{name:'背景图'}).check();
  await dialog.getByRole('checkbox',{name:'设定图'}).check();
  await expect(dialog.getByRole('checkbox')).toHaveCount(3);
  await dialog.getByText('保存可见范围').click();
  await expect(page.getByRole('dialog',{name:'资料可见范围'})).toHaveCount(0);
  await expect(page.getByRole('dialog',{name:'设置'})).toBeVisible();
  await page.keyboard.press('Escape');
  expect(settings).toMatchObject({listed:true,card_city:'York',share_gender:true,share_reviews:false});
  expect(settings).not.toHaveProperty('contact');
  expect(settings.card_avatar).toMatch(/^data:image\/webp;base64,/);
  await page.getByRole('button',{name:'编辑会员资料'}).click();
  await page.locator('#member-handle').fill('Draft');
  await page.getByText('管理可见范围 →').click();
  await expect(dialog.getByLabel('展示城市')).toHaveValue('York');
  await expect(dialog.getByRole('checkbox',{name:'背景图'})).toBeChecked();
  await dialog.getByRole('switch').uncheck();
  await dialog.getByText('保存可见范围').click();
  await expect(page.getByRole('dialog',{name:'资料可见范围'})).toHaveCount(0);
  await expect(page.locator('#member-handle')).toHaveValue('Draft');
  expect(settings.listed).toBe(false);
  expect(settings.share_art).toBe(true);
});
