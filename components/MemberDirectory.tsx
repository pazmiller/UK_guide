'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Heart, Shuffle, X, PawPrint } from 'lucide-react';
import { members } from '@/lib/memberClient';
import type { RestaurantIndex } from './MemberWorkspace';
import type { useMemberGallery } from './MemberArt';
import s from './MemberDirectory.module.css';

type Props = {
  userId: string; gallery: ReturnType<typeof useMemberGallery>; restaurants: RestaurantIndex;
  labels: Record<string, string>; handle?: string; onEdit: () => void;
};
type Card = {
  id: string; handle: string; city: string; avatar: string | null;
  gender: string | null; seeking: string | null; likes: number; liked: boolean;
};
type Details = {
  background: string | null; art: string[];
  reviews: { restaurant: string; body: string; rating_steps: number | null }[] | null;
};
type Results = { cards: Card[]; cities: string[]; total: number };
const client = members!;

export function MyLikes() {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    void client.rpc('my_card_likes').then(({ data }) => {
      if (typeof data === 'number') setCount(data);
    });
  }, []);
  return count === undefined ? null : <span className={s.received} aria-label={'收到 ' + count + ' 个赞'}>
    <Heart size={15} fill="currentColor" aria-hidden /> {count}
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

// Publish only a reduced copy of an explicitly selected picture, never its private path.
async function preview(url: string, avatar: boolean) {
  const image = new window.Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, (avatar ? 192 : 960) / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  for (const factor of [1, 0.75, 0.5, 0.25]) {
    canvas.width = Math.max(1, Math.round(image.width * scale * factor));
    canvas.height = Math.max(1, Math.round(image.height * scale * factor));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/webp', 0.78);
    if (src.startsWith('data:image/webp;') && src.length <= (avatar ? 32000 : 119990)) return src;
  }
  throw new Error('Image unavailable');
}

type Listing = {
  listed: boolean; card_city: string; share_gender: boolean; share_seeking: boolean; share_reviews: boolean;
  card_avatar: string | null; card_background: string | null; card_art: string[];
};
const fields = 'listed,card_city,share_gender,share_seeking,share_reviews,card_avatar,card_background,card_art';

