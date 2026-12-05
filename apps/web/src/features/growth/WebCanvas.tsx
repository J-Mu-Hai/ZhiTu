'use client';

import { WorkspaceSidebar } from '@/components/shell/WorkspaceSidebar';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useEffect, useRef, useState, type ChangeEvent, type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { assetDownloadUrl, uploadAsset, v1Fetch, webAuth } from '@/lib/v1-api';
import type {
  CanvasEntry, CanvasNodeOption, EdgeEntry, MarkdownWrite, PlanEntry, TextNodeEntry,
} from '@/lib/v1-types';
import { WebPlans } from './WebPlans';

const etag = (revision: number) => `"${revision}"`;

export function WebCanvas({ canvasId, focusNodeId }: { canvasId: string; focusNodeId?: string }) {
  const router = useRouter();
  const [canvas, setCanvas] = useState<CanvasEntry | null>(null);
  const [selected, setSelected] = useState<TextNodeEntry | null>(null);
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmNodeDelete, setConfirmNodeDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'canvas' | 'list' | 'timeline'>('canvas');
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedForGroup, setSelectedForGroup] = useState<Set<string>>(new Set());
  const [edgeSource, setEdgeSource] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('');
  const [edgeType, setEdgeType] = useState<'related' | 'directed'>('related');
  const [planOptions, setPlanOptions] = useState<PlanEntry[]>([]);
  const [edgeNodeOptions, setEdgeNodeOptions] = useState<CanvasNodeOption[]>([]);
  const [planRefId, setPlanRefId] = useState('');
  const [focusedPlanId, setFocusedPlanId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [selectMode, setSelectMode] = useState(false);
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [resizePreview, setResizePreview] = useState<{ id: string; width: number; height: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const band = useRef<{ startX: number; startY: number } | null>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const resize = useRef<{
    node: TextNodeEntry; startX: number; startY: number;
    width: number; height: number; lastWidth: number; lastHeight: number;
  } | null>(null);
  const key = useRef<string | null>(null);
  const drag = useRef<{
    id: string; startClientX: number; startClientY: number;
    origX: number; origY: number; lastX: number; lastY: number; moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const nodeFileInput = useRef<HTMLInputElement | null>(null);
  const canvasPath = `/canvases/${encodeURIComponent(canvasId)}` as const;
  const focusedNode = useRef<string | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    v1Fetch<CanvasEntry>(canvasPath, { signal: controller.signal })
      .then(({ data }) => setCanvas(data)).catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [canvasPath, tab]);

  useEffect(() => {
    if (!focusNodeId || focusedNode.current === focusNodeId) return;
    const node = canvas?.nodes.find(({ id }) => id === focusNodeId);
    if (!node) return;
    focusedNode.current = node.id;
    setSelected(node);
    setText(node.markdown);
    document.getElementById(`canvas-node-${node.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [canvas, focusNodeId]);

  useEffect(() => {
    if (!canvas) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ workspace_id: canvas.workspace_id, limit: '100' });
    v1Fetch<{ items: PlanEntry[]; next_cursor: string | null }>(`/plans?${query}`, {
      signal: controller.signal,
    }).then(({ data }) => setPlanOptions(data.items))
      .catch(() => { /* the plan tab reports its own errors */ });
    v1Fetch<CanvasNodeOption[]>(`/workspaces/${canvas.workspace_id}/nodes`, {
      signal: controller.signal,
    }).then(({ data }) => setEdgeNodeOptions(data))
      .catch(() => { /* the current canvas still offers its own nodes */ });
    return () => controller.abort();
  }, [canvas?.workspace_id, canvas?.revision, tab]);

  async function write(action: (csrf: string) => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data: { csrf_token } } = await webAuth.csrf();
      await action(csrf_token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '写入失败，请重试。');
    } finally { setBusy(false); }
  }

  function open(node: TextNodeEntry) {
    setSelected(node);
    setText(node.markdown);
    setConfirmNodeDelete(false);
    setNotice('');
  }

  function addAssetNode(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canvas) return;
    void write(async (csrf) => {
      const asset = await uploadAsset(file, csrf);
      const type = asset.mime_type.startsWith('image/') ? 'image' : 'file';
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body: { title: asset.file_name, type, asset_id: asset.id },
        csrfToken: csrf, ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setNotice('文件节点已添加');
    });
  }

  function addPlanRef() {
    if (!canvas || !planRefId) return;
    const plan = planOptions.find((option) => option.id === planRefId);
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST',
        body: { title: plan?.title ?? '计划', type: 'plan_ref', plan_id: planRefId },
        csrfToken: csrf, ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setPlanRefId('');
      setNotice('计划引用已添加');
    });
  }

  function createFromSelected(mode: 'copy' | 'share') {
    if (!canvas || !selected) return;
    void write(async (csrf) => {
      const body = mode === 'copy'
        ? { title: `${selected.title} 副本`, markdown: selected.markdown }
        : { title: `${selected.title} 引用`, content_id: selected.content_id };
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body, csrfToken: csrf,
        ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setSelected(null);
      setConfirmNodeDelete(false);
      setNotice(mode === 'copy' ? '内容已复制为新节点' : '已创建共享同一内容的节点');
    });
  }

  function deleteNode(node: TextNodeEntry) {
    if (!canvas) return;
    void write(async (csrf) => {
      await v1Fetch<void>(`/nodes/${node.id}`, {
        method: 'DELETE', csrfToken: csrf, ifMatch: etag(node.revision),
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setSelected(null);
      setConfirmNodeDelete(false);
      setNotice('节点已删除');
    });
  }

  function deleteSelected() {
    if (selected) deleteNode(selected);
  }

  function beginDrag(event: ReactPointerEvent<HTMLDivElement>, node: TextNodeEntry) {
    if (busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: node.id, startClientX: event.clientX, startClientY: event.clientY,
      origX: node.x, origY: node.y, lastX: node.x, lastY: node.y, moved: false,
    };
    suppressClick.current = false;
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.startClientX;
    const dy = event.clientY - current.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) current.moved = true;
    if (!current.moved) return;
    current.lastX = current.origX + dx;
    current.lastY = current.origY + dy;
    setCanvas((value) => value && {
      ...value,
      nodes: value.nodes.map((node) => node.id === current.id
        ? { ...node, x: current.lastX, y: current.lastY }
        : node),
    });
  }

  function beginResize(event: ReactPointerEvent<HTMLSpanElement>, node: TextNodeEntry) {
    if (busy) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resize.current = {
      node, startX: event.clientX, startY: event.clientY,
      width: node.width, height: node.height, lastWidth: node.width, lastHeight: node.height,
    };
  }

  function moveResize(event: ReactPointerEvent<HTMLSpanElement>) {
    const current = resize.current;
    if (!current) return;
    event.stopPropagation();
    const width = Math.max(120, Math.min(1200, current.width + event.clientX - current.startX));
    const height = Math.max(80, Math.min(1000, current.height + event.clientY - current.startY));
    current.lastWidth = width;
    current.lastHeight = height;
    setResizePreview({ id: current.node.id, width, height });
  }

  function endResize(event: ReactPointerEvent<HTMLSpanElement>) {
    const current = resize.current;
    if (!current) return;
    event.stopPropagation();
    resize.current = null;
    setResizePreview(null);
    if (!canvas) return;
    if (current.lastWidth === current.width && current.lastHeight === current.height) return;
    const { node } = current;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/layout`, {
        method: 'POST',
        body: { changes: [{
          node_id: node.id, x: node.x, y: node.y,
          width: current.lastWidth, height: current.lastHeight,
        }] },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setCanvas(data);
      setNotice('节点大小已保存');
    });
  }

  function boardPoint(event: ReactPointerEvent<HTMLDivElement>) {
    const board = boardRef.current;
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  }

  function beginBand(event: ReactPointerEvent<HTMLDivElement>) {
    if (!selectMode || (event.target as HTMLElement).closest('.web-canvas-node')) return;
    const point = boardPoint(event);
    if (!point) return;
    band.current = { startX: point.x, startY: point.y };
    setSelectionRect({ x: point.x, y: point.y, width: 0, height: 0 });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveBand(event: ReactPointerEvent<HTMLDivElement>) {
    const current = band.current;
    const point = boardPoint(event);
    if (!current || !point || !canvas) return;
    const box = {
      x: Math.min(current.startX, point.x),
      y: Math.min(current.startY, point.y),
      width: Math.abs(point.x - current.startX),
      height: Math.abs(point.y - current.startY),
    };
    setSelectionRect(box);
    setSelectedForGroup(new Set(canvas.nodes.filter((node) =>
      node.x < box.x + box.width && node.x + node.width > box.x
      && node.y < box.y + box.height && node.y + node.height > box.y,
    ).map((node) => node.id)));
  }

  function endBand() {
    band.current = null;
    setSelectionRect(null);
  }

  function beginPan(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.web-canvas-node')) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    pan.current = {
      x: event.clientX, y: event.clientY,
      left: viewport.scrollLeft, top: viewport.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const current = pan.current;
    const viewport = viewportRef.current;
    if (!current || !viewport) return;
    viewport.scrollLeft = current.left - (event.clientX - current.x);
    viewport.scrollTop = current.top - (event.clientY - current.y);
  }

  function endPan() {
    pan.current = null;
  }

  function toggleGroup(id: string, checked: boolean) {
    setSelectedForGroup((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function moveSelectedToParent() {
    if (!canvas?.parent_canvas_id || selectedForGroup.size === 0) return;
    const parentId = canvas.parent_canvas_id;
    const positions = [...selectedForGroup].map((id) => {
      const node = canvas.nodes.find((item) => item.id === id);
      return { node_id: id, x: (node?.x ?? 40) + 40, y: (node?.y ?? 40) + 40 };
    });
    void write(async (csrf) => {
      await v1Fetch<unknown>(`${canvasPath}/move-nodes`, {
        method: 'POST',
        body: { target_canvas_id: parentId, positions },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setNotice('节点已移回上级画布');
      router.push(`/workspace/spaces/${parentId}`);
    });
  }

  function ungroupSelected() {
    if (!canvas) return;
    const subspace = [...selectedForGroup]
      .map((id) => canvas.nodes.find((node) => node.id === id))
      .find((node) => node?.node_type === 'subspace' && node.child_canvas_id);
    if (!subspace?.child_canvas_id) return;
    const childCanvasId = subspace.child_canvas_id;
    void write(async (csrf) => {
      const child = await v1Fetch<CanvasEntry>(`/canvases/${childCanvasId}`);
      if (child.data.nodes.length) {
        await v1Fetch<unknown>(`/canvases/${childCanvasId}/move-nodes`, {
          method: 'POST',
          body: {
            target_canvas_id: canvas.id,
            positions: child.data.nodes.map((node) => ({
              node_id: node.id, x: node.x + subspace.x, y: node.y + subspace.y,
            })),
          },
          csrfToken: csrf, ifMatch: etag(child.data.revision),
        });
      }
      await v1Fetch<void>(`/nodes/${subspace.id}`, {
        method: 'DELETE', csrfToken: csrf, ifMatch: etag(subspace.revision),
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setSelectedForGroup(new Set());
      setNotice('子空间已解组');
    });
  }

  function groupSelected() {
    if (!canvas || selectedForGroup.size === 0) return;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/group`, {
        method: 'POST',
        body: { title: groupTitle.trim() || '子空间', node_ids: [...selectedForGroup] },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setCanvas(data);
      setSelectedForGroup(new Set());
      setGroupTitle('');
      setNotice('子空间已创建');
    });
  }

  function addEdge() {
    if (!canvas || !edgeSource || !edgeTarget || edgeSource === edgeTarget) return;
    void write(async (csrf) => {
      await v1Fetch(`/canvases/${encodeURIComponent(canvasId)}/edges`, {
        method: 'POST',
        body: {
          source_node_id: edgeSource, target_node_id: edgeTarget,
          label: edgeLabel.trim() || null, relation_type: edgeType,
        },
        csrfToken: csrf,
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setEdgeSource(''); setEdgeTarget(''); setEdgeLabel('');
      setNotice('连线已创建');
    });
  }

  function saveEdge(edge: EdgeEntry, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canvas) return;
    const form = new FormData(event.currentTarget);
    const label = String(form.get('label') ?? '').trim();
    const relationType = String(form.get('relation_type') ?? 'related') as 'related' | 'directed';
    void write(async (csrf) => {
      await v1Fetch(`/edges/${edge.id}`, {
        method: 'PATCH', csrfToken: csrf,
        body: { label: label || null, relation_type: relationType },
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setNotice('连线已更新');
    });
  }

  function deleteEdge(id: string) {
    void write(async (csrf) => {
      await v1Fetch<void>(`/edges/${encodeURIComponent(id)}`, { method: 'DELETE', csrfToken: csrf });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setNotice('连线已删除');
    });
  }

  function endDrag() {
    const current = drag.current;
    drag.current = null;
    if (!current?.moved) return;
    suppressClick.current = true;
    if (!canvas) return;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/layout`, {
        method: 'POST',
        body: { changes: [{ node_id: current.id, x: current.lastX, y: current.lastY }] },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setCanvas(data);
      setNotice('布局已保存');
    });
  }

  function createNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canvas) return;
    const title = String(new FormData(event.currentTarget).get('title'));
    void write(async (csrf) => {
      key.current ??= crypto.randomUUID();
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body: { title }, csrfToken: csrf,
        ifMatch: etag(canvas.revision), idempotencyKey: key.current,
      });
      setCanvas(data);
      const newest = data.nodes.at(-1);
      if (newest) open(newest);
      setCreating(false);
      key.current = null;
    });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    void write(async (csrf) => {
      const response = await v1Fetch<MarkdownWrite>(`/contents/${selected.content_id}`, {
        method: 'PATCH', body: { markdown: text }, csrfToken: csrf,
        ifMatch: etag(selected.content_revision),
      });
      const version = response.etag?.match(/^"([0-9]+)"$/);
      if (!version) throw new Error('未能读取保存版本，请重新打开画布。');
      const updated = { ...selected, markdown: response.data.markdown, content_revision: Number(version[1]) };
      setSelected(updated);
      setCanvas((current) => current && {
        ...current,
        // Content is shared by identity: every node pointing at this content shows the edit.
        nodes: current.nodes.map((node) => node.content_id === updated.content_id
          ? { ...node, markdown: updated.markdown, content_revision: updated.content_revision }
          : node),
      });
      setNotice('文本节点已保存');
    });
  }

  const selectedSubspace = canvas
    ? [...selectedForGroup]
      .map((id) => canvas.nodes.find((node) => node.id === id))
      .find((node) => node?.node_type === 'subspace' && node.child_canvas_id)
    : undefined;
  const edges = canvas?.edges ?? [];
  const nodeById = new Map((canvas?.nodes ?? []).map((node) => [node.id, node]));
  const boardWidth = Math.max(720, ...(canvas?.nodes ?? []).map((node) => node.x + node.width + 80));
  const boardHeight = Math.max(420, ...(canvas?.nodes ?? []).map((node) => node.y + node.height + 80));
  const edgeChoices: CanvasNodeOption[] = edgeNodeOptions.length
    ? edgeNodeOptions
    : (canvas?.nodes ?? []).map((node) => ({
      id: node.id, title: node.title, canvas_id: canvas!.id, node_type: node.node_type ?? 'text',
    }));

  return <section className="web-workspace-module web-journal">
    <div className="web-canvas-links">
      <Link href="/workspace/spaces">返回成长空间</Link>
      {canvas?.parent_canvas_id && <Link href={`/workspace/spaces/${canvas.parent_canvas_id}`}>返回上级画布</Link>}
    </div>
    <div className="web-workspace-views" aria-label="空间视图">
      <button aria-pressed={tab === 'canvas'} onClick={() => setTab('canvas')}>画布</button>
      <button aria-pressed={tab === 'list'} onClick={() => setTab('list')}>计划</button>
      <button aria-pressed={tab === 'timeline'} onClick={() => setTab('timeline')}>时间线</button>
    </div>
    {tab !== 'canvas' && canvas && <WebPlans workspaceId={canvas.workspace_id} view={tab}
      focusPlanId={focusedPlanId}/>}
    {tab === 'canvas' && <>
    <h1>根画布</h1>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!canvas && !error && <p role="status">正在打开画布…</p>}
    {canvas && <>
      <div className="web-canvas-toolbar" role="group" aria-label="画布内容">
      <button disabled={busy} onClick={() => setCreating(!creating)}>{creating ? '取消新建' : '添加文本节点'}</button>
      <button disabled={busy} onClick={() => nodeFileInput.current?.click()}>添加图片/文件节点</button>
      <input ref={nodeFileInput} type="file" hidden aria-label="上传节点文件"
        accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" onChange={addAssetNode}/>
      {planOptions.length > 0 && <span className="web-canvas-plan-ref">
        <label>引用计划<select aria-label="引用计划" value={planRefId} disabled={busy}
          onChange={(event) => setPlanRefId(event.target.value)}>
          <option value="">选择计划</option>
          {planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
        </select></label>
        <button disabled={busy || !planRefId} onClick={addPlanRef}>添加计划引用</button>
      </span>}
      </div>
      {creating && <form onSubmit={createNode} onChange={() => { key.current = null; }}>
        <label>节点标题<input name="title" required maxLength={120} disabled={busy}/></label>
        <div><button disabled={busy}>创建节点</button></div>
      </form>}
      {canvas.nodes.length > 0 && <div className="web-canvas-group">
        <label>子空间名称<input value={groupTitle} maxLength={120} placeholder="子空间" disabled={busy}
          onChange={(event) => setGroupTitle(event.target.value)}/></label>
        <button disabled={busy || !selectedForGroup.size} onClick={groupSelected}>
          创建子空间（已选 {selectedForGroup.size}）
        </button>
        {canvas.parent_canvas_id && <button disabled={busy || !selectedForGroup.size}
          onClick={moveSelectedToParent}>移回上级画布（已选 {selectedForGroup.size}）</button>}
        {selectedSubspace && <button disabled={busy} onClick={ungroupSelected}>解组选中子空间</button>}
      </div>}
      {edgeChoices.length >= 2 && <div className="web-canvas-edge-form">
        <label>起点<select aria-label="连线起点" value={edgeSource} disabled={busy}
          onChange={(event) => setEdgeSource(event.target.value)}>
          <option value="">选择节点</option>
          {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
        </select></label>
        <label>终点<select aria-label="连线终点" value={edgeTarget} disabled={busy}
          onChange={(event) => setEdgeTarget(event.target.value)}>
          <option value="">选择节点</option>
          {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
        </select></label>
        <label>关系<select aria-label="连线关系" value={edgeType} disabled={busy}
          onChange={(event) => setEdgeType(event.target.value as 'related' | 'directed')}>
          <option value="related">普通关联</option>
          <option value="directed">有向</option>
        </select></label>
        <label>标签<input aria-label="连线标签" value={edgeLabel} maxLength={200} disabled={busy}
          onChange={(event) => setEdgeLabel(event.target.value)}/></label>
        <button type="button" disabled={busy || !edgeSource || !edgeTarget || edgeSource === edgeTarget}
          onClick={addEdge}>添加连线</button>
      </div>}
      {canvas.nodes.length > 0 && <>
      <div className="web-canvas-zoom" aria-label="画布缩放">
        <button type="button" disabled={busy} onClick={() => setZoom((value) => Math.min(2, +(value + 0.1).toFixed(2)))}>放大</button>
        <button type="button" disabled={busy} onClick={() => setZoom((value) => Math.max(0.4, +(value - 0.1).toFixed(2)))}>缩小</button>
        <button type="button" disabled={busy} onClick={() => {
          setZoom(1);
          viewportRef.current?.scrollTo(0, 0);
        }}>复位视图</button>
        <button type="button" aria-pressed={selectMode} disabled={busy}
          onClick={() => { setSelectMode(!selectMode); setSelectionRect(null); }}>
          框选模式
        </button>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
      <div className="web-canvas-viewport" ref={viewportRef}
        onPointerDown={selectMode ? beginBand : beginPan}
        onPointerMove={selectMode ? moveBand : movePan}
        onPointerUp={selectMode ? endBand : endPan}
        onPointerCancel={selectMode ? endBand : endPan}>
      <div style={{ width: boardWidth * zoom, height: boardHeight * zoom }}>
      <div className="web-canvas-board" ref={boardRef} aria-label="画布" style={{
        width: boardWidth, height: boardHeight,
        transform: `scale(${zoom})`, transformOrigin: '0 0',
      }}>
        <svg className="web-canvas-edges" width={boardWidth} height={boardHeight} aria-hidden="true">
          <defs>
            <marker id="canvas-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill="#8aa2b2"/>
            </marker>
          </defs>
          {edges.map((edge) => {
            const from = nodeById.get(edge.source_node_id);
            const to = nodeById.get(edge.target_node_id);
            if (!from || !to) return null;
            const x1 = from.x + from.width / 2;
            const y1 = from.y + from.height / 2;
            const x2 = to.x + to.width / 2;
            const y2 = to.y + to.height / 2;
            return <g key={edge.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2}
                markerEnd={edge.relation_type === 'directed' ? 'url(#canvas-arrow)' : undefined}/>
              {edge.label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle">{edge.label}</text>}
            </g>;
          })}
        </svg>
        {canvas.nodes.map((node) => <div key={node.id} className="web-canvas-node"
          id={`canvas-node-${node.id}`} aria-label={`画布节点 ${node.title}`}
          style={{
            left: node.x, top: node.y, zIndex: node.z_index,
            width: resizePreview?.id === node.id ? resizePreview.width : node.width,
            height: resizePreview?.id === node.id ? resizePreview.height : node.height,
          }}
          onPointerDown={(event) => beginDrag(event, node)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={() => {
            if (suppressClick.current) { suppressClick.current = false; return; }
            if (node.node_type === 'text') open(node);
            if (node.node_type === 'plan_ref' && node.plan_id) {
              setFocusedPlanId(node.plan_id);
              setTab('list');
            }
          }}>
          <strong>{node.title}</strong>
          {node.node_type === 'subspace' ? <>
            <small>子空间</small>
            {node.child_canvas_id && <Link href={`/workspace/spaces/${node.child_canvas_id}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}>进入子空间</Link>}
          </> : node.node_type === 'image' && node.asset_id
            ? <img src={assetDownloadUrl(node.asset_id)} alt={node.title} draggable={false}/>
            : node.node_type === 'file' && node.asset_id
              ? <a href={assetDownloadUrl(node.asset_id)} target="_blank" rel="noreferrer"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}>下载文件</a>
              : node.node_type === 'plan_ref'
                ? <><small>计划引用 · {node.plan_status === 'completed' ? '已完成'
                  : node.plan_status === 'in_progress' ? '进行中'
                    : node.plan_status === 'cancelled' ? '已取消' : '待执行'}</small>
                  <small>{node.plan_title ?? '原计划已不可见'}</small>
                  <small>点击查看计划</small>
                  <button type="button" disabled={busy} onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => { event.stopPropagation(); deleteNode(node); }}>删除引用</button></>
                : <p>{node.markdown.trim() || '（空内容）'}</p>}
          <span className="web-canvas-resize" aria-label={`调整 ${node.title} 大小`}
            onPointerDown={(event) => beginResize(event, node)}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onClick={(event) => event.stopPropagation()}/>
        </div>)}
        {selectionRect && <div className="web-canvas-selection" aria-hidden="true" style={{
          left: selectionRect.x, top: selectionRect.y,
          width: selectionRect.width, height: selectionRect.height,
        }}/>}
      </div>
      </div>
      </div>
      </>}
      {!canvas.nodes.length && <p>暂无文本节点</p>}
      <WorkspaceSidebar><ul aria-label="文本节点目录">{canvas.nodes.map((node) => <li key={node.id}>
        <input type="checkbox" aria-label={`选择 ${node.title}`} disabled={busy}
          checked={selectedForGroup.has(node.id)}
          onChange={(event) => toggleGroup(node.id, event.target.checked)}/>
        {node.node_type === 'subspace'
          ? <>{node.child_canvas_id && <Link href={`/workspace/spaces/${node.child_canvas_id}`}>进入子空间</Link>}
            <span>{node.title}</span></>
          : node.node_type === 'image' || node.node_type === 'file'
            ? node.asset_id
              ? <a href={assetDownloadUrl(node.asset_id)} target="_blank" rel="noreferrer">{node.title}</a>
              : <span>{node.title}</span>
            : <button disabled={busy} aria-pressed={selected?.id === node.id} onClick={() => {
              open(node);
              document.getElementById(`canvas-node-${node.id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}>
              {node.title}
            </button>}
      </li>)}</ul></WorkspaceSidebar>
      {edges.length > 0 && <ul aria-label="画布连线">
        {edges.map((edge) => {
          const fromNode = nodeById.get(edge.source_node_id);
          const toNode = nodeById.get(edge.target_node_id);
          const from = fromNode?.title ?? edge.source_node_title ?? '其他画布节点';
          const to = toNode?.title ?? edge.target_node_title ?? '其他画布节点';
          const remoteCanvas = !fromNode ? edge.source_canvas_id : !toNode ? edge.target_canvas_id : null;
          return <li key={edge.id}>
            <span>{from} → {to}{edge.label ? `（${edge.label}）` : ''}
              {remoteCanvas && <>（其他画布 <Link href={`/workspace/spaces/${remoteCanvas}`}>定位</Link>）</>}
            </span>
            <form onSubmit={(event) => saveEdge(edge, event)}>
              <input name="label" defaultValue={edge.label ?? ''} maxLength={200} disabled={busy}
                aria-label={`连线标签 ${from} → ${to}`}/>
              <select name="relation_type" defaultValue={edge.relation_type ?? 'related'} disabled={busy}
                aria-label={`连线关系 ${from} → ${to}`}>
                <option value="related">普通关联</option>
                <option value="directed">有向</option>
              </select>
              <button disabled={busy}>保存连线</button>
            </form>
            <button type="button" disabled={busy} onClick={() => deleteEdge(edge.id)}>删除连线</button>
          </li>;
        })}
      </ul>}
      {selected && <form onSubmit={save}>
        <h2>{selected.title}</h2>
        <label>文本内容<textarea rows={10} value={text} disabled={busy} onChange={(event) => setText(event.target.value)}/></label>
        <div className="web-canvas-node-actions">
          <button disabled={busy}>保存文本</button>
          <button type="button" disabled={busy} onClick={() => createFromSelected('copy')}>复制为新节点</button>
          <button type="button" disabled={busy} onClick={() => createFromSelected('share')}>引用同一内容</button>
          <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(true)}>删除节点</button>
        </div>
        {confirmNodeDelete && <p>确定删除这个节点？ <button type="button" disabled={busy} onClick={deleteSelected}>确认删除节点</button>
          <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(false)}>取消</button></p>}
      </form>}
    </>}
    </>}
  </section>;
}
