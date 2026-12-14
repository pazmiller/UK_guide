'use client';

import { cardImages, type Sharing } from '@/lib/memberPreviews';
import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Heart, Shuffle, X, PawPrint } from 'lucide-react';
import { members } from '@/lib/memberClient';
import type { RestaurantIndex } from './MemberWorkspace';
import type { useMemberGallery } from './MemberArt';
import s from './MemberDirectory.module.css';
import MemberFeedback from './MemberFeedback';

type VisibilityProps = {
  userId: string; gallery: ReturnType<typeof useMemberGallery>; handle: string; close: () => void;
};
type Card = {
  id: string; handle: string; city: string; avatar: string | null;
  gender: string | null; seeking: string | null; likes: number; liked: boolean;
  fists: number; bumped: boolean;
};
type Details = {
  background: string | null; art: string[];
  reviews: { restaurant: string; body: string; rating_steps: number | null }[] | null;
};
type Results = { cards: Card[]; cities: string[]; total: number };
const client = members!;

export function MyLikes() {
  const [count, setCount] = useState<number>();
  const [fists, setFists] = useState<number>();
  useEffect(() => {
    void client.rpc('my_card_fists').then(({ data }) => {
      if (typeof data === 'number') setFists(data);
    });
    void client.rpc('my_card_likes').then(({ data }) => {
      if (typeof data === 'number') setCount(data);
    });
  }, []);
  return count === undefined ? null : <span className={s.received}>
    <Heart size={15} aria-label="收到的赞" fill="currentColor" /> {count}
    {fists !== undefined && <span aria-label={'收到 ' + fists + ' 次碰拳'}>👊 {fists}</span>}
  </span>;
}

function Sheet({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-label={title} onClose={close} className={s.sheet}>
    <header><strong>{title}</strong>
      <button type="button" aria-label="关闭展示卡" onClick={() => dialog.current?.close()}><X /></button>
    </header>
    {children}
  </dialog>;
}

type Listing = Sharing & {card_city:string};
const fields = 'listed,card_city,share_background,share_art,share_reviews';

export function VisibilityFields({value,change}:{value:Sharing;change:(patch:Partial<Sharing>)=>void}) {
  return <div className={s.options}>
    <label className={s.toggle}>允许其他会员在「偷看别人」中找到我
      <input type="checkbox" role="switch" checked={value.listed} onChange={e=>change({listed:e.target.checked})} />
    </label>
    <p>{value.listed ? '设置 ID 后展示用户名、头像、城市、性别、寻找对象、获赞和碰拳数。新点评默认展示，可在「收到的点评」中隐藏。' : '已隐藏整张卡片，保留以下选择。'}</p>
    <fieldset disabled={!value.listed}>
      <legend>允许其他会员查看</legend>
      {([['share_background','背景图'],['share_art','设定图'],['share_reviews','我的评价']] as const).map(([key,label])=>
        <label key={key}><input type="checkbox" checked={value[key]} onChange={e=>change({[key]:e.target.checked})}/>{label}</label>)}
    </fieldset>
    <p>勾选后会同步该类全部图片（含以后上传的图片）或最近 10 条评价。联系方式和邮箱始终保密。</p>
  </div>;
}

export function VisibilityDialog({ userId, gallery, handle, close }: VisibilityProps) {
  const [draft, setDraft] = useState<Listing>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void client.from('member_profiles').select(fields).eq('id', userId).maybeSingle().then(({ data, error }) => {
      if (error) setError('暂时读不到展示设置，请稍后重试。');
      else if (data) setDraft(data);
      else setError('请刷新后重新打开资料可见范围。');
    });
  }, [userId, handle]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      const values = draft.listed ? {
        ...draft, card_city:draft.card_city.trim(), share_gender:true, share_seeking:true, sync_card_images:true,
        ...await cardImages(gallery,draft),
      } : draft;
      const {error} = await client.from('member_profiles').update(values).eq('id',userId).select('listed').single();
      if (error) throw error;
      close();
    } catch { setError('保存失败，请检查图片和网络后重试。'); }
    finally { setBusy(false); }
  }

  return <Sheet title="资料可见范围" close={close}><div className={s.settings}>
    {!draft ? !error && '读取中…' :
      <fieldset disabled={busy}>
        <VisibilityFields value={draft} change={patch=>setDraft({...draft,...patch})}/>
        {draft.listed && <input aria-label="展示城市" placeholder="所在城市（选填）" maxLength={40} value={draft.card_city}
          onChange={e => setDraft({...draft, card_city: e.target.value})} />}
        <button className={s.primary} disabled={draft.listed && [gallery.avatar,gallery.background,...gallery.art].some(slot=>slot.busy)}
          onClick={save}>{busy ? '保存中…' : '保存可见范围'}</button>
      </fieldset>}
    {error && <p role="alert">{error}</p>}
  </div></Sheet>;
}

function Detail({ id, restaurants }: { id: string; restaurants: RestaurantIndex }) {
  const [detail, setDetail] = useState<Details | null>();
  useEffect(() => {
    void client.rpc('member_card_detail', {target:id}).then(({data}) => setDetail(data));
  }, [id]);
  if (!detail) return <p role="status">{detail === null ? '卡片已隐藏或暂时不可用。' : '读取中…'}</p>;
  return <>
    <MemberFeedback target={id} />
    {detail.background && <Image className={s.cover} unoptimized src={detail.background} alt="展示背景" width={800} height={320} />}
    {detail.art.map((src,i) => <Image className={s.art} key={i} unoptimized src={src} alt={'设定图 ' + (i+1)} width={800} height={600} />)}
    {detail.reviews?.map(review => <blockquote key={review.restaurant}>
      <strong>{restaurants[review.restaurant]?.name ?? '餐厅评价'}</strong>
      {review.rating_steps && ' · ★ ' + review.rating_steps / 2}
      <p>{review.body}</p>
    </blockquote>)}
  </>;
}

