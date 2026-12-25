import { useSurfaceTouch } from './useSurfaceTouch';
import { MobileWorkspace } from '@/components/shell/WorkspaceSidebar';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { v1Fetch } from '@/lib/v1-api';
import type { PlanEntry, DiaryListItem, Page_DiaryListItem_ } from '@/lib/v1-types';
import styles from './LifeTimeline.module.css';

const DAY = 86400000;
const scales = [['日', 1], ['周', 7], ['月', 30], ['年', 365], ['人生', 36525]] as const;
type Point = { id: string; at: number; title: string; plan?: PlanEntry; diary?: DiaryListItem };
const wave = (x: number) => 40 + 10 * Math.sin(x * 0.009) - 4 * Math.cos(x * 0.014);

function elapsed(plan: PlanEntry, now: number) {
  if (plan.status === 'cancelled') return '已取消';
  if (plan.status === 'completed' && !plan.completed_at) return '完成时间未知';
  const minutes = Math.max(0, Math.floor(((plan.completed_at ? Date.parse(plan.completed_at) : now) - Date.parse(plan.created_at)) / 60000));
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24;
  return (plan.completed_at ? '完成历时 ' : '已记录 ') + (minutes ?
    (days ? days + ' 天 ' : '') + (hours ? hours + ' 小时 ' : '') + minutes % 60 + ' 分钟' : '不足 1 分钟');
}

function scope(p: PlanEntry) {
  const a = p.start_date, b = p.end_date;
  if (!a || !b) return a || b || (p.deadline ? '截止 ' + p.deadline : '未排期');
  if (a === b) return '日计划 · ' + a;
  const days = (Date.parse(b) - Date.parse(a)) / DAY + 1;
  const label = days === 7 && new Date(a).getUTCDay() === 1 ? '周计划' :
    a.endsWith('-01') && a.slice(0,7) === b.slice(0,7) && new Date(Date.parse(b) + DAY).getUTCDate() === 1 ? '月计划' : '计划';
  return label + ' · ' + a + ' 至 ' + b;
}

