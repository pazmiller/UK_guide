import { test, expect } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

for (const flow of ['signup','recover','login']) {
  test('member email · '+flow, async ({ page })=>{
    test.skip(!url,'Member UI disabled');
    const email = 'member@example.invalid';
    const password = flow === 'login' ? 'old123' : 'Test123!';
    const user = {id:'00000000-0000-4000-8000-000000000001',email,app_metadata:{providers:['email']}};
    const session = {user,access_token:'mock',refresh_token:'mock',expires_in:3600,token_type:'bearer'};
    const calls:string[] = [];
    await page.route('**/api/member/contributions',r=>r.fulfill({json:{items:[]}}));
    await page.route(new URL(url!).origin+'/**',r=>{
      const req = r.request();
      const u = new URL(req.url());
      if (!u.pathname.startsWith('/auth/')) return r.fulfill({json:[]});
      const name = u.pathname.split('/').pop()!;
      calls.push(name);
      if (name==='token') {
        expect(u.searchParams.get('grant_type')).toBe(flow==='login'?'password':'pkce');
        if (flow==='login') expect(req.postDataJSON()).toMatchObject({email,password});
        else expect(req.postDataJSON().code_verifier).toBeTruthy();
        return r.fulfill({json:session});
      }
      if (name==='user') {
        expect(req.postDataJSON().password).toBe(password);
        return r.fulfill({json:user});
      }
      expect(u.searchParams.get('redirect_to')).toBe(new URL('/member/callback',page.url()).href);
      expect(req.postDataJSON().email).toBe(email);
      return r.fulfill({json:name==='signup'?user:{}});
    });
    await page.setViewportSize({width:375,height:812});
    await page.goto('/member');
    const google = page.getByRole('button',{name:'用 Google 登录',exact:true});
    await expect(google).toBeVisible();
    await expect(google.locator('span')).toHaveCSS('background-size','40px 40px');
    await expect(google.locator('svg')).toHaveCount(0);
    await page.getByRole('button',{name:'登录或注册'}).click();
    await expect(google).toHaveCount(2);
    await page.getByRole('link',{name:'邮箱登录 / 注册'}).click();
    const form = page.locator('form').filter({has:page.getByPlaceholder('you@example.com')});
    await form.getByPlaceholder('you@example.com').fill(email);
    if (flow==='recover') {
      await form.getByText('忘记密码？').click();
      await form.getByText('发送重置邮件').click();
      await expect(form.getByRole('status')).toContainText('密码重置');
      await expect(form.getByRole('status')).not.toContainText('Spam');
    } else {
      if (flow==='signup') {
        await form.getByText('注册账号').click();
        for (const weak of ['test123!', 'TEST123!', 'Test1234', 'TestTest!', 'Test1!']) {
          await form.getByLabel('密码',{exact:true}).fill(weak);
          await form.getByLabel('确认密码').fill(weak);
          await form.getByText('注册并验证邮箱').click();
          await expect(form.getByRole('alert')).toContainText('大写字母、小写字母、数字和符号');
        }
        await form.getByLabel('确认密码').fill(password);
        expect(calls).toEqual([]);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        await form.screenshot({path:test.info().outputPath('registration.png')});
      }
      await form.getByLabel('密码',{exact:true}).fill(password);
      await form.locator('button[type=submit]').click();
      if (flow==='signup') {
        await expect(form.getByRole('status')).toContainText('Spam 垃圾邮箱');
        await page.getByRole('button',{name:'用 Google 登录',exact:true}).scrollIntoViewIfNeeded();
        await page.screenshot({path:test.info().outputPath('signup-notice.png')});
      }
    }
    if (flow!=='login') await page.goto('/member/callback?code=mock');
    if (flow==='recover') {
      await page.getByLabel('新密码',{exact:true}).fill(password);
      await page.getByLabel('确认密码').fill(password);
      await page.getByText('保存新密码').click();
    }
    await expect(page).toHaveURL(/\/member$/);
    await expect(page.getByRole('button',{name:'我的账户'})).toBeVisible();
    expect(calls).toEqual(flow==='login'?['token']:flow==='recover'?['recover','token','user']:['signup','token']);
  });
}