function Sharing({ userId, gallery, handle, close, onEdit }: Pick<Props, 'userId'|'gallery'|'handle'|'onEdit'> & {close: () => void}) {
  const [draft, setDraft] = useState<Listing>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void client.from('member_profiles').select(fields).eq('id', userId).maybeSingle().then(({ data, error }) => {
      if (error) setError('暂时读不到展示设置，请稍后重试。');
      else if (data) setDraft(data);
      else if (handle) setError('请刷新后重新打开展示卡。');
    });
  }, [userId, handle]);

  async function save(listed: boolean) {
    if (!draft) return;
    setBusy(true);
    const values = listed ? { ...draft, listed, card_city: draft.card_city.trim() }
      : { listed, share_gender: false, share_seeking: false, share_reviews: false,
          card_avatar: null, card_background: null, card_art: [] };
    const { error } = await client.from('member_profiles').update(values).eq('id', userId).select('listed').single();
    setBusy(false);
    if (error) setError('保存失败，请检查网络后重试。');
    else close();
  }

  async function choose(url: string, field: 'card_avatar'|'card_background'|'card_art') {
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      const src = await preview(url, field === 'card_avatar');
      setDraft({ ...draft, [field]: field === 'card_art' ? [...new Set([...draft.card_art, src])] : src });
    } catch { setError('生成预览失败，请换张图片。'); }
    finally { setBusy(false); }
  }

  return <div className={s.settings}>
    {!handle ? <button className={s.primary} onClick={() => { close(); onEdit(); }}>先设置用户 ID</button>
      : !draft ? !error && '读取中…' : <>
        <p><b>@{handle}</b> · {draft.listed ? '会员可见' : '尚未展示'}</p>
        <p>只有登录会员能看到用户名、获赞数和你选择的内容。邮箱、联系方式和投稿不会展示。</p>
        <fieldset disabled={busy}>
          <input aria-label="展示城市" placeholder="所在城市（选填）" maxLength={40} value={draft.card_city}
            onChange={e => setDraft({...draft, card_city: e.target.value})} />
          {([['share_gender','性别'],['share_seeking','寻找对象'],['share_reviews','最近 10 条餐厅评价']] as const).map(([key, label]) =>
            <label key={key}><input type="checkbox" checked={draft[key]}
              onChange={e => setDraft({...draft, [key]: e.target.checked})} /> {label}</label>)}
          <p>以上字段随资料更新。下方图片只分享所选快照，修改或删除私密原图不会改变快照。点 × 可移除快照。</p>
          <div className={s.photos}>
            {[gallery.avatar, gallery.background, ...gallery.art].map((slot,i) =>
              slot.url && <button key={slot.label} disabled={i > 1 && draft.card_art.length >= 3}
                onClick={() => choose(slot.url, i === 0 ? 'card_avatar' : i === 1 ? 'card_background' : 'card_art')}>
                <Image unoptimized src={slot.url} width={64} height={64} alt="" />+ {slot.label}
              </button>)}
          </div>
          <div className={s.photos}>
            {[draft.card_avatar, draft.card_background, ...draft.card_art].map((src,i) =>
              src && <button key={i} onClick={() => setDraft(i === 0 ? {...draft,card_avatar:null}
                : i === 1 ? {...draft,card_background:null} : {...draft,card_art:draft.card_art.filter((_,j) => j !== i-2)})}>
                <Image unoptimized src={src} width={64} height={64} alt="" />× {i === 0 ? '头像' : i === 1 ? '背景' : '设定图'}
              </button>)}
          </div>
          <button className={s.primary} onClick={() => save(true)}>{draft.listed ? '保存展示卡' : '展示给会员'}</button>
          {draft.listed && <button onClick={() => save(false)}>隐藏卡片并清除展示快照</button>}
        </fieldset>
      </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function Detail({ id, restaurants }: { id: string; restaurants: RestaurantIndex }) {
  const [detail, setDetail] = useState<Details | null>();
  useEffect(() => {
    void client.rpc('member_card_detail', {target:id}).then(({data}) => setDetail(data));
  }, [id]);
  if (!detail) return <p role="status">{detail === null ? '卡片已隐藏或暂时不可用。' : '读取中…'}</p>;
  return <>
    {detail.background && <Image className={s.cover} unoptimized src={detail.background} alt="展示背景" width={800} height={320} />}
    {detail.art.map((src,i) => <Image className={s.art} key={i} unoptimized src={src} alt={'设定图 ' + (i+1)} width={800} height={600} />)}
    {detail.reviews?.map(review => <blockquote key={review.restaurant}>
      <strong>{restaurants[review.restaurant]?.name ?? '餐厅评价'}</strong>
      {review.rating_steps && ' · ★ ' + review.rating_steps / 2}
      <p>{review.body}</p>
    </blockquote>)}
  </>;
}

export function MemberDirectory(props: Props) {
  const [filters,setFilters] = useState({q:'', city:'', page_no:0});
  const [results,setResults] = useState<Results>();
  const [error,setError] = useState('');
  const [sharing,setSharing] = useState(false);
  const [selected,setSelected] = useState<Card>();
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

  async function toggle(card: Card) {
    setPending(card.id);
    setError('');
    const liked = !card.liked;
    function replace(next: Card) {
      setResults(prev => prev && {...prev,cards:prev.cards.map(c => c.id === next.id ? next : c)});
      setSelected(prev => prev?.id === next.id ? next : prev);
    }
    replace({...card,liked,likes:card.likes + (liked ? 1 : -1)});
    const {data,error} = await client.rpc('set_member_like',{target:card.id,liked});
    replace(error ? card : {...card,liked,likes:data});
    if (error) setError('点赞状态未能保存，请重试。');
    setPending('');
  }

  function identity(card: Card) {
    return <>
      {card.avatar ? <Image unoptimized width={72} height={72} src={card.avatar} alt="" /> : <PawPrint size={44} aria-hidden />}
      <strong>@{card.handle}</strong>
      {card.city && <span>{card.city}</span>}
      <small>{[card.gender,card.seeking].map(v => v && props.labels[v]).filter(Boolean).join(' · ')}</small>
    </>;
  }
  function heart(card: Card) {
    return <button className={s.heart} aria-label={'给 @' + card.handle + ' 点赞'} aria-pressed={card.liked}
      disabled={!!pending} onClick={() => toggle(card)}>
      <Heart size={22} fill={card.liked ? 'currentColor' : 'none'} aria-hidden />{card.likes}
    </button>;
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
      <button className={s.primary} onClick={() => setSharing(true)}>我的展示卡</button>
    </div>
    {error && !selected && <p role="alert">{error} <button onClick={() => change({})}>刷新</button></p>}
    {loading ? <p role="status">正在翻找会员卡…</p> : results && <>
      {!results.cards.length && <p role="status">{filters.q || filters.city ? '没有匹配的会员。' : '还没有其他会员展示卡片。你可以先分享自己的卡片。'}</p>}
      <div className={s.wall}>
        {results.cards.map(card => <article key={card.id}>
          <button className={s.person} aria-label={'查看 @' + card.handle} onClick={() => { setError(''); setSelected(card); }}>{identity(card)}</button>
          <footer><span>CFFA UK</span>{heart(card)}</footer>
        </article>)}
      </div>
      {(results.total > 12 || filters.page_no > 0) && <div className={s.pages}>
        <button disabled={!filters.page_no} onClick={() => change({page_no:filters.page_no-1})}>上一页</button>
        {filters.page_no+1} / {Math.ceil(results.total/12)}
        <button disabled={12*(filters.page_no+1) >= results.total} onClick={() => change({page_no:filters.page_no+1})}>下一页</button>
      </div>}
    </>}
    {sharing && <Sheet title="我的展示卡" close={() => setSharing(false)}>
      <Sharing {...props} close={() => setSharing(false)} />
    </Sheet>}
    {selected && <Sheet title={'@'+selected.handle} close={() => setSelected(undefined)}>
      <div className={s.person}>{identity(selected)}{heart(selected)}</div>
      {error && <p role="alert">{error}</p>}
      <Detail id={selected.id} restaurants={props.restaurants} />
    </Sheet>}
  </div>;
}
