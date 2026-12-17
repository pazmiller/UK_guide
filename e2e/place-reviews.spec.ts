import { expect, test } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());

test('half-star place reviews stay separate and reopen from the member page', async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  test.skip(!url, 'Requires member UI');
  const origin = new URL(url!);
  const author = '00000000-0000-4000-8000-000000000001';
  await page.addInitScript(({key, author}) => localStorage.setItem(key, JSON.stringify({
    user: {id:author}, access_token:'mock', refresh_token:'mock', token_type:'bearer',
    expires_at:Math.floor(Date.now()/1000)+3600,
  })), {key:'sb-'+origin.hostname.split('.')[0]+'-auth-token', author});
  const rows = new Map<string, {body:string;rating_steps:number}>();
  await page.route('**/api/member/contributions', r => r.fulfill({json:{items:[]}}));
  await page.route(origin.origin+'/**', r => {
    const req = r.request();
    const {pathname,searchParams} = new URL(req.url());
    if (!pathname.endsWith('/restaurant_reviews')) return r.fulfill({json:[]});
    const key = searchParams.get('restaurant')?.slice(3);
    if (req.method() === 'GET') {
      return r.fulfill({json:[...rows].filter(([id])=> !key || key===id)
        .map(([restaurant,data])=>({restaurant,author,...data,created_at:'2026-01-01'}))});
    }
    const {restaurant,body,rating_steps} = req.postDataJSON();
    if (req.method()==='PATCH') {
      expect(searchParams.get('author')).toBe('eq.'+author);
      expect(rows.has(key!)).toBe(true);
    } else expect(req.method()).toBe('POST');
    rows.set(key ?? restaurant,{body,rating_steps});
    return r.fulfill({status:204});
  });
  await page.setViewportSize({width:375,height:812});
  await page.goto('/london/attractions?attraction=westminster-abbey');
  await page.getByLabel('我的景点评价').fill('景点体验');
  await page.getByRole('radio',{name:'4.5 星',exact:true}).check();
  await page.getByText('公开发表评价',{exact:true}).click();
  await expect(page.getByText('评价已保存。')).toBeVisible();
  expect(rows.get('attraction:london%20uk:westminster-abbey')?.rating_steps).toBe(9);
  await page.goto('/avoid');
  await page.getByRole('button',{name:/查看与评分：Sanremo/}).click();
  await page.getByLabel('我的避雷评价').fill('避雷体验');
  await page.getByRole('radio',{name:'1.5 星',exact:true}).check();
  await page.getByText('公开发表评价',{exact:true}).click();
  await expect(page.getByText('评价已保存。')).toBeVisible();
  await page.goto('/othercities/bath');
  await page.getByRole('button',{name:/查看与评分：Sanremo/}).click();
  await expect(page.getByLabel('我的避雷评价')).toHaveValue('避雷体验');
  await page.getByRole('radio',{name:'2 星',exact:true}).check();
  await page.getByText('更新评价',{exact:true}).click();
  await expect(page.getByText('评价已保存。')).toBeVisible();
  expect([...rows.values()].map(r=>r.rating_steps)).toEqual([9,4]);
  for (const kind of ['避雷','景点']) {
    await page.goto('/member');
    await page.getByRole('tab',{name:/我的评价/}).click();
    await page.getByRole('listitem').filter({hasText:kind+'体验'}).getByText('去修改').click();
    await expect(page.getByLabel('我的'+kind+'评价')).toHaveValue(kind+'体验');
  }
});
