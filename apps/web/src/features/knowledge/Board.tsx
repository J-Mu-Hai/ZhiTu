import {
  Background, Handle, MarkerType, NodeResizer, Position, ReactFlow, ReactFlowProvider,
  SelectionMode, useReactFlow, useViewport, type Node, type NodeProps, type Edge,
} from '@xyflow/react';
import { ArrowUpRight, Crosshair, Ellipsis, Maximize, Minus, Plus, SquareDashedMousePointer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NoteBlock, NotePage } from '@/lib/v1-types';
import { append, blockBy, label, original, pageBy, uid } from './model';
import { useDesk } from './desk';
import { Editor, Render } from './Editor';

type CardNode = Node<{block: NoteBlock; logic: boolean; embedded: boolean; count: number}, 'card'>;

function Card({data, selected}: NodeProps<CardNode>) {
  const { d, menu, open, editing, edit, locate, select } = useDesk();
  const {block: b, logic, count} = data;
  const { zoom } = useViewport();
  // React Flow can keep the outgoing card for one render after a subcanvas is dissolved.
  if (!blockBy(d, b.id)) return null;
  const raw = original(d, b);
  const mode = b.detail && b.detail !== '自动' ? b.detail : zoom < .46 || b.compact ? '仅标题'
    : zoom < .72 || logic ? '摘要' : '全文';
  const writing = !b.ref && !b.window && (editing === b.id || mode === '原位编辑');
  const name = label(d, b);
  const enter = () => {
    if (b.window) open(b.window);
    else if (b.ref) locate(b.ref);
    else { select([b.id]); edit(b.id); }
  };
  return <div className="kb-card" data-simple={!logic && !b.window && !b.ref && !b.heading && !d.links.some(l => l.start === b.id || l.end === b.id) && mode === '全文'}
    data-active={selected} data-mode={writing ? '原位编辑' : mode}
    style={{ fontSize: b.font || 16 }} onDoubleClick={e => {
      e.stopPropagation();
      if (!(e.target as HTMLElement).closest('textarea,button,a')) enter();
    }}>
    <NodeResizer isVisible={selected} minWidth={125} minHeight={58} color="var(--workspace-accent)"/>
    <Handle type="target" position={Position.Left}/>
    <div className="kb-card-tools nodrag">
      <button aria-label={b.window ? '进入空间' : '打开节点'} onClick={enter}><ArrowUpRight size={14}/></button>
      <button aria-label="节点操作" onClick={() => menu(b.id)}><Ellipsis size={14}/></button>
    </div>
    {writing ? <Editor compact b={b}/> : <div className="kb-card-content nowheel">
      {b.compact && <small>组合 · {count} 项</small>}
      {b.window ? <>
        <button className="kb-entry nodrag" onClick={enter}>↗ {name}</button>
        {mode !== '仅标题' && <div>{d.blocks.filter(i => i.place === b.window).slice(0, 5).map(i => <p key={i.id}>{label(d, i)}</p>)}</div>}
      </> : mode === '仅标题' ? <strong>{name}</strong>
        : mode === '摘要' ? <><strong>{name}</strong><p>{raw.text.split('\n').slice(1).join(' ').slice(0, 110)}</p></>
        : <Render text={raw.text || '双击书写…'}/>}
    </div>}
    <Handle type="source" position={Position.Right}/>
  </div>;
}
const types = {card: Card};
type Props = {page: NotePage; windowBlock?: NoteBlock};

