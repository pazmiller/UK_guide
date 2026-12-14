# UKEU 会员邮件

会员使用现有 Supabase Auth。注册确认和重置密码由 Supabase 通过 SMTP 发信，
无需在 Next.js、浏览器或 Git 中保存 SMTP 密码。管理员 GitHub 登录不变。

## 上线前

1. 在 Supabase Authentication 启用 Email、允许新用户注册、开启 Confirm email。
   将服务端密码最短长度设为 8，要求大小写英文字母、数字与符号。前端校验不能替代服务端策略。
2. 在 URL Configuration 检查生产 Site URL 为 https://ukeu.vercel.app，
   Redirect URLs 保留 https://ukeu.vercel.app/member/callback 和
   http://localhost:3000/member/callback。预览环境使用独立项目。
3. 在邮件服务商验证发信地址或域名，按其要求配置 SPF、DKIM，并关闭链接跟踪。
   在 Supabase 的 SMTP Settings 启用自定义 SMTP，填写发件地址、名称 UKEU、
   主机、端口、用户名和 SMTP 密码。核对邮件速率限制。
4. Confirm signup 和 Reset password 模板保留 {{ .ConfirmationURL }}。
   不要将链接改成只含 SiteURL 的普通网址；不要将带授权码的链接粘贴到日志或聊天。
5. 用受控的非团队邮箱在同一浏览器验证注册、收信、确认、退出、重新登录、
   申请重置、设置新密码和旧密码失效。再测试 Google 登录。
   使用 PKCE，链接应在发起操作的同一设备、同一浏览器打开。

浏览器模拟测试：npx playwright test e2e/member-email.spec.ts
（只验证客户端请求与回调，不验证真实邮件送达）。

参考：[Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) ·
[密码登录](https://supabase.com/docs/guides/auth/passwords)
