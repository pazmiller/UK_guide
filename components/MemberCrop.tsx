import { useEffect, useRef, useState, type PointerEvent } from 'react';
import styles from './MemberWorkspace.module.css';

// x and y are fractions of the overflow, equivalent to CSS object-position.
export const center = { x: 0.5, y: 0.5, zoom: 1 };
export type Frame = typeof center;
const clamp = (value: number, max = 1) => Math.max(0, Math.min(max, value));

export function readFrame(value: Partial<Frame> | null): Frame {
  const { x, y, zoom } = value ?? {};
  return typeof x === 'number' && typeof y === 'number' && typeof zoom === 'number'
    ? { x: clamp(x), y: clamp(y), zoom: Math.max(1, clamp(zoom, 4)) } : center;
}

export function selection(image: ImageBitmap, ratio: number, frame: Frame) {
  const h = Math.min(image.width / ratio, image.height) / frame.zoom;
  const w = h * ratio;
  return { left: (image.width - w) * frame.x, top: (image.height - h) * frame.y, w, h };
}

type Props = {
  image: ImageBitmap; avatar: boolean; background: boolean; onCancel: () => void;
  onConfirm: (frame: Frame) => Promise<boolean>; busy: boolean; notice: string;
};

export default function MemberCrop({ image, avatar, background, onCancel, onConfirm, busy, notice }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const [frame, setFrame] = useState(center);
  const ratio = avatar ? 1 : 2;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const { left, top, w, h } = selection(image, ratio, frame);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(image, left, top, w, h, 0, 0, el.width, el.height);
  }, [frame, image, ratio]);

  function move(dx: number, dy: number, factor = 1, fx = 0.5, fy = 0.5) {
    setFrame(prev => {
      const zoom = Math.max(1, clamp(prev.zoom * factor, 4));
      const old = selection(image, ratio, prev);
      const next = selection(image, ratio, { ...prev, zoom });
      const left = old.left + (old.w - next.w) * fx - dx * old.w;
      const top = old.top + (old.h - next.h) * fy - dy * old.h;
      return {
        zoom,
        x: image.width > next.w ? clamp(left / (image.width - next.w)) : 0.5,
        y: image.height > next.h ? clamp(top / (image.height - next.h)) : 0.5,
      };
    });
  }

  function drag(e: PointerEvent<HTMLCanvasElement>) {
    const old = points.current.get(e.pointerId);
    if (!old || busy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX, y = e.clientY;
    const dx = (x - old.x) / rect.width, dy = (y - old.y) / rect.height;
    points.current.set(e.pointerId, { x, y });
    const other = [...points.current].find(([id]) => id !== e.pointerId)?.[1];
    if (!other) return move(dx, dy);
    const distance = Math.hypot(old.x - other.x, old.y - other.y);
    if (distance > 0) move(dx / 2, dy / 2, Math.hypot(x - other.x, y - other.y) / distance,
      ((x + other.x) / 2 - rect.left) / rect.width, ((y + other.y) / 2 - rect.top) / rect.height);
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="调整取景"
      onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }}>
      <div className={styles.sheetBand}><h2>{avatar ? '裁剪头像' : background ? '调整背景图' : '调整图库封面'}<small>{ratio} : 1</small></h2>
        <button type="button" disabled={busy} onClick={() => setFrame(center)}>重置</button>
      </div>
      <div className={styles.cropBody}>
        <div className={styles.cropWindow} style={{ aspectRatio: ratio }}>
          <canvas ref={canvas} width={960} height={960 / ratio} tabIndex={0} aria-label="取景预览，方向键移动图片"
            onPointerDown={e => {
              if (busy || points.current.size >= 2) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerMove={drag}
            onLostPointerCapture={e => points.current.delete(e.pointerId)}
            onKeyDown={e => {
              if (busy || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
              e.preventDefault();
              move(e.key === 'ArrowLeft' ? -0.04 : e.key === 'ArrowRight' ? 0.04 : 0,
                e.key === 'ArrowUp' ? -0.04 : e.key === 'ArrowDown' ? 0.04 : 0);
            }} />
        </div>
        <label className={styles.zoom}>缩放
          <input type="range" min="1" max="4" step="0.01" value={frame.zoom} disabled={busy}
            onChange={e => move(0, 0, e.target.valueAsNumber / frame.zoom)} />
          <output>{Math.round(frame.zoom * 100)}%</output>
        </label>
        <p className={styles.hint}>拖动或用方向键移动，双指缩放。{avatar ? '只保存框内部分。' : background ? '背景随屏幕裁切，请将主体放在中央。' : '封面只显示框内部分，点开可看全图。'}</p>
        {notice && <p role="alert">{notice}</p>}
        <div className={styles.cropActions}>
          <button type="button" className={styles.textButton} disabled={busy} onClick={onCancel}>取消</button>
          <button type="button" className={styles.action} disabled={busy}
            onClick={async () => { if (await onConfirm(frame)) onCancel(); }}>{busy ? '保存中…' : '确认保存'}</button>
        </div>
      </div>
    </dialog>
  );
}
