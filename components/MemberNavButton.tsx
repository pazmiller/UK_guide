'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import GoogleSignInButton from './GoogleSignInButton';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, House, LogIn, LogOut, PencilLine, Settings, UserRound } from 'lucide-react';
import { MEMBER_AVATAR_EVENT, MEMBER_PANEL_EVENT, members, signInMember, type MemberPanel } from '@/lib/memberClient';

const buttonClass = 'flex h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/60 text-sm font-semibold text-[#1D3557] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3557] disabled:opacity-60 lg:px-3';
// Same row treatment as the London / Other Cities dropdowns in the navbar.
const menuItem = 'flex w-full items-center gap-3 border-l-2 border-transparent px-5 py-3 text-left text-sm font-medium transition-[background-color,color,padding,border-color] duration-150 hover:border-[#E63946] hover:bg-[#1D3557]/[0.05] hover:pl-[22px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D3557]';

function NavAvatar({ userId }: { userId: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const client = members!;
    const path = userId + '/image.webp';
    let pending = true;
    async function load() {
      const { data: frames } = await client.rpc('member_image_frames');
      if (!pending || !frames?.['member-avatars/' + path]) return;
      const { data } = await client.storage.from('member-avatars').download(path);
      if (pending && data) setSrc(URL.createObjectURL(data));
    }
    function onChange(event: Event) {
      const { userId: owner, blob } = (event as CustomEvent<{ userId: string; blob: Blob | null }>).detail;
      if (owner !== userId) return;
      pending = false;
      setSrc(blob ? URL.createObjectURL(blob) : '');
    }
    window.addEventListener(MEMBER_AVATAR_EVENT, onChange);
    void load().catch(() => { /* Keep the account icon when storage is unavailable. */ });
    return () => {
      pending = false;
      window.removeEventListener(MEMBER_AVATAR_EVENT, onChange);
    };
  }, [userId]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  return (
    <span className="grid size-8 shrink-0 place-items-center lg:size-7" aria-hidden="true">
      {src ? <Image unoptimized src={src} alt="" width={32} height={32} onError={() => setSrc('')}
        className="size-full rounded-full object-cover ring-1 ring-white/70" />
        : <UserRound className="size-4" />}
    </span>
  );
}

export default function MemberNavButton() {
  const pathname = usePathname();
  const router = useRouter();
  const menuId = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [email, setEmail] = useState<string | null | undefined>(undefined); // undefined = still reading
  const [handle, setHandle] = useState('');
  const [userId, setUserId] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!members) return;
    const { data: { subscription } } = members.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? '');
      setEmail(session ? session.user.email ?? '' : null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Read the member ID on sign-in and on every open, so an ID changed on /member shows up here.
  const signedIn = typeof email === 'string';
  useEffect(() => {
    if (!members || !signedIn) return;
    let current = true;
    void members.from('member_profiles').select('handle').maybeSingle().then(({ data }) => {
      if (current) setHandle(data?.handle ?? '');
    });
    return () => { current = false; };
  }, [signedIn, open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!members) return null;
  const client = members;

  if (typeof email === 'string') {
    const onMemberPage = pathname.startsWith('/member');
    const openPanel = (panel: MemberPanel) => {
      setOpen(false);
      // The member page cancels this event when it opens the panel itself; otherwise go there.
      const handled = !window.dispatchEvent(new CustomEvent(MEMBER_PANEL_EVENT, { detail: panel, cancelable: true }));
      if (!handled) router.push(`/member?open=${panel}`);
    };

    return (
      <div ref={wrapper} className="relative shrink-0">
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label="我的账户"
          title="我的账户"
          onClick={() => setOpen(current => !current)}
          className={`${buttonClass} ${onMemberPage ? 'bg-[#1D3557] text-white' : 'bg-white/45 hover:bg-white/75'}`}
        >
          <NavAvatar key={userId} userId={userId} />
          <span className="hidden lg:inline">我的</span>
          <ChevronDown className={`hidden size-3.5 transition-transform duration-200 lg:block ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {open && (
          <div id={menuId} className="absolute right-0 top-full z-50 pt-3">
            {/* Solid paper rather than the nav's see-through glass: this menu opens over busy page content. */}
            <div className="w-56 overflow-hidden rounded-[22px] border border-white/80 bg-[#FBFAF4] shadow-[0_18px_56px_rgba(29,53,87,0.18),0_2px_18px_rgba(29,53,87,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]">
              <Link
                href="/member"
                onClick={() => setOpen(false)}
                aria-current={pathname === '/member' ? 'page' : undefined}
                className="block border-b border-black/10 px-5 py-3.5 transition-colors hover:bg-[#1D3557]/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D3557]"
              >
                <span className="block truncate text-sm font-bold text-black">{handle ? `@${handle}` : '我的档案'}</span>
                <span className="mt-0.5 block truncate text-xs text-black/60">{email}</span>
              </Link>
              <Link href="/member" className={`${menuItem} text-black/82 hover:text-black`} onClick={() => setOpen(false)}>
                <House className="size-4 shrink-0" aria-hidden="true" />
                进入我的主页
              </Link>
              <button type="button" className={`${menuItem} text-black/82 hover:text-black`} onClick={() => openPanel('edit')}>
                <PencilLine className="size-4 shrink-0" aria-hidden="true" />
                编辑资料
              </button>
              <button type="button" className={`${menuItem} text-black/82 hover:text-black`} onClick={() => openPanel('settings')}>
                <Settings className="size-4 shrink-0" aria-hidden="true" />
                设置
              </button>
              <button
                type="button"
                className={`${menuItem} border-t border-t-black/10 text-[#7F1D1D] hover:text-[#E63946]`}
                onClick={() => { setOpen(false); void client.auth.signOut({ scope: 'local' }); }}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                退出登录
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const signedOut = email === null;
  const label = signedOut ? '登录或注册' : '正在读取登录状态';
  async function handleSignIn() {
    if (busy || !signedOut) return;
    setBusy(true);
    setError('');
    if (await signInMember()) {
      setError('暂时无法登录，请重试。');
      setBusy(false);
    }
    // Otherwise the browser is navigating to Google.
  }

  return (
    <div ref={wrapper} className="relative shrink-0">
      <button
        ref={trigger}
        aria-expanded={open}
        aria-controls={menuId}
        type="button"
        aria-label={label}
        title={label}
        disabled={busy || !signedOut}
        onClick={() => setOpen(current => !current)}
        className={`${buttonClass} bg-white/45 hover:bg-white/75`}
      >
        <LogIn className="size-4" aria-hidden="true" />
        <span className="hidden lg:inline">登录</span>
      </button>
      {open && <div id={menuId} className="absolute right-0 top-full mt-3 w-52 overflow-hidden rounded-2xl bg-[#FBFAF4] text-[#1D3557] shadow-lg">
        <Link href="/member" onClick={()=>setOpen(false)} className={menuItem}>邮箱登录 / 注册</Link>
        <GoogleSignInButton className="mx-3 mb-3 w-[calc(100%-1.5rem)]" disabled={busy} onClick={handleSignIn} />
      </div>}
      <p role="status" className={error ? 'absolute right-0 top-full mt-2 w-max max-w-48 rounded-lg bg-white px-3 py-2 text-xs text-[#7F1D1D] shadow-lg' : 'sr-only'}>
        {error}
      </p>
    </div>
  );
}
