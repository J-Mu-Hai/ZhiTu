'use client';

import { CalendarDays, Check, ChevronDown, LayoutGrid, Palette, UserRound, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { webAuth } from '@/lib/v1-api';
import type { SettingsPatch, WebSettings, WebUser } from '@/lib/v1-types';

const views = [['day', '每日'], ['week', '每周'], ['month', '每月'], ['timeline', '时间线']] as const;
const themes = [['default', '知途默认'], ['moss', '浅苔绿'], ['mist', '雾霭蓝']] as const;
const panels = [['diary', '日记'], ['workspace', '成长空间'], ['chat', '对话'], ['memory', '个人记忆']] as const;

function SettingsGroup({ icon: Icon, title, summary, expanded, children }: {
  icon: LucideIcon; title: string; summary: string; expanded?: boolean; children: ReactNode;
}) {
  return <details className="web-settings-group" open={expanded}>
    <summary><span className="web-settings-icon"><Icon size={23} aria-hidden="true"/></span>
      <strong>{title}</strong><span className="web-settings-summary">{summary}</span>
      <ChevronDown size={17} aria-hidden="true"/>
    </summary>
    <div className="web-settings-fields">{children}</div>
  </details>;
}

export function WebAccount({ embedded = false, onThemePreview, onSettingsSaved }: {
  embedded?: boolean;
  onThemePreview?: (theme?: WebSettings['theme_color']) => void;
  onSettingsSaved?: (settings: WebSettings) => void;
} = {}) {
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
      if (!active) return;
      if (reason instanceof ApiError && reason.status === 401) {
        if (embedded) router.replace('/account?next=workspace');
        return;
      }
      setError('暂时无法读取账户，请重试。');
      setRestoreFailed(true);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [embedded, restoreAttempt, router]);

  useEffect(() => () => onThemePreview?.(), [onThemePreview]);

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
      theme_color: themes.find(([value]) => value === fields.get('theme'))?.[0],
      primary_nav_collapsed: fields.has('main'),
      secondary_nav_collapsed: Object.fromEntries(panels.map(([key]) => [key, fields.has(key)])),
    };
    void perform(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await webAuth.updateSettings(body, csrf_token);
      setSettings(data);
      onSettingsSaved?.(data);
      onThemePreview?.();
      setNotice('个人设置已保存');
    });
  }

  const profile = user && <form onSubmit={saveProfile}>
    <p>{user.email}</p>
    <label>显示名<input name="name" required maxLength={80} defaultValue={user.display_name}/></label>
    <button disabled={pending}>保存资料</button>
  </form>;

  const theme = settings && <fieldset className="web-theme-options" disabled={pending}>
      <legend>主题颜色</legend>
      {themes.map(([value, label]) => <label key={value}>
        <input type="radio" name="theme" value={value} defaultChecked={value === settings.theme_color}
          onChange={() => onThemePreview?.(value)}/>
        <span data-swatch={value} aria-hidden="true"/>{label}
      </label>)}
    </fieldset>;
  const timezone = settings && <label>时区<input name="timezone" required defaultValue={settings.timezone}/></label>;
  const navigation = settings && <>
    <label>默认首页<select name="home" defaultValue={settings.default_home_view === 'year' ? 'month' : settings.default_home_view === 'unscheduled' ? 'timeline' : settings.default_home_view}>
      {views.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label><input type="checkbox" name="main" defaultChecked={settings.primary_nav_collapsed}/>收起主导航</label>
    {panels.map(([key, label]) => <label key={key}>
      <input type="checkbox" name={key} defaultChecked={settings.secondary_nav_collapsed[key]}/>收起{label}侧栏
    </label>)}
  </>;

  const card = <section className={embedded ? "web-personal-settings" : "auth-card web-account"} aria-labelledby="account-heading">
    <h1 id="account-heading">{embedded || user ? '个人设置' : (register ? '创建知途账户' : '登录知途')}</h1>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {notice && <p role="status" className={embedded ? 'web-settings-saved' : undefined}>
      {embedded && <Check size={15} aria-hidden="true"/>}{notice}
    </p>}
    {!ready ? <p role="status">正在读取账户…</p> : restoreFailed ? <button onClick={() => {
      setReady(false); setRestoreFailed(false); setError(''); setRestoreAttempt((current) => current + 1);
    }}>重试</button> : !user && embedded ? null : !user ? <>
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
      <Link href="/workspace">{embedded ? '返回工作台' : '进入新版工作台'}</Link>
      {embedded ? <SettingsGroup icon={UserRound} title="个人资料" summary={user.display_name}>{profile}</SettingsGroup> : profile}
      {settings && <form onSubmit={saveSettings} className={embedded ? 'web-settings-preferences' : undefined}>
        {embedded ? <>
            <SettingsGroup icon={Palette} title="外观与主题" expanded
              summary={themes.find(([value]) => value === settings.theme_color)?.[1] ?? ''}>{theme}</SettingsGroup>
            <SettingsGroup icon={LayoutGrid} title="工作台与导航" expanded
              summary={`${views.find(([value]) => value === settings.default_home_view)?.[1] ?? '每日'}首页`}>{navigation}</SettingsGroup>
            <SettingsGroup icon={CalendarDays} title="时间与日历" summary={settings.timezone}>{timezone}</SettingsGroup>
        </> : <>{theme}{timezone}{navigation}</>}
        <button disabled={pending}>保存设置</button>
      </form>}
      {!settings && <button disabled={pending} onClick={() => void perform(async () => {
        setSettings((await webAuth.settings()).data);
      })}>重试读取设置</button>}
      <button disabled={pending} onClick={() => void perform(async () => {
        const { data: { csrf_token } } = await webAuth.csrf();
        await webAuth.logout(csrf_token);
        if (embedded) { router.replace('/account'); return; }
        setUser(null);
        setSettings(null);
        setRegister(false);
      })}>退出登录</button>
    </>}
  </section>;

  if (embedded || user) return card;
  return <main className="web-sign-in">
    <div className="web-sign-in-mist" aria-hidden="true"/>
    <span className="web-sign-in-brand">知途</span>
    <div className="web-sign-in-leaves" aria-hidden="true">
      <i/><i/><i/><i/><i/><i/><i/>
    </div>
    {card}
  </main>;
}
