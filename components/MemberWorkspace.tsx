'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Eye, GripVertical, PencilLine, RotateCcw, X } from 'lucide-react';
import { MemberDirectory, MyLikes, VisibilityFields, VisibilityDialog } from './MemberDirectory';
import type { User } from '@supabase/supabase-js';
import { MEMBER_PANEL_EVENT, memberAuthHeader, members, signInMember, type MemberPanel } from '@/lib/memberClient';
import { RatingStar } from './RestaurantReviews';
import MemberEmailAuth from './MemberEmailAuth';
import GoogleSignInButton from './GoogleSignInButton';
import styles from './MemberWorkspace.module.css';
import { MemberArt, MemberBackground, MemberImageFields, useMemberGallery } from './MemberArt';
import { cardImages, defaults } from '@/lib/memberPreviews';
import Image from 'next/image';

export type RestaurantIndex = Record<string, { name: string; place: string; href: string }>;

type Stage = 'pending' | 'processing' | 'merged' | 'deployment-failed' | 'live' | 'closed' | 'unknown';
type Upload = { receipt: string; issue_number: number | null; type: string; intent: string; name: string; city: string; created_at: string; stage: Stage };
type MyReview = { restaurant: string; body: string; rating_steps: number | null; created_at: string };
type HistoricalReview = { source_key: string; title: string; context: string; href: string; body: string; rating_steps: number | null; image_paths?: string[] };
type Profile = { handle: string; gender: string; seeking: string; contact_kind: string; contact: string };
type Tab = 'uploads' | 'reviews' | 'directory';

const TYPE_LABELS: Record<string, string> = { restaurant: '餐厅', attraction: '景点', avoid: '避雷', tip: '小贴士', university: '大学' };
const INTENT_LABELS: Record<string, string> = { add: '新增', update: '修改', closure: '已关门', image: '补图', other: '其他' };
const STAGE_LABELS: Record<Stage, string> = { pending: '待审核', processing: '整理中', merged: '已合并 · 上线待核实', 'deployment-failed': '部署失败', live: '已上线', closed: '未采纳', unknown: '状态待查' };
const GENDERS = [ [ 'male', '男' ], [ 'female', '女' ], [ 'nonbinary', '非二元' ], [ 'femboi', 'femboi' ], [ 'protogen', 'protogen' ], [ 'other', '其他' ], [ 'private', '不透露' ] ] as const;
const SEEKING = [ [ 'yes', '在找' ], [ 'open', '随缘' ], [ 'no', '暂不' ], [ 'taken', '已有对象' ] ] as const;
const CONTACT_KINDS = [ [ 'wechat', '微信' ], [ 'qq', 'QQ' ], [ 'telegram', 'Telegram' ], [ 'discord', 'Discord' ], [ 'email', '邮箱' ], [ 'other', '其他' ] ] as const;
const EMPTY_PROFILE: Profile = { handle: '', gender: '', seeking: '', contact_kind: 'wechat', contact: '' };
const STAR_POSITIONS = [ 0, 1, 2, 3, 4 ];
// Missing table / column: the Supabase migrations have not been run yet. Only surfaced during development.
const MIGRATION_CODES = new Set( [ 'PGRST205', '42P01', '42703' ] );
const needsMigration = ( code?: string ) => process.env.NODE_ENV !== 'production' && Boolean( code && MIGRATION_CODES.has( code ) );

const formatDate = ( value: string ) =>
{
  const date = new Date( value );
  return `${date.getFullYear()}.${String( date.getMonth() + 1 ).padStart( 2, '0' )}.${String( date.getDate() ).padStart( 2, '0' )}`;
};

