'use client';

import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import { PlanTaskEditor } from './PlanTaskEditor';
import type {
  PlanCreate, PlanEntry, PlanRelationEntry, PlanTreeItem,
} from '@/lib/v1-types';

type View = 'day' | 'week' | 'month' | 'year' | 'timeline' | 'list' | 'unscheduled';
type PlanPage = { items: PlanEntry[]; next_cursor: string | null };
type RelationType = 'depends_on' | 'related';

const STATUS_LABEL: Record<PlanEntry['status'], string> = {
  pending: '待执行', in_progress: '进行中', completed: '已完成', cancelled: '已取消',
};
const PRIORITY_LABEL: Record<PlanEntry['priority'], string> = {
  low: '低', normal: '普通', high: '高',
};
const isTreeView = (view: View) => view !== 'list' && view !== 'unscheduled';
const PERIOD_LABEL = { day: '今日', week: '本周', month: '本月', year: '本年' } as const;

function todayIn(timezone: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monthStart(value: string): string {
  return `${value.slice(0, 7)}-01`;
}

function monthShift(value: string, months: number): string {
  const date = new Date(`${monthStart(value)}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

function monthEnd(value: string): string {
  return shiftDate(monthShift(monthStart(value), 1), -1);
}

function rangeFor(view: View, anchor: string, timelineMonths: number): [string, string] | null {
  if (view === 'list' || view === 'unscheduled') return null;
  if (view === 'timeline') {
    const start = monthShift(monthStart(anchor), -1);
    const end = monthEnd(monthShift(start, timelineMonths - 1));
    return [start, end];
  }
  if (view === 'day') return [anchor, anchor];
  if (view === 'year') return [`${anchor.slice(0, 4)}-01-01`, `${anchor.slice(0, 4)}-12-31`];
  if (view === 'week') {
    const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay();
    const start = shiftDate(anchor, -((weekday + 6) % 7));
    return [start, shiftDate(start, 6)];
  }
  return [monthStart(anchor), monthEnd(anchor)];
}

function effectiveStart(plan: PlanEntry): string | null {
  return plan.start_date ?? plan.end_date ?? plan.deadline;
}

function effectiveEnd(plan: PlanEntry): string | null {
  return plan.end_date ?? plan.start_date ?? plan.deadline;
}

function flattenTree(items: PlanTreeItem[], depth = 0): { item: PlanTreeItem; depth: number }[] {
  return items.flatMap((item) => [
    { item, depth },
    ...flattenTree(item.children ?? [], depth + 1),
  ]);
}

function plansPath(filters: URLSearchParams, cursor?: string): `/${string}` {
  const query = new URLSearchParams(filters);
  if (cursor) query.set('cursor', cursor);
  return `/plans?${query}`;
}

function planBody(form: FormData, includeStatus: boolean): PlanCreate {
  const estimated = String(form.get('estimated_minutes') ?? '').trim();
  return {
    title: String(form.get('title')),
    description: String(form.get('description') ?? '').trim() || null,
    parent_plan_id: String(form.get('parent_plan_id') ?? '') || null,
    start_date: String(form.get('start') ?? '') || null,
    end_date: String(form.get('end') ?? '') || null,
    deadline: String(form.get('deadline') ?? '') || null,
    estimated_minutes: estimated ? Number(estimated) : null,
    expected_outcome: String(form.get('expected_outcome') ?? '').trim() || null,
    priority: String(form.get('priority') ?? 'normal') as PlanEntry['priority'],
    ...(includeStatus ? { status: String(form.get('status') ?? 'pending') as PlanEntry['status'] } : {}),
  };
}

export function WebPlans({ workspaceId, view, timezone = 'Asia/Shanghai', focusPlanId, homeViews }: {
  workspaceId?: string; view: View; timezone?: string; focusPlanId?: string | null; homeViews?: ReactNode;
}) {
  const [anchor, setAnchor] = useState(() => todayIn(timezone));
  const [timelineMonths, setTimelineMonths] = useState(3);
  const [tree, setTree] = useState<PlanTreeItem[]>([]);
  const [plans, setPlans] = useState<PlanEntry[]>([]);
  const [catalog, setCatalog] = useState<PlanEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<PlanEntry | null>(null);
  const [relations, setRelations] = useState<PlanRelationEntry[]>([]);
  const [relationsCatalog, setRelationsCatalog] = useState<PlanRelationEntry[]>([]);
  const [relationTarget, setRelationTarget] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);
  const key = useRef<string | null>(null);
  const focusedOnce = useRef<string | null>(null);
  const range = rangeFor(view, anchor, timelineMonths);
  const [rangeStart, rangeEnd] = range ?? [];
  const isHome = !!homeViews;
  const filters = useMemo(() => {
    const query = new URLSearchParams();
    if (workspaceId) query.set('workspace_id', workspaceId);
    if (rangeStart && rangeEnd) { query.set('date_from', rangeStart); query.set('date_to', rangeEnd); }
    if (view === 'unscheduled') query.set('unscheduled', 'true');
    if (isHome && view === 'day') query.set('single_day', 'true');
    return query;
  }, [workspaceId, rangeStart, rangeEnd, view, isHome]);
  const filterKey = filters.toString();

  useEffect(() => {
    setAnchor(todayIn(timezone));
  }, [view, timezone]);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false);
    const load = async () => {
      if (isTreeView(view)) {
        const { data } = await v1Fetch<PlanTreeItem[]>(`/plans/tree?${filterKey}`, {
          signal: controller.signal,
        });
        setTree(data);
        setPlans(flattenTree(data).map(({ item }) => item.plan));
        setCursor(null);
      } else {
        const { data } = await v1Fetch<PlanPage>(plansPath(filters), { signal: controller.signal });
        setTree([]);
        setPlans(data.items);
        setCursor(data.next_cursor);
      }
      setReady(true);
    };
    load().catch((reason) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '计划读取失败。');
    });
    return () => controller.abort();
  }, [filterKey, filters, reload, view]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ limit: '100' });
    if (workspaceId) query.set('workspace_id', workspaceId);
    v1Fetch<PlanPage>(`/plans?${query}`, { signal: controller.signal }).then(({ data }) => {
      setCatalog(data.items);
    }).catch(() => { /* the main list owns the visible error */ });
    return () => controller.abort();
  }, [workspaceId, reload]);

  useEffect(() => {
    if (!focusPlanId || focusedOnce.current === focusPlanId) return;
    const controller = new AbortController();
    v1Fetch<PlanEntry>(`/plans/${encodeURIComponent(focusPlanId)}`, { signal: controller.signal }).then(({ data }) => {
      focusedOnce.current = focusPlanId;
      setCreating(false);
      setConfirmDelete(false);
      setEditing(data);
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [focusPlanId]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ limit: '100' });
    if (workspaceId) query.set('workspace_id', workspaceId);
    v1Fetch<{ items: PlanRelationEntry[]; next_cursor: string | null }>(`/plan-relations?${query}`, {
      signal: controller.signal,
    }).then(({ data }) => setRelationsCatalog(data.items))
      .catch(() => setRelationsCatalog([]));
    return () => controller.abort();
  }, [workspaceId, reload]);

  useEffect(() => {
    if (!editing || isHome) { setRelations([]); return; }
    const controller = new AbortController();
    v1Fetch<PlanRelationEntry[]>(`/plans/${editing.id}/relations`, { signal: controller.signal })
      .then(({ data }) => setRelations(data))
      .catch(() => setRelations([]));
    return () => controller.abort();
  }, [editing?.id, editing?.revision, reload, isHome]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法完成，请重试。'); }
    finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = planBody(new FormData(event.currentTarget), !!editing);
    void run(async () => {
      key.current ??= crypto.randomUUID();
      const { data: { csrf_token } } = await webAuth.csrf();
      if (editing) {
        await v1Fetch<PlanEntry>(`/plans/${editing.id}`, {
          method: 'PATCH', body, csrfToken: csrf_token, ifMatch: `"${editing.revision}"`,
        });
      } else {
        await v1Fetch<PlanEntry>('/plans', {
          method: 'POST', body: { ...body, ...(workspaceId ? { workspace_id: workspaceId } : {}) },
          csrfToken: csrf_token, idempotencyKey: key.current,
        });
      }
      setReload((count) => count + 1);
      setCreating(false);
      setEditing(null);
      key.current = null;
      setNotice(editing ? '计划已更新' : '计划已创建');
    });
  }

  function changeStatus(plan: PlanEntry, status: PlanEntry['status']) {
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<PlanEntry>(`/plans/${plan.id}`, {
        method: 'PATCH', body: { status }, csrfToken: csrf_token, ifMatch: `"${plan.revision}"`,
      });
      setEditing((current) => current?.id === plan.id ? data : current);
      setReload((count) => count + 1);
      setNotice('计划状态已更新');
    });
  }

  function remove() {
    if (!editing) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/plans/${editing.id}`, {
        method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${editing.revision}"`,
      });
      setEditing(null);
      setConfirmDelete(false);
      setReload((count) => count + 1);
      setNotice('计划已删除');
    });
  }

  function addRelation(type: RelationType) {
    if (!editing || !relationTarget) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<PlanRelationEntry>('/plan-relations', {
        method: 'POST', csrfToken: csrf_token,
        body: { source_plan_id: editing.id, target_plan_id: relationTarget, relation_type: type },
      });
      setRelationTarget('');
      setReload((count) => count + 1);
      setNotice(type === 'depends_on' ? '前置依赖已添加' : '普通关联已添加');
    });
  }

  function removeRelation(relation: PlanRelationEntry) {
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/plan-relations/${relation.id}`, {
        method: 'DELETE', csrfToken: csrf_token,
      });
      setReload((count) => count + 1);
      setNotice('关系已删除');
    });
  }

  function moveAnchor(direction: -1 | 1) {
    if (view === 'day') setAnchor((value) => shiftDate(value, direction));
    else if (view === 'week') setAnchor((value) => shiftDate(value, direction * 7));
    else if (view === 'month') setAnchor((value) => shiftDate(monthStart(value), direction > 0 ? 32 : -1));
    else if (view === 'year') setAnchor((value) => monthShift(value, direction * 12));
    else if (view === 'timeline') setAnchor((value) => monthShift(value, direction * timelineMonths));
  }

  const catalogById = new Map(catalog.map((plan) => [plan.id, plan]));
  const depRelations = relationsCatalog.filter((relation) =>
    relation.relation_type === 'depends_on'
    && catalogById.has(relation.source_plan_id) && catalogById.has(relation.target_plan_id));
  const prereqsOf = new Map<string, string[]>();
  const dependentsOf = new Map<string, string[]>();
  for (const relation of depRelations) {
    prereqsOf.set(relation.source_plan_id, [
      ...(prereqsOf.get(relation.source_plan_id) ?? []), relation.target_plan_id,
    ]);
    dependentsOf.set(relation.target_plan_id, [
      ...(dependentsOf.get(relation.target_plan_id) ?? []), relation.source_plan_id,
    ]);
  }
  const isBlocked = (plan: PlanEntry) => (prereqsOf.get(plan.id) ?? []).some((id) => {
    const status = catalogById.get(id)?.status;
    return status === 'pending' || status === 'in_progress';
  });
  const today = todayIn(timezone);
  const overdueIds = catalog
    .filter((plan) => plan.status !== 'completed' && plan.status !== 'cancelled'
      && effectiveEnd(plan) !== null && effectiveEnd(plan)! < today)
    .map((plan) => plan.id);
  const impacted = new Set<string>();
  const impactQueue = [...overdueIds];
  while (impactQueue.length) {
    const current = impactQueue.pop()!;
    for (const dependent of dependentsOf.get(current) ?? []) {
      if (!impacted.has(dependent)) {
        impacted.add(dependent);
        impactQueue.push(dependent);
      }
    }
  }
  const graphPlans = catalog.filter((plan) => (prereqsOf.get(plan.id)?.length ?? 0)
    + (dependentsOf.get(plan.id)?.length ?? 0) > 0);
  const depthCache = new Map<string, number>();
  let maxDepth = 0;
  function depthOf(planId: string, seen = new Set<string>()): number {
    const cachedDepth = depthCache.get(planId);
    if (cachedDepth !== undefined) return cachedDepth;
    if (seen.has(planId)) return 0;
    const nextSeen = new Set(seen).add(planId);
    const prereqs = prereqsOf.get(planId) ?? [];
    const depth = prereqs.length
      ? 1 + Math.max(...prereqs.map((id) => depthOf(id, nextSeen)))
      : 0;
    depthCache.set(planId, depth);
    maxDepth = Math.max(maxDepth, depth);
    return depth;
  }
  const graphColumns = new Map<number, PlanEntry[]>();
  for (const plan of graphPlans) {
    const depth = depthOf(plan.id);
    graphColumns.set(depth, [...(graphColumns.get(depth) ?? []), plan]);
  }
  for (const plans of graphColumns.values()) plans.sort((a, b) => a.title.localeCompare(b.title));
  const graphBoxWidth = 150;
  const graphBoxHeight = 34;
  const graphColWidth = 190;
  const graphRowGap = 52;
  const graphPad = 16;
  const graphRows = Math.max(1, ...[...graphColumns.values()].map((plans) => plans.length));
  const graphWidth = (maxDepth + 1) * graphColWidth + graphPad * 2;
  const graphHeight = graphRows * graphRowGap + graphPad;
  const graphPositions = new Map<string, { x: number; y: number }>();
  for (const [depth, plans] of graphColumns) {
    plans.forEach((plan, index) => graphPositions.set(plan.id, {
      x: graphPad + depth * graphColWidth,
      y: graphPad + index * graphRowGap,
    }));
  }

  const visible = view === 'timeline'
    ? plans.filter((plan) => !!(effectiveStart(plan) || effectiveEnd(plan)))
    : plans;

  const form = !homeViews && (editing || creating) ? <form key={editing?.id ?? 'new'}
    onSubmit={save} onChange={() => { key.current = null; }}>
    <label>计划标题<input name="title" required maxLength={200} disabled={busy}
      defaultValue={editing?.title}/></label>
    <label>开始日期<input name="start" type="date" disabled={busy} defaultValue={editing?.start_date ?? ''}/></label>
    <label>结束日期<input name="end" type="date" disabled={busy} defaultValue={editing?.end_date ?? ''}/></label>
    <label>截止日期<input name="deadline" type="date" disabled={busy} defaultValue={editing?.deadline ?? ''}/></label>
    <label>优先级<select name="priority" disabled={busy} defaultValue={editing?.priority ?? 'normal'}>
      {Object.entries(PRIORITY_LABEL).map(([value, label]) =>
        <option key={value} value={value}>{label}</option>)}
    </select></label>
    {editing && <label>状态<select name="status" disabled={busy} defaultValue={editing.status}>
      {Object.entries(STATUS_LABEL).map(([value, label]) =>
        <option key={value} value={value}>{label}</option>)}
    </select></label>}
    <label>上级计划<select name="parent_plan_id" disabled={busy} defaultValue={editing?.parent_plan_id ?? ''}>
      <option value="">无（独立计划）</option>
      {catalog.filter((plan) => plan.id !== editing?.id && (!workspaceId || plan.workspace_id === workspaceId))
        .filter((plan) => !editing || plan.workspace_id === editing.workspace_id)
        .map((plan) => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
    </select></label>
    <label>预计用时（分钟）<input name="estimated_minutes" type="number" min={0} disabled={busy}
      defaultValue={editing?.estimated_minutes ?? ''}/></label>
    <label>预期成果<textarea name="expected_outcome" rows={2} disabled={busy}
      defaultValue={editing?.expected_outcome ?? ''}/></label>
    <label>详细描述<textarea name="description" rows={3} disabled={busy}
      defaultValue={editing?.description ?? ''}/></label>
    <div><button disabled={busy}>保存计划</button>
      {editing && <><button type="button" disabled={busy} onClick={() => {
        setEditing(null); setConfirmDelete(false);
      }}>取消编辑</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>删除计划</button></>}
    </div>
    {confirmDelete && <p>确定删除这条计划？ <button type="button" disabled={busy} onClick={remove}>确认删除</button>
      <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消</button></p>}
    {editing && <fieldset className="web-plan-relations">
      <legend>计划关系</legend>
      {relations.length > 0 && <ul aria-label="计划关系">
        {relations.map((relation) => {
          const outgoing = relation.source_plan_id === editing.id;
          const other = catalogById.get(outgoing ? relation.target_plan_id : relation.source_plan_id);
          const direction = relation.relation_type === 'depends_on'
            ? (outgoing ? '前置' : '被依赖')
            : '关联';
          return <li key={relation.id}>
            <span>{direction}：{other?.title ?? relation.target_plan_id}</span>
            {other && <span className="web-plan-status">{STATUS_LABEL[other.status]}</span>}
            <button type="button" disabled={busy} onClick={() => removeRelation(relation)}>移除关系</button>
          </li>;
        })}
      </ul>}
      <label>关联计划<select aria-label="关联计划" value={relationTarget} disabled={busy}
        onChange={(event) => setRelationTarget(event.target.value)}>
        <option value="">选择计划</option>
        {catalog.filter((plan) => plan.id !== editing.id).map((plan) =>
          <option key={plan.id} value={plan.id}>{plan.title}</option>)}
      </select></label>
      <button type="button" disabled={busy || !relationTarget} onClick={() => addRelation('depends_on')}>添加前置</button>
      <button type="button" disabled={busy || !relationTarget} onClick={() => addRelation('related')}>添加关联</button>
    </fieldset>}
  </form> : null;

  const createButton = view !== 'timeline' && <button type="button" disabled={busy}
    className="web-plan-create" aria-label={creating ? '取消创建' : homeViews ? '新建任务' : '新建计划'} onClick={() => {
      setError(''); setNotice('');
      setEditing(null); setConfirmDelete(false); setCreating(!creating);
    }}>
    {homeViews ? (creating ? <X size={22}/> : <Plus size={22}/>) : (creating ? '取消创建' : '新建计划')}
  </button>;
  const sectionTitle = { day: '每日计划', week: '每周计划', month: '每月计划', year: '年度计划', timeline: '总体时间线', unscheduled: '待安排任务', list: '计划' }[view];
  const scheduleOptions = (['day', 'week', 'month', 'year'] as const).map((period) => ({
    value: period,
    label: PERIOD_LABEL[period],
    range: rangeFor(period, today, 3)!,
  }));

  return <section className="web-workspace-module web-journal">
    <div className="web-plan-heading">
      <h1>{homeViews ? '我的计划' : view === 'timeline' ? '时间线' : '计划'}</h1>
      {homeViews && createButton}
    </div>
    {homeViews}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {range && <>
      {!homeViews && <p>{range[0]} — {range[1]}</p>}
      {isTreeView(view) &&
        <div className="web-plan-nav">
          <button aria-label="上一段" disabled={busy} onClick={() => moveAnchor(-1)}>{homeViews ? <ChevronLeft/> : '上一段'}</button>
          {homeViews && <span className="web-plan-period">{view === 'day' && anchor === todayIn(timezone)
            ? '今日' : view === 'year' ? `${anchor.slice(0, 4)} 年` : range[0] === range[1] ? range[0] : `${range[0]} — ${range[1]}`}</span>}
          <button aria-label="下一段" disabled={busy} onClick={() => moveAnchor(1)}>{homeViews ? <ChevronRight/> : '下一段'}</button>
          <button aria-label="回到今天" disabled={busy} onClick={() => setAnchor(todayIn(timezone))}>{homeViews ? '返回当前' : '回到今天'}</button>
          {view === 'timeline' && <span className="web-plan-scale" aria-label="时间尺度">
            {[3, 6, 12].map((months) => <button key={months} aria-pressed={timelineMonths === months}
              disabled={busy} onClick={() => setTimelineMonths(months)}>
              {months === 12 ? '1 年' : `${months} 个月`}
            </button>)}
          </span>}
        </div>}
    </>}
    {!homeViews && createButton}
    {form}
    {homeViews && (creating || editing) && view !== 'timeline' && view !== 'list' &&
      <PlanTaskEditor key={editing?.id ?? 'new'} plan={editing} source={view} initialRange={range}
        scheduleOptions={scheduleOptions} onClose={() => { setCreating(false); setEditing(null); }}
        onChange={(message) => {
          setReload((count) => count + 1);
          setNotice(message);
        }}/>}
    {homeViews && view !== 'timeline' && <h2 className="web-plan-section-title">{sectionTitle}</h2>}
    {ready && !visible.length && <p>暂无计划</p>}
    {!ready && !error && <p role="status">正在读取计划…</p>}
    {view === 'timeline' && range && <div className="web-timeline-axis" aria-label="时间刻度">
      {[0, 1, 2, 3, 4].map((tick) => {
        const start = Date.parse(`${range[0]}T00:00:00Z`);
        const days = Math.round((Date.parse(`${range[1]}T00:00:00Z`) - start) / 86_400_000);
        return <time key={tick}>{shiftDate(range[0], Math.round(days * tick / 4))}</time>;
      })}
    </div>}
    {view === 'timeline'
      ? <ol className="web-plan-timeline" aria-label="计划时间线">
        {flattenTree(tree).map(({ item, depth }, index) => {
          const plan = item.plan;
          const start = effectiveStart(plan);
          const end = effectiveEnd(plan);
          if (!start || !end || !range) return null;
          const startMs = Date.parse(`${range[0]}T00:00:00Z`);
          const endMs = Date.parse(`${range[1]}T00:00:00Z`);
          const totalDays = Math.max(1, (endMs - startMs) / 86_400_000 + 1);
          const barStart = Math.max(Date.parse(`${start}T00:00:00Z`), startMs);
          const barEnd = Math.min(Date.parse(`${end}T00:00:00Z`), endMs);
          const width = Math.max(1.5, ((barEnd - barStart) / 86_400_000 + 1) / totalDays * 100);
          return <li key={plan.id} className={`web-plan-row is-${plan.status}`}
            data-position={index % 2 === 0 ? 'above' : 'below'}>
            <svg className="web-timeline-track" aria-hidden="true" viewBox="0 0 200 56" preserveAspectRatio="none">
              <path d={index % 2 === 0 ? 'M0 28 C44 28 53 14 100 14 S156 28 200 28' : 'M0 28 C44 28 53 42 100 42 S156 28 200 28'}/>
            </svg>
            <span className="web-timeline-dot" aria-hidden="true"/>
            <div className="web-timeline-card">
            {depth > 0 && <small>子计划</small>}
            <button disabled={busy} onClick={() => {
              setCreating(false); setConfirmDelete(false); setEditing(plan); setNotice('');
            }}>{plan.title}</button>
            <span className="web-plan-status">{STATUS_LABEL[plan.status]}</span>
            {!!plan.blocked_by.length && <span className="web-plan-blocked">前置未完成</span>}
            <span className="web-plan-bar" aria-label={`${plan.title} 时间条`}
              style={{ width: `${width}%` }}/>
            <small>{start === end ? start : `${start} — ${end}`}</small>
            </div>
          </li>;
        })}
      </ol>
      : <ol className="web-plan-list" aria-label="计划列表">
        {(tree.length ? flattenTree(tree) : plans.map((plan) => ({ item: { plan, matches_filter: true, children: [] }, depth: 0 })))
          .map(({ item, depth }) => {
            const plan = item.plan;
            return <li key={plan.id} className={item.matches_filter ? undefined : 'is-context'}
              style={{ paddingLeft: depth * 18 }}>
              {homeViews && item.matches_filter && <button type="button" className="web-plan-completion" disabled={busy}
                aria-label={plan.status === 'completed' ? '重新打开' : '标记完成'}
                onClick={() => changeStatus(plan, plan.status === 'completed' ? 'pending' : 'completed')}>
                {plan.status === 'completed' && <Check size={14}/>}
              </button>}
              {homeViews && !item.matches_filter && <span aria-hidden="true" className="web-plan-completion-placeholder"/>}
              <div className="web-plan-summary">
              <button className="web-plan-title" disabled={busy} onClick={() => {
                setCreating(false); setConfirmDelete(false); setEditing(plan); setNotice('');
              }}>{plan.title}</button>
              <span className={`web-plan-status is-${plan.status}`}>{STATUS_LABEL[plan.status]}</span>
              {!homeViews && <span className="web-plan-status">{PRIORITY_LABEL[plan.priority]}</span>}
              {!item.matches_filter && <span className="web-plan-context">层级</span>}
              {homeViews && item.matches_filter && effectiveStart(plan) !== effectiveEnd(plan) &&
                <span className="web-plan-context">跨日</span>}
              {!!plan.blocked_by.length && <span className="web-plan-blocked">前置未完成</span>}
              {homeViews && plan.description && <small>{plan.description}</small>}
              </div>
              <span className="web-plan-date">{[...new Set([plan.start_date, plan.end_date].filter(Boolean))].join(' — ')
                || (plan.deadline ? `截止 ${plan.deadline}` : '未排期')}</span>
              {!homeViews && (plan.status !== 'completed'
                ? <button type="button" disabled={busy} onClick={() => changeStatus(plan, 'completed')}>标记完成</button>
                : <button type="button" disabled={busy} onClick={() => changeStatus(plan, 'pending')}>重新打开</button>)}
            </li>;
          })}
      </ol>}
    {graphPlans.length > 0 && <section className="web-plan-graph" aria-label="依赖图">
      <h2>依赖图</h2>
      <svg viewBox={`0 0 ${graphWidth} ${graphHeight}`} role="img" aria-label="计划依赖箭头">
        <defs>
          <marker id="plan-arrow" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M0 0 L9 4.5 L0 9 z" fill="#7f99aa"/>
          </marker>
        </defs>
        {depRelations.map((relation) => {
          const from = graphPositions.get(relation.target_plan_id);
          const to = graphPositions.get(relation.source_plan_id);
          if (!from || !to) return null;
          return <line key={relation.id}
            x1={from.x + graphBoxWidth} y1={from.y + graphBoxHeight / 2}
            x2={to.x - 2} y2={to.y + graphBoxHeight / 2}
            markerEnd="url(#plan-arrow)"/>;
        })}
        {[...graphPositions].map(([planId, position]) => {
          const plan = catalogById.get(planId);
          if (!plan) return null;
          const state = isBlocked(plan) ? 'is-blocked' : (prereqsOf.get(planId)?.length ? 'is-ready' : '');
          return <g key={planId}>
            <rect className={`web-plan-graph-node ${state}`} x={position.x} y={position.y}
              width={graphBoxWidth} height={graphBoxHeight} rx={8}/>
            <text x={position.x + 8} y={position.y + 21}>
              {plan.title.length > 11 ? `${plan.title.slice(0, 11)}…` : plan.title}
            </text>
          </g>;
        })}
      </svg>
      <ul aria-label="依赖推导">
        {graphPlans.filter((plan) => prereqsOf.get(plan.id)?.length).map((plan) => <li key={plan.id}>
          {plan.title}：{isBlocked(plan) ? '前置未完成' : '可并行推进'}
          {impacted.has(plan.id) ? '，受延期影响' : ''}
        </li>)}
        {overdueIds.filter((planId) => graphPlans.some((plan) => plan.id === planId)).map((planId) => {
          const plan = catalogById.get(planId);
          return plan ? <li key={`overdue-${planId}`}>{plan.title}：已延期</li> : null;
        })}
      </ul>
    </section>}
    {cursor && <button disabled={busy} onClick={() => void run(async () => {
      const { data } = await v1Fetch<PlanPage>(plansPath(filters, cursor));
      setPlans((items) => [...items, ...data.items.filter((entry) => !items.some(({ id }) => id === entry.id))]);
      setCursor(data.next_cursor);
    })}>更多计划</button>}
  </section>;
}
