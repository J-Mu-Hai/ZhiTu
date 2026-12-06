'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { House, Layers3, MessagesSquare, NotebookPen, PanelLeftClose, Settings, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { webAuth } from '@/lib/v1-api';
import type { SettingsPatch, WebSettings } from '@/lib/v1-types';
import { BrandMark } from '@/components/ui/BrandMark';
import { workspaceSections } from './workspace-sections';
import { WebPlans } from '@/features/growth/WebPlans';
import { WorkspaceSidebarTarget } from './WorkspaceSidebar';

const icons = { home: House, conversations: MessagesSquare, spaces: Layers3, journal: NotebookPen, memory: UserRound };
const homeViews = [['day', '每日'], ['week', '每周'], ['month', '每月'], ['year', '年度'], ['unscheduled', '待安排']] as const;
const panelTitles = { diary: '日记目录', workspace: '空间目录', chat: '历史会话', memory: '记忆分类' };

export function WebWorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const section = workspaceSections.find(({ slug }) =>
    pathname === `/workspace/${slug}` || pathname.startsWith(`/workspace/${slug}/`),
  );
  const [settings, setSettings] = useState<WebSettings | null>(null);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [homeView, setHomeView] = useState<(typeof homeViews)[number][0] | null>(null);

  useEffect(() => {
    let active = true;
    webAuth.settings().then(({ data }) => {
      if (active) setSettings(data);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof ApiError && reason.status === 401) {
        router.replace('/account?next=workspace');
      } else {
        setError('暂时无法读取工作台设置，请重试。');
      }
    });
    return () => { active = false; };
  }, [retry, router]);

  async function save(patch: SettingsPatch) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const { data: { csrf_token } } = await webAuth.csrf();
      setSettings((await webAuth.updateSettings(patch, csrf_token)).data);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) router.replace('/account?next=workspace');
      else setError('导航设置没有保存，请重试。');
    } finally {
      setPending(false);
    }
  }

  if (!settings) return <main className="boot-screen">
    {error ? <><p role="alert">{error}</p><button onClick={() => { setError(''); setRetry((value) => value + 1); }}>重试</button></>
      : <p role="status">正在打开工作台…</p>}
  </main>;

  const panel = section?.panel;
  const panelClosed = !!(panel && settings.secondary_nav_collapsed[panel]);
  const primaryClosed = settings.primary_nav_collapsed;
  const activeView = homeView ?? (settings.default_home_view === 'timeline' ? 'day' : settings.default_home_view);

  const isHome = section?.slug === 'home';
  // A canvas page needs the whole viewport: its own compact top bar replaces the
  // shell header, and the left directory stays available.
  const isCanvas = section?.slug === 'spaces' && pathname !== '/workspace/spaces';

  return <div className={`web-workspace${section ? ` is-${section.slug}` : ''}${isCanvas ? ' is-canvas' : ''}`}>
    {!focused && <aside className={`web-workspace-sidebar${primaryClosed ? ' is-collapsed' : ''}`}>
      <div className="web-workspace-brand">
        <Link href="/workspace/home" aria-label="知途首页"><BrandMark size={26}/>{!primaryClosed && <strong>知途</strong>}</Link>
        <button aria-label={primaryClosed ? '展开主导航' : '收起主导航'} aria-expanded={!primaryClosed}
          disabled={pending} onClick={() => void save({ primary_nav_collapsed: !primaryClosed })}><PanelLeftClose size={18}/></button>
      </div>
      <nav aria-label="主导航">
        {workspaceSections.map(({ slug, label }) => {
          const Icon = icons[slug];
          return <Link key={slug} href={`/workspace/${slug}`} aria-label={label}
            aria-current={section?.slug === slug ? 'page' : undefined}><Icon size={18}/>{!primaryClosed && <span>{label}</span>}</Link>;
        })}
      </nav>
      <Link className="web-workspace-settings" href="/account" aria-label="个人设置"><Settings size={18}/>{!primaryClosed && '个人设置'}</Link>
    </aside>}
    <div className="web-workspace-body">
      {!isCanvas && <header className="web-workspace-header"><span>{section?.label ?? '工作台'}</span>
        <button aria-pressed={focused} onClick={() => setFocused(!focused)}>{focused ? '退出专注模式' : '专注模式'}</button>
      </header>}
      {error && <p role="alert">{error}</p>}
      <div className="web-workspace-content">
        {panel && <aside hidden={focused && !isCanvas} className={`web-workspace-panel${panelClosed ? ' is-collapsed' : ''}`} aria-label={panelTitles[panel]}>
          <div className="web-workspace-panel-header">
          {!panelClosed && <h2>{panel === 'diary' ? '我的日记' : panelTitles[panel]}</h2>}
          <button aria-label={panelClosed ? '展开页面侧栏' : '收起页面侧栏'} aria-expanded={!panelClosed}
            disabled={pending} onClick={() => void save({
              secondary_nav_collapsed: { [panel]: !panelClosed },
            })}><PanelLeftClose size={18}/></button>
          </div>
          <div ref={setSidebar} hidden={panelClosed} className="web-workspace-panel-content web-journal"/>
        </aside>}
        <main className="web-workspace-main">
          <WorkspaceSidebarTarget.Provider value={panel ? {
            target: sidebar,
            reveal: () => {
              setFocused(false);
              if (panelClosed) void save({ secondary_nav_collapsed: { [panel]: false } });
            },
          } : null}>
            {isHome ? <WebPlans view={activeView} timezone={settings.timezone} homeViews={
              <div className="web-workspace-views" aria-label="计划视图">
                {homeViews.map(([value, label]) => <button key={value} aria-pressed={value === activeView}
                  onClick={() => setHomeView(value)}>{label}</button>)}
              </div>
            }/> : children}
          </WorkspaceSidebarTarget.Provider>
        </main>
      </div>
    </div>
  </div>;
}
