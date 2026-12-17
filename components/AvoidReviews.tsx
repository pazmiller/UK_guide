'use client';

import { useEffect, useRef, useState } from 'react';
import { members } from '@/lib/memberClient';
import RestaurantReviews from './RestaurantReviews';

export default function AvoidReviews({ reviewKey, name }: { reviewKey: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node || new URLSearchParams(location.search).get('review') !== reviewKey) return;
    const frame = requestAnimationFrame(() => {
      setOpen(true);
      node.showModal();
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewKey]);

  if (!members) return null;
  return <>
    <button type="button" aria-haspopup="dialog" aria-label={`查看与评分：${name}`}
      className="mt-2 flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#1D3557] hover:underline"
      onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
      <span aria-hidden="true" className="text-lg text-[#965024]">☆</span> 查看与评分
    </button>
    <dialog ref={dialog} aria-label={`${name} · 体验评价`}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(32rem,94vw)] overflow-y-auto overscroll-contain rounded-xl bg-[#FBF8F1] p-4 text-[#1D3557] backdrop:bg-[#102441]/60 sm:p-6"
      onClose={() => setOpen(false)}>
      <div className="flex items-start justify-between gap-3">
        <strong className="break-words text-xl">{name}</strong>
        <button type="button" className="shrink-0 cursor-pointer p-2 text-sm font-bold" onClick={() => dialog.current?.close()}>关闭</button>
      </div>
      {open && <RestaurantReviews restaurant={reviewKey} kind="avoid" />}
    </dialog>
  </>;
}
