'use client';

import { WorkspaceSidebar } from '@/components/shell/WorkspaceSidebar';

import Link from 'next/link';
import { DiaryBodyEditor } from '@/features/journal/DiaryBodyEditor';
import { File as FileIcon, FileText, Image as ImageIcon, Layers, MoreHorizontal, Clipboard, LayoutGrid, Folder, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  memo, useEffect, useRef, useState, type ChangeEvent, type FormEvent,
  type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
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
type CreateType = 'text' | 'subspace' | 'plan_ref';
type CreateDraft = {
  type: CreateType; boardX: number; boardY: number; screenX: number; screenY: number;
};
type ContextMenuState =
  | { kind: 'create'; x: number; y: number; boardX: number; boardY: number }
  | { kind: 'node'; id: string; x: number; y: number };
type EdgeForm = {
  label: string; relation: 'related' | 'directed'; lineStyle: 'solid' | 'dashed'; source: string; target: string;
};
type ConnectDraft = { sourceId: string; x1: number; y1: number; x2: number; y2: number };

/** Keep a floating menu inside the window without moving the artboard. */
function clampMenuPoint(x: number, y: number, width = 210, height = 250) {
  const maxX = Math.max(8, window.innerWidth - width - 10);
  const maxY = Math.max(8, window.innerHeight - height - 10);
  return { x: Math.min(Math.max(8, x), maxX), y: Math.min(Math.max(8, y), maxY) };
}

export function WebCanvas({ canvasId, focusNodeId }: { canvasId: string; focusNodeId?: string }) {
  const router = useRouter();
  const [canvas, setCanvas] = useState<CanvasEntry | null>(null);
  const [selected, setSelected] = useState<TextNodeEntry | null>(null);
  const [text, setText] = useState('');
  const [readingNode, setReadingNode] = useState(false);
  const [space, setSpace] = useState<SpaceEntry | null>(null);
  const [imagePreview, setImagePreview] = useState<TextNodeEntry | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [confirmNodeDelete, setConfirmNodeDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bodySaved, setBodySaved] = useState(false);
  const [cutTarget, setCutTarget] = useState<{ kind: 'node' | 'edge'; id: string } | null>(null);
  const [cutTrail, setCutTrail] = useState<{ x: number; y: number }[]>([]);
  const cut = useRef<{ x: number; y: number; previousX: number; previousY: number; moved: boolean } | null>(null);
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'canvas' | 'list' | 'timeline'>('canvas');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDialog, setGroupDialog] = useState(false);
  const [moveDialog, setMoveDialog] = useState(false);
  const [moveTarget, setMoveTarget] = useState('');
  const [selectedForGroup, setSelectedForGroup] = useState<Set<string>>(new Set());
  const [planOptions, setPlanOptions] = useState<PlanEntry[]>([]);
  const [edgeNodeOptions, setEdgeNodeOptions] = useState<CanvasNodeOption[]>([]);
  const [planRefId, setPlanRefId] = useState('');
  const [focusedPlanId, setFocusedPlanId] = useState<string | null>(null);
  const viewportKey = `zhitu:canvas-view:${canvasId}`;
  const [view, setView] = useState(initialView);
  const [viewReady, setViewReady] = useState(false);
  const { zoom } = view;
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [locatedId, setLocatedId] = useState<string | null>(null);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [resizePreview, setResizePreview] = useState<{ id: string; width: number; height: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<NodePosition[]>([]);
  const [undoStack, setUndoStack] = useState<LayoutEdit[]>([]);
  const [redoStack, setRedoStack] = useState<LayoutEdit[]>([]);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [createDraft, setCreateDraft] = useState<CreateDraft | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [edgeDialog, setEdgeDialog] = useState(false);
  const [edgeSource, setEdgeSource] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('');
  const [edgeType, setEdgeType] = useState<'related' | 'directed'>('related');
  const [edgeEditor, setEdgeEditor] = useState<{ id: string; x: number; y: number } | null>(null);
  const [edgeForm, setEdgeForm] = useState<EdgeForm>({ label: '', relation: 'related', lineStyle: 'solid', source: '', target: '' });
  const [quickSource, setQuickSource] = useState<string | null>(null);
  const [hoverTarget, setHoverTarget] = useState<string | null>(null);
  const [connectDraft, setConnectDraft] = useState<ConnectDraft | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const band = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const bandMoved = useRef(false);
  const dismissingCanvasMenu = useRef(false);
  const resize = useRef<{
    node: TextNodeEntry; startX: number; startY: number;
    width: number; height: number; lastWidth: number; lastHeight: number;
  } | null>(null);
  const key = useRef<string | null>(null);
  const drag = useRef<{
    startClientX: number; startClientY: number; before: NodePosition[]; after: NodePosition[];
  } | null>(null);
  const connect = useRef<{ sourceId: string; startX: number; startY: number } | null>(null);
  const suppressClick = useRef(false);
  const nodeFileInput = useRef<HTMLInputElement | null>(null);
  const pendingPoint = useRef<{ x: number; y: number } | null>(null);
  const copiedNodes = useRef<TextNodeEntry[]>([]);
  const [canPaste, setCanPaste] = useState(false);
  const canvasPath = `/canvases/${encodeURIComponent(canvasId)}` as const;
  const focusedNode = useRef<string | undefined>(undefined);

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(viewportKey);
      if (stored) {
        const saved = JSON.parse(stored) as typeof initialView | null;
        if (saved && [saved.x, saved.y, saved.zoom].every(Number.isFinite)) {
          setView({ ...saved, zoom: clampZoom(saved.zoom) });
        }
      }
    } catch { /* storage can be unavailable in a restricted browser */ }
    setViewReady(true);
  }, [viewportKey]);

  useEffect(() => {
    if (!viewReady) return;
    try { window.sessionStorage.setItem(viewportKey, JSON.stringify(view)); }
    catch { /* the current view remains usable without storage */ }
  }, [view, viewReady, viewportKey]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewportSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(viewport);
    const wheel = (event: WheelEvent) => {
      const target = (event.target as Element).closest<HTMLElement>('textarea, input, select, .web-canvas-markdown');
      if (target && (!target.classList.contains('web-canvas-markdown')
        || target.scrollHeight > target.clientHeight || target.scrollWidth > target.clientWidth)) return;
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
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 4200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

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
      ...current,
      x: Math.max(280, viewportSize.width - 380) / 2 - (node.x + node.width / 2) * current.zoom,
      y: viewportSize.height / 2 - (node.y + node.height / 2) * current.zoom,
    }));
    if (node.node_type === 'text') open(node);
    else setInspectorOpen(true);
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

  useEffect(() => {
    // Structural operations move nodes to another canvas; their editor must not linger.
    if (!canvas || !selected) return;
    if (!canvas.nodes.some((node) => node.id === selected.id)) {
      setSelected(null);
      setInspectorOpen(false);
      setConfirmNodeDelete(false);
    }
  }, [canvas, selected]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      cut.current = null;
      setCutTrail([]);
      setCutTarget(null);
      setContextMenu(null);
      setCreateDraft(null);
      setMoreOpen(false);
      setEdgeEditor(null);
      setEdgeDialog(false);
      setGroupDialog(false);
      setMoveDialog(false);
      setConfirmBatchDelete(false);
      setConfirmNodeDelete(false);
      setImagePreview(null);
      setQuickSource(null);
      setHoverTarget(null);
      setConnectDraft(null);
      connect.current = null;
      setRenaming(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!contextMenu && !createDraft && !moreOpen && !edgeEditor && !edgeDialog) return;
    const dismiss = (event: PointerEvent) => {
      if ((event.target as Element).closest(
        '.web-canvas-menu, .web-canvas-create, .web-canvas-more, .web-canvas-edge-editor, .web-canvas-modal',
      )) return;
      setContextMenu(null);
      setCreateDraft(null);
      setMoreOpen(false);
      setEdgeEditor(null);
      setEdgeDialog(false);
    };
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [contextMenu, createDraft, moreOpen, edgeEditor, edgeDialog]);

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
    if (selected && selected.id !== node.id && text !== selected.markdown) {
      setError('当前卡片还有未保存的内容，请保存后再切换。');
      return;
    }
    if (selected?.id === node.id) {
      setInspectorOpen(true);
      return;
    }
    setSelected(node);
    setText(node.markdown);
    setBodySaved(false);
    setReadingNode(false);
    setRenaming(false);
    setConfirmNodeDelete(false);
    setInspectorOpen(true);
    setNotice('');
  }

  function closeInspector() {
    setInspectorOpen(false);
    setRenaming(false);
    setConfirmNodeDelete(false);
  }

  function addAssetNode(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    const point = pendingPoint.current;
    pendingPoint.current = null;
    if (file) addAsset(file, point ?? undefined);
  }

  function addAsset(file: File, point?: { x: number; y: number }) {
    if (!canvas) return;
    const index = canvas.nodes.length;
    // Keep quick-created nodes left of the inspector column so they stay reachable.
    const target = point ?? {
      x: clampPosition(viewLeft + 80 + (index % 2) * 260),
      y: clampPosition(viewTop + 80 + Math.floor(index / 2) * 200),
    };
    void write(async (csrf) => {
      const asset = await uploadAsset(file, csrf);
      const type = asset.mime_type.startsWith('image/') ? 'image' : 'file';
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body: { title: asset.file_name.slice(0, 120), type, asset_id: asset.id, x: target.x, y: target.y },
        csrfToken: csrf, ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setNotice('文件节点已添加');
    });
  }

  function createFromSelected(mode: 'copy' | 'share') {
    if (!canvas || !selected) return;
    void write(async (csrf) => {
      const body = mode === 'copy'
        ? { title: `${selected.title} 副本`, markdown: selected.markdown, x: clampPosition(selected.x + 32), y: clampPosition(selected.y + 32) }
        : { title: `${selected.title} 引用`, content_id: selected.content_id, x: clampPosition(selected.x + 32), y: clampPosition(selected.y + 32) };
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body, csrfToken: csrf,
        ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
      });
      setCanvas(data);
      setSelected(null);
      setInspectorOpen(false);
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
      setInspectorOpen(false);
      setConfirmNodeDelete(false);
      setSelectedForGroup(new Set());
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
    if (busy || event.button !== 0
      || quickSource || (event.target as Element).closest('a, button, input, textarea, select, summary, .web-canvas-markdown, .web-canvas-resize')) return;
    viewportRef.current?.focus({ preventScroll: true });
    if (event.shiftKey || event.ctrlKey || event.metaKey) return;
    const before = (selectedForGroup.has(node.id)
      ? canvas?.nodes.filter((item) => selectedForGroup.has(item.id)) ?? [node]
      : [node]).map((item) => ({ node_id: item.id, x: item.x, y: item.y }));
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
    return {
      x: clampPosition((event.clientX - rect.left - view.x) / zoom),
      y: clampPosition((event.clientY - rect.top - view.y) / zoom),
    };
  }

  function beginBand(event: ReactPointerEvent<HTMLDivElement>) {
    bandMoved.current = false;
    dismissingCanvasMenu.current = !!(contextMenu || createDraft || edgeEditor || moreOpen);
    if (quickSource || busy || event.button !== 0
      || (event.target as Element).closest('.web-canvas-node, .web-canvas-edge-hit')) return;
    const point = boardPoint(event);
    if (!point) return;
    band.current = { startX: point.x, startY: point.y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveBand(event: ReactPointerEvent<HTMLDivElement>) {
    const current = band.current;
    const point = boardPoint(event);
    if (!current || !point || !canvas) return;
    if (!current.moved && Math.hypot(point.x - current.startX, point.y - current.startY) * zoom < 5) return;
    current.moved = true;
    setInspectorOpen(false);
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
    bandMoved.current = band.current?.moved ?? false;
    band.current = null;
    setSelectionRect(null);
  }

  function beginPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 1) return;
    event.preventDefault();
    pan.current = {
      x: event.clientX, y: event.clientY,
      left: view.x, top: view.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const current = pan.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    setView({ zoom, x: current.left + dx, y: current.top + dy });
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

  function moveSelected(targetId: string, ids = selectedForGroup) {
    if (!canvas || !targetId || ids.size === 0) return;
    const toParent = targetId === canvas.parent_canvas_id;
    const positions = [...ids].map((id) => {
      const node = canvas.nodes.find((item) => item.id === id);
      return { node_id: id, x: clampPosition((node?.x ?? 40) + 40), y: clampPosition((node?.y ?? 40) + 40) };
    });
    void write(async (csrf) => {
      await v1Fetch<unknown>(`${canvasPath}/move-nodes`, {
        method: 'POST',
        body: { target_canvas_id: targetId, positions },
        csrfToken: csrf, ifMatch: etag(canvas.revision),
      });
      setMoveDialog(false);
      setMoveTarget('');
      setNotice(toParent ? '节点已移回上级画布' : '节点已移动');
      router.push(`/workspace/spaces/${targetId}`);
    });
  }

  function ungroupSelected(subspace = selectedSubspace) {
    if (!canvas) return;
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
      setGroupDialog(false);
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
      setEdgeDialog(false);
      setNotice('连线已创建');
    });
  }

  function createEdge(sourceId: string, targetId: string) {
    if (!canvas || sourceId === targetId || canvas.edges?.some((edge) =>
      edge.relation_type === 'related' && ((edge.source_node_id === sourceId && edge.target_node_id === targetId)
        || (edge.source_node_id === targetId && edge.target_node_id === sourceId)))) return;
    void write(async (csrf) => {
      await v1Fetch(`/canvases/${encodeURIComponent(canvasId)}/edges`, {
        method: 'POST',
        body: { source_node_id: sourceId, target_node_id: targetId, relation_type: 'related' },
        csrfToken: csrf,
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setNotice('连线已创建');
    });
  }

  function openEdgeEditor(edge: EdgeEntry, clientX: number, clientY: number) {
    const point = clampMenuPoint(clientX - 12, clientY + 12, 280, 380);
    setEdgeEditor({ id: edge.id, x: point.x, y: point.y });
    setEdgeForm({
      label: edge.label ?? '', relation: edge.relation_type ?? 'related', lineStyle: edge.line_style ?? 'solid',
      source: edge.source_node_id, target: edge.target_node_id,
    });
    setContextMenu(null);
    setEdgeDialog(false);
  }

  function saveEdgeFromEditor() {
    const edge = edges.find((item) => item.id === edgeEditor?.id);
    if (!edge || !canvas) return;
    void write(async (csrf) => {
      await v1Fetch(`/edges/${edge.id}`, {
        method: 'PATCH', csrfToken: csrf,
        body: {
          label: edgeForm.label.trim() || null, relation_type: edgeForm.relation, line_style: edgeForm.lineStyle,
          source_node_id: edgeForm.source, target_node_id: edgeForm.target,
        },
      });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setEdgeEditor(null);
      setNotice('连线已更新');
    });
  }

  function deleteEdge(id: string) {
    void write(async (csrf) => {
      await v1Fetch<void>(`/edges/${encodeURIComponent(id)}`, { method: 'DELETE', csrfToken: csrf });
      const { data } = await v1Fetch<CanvasEntry>(canvasPath);
      setCanvas(data);
      setEdgeEditor(null);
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

  function createNode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!canvas || !createDraft) return;
    const draft = createDraft;
    const form = event ? new FormData(event.currentTarget) : null;
    const plan = planOptions.find((option) => option.id === planRefId);
    const title = draft.type === 'plan_ref'
      ? plan?.title ?? '计划'
      : String(form?.get('title') ?? '').trim();
    if (!title) return;
    void write(async (csrf) => {
      key.current ??= crypto.randomUUID();
      const body: Record<string, unknown> = {
        title, type: draft.type, x: draft.boardX, y: draft.boardY,
      };
      if (draft.type === 'plan_ref') body.plan_id = planRefId;
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', body, csrfToken: csrf,
        ifMatch: etag(canvas.revision), idempotencyKey: key.current,
      });
      setCanvas(data);
      const newest = data.nodes.at(-1);
      setCreateDraft(null);
      key.current = null;
      if (draft.type === 'text' && newest) open(newest);
      if (draft.type === 'subspace') setNotice('空白子空间已创建');
      if (draft.type === 'plan_ref') { setPlanRefId(''); setNotice('计划引用已添加'); }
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
      setBodySaved(true);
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
    return {
      ...node, x: position?.x ?? node.x, y: position?.y ?? node.y,
      width: resizePreview?.id === node.id ? resizePreview.width : node.width,
      height: resizePreview?.id === node.id ? resizePreview.height : node.height,
    };
  });
  const nodeById = new Map(displayNodes.map((node) => [node.id, node]));
  const singleSelectedNode = selectedForGroup.size === 1 ? nodeById.get([...selectedForGroup][0]) : undefined;
  const selectedTextNode = selected ? nodeById.get(selected.id) ?? selected : undefined;
  const inspectorNode = inspectorOpen ? selectedTextNode ?? singleSelectedNode : undefined;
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
    else { setInspectorOpen(true); }
    // Keep the located node in the area left of the inspector panel.
    setView({
      zoom,
      x: Math.max(280, viewportSize.width - 380) / 2 - (target.x + target.width / 2) * zoom,
      y: viewportSize.height / 2 - (target.y + target.height / 2) * zoom,
    });
  }

  function copyNodes(ids: Set<string> = selectedForGroup) {
    copiedNodes.current = (canvas?.nodes ?? []).filter((node) => ids.has(node.id)
      && (node.node_type === 'text' || node.node_type === 'image' || node.node_type === 'file'));
    setCanPaste(copiedNodes.current.length > 0);
    if (copiedNodes.current.length) setNotice(`已复制 ${copiedNodes.current.length} 个节点`);
  }

  function pasteText(markdown: string, point: { x: number; y: number }) {
    if (!canvas || !markdown.trim()) return;
    const title = markdown.trim().split(/\r?\n/, 1)[0].replace(/^#+\s+/, '').slice(0, 120);
    void write(async (csrf) => {
      const { data } = await v1Fetch<CanvasEntry>(`${canvasPath}/nodes`, {
        method: 'POST', csrfToken: csrf, ifMatch: etag(canvas.revision), idempotencyKey: crypto.randomUUID(),
        body: { type: 'text', title: title || '粘贴的文本', markdown, ...point },
      });
      setCanvas(data);
      setNotice('已粘贴文本');
    });
  }

  async function pasteClipboard(point: { x: number; y: number }) {
    if (copiedNodes.current.length) { pasteNodes(point); return; }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((entry) => entry.startsWith('image/'));
        if (type) {
          const blob = await item.getType(type);
          addAsset(new File([blob], `剪贴板图片.${type.split('/')[1].replace('jpeg', 'jpg')}`, { type }), point);
          return;
        }
      }
      const item = items.find((entry) => entry.types.includes('text/plain'));
      if (item) pasteText(await (await item.getType('text/plain')).text(), point);
    } catch {
      setError('暂时无法读取剪贴板，请在画布内使用 Ctrl / ⌘ + V。');
    }
  }

  function pasteNodes(point = { x: viewLeft + 36, y: viewTop + 36 }) {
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
          body: {
            title: `${node.title.slice(0, 115)} 副本`, type: node.node_type, asset_id: node.asset_id,
            markdown: node.markdown, x: clampPosition(point.x + node.x - minX),
            y: clampPosition(point.y + node.y - minY),
          },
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

  function beginConnect(event: ReactPointerEvent<HTMLButtonElement>, node: TextNodeEntry) {
    if (busy || quickSource || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = { x: node.x + node.width, y: node.y + node.height / 2 };
    connect.current = { sourceId: node.id, startX: start.x, startY: start.y };
    setConnectDraft({ sourceId: node.id, x1: start.x, y1: start.y, x2: start.x, y2: start.y });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveConnect(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = connect.current;
    if (!current) return;
    event.stopPropagation();
    const point = boardPoint(event);
    if (!point) return;
    setConnectDraft({ sourceId: current.sourceId, x1: current.startX, y1: current.startY, x2: point.x, y2: point.y });
  }

  function endConnect(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = connect.current;
    connect.current = null;
    setConnectDraft(null);
    if (!current) return;
    event.stopPropagation();
    const target = (document.elementFromPoint(event.clientX, event.clientY) as Element | null)
      ?.closest('[data-node-id]')?.getAttribute('data-node-id');
    if (target && target !== current.sourceId) createEdge(current.sourceId, target);
  }

  function cancelConnect() {
    connect.current = null;
    setQuickSource(null);
    setHoverTarget(null);
    setConnectDraft(null);
  }

  function moveCut(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = cut.current;
    if (!gesture || !(event.buttons & 2)) return;
    const { clientX: x, clientY: y } = event;
    if (!gesture.moved && Math.hypot(x - gesture.x, y - gesture.y) < 8) return;
    if (!gesture.moved) {
      gesture.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      cancelConnect();
      setEdgeEditor(null);
    }
    if (!cutTarget) {
      const distance = Math.hypot(x - gesture.previousX, y - gesture.previousY);
      const samples = Math.min(800, Math.max(1, Math.ceil(distance / 4)));
      for (let step = 0; step <= samples; step++) {
        const ratio = step / samples;
        const hit = document.elementFromPoint(
          gesture.previousX + (x - gesture.previousX) * ratio,
          gesture.previousY + (y - gesture.previousY) * ratio,
        )?.closest('[data-node-id], [data-edge-id]');
        if (!hit || !event.currentTarget.contains(hit)) continue;
        const node = hit.getAttribute('data-node-id');
        const edge = hit.getAttribute('data-edge-id');
        if (node) setCutTarget({ kind: 'node', id: node });
        else if (edge) setCutTarget({ kind: 'edge', id: edge });
        break;
      }
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const start = { x: gesture.x - rect.left, y: gesture.y - rect.top };
    setCutTrail((points) => [...(points.length ? points.slice(-140) : [start]), { x: x - rect.left, y: y - rect.top }]);
    gesture.previousX = x;
    gesture.previousY = y;
  }

  function startQuickConnect(event: ReactMouseEvent<HTMLDivElement>, node: TextNodeEntry) {
    if ((event.target as Element).closest('a, button, input, textarea, summary')
      || window.getSelection()?.toString()) return;
    event.preventDefault();
    event.stopPropagation();
    if (quickSource) { cancelConnect(); return; }
    if (busy) return;
    setContextMenu(null);
    setEdgeEditor(null);
    setInspectorOpen(false);
    setSelectedForGroup(new Set([node.id]));
    setQuickSource(node.id);
    const point = boardPoint(event) ?? { x: node.x + node.width, y: node.y + node.height / 2 };
    updateQuickConnect(node, point);
  }

  function updateQuickConnect(node: TextNodeEntry, point: { x: number; y: number }) {
    const cx = node.x + node.width / 2;
    const cy = node.y + node.height / 2;
    const dx = point.x - cx;
    const dy = point.y - cy;
    const relativeDistance = Math.max(Math.abs(dx) / (node.width / 2), Math.abs(dy) / (node.height / 2));
    if (relativeDistance <= 1) {
      const x = node.x + node.width;
      setConnectDraft({ sourceId: node.id, x1: x, y1: cy, x2: x + 18 / zoom, y2: cy });
      return;
    }
    setConnectDraft({
      sourceId: node.id, x1: cx + dx / relativeDistance, y1: cy + dy / relativeDistance,
      x2: point.x, y2: point.y,
    });
  }

  function openCreateMenu(clientX: number, clientY: number, boardX: number, boardY: number) {
    const point = clampMenuPoint(clientX, clientY, 216, 256);
    setContextMenu({ kind: 'create', x: point.x, y: point.y, boardX, boardY });
    setCreateDraft(null);
    setMoreOpen(false);
    setEdgeEditor(null);
  }

  function openToolbarCreate(event: { clientX: number; clientY: number }) {
    const index = canvas?.nodes.length ?? 0;
    const point = {
      x: clampPosition(viewLeft + 80 + (index % 2) * 260),
      y: clampPosition(viewTop + 80 + Math.floor(index / 2) * 200),
    };
    openCreateMenu(event.clientX || (viewportRef.current?.getBoundingClientRect().left ?? 0) + 16,
      event.clientY || (viewportRef.current?.getBoundingClientRect().top ?? 0) + 16, point.x, point.y);
  }

  function startCreate(type: CreateType) {
    if (!contextMenu || contextMenu.kind !== 'create') return;
    const point = clampMenuPoint(contextMenu.x, contextMenu.y - 12, 250, 180);
    key.current = null;
    setCreateDraft({
      type, boardX: contextMenu.boardX, boardY: contextMenu.boardY,
      screenX: point.x, screenY: point.y,
    });
    setContextMenu(null);
  }

  function startAssetFromMenu(accept: string) {
    if (!contextMenu || contextMenu.kind !== 'create') return;
    pendingPoint.current = { x: contextMenu.boardX, y: contextMenu.boardY };
    setContextMenu(null);
    if (nodeFileInput.current) {
      nodeFileInput.current.accept = accept;
      nodeFileInput.current.click();
    }
  }

  function openNodeRename(node: TextNodeEntry) {
    setSelectedForGroup(new Set([node.id]));
    open(node);
    setRenaming(true);
    setContextMenu(null);
  }

  function openNodeMenu(event: ReactMouseEvent<HTMLButtonElement>, node: TextNodeEntry) {
    event.preventDefault();
    event.stopPropagation();
    if (!selectedForGroup.has(node.id)) setSelectedForGroup(new Set([node.id]));
    const anchor = event.currentTarget.getBoundingClientRect();
    const point = clampMenuPoint(anchor.left, anchor.bottom, 220, 320);
    setContextMenu({ kind: 'node', id: node.id, x: point.x, y: point.y });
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
      setInspectorOpen(false);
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
          {child ? <Link href={`/workspace/spaces/${child}`} aria-current={child === canvasId ? 'page' : undefined}><Folder size={16} aria-hidden="true"/>{node.title}</Link>
            : <button type="button" aria-pressed={isCurrent && selectedForGroup.has(node.id)}
              onClick={() => locate(node)}>{node.node_type === 'image' ? <ImageIcon size={15} aria-hidden="true"/> : <FileText size={15} aria-hidden="true"/>}{node.title}</button>}
        </div>
        {child && !seen.has(child) && !!byCanvas.get(child)?.length && <details open={child === canvasId || ancestors.some((item) => item.child_canvas_id === child)}>
          <summary>子空间内容</summary>
          {renderDirectory(byCanvas.get(child) ?? [], new Set([...seen, child]))}
        </details>}
      </li>;
    })}</ul>;
  }

  const pageTitle = ancestors.at(-1)?.title ?? space?.name ?? '空间画布';
  const cutNode = cutTarget?.kind === 'node' ? canvas?.nodes.find((node) => node.id === cutTarget.id) : undefined;
  const cuttingSpace = cutNode?.node_type === 'subspace';
  const menuNode = contextMenu?.kind === 'node' ? nodeById.get(contextMenu.id) : undefined;
  const edgeEditorEntry = edgeEditor ? edges.find((edge) => edge.id === edgeEditor.id) : undefined;
  const edgeRemoteFrom = edgeEditorEntry && !nodeById.get(edgeEditorEntry.source_node_id);
  const edgeRemoteTo = edgeEditorEntry && !nodeById.get(edgeEditorEntry.target_node_id);
  const edgeRemoteCanvas = edgeEditorEntry
    ? (edgeRemoteFrom ? edgeEditorEntry.source_canvas_id : edgeRemoteTo ? edgeEditorEntry.target_canvas_id : null)
    : null;
  const edgeRemoteNode = edgeEditorEntry
    ? (edgeRemoteFrom ? edgeEditorEntry.source_node_id : edgeRemoteTo ? edgeEditorEntry.target_node_id : null)
    : null;

  return <section className="web-canvas-page">
    <header className="web-canvas-topbar">
      <nav className="web-canvas-breadcrumb" aria-label="画布层级">
        <Link className="web-canvas-crumb-root" href="/workspace/spaces" aria-label="返回成长空间"><ArrowLeft size={19} aria-hidden="true"/></Link><span>成长空间</span>
        {space && (ancestors.length
          ? <><span className="web-canvas-crumb"><span aria-hidden="true">/</span>
            <Link href={`/workspace/spaces/${space.root_canvas_id}`}>{space.name}</Link></span></>
          : <span className="web-canvas-crumb"><span aria-hidden="true">/</span>
            <span className="web-canvas-crumb-current" aria-current="page">{space.name}</span></span>)}
        {ancestors.slice(0, -1).map((node) => <span key={node.id} className="web-canvas-crumb">
          <span aria-hidden="true">/</span>
          <Link href={`/workspace/spaces/${node.child_canvas_id}`}>{node.title}</Link>
        </span>)}
        {ancestors.length > 0 && <span className="web-canvas-crumb">
          <span aria-hidden="true">/</span>
          <span className="web-canvas-crumb-current" aria-current="page">{pageTitle}</span>
        </span>}
        {canvas?.parent_canvas_id && <Link className="web-canvas-up"
          href={`/workspace/spaces/${canvas.parent_canvas_id}`}>返回上级画布</Link>}
      </nav>
      <strong className="web-canvas-heading">{pageTitle}</strong>
      <div className="web-canvas-views" role="group" aria-label="空间视图">
        <button type="button" aria-pressed={tab === 'canvas'} onClick={() => setTab('canvas')}>画布</button>
        <button type="button" aria-pressed={tab === 'list'} onClick={() => setTab('list')}>计划</button>
        <button type="button" aria-pressed={tab === 'timeline'} onClick={() => setTab('timeline')}>时间线</button>
      </div>
      <Link className="web-canvas-collaboration" href="/workspace/conversations">AI 协作</Link>
      {tab === 'canvas' && canvas && <div className="web-canvas-more">
        <button type="button" aria-label="画布更多操作" aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}><MoreHorizontal size={18}/></button>
        {moreOpen && <div className="web-canvas-more-menu" role="menu" aria-label="更多画布操作"
          onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" role="menuitem" aria-label="新建节点" disabled={busy} onClick={openToolbarCreate}>新建节点</button>
          <button type="button" role="menuitem" disabled={busy} onClick={() => { fitContent(); setMoreOpen(false); }}>适配内容</button>
          <button type="button" role="menuitem" disabled={busy} onClick={() => { setView(initialView); setMoreOpen(false); }}>复位视图</button>
          <button type="button" role="menuitem" disabled={busy || !selectedForGroup.size}
            onClick={() => { copyNodes(); setMoreOpen(false); }}>复制节点</button>
          <button type="button" role="menuitem" disabled={busy || !canPaste}
            onClick={() => { pasteNodes(); setMoreOpen(false); }}>粘贴节点</button>
          <button type="button" role="menuitem" disabled={busy || !undoStack.length}
            onClick={() => {
              const edit = undoStack.at(-1);
              if (edit) saveLayout(edit, '已撤销布局修改', 'undo');
              setMoreOpen(false);
            }}>撤销布局</button>
          <button type="button" role="menuitem" disabled={busy || !redoStack.length}
            onClick={() => {
              const edit = redoStack.at(-1);
              if (edit) saveLayout(edit, '已重做布局修改', 'redo');
              setMoreOpen(false);
            }}>重做布局</button>
          <button type="button" role="menuitem" disabled={busy || edgeChoices.length < 2}
            onClick={() => { setEdgeDialog(true); setMoreOpen(false); setEdgeEditor(null); }}>新建连线…</button>
          <button type="button" role="menuitem" disabled={busy}
            onClick={() => { pendingPoint.current = null;
              setMoreOpen(false);
              if (nodeFileInput.current) {
                nodeFileInput.current.accept = `${imageAccept},${fileAccept}`;
                nodeFileInput.current.click();
              } }}>
            上传图片或文件
          </button>
        </div>}
      </div>}
    </header>
    <h1 className="web-canvas-page-title">{pageTitle}</h1>
    {tab === 'canvas' && <>
      {error && <p className="web-canvas-toast is-error" role="alert">{error}</p>}
      {notice && <p className="web-canvas-toast" role="status">{notice}</p>}
      {!canvas && !error && <p className="web-canvas-loading" role="status">正在打开画布…</p>}
      {canvas && <div className="web-canvas-stage">
        <div className="web-canvas-viewport" ref={viewportRef}
          tabIndex={0} aria-label="画布视野"
          onKeyDown={(event) => {
            if ((event.target as Element).closest('input, textarea, select, [contenteditable]')) return;
            if (event.key === 'Delete' && selectedForGroup.size) {
              event.preventDefault();
              setConfirmBatchDelete(true);
            }
            if (!(event.ctrlKey || event.metaKey)) return;
            const keyName = event.key.toLowerCase();
            if (keyName === 'c' && selectedForGroup.size && !window.getSelection()?.toString()) { event.preventDefault(); copyNodes(); }
            if (keyName === 'v' && copiedNodes.current.length) { event.preventDefault(); pasteNodes(); }
            if (keyName === 'z' || keyName === 'y') {
              const redo = keyName === 'y' || event.shiftKey;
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
            if ((event.target as Element).closest('input, textarea, select, [contenteditable]')) return;
            const image = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'));
            if (image) {
              event.preventDefault();
              addAsset(image, { x: clampPosition(viewLeft + visibleWidth / 2), y: clampPosition(viewTop + visibleHeight / 2) });
            } else {
              const plain = event.clipboardData.getData('text/plain');
              if (plain) {
                event.preventDefault();
                pasteText(plain, { x: clampPosition(viewLeft + visibleWidth / 2), y: clampPosition(viewTop + visibleHeight / 2) });
              }
            }
          }}
          onClick={(event) => {
            if ((event.target as Element).closest('.web-canvas-node, .web-canvas-edge-hit') || bandMoved.current) return;
            if (quickSource) { cancelConnect(); return; }
            if (dismissingCanvasMenu.current) return;
            if (selectedForGroup.size || inspectorOpen || contextMenu || createDraft || edgeEditor) {
              setSelectedForGroup(new Set());
              setInspectorOpen(false);
              return;
            }
            const point = boardPoint(event);
            if (point && !busy) openCreateMenu(event.clientX, event.clientY, point.x, point.y);
          }}
          onContextMenuCapture={(event) => {
            if (!cut.current?.moved) return;
            event.preventDefault();
            event.stopPropagation();
          }}
          onContextMenu={(event) => {
            if ((event.target as Element).closest('.web-canvas-node, .web-canvas-edge-hit')) return;
            event.preventDefault();
            if (quickSource) cancelConnect();
          }}
          data-selecting={!!selectionRect}
          data-compact={zoom < .55}
          style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${Math.max(15, 24 * zoom)}px ${Math.max(15, 24 * zoom)}px` }}
          onPointerDown={(event) => {
            if (event.button === 2) {
              setCutTarget(null);
              cut.current = busy || (selected && text !== selected.markdown) ? null : {
                x: event.clientX, y: event.clientY, previousX: event.clientX, previousY: event.clientY, moved: false,
              };
            } else if (event.button === 1) beginPan(event);
            else beginBand(event);
          }}
          onPointerMove={(event) => {
            moveCut(event);
            if (cut.current?.moved) return;
            movePan(event);
            moveBand(event);
            const source = quickSource && nodeById.get(quickSource);
            const point = source && boardPoint(event);
            if (!source || !point) return;
            updateQuickConnect(source, point);
            const target = (event.target as Element).closest('[data-node-id]')?.getAttribute('data-node-id');
            setHoverTarget(target && target !== source.id ? target : null);
          }}
          onPointerLeave={() => setHoverTarget(null)}
          onPointerUp={() => { endPan(); endBand(); setCutTrail([]); }}
          onPointerCancel={() => { endPan(); endBand(); cancelConnect(); cut.current = null; setCutTarget(null); setCutTrail([]); }}>
          {cutTrail.length > 0 && <svg className="web-canvas-cut-trail" aria-hidden="true">
            <polyline points={cutTrail.map(({ x, y }) => `${x},${y}`).join(' ')}/>
          </svg>}
          <div className="web-canvas-board" aria-label="画布" style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${zoom})`,
          }}>
            <svg className="web-canvas-edges" width="100%" height="100%" aria-hidden="true">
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
                return <g key={edge.id} className="web-canvas-edge" data-edge-id={edge.id}
                  data-remote={from.id !== edge.source_node_id || to.id !== edge.target_node_id}
                  data-cut={cutTarget?.kind === 'edge' && cutTarget.id === edge.id} data-active={edgeEditor?.id === edge.id} data-dashed={edge.line_style === 'dashed'}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (quickSource) cancelConnect();
                    else openEdgeEditor(edge, event.clientX, event.clientY);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (quickSource) cancelConnect();
                    else openEdgeEditor(edge, event.clientX, event.clientY);
                  }}>
                  <line className="web-canvas-edge-hit" x1={x1} y1={y1} x2={x2} y2={y2}/>
                  <line className="web-canvas-edge-line" x1={x1} y1={y1} x2={x2} y2={y2}
                    markerEnd={edge.relation_type === 'directed' ? 'url(#canvas-arrow)' : undefined}/>
                  {edge.label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle">{edge.label}</text>}
                </g>;
              })}
              {connectDraft && <line className="web-canvas-connect-draft"
                x1={connectDraft.x1} y1={connectDraft.y1} x2={connectDraft.x2} y2={connectDraft.y2}/>}
            </svg>
            {displayNodes.map((node) => <div key={node.id} className="web-canvas-node"
              id={`canvas-node-${node.id}`} aria-label={`画布节点 ${node.title}`} data-node-id={node.id}
              data-cut={cutTarget?.kind === 'node' && cutTarget.id === node.id} data-node-type={node.node_type} data-connect-target={hoverTarget === node.id} data-located={locatedId === node.id} data-selected={selectedForGroup.has(node.id)}
              style={{
                left: node.x, top: node.y, zIndex: node.z_index,
                width: resizePreview?.id === node.id ? resizePreview.width : node.width,
                height: resizePreview?.id === node.id ? resizePreview.height : node.height,
              }}
              onPointerDown={(event) => beginDrag(event, node)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => { drag.current = null; setDragPreview([]); }}
              onContextMenu={(event) => startQuickConnect(event, node)}
              onDoubleClick={(event) => {
                if (quickSource || (event.target as Element).closest('a, button, summary')) return;
                if (node.node_type === 'subspace' && node.child_canvas_id) {
                  router.push(`/workspace/spaces/${node.child_canvas_id}`);
                  return;
                }
                if (node.node_type === 'image') { setImagePreview(node); return; }
                if (node.node_type === 'file' && node.asset_id) {
                  window.open(assetDownloadUrl(node.asset_id), '_blank', 'noreferrer');
                  return;
                }
                if (node.node_type === 'text') { open(node); return; }
                if (node.node_type === 'plan_ref' && node.plan_id) {
                  setFocusedPlanId(node.plan_id);
                  setTab('list');
                  return;
                }
                setSelectedForGroup(new Set([node.id]));
                setInspectorOpen(true);
              }}
              onClick={(event) => {
                if ((event.target as Element).closest('a, button, summary')) return;
                if (quickSource) {
                  if (quickSource !== node.id) {
                    createEdge(quickSource, node.id);
                    cancelConnect();
                  }
                  return;
                }
                if (suppressClick.current) { suppressClick.current = false; return; }
                if (window.getSelection()?.toString()) return;
                if (event.shiftKey || event.ctrlKey || event.metaKey) {
                  toggleGroup(node.id, !selectedForGroup.has(node.id));
                  return;
                }
                setSelectedForGroup(new Set([node.id]));
                setRenaming(false);
                setInspectorOpen(false);
              }}>
              <header className="web-canvas-node-title">
                {node.node_type === 'image' ? <ImageIcon size={15} aria-hidden="true"/>
                  : node.node_type === 'subspace' ? <Layers size={15} aria-hidden="true"/>
                  : node.node_type === 'file' ? <FileIcon size={15} aria-hidden="true"/>
                  : <FileText size={15} aria-hidden="true"/>}
                <strong>{node.title}</strong>
                <button type="button" className="web-canvas-node-more" aria-label={`${node.title} 更多操作`}
                  onClick={(event) => openNodeMenu(event, node)}><MoreHorizontal size={16}/></button>
              </header>
              {node.node_type === 'subspace' ? <>
                <small>子空间 · {(byCanvas.get(node.child_canvas_id ?? '') ?? []).length} 项</small>
                {node.markdown && <p>{node.markdown}</p>}
                <details onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                  <summary>预览内容</summary>
                  <ul className="web-canvas-preview-items">{(byCanvas.get(node.child_canvas_id ?? '') ?? []).slice(0, 4)
                    .map((child) => <li key={child.id} title={child.title}>
                      {child.node_type === 'image' ? <ImageIcon size={13} aria-hidden="true"/>
                        : child.node_type === 'subspace' ? <Layers size={13} aria-hidden="true"/>
                        : child.node_type === 'file' ? <FileIcon size={13} aria-hidden="true"/>
                        : <FileText size={13} aria-hidden="true"/>}
                      <span>{child.title}</span>
                    </li>)}</ul>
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
                      <small>双击打开计划</small></>
                    : node.markdown.trim()
                      ? <CanvasMarkdown source={node.markdown}/>
                      : <p>（空内容）</p>}
              <button type="button" className="web-canvas-connect" tabIndex={-1}
                aria-label={`从 ${node.title} 连线`} title="拖到另一个节点建立连线"
                onPointerDown={(event) => beginConnect(event, node)}
                onPointerMove={moveConnect}
                onPointerUp={endConnect}
                onPointerCancel={cancelConnect}
                onClick={(event) => event.stopPropagation()}/>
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

        {canvas.nodes.length === 0 && <p className="web-canvas-empty-hint">
          单击空白处新建，拖动框选，中键平移，滚轮缩放。
        </p>}

        {selectedForGroup.size > 1 && <div className="web-canvas-selection-bar" role="group" aria-label="选中节点操作">
          <span>已选 {selectedForGroup.size} 个节点</span>
          <button type="button" disabled={busy} onClick={() => { setGroupTitle(''); setGroupDialog(true); }}>合并为子空间</button>
          {selectedSubspace && <button type="button" disabled={busy} onClick={() => ungroupSelected()}>解组选中子空间</button>}
          {canvas.parent_canvas_id && <button type="button" disabled={busy}
            onClick={() => moveSelected(canvas.parent_canvas_id!)}>
            移回上级画布（已选 {selectedForGroup.size}）
          </button>}
          <button type="button" disabled={busy} onClick={() => setMoveDialog(true)}>移动…</button>
          <button type="button" disabled={busy} onClick={() => copyNodes()}>复制节点</button>
          <button type="button" disabled={busy} onClick={() => setConfirmBatchDelete(true)}>删除所选</button>
          <button type="button" disabled={busy} onClick={() => setSelectedForGroup(new Set())}>取消选择</button>
        </div>}

        <input ref={nodeFileInput} type="file" hidden aria-label="上传节点文件"
          accept={`${imageAccept},${fileAccept}`} onChange={addAssetNode}/>
        <output className="web-canvas-scale" aria-label="当前缩放">{Math.round(zoom * 100)}%</output>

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

        {inspectorNode && <aside className="web-canvas-inspector" aria-label="节点详情"
          onPointerDown={(event) => event.stopPropagation()}>
          <header>
            <h2>{inspectorNode.title}</h2>
            <button type="button" aria-label="关闭节点详情" onClick={closeInspector}>×</button>
          </header>
          {renaming ? <form onSubmit={(event) => {
            event.preventDefault();
            saveNodeMetadata(inspectorNode, { title: String(new FormData(event.currentTarget).get('title')) });
          }}>
            <label>节点新名称<input name="title" required maxLength={120} defaultValue={inspectorNode.title} autoFocus/></label>
            <div className="web-canvas-node-actions">
              <button disabled={busy}>保存名称</button>
              <button type="button" disabled={busy} onClick={() => setRenaming(false)}>取消重命名</button>
            </div>
          </form> : <button type="button" disabled={busy} onClick={() => setRenaming(true)}>重命名节点</button>}
          {inspectorNode.node_type === 'text' && selected?.id === inspectorNode.id
            ? <form onSubmit={save}>
              {readingNode ? <CanvasMarkdown source={text}/> : <DiaryBodyEditor
                key={selected.id} ref={null} label="文本内容" value={text} disabled={false}
                onChange={(value) => { setText(value); setBodySaved(false); setError(''); }}/>}
              {bodySaved && text === selected.markdown && <small className="web-canvas-saved" role="status">文本节点已保存</small>}
              <div className="web-canvas-node-actions">
                <button disabled={busy}>保存文本</button>
                <button type="button" onClick={() => setReadingNode(!readingNode)}>{readingNode ? '返回编辑' : '放大阅读'}</button>
                <button type="button" disabled={busy} onClick={() => createFromSelected('copy')}>复制为新节点</button>
                <button type="button" disabled={busy} onClick={() => createFromSelected('share')}>引用同一内容</button>
                <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(true)}>删除节点</button>
              </div>
              {confirmNodeDelete && <p>确定删除这个节点？ <button type="button" disabled={busy} onClick={deleteSelected}>确认删除节点</button>
                <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(false)}>取消</button></p>}
            </form>
            : <div className="web-canvas-inspector-body">
              {inspectorNode.node_type === 'image' && inspectorNode.asset_id
                && <img src={assetDownloadUrl(inspectorNode.asset_id)} alt={inspectorNode.title}/>}
              {inspectorNode.node_type === 'file' && inspectorNode.asset_id && <p>
                <a href={assetDownloadUrl(inspectorNode.asset_id)} target="_blank" rel="noreferrer">下载文件</a>
              </p>}
              {inspectorNode.node_type === 'subspace' && selected?.id === inspectorNode.id && <form onSubmit={save}>
                <label>子空间描述<textarea rows={3} value={text} disabled={busy}
                  onChange={(event) => { setText(event.target.value); setError(''); }}/></label>
                <button disabled={busy || text === selected.markdown}>保存描述</button>
                {bodySaved && text === selected.markdown && <small role="status">子空间描述已保存</small>}
              </form>}
              {inspectorNode.node_type === 'subspace' && inspectorNode.child_canvas_id && <p>
                <Link href={`/workspace/spaces/${inspectorNode.child_canvas_id}`}>进入子空间</Link>
              </p>}
              {inspectorNode.node_type === 'plan_ref' && <p>
                计划引用 · {inspectorNode.plan_status === 'completed' ? '已完成'
                  : inspectorNode.plan_status === 'in_progress' ? '进行中'
                    : inspectorNode.plan_status === 'cancelled' ? '已取消' : '待执行'}
                <br/>{inspectorNode.plan_title ?? '原计划已不可见'}
              </p>}
              {(inspectorNode.node_type === 'image' || inspectorNode.node_type === 'file') && <label>替换资源
                <input type="file" disabled={busy} aria-label="替换资源"
                  accept={inspectorNode.node_type === 'image' ? imageAccept : fileAccept}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) saveNodeMetadata(inspectorNode, { file });
                  }}/>
              </label>}
              <div className="web-canvas-node-actions">
                <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(true)}>删除节点</button>
              </div>
              {confirmNodeDelete && <p>确定删除这个节点？ <button type="button" disabled={busy} onClick={() => deleteNode(inspectorNode)}>确认删除节点</button>
                <button type="button" disabled={busy} onClick={() => setConfirmNodeDelete(false)}>取消</button></p>}
            </div>}
        </aside>}
      </div>}
    </>}
    {tab !== 'canvas' && canvas && <div className="web-canvas-plans">
      <WebPlans workspaceId={canvas.workspace_id} view={tab} focusPlanId={focusedPlanId}/>
    </div>}

    <WorkspaceSidebar>
      {space && <Link className="web-canvas-root" href={`/workspace/spaces/${space.root_canvas_id}`}
        aria-current={space.root_canvas_id === canvasId ? 'page' : undefined}><LayoutGrid size={17} aria-hidden="true"/>主画布</Link>}
      <label>搜索空间内容<input value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)}/></label>
      {renderDirectory(directoryQuery.trim()
        ? edgeChoices.filter((node) => node.title.toLocaleLowerCase().includes(directoryQuery.trim().toLocaleLowerCase()))
        : byCanvas.get(space?.root_canvas_id ?? canvasId) ?? [])}
    </WorkspaceSidebar>

    {contextMenu?.kind === 'create' && <div className="web-canvas-menu" role="menu" aria-label="新建内容"
      style={{ left: contextMenu.x, top: contextMenu.y }} onPointerDown={(event) => event.stopPropagation()}>
      <button type="button" role="menuitem" onClick={() => startCreate('text')}><FileText size={16}/>文本节点</button>
      <button type="button" role="menuitem" onClick={() => startAssetFromMenu(imageAccept)}><ImageIcon size={16}/>图片…</button>
      <button type="button" role="menuitem" onClick={() => startAssetFromMenu(fileAccept)}><FileIcon size={16}/>文件…</button>
      <button type="button" role="menuitem" onClick={() => startCreate('subspace')}><Layers size={16}/>空白子空间</button>
      <button type="button" role="menuitem" onClick={() => {
        const point = { x: contextMenu.boardX, y: contextMenu.boardY };
        setContextMenu(null);
        void pasteClipboard(point);
      }}><Clipboard size={16}/>粘贴内容</button>
      <button type="button" role="menuitem" disabled={!planOptions.length} onClick={() => startCreate('plan_ref')}>计划引用…</button>
    </div>}

    {contextMenu?.kind === 'node' && menuNode && <div className="web-canvas-menu" role="menu" aria-label={`${menuNode.title} 操作`}
      style={{ left: contextMenu.x, top: contextMenu.y }} onPointerDown={(event) => event.stopPropagation()}>
      {menuNode.node_type === 'text' && <button type="button" role="menuitem" onClick={() => { open(menuNode); setContextMenu(null); }}>编辑文本</button>}
      {menuNode.node_type === 'subspace' && menuNode.child_canvas_id && <button type="button" role="menuitem"
        onClick={() => { setContextMenu(null); router.push(`/workspace/spaces/${menuNode.child_canvas_id}`); }}>进入子空间</button>}
      {menuNode.node_type === 'image' && <button type="button" role="menuitem"
        onClick={() => { setContextMenu(null); setImagePreview(menuNode); }}>查看图片</button>}
      {menuNode.node_type === 'plan_ref' && menuNode.plan_id && <button type="button" role="menuitem"
        onClick={() => { setContextMenu(null); setFocusedPlanId(menuNode.plan_id!); setTab('list'); }}>打开计划</button>}
      {menuNode.node_type === 'subspace' && <button type="button" role="menuitem"
        onClick={() => { open(menuNode); setContextMenu(null); }}>编辑描述</button>}
      {(menuNode.node_type === 'image' || menuNode.node_type === 'file') && <>
        <button type="button" role="menuitem" onClick={() => { open(menuNode); setContextMenu(null); }}>替换资源…</button>
        {menuNode.asset_id && <a role="menuitem" href={assetDownloadUrl(menuNode.asset_id)}
          download={menuNode.node_type === 'image' ? true : undefined}
          target={menuNode.node_type === 'file' ? '_blank' : undefined} rel="noreferrer"
          onClick={() => setContextMenu(null)}>{menuNode.node_type === 'file' ? '打开文件' : '下载图片'}</a>}
      </>}
      <button type="button" role="menuitem" onClick={() => openNodeRename(menuNode)}>重命名</button>
      <button type="button" role="menuitem" disabled={busy || !(menuNode.node_type === 'text' || menuNode.node_type === 'image' || menuNode.node_type === 'file')}
        onClick={() => {
          copyNodes(new Set(selectedForGroup.has(menuNode.id) ? selectedForGroup : [menuNode.id]));
          setContextMenu(null);
        }}>复制节点</button>
      <button type="button" role="menuitem" disabled={busy} onClick={() => {
        if (!selectedForGroup.has(menuNode.id)) setSelectedForGroup(new Set([menuNode.id]));
        setMoveTarget('');
        setMoveDialog(true);
        setContextMenu(null);
      }}>移动…</button>
      {canvas?.parent_canvas_id && <button type="button" role="menuitem" disabled={busy}
        onClick={() => { moveSelected(canvas.parent_canvas_id!, new Set([menuNode.id])); setContextMenu(null); }}>移回上级画布</button>}
      {menuNode.node_type === 'subspace' && menuNode.child_canvas_id && <button type="button" role="menuitem"
        disabled={busy} onClick={() => { setSelectedForGroup(new Set([menuNode.id])); setContextMenu(null); ungroupSelected(menuNode); }}>解组子空间</button>}
      <button type="button" role="menuitem" disabled={busy} onClick={() => {
        setGroupTitle(''); setGroupDialog(true); setContextMenu(null);
      }}>合并为子空间</button>
      <button type="button" role="menuitem" disabled={busy} onClick={() => {
        if (!selectedForGroup.has(menuNode.id)) setSelectedForGroup(new Set([menuNode.id]));
        setConfirmBatchDelete(true);
        setContextMenu(null);
      }}>删除</button>
    </div>}

    {createDraft && <form className="web-canvas-create" onSubmit={createNode}
      style={{ left: createDraft.screenX, top: createDraft.screenY }}
      onPointerDown={(event) => event.stopPropagation()}>
      <strong>{createDraft.type === 'text' ? '新建文本节点' : createDraft.type === 'subspace' ? '新建空白子空间' : '添加计划引用'}</strong>
      {createDraft.type === 'plan_ref'
        ? <label>引用计划<select aria-label="引用计划" value={planRefId} required autoFocus
          onChange={(event) => setPlanRefId(event.target.value)}>
          <option value="">选择计划</option>
          {planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
        </select></label>
        : <label>节点标题<input name="title" required maxLength={120} autoFocus/></label>}
      <div>
        <button type="button" onClick={() => setCreateDraft(null)}>取消</button>
        <button disabled={busy || (createDraft.type === 'plan_ref' && !planRefId)}>
          {createDraft.type === 'text' ? '创建节点' : createDraft.type === 'subspace' ? '创建空白子空间' : '添加计划引用'}
        </button>
      </div>
    </form>}

    {edgeEditorEntry && edgeEditor && <div className="web-canvas-edge-editor" role="dialog" aria-label="编辑连线"
      style={{ left: edgeEditor.x, top: edgeEditor.y }} onPointerDown={(event) => event.stopPropagation()}>
      <strong>编辑连线</strong>
      <label>说明<input aria-label="连线标签" value={edgeForm.label} maxLength={200} disabled={busy}
        onChange={(event) => setEdgeForm({ ...edgeForm, label: event.target.value })}/></label>
      <label>关系<select aria-label="连线关系" value={edgeForm.relation} disabled={busy}
        onChange={(event) => setEdgeForm({ ...edgeForm, relation: event.target.value as 'related' | 'directed' })}>
        <option value="related">普通关联</option>
        <option value="directed">有向</option>
      </select></label>
      <label>线型<select value={edgeForm.lineStyle} disabled={busy}
        onChange={(event) => setEdgeForm({ ...edgeForm, lineStyle: event.target.value === 'dashed' ? 'dashed' : 'solid' })}>
        <option value="solid">实线</option>
        <option value="dashed">虚线</option>
      </select></label>
      <label>起点<select aria-label="连线起点" value={edgeForm.source} disabled={busy}
        onChange={(event) => setEdgeForm({ ...edgeForm, source: event.target.value })}>
        {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
      </select></label>
      <label>终点<select aria-label="连线终点" value={edgeForm.target} disabled={busy}
        onChange={(event) => setEdgeForm({ ...edgeForm, target: event.target.value })}>
        {edgeChoices.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
      </select></label>
      {edgeRemoteCanvas && edgeRemoteNode && <p className="web-canvas-remote">
        一端位于其他画布 <Link href={`/workspace/spaces/${edgeRemoteCanvas}?node=${edgeRemoteNode}`}>定位</Link>
      </p>}
      <div className="web-canvas-edge-editor-actions">
        <button type="button" disabled={busy} onClick={() => setEdgeForm({
          ...edgeForm, source: edgeForm.target, target: edgeForm.source,
        })}>反转方向</button>
        <button type="button" disabled={busy} onClick={() => deleteEdge(edgeEditorEntry.id)}>删除连线</button>
        <button type="button" disabled={busy} onClick={() => setEdgeEditor(null)}>关闭</button>
        <button type="button" disabled={busy} onClick={saveEdgeFromEditor}>保存连线</button>
      </div>
    </div>}

    {edgeDialog && <div className="web-canvas-modal" role="dialog" aria-label="新建连线">
      <div className="web-canvas-modal-panel">
        <h2>新建连线</h2>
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
        <div className="web-canvas-modal-actions">
          <button type="button" disabled={busy} onClick={() => setEdgeDialog(false)}>取消</button>
          <button type="button" disabled={busy || !edgeSource || !edgeTarget || edgeSource === edgeTarget}
            onClick={addEdge}>添加连线</button>
        </div>
      </div>
    </div>}

    {groupDialog && <div className="web-canvas-modal" role="dialog" aria-label="合并为子空间">
      <form className="web-canvas-modal-panel" onSubmit={(event) => { event.preventDefault(); groupSelected(); }}>
        <h2>合并为子空间</h2>
        <p>将选中的 {selectedForGroup.size} 个节点放入新的子空间。</p>
        <label>子空间名称<input value={groupTitle} maxLength={120} placeholder="子空间" autoFocus
          onChange={(event) => setGroupTitle(event.target.value)}/></label>
        <div className="web-canvas-modal-actions">
          <button type="button" disabled={busy} onClick={() => setGroupDialog(false)}>取消</button>
          <button disabled={busy}>创建子空间（已选 {selectedForGroup.size}）</button>
        </div>
      </form>
    </div>}

    {moveDialog && <div className="web-canvas-modal" role="dialog" aria-label="移动节点">
      <div className="web-canvas-modal-panel">
        <h2>移动节点</h2>
        <p>将选中的 {selectedForGroup.size} 个节点移动到其他画布。</p>
        <label>目标画布<select value={moveTarget} onChange={(event) => setMoveTarget(event.target.value)}>
          <option value="">选取目标</option>
          {space && space.root_canvas_id !== canvasId && <option value={space.root_canvas_id}>{space.name}</option>}
          {edgeChoices.filter((item) => item.child_canvas_id && item.child_canvas_id !== canvasId
            && !selectedForGroup.has(item.id)).map((item) =>
            <option key={item.id} value={item.child_canvas_id!}>{item.title}</option>)}
        </select></label>
        <div className="web-canvas-modal-actions">
          <button type="button" disabled={busy} onClick={() => setMoveDialog(false)}>取消</button>
          <button type="button" disabled={busy || !moveTarget} onClick={() => moveSelected(moveTarget)}>移动所选</button>
        </div>
      </div>
    </div>}

    {cutTarget && !cutTrail.length && <div className="web-canvas-modal" role="dialog" aria-modal="true" aria-label="确认切割">
      <div className="web-canvas-modal-panel">
        <h2>{cuttingSpace ? '解放子空间内容' : cutNode ? '删除节点' : '断开连线'}</h2>
        <p>{cuttingSpace ? `将「${cutNode?.title}」中的内容移回当前画布。`
          : cutNode ? `删除「${cutNode.title}」及与它相连的关系。` : '移除这条连线。'}</p>
        <div className="web-canvas-modal-actions">
          <button type="button" autoFocus onClick={() => setCutTarget(null)}>取消</button>
          <button type="button" disabled={busy} onClick={() => {
            setCutTarget(null);
            if (cuttingSpace) ungroupSelected(cutNode);
            else if (cutNode) deleteNode(cutNode);
            else if (cutTarget.kind === 'edge') deleteEdge(cutTarget.id);
          }}>确认切割</button>
        </div>
      </div>
    </div>}

    {confirmBatchDelete && <div className="web-canvas-modal" role="dialog" aria-label="删除所选节点">
      <div className="web-canvas-modal-panel">
        <h2>删除所选节点</h2>
        <p>将删除 {selectedOptions.length} 个选中节点{descendantTotal > 0 && `及其内部 ${descendantTotal} 个节点`}和它们的连线。</p>
        <div className="web-canvas-modal-actions">
          <button type="button" disabled={busy} onClick={() => setConfirmBatchDelete(false)}>取消</button>
          <button type="button" disabled={busy} onClick={deleteSelection}>确认删除所选</button>
        </div>
      </div>
    </div>}

    {imagePreview?.asset_id && <dialog open className="web-canvas-image-preview" aria-label="图片预览">
      <button type="button" onClick={() => setImagePreview(null)}>关闭预览</button>
      <img src={assetDownloadUrl(imagePreview.asset_id)} alt={imagePreview.title}/>
    </dialog>}
  </section>;
}