function CardIllustration()
{
  return (
    <svg viewBox="0 0 520 400" className={styles.illustration} aria-hidden="true" focusable="false">
      <circle cx="268" cy="200" r="168" fill="#1D3557" />
      <g transform="rotate(-6 260 200)">
        <rect x="102" y="98" width="320" height="204" fill="#FBFAF4" />
        <rect x="102" y="98" width="320" height="40" fill="#C3323A" />
        <text x="122" y="123" fill="#FBFAF4" fontFamily="monospace" fontSize="12" letterSpacing="3">CFFA UK · MEMBER</text>
        <rect x="124" y="158" width="96" height="116" fill="#1D3557" />
        <path d="M146 222L141 182L162 204L182 204L203 182L198 222Z" fill="#F4A261" />
        <circle cx="172" cy="226" r="28" fill="#F4A261" />
        <path d="M134 274Q172 236 210 274Z" fill="#F4A261" />
        <circle cx="162" cy="224" r="3" fill="#1D3557" />
        <circle cx="182" cy="224" r="3" fill="#1D3557" />
        <path d="M244 172H392M244 198H360M244 224H384M244 250H332" stroke="#1D3557" strokeWidth="6" />
        <circle cx="374" cy="262" r="30" fill="none" stroke="#C3323A" strokeWidth="2.5" strokeDasharray="4 4" />
      </g>
      <text x="268" y="392" textAnchor="middle" fill="#1D3557" fontFamily="monospace" fontSize="11" letterSpacing="3">ON FILE</text>
    </svg>
  );
}

export default function MemberWorkspace( { restaurants }: { restaurants: RestaurantIndex } )
{
  const [ user, setUser ] = useState<User | null | undefined>( undefined );
  const [ notice, setNotice ] = useState( '' );

  useEffect( () =>
  {
    if ( !members ) return;
    const { data } = members.auth.onAuthStateChange( ( _event, session ) => setUser( session?.user ?? null ) );
    return () => data.subscription.unsubscribe();
  }, [] );

  if ( !members ) return <Shell><p className={styles.lede}>会员功能暂未开放。</p></Shell>;
  if ( user === undefined ) return <Shell><p role="status" className={styles.lede}>正在读取登录状态…</p></Shell>;

  if ( !user )
  {
    return (
      <Shell art={<CardIllustration />}>
        <p className={styles.lede}>登录后可以查看投稿进度、餐厅、景点和避雷评价，也可以设置自己的会员资料。</p>
        <MemberEmailAuth />
        <GoogleSignInButton className="w-full max-w-[420px]" onClick={async () =>
        {
          setNotice( '' );
          if ( await signInMember() ) setNotice( '暂时无法登录，请稍后重试。' );
        }} />
        <p role="status" className={styles.status}>{notice}</p>
      </Shell>
    );
  }

  return <SignedInWorkspace key={user.id} user={user} restaurants={restaurants} />;
}

function requestedPanel(): MemberPanel | null
{
  const value = new URLSearchParams( location.search ).get( 'open' );
  return value === 'edit' || value === 'settings' ? value : null;
}

function Title()
{
  return <h1 className={styles.title} lang="en" aria-label="我的档案 MY FILE">MY FILE<span className={styles.redDot}>.</span></h1>;
}

function Shell( { children, art }: { children: ReactNode; art?: ReactNode } )
{
  return (
    <div className={styles.workspace}>
      <div className={styles.container}>
        <header className={styles.masthead}>
          <div className={styles.intro}>
            <Title />
            {children}
          </div>
          {art && <div className={styles.art}>{art}</div>}
        </header>
      </div>
    </div>
  );
}

