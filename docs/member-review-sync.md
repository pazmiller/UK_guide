# 登录投稿归档

## 上线顺序

1. 在服务端设置 `SUPABASE_SERVICE_ROLE_KEY` 和 `MEMBER_PRODUCTION_HOST=ukeu.vercel.app`（仅主机名）。密钥不要放入 NEXT_PUBLIC 变量。确保生产构建能读取 Vercel 的环境与 Git SHA。
2. 确认 Supabase 已应用 003 和 013。选低流量时间，在切换生产版本前运行 `supabase/migrations/014_auto_review_sync.sql` 一次，紧接着发布网站。切换期间暂停投稿：旧版的客户端写入权限会被撤销，新版在未迁移时也不能为会员登记回执。
3. 网站仓库现有的 `/api/github/webhook` 在 Pull requests 之外订阅 Deployment statuses，GitHub App 需能读取 Deployments、PR 和提交比较。沿用原来的 Webhook 签名密钥。无需修改私人 Agent。

## 核对与排查

- 登录投稿后，服务端先登记回执，再写私人 Issue。数据库保存用户 ID；Issue 只增加随机回执，不增加账号信息。旧回执不自动认领，既有历史评价保持原样。
- 只有对应修订版的 PR 已合并，且生产部署成功并包含该合并提交，才会归档。预览、失败或证据不足时先看「我的投稿」。若显示「待确认送达」，先核对私人 Issue，避免重复投稿。
- 生产部署成功通知轮询最多 20 条未归档记录，按上次检查时间轮转。会员打开主页也会核对最近 30 条投稿，正式域名还可用当前生产版本的 SHA 作为证据。不是定时任务；通知缺失时可重新打开会员页补同步。
- 「我的评价」读取本人专属的审核版投稿摘要，含公开图片链接，不生成公开留言，不参与餐厅评分。只在 PR 内改写的文字不会回写到投稿摘要。找不到唯一页面时提供网站 PR 链接。
- 重复通知和旧版本不会覆盖较新记录。排查时可按 Issue 编号核对 `member_contributions.verified`、`archived_revision` 与 `member_review_history.source_key`（submission/编号）。不要直接把旧记录改为已验证。
