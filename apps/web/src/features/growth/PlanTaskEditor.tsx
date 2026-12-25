'use client';

import { requestId } from '@/lib/request-id';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import type { PlanChildWrite, PlanCreate, PlanEntry, PlanPatch } from '@/lib/v1-types';

type Period = 'day' | 'week' | 'month' | 'year';
type Source = Period | 'unscheduled';
type Dates = Pick<PlanEntry, 'start_date' | 'end_date' | 'deadline'>;
type ScheduleOption = { value: Period; label: string; range: [string, string] };
type Draft = {
  id: string;
  parentId: string | null;
  plan: PlanEntry | null;
  fields: Dates & { title: string; description: string; status: PlanEntry['status'] };
};
type Drafts = Record<string, Draft>;

const NO_DATES: Dates = { start_date: null, end_date: null, deadline: null };
const STATUS_LABELS = { pending: '待执行', in_progress: '进行中', completed: '已完成', cancelled: '已取消' };

function bounds(dates: Dates) {
  return [
    dates.start_date ?? dates.end_date ?? dates.deadline,
    dates.end_date ?? dates.start_date ?? dates.deadline,
  ] as const;
}

function scheduleLabel(dates: Dates, options: ScheduleOption[]) {
  const [start, end] = bounds(dates);
  if (!start) return '待安排';
  const preset = options.find(({ range }) => range[0] === start && range[1] === end);
  return preset?.label ?? (start === end ? start : `${start} — ${end}`);
}

function makeDraft(plan: PlanEntry | null, dates: Dates = NO_DATES, parentId: string | null = null): Draft {
  const { start_date, end_date, deadline } = plan ?? dates;
  return {
    id: plan?.id ?? requestId(),
    parentId: plan?.parent_plan_id ?? parentId,
    plan,
    fields: { title: plan?.title ?? '', description: plan?.description ?? '',
      status: plan?.status ?? 'pending', start_date, end_date, deadline },
  };
}

function childDrafts(drafts: Drafts, parentId: string) {
  return Object.values(drafts).filter((draft) => !draft.plan && draft.parentId === parentId);
}

function writeBranch(node: Draft, drafts: Drafts): PlanChildWrite {
  const { title, description, start_date, end_date } = node.fields;
  if (!title.trim()) throw new Error('请填写所有子计划的名称。');
  if (start_date && end_date && start_date > end_date) {
    throw new Error(`${title}的开始日期不能晚于结束日期。`);
  }
  return {
    ...node.fields, title: title.trim(), description: description.trim() || null,
    children: childDrafts(drafts, node.id).map((child) => writeBranch(child, drafts)),
  };
}

function useSavedChildren(parentId: string | undefined, revision: number) {
  const [result, setResult] = useState<{ id: string; revision: number; items: PlanEntry[]; error?: string }>();
  useEffect(() => {
    if (!parentId) return;
    const controller = new AbortController();
    async function load(id: string) {
      const items: PlanEntry[] = [];
      const query = new URLSearchParams({ parent_plan_id: id, limit: '100' });
      do {
        const { data } = await v1Fetch<{ items: PlanEntry[]; next_cursor: string | null }>(
          `/plans?${query}`, { signal: controller.signal },
        );
        items.push(...data.items);
        if (!data.next_cursor) break;
        query.set('cursor', data.next_cursor);
      } while (!controller.signal.aborted);
      if (!controller.signal.aborted) setResult({ id, revision, items });
    }
    void load(parentId).catch((reason: Error) => {
      if (!controller.signal.aborted) setResult({ id: parentId, revision, items: [], error: reason.message });
    });
    return () => controller.abort();
  }, [parentId, revision]);
  return result?.id === parentId && result?.revision === revision ? result : undefined;
}

function ChildRows({ drafts, parentId, savedId, revision, options, open }: {
  drafts: Drafts; parentId: string; savedId?: string; revision: number;
  options: ScheduleOption[]; open: (...nodes: Draft[]) => void;
}) {
  const saved = useSavedChildren(savedId, revision);
  const children = [
    ...(saved?.items ?? []).map((plan) => drafts[plan.id] ?? makeDraft(plan)),
    ...childDrafts(drafts, parentId),
  ];
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  return <>
    {savedId && !saved && <p className="web-task-muted" role="status">正在读取子计划…</p>}
    {saved?.error && <p role="alert">{saved.error}</p>}
    {children.length > 0 && <ul className="web-task-children">
      {children.map((child) => {
        const isExpanded = expanded.has(child.id);
        const canExpand = child.plan || childDrafts(drafts, child.id).length > 0;
        return <li key={child.id}>
          <div className="web-task-child-row">
            <span className="web-task-child-status" aria-label={STATUS_LABELS[child.fields.status]}>
              {child.fields.status === 'completed' ? '✓' : '□'}
            </span>
            <button type="button" onClick={() => open(child)}>{child.fields.title || '未命名子计划'}</button>
            <small>{scheduleLabel(child.fields, options)}</small>
            {canExpand && <button type="button" aria-expanded={isExpanded}
              aria-label={`${isExpanded ? '收起' : '展开'}${child.fields.title}的子计划`}
              onClick={() => setExpanded((current) => {
                const next = new Set(current);
                if (next.has(child.id)) next.delete(child.id);
                else next.add(child.id);
                return next;
              })}>{isExpanded ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}</button>}
          </div>
          {isExpanded && <div className="web-task-child-branch">
            <ChildRows drafts={drafts} parentId={child.id} savedId={child.plan?.id} revision={revision}
              options={options} open={(...nodes) => open(child, ...nodes)}/>
          </div>}
        </li>;
      })}
    </ul>}
    {!children.length && !saved?.error && (!savedId || saved) &&
      <span className="web-task-muted">暂无子计划</span>}
  </>;
}