function SignedInWorkspace( { user, restaurants }: { user: User; restaurants: RestaurantIndex } )
{
  const gallery = useMemberGallery( user.id );
  const client = members!;
  const [ tab, setTab ] = useState<Tab>( 'uploads' );
  // undefined = loading, null = failed to load
  const [ uploads, setUploads ] = useState<Upload[] | null | undefined>( undefined );
  const [ reviews, setReviews ] = useState<MyReview[] | null | undefined>( undefined );
  const [ reviewHistory, setReviewHistory ] = useState<HistoricalReview[] | null | undefined>( undefined );
  const [ saved, setSaved ] = useState<Profile | null | undefined>( undefined );
  const [ hasProfileRow, setHasProfileRow ] = useState( false );
  const [ visibilityOpen, setVisibilityOpen ] = useState(false);
  const [ setupNeeded, setSetupNeeded ] = useState( false );
  const [ panel, setPanel ] = useState<{ kind: MemberPanel; key: number } | null>( () =>
  {
    const kind = requestedPanel();
    return kind ? { kind, key: 1 } : null;
  } );
  const [ notice, setNotice ] = useState( '' );
  const dialog = useRef<HTMLDialogElement>( null );

  useEffect( () =>
  {
    let live = true;
    const flagSetup = ( code?: string ) => { if ( live && needsMigration( code ) ) setSetupNeeded( true ); };
    async function readHistory() {
      const {data, error} = await client.from('member_review_history').select('source_key,title,context,href,body,rating_steps,image_paths')
        .eq('author', user.id).order('source_key');
      if (live) setReviewHistory(error ? null : data);
    }
    const initialHistory = readHistory();
    void ( async () =>
    {
      const response = await fetch( '/api/member/contributions', { headers: await memberAuthHeader() } ).catch( () => null );
      const body = response ? await response.json().catch( () => null ) as { items?: Upload[]; code?: string; refreshed?: boolean } | null : null;
      flagSetup( body?.code );
      if ( live ) setUploads( response?.ok ? body?.items ?? null : null );
      if (body?.refreshed) {
        await initialHistory;
        if (live) await readHistory();
      }
    } )();
    void client.from( 'restaurant_reviews' ).select( 'restaurant,body,rating_steps,created_at' )
      .eq( 'author', user.id ).order( 'created_at', { ascending: false } )
      .then( ( { data, error } ) => { flagSetup( error?.code ); if ( live ) setReviews( error ? null : data ); } );
    void client.from( 'member_profiles' ).select( 'handle,gender,seeking,contact_kind,contact' ).maybeSingle()
      .then( ( { data, error } ) =>
      {
        flagSetup( error?.code );
        if ( !live ) return;
        if ( error ) setSaved( null );
        else
        {
          setHasProfileRow( Boolean( data ) );
          setSaved( { ...EMPTY_PROFILE, ...Object.fromEntries( Object.entries( data ?? {} ).filter( ( [ , value ] ) => value !== null ) ) } );
        }
      } );
    return () => { live = false; };
  }, [ client, user.id ] );

  const openPanel = useCallback( ( kind: MemberPanel ) =>
  {
    setPanel( current => ( { kind, key: ( current?.key ?? 0 ) + 1 } ) ); // fresh form each time it opens
    setNotice( '' );
    if ( !dialog.current?.open ) dialog.current?.showModal();
  }, [] );

  useEffect( () =>
  {
    // Arrived from the navbar menu: the panel state was set from ?open=; show it and tidy the URL.
    if ( requestedPanel() )
    {
      history.replaceState( null, '', location.pathname );
      dialog.current?.showModal();
    }
    const onRequest = ( event: Event ) =>
    {
      event.preventDefault(); // tells the navbar menu the panel was handled here
      openPanel( ( event as CustomEvent<MemberPanel> ).detail );
    };
    window.addEventListener( MEMBER_PANEL_EVENT, onRequest );
    return () => window.removeEventListener( MEMBER_PANEL_EVENT, onRequest );
  }, [ openPanel ] );

  const memberNo = user.id.slice( 0, 6 ).toUpperCase();
  const tabs: { id: Tab; count: ReactNode; label: string; en: string }[] = [
    { id: 'uploads', count: uploads ? String( uploads.length ) : '–', label: '我的投稿', en: 'CONTRIBUTIONS' },
    { id: 'reviews', count: reviews && reviewHistory ? String( reviews.length + reviewHistory.length ) : '–', label: '我的评价', en: 'REVIEWS' },
    { id: 'directory', count: <Eye aria-hidden size="1em" />, label: '偷看别人', en: 'MEMBERS' },
  ];

  function moveFocus( event: KeyboardEvent<HTMLButtonElement>, index: number )
  {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if ( !step ) return;
    event.preventDefault();
    const next = tabs[ ( index + step + tabs.length ) % tabs.length ].id;
    setTab( next );
    document.getElementById( `member-tab-${next}` )?.focus();
  }

  const closePanel = () => dialog.current?.close();
  const visibility = hasProfileRow ? (
    <button type="button" className={styles.textButton} onClick={() => setVisibilityOpen(true)}>管理可见范围 →</button>
  ) : (
    <button type="button" className={styles.textButton} disabled={!saved} onClick={() => openPanel('edit')}>填写资料时设置可见范围 →</button>
  );

  return (
    <div className={styles.workspace}>
      <div className={`${styles.container} ${styles.profileLayout}`}>
        {setupNeeded && (
          <p role="alert" className={styles.devNote}>
            开发提示：Supabase 还缺数据库迁移。请在 SQL Editor 依次执行 <code>002_restaurant_review_ratings.sql</code> 和 <code>003_member_workspace.sql</code>（见 docs/restaurant-reviews.md）。正式环境不会显示这条。
          </p>
        )}
        <header className={gallery.background.url ? `${styles.masthead} ${styles.personal}` : styles.masthead}>
          {gallery.background.url && <MemberBackground key={gallery.background.url} slot={gallery.background} userId={user.id} />}
          <h1 className="sr-only">我的档案</h1>
          <MemberCard userId={user.id} avatar={gallery.avatar.url} profile={saved} memberNo={memberNo} onEdit={() => openPanel( 'edit' )} notice={notice} />
        </header>

        <MemberArt art={gallery.art} />
        <div role="tablist" aria-label="档案分区" className={styles.index}>
          {tabs.map( ( item, index ) => (
            <button
              key={item.id}
              id={`member-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`member-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab( item.id )}
              onKeyDown={event => moveFocus( event, index )}
            >
              <strong>{item.count}</strong>
              <span>{item.label}<small>{item.en}</small></span>
            </button>
          ) )}
        </div>

        <section id={`member-panel-${tab}`} role="tabpanel" aria-labelledby={`member-tab-${tab}`} className={styles.panel}>
          <div className={styles.chapterLine}>
            <span>0{tabs.findIndex( item => item.id === tab ) + 1} · {tabs.find( item => item.id === tab )!.en}</span>
            <span>CFFA UK</span>
          </div>
          {tab === 'uploads' && <Uploads items={uploads} />}
          {tab === 'reviews' && <Reviews items={reviews} history={reviewHistory} restaurants={restaurants} />}
          {tab === 'directory' && <MemberDirectory restaurants={restaurants} labels={Object.fromEntries([...GENDERS, ...SEEKING])} />}
        </section>
      </div>

      <dialog ref={dialog} className={styles.dialog} aria-labelledby="member-panel-title">
        {panel?.kind === 'settings' && <Settings key={panel.key} user={user} memberNo={memberNo} onClose={closePanel} visibility={visibility} />}
        {panel?.kind === 'edit' && ( saved ? (
          <ProfileForm
            key={panel.key}
            gallery={gallery}
            visibility={visibility}
            saved={saved}
            hasRow={hasProfileRow}
            userId={user.id}
            onClose={closePanel}
            onSaved={profile =>
            {
              setSaved( profile );
              setHasProfileRow( true );
              setNotice( '资料已保存。' );
              closePanel();
            }}
          />
        ) : (
          <div className={styles.sheet}>
            <SheetBand title="编辑会员资料" en="EDIT PROFILE" onClose={closePanel} />
            <p className={styles.sheetMessage}>{saved === undefined ? '正在读取资料…' : '资料暂时读不到，请稍后刷新再试。'}</p>
          </div>
        ) )}
      </dialog>
      {visibilityOpen && saved && <VisibilityDialog userId={user.id} gallery={gallery} handle={saved.handle} close={() => setVisibilityOpen(false)} />}
    </div>
  );
}

