'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, CalendarRange, CalendarCheck, Route, Maximize, Minimize, House, Layers3, MessagesSquare, NotebookPen, PanelLeftClose, Settings, Sprout, BookOpen } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { webAuth } from '@/lib/v1-api';
import type { SettingsPatch, WebSettings } from '@/lib/v1-types';
import { workspaceSections } from './workspace-sections';
import { WebAccount } from '@/features/auth/WebAccount';
import { WebPlans } from '@/features/growth/WebPlans';
import { MobileWorkspace, WorkspaceSidebarTarget } from './WorkspaceSidebar';

const icons = { home: House, conversations: MessagesSquare, spaces: Layers3, journal: NotebookPen, memory: BookOpen };
const homeViews = [['day', '每日', CalendarCheck], ['week', '每周', CalendarRange], ['month', '每月', CalendarDays], ['timeline', '时间线', Route]] as const;
const panelTitles = { diary: '日记目录', workspace: '空间目录', chat: '历史会话', memory: '页面目录' };

export function WebWorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const section = workspaceSections.find(({ slug }) =>
    pathname === `/workspace/${slug}` || pathname.startsWith(`/workspace/${slug}/`),
  );
  const [settings, setSettings] = useState<WebSettings | null>(null);
  const [themePreview, setThemePreview] = useState<WebSettings['theme_color']>();
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [mobile, setMobile] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const screen = window.matchMedia('(max-width: 760px)');
    function sync() {
      setMobile(screen.matches);
      setDrawer(false);
    }
    sync();
    screen.addEventListener('change', sync);
    return () => screen.removeEventListener('change', sync);
  }, [pathname]);
  const [focused, setFocused] = useState(false);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [homeView, setHomeView] = useState<(typeof homeViews)[number][0] | null>(null);
  /*
   * 折叠状态先落在本地，再异步写回设置。
   *
   * 原来点击折叠按钮要等一次网络往返，用户看到的是「点了没反应 → 突然跳变」。
   * 现在侧栏宽度用一个统一的过渡时长跟随这个本地状态，网络只负责持久化；
   * 写入失败时把本地状态退回服务端的值，界面不会停在错误状态上。
   */
  const [localNav, setLocalNav] = useState<{ primary?: boolean; panels: Record<string, boolean> }>({
    panels: {},
  });
  const saveQueue = useRef<SettingsPatch[]>([]);
  const saving = useRef(false);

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
    saveQueue.current.push(patch);
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      while (saveQueue.current.length) {
        const next = saveQueue.current.shift()!;
        const { data: { csrf_token } } = await webAuth.csrf();
        setSettings((await webAuth.updateSettings(next, csrf_token)).data);
      }
      // 本地状态就是最后一次点击的结果，保留它，避免服务端回声到达时再闪一次。
    } catch (reason) {
      saveQueue.current = [];
      setLocalNav({ panels: {} });
      if (reason instanceof ApiError && reason.status === 401) router.replace('/account?next=workspace');
      else setError('导航设置没有保存，请重试。');
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (!settings) return <main className="boot-screen">
    {error ? <><p role="alert">{error}</p><button onClick={() => { setError(''); setRetry((value) => value + 1); }}>重试</button></>
      : <p role="status">正在打开工作台…</p>}
  </main>;

  const panel = section?.panel;
  const panelClosed = mobile ? !drawer : panel
    ? localNav.panels[panel] ?? settings.secondary_nav_collapsed[panel]
    : false;
  const primaryClosed = !mobile && (localNav.primary ?? settings.primary_nav_collapsed);
  const activeView = homeView ?? (settings.default_home_view === 'year' ? 'month' : settings.default_home_view === 'unscheduled' ? 'timeline' : settings.default_home_view);

  function applyPreferences(updated: WebSettings) {
    setSettings(updated);
    setLocalNav({ panels: {} });
    setHomeView(null);
  }

  function togglePrimary() {
    const next = !primaryClosed;
    setLocalNav((current) => ({ ...current, primary: next }));
    void save({ primary_nav_collapsed: next });
  }

  function togglePanel() {
    if (!panel) return;
    if (mobile) { setDrawer(!drawer); return; }
    const next = !panelClosed;
    setLocalNav((current) => ({ ...current, panels: { ...current.panels, [panel]: next } }));
    void save({ secondary_nav_collapsed: { [panel]: next } });
  }

  function revealPanel() {
    if (!panel) return;
    setFocused(false);
    if (mobile) { setDrawer(true); return; }
    if (!panelClosed) return;
    setLocalNav((current) => ({ ...current, panels: { ...current.panels, [panel]: false } }));
    void save({ secondary_nav_collapsed: { [panel]: false } });
  }

  const isSettings = pathname === '/workspace/settings';
  const isHome = section?.slug === 'home';
  // A canvas page needs the whole viewport: its own compact top bar replaces the
  // shell header, and the left directory stays available.
  const isCanvas = section?.slug === 'spaces' && pathname !== '/workspace/spaces';

  const theme = (isSettings ? themePreview : undefined) ?? settings.theme_color;
  const topTabs = !mobile && isHome && theme === 'default';
  const viewSelector = isHome && <div className="web-workspace-views" role="group" aria-label="计划视图">
    {homeViews.map(([value, label, Icon]) => <button key={value} aria-pressed={value === activeView}
      onClick={() => setHomeView(value)}>{topTabs && <Icon size={16} aria-hidden="true"/>}{label}</button>)}
  </div>;
  const FocusIcon = focused ? Minimize : Maximize;
  const brand = theme === 'default'
    ? <span className="route-mark" aria-hidden="true"/>
    : <Sprout size={mobile ? 20 : 25} aria-hidden="true"/>;

  return <div data-theme={theme}
    className={`web-workspace${section ? ` is-${section.slug}` : ''}${isCanvas ? ' is-canvas' : ''}`}>
    {!focused && <aside className={`web-workspace-sidebar${primaryClosed ? ' is-collapsed' : ''}`}>
      <div className="web-workspace-brand">
        <Link href="/workspace/home" aria-label="知途首页">{brand}<strong className="web-workspace-label">知途</strong></Link>
        <button aria-label={primaryClosed ? '展开主导航' : '收起主导航'} aria-expanded={!primaryClosed}
          aria-busy={pending} onClick={togglePrimary}><PanelLeftClose size={18}/></button>
      </div>
      <nav aria-label="主导航">
        {workspaceSections.map(({ slug, label }) => {
          const Icon = icons[slug];
          return <Link key={slug} href={`/workspace/${slug}`} aria-label={label} title={primaryClosed ? label : undefined}
            aria-current={section?.slug === slug ? 'page' : undefined}><Icon size={18}/><span className="web-workspace-label">{label}</span></Link>;
        })}
      </nav>
      <Link className="web-workspace-settings" href="/workspace/settings" aria-label="个人设置"
        aria-current={isSettings ? 'page' : undefined}><Settings size={18}/><span className="web-workspace-label">个人设置</span></Link>
    </aside>}
    <div className="web-workspace-body">
      {mobile && <header className="phone-bar">
        {panel && !focused ? <button onClick={togglePanel} aria-expanded={drawer}>
          <PanelLeftClose size={18}/>{panelTitles[panel]}
        </button> : <strong>{brand}知途</strong>}
        {!isCanvas && <button aria-pressed={focused} onClick={() => setFocused(!focused)}>
          {focused ? '退出专注模式' : '专注模式'}
        </button>}
        <Link href="/workspace/settings" aria-label="个人设置"><Settings size={19}/></Link>
      </header>}
      {!mobile && !isCanvas && <header className="web-workspace-header">
        {section?.slug === 'memory' ? <div id="knowledge-sections"/> : topTabs ? viewSelector : <span>{isSettings ? '个人设置' : section?.label ?? '工作台'}</span>}
        <button aria-pressed={focused} onClick={() => setFocused(!focused)}>
          {theme === 'default' && <FocusIcon size={15} aria-hidden="true"/>}{focused ? '退出专注模式' : '专注模式'}</button>
      </header>}
      {error && <p role="alert">{error}</p>}
      <div className="web-workspace-content">
        {mobile && drawer && panel && <button className="phone-shade" aria-label="关闭目录" onClick={() => setDrawer(false)}/>}
        {panel && <aside hidden={focused && !isCanvas} className={`web-workspace-panel${panelClosed ? ' is-collapsed' : ''}`} aria-label={panelTitles[panel]}>
          <div className="web-workspace-panel-header">
          <h2 className="web-workspace-label">{panel === 'diary' ? '我的日记' : panelTitles[panel]}</h2>
          <button aria-label={panelClosed ? '展开页面侧栏' : '收起页面侧栏'} aria-expanded={!panelClosed}
            aria-busy={pending} onClick={togglePanel}><PanelLeftClose size={18}/></button>
          </div>
          <div ref={setSidebar} inert={panelClosed || undefined} aria-hidden={panelClosed || undefined}
            className="web-workspace-panel-content web-journal"/>
        </aside>}
        <main className="web-workspace-main" inert={mobile && drawer && !!panel || undefined}>
          <MobileWorkspace.Provider value={mobile}>
          <WorkspaceSidebarTarget.Provider value={panel ? {
            target: sidebar,
            reveal: revealPanel,
            dismiss: () => setDrawer(false),
          } : null}>
            {isHome ? <WebPlans view={activeView} timezone={settings.timezone} homeViews={{ inline: topTabs ? null : viewSelector }}/> : isSettings ? <WebAccount embedded onThemePreview={setThemePreview} onSettingsSaved={applyPreferences}/> : children}
          </WorkspaceSidebarTarget.Provider>
          </MobileWorkspace.Provider>
        </main>
      </div>
    </div>
  </div>;
}
