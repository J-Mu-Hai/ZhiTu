import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { v1Fetch } from '@/lib/v1-api';
import type { PlanEntry, DiaryListItem, Page_DiaryListItem_ } from '@/lib/v1-types';
import styles from './LifeTimeline.module.css';

const DAY = 86400000;
const scales = [['日', 1], ['周', 7], ['月', 30], ['年', 365], ['人生', 36525]] as const;
type Point = { id: string; at: number; title: string; plan?: PlanEntry; diary?: DiaryListItem };
const curve = (x: number) => 158 + 33 * Math.sin(x * 0.009) - 13 * Math.cos(x * 0.014);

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
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState({center: now, span: 7 * DAY});
  const [width, setWidth] = useState(800);
  const [diaries, setDiaries] = useState<DiaryListItem[]>([]);
  const [error, setError] = useState('');
  const [selection, select] = useState<string[]>([]);
  const [filter, setFilter] = useState('全部');
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{x: number; center: number} | null>(null);
  const {span, center} = view;
  const left = center - span / 2;
  const xAt = (at: number) => (at - left) / span * width;
  const date = new Intl.DateTimeFormat('zh-CN', {timeZone: timezone, dateStyle: 'medium', timeStyle: 'short'});
  const tick = new Intl.DateTimeFormat('zh-CN', {timeZone: timezone, ...(span < 2 * DAY ? {hour:'2-digit',minute:'2-digit'} :
    span < 180 * DAY ? {month:'numeric',day:'numeric'} : span < 1500 * DAY ? {year:'numeric',month:'numeric'} : {year:'numeric'})});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    const el = stage.current!;
    const observer = new ResizeObserver(() => setWidth(Math.max(1, el.clientWidth)));
    observer.observe(el);
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const offset = e.clientX - rect.left - rect.width / 2;
      // At a century per screen even rounding the cursor to an integer pixel moves days.
      const anchor = Math.abs(offset) <= 1 ? 0 : offset / rect.width;
      setView(v => {
        const next = Math.max(DAY / 12, Math.min(36525 * DAY, v.span * Math.exp(Math.max(-.5, Math.min(.5, e.deltaY * .002)))));
        return {center:v.center + anchor * (v.span - next), span:next};
      });
    }
    el.addEventListener('wheel', wheel, {passive:false});
    return () => { clearInterval(timer); observer.disconnect(); el.removeEventListener('wheel', wheel); };
  }, []);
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
  const groups: {x:number; items:Point[]}[] = [];
  const gap = span > DAY*365 ? 34 : span > DAY*14 ? 95 : 168;
  for (const point of points) {
    const x = xAt(point.at);
    if (x < 0 || x > width) continue;
    const previous = groups.at(-1);
    if (previous && previous.x-x < gap) previous.items.push(point);
    else groups.push({x,items:[point]});
  }
  const selected = new Set(selection);
  const focused = points.filter(p => selected.has(p.id));
  const rows = focused.length ? focused : groups.flatMap(g => g.items);
  const ticks = Math.max(2,Math.min(9, Math.floor(width / 102), span >= 2*DAY ? Math.floor(span / DAY) : 9));
  const nowX = xAt(now);
  return <section className={styles.life} aria-label={initial ? '初始时间线' : '空间时间线'}>
    <div className={styles.tools}>
      <strong>{initial ? '初始时间线' : '空间时间线'}</strong>
      <span>{date.format(center).split(' ')[0]}</span>
      <div>{scales.map(([name, days]) => <button key={name} aria-pressed={span===days*DAY}
        onClick={() => setView({center:focused[0]?.at ?? center, span:days*DAY})}>{name}</button>)}</div>
      <button onClick={() => {setView({center:Date.now(),span});select([]);}}>回到今天</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.stage} ref={stage} aria-label="时间刻度"
      onPointerDown={e => {
        if (e.button || (e.target as Element).closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {x:e.clientX, center};
        select([]);
      }}
      onPointerMove={e => {if (drag.current) setView({span,center:drag.current.center-(e.clientX-drag.current.x)/width*span});}}
      onLostPointerCapture={() => {drag.current=null;}}>
      {Array.from({length:ticks},(_,i) => {
        const f = (i+.5)/ticks;
        return <time key={i} style={{left:f*100+'%'}}>{tick.format(left+span*f)}</time>;
      })}
      <svg width={width} height="310" aria-hidden="true">
        <polyline points={Array.from({length:Math.ceil(width/3)+1},(_,i)=>[i*3,curve(i*3)].join(',')).join(' ')}
          fill="none" stroke="currentColor" strokeWidth="2"/>
      </svg>
      {nowX >= 0 && nowX <= width && <small style={{left:nowX}}>现在</small>}
      {groups.map(({x,items},i) => {
        const first = items[0], y = curve(x), many = items.length > 1;
        return <button key={first.id} className={styles.node} data-kind={many?'group':first.diary?'diary':first.plan?.completed_at?'done':'plan'}
          aria-label={many ? items.length+' 条记录' : first.title} aria-pressed={items.some(p=>selected.has(p.id))}
          style={{left:x, top:y}} onClick={() => select(items.map(p=>p.id))}
          onDoubleClick={()=>setView({center:first.at,span:Math.max(DAY/12,span/4)})}>
          {many ? items.length : first.diary ? '✎' : first.plan?.completed_at ? '✓' : '•'}
          {gap > 34 && <span style={{width:gap-10,left:Math.max(gap/2-x,Math.min(0,width-gap/2-x)),top:i%2?24:-68}}>
            {many ? items.length+' 条记录' : first.title}
            {gap > 95 && <em>{many ? items.filter(p=>p.plan).length+' 个计划 · '+items.filter(p=>p.diary).length+' 篇日记' :
              first.diary ? first.diary.diary_date : elapsed(first.plan!,now)}</em>}
          </span>}
        </button>;
      })}
    </div>
    <div className={styles.tools}>
      {(initial ? ['全部','成长空间','日记','未排期'] : ['全部','未排期']).map(name=>
        <button key={name} aria-pressed={filter===name} onClick={()=>{setFilter(name);select([]);}}>{name}</button>)}
      {selection.length>0 && <button onClick={()=>select([])}>取消聚焦</button>}
      <span>{rows.length} 条 · 滚轮缩放，拖动平移</span>
    </div>
    {!rows.length && <p>当前范围暂无记录。{points.length>0 && <button onClick={()=>{select([]);setView({span,center:points[0].at});}}>定位最近记录</button>}</p>}
    <ol className={styles.rows} aria-label="计划时间线">
      {rows.map(({id,plan,diary,title,at}) => <li key={id}>
        {plan ? <>
          <button disabled={busy} onClick={()=>toggle(plan)} aria-label={plan.completed_at?'重新打开':'标记完成'}>{plan.completed_at?'✓':'○'}</button>
          <div><button disabled={busy} onClick={()=>edit(plan)}>{title}</button>
            <small>{plan.workspace_id?'成长空间 · ':''}{scope(plan)}</small>
            <small>记录于 {date.format(at)}{plan.completed_at && ' → 完成于 '+date.format(Date.parse(plan.completed_at))}</small></div>
          <span>{elapsed(plan,now)}</span>
        </> : <>✎ <Link href={'/workspace/journal?diary='+id}>{title}</Link><span>{diary?.diary_date} · 日记</span></>}
      </li>)}
    </ol>
  </section>;
}