function MemberCard( { userId, avatar, profile, memberNo, onEdit, notice }: { userId: string; avatar: string; profile: Profile | null | undefined; memberNo: string; onEdit: () => void; notice: string } )
{
  const storageKey = 'member-card:v1:' + userId;
  const card = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; x: number; y: number; width: number; height: number } | null>(null);
  const [position, setPosition] = useState(() => {
    try {
      const point = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (Number.isFinite(point?.x) && Number.isFinite(point?.y) &&
        point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1) {
        return { x: Number(point.x), y: Number(point.y) };
      }
    } catch { /* Storage may be disabled. */ }
    return { x: 0, y: 0 };
  });

  function place(x: number, y: number, persist = true) {
    const point = { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
    setPosition(point);
    if (persist) {
      try { localStorage.setItem(storageKey, JSON.stringify(point)); } catch { /* Session only. */ }
    }
  }

  function move(event: React.PointerEvent<HTMLDivElement>, finish: boolean) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    place(start.width ? start.x + (event.clientX - start.startX) / start.width : start.x,
      start.y + (event.clientY - start.startY) / start.height, finish);
    if (finish) drag.current = null;
  }
  const empty = profile && ![ profile.handle, profile.gender, profile.seeking, profile.contact ].some( Boolean );
  const label = ( options: readonly ( readonly [ string, string ] )[], value: string ) => options.find( ( [ id ] ) => id === value )?.[ 1 ];
  const contactKind = profile && label( CONTACT_KINDS, profile.contact_kind );
  const rows = profile ? [
    [ '性别', 'GENDER', label( GENDERS, profile.gender ) ],
    [ '寻找对象', 'SEEKING', label( SEEKING, profile.seeking ) ],
    [ '联系方式', 'CONTACT', profile.contact ? `${contactKind} · ${profile.contact}` : undefined ],
  ] as const : [];

  return (
    <aside ref={card} className={styles.cardWrap} aria-label="会员资料"
      style={{ left: `${position.x * 100}%`, transform: `translate(-${position.x * 100}%, calc(var(--travel) * ${position.y}))` }}>
      <div className={styles.card}>
        <div className={styles.cardBand}>
          <div className={styles.grip} tabIndex={0} role="group" aria-label="拖动会员卡，或使用方向键移动，Home 键复位"
            title="拖动会员卡或使用方向键移动"
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0 || drag.current) return;
              const el = card.current!;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, ...position,
                width: Math.max(0, el.parentElement!.clientWidth - el.offsetWidth),
                height: parseFloat(getComputedStyle(el).marginBottom) };
            }}
            onPointerMove={event => move(event, false)}
            onPointerUp={event => move(event, true)}
            onLostPointerCapture={event => {
              const start = drag.current;
              if (start?.id === event.pointerId) {
                drag.current = null;
                place(start.x, start.y, false);
              }
            }}
            onKeyDown={event => {
              const { x, y } = position;
              switch (event.key) {
                case 'ArrowLeft': place(x - 0.05, y); break;
                case 'ArrowRight': place(x + 0.05, y); break;
                case 'ArrowUp': place(x, y - 0.1); break;
                case 'ArrowDown': place(x, y + 0.1); break;
                case 'Home': place(0, 0); break;
                default: return;
              }
              event.preventDefault();
            }}>
            <GripVertical size={17} aria-hidden /><span>CFFA UK · MEMBER</span><span>No. {memberNo}</span>
          </div>
          <button type="button" className={styles.resetCard} aria-label="恢复会员卡默认位置" title="恢复默认位置"
            onClick={() => place(0, 0)}><RotateCcw size={15} aria-hidden /></button>
        </div>
        <div className={styles.cardBody}>
          {avatar ? <Image unoptimized src={avatar} alt="我的头像" width={96} height={96} className={styles.avatar} /> :
          <svg viewBox="0 0 96 112" className={styles.cardPortrait} aria-hidden="true" focusable="false">
            <rect width="96" height="112" fill="#1D3557" />
            <path d="M22 64L17 24L38 46H58L79 24L74 64Z" fill="#F4A261" />
            <circle cx="48" cy="68" r="28" fill="#F4A261" />
            <path d="M10 112Q48 74 86 112Z" fill="#F4A261" />
            <circle cx="38" cy="66" r="3" fill="#1D3557" />
            <circle cx="58" cy="66" r="3" fill="#1D3557" />
          </svg>}
          <div className={styles.cardInfo}>
            {profile === undefined && <p role="status" className={styles.cardMuted}>正在读取资料…</p>}
            {profile === null && <p role="alert" className={styles.cardMuted}>资料暂时读不到，请稍后刷新。</p>}
            {profile && (
              <>
                <p className={profile.handle ? styles.cardHandle : `${styles.cardHandle} ${styles.cardBlank}`}>
                  {profile.handle ? `@${profile.handle}` : '@ 未设置 ID'}
                </p>
                <dl className={styles.cardRows}>
                  {rows.map( ( [ name, en, value ] ) => (
                    <div key={en}>
                      <dt>{name}<small>{en}</small></dt>
                      <dd className={value ? undefined : styles.cardBlank}>{value ?? '未填写'}</dd>
                    </div>
                  ) )}
                </dl>
              </>
            )}
          </div>
        </div>
        <p className={styles.cardFoot}><MyLikes /> MY CARD</p>
        <button type="button" className={styles.cardStamp} onClick={onEdit} disabled={!profile} aria-label={empty ? '填写会员资料' : '编辑会员资料'}>
          <PencilLine aria-hidden="true" />
          <span>{empty ? '填写' : '编辑'}</span>
        </button>
      </div>
      <p role="status" className={styles.cardNotice}>{notice}</p>
    </aside>
  );
}