function Surface({page, windowBlock}: Props) {
  const {d, change, select, selected, edit, link, jump, upload} = useDesk();
  const flow = useReactFlow<CardNode>();
  const [boxSelect, setBoxSelect] = useState(false);
  const [local, setLocal] = useState<string[]>([]);
  const logic = !windowBlock && page.view === 'graph';
  const key = logic ? 'graph' : 'canvas';
  const ids = windowBlock ? local : selected;
  const choose = windowBlock ? setLocal : select;
  const camera = windowBlock ? windowBlock.camera : page[key];
  const all = d.blocks.filter(b => b.place === page.id);
  const shown = all.filter(b => !b.compact || all.find(i => i.group === b.group) === b);
  // Map endpoints for painting only. Saved links always identify the real blocks.
  function endpoint(id: string): string | undefined {
    const b = blockBy(d, id);
    if (!b) return;
    if (b.place === page.id) return b.compact ? shown.find(i => i.group === b.group)?.id : id;
    const visited = new Set<string>();
    let target = pageBy(d, b.place);
    while (target && !visited.has(target.id)) {
      visited.add(target.id);
      const wrapper = shown.find(i => i.window === target.id);
      if (wrapper) return wrapper.id;
      if (!target.parent) break;
      target = pageBy(d, target.parent);
    }
    return shown.find(i => i.ref === id)?.id;
  }
  const edges: Edge[] = [];
  function edge(id: string, a: string, b: string, name: string, main = false) {
    const source = endpoint(a), target = endpoint(b);
    if (!source || !target || source === target) return;
    if (edges.some(e => e.source === source && e.target === target && e.label === name)) return;
    const color = main ? '#8771cb' : '#9992ae';
    edges.push({id, source, target, label: name, type: 'default', animated: false,
      markerEnd: {type: MarkerType.ArrowClosed, color}, style: {stroke: color, strokeWidth: 1.6},
      labelStyle: {fontSize: 12, fill: '#665789'}, labelBgBorderRadius: 5});
  }
  if (logic) for (const b of d.blocks) {
    if (b.parent) edge('parent-' + b.id, b.parent, b.id, '包含', true);
    if (b.ref && page.filter !== '文档主干') edge('ref-' + b.id, b.id, b.ref, '引用');
  }
  for (const l of d.links) {
    if (logic && page.filter === '文档主干' && l.label !== '递进') continue;
    edge(l.id, l.start, l.end, l.label, l.label === '递进');
  }
  const focus = ids[0] || page.focus;
  const visible = logic && page.filter === '局部关系' && focus && shown.some(i => i.id === focus)
    ? shown.filter(i => i.id === focus || edges.some(e => (e.source === focus && e.target === i.id) || (e.target === focus && e.source === i.id))) : shown;
  const nodes: CardNode[] = visible.map(b => ({
    id: b.id, type: 'card', selected: ids.includes(b.id),
    position: {x: b[key].x, y: b[key].y}, width: b[key].width, height: b.compact ? 74 : b[key].height,
    // These cards have explicit dimensions. Keep handle bounds across controlled
    // updates even when an endpoint has just reappeared after ungrouping.
    handles: [
      {type:'target',position:Position.Left,x:-6,y:(b.compact ? 74 : b[key].height)/2-6,width:12,height:12},
      {type:'source',position:Position.Right,x:b[key].width-6,y:(b.compact ? 74 : b[key].height)/2-6,width:12,height:12},
    ],
    data: { block: b, logic, embedded: !!windowBlock, count: all.filter(i => i.group === b.group).length },
  }));
  const container = useRef<HTMLDivElement>(null);
  const jumpId = jump.id && endpoint(jump.id);
  const jumpTarget = useRef('');
  useEffect(() => {
    if (!jumpId || windowBlock || jumpTarget.current === jump.id + jump.seq) return;
    jumpTarget.current = jump.id + jump.seq;
    const timer = requestAnimationFrame(() => {
      const node = flow.getNode(jumpId);
      if (!node) return;
      const viewport = flow.getViewport();
      const bounds = container.current?.getBoundingClientRect();
      const x = node.position.x + (node.width || 0) / 2;
      const y = node.position.y + (node.height || 0) / 2;
      const px = x * viewport.zoom + viewport.x, py = y * viewport.zoom + viewport.y;
      if (!bounds || px < 0 || px > bounds.width || py < 0 || py > bounds.height) {
        void flow.setCenter(x,y,{zoom:viewport.zoom});
      }
    });
    return () => { cancelAnimationFrame(timer); jumpTarget.current = ''; };
  }, [jumpId, jump, windowBlock, flow]);

  function create(x: number, y: number, parent = '') {
    const id = uid();
    change(n => {
      const b = append(n, page.id, logic ? '## ' : '', parent);
      b.id = id;
      Object.assign(b[key], { x, y });
    });
    choose([id]); edit(id);
  }
  return <div ref={container} className="kb-board" aria-label={windowBlock ? '嵌入画布' : logic ? '逻辑网络视野' : '自由画布视野'}
    tabIndex={0} onKeyDown={e => {
      if (!logic || !ids.length || !['Tab', 'Enter'].includes(e.key) || (e.target as HTMLElement).closest('button,textarea,select,input')) return;
      const b = blockBy(d, ids[0]);
      if (!b || b.page !== page.id) return;
      e.preventDefault();
      const child = e.key === 'Tab';
      create(b.graph.x + (child ? 292 : 0), b.graph.y + (child ? 0 : 150), child ? b.id : b.parent);
    }}
    onDoubleClick={e => {
      if ((e.target as HTMLElement).classList.contains('react-flow__pane')) {
        const point = flow.screenToFlowPosition({x: e.clientX, y: e.clientY});
        const current = ids[0] && blockBy(d, ids[0]);
        create(point.x, point.y, current && current.page === page.id ? current.heading ? current.id : current.parent : '');
      }
    }}
    onDragOver={e => e.preventDefault()} onDrop={e => {
      e.stopPropagation(); e.preventDefault();
      const point = flow.screenToFlowPosition({x: e.clientX, y: e.clientY});
      Array.from(e.dataTransfer.files).forEach((file, i) => upload(file, windowBlock?.id, { x: point.x + i * 36, y: point.y + i * 36 }));
    }}>
    <ReactFlow<CardNode> nodes={nodes} nodeTypes={types} edges={edges} minZoom={.15} maxZoom={3}
      nodeDragThreshold={0} zoomOnDoubleClick={false} deleteKeyCode={null} multiSelectionKeyCode={['Meta','Control','Shift']}
      selectionOnDrag={boxSelect} panOnDrag={!boxSelect} selectionMode={SelectionMode.Partial}
      defaultViewport={camera || {x:0,y:0,zoom:windowBlock ? (window.innerWidth <= 760 ? .46 : .85) : 1}}
      onMoveEnd={(_, v) => change(n => {
        if (windowBlock) { const b = blockBy(n, windowBlock.id); if (b) b.camera = v; }
        else if (pageBy(n, page.id)) pageBy(n, page.id)[key] = v;
      }, false)}
      onPaneClick={() => { choose([]); edit(''); }}
      onNodeClick={(e, node) => {
        if (node.data.block.group && !e.shiftKey && !e.ctrlKey) choose(all.filter(i => i.group === node.data.block.group).map(i => i.id));
      }}
      onNodesChange={changes => {
        const picks = changes.filter(c => c.type === 'select');
        if (picks.length) {
          const next = new Set(ids);
          for (const c of picks) { if (c.selected) next.add(c.id); else next.delete(c.id); }
          choose([...next]);
        }
        const moves = changes.filter(c => (c.type === 'position' && c.position) ||
          (c.type === 'dimensions' && c.resizing !== undefined));
        if (!moves.length) return;
        change(n => {
          for (const c of moves) {
            if (c.type !== 'position' && c.type !== 'dimensions') continue;
            const b = blockBy(n, c.id);
            if (!b) continue;
            if (c.type === 'position' && c.position) {
              if (b.group && b.compact) for (const other of n.blocks) {
                if (other !== b && other.group === b.group) {
                  other[key].x += c.position.x - b[key].x;
                  other[key].y += c.position.y - b[key].y;
                }
              }
              Object.assign(b[key], c.position);
            } else if (c.type === 'dimensions' && c.dimensions) Object.assign(b[key], c.dimensions);
          }
        }, false);
      }}
      onConnect={c => link(c.source, c.target)}
      onEdgeClick={(_, e) => {
        const l = d.links.find(i => i.id === e.id);
        if (l) link(l.start, l.end, l.id);
        else if (e.id.startsWith('parent-')) link(e.source, e.target, e.id);
      }}>
      <Background gap={21} size={1.1} color="#d9d7e1"/>
    </ReactFlow>
    {!all.length && <div className="kb-empty">双击空白处书写，或拖入图片和文件</div>}
    {logic && <select aria-label="关系范围" className="kb-scope" value={page.filter || '全部关系'}
      onChange={e => change(n => { pageBy(n).filter = e.target.value as NotePage['filter']; })}>
      <option>全部关系</option><option>文档主干</option><option>局部关系</option>
    </select>}
    <div className="kb-tools">
      <button aria-label="新建节点" onClick={e => {
        const r = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect();
        const v = flow.screenToFlowPosition({x:r.left + r.width/2, y:r.top + r.height/2});
        create(v.x - 115, v.y - 66);
      }}><Plus size={17}/></button>
      {!windowBlock && <button aria-label="框选" aria-pressed={boxSelect} onClick={() => setBoxSelect(!boxSelect)}><SquareDashedMousePointer size={16}/></button>}
      <button aria-label="缩小" onClick={() => flow.zoomOut()}><Minus size={15}/></button>
      <Zoom/>
      <button aria-label="放大" onClick={() => flow.zoomIn()}><Plus size={15}/></button>
      <button aria-label="适应全部" onClick={() => flow.fitView({padding: .2})}><Maximize size={15}/></button>
      {!windowBlock && <button aria-label="定位选中项" onClick={() => flow.fitView({nodes:ids.map(id => ({id})), maxZoom: 1})}><Crosshair size={16}/></button>}
    </div>
  </div>;
}
function Zoom() {
  const {zoom} = useViewport();
  const flow = useReactFlow();
  return <button aria-label="恢复原始比例" onClick={() => flow.zoomTo(1)}>{Math.round(zoom * 100)}%</button>;
}
export function Board(props: Props) {
  return <ReactFlowProvider><Surface {...props}/></ReactFlowProvider>;
}
