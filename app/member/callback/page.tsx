'use client';

import { useEffect, useRef, useState } from 'react';
import { members } from '@/lib/memberClient';
import MemberEmailAuth from '@/components/MemberEmailAuth';

export default function MemberCallback() {
  const started = useRef(false);
  const [recoveryUser,setRecoveryUser] = useState('');
  const [message, setMessage] = useState('正在完成登录…');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(location.search).get('code');
    if (!members || !code) { queueMicrotask(() => setMessage('登录未完成。')); return; }
    void members.auth.exchangeCodeForSession(code).then(({ data, error }) => {
      history.replaceState(history.state, '', location.pathname);
      if (error) { setMessage('链接已失效，或未在发起请求的浏览器打开。请返回会员页重试。'); return; }
      if ('redirectType' in data && data.redirectType === 'recovery') {
        setRecoveryUser(data.user.id);
        return;
      }
      const target = new URL(sessionStorage.getItem('member-return') || '/member', location.origin);
      sessionStorage.removeItem('member-return');
      location.replace(target.origin === location.origin ? target.href : '/');
    });
  }, []);
  return <main className="mx-auto max-w-lg px-5 py-32">
    {recoveryUser ? <MemberEmailAuth recoveryUser={recoveryUser}/> : <p role="status">{message}</p>}
    <a href="/member">返回会员页</a>
  </main>;
}
