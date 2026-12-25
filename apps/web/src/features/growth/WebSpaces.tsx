'use client';

import { requestId } from '@/lib/request-id';
import { WorkspaceSidebar } from '@/components/shell/WorkspaceSidebar';
import { Archive, Plus, Sprout } from 'lucide-react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import type { SpaceEntry } from '@/lib/v1-types';

type SpacePage = { items: SpaceEntry[]; next_cursor: string | null };
type SpaceStatus = 'active' | 'archived' | 'all';

const statusLabel: Record<SpaceStatus, string> = { active: '活跃', archived: '已归档', all: '全部' };

export function WebSpaces() {
  const router = useRouter();
  const [spaces, setSpaces] = useState<SpaceEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<SpaceStatus>('active');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const key = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false);
    v1Fetch<SpacePage>(`/workspaces?status=${statusFilter}`, { signal: controller.signal }).then(({ data }) => {
      setSpaces(data.items);
      setCursor(data.next_cursor);
      setReady(true);
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [statusFilter, reload]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法完成，请重试。'); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { name: String(form.get('name')), description: String(form.get('description')) || null };
    void run(async () => {
      key.current ??= requestId();
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<SpaceEntry>('/workspaces', {
        method: 'POST', body, csrfToken: csrf_token, idempotencyKey: key.current,
      });
      router.push(`/workspace/spaces/${data.root_canvas_id}`);
    });
  }

  function changeStatus(space: SpaceEntry, status: 'active' | 'archived') {
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<SpaceEntry>(`/workspaces/${space.id}`, {
        method: 'PATCH', body: { status }, csrfToken: csrf_token,
        ifMatch: `"${space.revision}"`,
      });
      setConfirmDelete(null);
      setReload((value) => value + 1);
    });
  }

  function remove(space: SpaceEntry) {
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/workspaces/${space.id}`, {
        method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${space.revision}"`,
      });
      setConfirmDelete(null);
      setReload((value) => value + 1);
    });
  }

  return <section className="web-workspace-module web-journal">
    <h1>成长空间</h1>
    {error && <p role="alert">{error}</p>}
    <div className="web-space-toolbar">
      <button disabled={busy} onClick={() => setCreating(!creating)}>{creating ? '取消创建' : <><Plus size={17} aria-hidden="true"/>新建空间</>}</button>
      <WorkspaceSidebar><label>空间状态<select aria-label="空间状态" value={statusFilter} disabled={busy}
        onChange={(event) => {
          setStatusFilter(event.target.value as SpaceStatus);
          setCursor(null); setSpaces([]); setError('');
        }}>
        {(Object.keys(statusLabel) as SpaceStatus[]).map((status) =>
          <option key={status} value={status}>{statusLabel[status]}</option>)}
      </select></label></WorkspaceSidebar>
    </div>
    {creating && <form onSubmit={submit} onChange={() => { key.current = null; }}>
      <label>空间名称<input name="name" required maxLength={120} disabled={busy}/></label>
      <label>简介<textarea name="description" rows={3} disabled={busy}/></label>
      <div><button disabled={busy}>创建并打开</button></div>
    </form>}
    {ready && !spaces.length && !creating && <p className="space-empty">暂无成长空间</p>}
    {!ready && !error && <p role="status">正在读取空间…</p>}
    <ul className="web-space-grid" aria-label="空间列表">{spaces.map((space) => <li key={space.id}>
      <Link href={`/workspace/spaces/${space.root_canvas_id}`}><span className="web-space-icon" aria-hidden="true">
        {space.status === 'archived' ? <Archive size={23}/> : <Sprout size={23}/>}
      </span>{space.name}</Link>
      {space.status === 'archived' && <small className="web-space-archived">已归档</small>}
      {space.description && <p>{space.description}</p>}
      <div className="web-space-actions">
        {space.status === 'archived'
          ? <button type="button" disabled={busy} onClick={() => changeStatus(space, 'active')}>恢复</button>
          : <button type="button" disabled={busy} onClick={() => changeStatus(space, 'archived')}>归档</button>}
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(space.id)}>删除</button>
        {confirmDelete === space.id && <>
          <button type="button" disabled={busy} onClick={() => remove(space)}>确认删除</button>
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(null)}>取消</button>
        </>}
      </div>
    </li>)}</ul>
    {cursor && <button disabled={busy} onClick={() => void run(async () => {
      const { data } = await v1Fetch<SpacePage>(`/workspaces?status=${statusFilter}&cursor=${encodeURIComponent(cursor)}`);
      setSpaces((items) => [...items, ...data.items]);
      setCursor(data.next_cursor);
    })}>更多空间</button>}
  </section>;
}