function Empty( { kicker, text, href, action }: { kicker: string; text: string; href: string; action: string } )
{
  return (
    <div className={styles.empty}>
      <p className={styles.kicker}>{kicker}</p>
      <p>{text}</p>
      <Link href={href} className={styles.action}>{action} <ArrowUpRight aria-hidden="true" /></Link>
    </div>
  );
}

function Uploads( { items }: { items: Upload[] | null | undefined } )
{
  if ( items === undefined ) return <p role="status" className={styles.status}>正在读取投稿…</p>;
  if ( items === null ) return <p role="alert" className={styles.status}>暂时无法读取投稿记录，请稍后刷新。</p>;
  if ( !items.length )
  {
    return <Empty kicker="NOTHING ON FILE YET" text="登录状态下提交的投稿会出现在这里，并显示审核进度。" href="/contribute" action="去投稿" />;
  }
  return (
    <>
      <ol className={styles.ledger}>
        {items.map( item => (
          <li key={item.receipt} className={styles.entry}>
            <time dateTime={item.created_at} className={styles.date}>{formatDate( item.created_at )}</time>
            <div className={styles.entryMain}>
              <h2>{item.name}</h2>
              <p className={styles.meta}>
                {[ TYPE_LABELS[ item.type ] ?? item.type, item.city, INTENT_LABELS[ item.intent ] ?? item.intent ].filter( Boolean ).join( ' · ' )}
              </p>
            </div>
            <span className={styles.stamp} data-stage={item.stage}>{item.issue_number ? STAGE_LABELS[ item.stage ] : '待确认送达'}</span>
          </li>
        ) )}
      </ol>
      <p className={styles.footnote}>
        只记录登录后提交的投稿，显示最近 30 条。
        <Link href="/contribute" className={styles.textLink}>再投一份 <ArrowUpRight aria-hidden="true" /></Link>
      </p>
    </>
  );
}

