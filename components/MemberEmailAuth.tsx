'use client';

import { useState, type FormEvent } from 'react';
import { members } from '@/lib/memberClient';
import styles from './MemberEmailAuth.module.css';

const labels = { login:'邮箱登录', signup:'注册账号', forgot:'发送重置邮件', reset:'保存新密码' };
type Mode = keyof typeof labels;
const rule = '至少 8 位，含大写字母、小写字母、数字和符号。';

function failure(code?: string, status?: number) {
  if (status === 429) return '请求过于频繁，请稍后再试。';
  switch (code) {
    case 'invalid_credentials': return '邮箱或密码不正确。';
    case 'email_not_confirmed': return '请先点击邮件中的链接验证邮箱。';
    case 'weak_password': return rule;
    case 'same_password': return '请使用与原密码不同的新密码。';
    case 'email_address_not_authorized': return '本站暂未开放向该邮箱发送邮件，请先用 Google 登录。';
    case 'email_address_invalid': return '请检查邮箱地址。';
    default: return '操作未完成，请检查网络或稍后重试。';
  }
}

export default function MemberEmailAuth({ recoveryUser }: { recoveryUser?: string }) {
  const [mode,setMode] = useState<Mode>(recoveryUser ? 'reset' : 'login');
  const [email,setEmail] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const newPassword = mode === 'signup' || mode === 'reset';

  function switchMode(next:Mode) {
    setMode(next);
    setError('');
    setNotice('');
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!members || busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get('password') ?? '');
    const address = email.trim();
    const redirectTo = location.origin + '/member/callback';
    setNotice('');
    setError('');
    if (newPassword) {
      if (Array.from(password).length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password)
        || !/\d/.test(password) || !/[!-/:-@[-`{-~]/.test(password)) {
        setError(rule);
        return;
      }
      if (password !== fields.get('confirm')) {
        setError('两次输入的密码不一致。');
        return;
      }
    }
    setBusy(true);
    try {
      const auth = members.auth;
      if (mode === 'reset') {
        const {data} = await auth.getSession();
        if (!recoveryUser || data.session?.user.id !== recoveryUser) {
          setError('登录状态已改变，请重新申请重置邮件。');
          return;
        }
      }
      const {error} = mode === 'login' ? await auth.signInWithPassword({email:address,password})
        : mode === 'signup' ? await auth.signUp({email:address,password,options:{emailRedirectTo:redirectTo}})
        : mode === 'forgot' ? await auth.resetPasswordForEmail(address,{redirectTo})
        : await auth.updateUser({password});
      if (error) {
        setError(failure(error.code,error.status));
        return;
      }
      if (mode === 'reset') location.replace('/member');
      if (mode === 'forgot' || mode === 'signup') {
        sessionStorage.removeItem('member-return');
        form.reset();
        setNotice((mode === 'forgot' ? '如果此邮箱已注册，请查收密码重置邮件。' : '请查收验证邮件，已注册可直接登录。')
          + '请在当前设备的同一浏览器打开链接。');
      }
    } catch {
      setError('请求未完成，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.auth} onSubmit={submit}>
    <fieldset disabled={busy}>
      {mode === 'login' || mode === 'signup' ? <div className={styles.tabs}>
        {(['login','signup'] as const).map(key=><button type="button" key={key} aria-pressed={mode===key}
          onClick={()=>switchMode(key)}>{labels[key]}</button>)}
      </div> : <strong>{mode==='reset'?'设置新密码':'找回密码'}</strong>}
      {mode !== 'reset' && <label>邮箱<input type="email" required autoComplete="username"
        value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>}
      {mode !== 'forgot' && <label>{mode==='reset'?'新密码':'密码'}
        <input key={mode} name="password" type="password" required autoComplete={newPassword?'new-password':'current-password'}/>
      </label>}
      {newPassword && <>
        {error !== rule && <small>{rule}</small>}
        <label>确认密码<input name="confirm" type="password" autoComplete="new-password" required/></label>
      </>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status" className={styles.notice}>
        {notice}
        {mode === 'signup' && <strong>请检查 Spam 垃圾邮箱，验证邮件有可能发到那里去了。</strong>}
      </p>}
      <button type="submit" className={styles.submit}>{busy?'处理中…':mode==='signup'?'注册并验证邮箱':mode==='login'?'登录':labels[mode]}</button>
      {mode !== 'reset' && <button type="button" className={styles.link}
        onClick={()=>switchMode(mode==='login'?'forgot':'login')}>{mode==='login'?'忘记密码？':'返回登录'}</button>}
    </fieldset>
  </form>;
}
