'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Expand, ImagePlus, X } from 'lucide-react';
import { members } from '@/lib/memberClient';
import styles from './MemberWorkspace.module.css';
import MemberCrop, { center, readFrame, selection, type Frame } from './MemberCrop';

const slots = {
  'member-avatars': { label: '头像', limit: 100_000, edge: 512 },
  'member-art': { label: '设定图', limit: 800_000, edge: 2400 },
};
type Bucket = keyof typeof slots;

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
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob?.type === 'image/webp' && blob.size <= limit) return blob;
        if (quality <= 0.76) scale *= 0.7;
      }
    }
    throw new Error('压缩失败，请换用较小的图片或更新浏览器。');
  } finally {
    canvas.width = 0;
  }
}

export function useMemberImage(userId: string, bucket: Bucket) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [frame, setFrame] = useState(center);
  const [draft, setDraft] = useState<{ image: ImageBitmap; size: number } | null>(null);
  useEffect(() => () => draft?.image.close(), [draft]);
  const path = userId + '/image.webp';
  const { label } = slots[bucket];

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    let active = true;
    async function load() {
      const store = members!.storage.from(bucket);
      if (bucket === 'member-art') {
        const result = await members!.rpc('member_cover_frame');
        if (result.error) throw result.error;
        if (!active || !result.data) return;
        setFrame(readFrame(result.data));
      } else {
        const list = await store.list(userId);
        if (list.error) throw list.error;
        if (!active || !list.data.some(item => item.name === 'image.webp')) return;
      }
      const result = await store.download(path);
      if (result.error) throw result.error;
      if (active) setUrl(URL.createObjectURL(result.data));
    }
    void load().catch(() => {
      if (active) setNotice(label + '读取失败，请刷新重试。');
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [bucket, label, path, userId]);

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

  async function save(crop: Frame | null) {
    setBusy(true);
    setNotice('');
    try {
      const store = members!.storage.from(bucket);
      const blob = crop && await compress(draft!.image, bucket, crop);
      const result = blob
        ? await store.upload(path, blob, { upsert: true, cacheControl: '0',
            metadata: bucket === 'member-art' ? { frame: crop } : undefined })
        : await store.remove([path]);
      if (result.error) throw new Error(label + '未能保存，请检查连接后重试。');
      setUrl(blob ? URL.createObjectURL(blob) : '');
      setFrame(crop ?? center);
      setNotice(label + (blob ? '已保存。' + Math.ceil(draft!.size / 1000) + ' KB → ' + Math.ceil(blob.size / 1000) + ' KB' : '已移除。'));
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '图片处理失败，请重试。');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { label, url, busy, notice, save, choose, frame, draft, cancel: () => setDraft(null), avatar: bucket === 'member-avatars' };
}

type Slot = ReturnType<typeof useMemberImage>;

function ImageField({ slot }: { slot: Slot }) {
  const input = useRef<HTMLInputElement>(null);
  const { label, url, busy, notice, save } = slot;
  return (
    <div className={styles.field}>
      <span className={styles.fieldName}>{label}</span>
      <div>
        {url && <Image unoptimized className={styles.sample} src={url} alt={label + '预览'} width={160} height={96} />}
        <input hidden ref={input} type="file" aria-label={label} accept="image/jpeg,image/png,image/webp"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void slot.choose(file);
          }} />
        <button type="button" className={styles.action} disabled={busy} onClick={() => input.current?.click()}>
          {busy ? '处理中…' : (url ? '更换' : '上传') + label}
        </button>
        {url && <button type="button" className={styles.textButton} disabled={busy}
          onClick={() => { if (window.confirm('确定移除' + label + '？')) void save(null); }}>移除{label}</button>}
        <p role="status" className={styles.status}>{notice}</p>
        {slot.draft && <MemberCrop image={slot.draft.image} avatar={slot.avatar} busy={busy}
          notice={notice} onConfirm={save} onCancel={slot.cancel} />}
      </div>
    </div>
  );
}

export function MemberArt({ avatar, art }: { avatar: Slot; art: Slot }) {
  const editor = useRef<HTMLDialogElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const position = `${art.frame.x * 100}% ${art.frame.y * 100}%`;
  return (
    <>
      {art.url && (
        <button type="button" className={styles.cover} onClick={() => viewer.current?.showModal()}>
          <Image unoptimized fill src={art.url} alt="" style={{ objectPosition: position, transformOrigin: position, transform: `scale(${art.frame.zoom})` }} />
          <span><Expand size={15} aria-hidden /> 查看完整设定图</span>
        </button>
      )}
      <button type="button" className={styles.artEdit} onClick={() => editor.current?.showModal()}>
        <ImagePlus size={18} aria-hidden /> 编辑头像与设定图
      </button>
      <dialog ref={editor} className={styles.dialog} aria-label="头像与设定图">
        <div className={styles.sheetBand}>
          <h2>头像与设定图</h2>
          <button type="button" className={styles.sheetClose} aria-label="关闭" onClick={() => editor.current?.close()}><X /></button>
        </div>
        <div className={styles.sheetBody}>
          <p className={styles.lede}>仅自己可见。选图后可调整取景，确认保存才会替换旧图。</p>
          <p className={styles.hint}>JPG、PNG 或 WebP，最大 12 MB。上传前自动压缩。</p>
          <ImageField slot={avatar} />
          <ImageField slot={art} />
        </div>
      </dialog>
      <dialog ref={viewer} className={styles.viewer} aria-label="完整设定图">
        <button type="button" className={styles.sheetClose} aria-label="关闭大图" onClick={() => viewer.current?.close()}><X /></button>
        {art.url && <Image unoptimized src={art.url} alt="我的完整设定图" width={2400} height={2400} />}
      </dialog>
    </>
  );
}