function Reviews( { items, history, restaurants }: { items: MyReview[] | null | undefined; history: HistoricalReview[] | null | undefined; restaurants: RestaurantIndex } )
{
  if ( items === undefined || history === undefined ) return <p role="status" className={styles.status}>正在读取评价…</p>;
  if ( items && history && !items.length && !history.length )
  {
    return <Empty kicker="NO REVIEWS YET" text="这里会显示你的餐厅、景点和避雷评价，以及登录后提交并已上线的投稿。" href="/london/restaurants" action="找家餐厅" />;
  }
  const comments = (items ?? []).map( item => {
    const [ hint, slug = '' ] = item.restaurant.split( ':' );
    const known = restaurants[item.restaurant];
    return {
      ...item, key: item.restaurant, title: known?.name ?? slug.replace( /-/g, ' ' ), href: known?.href, image_paths: [],
      meta: `${known?.place ?? decodeURIComponent( hint )} · ${formatDate( item.created_at )}`, action: '去修改',
    };
  } );
  const archived = (history ?? []).map( item => ( {
    ...item, key: 'history/' + item.source_key, meta: `历史评价 · 仅本人可见 · ${item.context}`, action: item.href.startsWith('https://github.com/') ? '查看上线改动' : '查看原文',
  } ) );
  return (
    <>
    {(!items || !history) && <p role="alert" className={styles.status}>部分评价暂时无法读取，请稍后刷新。</p>}
    <ul className={styles.reviews}>
      {[ ...comments, ...archived ].map( item =>
      {
        return (
          <li key={item.key} className={styles.review}>
            <div className={styles.reviewHead}>
              <div>
                <h2>{item.href ? <Link href={item.href}>{item.title}</Link> : item.title}</h2>
                <p className={styles.meta}>{item.meta}</p>
              </div>
              {item.rating_steps !== null && (
                <p className={styles.rating}>
                  <span aria-hidden="true">{STAR_POSITIONS.map( i => <RatingStar key={i} steps={( item.rating_steps ?? 0 ) - i * 2} /> )}</span>
                  {item.rating_steps / 2}<span className="sr-only"> 星，满分 5 星</span>
                </p>
              )}
            </div>
            <blockquote className={styles.quote}>{item.body}</blockquote>
            {!!item.image_paths?.length && <div className="flex flex-wrap gap-2">
              {item.image_paths.map((path, i) => <a key={path} href={path}>
                <Image src={path} unoptimized width={64} height={64} className="size-16 object-cover" alt={`查看投稿图片 ${i+1}`} />
              </a>)}
            </div>}
            {item.href && <Link href={item.href} className={styles.textLink}>{item.action} <ArrowUpRight aria-hidden="true" /></Link>}
          </li>
        );
      } )}
    </ul>
    </>
  );
}