export function LifeTimeline({plans, initial, timezone, edit, toggle, busy}: {
  plans: PlanEntry[]; initial: boolean; timezone: string; busy: boolean;
  edit: (plan: PlanEntry) => void; toggle: (plan: PlanEntry) => void;
}) {
  const mobile = useContext(MobileWorkspace);
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState({center: now, span: 7 * DAY});
  const [extent, setExtent] = useState(800);
  const [diaries, setDiaries] = useState<DiaryListItem[]>([]);
  const [error, setError] = useState('');
  const [selection, select] = useState<string[]>([]);
  const [filter, setFilter] = useState('全部');
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{x: number; center: number} | null>(null);
  const {span, center} = view;
  const touch = useSurfaceTouch(({ from, to, scale }) => {
    select([]);
    setView(current => {
      const next = Math.max(DAY / 12, Math.min(36525 * DAY, current.span / scale));
      const anchor = current.center + ((mobile ? from.y : from.x) / extent - .5) * current.span;
      return { center: anchor - ((mobile ? to.y : to.x) / extent - .5) * next, span: next };
    });
  }, 'button,a,aside');
  const left = center - span / 2;
  const curve = (position: number) => mobile ? 40 + (wave(position * 1.8) - 40) * 1.25 : wave(position);
  const axisAt = (at: number) => (at - left) / span * extent;
  const date = new Intl.DateTimeFormat('zh-CN', {timeZone: timezone, dateStyle: 'medium', timeStyle: 'short'});
  const tick = new Intl.DateTimeFormat('zh-CN', {timeZone: timezone, ...(span < 2 * DAY ? {hour:'2-digit',minute:'2-digit'} :
    span < 180 * DAY ? {month:'numeric',day:'numeric'} : span < 1500 * DAY ? {year:'numeric',month:'numeric'} : {year:'numeric'})});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const el = stage.current!;
    const observer = new ResizeObserver(() => setExtent(Math.max(1, mobile ? el.clientHeight : el.clientWidth)));
    observer.observe(el);
    function wheel(e: WheelEvent) {
      if ((e.target as Element).closest('aside')) return;
      e.preventDefault();
      select([]);
      const rect = el.getBoundingClientRect();
      const length = mobile ? rect.height : rect.width;
      const offset = (mobile ? e.clientY - rect.top : e.clientX - rect.left) - length / 2;
      // At a century per screen even rounding the cursor to an integer pixel moves days.
      const anchor = Math.abs(offset) <= 1 ? 0 : offset / length;
      setView(v => {
        const next = Math.max(DAY / 12, Math.min(36525 * DAY, v.span * Math.exp(Math.max(-.5, Math.min(.5, e.deltaY * .002)))));
        return {center:v.center + anchor * (v.span - next), span:next};
      });
    }
    el.addEventListener('wheel', wheel, {passive:false});
    return () => { observer.disconnect(); el.removeEventListener('wheel', wheel); };
  }, [mobile]);
  useEffect(() => {
    if (!initial) return;
    const controller = new AbortController();
    async function read() {
      const query = new URLSearchParams({limit:'100'});
      const items: DiaryListItem[] = [];
      for (;;) {
        const {data} = await v1Fetch<Page_DiaryListItem_>(`/diaries?${query}`, {signal:controller.signal});
        items.push(...data.items);
        if (!data.next_cursor) break;
        query.set('cursor', data.next_cursor);
      }
      if (!controller.signal.aborted) setDiaries(items);
    }
    read().catch(() => { if (!controller.signal.aborted) setError('日记读取失败'); });
    return () => controller.abort();
  }, [initial]);

  const points = useMemo(() => {
    const items: Point[] = plans.map(plan => ({id:plan.id, at:Date.parse(plan.created_at), title:plan.title, plan}));
    // A diary has calendar precision only. Use local noon for placement, never display an invented time.
    const local = new Intl.DateTimeFormat('sv-SE', {timeZone:timezone, dateStyle:'short',timeStyle:'medium',hourCycle:'h23'});
    if (initial) for (const diary of diaries) {
      const noon = Date.parse(diary.diary_date + 'T12:00:00Z');
      const offset = Date.parse(local.format(noon).replace(' ', 'T') + 'Z') - noon;
      items.push({id:diary.id, at:noon-offset, title:diary.title || diary.excerpt || '无标题日记', diary});
    }
    return items.filter(({plan,diary}) => filter === '全部' || (filter === '日记' ? diary : filter === '成长空间' ?
      plan?.workspace_id : plan && !plan.start_date && !plan.end_date && !plan.deadline)).sort((a,b) => b.at-a.at);
  }, [plans, diaries, timezone, initial, filter]);
  const rows = points.filter(p => p.at >= left && p.at <= left + span);
  const selected = new Set(selection);
  const focused = rows.filter(p => selected.has(p.id));
  const score = (p:Point) => (p.plan?.priority === 'high' ? 60 : 0)
    + (p.diary ? 25 : p.plan?.completed_at ? 10 : 20);
  // Merge only markers whose hit areas would overlap. Keep all members accessible.
  const clusters: {x:number; items:Point[]}[] = [];
  for (const point of rows) {
    const x = axisAt(point.at);
    const last = clusters.at(-1);
    if (last && last.x-x < (mobile ? 32 : 20)) last.items.push(point);
    else clusters.push({x, items:[point]});
  }

  const anchors = new Map<string,number>();
  for (const {x,items} of clusters) {
    for (const item of items) anchors.set(item.id,x);
  }

  // Two disjoint lanes. Reserve the full rendered box, including its action.
  const previous = useRef(new Map<string,number>());
  const labels: {point:Point; x:number; start:number; size:number; side:number}[] = [];
  const budget = mobile ? Math.ceil(extent / 48) * 2 : Math.max(2, Math.floor(extent/(span>180*DAY ? 225 : span>14*DAY ? 150 : 105)));
  const ranked = rows.slice().sort((a,b)=>score(b)-score(a) || a.id.localeCompare(b.id));
  for (const point of ranked) {
    if (labels.length >= budget) break;
    const x = anchors.get(point.id)!;
    const size = mobile ? 44 : Math.min(extent-12, 190, 48 + Array.from(point.title).length*14);
    if (size < 40) continue;
    const start = Math.max(6, Math.min(x-size/2,extent-size-6));
    const gap = mobile ? 4 : 16;
    const preferred = previous.current.get(point.id) ?? labels.length%2;
    for (const side of [preferred,1-preferred]) {
      if (labels.some(l=>l.side===side && start<l.start+l.size+gap && l.start<start+size+gap)) continue;
      labels.push({point,x,start,size,side});
      break;
    }
  }
  useEffect(()=>{
    previous.current = new Map(labels.map(l=>[l.point.id,l.side]));
  });
  const actions = ({plan,id,title}:Point) => plan ? <>
    <button disabled={busy} onClick={()=>toggle(plan)} aria-label={plan.completed_at?'重新打开':'标记完成'}>{plan.completed_at?'✓':'○'}</button>
    <button disabled={busy} onClick={()=>edit(plan)}>{title}</button>
  </> : <Link href={'/workspace/journal?diary='+id} aria-label={title}>✎ {title}</Link>;
  const filters = (initial ? ['全部','成长空间','日记','未排期'] : ['全部','未排期']).map(name=>
        <button key={name} aria-pressed={filter===name} onClick={()=>{setFilter(name);select([]);}}>{name}</button>);
  const details = (p:Point) => p.plan ? date.format(p.at)+' · '+scope(p.plan)+' · '+elapsed(p.plan,now) : p.diary?.diary_date;
  const ticks = Math.max(2,Math.min(9, Math.floor(extent / (mobile ? 64 : 102)), span >= 2*DAY ? Math.floor(span / DAY) : 9));
  const nowPosition = axisAt(now);
  return <section className={styles.life} aria-label={initial ? '初始时间线' : '空间时间线'}>
    <div className={styles.tools}>
      <strong>{initial ? '初始时间线' : '空间时间线'}</strong>
      <button aria-label="向前翻一屏" onClick={() => {setView({center:center-span,span});select([]);}}>‹</button>
      <span>{date.format(center).split(' ')[0]}</span>
      <button aria-label="向后翻一屏" onClick={() => {setView({center:center+span,span});select([]);}}>›</button>
      <div>{scales.map(([name, days]) => <button key={name} aria-pressed={span===days*DAY}
        onClick={() => {setView({center:focused[0]?.at ?? center, span:days*DAY});select([]);}}>{name}</button>)}</div>
      <button onClick={() => {setView({center:Date.now(),span});select([]);}}>回到今天</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.stage} data-vertical={mobile} ref={stage} {...touch} aria-label="时间刻度"
      onPointerDown={e => {
        if (e.button || (e.target as Element).closest('button,a,aside')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {x:mobile ? e.clientY : e.clientX, center};
        select([]);
      }}
      onPointerMove={e => {if (drag.current) setView({span,center:drag.current.center-((mobile ? e.clientY : e.clientX)-drag.current.x)/extent*span});}}
      onLostPointerCapture={() => {drag.current=null;}}>
      {Array.from({length:ticks},(_,i) => {
        const f = (i+.5)/ticks;
        if (mobile && Math.abs(f * extent - nowPosition) < 24) return null;
        return <time key={i} style={mobile ? {top:f*100+'%'} : {left:f*100+'%'}}>{tick.format(left+span*f)}</time>;
      })}
      <svg width={mobile ? 80 : extent} height={mobile ? extent : 80} aria-hidden="true">
        {/* Swap the path axes only. Labels and controls stay upright. */}
        <g transform={mobile ? 'matrix(0 1 1 0 0 0)' : undefined}>
          <polyline points={Array.from({length:Math.ceil(extent/3)+1},(_,i)=>[i*3,curve(i*3)].join(',')).join(' ')}
            fill="none" stroke="currentColor" strokeWidth="1.4"/>
          {labels.map(({point,x,side}) => <line key={point.id} x1={x} x2={x} y1={curve(x)}
            y2={side ? 80 : 0} stroke="currentColor" opacity=".32"/>)}
        </g>
      </svg>
      {nowPosition >= 0 && nowPosition <= extent && <small style={mobile ? {top:nowPosition} : {left:nowPosition}}>现在</small>}
      {clusters.map(({x,items})=>{
        const first = items[0];
        const count = items.length;
        return <button key={first.id} className={styles.marker}
          style={mobile ? {top:x, left:'calc(var(--axis) + '+(curve(x)-40)+'px)'}
            : {left:x,top:'calc(50% + '+(curve(x)-40)+'px)'}}
          data-kind={count>1?'dense':first.diary?'diary':first.plan?.completed_at?'done':'open'}
          aria-label={count>1?count+' 条记录':'查看 '+first.title}
          title={count>1?count+' 条记录 · 点击展开':first.title+' · '+details(first)}
          onClick={()=>select(selected.has(first.id)?[]:items.map(p=>p.id))}>
          <i style={count>1?{width:Math.min(17,6+Math.log2(count)*3)}:undefined}/>
        </button>;
      })}
      <div role="list" aria-label="计划时间线">
        {labels.map(({point,start,size,side})=>
          <div role="listitem" key={point.id} className={styles.label} data-side={side}
            style={mobile ? {top:start,height:size} : {left:start,width:size}} title={point.title+' · '+details(point)}>
            {actions(point)}
          </div>)}
      </div>
      {focused.length>0 && <aside className={styles.panel} aria-label="记录详情">
        <button onClick={()=>select([])}>关闭</button>
        {focused.map(p=><div key={p.id}>
          <div className={styles.actions}>{actions(p)}</div>
          <div className={styles.meta}>{details(p)}</div>
        </div>)}
      </aside>}
    </div>
    <div className={styles.tools}>
      {filters}
      {selection.length>0 && <button onClick={()=>select([])}>取消聚焦</button>}
      <span>{rows.length} 条 · {mobile ? '上下拖动，双指缩放，点标记看详情' : '点标记看详情，捏合或滚轮缩放，拖动平移'}</span>
    </div>
    {!rows.length && <p>当前范围暂无记录。{points.length>0 && <button onClick={()=>{select([]);setView({span,center:points[0].at});}}>定位最近记录</button>}</p>}
  </section>;
}
