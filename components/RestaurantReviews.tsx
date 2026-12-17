'use client';

import { useEffect, useId, useState } from 'react';
import { Send, Star } from 'lucide-react';
import { members } from '@/lib/memberClient';
import MemberEmailAuth from './MemberEmailAuth';
import GoogleSignInButton from './GoogleSignInButton';

type Review = { author: string; body: string; rating_steps: number | null };

const starPositions = [0, 1, 2, 3, 4];
const actionButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#1D3557] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#29496f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3557] disabled:opacity-65';

export function RatingStar({ steps }: { steps: number }) {
  return (
    <span aria-hidden="true" className="relative inline-flex size-5 shrink-0">
      <Star className="size-5 text-[#1D3557]/45" />
      {steps > 0 && (
        <span className={`absolute inset-y-0 left-0 overflow-hidden ${steps === 1 ? 'w-1/2' : 'w-full'}`}>
          <Star className="size-5 max-w-none fill-[#F4A261] text-[#965024]" />
        </span>
      )}
    </span>
  );
}

const reviewCopy = {
  restaurant: { title: '食客留言', label: '我的餐厅评价', placeholder: '你吃了什么？值得再来吗？' },
  attraction: { title: '游客留言', label: '我的景点评价', placeholder: '哪里最值得看？有什么游览建议？' },
  avoid: { title: '体验留言', label: '我的避雷评价', placeholder: '你在这里的实际体验怎么样？' },
};

export default function RestaurantReviews({ restaurant, kind = 'restaurant' }: { restaurant: string; kind?: keyof typeof reviewCopy }) {
  const copy = reviewCopy[kind];
  const [rows, setRows] = useState<Review[]>([]);
  const [user, setUser] = useState('');
  const [draft, setDraft] = useState<{ author: string; body: string; rating: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const ratingGroup = useId();
  const own = rows.find(row => row.author === user);
  const currentDraft = draft?.author === user ? draft : null;
  const value = currentDraft?.body ?? own?.body ?? '';
  const rating = currentDraft?.rating ?? own?.rating_steps ?? 0;

  useEffect(() => {
    const client = members;
    if (!client) return;
    let live = true;
    let version = 0;
    async function refresh() {
      const request = ++version;
      const { data, error } = await client!.from('restaurant_reviews').select('author,body,rating_steps')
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
    <h3 className="font-bold text-[#1D3557]">{copy.title}</h3>
    {kind === 'avoid' && <p className="mt-1 text-sm text-[#1D3557]/75">请为地点的实际体验打分，5 星最好。星级不代表对避雷帖的认同程度。</p>}
    {rows.length > 0 && <ul className="my-3 divide-y divide-[#1D3557]/10">{rows.map(row => (
      <li key={row.author} className="space-y-1 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1D3557]">
          {row.rating_steps !== null && (
            <span className="inline-flex items-center gap-1">
              {starPositions.map(i => <RatingStar key={i} steps={(row.rating_steps ?? 0) - i * 2} />)}
              <span className="ml-1 tabular-nums">{row.rating_steps / 2} / 5<span className="sr-only"> 星</span></span>
            </span>
          )}
          {row.author === user && <span>我的评价</span>}
        </div>
        <p className="whitespace-pre-wrap break-words">{row.body}</p>
      </li>
    ))}</ul>}
    {user ? <form className="mt-3 space-y-3 rounded-2xl border border-[#1D3557]/10 bg-[#457B9D]/5 p-3 sm:p-4" onSubmit={async e => {
      e.preventDefault();
      if (busy || !value.trim() || !rating) return;
      setBusy(true);
      const review = { body: value.trim(), rating_steps: rating };
      const table = client.from('restaurant_reviews');
      const { error } = await (own ? table.update(review).eq('author', user).eq('restaurant', restaurant)
        : table.insert({ restaurant, ...review }));
      setBusy(false);
      setNotice(error ? '未能保存，请重新打开后再试。' : '评价已保存。');
      if (!error) {
        setRows(current => [{ author: user, ...review }, ...current.filter(row => row.author !== user)]);
        setDraft(null);
      }
    }}>
      <fieldset disabled={busy}>
        <legend className="text-sm font-semibold text-[#1D3557]">你的评分</legend>
        <div className="flex flex-wrap items-center gap-x-2">
          <div className="flex w-full max-w-60">
            {starPositions.map(i => (
              <div key={i} className="relative flex h-11 flex-1 items-center justify-center">
                <RatingStar steps={rating - i * 2} />
                <div className="absolute inset-0 grid grid-cols-2">
                  {[i * 2 + 1, i * 2 + 2].map(step => (
                    <label key={step} className="relative cursor-pointer rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#1D3557]" title={`${step / 2} 星`}>
                      <input type="radio" name={ratingGroup} value={step} checked={rating === step} required
                        aria-label={`${step / 2} 星`} className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
                        onChange={() => setDraft({ author: user, body: value, rating: step })} />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <span className="text-xs font-medium tabular-nums text-[#1D3557]">{rating ? `${rating / 2} / 5` : '可选半星'}</span>
        </div>
      </fieldset>
      <textarea aria-label={copy.label} maxLength={800} required disabled={busy} value={value}
        onChange={e => setDraft({ author: user, body: e.target.value, rating })}
        className="min-h-24 w-full rounded-xl border border-[#1D3557]/20 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#457B9D]"
        placeholder={copy.placeholder} />
      <button type="submit" className={actionButton} disabled={busy || !value.trim() || !rating}>
        <Send className="size-4" aria-hidden="true" />
        {busy ? '正在保存…' : own ? '更新评价' : '公开发表评价'}
      </button>
    </form> : <><GoogleSignInButton className="mt-3" onClick={async () => {
      sessionStorage.setItem('member-return', location.href);
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/member/callback' } });
      if (error) setNotice('暂时无法登录，请稍后重试。');
    }}>用 Google 登录并评价</GoogleSignInButton>
    <details className="mt-3"><summary className="cursor-pointer font-semibold">邮箱登录 / 注册</summary>
      <MemberEmailAuth />
    </details></>}
    <p role="status" className="text-sm">{notice}</p>
  </section>;
}