function Choice( { name, legend, en, options, value, onChange }: {
  name: string; legend: string; en: string; options: readonly ( readonly [ string, string ] )[]; value: string; onChange: ( value: string ) => void;
} )
{
  return (
    <fieldset className={styles.field}>
      <legend className={styles.fieldName}>{legend}<small>{en}</small></legend>
      <div className={styles.segmented}>
        {options.map( ( [ id, label ] ) => (
          <label key={id}>
            <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange( id )} />
            <span>{label}</span>
          </label>
        ) )}
      </div>
    </fieldset>
  );
}

function ProfileForm( { saved, hasRow, userId, onSaved, onClose, gallery, visibility }: {
  visibility: ReactNode;
  gallery: ReturnType<typeof useMemberGallery>;
  saved: Profile; hasRow: boolean; userId: string; onSaved: ( profile: Profile ) => void; onClose: () => void;
} )
{
  const client = members!;
  const [ draft, setDraft ] = useState( saved );
  const [ sharing, setSharing ] = useState(defaults);
  const [ busy, setBusy ] = useState( false );
  const [ notice, setNotice ] = useState( '' );
  const [ imagesSaved, setImagesSaved ] = useState( false );
  const profileChanged = JSON.stringify( draft ) !== JSON.stringify( saved );
  const canSave = !busy && ( profileChanged || imagesSaved );
  const update = ( patch: Partial<Profile> ) => { setDraft( current => ( { ...current, ...patch } ) ); setNotice( '' ); };

  async function save( event: FormEvent )
  {
    event.preventDefault();
    if ( !canSave ) return;
    if ( !profileChanged ) return onClose();
    setBusy( true );
    const profile = { ...draft, handle: draft.handle.trim(), contact: draft.contact.trim() };
    const row = {
      handle: profile.handle || null,
      gender: profile.gender || null,
      seeking: profile.seeking || null,
      contact_kind: profile.contact ? profile.contact_kind : null,
      contact: profile.contact || null,
    };
    const table = client.from( 'member_profiles' );
    let images = {};
    if (!hasRow && sharing.listed) {
      try { images = await cardImages(gallery,sharing); }
      catch { setBusy(false); setNotice('无法准备展示图片，请重试。'); return; }
    }
    const { error } = await ( hasRow ? table.update( row ).eq( 'id', userId ) : table.insert({
      ...row, ...sharing, ...images, sync_card_images: sharing.listed, share_gender:true, share_seeking:true,
    }) );
    setBusy( false );
    if ( error )
    {
      setNotice( error.code === '23505' ? '这个 ID 已经有人用了，换一个试试。' : '没能保存，请稍后再试。' );
      return;
    }
    onSaved( profile );
  }

  return (
    <form className={styles.sheet} onSubmit={save}>
      <SheetBand title="编辑会员资料" en="EDIT PROFILE" onClose={onClose} />

      <div className={styles.sheetBody}>
        <MemberImageFields gallery={gallery} onSaved={() => setImagesSaved( true )} />
        <div className={styles.field}>
          <label htmlFor="member-handle" className={styles.fieldName}>用户 ID<small>HANDLE</small></label>
          <div>
            <span className={styles.handleInput}>
              <span aria-hidden="true">@</span>
              <input
                id="member-handle"
                value={draft.handle}
                onChange={event => update( { handle: event.target.value } )}
                pattern="[A-Za-z0-9_㐀-䶿一-鿿]{2,20}"
                maxLength={20}
                autoComplete="username"
                spellCheck={false}
                aria-describedby="member-handle-hint"
              />
            </span>
            <p id="member-handle-hint" className={styles.hint}>2–20 个汉字、英文字母、数字或下划线，英文不区分大小写，不能与他人重复。</p>
          </div>
        </div>
        <div className={styles.field}>
          <span className={styles.fieldName}>资料可见范围<small>VISIBILITY</small></span>
          <div>
            {hasRow ? visibility : (
              <VisibilityFields value={sharing} change={patch=>setSharing({...sharing,...patch})} />
            )}
          </div>
        </div>

        <Choice name="gender" legend="性别" en="GENDER" options={GENDERS} value={draft.gender} onChange={gender => update( { gender } )} />
        <Choice name="seeking" legend="寻找对象" en="SEEKING" options={SEEKING} value={draft.seeking} onChange={seeking => update( { seeking } )} />

        <div className={styles.field}>
          <label htmlFor="member-contact" className={styles.fieldName}>联系方式<small>CONTACT</small></label>
          <div>
            <div className={styles.contact}>
              <select aria-label="联系方式类型" value={draft.contact_kind} onChange={event => update( { contact_kind: event.target.value } )}>
                {CONTACT_KINDS.map( ( [ id, label ] ) => <option key={id} value={id}>{label}</option> )}
              </select>
              <input id="member-contact" value={draft.contact} maxLength={120} onChange={event => update( { contact: event.target.value } )} />
            </div>
            <p className={styles.hint}>留空则不保存联系方式。</p>
          </div>
        </div>
      </div>

      <div className={styles.formFoot}>
        <p className={styles.privacy}>「偷看别人」中已分享的资料字段会同步更新。联系方式始终仅自己可见。</p>
        <p role="status" className={styles.status}>{notice}</p>
        <button type="button" className={styles.textButton} onClick={onClose}>取消</button>
        <button type="submit" className={styles.action} disabled={!canSave}>{busy ? '保存中…' : '保存'}</button>
      </div>
    </form>
  );
}

