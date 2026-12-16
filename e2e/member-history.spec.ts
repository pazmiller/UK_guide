import { expect, test } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());

test('private historical reviews count alongside editable comments without adding ratings', async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  test.skip(!url, 'Requires member UI');
  const origin = new URL(url!);
  const id = '00000000-0000-4000-8000-000000000001';
  await page.addInitScript(({ key, id }) => localStorage.setItem(key, JSON.stringify({
    user: { id }, access_token: 'mock', refresh_token: 'mock',
    expires_at: Math.floor(Date.now()/1000) + 3600, token_type: 'bearer',
  })), { key: 'sb-' + origin.hostname.split('.')[0] + '-auth-token', id });
  let reads = 0;
  await page.route('**/api/member/contributions', r => r.fulfill({ json: {refreshed:true, items: [
    {receipt:'mock', issue_number:68, name:'示例小店', type:'restaurant', intent:'add', city:'城市', created_at:'2026-01-01', stage:'live'},
  ]} }));
  await page.route('**/contributions/68/1.webp', r => r.fulfill({status:204}));
  await page.route(origin.origin + '/**', r => {
    const request = new URL(r.request().url());
    if (request.pathname.endsWith('/member_review_history')) {
      expect(request.searchParams.get('author')).toBe('eq.' + id);
      if (++reads === 1) return r.fulfill({json:[]});
      return r.fulfill({ json: [
        {source_key:'review-a', title:'示例大学', context:'硕士', body:'大学原文', href:'/universities/example', rating_steps:6},
        {source_key:'submission/68', title:'示例小店', context:'城市', body:'历史推荐', href:'/europa/example', rating_steps:null, image_paths:['/contributions/68/1.webp']},
      ] });
    }
    if (request.pathname.endsWith('/restaurant_reviews')) return r.fulfill({json:[
      {restaurant:'london%20uk:nings-fresh-beef-hotpot', body:'普通留言', rating_steps:9, created_at:'2026-01-01'},
    ]});
    return r.fulfill({json:[]});
  });
  await page.goto('/member');
  const tab = page.getByRole('tab', {name:/我的评价/});
  await expect(tab).toContainText('3');
  await tab.click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByText(/历史评价 · 仅本人可见/)).toHaveCount(2);
  await expect(panel.getByRole('link', {name:'去修改'})).toHaveCount(1);
  await expect(panel.getByRole('link', {name:'查看原文'})).toHaveCount(2);
  await expect(panel.getByRole('listitem').filter({hasText:'大学原文'})).toContainText('3 星');
  await expect(panel.getByRole('listitem').filter({hasText:'历史推荐'})).not.toContainText('满分');
  await expect(panel.getByRole('link', {name:'查看投稿图片 1'})).toHaveAttribute('href','/contributions/68/1.webp');
  await page.getByRole('tab', {name:/我的投稿/}).click();
  await expect(panel.getByRole('listitem').filter({hasText:'示例小店'})).toContainText('已上线');
});
