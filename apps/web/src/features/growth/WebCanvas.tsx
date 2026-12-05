'use client';

import { WorkspaceSidebar } from '@/components/shell/WorkspaceSidebar';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  memo, useEffect, useRef, useState, type ChangeEvent, type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { assetDownloadUrl, uploadAsset, v1Fetch, webAuth } from '@/lib/v1-api';
import type {
  CanvasEntry, CanvasNodeOption, EdgeEntry, MarkdownWrite, NodePosition, PlanEntry, SpaceEntry, TextNodeEntry,
} from '@/lib/v1-types';
import { WebPlans } from './WebPlans';
import MarkdownIt from 'markdown-it';

const etag = (revision: number) => `"${revision}"`;
const markdown = new MarkdownIt({ html: false, linkify: true });
const initialView = { x: 0, y: 0, zoom: 1 };
const clampZoom = (zoom: number) => Math.max(.15, Math.min(3, zoom));
const clampPosition = (value: number) => Math.max(-1_000_000, Math.min(1_000_000, value));
const fileAccept = 'application/pdf,.docx,.xlsx,.pptx';
const imageAccept = 'image/png,image/jpeg,image/gif,image/webp';
const CanvasMarkdown = memo(function CanvasMarkdown({ source }: { source: string }) {
  return <div className="web-canvas-markdown" dangerouslySetInnerHTML={{ __html: markdown.render(source) }}/>;
});
type LayoutEdit = { before: NodePosition[]; after: NodePosition[] };

