'use client';

import { useEffect, useState } from 'react';
import { members } from '@/lib/memberClient';

type Review = { author: string; body: string };

export default function RestaurantReviews({ restaurant }: { restaurant: string }) {
  const [rows, setRows] = useState<Review[]>([]);
  const [user, setUser] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const own = rows.find(row => row.author === user);
  const value = draft ?? own?.body ?? '';

  useEffect(() => {
    const client = members;
    if (!client) return;
    let live = true;
    let version = 0;
    async function refresh() {
      const request = ++version;
      const { data, error } = await client!.from('restaurant_reviews').select('author,body')
        .eq('restaurant', restaurant).order('created_at', { ascending: false });
      if (!live || request !== version) return;
      if (error) setNotice('暂时无法读取评价，请稍后重新打开。');
      else setRows(data);
    }
    const { data: auth } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user.id ?? '');
    });
    void refresh();
    const channel = client.channel('reviews:' + restaurant)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_reviews', filter: 'restaurant=eq.' + restaurant }, refresh)
      .subscribe(status => { if (status === 'SUBSCRIBED') void refresh(); });
    return () => { live = false; auth.subscription.unsubscribe(); void client.removeChannel(channel); };
  }, [restaurant]);

  if (!members) return null;
  const client = members;
  return <section className="mt-6 border-t border-dashed border-[#457B9D] pt-4">
    <h3 className="font-bold text-[#1D3557]">食客留言</h3>
    <ul className="my-3 space-y-2">{rows.map(row => <li key={row.author} className="whitespace-pre-wrap break-words text-sm">{row.author === user && '我的评价 · '}{row.body}</li>)}</ul>
    {user ? <form onSubmit={async e => {
      e.preventDefault();
      if (busy || !value.trim()) return;
      setBusy(true);
      const table = client.from('restaurant_reviews');
      const { error } = await (own ? table.update({ body: value.trim() }).eq('author', user).eq('restaurant', restaurant)
        : table.insert({ restaurant, body: value.trim() }));
      setBusy(false);
      setNotice(error ? '未能保存，请重新打开后再试。' : '评价已保存。');
      if (!error) setRows(current => [{ author: user, body: value.trim() }, ...current.filter(row => row.author !== user)]);
    }}>
      <textarea aria-label="我的餐厅评价" maxLength={800} required value={value} onChange={e => setDraft(e.target.value)} className="w-full rounded border p-2" placeholder="你吃了什么？值得再来吗？" />
      <button disabled={busy || !value.trim()}>{own ? '更新评价' : '公开发表评价'}</button>
      <button type="button" className="ml-4 text-sm" onClick={async () => { const {error} = await client.auth.signOut(); setDraft(null); setNotice(error ? '退出失败，请重试。' : ''); }}>退出登录</button>
    </form> : <button onClick={async () => {
      sessionStorage.setItem('member-return', location.href);
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/member/callback' } });
      if (error) setNotice('暂时无法登录，请稍后重试。');
    }}>用 Google 登录并评价</button>}
    <p role="status" className="text-sm">{notice}</p>
  </section>;
}
