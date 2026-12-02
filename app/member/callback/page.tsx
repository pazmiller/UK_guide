'use client';

import { useEffect, useRef, useState } from 'react';
import { members } from '@/lib/memberClient';

export default function MemberCallback() {
  const started = useRef(false);
  const [message, setMessage] = useState('正在完成登录…');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(location.search).get('code');
    if (!members || !code) { queueMicrotask(() => setMessage('登录未完成。')); return; }
    void members.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) { setMessage('登录已过期，请返回餐厅重新登录。'); return; }
      const target = new URL(sessionStorage.getItem('member-return') || '/', location.origin);
      sessionStorage.removeItem('member-return');
      location.replace(target.origin === location.origin ? target.href : '/');
    });
  }, []);
  return <main className="mx-auto max-w-lg py-32"><p role="status">{message}</p><a href="/london/restaurants">返回餐厅列表</a></main>;
}
