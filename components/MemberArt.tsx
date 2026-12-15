'use client';

import { cardImages } from '@/lib/memberPreviews';
import { memberWebp } from '@/lib/memberWebp';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, ImagePlus, X } from 'lucide-react';
import { MEMBER_AVATAR_EVENT, members } from '@/lib/memberClient';
import styles from './MemberWorkspace.module.css';
import MemberCrop, { center, readFrame, selection, type Frame } from './MemberCrop';

const slots = {
  'member-avatars': { label: '头像', limit: 100_000, edge: 512 },
  'member-art': { label: '设定图', limit: 800_000, edge: 2400 },
  'member-backgrounds': { label: '背景图', limit: 1_500_000, edge: 3200 },
};
type Bucket = keyof typeof slots;
const backgroundKey = (id: string) => 'member-background:v1:' + id;

async function decode(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12_000_000)
    throw new Error('请选择不超过 12 MB 的 JPG、PNG 或 WebP 图片。');
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('无法读取图片，请换一张或重新导出。');
  return bitmap;
}

async function compress(bitmap: ImageBitmap, bucket: Bucket, frame: Frame) {
  const { edge, limit } = slots[bucket];
  const { left, top, w, h } = bucket === 'member-avatars' ? selection(bitmap, 1, frame)
    : { left: 0, top: 0, w: bitmap.width, h: bitmap.height };
  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      let scale = Math.min(1, edge / Math.max(w, h));
      for (const quality of [0.92, 0.82, 0.76, 0.7, 0.65]) {
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        ctx.drawImage(bitmap, left, top, w, h, 0, 0, canvas.width, canvas.height);
        const blob = await memberWebp(canvas, quality);
        if (blob.size <= limit) return blob;
        if (quality <= 0.76) scale *= 0.7;
      }
    }
    throw new Error('压缩失败，请换用较小的图片或更新浏览器。');
  } finally {
    canvas.width = 0;
  }
}

type Frames = Record<string, Frame> | undefined | null;

export function useMemberGallery(userId: string) {
  const [frames, setFrames] = useState<Frames>();
  useEffect(() => {
    let active = true;
    void members!.rpc('member_image_frames').then(({ data, error }) => {
      if (active) setFrames(error ? null : data);
    });
    return () => { active = false; };
  }, [userId]);
  const avatar = useMemberImage(userId, frames, 'member-avatars');
  const background = useMemberImage(userId, frames, 'member-backgrounds');
  const first = useMemberImage(userId, frames, 'member-art', 1);
  const second = useMemberImage(userId, frames, 'member-art', 2);
  const third = useMemberImage(userId, frames, 'member-art', 3);
  const art = [first, second, third];
  async function sync(changed: Slot, url: string) {
    const table = members!.from('member_profiles');
    const {data,error} = await table.select('listed,sync_card_images,share_background,share_art')
      .eq('id',userId).maybeSingle();
    if (error) throw error;
    if (!data?.listed || !data.sync_card_images) return;
    const current = (slot: Slot) => slot === changed ? {url} : slot;
    const images = await cardImages({avatar:current(avatar),background:current(background),art:art.map(current)},data);
    const result = await table.update(images).eq('id',userId).eq('listed',true)
      .eq('share_background',data.share_background).eq('share_art',data.share_art);
    if (result.error) throw result.error;
  }
  return { avatar, background, art, sync };
}

