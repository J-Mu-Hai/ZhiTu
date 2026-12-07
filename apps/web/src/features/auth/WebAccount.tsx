'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { webAuth } from '@/lib/v1-api';
import type { SettingsPatch, WebSettings, WebUser } from '@/lib/v1-types';

const views = [['day', '每日'], ['week', '每周'], ['month', '每月'], ['year', '年度'], ['unscheduled', '待安排']] as const;
const panels = [['diary', '日记'], ['workspace', '成长空间'], ['chat', '对话'], ['memory', '个人记忆']] as const;

export function WebAccount() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [register, setRegister] = useState(false);
  const [user, setUser] = useState<WebUser | null>(null);
  const [settings, setSettings] = useState<WebSettings | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([webAuth.me(), webAuth.settings()]).then(([profile, preferences]) => {
      if (!active) return;
      setUser(profile.data);
      setSettings(preferences.data);
    }).catch((reason) => {
      if (!active || (reason instanceof ApiError && reason.status === 401)) return;
      setError('暂时无法读取账户，请重试。');
      setRestoreFailed(true);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [restoreAttempt]);

  async function perform(action: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败，请重试。'); }
    finally { setPending(false); }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void perform(async () => {
      const body = { email: String(fields.get('email')), password: String(fields.get('password')) };
      const session = register
        ? await webAuth.register({ ...body, display_name: String(fields.get('name')) })
        : await webAuth.login(body);
      if (new URLSearchParams(window.location.search).get('next') === 'workspace') {
        router.replace('/workspace');
        return;
      }
      setUser(session.data.user);
      setSettings((await webAuth.settings()).data);
    });
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void perform(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      setUser((await webAuth.updateProfile({ display_name: String(fields.get('name')) }, csrf_token)).data);
      setNotice('个人资料已保存');
    });
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const selected = views.find(([view]) => view === fields.get('home'))?.[0];
    const body: SettingsPatch = {
      timezone: String(fields.get('timezone')),
      default_home_view: selected,
      primary_nav_collapsed: fields.has('main'),
      secondary_nav_collapsed: Object.fromEntries(panels.map(([key]) => [key, fields.has(key)])),
    };
    void perform(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      setSettings((await webAuth.updateSettings(body, csrf_token)).data);
      setNotice('个人设置已保存');
    });
  }

  const card = <section className="auth-card web-account" aria-labelledby="account-heading">
    <h1 id="account-heading">{user ? '个人设置' : (register ? '创建知途账户' : '登录知途')}</h1>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!ready ? <p role="status">正在读取账户…</p> : restoreFailed ? <button onClick={() => {
      setReady(false); setRestoreFailed(false); setError(''); setRestoreAttempt((current) => current + 1);
    }}>重试</button> : !user ? <>
      <form onSubmit={signIn}>
        {register && <label>显示名<input name="name" required maxLength={80}/></label>}
        <label>邮箱或手机号<input name="email" autoComplete="username" required maxLength={320}/></label>
        <label>密码<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} maxLength={128}/></label>
        <button className="auth-submit" disabled={pending}>{register ? '创建账户' : '登录'}</button>
      </form>
      <button className="auth-switch" disabled={pending} aria-label={register ? '已有账户？登录' : '还没有账户？注册'}
        onClick={() => { setRegister(!register); setError(''); }}>
        {register ? '已有账户？' : '还没有账户？'}<strong>{register ? '登录' : '注册'}</strong>
      </button>
    </> : <>
      <Link href="/workspace">进入新版工作台</Link>
      <form onSubmit={saveProfile}>
        <p>{user.email}</p>
        <label>显示名<input name="name" required maxLength={80} defaultValue={user.display_name}/></label>
        <button disabled={pending}>保存资料</button>
      </form>
      {settings && <form onSubmit={saveSettings}>
        <label>时区<input name="timezone" required defaultValue={settings.timezone}/></label>
        <label>默认首页<select name="home" defaultValue={settings.default_home_view === 'timeline' ? 'day' : settings.default_home_view}>
          {views.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label><input type="checkbox" name="main" defaultChecked={settings.primary_nav_collapsed}/>收起主导航</label>
        {panels.map(([key, label]) => <label key={key}>
          <input type="checkbox" name={key} defaultChecked={settings.secondary_nav_collapsed[key]}/>收起{label}侧栏
        </label>)}
        <button disabled={pending}>保存设置</button>
      </form>}
      {!settings && <button disabled={pending} onClick={() => void perform(async () => {
        setSettings((await webAuth.settings()).data);
      })}>重试读取设置</button>}
      <button disabled={pending} onClick={() => void perform(async () => {
        const { data: { csrf_token } } = await webAuth.csrf();
        await webAuth.logout(csrf_token);
        setUser(null);
        setSettings(null);
        setRegister(false);
      })}>退出登录</button>
    </>}
  </section>;

  if (user) return card;
  return <main className="web-sign-in">
    <div className="web-sign-in-mist" aria-hidden="true"/>
    <span className="web-sign-in-brand">知途</span>
    <div className="web-sign-in-leaves" aria-hidden="true">
      <i/><i/><i/><i/><i/><i/><i/>
    </div>
    {card}
  </main>;
}