export function MemberDirectory(props: { restaurants: RestaurantIndex; labels: Record<string, string> }) {
  const [filters,setFilters] = useState({q:'', city:'', page_no:0});
  const [results,setResults] = useState<Results>();
  const [error,setError] = useState('');
  const [selected,setSelected] = useState<Card>();
  const [inbox,setInbox] = useState(false);
  const [pending,setPending] = useState('');
  const [loading,setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void client.rpc('member_directory', filters).then(({data,error}) => {
        if (!active) return;
        setResults(data ?? undefined);
        setError(error ? '无法读取会员卡，请稍后重试。' : '');
        setLoading(false);
      });
    }, filters.q ? 220 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [filters]);

  function change(patch: Partial<typeof filters>) {
    setLoading(true);
    setFilters({...filters,page_no:0,...patch});
  }

  async function randomCard() {
    setError('');
    setLoading(true);
    const {data} = await client.rpc('member_directory',{...filters,page_no:0,shuffle:true});
    setLoading(false);
    if (data?.cards?.length) setSelected(data.cards[0]);
    else setError('暂时没有可看的卡片。');
  }

  async function toggle(card: Card, action: 'liked' | 'bumped') {
    setPending(card.id);
    setError('');
    const enabled = !card[action];
    const counter = action === 'liked' ? 'likes' : 'fists';
    function replace(next: Card) {
      setResults(prev => prev && {...prev,cards:prev.cards.map(c => c.id === next.id ? next : c)});
      setSelected(prev => prev?.id === next.id ? next : prev);
    }
    const next = {...card,[action]:enabled};
    replace({...next,[counter]:card[counter] + (enabled ? 1 : -1)});
    const {data,error} = await client.rpc(action === 'liked' ? 'set_member_like' : 'set_member_fist',
      {target:card.id,[action]:enabled});
    replace(error ? card : {...next,[counter]:data});
    if (error) setError('互动状态未能保存，请重试。');
    setPending('');
  }

  function identity(card: Card) {
    const gender = card.gender && props.labels[card.gender];
    const seeking = card.seeking && props.labels[card.seeking];
    return <>
      {card.avatar ? <Image unoptimized width={72} height={72} src={card.avatar} alt="" /> : <PawPrint size={44} aria-hidden />}
      <strong>@{card.handle}</strong>
      {card.city && <span>{card.city}</span>}
      {gender && <small><b>性别：</b>{gender}</small>}
      {seeking && <small><b>寻找对象：</b>{seeking}</small>}
    </>;
  }
  function reactions(card: Card) {
    return <div className={s.reactions}>
    <button className={s.heart} aria-label={'给 @' + card.handle + ' 点赞'} aria-pressed={card.liked}
      disabled={!!pending} onClick={() => toggle(card,'liked')}>
      <Heart size={22} fill={card.liked ? 'currentColor' : 'none'} aria-hidden />{card.likes}
    </button>
    <button className={s.heart} aria-label={'给 @' + card.handle + ' 碰拳'} aria-pressed={card.bumped}
      disabled={!!pending} onClick={() => toggle(card,'bumped')}>
      <i aria-hidden>👊</i>{card.fists}
    </button>
    </div>;
  }

  return <div className={s.directory}>
    <div className={s.tools}>
      <input type="search" placeholder="搜索用户名" aria-label="搜索用户名" maxLength={21} value={filters.q}
        onChange={e => change({q:e.target.value})} />
      <select aria-label="筛选城市" value={filters.city} onChange={e => change({city:e.target.value})}>
        <option value="">全部城市</option>
        {results?.cities.map(city => <option key={city}>{city}</option>)}
      </select>
      <button disabled={loading || !results?.total} onClick={randomCard}><Shuffle size={16}/>随机偷看</button>
      <button onClick={() => setInbox(true)}>收到的点评</button>
    </div>
    {inbox && <Sheet title="收到的点评" close={() => setInbox(false)}><MemberFeedback target={null}/></Sheet>}
    {error && !selected && <p role="alert">{error} <button onClick={() => change({})}>刷新</button></p>}
    {loading ? <p role="status">正在翻找会员卡…</p> : results && <>
      {!results.cards.length && <p role="status">{filters.q || filters.city ? '没有匹配的会员。' : '还没有其他会员展示卡片。'}</p>}
      <div className={s.wall}>
        {results.cards.map(card => <article key={card.id}>
          <button className={s.person} aria-label={'查看 @' + card.handle} onClick={() => { setError(''); setSelected(card); }}>{identity(card)}</button>
          <footer><span>CFFA UK</span>{reactions(card)}</footer>
        </article>)}
      </div>
      {(results.total > 12 || filters.page_no > 0) && <div className={s.pages}>
        <button disabled={!filters.page_no} onClick={() => change({page_no:filters.page_no-1})}>上一页</button>
        {filters.page_no+1} / {Math.ceil(results.total/12)}
        <button disabled={12*(filters.page_no+1) >= results.total} onClick={() => change({page_no:filters.page_no+1})}>下一页</button>
      </div>}
    </>}
    {selected && <Sheet title={'@'+selected.handle} close={() => setSelected(undefined)}>
      <div className={s.person}>{identity(selected)}{reactions(selected)}</div>
      {error && <p role="alert">{error}</p>}
      <Detail id={selected.id} restaurants={props.restaurants} />
    </Sheet>}
  </div>;
}