function useMemberImage(userId: string, frames: Frames, bucket: Bucket, index?: number) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [frame, setFrame] = useState(center);
  const [draft, setDraft] = useState<{ image: ImageBitmap; size: number } | null>(null);
  useEffect(() => () => draft?.image.close(), [draft]);
  const path = userId + (index && index > 1 ? '/image-' + index + '.webp' : '/image.webp');
  const label = slots[bucket].label + (index ? ' ' + index : '');

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    if (frames === undefined) return;
    let active = true;
    async function load() {
      if (!frames) throw new Error('图片列表读取失败');
      const initial = frames[bucket + '/' + path];
      if (!initial) return;
      const store = members!.storage.from(bucket);
      setFrame(readFrame(initial));
      const result = await store.download(path);
      if (result.error) throw result.error;
      if (active) setUrl(URL.createObjectURL(result.data));
    }
    void load().catch(() => {
      if (active) setNotice(label + '读取失败，请刷新重试。');
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [bucket, label, path, frames]);

  async function choose(file: File) {
    setBusy(true);
    setNotice('');
    try {
      setDraft({ image: await decode(file), size: file.size });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '图片读取失败。');
    } finally {
      setBusy(false);
    }
  }

  async function save(crop: Frame | null, sync: (url:string)=>Promise<void>) {
    setBusy(true);
    setNotice('');
    try {
      const store = members!.storage.from(bucket);
      const blob = crop && await compress(draft!.image, bucket, crop);
      const result = blob
        ? await store.upload(path, blob, { upsert: true, cacheControl: '0',
            metadata: bucket !== 'member-avatars' ? { frame: crop } : undefined })
        : await store.remove([path]);
      if (result.error) throw new Error(label + '未能保存，请检查连接后重试。');
      if (bucket === 'member-backgrounds') {
        try { localStorage.removeItem(backgroundKey(userId)); } catch { /* Session only. */ }
      }
      if (bucket === 'member-avatars') {
        window.dispatchEvent(new CustomEvent(MEMBER_AVATAR_EVENT, { detail: { userId, blob } }));
      }
      const next = blob ? URL.createObjectURL(blob) : '';
      setUrl(next);
      setFrame(crop ?? center);
      setNotice(label + (blob ? '已保存。' + Math.ceil(draft!.size / 1000) + ' KB → ' + Math.ceil(blob.size / 1000) + ' KB' : '已移除。'));
      await sync(next).catch(() => setNotice(label + "已更新，但展示卡同步失败，请重新保存可见范围。"));
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '图片处理失败，请重试。');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { label, url, busy, notice, save, choose, frame, draft, cancel: () => setDraft(null), bucket };
}

type Slot = ReturnType<typeof useMemberImage>;
type Gallery = ReturnType<typeof useMemberGallery>;

function FramedImage({ slot, frame = slot.frame }: { slot: Slot; frame?: Frame }) {
  const position = `${frame.x * 100}% ${frame.y * 100}%`;
  return <Image unoptimized fill src={slot.url} alt="" style={{
    objectFit: 'cover', objectPosition: position, transformOrigin: position, transform: `scale(${frame.zoom})`,
  }} />;
}

export function MemberBackground({ slot, userId }: { slot: Slot; userId: string }) {
  const [editing, setEditing] = useState(false);
  const [frame, setFrame] = useState(() => {
    try {
      const saved = localStorage.getItem(backgroundKey(userId));
      if (saved) return readFrame(JSON.parse(saved));
    } catch { /* Use the uploaded framing. */ }
    return slot.frame;
  });
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; start: Frame } | null>(null);
  const surface = useRef<HTMLDivElement>(null);

  function toggle() {
    if (editing) {
      try { localStorage.setItem(backgroundKey(userId), JSON.stringify(frame)); } catch { /* Session only. */ }
    } else surface.current?.focus({preventScroll: true});
    setEditing(!editing);
  }

  return <>
    <div className={styles.backdrop} aria-hidden="true"><FramedImage slot={slot} frame={frame} /></div>
    <div ref={surface} className={styles.panSurface} role="group" aria-label="拖动背景图，或用方向键移动"
      tabIndex={editing ? 0 : -1} data-active={editing}
      onPointerDown={e => {
        if (!editing || !e.isPrimary || e.button !== 0) return;
        const img = e.currentTarget.previousElementSibling?.querySelector('img');
        if (!img?.naturalWidth) return;
        const {width, height} = e.currentTarget.getBoundingClientRect();
        const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight) * frame.zoom;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: frame,
          dx: img.naturalWidth * scale - width, dy: img.naturalHeight * scale - height };
      }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        setFrame(readFrame({ zoom: d.start.zoom,
          x: d.dx > 0.01 ? d.start.x - (e.clientX - d.x) / d.dx : d.start.x,
          y: d.dy > 0.01 ? d.start.y - (e.clientY - d.y) / d.dy : d.start.y }));
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={e => {
        if (!editing || !e.key.startsWith('Arrow')) return;
        e.preventDefault();
        setFrame(readFrame({ zoom: frame.zoom,
          x: frame.x + (e.key === 'ArrowLeft' ? .05 : e.key === 'ArrowRight' ? -.05 : 0),
          y: frame.y + (e.key === 'ArrowUp' ? .05 : e.key === 'ArrowDown' ? -.05 : 0) }));
      }} />
    <div className={styles.backgroundTools}>
      {editing && <>
        <input type="range" aria-label="背景图缩放" min="1" max="4" step=".01" value={frame.zoom}
          onChange={e => setFrame({...frame, zoom: e.target.valueAsNumber})} />
        <button type="button" onClick={() => setFrame(slot.frame)}>复位</button>
      </>}
      <button type="button" onClick={toggle}>{editing ? '完成' : '调整背景'}</button>
    </div>
  </>;
}