function SheetBand( { title, en, onClose }: { title: string; en: string; onClose: () => void } )
{
  return (
    <div className={styles.sheetBand}>
      <h2 id="member-panel-title">{title}<small>{en}</small></h2>
      <button type="button" className={styles.sheetClose} onClick={onClose} aria-label="关闭"><X aria-hidden="true" /></button>
    </div>
  );
}

function Settings( { user, memberNo, onClose, visibility }: { user: User; memberNo: string; onClose: () => void; visibility: ReactNode } )
{
  const [ busy, setBusy ] = useState( false );
  const [ notice, setNotice ] = useState( '' );
  const rows = [
    [ '登录账号', 'ACCOUNT', <>{user.email}<span className={styles.hint}>{user.app_metadata?.providers?.map((p:string)=>p==='email'?'邮箱':p==='google'?'Google':p).join(' / ')}</span></> ],
    [ '会员编号', 'MEMBER NO.', `No. ${memberNo}` ],
    [ '资料可见范围', 'VISIBILITY', visibility ],
  ] as const;

  async function signOutEverywhere()
  {
    setBusy( true );
    const { error } = await members!.auth.signOut( { scope: 'global' } );
    setBusy( false );
    if ( error ) setNotice( '没能退出，请稍后再试。' );
    else onClose();
  }

  return (
    <div className={styles.sheet}>
      <SheetBand title="设置" en="SETTINGS" onClose={onClose} />
      <dl className={styles.sheetBody}>
        {rows.map( ( [ name, en, value ] ) => (
          <div key={en} className={styles.field}>
            <dt className={styles.fieldName}>{name}<small>{en}</small></dt>
            <dd className={styles.settingValue}>{value}</dd>
          </div>
        ) )}
      </dl>
      <div className={styles.formFoot}>
        <p className={styles.privacy}>在别人的电脑上登录过？可以让所有设备一起退出。</p>
        <p role="status" className={styles.status}>{notice}</p>
        <button type="button" className={styles.action} onClick={signOutEverywhere} disabled={busy}>{busy ? '正在退出…' : '所有设备退出'}</button>
      </div>
    </div>
  );
}