export function PlanTaskEditor({ plan, source, initialRange, scheduleOptions, onClose, onChange }: {
  plan: PlanEntry | null; source: Source; initialRange: [string, string] | null;
  scheduleOptions: ScheduleOption[]; onClose: () => void; onChange: (message: string) => void;
}) {
  const [root] = useState(() => makeDraft(plan, initialRange ? {
    start_date: initialRange[0], end_date: initialRange[1], deadline: null,
  } : NO_DATES));
  const [drafts, setDrafts] = useState<Drafts>({ [root.id]: root });
  const [path, setPath] = useState([root.id]);
  const [custom, setCustom] = useState(false);
  const [adding, setAdding] = useState(false);
  const [childTitle, setChildTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [revision, setRevision] = useState(0);
  const [parentResult, setParentResult] = useState<PlanEntry | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const requestKey = useRef<string | null>(null);
  const node = drafts[path[path.length - 1]];
  const parent = node.parentId ? drafts[node.parentId] : undefined;
  const storedParent = parentResult?.id === node.parentId ? parentResult : null;
  const parentDates = parent?.fields ?? storedParent;
  const [start, end] = bounds(node.fields);
  const [parentStart, parentEnd] = bounds(parentDates ?? NO_DATES);
  const outside = parentStart && parentEnd && start && end && (start < parentStart || end > parentEnd);
  const schedule = scheduleOptions.find(({ range }) => range[0] === start && range[1] === end);
  const currentSchedule = custom ? 'custom' : schedule?.value ?? (start ? 'range' : 'unscheduled');

  useEffect(() => {
    const popup = dialog.current!;
    const trigger = document.activeElement;
    popup.showModal();
    return () => {
      popup.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    titleInput.current?.focus();
    if (dialog.current) dialog.current.scrollTop = 0;
  }, [node.id]);

  useEffect(() => {
    if (!node.parentId || parent) return;
    const controller = new AbortController();
    v1Fetch<PlanEntry>(`/plans/${node.parentId}`, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setParentResult(data); })
      .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [node.parentId, parent]);

  function update(fields: Partial<Draft['fields']>) {
    requestKey.current = null;
    setDrafts((current) => ({ ...current, [node.id]: {
      ...node, fields: { ...node.fields, ...fields },
    } }));
  }

  function resetPanel() {
    setError('');
    setAdding(false);
    setChildTitle('');
    setCustom(false);
    setConfirmDelete(false);
  }

  function back() {
    if (path.length === 1) onClose();
    else {
      resetPanel();
      setPath((current) => current.slice(0, -1));
    }
  }

  function open(...nodes: Draft[]) {
    resetPanel();
    setDrafts((current) => ({
      ...Object.fromEntries(nodes.map((child) => [child.id, child])),
      ...current,
    }));
    setPath((current) => [...current, ...nodes.map((child) => child.id)]);
  }

  function addChild() {
    if (!childTitle.trim()) return;
    const child = makeDraft(null, { start_date: start, end_date: end, deadline: null }, node.id);
    child.fields.title = childTitle.trim();
    requestKey.current = null;
    setDrafts((current) => ({ ...current, [child.id]: child }));
    setAdding(false);
    setChildTitle('');
  }

  async function write(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const branch = writeBranch(node, drafts);
      if (!node.plan && path.length > 1) { back(); return; }
      const { data: { csrf_token } } = await webAuth.csrf();
      if (node.plan) {
        const body: PlanPatch = branch;
        const { data } = await v1Fetch<PlanEntry>(`/plans/${node.id}`, {
          method: 'PATCH', body, csrfToken: csrf_token, ifMatch: `"${node.plan.revision}"`,
        });
        setDrafts((current) => {
          const next = { ...current, [node.id]: makeDraft(data) };
          for (const child of childDrafts(current, node.id)) delete next[child.id];
          return next;
        });
        setRevision((count) => count + 1);
      } else {
        const body: PlanCreate = { ...branch, creation_source: source };
        requestKey.current ??= requestId();
        await v1Fetch<PlanEntry>('/plans', {
          method: 'POST', body, csrfToken: csrf_token, idempotencyKey: requestKey.current,
        });
      }
      onChange(node.plan ? '计划已更新' : '计划已创建');
      back();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法保存，请重试。');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!node.plan || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/plans/${node.id}`, {
        method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${node.plan.revision}"`,
      });
      setRevision((count) => count + 1);
      onChange('计划已删除');
      back();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法删除，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="web-task-dialog" aria-labelledby="task-editor-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) back(); }}>
    <form onSubmit={write}>
      <header className="web-task-header">
        {path.length > 1 && <button type="button" aria-label="返回上一级" disabled={busy} onClick={back}>
          <ChevronLeft size={20}/>
        </button>}
        <h2 id="task-editor-title">{node.plan || node.parentId ? '编辑任务' : '新建任务'}</h2>
        <button type="button" aria-label="关闭" disabled={busy} onClick={onClose}><X size={20}/></button>
      </header>
      <fieldset disabled={busy} className="web-task-fields">
        <input ref={titleInput} aria-label="任务名称" placeholder="输入任务名称" required maxLength={200}
          value={node.fields.title} onChange={(event) => update({ title: event.target.value })}/>
        <textarea aria-label="任务描述" placeholder="添加描述（选填）" rows={node.fields.description ? 3 : 2}
          maxLength={20_000} value={node.fields.description} onChange={(event) => update({ description: event.target.value })}/>
        <section className="web-task-schedule" aria-label="时间安排">
          <div className="web-task-section-heading">
            <h3><CalendarDays size={19}/>时间安排</h3>
            <select aria-label="时间安排" value={currentSchedule} onChange={(event) => {
              const value = event.target.value;
              const option = scheduleOptions.find((item) => item.value === value);
              setCustom(value === 'custom');
              if (option) update({ start_date: option.range[0], end_date: option.range[1], deadline: null });
              if (value === 'unscheduled') update(NO_DATES);
            }}>
              {currentSchedule === 'range' && <option value="range">{scheduleLabel(node.fields, scheduleOptions)}</option>}
              {scheduleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              <option value="unscheduled">待安排</option>
              <option value="custom">自定义日期</option>
            </select>
          </div>
          {!custom && !node.plan && <p className="web-task-muted">
            {node.parentId ? '默认继承父计划的时间，可修改。' : '默认使用当前任务池的日期，可修改。'}
          </p>}
          {custom && <div className="web-task-dates">
            <label>开始日期<input type="date" value={node.fields.start_date ?? node.fields.deadline ?? ''}
              onChange={(event) => update({ start_date: event.target.value || null, deadline: null })}/></label>
            <label>结束日期<input type="date" value={node.fields.end_date ?? ''}
              onChange={(event) => update({
                end_date: event.target.value || null, start_date: node.fields.start_date ?? node.fields.deadline, deadline: null,
              })}/></label>
          </div>}
          {outside && <p className="web-task-warning">当前安排超出父计划的时间范围。可直接保存，保留当前安排。
            {(parent || storedParent) && <button type="button" onClick={() => {
              if (path[path.length - 2] === node.parentId) back();
              else open(parent ?? makeDraft(storedParent));
            }}>调整父计划</button>}
          </p>}
        </section>
        <section className="web-task-subplans" aria-label="子计划">
          <h3>子计划</h3>
          <ChildRows key={node.id} drafts={drafts} parentId={node.id} savedId={node.plan?.id}
            revision={revision} options={scheduleOptions} open={open}/>
          {adding ? <div className="web-task-add-child">
            <input aria-label="子计划名称" placeholder="输入子计划名称" maxLength={200} value={childTitle}
              ref={(input) => input?.focus()} onChange={(event) => setChildTitle(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addChild(); } }}/>
            <button type="button" disabled={!childTitle.trim()} onClick={addChild}>添加</button>
            <button type="button" onClick={() => { setAdding(false); setChildTitle(''); }}>取消</button>
          </div> : <button className="web-task-add-button" type="button" onClick={() => setAdding(true)}>
            <Plus size={17}/>添加子计划
          </button>}
        </section>
        {node.plan && <label className="web-task-state">状态
          <select value={node.fields.status} onChange={(event) =>
            update({ status: event.target.value as PlanEntry['status'] })}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
      </fieldset>
      {error && <p className="web-task-warning" role="alert">{error}</p>}
      {confirmDelete && <p className="web-task-warning">确定删除此任务？
        <button type="button" disabled={busy} onClick={() => void remove()}>确认删除</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消删除</button>
      </p>}
      <footer className="web-task-footer">
        {node.plan && <div className="web-task-extra">
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>删除任务</button>
          {!busy && <Link href={`/workspace/plans/${node.id}`}>进阶设置</Link>}
        </div>}
        <button type="button" disabled={busy} onClick={back}>{path.length > 1 ? '返回' : '取消'}</button>
        <button className="web-task-primary" disabled={busy}>
          {node.plan ? '保存修改' : path.length > 1 ? '完成编辑' : '创建任务'}
        </button>
      </footer>
    </form>
  </dialog>;
}
