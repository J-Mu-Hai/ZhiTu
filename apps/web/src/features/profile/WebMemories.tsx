'use client';

import { useContext } from 'react';
import { WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import type {
  MemoryDetail, MemoryEntry, MemoryPatch, MemorySourceEntry, MemorySourceOption, MemoryWrite,
} from '@/lib/v1-types';

type MemoryPage = { items: MemoryEntry[]; next_cursor: string | null };
type MemorySourceType = 'diary' | 'message' | 'plan' | 'workspace' | 'content' | 'manual';

const EPISTEMIC_LABEL: Record<MemoryEntry['epistemic_type'], string> = {
  fact: '事实', self_report: '自述', inference: '推断',
};
const STATUS_LABEL: Record<MemoryEntry['status'], string> = {
  active: '有效', inactive: '已停用',
};
const SOURCE_LABEL: Record<MemorySourceType, string> = {
  diary: '日记', message: '对话消息', plan: '计划', workspace: '成长空间',
  content: '画布内容', manual: '手工记录',
};

function memoryBody(form: FormData): MemoryWrite {
  const confidence = String(form.get('confidence') ?? '').trim();
  return {
    category: String(form.get('category')),
    title: String(form.get('title')),
    content: String(form.get('content')),
    epistemic_type: String(form.get('epistemic_type')) as MemoryEntry['epistemic_type'],
    importance: Number(form.get('importance')),
    confidence: confidence ? Number(confidence) : null,
    status: String(form.get('status') ?? 'active') as MemoryEntry['status'],
    valid_from: String(form.get('valid_from') ?? '') || null,
    valid_until: String(form.get('valid_until') ?? '') || null,
  };
}

export function WebMemories() {
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [epistemic, setEpistemic] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<MemoryDetail | null>(null);
  const sidebar = useContext(WorkspaceSidebarTarget);
  const [editing, setEditing] = useState<MemoryEntry | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sourceType, setSourceType] = useState<MemorySourceType>('diary');
  const [sourceOptions, setSourceOptions] = useState<MemorySourceOption[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: '50' });
    if (category) params.set('category', category);
    if (status) params.set('status', status);
    if (epistemic) params.set('epistemic_type', epistemic);
    if (query) params.set('q', query);
    v1Fetch<MemoryPage>(`/memories?${params}`, { signal: controller.signal }).then(({ data }) => {
      setMemories(data.items);
      setCursor(data.next_cursor);
      setReady(true);
    }).catch((reason) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '记忆读取失败。');
    });
    return () => controller.abort();
  }, [category, status, epistemic, query, reload]);

  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    v1Fetch<MemorySourceOption[]>(`/memory-source-options?source_type=${sourceType}`, {
      signal: controller.signal,
    }).then(({ data }) => setSourceOptions(data))
      .catch(() => setSourceOptions([]));
    return () => controller.abort();
  }, [sourceType, editing?.id, reload]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法完成，请重试。'); }
    finally { setBusy(false); }
  }

  async function open(memory: MemoryEntry) {
    setEditing(memory);
    setCreating(false);
    setConfirmDelete(false);
    setSourceId('');
    setSourceNote('');
    await run(async () => {
      const { data } = await v1Fetch<MemoryDetail>(`/memories/${memory.id}`);
      setDetail(data);
    });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = memoryBody(new FormData(event.currentTarget));
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      if (editing) {
        const { data } = await v1Fetch<MemoryEntry>(`/memories/${editing.id}`, {
          method: 'PATCH', body: body as MemoryPatch, csrfToken: csrf_token,
          ifMatch: `"${editing.revision}"`,
        });
        setEditing(data);
        setDetail((current) => current ? { ...current, memory: data } : current);
        setNotice('记忆已更新');
      } else {
        const { data } = await v1Fetch<MemoryDetail>('/memories', {
          method: 'POST', body, csrfToken: csrf_token,
        });
        setDetail(data);
        setEditing(data.memory);
        setCreating(false);
        setNotice('记忆已保存');
      }
      setReload((value) => value + 1);
    });
  }

  function toggleStatus() {
    if (!editing) return;
    const next = editing.status === 'active' ? 'inactive' : 'active';
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<MemoryEntry>(`/memories/${editing.id}`, {
        method: 'PATCH', body: { status: next }, csrfToken: csrf_token,
        ifMatch: `"${editing.revision}"`,
      });
      setEditing(data);
      setDetail((current) => current ? { ...current, memory: data } : current);
      setReload((value) => value + 1);
      setNotice(next === 'inactive' ? '记忆已停用' : '记忆已启用');
    });
  }

  function remove() {
    if (!editing) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/memories/${editing.id}`, {
        method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${editing.revision}"`,
      });
      setEditing(null);
      setDetail(null);
      setConfirmDelete(false);
      setReload((value) => value + 1);
      setNotice('记忆已删除');
    });
  }

  function addSource() {
    if (!editing) return;
    const source_id = sourceType === 'manual' ? null : sourceId;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<MemorySourceEntry>(`/memories/${editing.id}/sources`, {
        method: 'POST', csrfToken: csrf_token,
        body: { source_type: sourceType, source_id, note: sourceNote.trim() || null },
      });
      setSourceId('');
      setSourceNote('');
      const { data } = await v1Fetch<MemoryDetail>(`/memories/${editing.id}`);
      setDetail(data);
      setReload((value) => value + 1);
      setNotice('来源已关联');
    });
  }

  function removeSource(source: MemorySourceEntry) {
    if (!editing) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/memories/${editing.id}/sources/${source.id}`, {
        method: 'DELETE', csrfToken: csrf_token,
      });
      const { data } = await v1Fetch<MemoryDetail>(`/memories/${editing.id}`);
      setDetail(data);
      setReload((value) => value + 1);
      setNotice('来源关联已移除');
    });
  }

  return <section className="web-workspace-module web-journal">
    <h1>个人记忆</h1>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <WorkspaceSidebar><div className="web-diary-filters">
      <label>按类别筛选<input aria-label="按类别筛选" value={category} maxLength={60} disabled={busy}
        onChange={(event) => setCategory(event.target.value)}/></label>
      <label>按状态筛选<select aria-label="按状态筛选" value={status} disabled={busy}
        onChange={(event) => setStatus(event.target.value)}>
        <option value="">全部</option>
        <option value="active">有效</option>
        <option value="inactive">已停用</option>
      </select></label>
      <label>按类型筛选<select aria-label="按类型筛选" value={epistemic} disabled={busy}
        onChange={(event) => setEpistemic(event.target.value)}>
        <option value="">全部</option>
        <option value="fact">事实</option>
        <option value="self_report">自述</option>
        <option value="inference">推断</option>
      </select></label>
      <label>搜索记忆<input aria-label="搜索记忆" value={search} disabled={busy}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); setQuery(search.trim()); }
        }}/></label>
      <button type="button" disabled={busy} onClick={() => { sidebar?.dismiss(); setQuery(search.trim()); }}>搜索</button>
      <button type="button" disabled={busy} onClick={() => {
        sidebar?.dismiss(); setCreating(!creating); setEditing(null); setDetail(null); setConfirmDelete(false);
      }}>{creating ? '取消新建' : '新建记忆'}</button>
    </div></WorkspaceSidebar>
    {ready && !memories.length && <p>暂无记忆</p>}
    {!ready && !error && <p role="status">正在读取记忆…</p>}
    <ul aria-label="记忆列表">
      {memories.map((memory) => <li key={memory.id}>
        <button disabled={busy} aria-pressed={editing?.id === memory.id}
          onClick={() => void open(memory)}>{memory.title}</button>
        <span className="web-plan-status">{memory.category}</span>
        <span className="web-plan-status">{EPISTEMIC_LABEL[memory.epistemic_type]}</span>
        <span className="web-plan-status">重要性 {memory.importance}</span>
        {memory.status === 'inactive' && <span className="web-space-archived">已停用</span>}
      </li>)}
    </ul>
    {cursor && <button disabled={busy} onClick={() => void run(async () => {
      const params = new URLSearchParams({ limit: '50', cursor });
      if (category) params.set('category', category);
      if (status) params.set('status', status);
      if (epistemic) params.set('epistemic_type', epistemic);
      if (query) params.set('q', query);
      const { data } = await v1Fetch<MemoryPage>(`/memories?${params}`);
      setMemories((items) => [...items, ...data.items.filter(
        (entry) => !items.some(({ id }) => id === entry.id),
      )]);
      setCursor(data.next_cursor);
    })}>更多记忆</button>}

    {(creating || editing) && <form key={editing?.id ?? 'new'} onSubmit={save}>
      <label>记忆类别<input name="category" required maxLength={60} disabled={busy}
        defaultValue={editing?.category ?? ''}/></label>
      <label>记忆标题<input name="title" required maxLength={200} disabled={busy}
        defaultValue={editing?.title ?? ''}/></label>
      <label>记忆正文<textarea name="content" required rows={4} maxLength={20000} disabled={busy}
        defaultValue={editing?.content ?? ''}/></label>
      <label>认知类型<select name="epistemic_type" disabled={busy}
        defaultValue={editing?.epistemic_type ?? 'self_report'}>
        <option value="fact">事实</option>
        <option value="self_report">用户自述</option>
        <option value="inference">推断</option>
      </select></label>
      <label>重要程度<select name="importance" disabled={busy} defaultValue={editing?.importance ?? 3}>
        {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <label>置信度<input name="confidence" type="number" min={0} max={1} step={0.1}
        disabled={busy} defaultValue={editing?.confidence ?? ''}/></label>
      <label>状态<select name="status" disabled={busy} defaultValue={editing?.status ?? 'active'}>
        <option value="active">有效</option>
        <option value="inactive">停用</option>
      </select></label>
      <label>有效开始<input name="valid_from" type="date" disabled={busy}
        defaultValue={editing?.valid_from ?? ''}/></label>
      <label>有效结束<input name="valid_until" type="date" disabled={busy}
        defaultValue={editing?.valid_until ?? ''}/></label>
      <div className="web-canvas-node-actions">
        <button disabled={busy}>保存记忆</button>
        {editing && <>
          <button type="button" disabled={busy} onClick={toggleStatus}>
            {editing.status === 'active' ? '停用记忆' : '启用记忆'}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>删除记忆</button>
        </>}
        <button type="button" disabled={busy} onClick={() => {
          setEditing(null); setDetail(null); setCreating(false); setConfirmDelete(false);
        }}>取消</button>
      </div>
      {confirmDelete && <p>确定删除这条记忆？ <button type="button" disabled={busy}
        onClick={remove}>确认删除</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消</button></p>}
    </form>}

    {editing && detail && <section className="web-memory-sources" aria-label="记忆来源">
      <h2>来源</h2>
      {!detail.sources.length && <p>还没有关联来源</p>}
      <ul aria-label="来源列表">
        {detail.sources.map((source) => <li key={source.id}>
          <span>{SOURCE_LABEL[source.source_type]}：{source.label}</span>
          {!source.available && <span className="web-space-archived">来源已删除</span>}
          {source.locator && <Link href={source.locator as `/${string}`}>查看来源</Link>}
          <button type="button" disabled={busy} onClick={() => removeSource(source)}>移除来源</button>
        </li>)}
      </ul>
      <div className="web-diary-tag-picker">
        <label>来源类型<select aria-label="来源类型" value={sourceType} disabled={busy}
          onChange={(event) => { setSourceType(event.target.value as MemorySourceType); setSourceId(''); }}>
          {Object.entries(SOURCE_LABEL).map(([value, label]) =>
            <option key={value} value={value}>{label}</option>)}
        </select></label>
        {sourceType !== 'manual' && <label>来源资源<select aria-label="来源资源" value={sourceId}
          disabled={busy} onChange={(event) => setSourceId(event.target.value)}>
          <option value="">选择资源</option>
          {sourceOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select></label>}
        <label>来源说明<input aria-label="来源说明" value={sourceNote} maxLength={2000} disabled={busy}
          onChange={(event) => setSourceNote(event.target.value)}/></label>
        <button type="button" disabled={busy || (sourceType !== 'manual' && !sourceId)}
          onClick={addSource}>添加来源</button>
      </div>
    </section>}
  </section>;
}