export function WebCanvas({ canvasId, focusNodeId }: { canvasId: string; focusNodeId?: string }) {
  const router = useRouter();
  const [canvas, setCanvas] = useState<CanvasEntry | null>(null);
  const [selected, setSelected] = useState<TextNodeEntry | null>(null);
  const [text, setText] = useState('');
  const [readingNode, setReadingNode] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creatingSubspace, setCreatingSubspace] = useState(false);
  const [space, setSpace] = useState<SpaceEntry | null>(null);
  const [imagePreview, setImagePreview] = useState<TextNodeEntry | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [placement, setPlacement] = useState<{ x: number; y: number } | null>(null);
  const [confirmNodeDelete, setConfirmNodeDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'canvas' | 'list' | 'timeline'>('canvas');
  const [groupTitle, setGroupTitle] = useState('');
  const [moveTarget, setMoveTarget] = useState('');
  const [selectedForGroup, setSelectedForGroup] = useState<Set<string>>(new Set());
  const [edgeSource, setEdgeSource] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('');
  const [edgeType, setEdgeType] = useState<'related' | 'directed'>('related');
  const [planOptions, setPlanOptions] = useState<PlanEntry[]>([]);
  const [edgeNodeOptions, setEdgeNodeOptions] = useState<CanvasNodeOption[]>([]);
  const [planRefId, setPlanRefId] = useState('');
  const [focusedPlanId, setFocusedPlanId] = useState<string | null>(null);
  const [view, setView] = useState(initialView);
  const { zoom } = view;
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [locatedId, setLocatedId] = useState<string | null>(null);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [resizePreview, setResizePreview] = useState<{ id: string; width: number; height: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<NodePosition[]>([]);
  const [undoStack, setUndoStack] = useState<LayoutEdit[]>([]);
  const [redoStack, setRedoStack] = useState<LayoutEdit[]>([]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const band = useRef<{ startX: number; startY: number } | null>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const resize = useRef<{
    node: TextNodeEntry; startX: number; startY: number;
    width: number; height: number; lastWidth: number; lastHeight: number;
  } | null>(null);
  const key = useRef<string | null>(null);
  const drag = useRef<{
    startClientX: number; startClientY: number; before: NodePosition[]; after: NodePosition[];
  } | null>(null);
  const suppressClick = useRef(false);
  const nodeFileInput = useRef<HTMLInputElement | null>(null);
  const copiedNodes = useRef<TextNodeEntry[]>([]);
  const [canPaste, setCanPaste] = useState(false);
  const canvasPath = `/canvases/${encodeURIComponent(canvasId)}` as const;
  const focusedNode = useRef<string | undefined>(undefined);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewportSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(viewport);
    const wheel = (event: WheelEvent) => {
      if ((event.target as Element).closest('textarea, input')) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      setView((current) => {
        const next = clampZoom(current.zoom * Math.exp(-event.deltaY * .002));
        const ratio = next / current.zoom;
        return { zoom: next, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio };
      });
    };
    viewport.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      viewport.removeEventListener('wheel', wheel);
    };
  }, [canvas?.id, tab]);

  useEffect(() => {
    if (!locatedId) return;
    const timeout = window.setTimeout(() => setLocatedId(null), 1800);
    return () => window.clearTimeout(timeout);
  }, [locatedId]);

  useEffect(() => {
    const controller = new AbortController();
    v1Fetch<CanvasEntry>(canvasPath, { signal: controller.signal })
      .then(({ data }) => setCanvas(data)).catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [canvasPath, tab]);

  useEffect(() => {
    if (!focusNodeId || !viewportSize.width || focusedNode.current === focusNodeId) return;
    const node = canvas?.nodes.find(({ id }) => id === focusNodeId);
    if (!node) return;
    focusedNode.current = node.id;
    setLocatedId(node.id);
    setSelectedForGroup(new Set([node.id]));
    setView((current) => ({
      ...current, x: viewportSize.width / 2 - (node.x + node.width / 2) * current.zoom,
      y: viewportSize.height / 2 - (node.y + node.height / 2) * current.zoom,
    }));
  }, [canvas, focusNodeId, viewportSize]);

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

  const workspaceId = canvas?.workspace_id;
  useEffect(() => {
    if (!workspaceId) return;
    const controller = new AbortController();
    v1Fetch<SpaceEntry>(`/workspaces/${workspaceId}`, { signal: controller.signal })
      .then(({ data }) => setSpace(data)).catch(() => { /* the canvas remains usable */ });
    return () => controller.abort();
  }, [workspaceId]);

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
    if (selected?.id === node.id) return;
    if (selected && text !== selected.markdown) {
      setError('当前卡片还有未保存的内容，请保存后再切换。');
      return;
    }
    setSelected(node);
    setText(node.markdown);
    setReadingNode(false);
    setConfirmNodeDelete(false);
    setNotice('');
  }

  function addAssetNode(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) addAsset(file, placement ?? undefined);
  }

  function addAsset(file: File, point?: { x: number; y: number }) {
    if (!canvas) return;
    void write(async (csrf) => {
      const asset = await uploadAsset(file, csrf);
      const type = asset.mime_type.startsWith('image/') ? 'image' : 'file';
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body: { title: asset.file_name.slice(0, 120), type, asset_id: asset.id, ...point },
        csrfToken: csrf, ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setPlacement(null);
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

  function saveNodeMetadata(node: TextNodeEntry, patch: { title?: string; file?: File }) {
    void write(async (csrf) => {
      const asset = patch.file ? await uploadAsset(patch.file, csrf) : undefined;
      const { data } = await v1Fetch<CanvasEntry>(`/nodes/${node.id}`, {
        method: 'PATCH', body: { title: patch.title, asset_id: asset?.id },
        csrfToken: csrf, ifMatch: etag(node.revision),
      });
      setCanvas(data);
      setSelected((entry) => entry?.id === node.id ? data.nodes.find((item) => item.id === node.id) ?? null : entry);
      setRenaming(false);
      setNotice(patch.file ? '资源已替换' : '节点已重命名');
    });
  }

  function beginDrag(event: ReactPointerEvent<HTMLDivElement>, node: TextNodeEntry) {
    if (busy || event.button !== 0 || (event.target as Element).closest('a, button')) return;
    viewportRef.current?.focus({ preventScroll: true });
    if (event.shiftKey || event.ctrlKey || event.metaKey) return;
    const before = (selectedForGroup.has(node.id) ? canvas?.nodes.filter((item) => selectedForGroup.has(item.id)) ?? [node] : [node])
      .map((item) => ({ node_id: item.id, x: item.x, y: item.y }));
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      startClientX: event.clientX, startClientY: event.clientY, before, after: [],
    };
    suppressClick.current = false;
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.startClientX;
    const dy = event.clientY - current.startClientY;
    if (Math.abs(dx) + Math.abs(dy) <= 3 && !current.after.length) return;
    current.after = current.before.map((item) => ({
      ...item, x: clampPosition(item.x + dx / zoom), y: clampPosition(item.y + dy / zoom),
    }));
    setDragPreview(current.after);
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
    const width = Math.max(120, Math.min(1200, current.width + (event.clientX - current.startX) / zoom));
    const height = Math.max(80, Math.min(1000, current.height + (event.clientY - current.startY) / zoom));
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
    if (current.lastWidth === current.width && current.lastHeight === current.height) return;
    const { node } = current;
    const position = { node_id: node.id, x: node.x, y: node.y };
    saveLayout({
      before: [{ ...position, width: current.width, height: current.height }],
      after: [{ ...position, width: current.lastWidth, height: current.lastHeight }],
    }, '节点大小已保存');
  }

  function boardPoint(event: { clientX: number; clientY: number }) {
    const board = viewportRef.current;
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    return { x: clampPosition((event.clientX - rect.left - view.x) / zoom),
      y: clampPosition((event.clientY - rect.top - view.y) / zoom) };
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
    if (event.button !== 0 || (event.target as HTMLElement).closest('.web-canvas-node')) return;
    pan.current = {
      x: event.clientX, y: event.clientY,
      left: view.x, top: view.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const current = pan.current;
    if (!current) return;
    setView({ zoom, x: current.left + event.clientX - current.x, y: current.top + event.clientY - current.y });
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

  function moveSelected(targetId: string) {
    if (!canvas || !targetId || selectedForGroup.size === 0) return;
    const toParent = targetId === canvas.parent_canvas_id;
    const positions = [...selectedForGroup].map((id) => {
      const node = canvas.nodes.find((item) => item.id === id);
      return { node_id: id, x: clampPosition((node?.x ?? 40) + 40), y: clampPosition((node?.y ?? 40) + 40) };
    });
    void write(async (csrf) => {
      await v1Fetch<unknown>(`${canvasPath}/move-nodes`, {
        method: 'POST',
        body: { target_canvas_id: targetId, positions },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setNotice(toParent ? '节点已移回上级画布' : '节点已移动');
      router.push(`/workspace/spaces/${targetId}`);
    });
  }

  function ungroupSelected() {
    if (!canvas) return;
    const subspace = [...selectedForGroup]
      .map((id) => canvas.nodes.find((node) => node.id === id))
      .find((node) => node?.node_type === 'subspace' && node.child_canvas_id);
    if (!subspace?.child_canvas_id) return;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/ungroup/${subspace.id}`, {
        method: 'POST', csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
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
        body: { label: label || null, relation_type: relationType,
          source_node_id: form.get('source'), target_node_id: form.get('target') },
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
    if (!current?.after.length) return;
    setDragPreview([]);
    suppressClick.current = true;
    saveLayout(current, '布局已保存');
  }

  function saveLayout(edit: LayoutEdit, message: string, direction: 'record' | 'undo' | 'redo' = 'record') {
    if (!canvas) return;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/layout`, {
        method: 'POST',
        body: { changes: direction === 'undo' ? edit.before : edit.after },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setCanvas(data);
      if (direction === 'undo') {
        setUndoStack((items) => items.slice(0, -1));
        setRedoStack((items) => [...items, edit]);
      } else {
        setUndoStack((items) => [...items.slice(-49), edit]);
        setRedoStack((items) => direction === 'redo' ? items.slice(0, -1) : []);
      }
      setNotice(message);
    });
  }

  function createNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canvas) return;
    const title = String(new FormData(event.currentTarget).get('title'));
    void write(async (csrf) => {
      key.current ??= crypto.randomUUID();
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body: { title, type: creatingSubspace ? 'subspace' : 'text', ...placement }, csrfToken: csrf,
        ifMatch: etag(canvas.revision), idempotencyKey: key.current,
      });
      setCanvas(data);
      const newest = data.nodes.at(-1);
      if (newest?.node_type === 'text') open(newest);
      setPlacement(null);
      setCreating(false);
      key.current = null;
      if (creatingSubspace) setNotice('空白子空间已创建');
    });
  }

  function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!selected || text === selected.markdown) return;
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

  const saveDraft = useRef(save);
  useEffect(() => { saveDraft.current = save; });
  useEffect(() => {
    if (!selected || text === selected.markdown || busy || error || tab !== 'canvas') return;
    const timer = window.setTimeout(() => saveDraft.current(), 1000);
    return () => window.clearTimeout(timer);
  }, [selected, text, busy, error, tab]);

  const selectedSubspace = canvas
    ? [...selectedForGroup]
      .map((id) => canvas.nodes.find((node) => node.id === id))
      .find((node) => node?.node_type === 'subspace' && node.child_canvas_id)
    : undefined;
  const edges = canvas?.edges ?? [];
  const previewPositions = new Map(dragPreview.map((position) => [position.node_id, position]));
  const displayNodes = (canvas?.nodes ?? []).map((node) => {
    const position = previewPositions.get(node.id);
    return { ...node, x: position?.x ?? node.x, y: position?.y ?? node.y,
      width: resizePreview?.id === node.id ? resizePreview.width : node.width,
      height: resizePreview?.id === node.id ? resizePreview.height : node.height };
  });
  const nodeById = new Map(displayNodes.map((node) => [node.id, node]));
  const activeNode = selectedForGroup.size === 1 ? nodeById.get([...selectedForGroup][0]) : undefined;
  const bounds = (canvas?.nodes ?? []).reduce((box, node) => ({
    left: Math.min(box.left, node.x), top: Math.min(box.top, node.y),
    right: Math.max(box.right, node.x + node.width), bottom: Math.max(box.bottom, node.y + node.height),
  }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const viewLeft = -view.x / zoom;
  const viewTop = -view.y / zoom;
  const visibleWidth = viewportSize.width / zoom;
  const visibleHeight = viewportSize.height / zoom;
  const mapLeft = Math.min(bounds.left, viewLeft) - 32;
  const mapTop = Math.min(bounds.top, viewTop) - 32;
  const mapWidth = Math.max(bounds.right, viewLeft + visibleWidth) - mapLeft + 32;
  const mapHeight = Math.max(bounds.bottom, viewTop + visibleHeight) - mapTop + 32;

  function centerAt(x: number, y: number, scale = zoom) {
    setView({ zoom: scale, x: viewportSize.width / 2 - x * scale, y: viewportSize.height / 2 - y * scale });
  }

  function zoomBy(factor: number) {
    centerAt(viewLeft + visibleWidth / 2, viewTop + visibleHeight / 2, clampZoom(zoom * factor));
  }

  function fitContent() {
    if (!Number.isFinite(bounds.left)) { setView(initialView); return; }
    const scale = clampZoom(Math.min(
      (viewportSize.width - 80) / (bounds.right - bounds.left),
      (viewportSize.height - 80) / (bounds.bottom - bounds.top), 1,
    ));
    centerAt((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2, scale);
  }
  const localOptions: CanvasNodeOption[] = canvas ? canvas.nodes.map((node) => ({
    id: node.id, title: node.title, canvas_id: canvas.id, node_type: node.node_type ?? 'text',
    child_canvas_id: node.child_canvas_id,
  })) : [];
  const edgeChoices = [...edgeNodeOptions.filter((node) => node.canvas_id !== canvas?.id), ...localOptions];
  const byCanvas = new Map<string, CanvasNodeOption[]>();
  const parentNode = new Map<string, CanvasNodeOption>();
  for (const node of edgeChoices) {
    const siblings = byCanvas.get(node.canvas_id);
    if (siblings) siblings.push(node);
    else byCanvas.set(node.canvas_id, [node]);
    if (node.child_canvas_id) parentNode.set(node.child_canvas_id, node);
  }
  const ancestors: CanvasNodeOption[] = [];
  for (let current = parentNode.get(canvasId); current && !ancestors.includes(current);
    current = parentNode.get(current.canvas_id)) ancestors.unshift(current);

  function displayedEndpoint(id: string, home?: string | null) {
    const direct = nodeById.get(id);
    if (direct) return direct;
    const visited = new Set<string>();
    for (let parent = home; parent && !visited.has(parent);) {
      visited.add(parent);
      const entry = parentNode.get(parent);
      if (!entry) break;
      const proxy = nodeById.get(entry.id);
      if (proxy) return proxy;
      parent = entry.canvas_id;
    }
  }

  function locate(node: CanvasNodeOption) {
    if (node.canvas_id !== canvasId) {
      router.push(`/workspace/spaces/${node.canvas_id}?node=${node.id}`);
      return;
    }
    const target = nodeById.get(node.id);
    if (!target) return;
    setSelectedForGroup(new Set([node.id]));
    setLocatedId(node.id);
    if (target.node_type === 'text') open(target);
    centerAt(target.x + target.width / 2, target.y + target.height / 2);
  }

  function copyNodes() {
    copiedNodes.current = (canvas?.nodes ?? []).filter((node) => selectedForGroup.has(node.id)
      && (node.node_type === 'text' || node.node_type === 'image' || node.node_type === 'file'));
    setCanPaste(copiedNodes.current.length > 0);
    if (copiedNodes.current.length) setNotice(`已复制 ${copiedNodes.current.length} 个节点`);
  }

  function pasteNodes() {
    const sources = copiedNodes.current;
    if (!canvas || !sources.length) return;
    void write(async (csrf) => {
      let revision = canvas.revision;
      const minX = Math.min(...sources.map((node) => node.x));
      const minY = Math.min(...sources.map((node) => node.y));
      const pasted = new Set<string>();
      for (const node of sources) {
        const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
          method: 'POST', csrfToken: csrf, ifMatch: etag(revision), idempotencyKey: crypto.randomUUID(),
          body: { title: `${node.title.slice(0, 115)} 副本`, type: node.node_type, asset_id: node.asset_id,
            markdown: node.markdown, x: clampPosition(viewLeft + 36 + node.x - minX),
            y: clampPosition(viewTop + 36 + node.y - minY) },
        });
        revision = data.revision;
        setCanvas(data);
        const newest = data.nodes.at(-1);
        if (newest) pasted.add(newest.id);
        setSelectedForGroup(new Set(pasted));
      }
      setNotice(`已粘贴 ${pasted.size} 个节点`);
    });
  }

  const selectedOptions = localOptions.filter((node) => selectedForGroup.has(node.id));
  function descendantCount(nodes: CanvasNodeOption[]) {
    const visited = new Set<string>();
    const pending = [...nodes];
    let count = 0;
    while (pending.length) {
      const child = pending.pop()?.child_canvas_id;
      if (!child || visited.has(child)) continue;
      visited.add(child);
      const children = byCanvas.get(child) ?? [];
      count += children.length;
      pending.push(...children);
    }
    return count;
  }
  const descendantTotal = confirmBatchDelete ? descendantCount(selectedOptions) : 0;

  function deleteSelection() {
    if (!canvas || !confirmBatchDelete || !selectedOptions.length) return;
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/delete-nodes`, {
        method: 'POST', csrfToken: csrf, ifMatch: etag(canvas.revision),
        body: { node_ids: selectedOptions.map((node) => node.id), confirmed_descendants: descendantTotal },
      });
      setCanvas(data);
      if (selected && !data.nodes.some((node) => node.id === selected.id)) setSelected(null);
      setConfirmBatchDelete(false);
      setSelectedForGroup(new Set());
      setUndoStack([]);
      setRedoStack([]);
      setNotice('选中节点已删除');
    });
  }

  function renderDirectory(nodes: CanvasNodeOption[], seen: ReadonlySet<string> = new Set()) {
    return <ul aria-label={seen.size ? undefined : '文本节点目录'}>{nodes.map((node) => {
      const child = node.child_canvas_id;
      const isCurrent = node.canvas_id === canvasId;
      return <li key={node.id}>
        <div className="web-canvas-directory-row">
          {isCurrent && <input type="checkbox" aria-label={`选择 ${node.title}`} disabled={busy}
            checked={selectedForGroup.has(node.id)} onChange={(event) => toggleGroup(node.id, event.target.checked)}/>}
          {child ? <Link href={`/workspace/spaces/${child}`}>{node.title}</Link>
            : <button type="button" aria-pressed={isCurrent && selectedForGroup.has(node.id)}
              onClick={() => locate(node)}>{node.title}</button>}
        </div>
        {child && !seen.has(child) && !!byCanvas.get(child)?.length && <details open={child === canvasId || ancestors.some((item) => item.child_canvas_id === child)}>
          <summary>子空间内容</summary>
          {renderDirectory(byCanvas.get(child) ?? [], new Set([...seen, child]))}
        </details>}
      </li>;
    })}</ul>;
  }

  return <section className="web-workspace-module web-journal">
    <nav className="web-canvas-links" aria-label="画布层级">
      <Link href="/workspace/spaces">返回成长空间</Link>
      {space && <Link href={`/workspace/spaces/${space.root_canvas_id}`}>{space.name}</Link>}
      {ancestors.map((node) => <Link key={node.id} href={`/workspace/spaces/${node.child_canvas_id}`}>{node.title}</Link>)}
      {canvas?.parent_canvas_id && <Link href={`/workspace/spaces/${canvas.parent_canvas_id}`}>返回上级画布</Link>}
      <Link className="web-canvas-collaboration" href="/workspace/conversations">AI 协作</Link>
    </nav>
    <div className="web-workspace-views" aria-label="空间视图">
      <button aria-pressed={tab === 'canvas'} onClick={() => setTab('canvas')}>画布</button>
      <button aria-pressed={tab === 'list'} onClick={() => setTab('list')}>计划</button>
      <button aria-pressed={tab === 'timeline'} onClick={() => setTab('timeline')}>时间线</button>
    </div>
    {tab !== 'canvas' && canvas && <WebPlans workspaceId={canvas.workspace_id} view={tab}
      focusPlanId={focusedPlanId}/>}
    {tab === 'canvas' && <>
    <h1>{ancestors.at(-1)?.title ?? space?.name ?? '空间画布'}</h1>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!canvas && !error && <p role="status">正在打开画布…</p>}
    {canvas && <>
      {creating && <form onSubmit={createNode} onChange={() => { key.current = null; }}>
        <label>节点标题<input name="title" required maxLength={120} disabled={busy}/></label>
        <div><button disabled={busy}>{creatingSubspace ? '创建空白子空间' : '创建节点'}</button></div>
      </form>}
      {canvas.nodes.length > 0 && <div className="web-canvas-group">
        <label>子空间名称<input value={groupTitle} maxLength={120} placeholder="子空间" disabled={busy}
          onChange={(event) => setGroupTitle(event.target.value)}/></label>
        <button disabled={busy || !selectedForGroup.size} onClick={groupSelected}>
          创建子空间（已选 {selectedForGroup.size}）
        </button>
        {canvas.parent_canvas_id && <button disabled={busy || !selectedForGroup.size}
          onClick={() => moveSelected(canvas.parent_canvas_id!)}>移回上级画布（已选 {selectedForGroup.size}）</button>}
        {selectedOptions.length > 0 && <><label>目标画布<select value={moveTarget}
          onChange={(event) => setMoveTarget(event.target.value)}>
          <option value="">选取目标</option>
          {space && space.root_canvas_id !== canvasId && <option value={space.root_canvas_id}>{space.name}</option>}
          {edgeChoices.filter((item) => item.child_canvas_id && item.child_canvas_id !== canvasId
            && !selectedForGroup.has(item.id)).map((item) => <option key={item.id} value={item.child_canvas_id!}>{item.title}</option>)}
        </select></label><button disabled={busy || !moveTarget} onClick={() => moveSelected(moveTarget)}>移动所选</button></>}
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
      <div className="web-canvas-stage">
      <div className="web-canvas-zoom" aria-label="画布缩放">
        <button type="button" disabled={busy} onClick={() => zoomBy(1 + .1 / zoom)}>放大</button>
        <button type="button" disabled={busy} onClick={() => zoomBy(1 - .1 / zoom)}>缩小</button>
        <button type="button" disabled={busy} onClick={() => setView(initialView)}>复位视图</button>
        <button type="button" onClick={fitContent}>适配内容</button>
        <button type="button" aria-pressed={selectMode} disabled={busy}
          onClick={() => { setSelectMode(!selectMode); setSelectionRect(null); }}>
          框选模式
        </button>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
      <div className="web-canvas-viewport" ref={viewportRef}
        tabIndex={0} aria-label="画布视野"
        onKeyDown={(event) => {
          if ((event.target as Element).closest('input, textarea, [contenteditable]')) return;
          if (event.key === 'Delete' && selectedForGroup.size) {
            event.preventDefault();
            setConfirmBatchDelete(true);
          }
          if (!(event.ctrlKey || event.metaKey)) return;
          const key = event.key.toLowerCase();
          if (key === 'c' && selectedForGroup.size) { event.preventDefault(); copyNodes(); }
          if (key === 'z' || key === 'y') {
            const redo = key === 'y' || event.shiftKey;
            const edit = (redo ? redoStack : undoStack).at(-1);
            if (edit) {
              event.preventDefault();
              saveLayout(edit, redo ? '已重做布局修改' : '已撤销布局修改', redo ? 'redo' : 'undo');
            }
          }
        }}
        onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
        onDrop={(event) => {
          const file = event.dataTransfer.files[0];
          if (file) { event.preventDefault(); addAsset(file, boardPoint(event) ?? undefined); }
        }}
        onPaste={(event) => {
          if ((event.target as Element).closest('input, textarea, [contenteditable]')) return;
          const image = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'));
          if (image) {
            event.preventDefault();
            addAsset(image, { x: clampPosition(viewLeft + visibleWidth / 2), y: clampPosition(viewTop + visibleHeight / 2) });
          } else if (copiedNodes.current.length && !event.clipboardData.getData('text/plain')) {
            event.preventDefault();
            pasteNodes();
          }
        }}
        onContextMenu={(event) => {
          if ((event.target as Element).closest('.web-canvas-node')) return;
          event.preventDefault();
          setPlacement(boardPoint(event)); setCreatingSubspace(false); setCreating(true); key.current = null;
        }}
        data-selecting={selectMode}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${24 * zoom}px ${24 * zoom}px` }}
        onPointerDown={selectMode ? beginBand : beginPan}
        onPointerMove={selectMode ? moveBand : movePan}
        onPointerUp={selectMode ? endBand : endPan}
        onPointerCancel={selectMode ? endBand : endPan}>
      <div className="web-canvas-board" aria-label="画布" style={{
        transform: `translate(${view.x}px, ${view.y}px) scale(${zoom})`,
      }}>
        <svg className="web-canvas-edges" width={1} height={1} aria-hidden="true">
          <defs>
            <marker id="canvas-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill="#8aa2b2"/>
            </marker>
          </defs>
          {edges.map((edge) => {
            const from = displayedEndpoint(edge.source_node_id, edge.source_canvas_id);
            const to = displayedEndpoint(edge.target_node_id, edge.target_canvas_id);
            if (!from || !to || from.id === to.id) return null;
            const fx = from.x + from.width / 2;
            const fy = from.y + from.height / 2;
            const tx = to.x + to.width / 2;
            const ty = to.y + to.height / 2;
            const dx = tx - fx;
            const dy = ty - fy;
            const fromClip = 1 / Math.max(1, Math.abs(dx) / (from.width / 2), Math.abs(dy) / (from.height / 2));
            const toClip = 1 / Math.max(1, Math.abs(dx) / (to.width / 2), Math.abs(dy) / (to.height / 2));
            const x1 = fx + dx * fromClip;
            const y1 = fy + dy * fromClip;
            const x2 = tx - dx * toClip;
            const y2 = ty - dy * toClip;
            return <g key={edge.id} data-remote={from.id !== edge.source_node_id || to.id !== edge.target_node_id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2}
                markerEnd={edge.relation_type === 'directed' ? 'url(#canvas-arrow)' : undefined}/>
              {edge.label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle">{edge.label}</text>}
            </g>;
          })}
        </svg>
        {displayNodes.map((node) => <div key={node.id} className="web-canvas-node"
          id={`canvas-node-${node.id}`} aria-label={`画布节点 ${node.title}`}
          data-node-type={node.node_type} data-located={locatedId === node.id} data-selected={selectedForGroup.has(node.id)}
          style={{
            left: node.x, top: node.y, zIndex: node.z_index,
            width: resizePreview?.id === node.id ? resizePreview.width : node.width,
            height: resizePreview?.id === node.id ? resizePreview.height : node.height,
          }}
          onPointerDown={(event) => beginDrag(event, node)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={() => { drag.current = null; setDragPreview([]); }}
          onDoubleClick={() => {
            if (node.node_type === 'image') setImagePreview(node);
            if (node.child_canvas_id) router.push(`/workspace/spaces/${node.child_canvas_id}`);
          }}
          onClick={(event) => {
            if (suppressClick.current) { suppressClick.current = false; return; }
            if (event.shiftKey || event.ctrlKey || event.metaKey) {
              toggleGroup(node.id, !selectedForGroup.has(node.id));
              return;
            }
            setSelectedForGroup(new Set([node.id]));
            setRenaming(false);
            if (node.node_type === 'text') open(node);
            if (node.node_type === 'plan_ref' && node.plan_id) {
              setFocusedPlanId(node.plan_id);
              setTab('list');
            }
          }}>
          <strong>{node.title}</strong>
          {node.node_type === 'subspace' ? <>
            <small>子空间 · {(byCanvas.get(node.child_canvas_id ?? '') ?? []).length} 项</small>
            {node.markdown && <p>{node.markdown}</p>}
            <details onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              <summary>预览内容</summary>
              <ul>{(byCanvas.get(node.child_canvas_id ?? '') ?? []).slice(0, 4)
                .map((child) => <li key={child.id}>{child.title}</li>)}</ul>
            </details>
            {node.child_canvas_id && <Link href={`/workspace/spaces/${node.child_canvas_id}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}>进入子空间</Link>}
          </> : node.node_type === 'image' && node.asset_id
            ? <img src={assetDownloadUrl(node.asset_id)} alt={node.title} draggable={false}/>
            : node.node_type === 'file' && node.asset_id
              ? <><small>{node.asset_mime_type === 'application/pdf' ? 'PDF' : node.asset_mime_type}
                {node.asset_size_bytes != null && ` · ${new Intl.NumberFormat('zh-CN', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 }).format(node.asset_size_bytes / 1024)}`}</small>
                {node.asset_created_at && <small>{node.asset_created_at.slice(0, 10)}</small>}
                <a href={assetDownloadUrl(node.asset_id)} target="_blank" rel="noreferrer"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}>下载文件</a></>
              : node.node_type === 'plan_ref'
                ? <><small>计划引用 · {node.plan_status === 'completed' ? '已完成'
                  : node.plan_status === 'in_progress' ? '进行中'
                    : node.plan_status === 'cancelled' ? '已取消' : '待执行'}</small>
                  <small>{node.plan_title ?? '原计划已不可见'}</small>
                  <small>点击查看计划</small>
                  <button type="button" disabled={busy} onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => { event.stopPropagation(); deleteNode(node); }}>删除引用</button></>
                : node.markdown.trim()
                  ? <CanvasMarkdown source={node.markdown}/>
                  : <p>（空内容）</p>}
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
      <div className="web-canvas-toolbar" role="group" aria-label="画布内容">
      <button type="button" disabled={busy || !selectedForGroup.size} onClick={() => setConfirmBatchDelete(true)}>删除所选</button>
      <button type="button" disabled={busy || !selectedForGroup.size} onClick={copyNodes}>复制节点</button>
      <button type="button" disabled={busy || !canPaste} onClick={pasteNodes}>粘贴节点</button>
      <button type="button" disabled={busy || !undoStack.length} onClick={() => {
        const edit = undoStack.at(-1);
        if (edit) saveLayout(edit, '已撤销布局修改', 'undo');
      }}>撤销布局</button>
      <button type="button" disabled={busy || !redoStack.length} onClick={() => {
        const edit = redoStack.at(-1);
        if (edit) saveLayout(edit, '已重做布局修改', 'redo');
      }}>重做布局</button>
      <button disabled={busy} onClick={() => {
        setCreatingSubspace(false); setCreating(!creating || creatingSubspace); setPlacement(null); key.current = null;
      }}>{creating && !creatingSubspace ? '取消新建' : '添加文本节点'}</button>
      <button disabled={busy} onClick={() => {
        setCreatingSubspace(true); setCreating(!creating || !creatingSubspace); setPlacement(null); key.current = null;
      }}>{creating && creatingSubspace ? '取消创建子空间' : '添加空白子空间'}</button>
      <button disabled={busy} onClick={() => nodeFileInput.current?.click()}>添加图片/文件节点</button>
      <input ref={nodeFileInput} type="file" hidden aria-label="上传节点文件"
        accept={`${imageAccept},${fileAccept}`} onChange={addAssetNode}/>
      {planOptions.length > 0 && <span className="web-canvas-plan-ref">
        <label>引用计划<select aria-label="引用计划" value={planRefId} disabled={busy}
          onChange={(event) => setPlanRefId(event.target.value)}>
          <option value="">选择计划</option>
          {planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
        </select></label>
        <button disabled={busy || !planRefId} onClick={addPlanRef}>添加计划引用</button>
      </span>}
      </div>
      {canvas.nodes.length > 0 && <svg className="web-canvas-minimap" role="img" aria-label="画布小地图"
        viewBox={`${mapLeft} ${mapTop} ${mapWidth} ${mapHeight}`} onClick={(event) => {
          const svg = event.currentTarget;
          const inverse = svg.getScreenCTM()?.inverse();
          if (!inverse) return;
          const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
          centerAt(point.x, point.y);
        }}>
        {canvas.nodes.map((node) => <rect key={node.id} x={node.x} y={node.y} width={node.width} height={node.height}/>)}
        <rect className="web-canvas-map-view" x={viewLeft} y={viewTop} width={visibleWidth} height={visibleHeight}/>
      </svg>}
      </div>
      {!canvas.nodes.length && <p>暂无文本节点</p>}
      <WorkspaceSidebar>
        <label>搜索空间内容<input value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)}/></label>
        {renderDirectory(directoryQuery.trim()
          ? edgeChoices.filter((node) => node.title.toLocaleLowerCase().includes(directoryQuery.trim().toLocaleLowerCase()))
          : byCanvas.get(space?.root_canvas_id ?? canvasId) ?? [])}
      </WorkspaceSidebar>
      {imagePreview?.asset_id && <dialog open className="web-canvas-image-preview" aria-label="图片预览">
        <button type="button" onClick={() => setImagePreview(null)}>关闭预览</button>
        <img src={assetDownloadUrl(imagePreview.asset_id)} alt={imagePreview.title}/>
      </dialog>}
      {confirmBatchDelete && <dialog open className="web-canvas-image-preview" aria-label="删除所选节点">
        <p>将删除 {selectedOptions.length} 个选中节点{descendantTotal > 0 && `及其内部 ${descendantTotal} 个节点`}和它们的连线。</p>
        <button type="button" disabled={busy} onClick={deleteSelection}>确认删除所选</button>
        <button type="button" disabled={busy} onClick={() => setConfirmBatchDelete(false)}>取消</button>
      </dialog>}
      {activeNode && <div className="web-canvas-node-actions" aria-label="当前节点操作">
        {renaming ? <form onSubmit={(event) => {
          event.preventDefault();
          saveNodeMetadata(activeNode, { title: String(new FormData(event.currentTarget).get('title')) });
        }}>
          <label>节点新名称<input name="title" required maxLength={120} defaultValue={activeNode.title}/></label>
          <button disabled={busy}>保存名称</button>
          <button type="button" onClick={() => setRenaming(false)}>取消重命名</button>
        </form> : <button type="button" onClick={() => setRenaming(true)}>重命名节点</button>}
        {(activeNode.node_type === 'image' || activeNode.node_type === 'file') && <label>替换资源
          <input type="file" disabled={busy} aria-label="替换资源" accept={activeNode.node_type === 'image' ? imageAccept : fileAccept}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) saveNodeMetadata(activeNode, { file });
            }}/>
        </label>}
      </div>}
      {edges.length > 0 && <ul aria-label="画布连线">
        {edges.map((edge) => {
          const fromNode = nodeById.get(edge.source_node_id);
          const toNode = nodeById.get(edge.target_node_id);
          const from = fromNode?.title ?? edge.source_node_title ?? '其他画布节点';
          const to = toNode?.title ?? edge.target_node_title ?? '其他画布节点';
          const remoteCanvas = !fromNode ? edge.source_canvas_id : !toNode ? edge.target_canvas_id : null;
          return <li key={edge.id}>
            <span>{from} → {to}{edge.label ? `（${edge.label}）` : ''}
              {remoteCanvas && <>（其他画布 <Link href={`/workspace/spaces/${remoteCanvas}?node=${!fromNode ? edge.source_node_id : edge.target_node_id}`}>定位</Link>）</>}
            </span>
            <form key={`${edge.source_node_id}-${edge.target_node_id}`} onSubmit={(event) => saveEdge(edge, event)}>
              <label>修改起点<select name="source" defaultValue={edge.source_node_id} disabled={busy}>
                {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
              </select></label>
              <label>修改终点<select name="target" defaultValue={edge.target_node_id} disabled={busy}>
                {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
              </select></label>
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
        {readingNode ? <CanvasMarkdown source={text}/> : <label>文本内容<textarea rows={10} value={text} disabled={busy} onChange={(event) => {
          setText(event.target.value); setError('');
        }}/></label>}
        <div className="web-canvas-node-actions">
          <button disabled={busy}>保存文本</button>
          <button type="button" onClick={() => setReadingNode(!readingNode)}>{readingNode ? '返回编辑' : '放大阅读'}</button>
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
