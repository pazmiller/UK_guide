'use client';

import { useEffect, useRef, useState } from 'react';

export default function CityAsciiPoster({ src, desktopSrc, name }: { src: string; desktopSrc?: string; name: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const manuallyPaused = useRef(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let inView = false;
    const sync = () => {
      if (inView && !document.hidden && !motion.matches && !manuallyPaused.current) {
        if (!video.hasAttribute('src')) {
          // Choose once on first play: resizing must not restart or download a second loop.
          video.src = desktopSrc && window.matchMedia('(min-width: 1024px)').matches ? desktopSrc : src;
        }
        void video.play().catch(() => { /* The original poster remains available. */ });
      } else {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(video);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      video.pause();
    };
  }, [src, desktopSrc]);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    manuallyPaused.current = !video.paused;
    if (manuallyPaused.current) video.pause();
    else void video.play().catch(() => {});
  }

  return (
    <>
      <video
        ref={videoRef} muted loop playsInline preload="none" aria-hidden="true"
        className={`absolute inset-0 h-full w-full object-cover motion-reduce:invisible ${hasFrame ? 'opacity-100' : 'opacity-0'}`}
        onLoadedData={() => setHasFrame(true)}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setHasFrame(false)}
      />
      {hasFrame && (
        <button type="button" onClick={toggle}
          aria-label={`${playing ? '暂停' : '播放'}${name}海报动画`}
          className="absolute inset-0 z-10 cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white motion-reduce:hidden"
        />
      )}
    </>
  );
}