function ImageField({ slot, onSaved, sync }: { slot: Slot; sync: Gallery['sync']; onSaved: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { label, url, busy, notice } = slot;
  async function save(crop: Frame | null) {
    const success = await slot.save(crop, url => sync(slot,url));
    if (success) onSaved();
    return success;
  }
  return (
    <div className={styles.tile}>
      <input hidden ref={input} type="file" aria-label={label} accept="image/jpeg,image/png,image/webp"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void slot.choose(file);
        }} />
      <button type="button" className={styles.pick} disabled={busy} onClick={() => input.current?.click()}
        aria-label={(url ? '更换' : '上传') + label}>
        {url ? <FramedImage slot={slot} /> : <ImagePlus size={20} aria-hidden />}
        <span>{busy ? '处理中…' : (url ? '更换' : '') + label}</span>
      </button>
      {url && <button type="button" className={styles.remove} disabled={busy} aria-label={'移除' + label}
        onClick={() => { if (window.confirm('确定移除' + label + '？')) void save(null); }}><X size={16} /></button>}
      {notice && <p role="status">{notice}</p>}
      {slot.draft && <MemberCrop image={slot.draft.image} avatar={slot.bucket === 'member-avatars'}
        background={slot.bucket === 'member-backgrounds'} busy={busy}
        notice={notice} onConfirm={save} onCancel={slot.cancel} />}
    </div>
  );
}

export function MemberImageFields({ gallery, onSaved }: { gallery: Gallery; onSaved: () => void }) {
  return (
    <fieldset className={styles.media}>
      <legend>个人图片 <small>按资料可见范围展示</small></legend>
      <div className={styles.tiles}>
        {[gallery.avatar, gallery.background, ...gallery.art].map(slot =>
          <ImageField key={slot.label} slot={slot} sync={gallery.sync} onSaved={onSaved} />)}
      </div>
      <p className={styles.hint}>设定图最多 3 张。JPG、PNG、WebP，每张不超过 12 MB。图片单独保存，取消资料编辑不会撤销已确认的图片更改。</p>
    </fieldset>
  );
}

export function MemberArt({ art }: { art: Slot[] }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const startX = useRef<number | null>(null);
  const photos = art.filter(slot => slot.url);
  if (!photos.length) return null;
  const current = index % photos.length;
  const step = (delta: number) => setIndex((current + delta + photos.length) % photos.length);
  return (
    <>
      <button type="button" className={styles.stack} aria-label={`浏览设定图，共 ${photos.length} 张`}
        onClick={() => { setIndex(0); viewer.current?.showModal(); }}>
        {photos.map((slot, i) => (
          <span className={styles.cover} key={slot.label} style={{ zIndex: 3 - i }}>
            <FramedImage slot={slot} />
            {i === 0 && <span><Expand size={15} aria-hidden /> 设定图 · {photos.length} 张</span>}
          </span>
        ))}
      </button>
      <dialog ref={viewer} className={styles.viewer} aria-label="完整设定图"
        onKeyDown={e => {
          if (e.key === 'ArrowRight') step(1);
          if (e.key === 'ArrowLeft') step(-1);
        }}>
        <div className={styles.tools}>
          {photos.length > 1 && <button type="button" aria-label="上一张" onClick={() => step(-1)}><ChevronLeft /></button>}
          <span aria-live="polite">{current + 1} / {photos.length}</span>
          {photos.length > 1 && <button type="button" aria-label="下一张" onClick={() => step(1)}><ChevronRight /></button>}
          <button type="button" aria-label="关闭大图" onClick={() => viewer.current?.close()}><X /></button>
        </div>
        <Image unoptimized src={photos[current].url} alt="我的完整设定图" width={2400} height={2400}
          onTouchStart={e => { startX.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
          onTouchEnd={e => {
            if (startX.current === null) return;
            const dx = e.changedTouches[0].clientX - startX.current;
            startX.current = null;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
          }} />
      </dialog>
    </>
  );
}
