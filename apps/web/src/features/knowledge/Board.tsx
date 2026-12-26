import { arrange } from './arrange';
import {
  Background, BaseEdge, getBezierPath, useInternalNode, type EdgeProps, Handle, MarkerType, NodeResizer, Position, ReactFlow, ReactFlowProvider,
  SelectionMode, useReactFlow, useViewport, type Node, type NodeProps, type Edge,
} from '@xyflow/react';
import { ArrowUpRight, Network, Pencil, Ellipsis, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NoteBlock, NotePage } from '@/lib/v1-types';
import { append, blockBy, documentBlocks, label, ordered, original, pageBy, uid } from './model';
import { useDesk } from './desk';
import { BlockBody, Editor, Render } from './Editor';
import { useBoardMouse } from './useBoardMouse';
import { demoSeed } from './Demo';

type CardNode = Node<{block: NoteBlock; logic: boolean; embedded: boolean; count: number}, 'card'>;

function presentation(b: NoteBlock, editing: string) {
  if (!b.window && !b.ref && editing === b.id) return '原位编辑';
  if (b.compact) return '仅标题';
  return '全文';
}

function cardWidth(b: NoteBlock, editing: string) {
  const mode = presentation(b,editing);
  if (mode === '仅标题') return Math.min(b.canvas.width,212);
  if (mode==='原位编辑' && !b.autoSize) return Math.max(b.canvas.width,280);
  return b.canvas.width;
}

function cardHeight(b: NoteBlock, editing: string) {
  const mode = presentation(b,editing);
  if (mode === '仅标题') return Math.min(b.canvas.height,68);
  if (mode==='原位编辑' && !b.autoSize) return Math.max(b.canvas.height,b.kind==='demo'?370:b.kind==='formula'?250:155);
  return b.canvas.height;
}

function Card({data, selected}: NodeProps<CardNode>) {
  const { d, menu, open, editing, edit, detail, select, remove } = useDesk();
  const {block: b, count} = data;
  // React Flow can keep the outgoing card for one render after a subcanvas is dissolved.
  if (!blockBy(d, b.id)) return null;
  const raw = original(d, b);
  const mode = presentation(b,editing);
  const writing = mode === '原位编辑';
  const name = label(d, b);
  const enter = () => {
    if (b.window) open(b.window);
    else if (b.ref || b.kind === 'formula' || b.kind === 'demo' || b.title?.trim() || b.text.trim()) detail(b.id);
    else { select([b.id]); edit(b.id); }
  };
  return <div className="kb-card"
    title={!writing && !b.window ? '双击查看详情 · 右键或 Alt + 左键拖动连线' : undefined}
    data-active={selected} data-mode={writing ? '原位编辑' : mode}
    style={{ fontSize: b.font || 16 }} onDoubleClick={e => {
      e.stopPropagation();
      if (!writing && !(e.target as HTMLElement).closest('textarea,input,button,a')) enter();
    }}>
    <NodeResizer isVisible={selected && (writing || mode === '全文')} minWidth={125} minHeight={58} color="var(--workspace-accent)"/>
    <Handle type="target" position={Position.Left}/>
    <div className="kb-card-tools nodrag">
      {!b.window && !b.ref && <button aria-label={writing?'结束编辑':'原位编辑'} onClick={()=>edit(writing?'':b.id)}><Pencil size={14}/></button>}
      <button aria-label={b.window ? '进入空间' : '打开节点详情'} onClick={enter}><ArrowUpRight size={14}/></button>
      <button className="kb-alert" aria-label={b.window ? '移除窗口' : b.ref ? '移除引用' : '删除节点'} onClick={() => remove({ids:[b.id]})}><Trash2 size={14}/></button>
      <button aria-label="节点操作" onClick={() => menu(b.id)}><Ellipsis size={14}/></button>
    </div>
    {writing ? <Editor compact b={b}/> : <div className="kb-card-content">
      {b.compact && <small>组合 · {count} 项</small>}
      {b.window ? <>
        <button className="kb-entry nodrag" onClick={enter}>↗ {name}</button>
        {mode !== '仅标题' && <div>{d.blocks.filter(i => i.place === b.window).slice(0, 5).map(i => <p key={i.id}>{label(d, i)}</p>)}</div>}
      </> : mode === '仅标题' ? <strong>{name}</strong>
        : raw.kind === 'formula' || raw.kind === 'demo' || raw.title || raw.text ? <BlockBody b={raw}/> : <Render text="双击书写…"/>}
    </div>}
    <Handle type="source" position={Position.Right}/>
  </div>;
}
// Attach to facing sides even for a backward or vertical relationship.
function RelationEdge(props: EdgeProps) {
  const a = useInternalNode(props.source), b = useInternalNode(props.target);
  if (!a || !b) return null;
  const center = (node: typeof a) => {
    const {x,y} = node.internals.positionAbsolute;
    const w = (node.width || 0)/2, h = (node.height || 0)/2;
    return {x:x+w,y:y+h,w,h};
  };
  const start = center(a), end = center(b);
  const dx = end.x-start.x, dy = end.y-start.y;
  const vertical = Math.abs(dy)-start.h-end.h > Math.abs(dx)-start.w-end.w;
  const direction = Math.sign(vertical ? dy : dx);
  const [path,labelX,labelY] = getBezierPath({
    sourceX:start.x + (vertical ? 0 : direction*start.w),
    targetX:end.x - (vertical ? 0 : direction*end.w),
    sourceY:start.y + (vertical ? direction*start.h : 0),
    targetY:end.y - (vertical ? direction*end.h : 0),
    sourcePosition:vertical ? dy > 0 ? Position.Bottom : Position.Top : dx > 0 ? Position.Right : Position.Left,
    targetPosition:vertical ? dy > 0 ? Position.Top : Position.Bottom : dx > 0 ? Position.Left : Position.Right,
  });
  return <BaseEdge path={path} labelX={labelX} labelY={labelY} markerEnd={props.markerEnd}
    label={props.label} style={props.style} labelStyle={props.labelStyle}
    labelBgStyle={props.labelBgStyle} labelBgBorderRadius={5} labelBgPadding={[5,3]}/>;
}
const edgeTypes = {relation: RelationEdge};
const types = {card: Card};
type Props = {page: NotePage; windowBlock?: NoteBlock};

function Surface({page, windowBlock}: Props) {
  const {d, change, select, selected, edit, editing, link, jump, upload, menu, remove, insert} = useDesk();
  const flow = useReactFlow<CardNode>();
  const [local, setLocal] = useState<string[]>([]);
  const [add, setAdd] = useState<{x: number; y: number; flowX: number; flowY: number} | null>(null);
  const addTimer = useRef(0);
  useEffect(() => () => clearTimeout(addTimer.current), []);
  const {zoom} = useViewport();
  const logic = zoom < .75;
  const ids = (windowBlock ? local : selected).filter(id => blockBy(d,id)?.place === page.id);
  const choose = windowBlock ? setLocal : select;
  function dismiss() {
    clearTimeout(addTimer.current);
    setAdd(null);
  }
  function saveViewport(v: {x:number;y:number;zoom:number}) {
    change(n => {
      if (windowBlock) { const b = blockBy(n, windowBlock.id); if (b) b.camera = v; }
      else if (pageBy(n, page.id)) pageBy(n, page.id).canvas = v;
    },false);
  }
  const {drag,down,ignoreClick} = useBoardMouse(choose,link,menu,saveViewport,dismiss);
  const camera = windowBlock ? windowBlock.camera : page.canvas;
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
    if (edges.some(e => e.source === source && e.target === target && e.label === name && e.id.startsWith('parent-')===id.startsWith('parent-'))) return;
    const labeled = logic || ids.includes(source) || ids.includes(target);
    const color = main ? '#8771cb' : '#9992ae';
    edges.push({id, source, target, label: name, type: 'relation', animated: false,
      markerEnd: id.startsWith('parent-') ? undefined : {type: MarkerType.ArrowClosed, color}, style: {stroke: color, strokeWidth: logic ? Math.min(4,1.7/zoom) : 1.4, opacity: logic ? 1 : .62},
      labelStyle: {opacity: labeled ? 1 : 0, fontSize: 12*Math.min(2,1/zoom), fill: '#665789'},
      labelBgStyle:{opacity:labeled ? .96 : 0,fill:'#f4f0ff'}});
  }
  for (const b of d.blocks) {
    if (b.parent) edge('parent-' + b.id, b.parent, b.id, b.parentLabel || '包含', true);
    if (logic && b.ref && page.filter !== '文档主干') edge('ref-' + b.id, b.id, b.ref, '引用');
  }
  const spine = logic && page.filter==='文档主干'
    ? new Map(ordered(documentBlocks(d,page.id)).map((b,i)=>[b.id,i])) : undefined;
  for (const l of d.links) {
    if (spine && (!spine.has(l.start) || !spine.has(l.end) || spine.get(l.start)!>=spine.get(l.end)!)) continue;
    edge(l.id, l.start, l.end, l.label, true);
  }
  const focus = ids[0] || page.focus;
  const visible = logic && page.filter === '局部关系' && focus && shown.some(i => i.id === focus)
    ? shown.filter(i => i.id === focus || edges.some(e => (e.source === focus && e.target === i.id) || (e.target === focus && e.source === i.id))) : shown;
  const nodes: CardNode[] = visible.map(b => ({
    id: b.id, type: 'card', selected: ids.includes(b.id),
    position: {x: b.canvas.x, y: b.canvas.y}, width: cardWidth(b,editing), height: cardHeight(b,editing),
    // These cards have explicit dimensions. Keep handle bounds across controlled
    // updates even when an endpoint has just reappeared after ungrouping.
    handles: [
      {type:'target',position:Position.Left,x:-6,y:(cardHeight(b,editing))/2-6,width:12,height:12},
      {type:'source',position:Position.Right,x:cardWidth(b,editing)-6,y:(cardHeight(b,editing))/2-6,width:12,height:12},
    ],
    data: { block: b, logic, embedded: !!windowBlock, count: all.filter(i => i.group === b.group).length },
  }));
  const container = useRef<HTMLDivElement>(null);
  function tidy() {
    const bounds = container.current?.getBoundingClientRect();
    if (!bounds) return;
    dismiss();
    edit('');
    change(next=>{
      const box = arrange(next,page.id,ids);
      if (!box) return;
      const zoom = Math.max(.15,Math.min(1,(bounds.width-40)/box.width,(bounds.height-88)/box.height));
      const viewport = {
        x:(bounds.width-box.width*zoom)/2-box.x*zoom,
        y:60+Math.max(0,(bounds.height-88-box.height*zoom)/2)-box.y*zoom,
        zoom,
      };
      pageBy(next,page.id).canvas = viewport;
      void flow.setViewport(viewport);
    });
  }
  const jumpId = jump.id && endpoint(jump.id);
  const jumpTarget = useRef('');
  useEffect(() => {
    if (!jumpId || windowBlock || jumpTarget.current === jump.id + jump.seq) return;
    jumpTarget.current = jump.id + jump.seq;
    const timer = requestAnimationFrame(() => {
      const node = flow.getNode(jumpId);
      if (!node) return;
      const viewport = flow.getViewport();
      const x = node.position.x + (node.width || 0) / 2;
      const y = node.position.y + (node.height || 0) / 2;
      const bounds = container.current?.getBoundingClientRect();
      const px = x * viewport.zoom + viewport.x, py = y * viewport.zoom + viewport.y;
      if (jump.center || !bounds || px < 0 || px > bounds.width || py < 0 || py > bounds.height) {
        void flow.setCenter(x,y,{zoom:viewport.zoom});
      }
    });
    return () => { cancelAnimationFrame(timer); jumpTarget.current = ''; };
  }, [jumpId, jump, windowBlock, flow]);

  function create(x: number, y: number, parent = '') {
    const id = uid();
    change(n => {
      const b = append(n, page.id, '', parent);
      b.id = id;
      b.title = ''; b.autoSize = true;
      Object.assign(b.canvas, { x, y, width: 134, height: 60 });
      Object.assign(b.graph, { width: 160, height: 54 });
    });
    choose([id]); edit(id);
  }
  function createSpecial(kind: 'formula' | 'demo', x: number, y: number) {
    const id = uid();
    change(n => {
      const b = append(n, page.id, kind === 'formula' ? '公式' : '交互演示');
      b.id = id;
      if (kind === 'formula') {
        b.kind = 'formula';
        b.formula = 'x^2';
        b.canvas.height = 128;
        b.graph.height = 84;
      } else {
        b.kind = 'demo';
        b.html = demoSeed.html;
        b.css = demoSeed.css;
        b.js = demoSeed.js;
        b.canvas.width = 360;
        b.canvas.height = 260;
        b.graph.width = 240;
        b.graph.height = 156;
      }
      Object.assign(b.canvas, { x, y });
    });
    choose([id]); edit(id);
  }
  const addOptions: [string, () => void][] = [
    ['文本节点', () => add && create(add.flowX, add.flowY)],
    ['公式节点', () => add && createSpecial('formula', add.flowX, add.flowY)],
    ['交互演示', () => add && createSpecial('demo', add.flowX, add.flowY)],
    ...(!windowBlock ? [
      ['子页面', () => insert('子页面')],
      ['局部画布', () => insert('局部画布')],
      ['引用知识', () => insert('引用知识')],
      ['嵌入已有画布', () => insert('嵌入已有画布')],
      ['图片', () => insert('图片')],
      ['文件', () => insert('文件')],
    ] as [string, () => void][] : []),
  ];
  return <div ref={container} className="kb-board" aria-label={windowBlock ? '嵌入画布' : '自由画布视野'}
    onMouseDownCapture={down}
    onContextMenuCapture={e => {
      if (!(e.target as HTMLElement).closest('textarea,input,[contenteditable]')) {
        e.preventDefault(); e.stopPropagation();
      }
    }}
    onAuxClickCapture={e=>{ if (e.button===2) { e.preventDefault(); e.stopPropagation(); } }}
    onClickCapture={e=>{if (ignoreClick.current) { ignoreClick.current=false; e.stopPropagation(); }}}
    tabIndex={0} onKeyDown={e => {
      if (e.key === 'Escape' && add) { dismiss(); return; }
      if ((e.target as HTMLElement).closest('button,textarea,select,input,[contenteditable],dialog')) return;
      if (e.key === '0') {
        e.preventDefault(); void flow.zoomTo(1); return;
      }
      if (!ids.length) return;
      if (e.key==='F2' && ids.length===1) {
        const b=blockBy(d,ids[0]);
        if (!b.window && !b.ref) { e.preventDefault(); edit(b.id); }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault(); e.stopPropagation(); remove({ids}); return;
      }
      if (!['Tab','Enter'].includes(e.key) || e.shiftKey) return;
      const b = blockBy(d, ids[0]);
      if (!b || b.page !== page.id) return;
      e.preventDefault();
      const child = e.key === 'Tab';
      create(b.canvas.x + (child ? b.canvas.width + 58 : 0), b.canvas.y + (child ? 0 : b.canvas.height + 60), child ? b.id : b.parent);
    }}
    onDoubleClick={e => {
      clearTimeout(addTimer.current);
      setAdd(null);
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
    <ReactFlow<CardNode> nodes={nodes} nodeTypes={types} edgeTypes={edgeTypes} edges={edges} minZoom={.15} maxZoom={3}
      nodeDragThreshold={0} zoomOnDoubleClick={false} deleteKeyCode={null} multiSelectionKeyCode={['Meta','Control','Shift']}
      selectionOnDrag={false} panOnDrag selectionMode={SelectionMode.Partial}
      defaultViewport={camera || {x:0,y:0,zoom:windowBlock ? (window.innerWidth <= 760 ? .46 : .85) : 1}}
      onMoveStart={() => { clearTimeout(addTimer.current); setAdd(null); }}
      onMoveEnd={(_,v)=>saveViewport(v)}
      onPaneClick={e => {
        if (add) { dismiss(); return; }
        choose([]); edit('');
        clearTimeout(addTimer.current);
        if (e.detail > 1) return;
        const bounds = container.current?.getBoundingClientRect();
        if (!bounds) return;
        const point = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        const next = {
          x: Math.min(Math.max(8, e.clientX - bounds.left), Math.max(8, bounds.width - 250)),
          y: Math.min(Math.max(8, e.clientY - bounds.top), Math.max(8, bounds.height - 250)),
          flowX: point.x, flowY: point.y,
        };
        addTimer.current = window.setTimeout(() => setAdd(next), 260);
      }}

      onNodeClick={(e, node) => {
        clearTimeout(addTimer.current);
        setAdd(null);
        if (!(e.target as HTMLElement).closest('button,textarea,input,a,select')) container.current?.focus({preventScroll:true});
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
                  other.canvas.x += c.position.x - b.canvas.x;
                  other.canvas.y += c.position.y - b.canvas.y;
                }
              }
              Object.assign(b.canvas, c.position);
            } else if (c.type === 'dimensions' && c.dimensions) { Object.assign(b.canvas, c.dimensions); b.autoSize = false; }
          }
        }, false);
      }}
      onConnect={c => link(c.source, c.target)}
      onEdgeClick={(_, e) => {
        const l = d.links.find(i => i.id === e.id);
        if (l) link(l.start, l.end, l.id);
        else if (e.id.startsWith('parent-')) {
          const child = blockBy(d,e.id.slice(7));
          if (child?.parent) link(child.parent,child.id,e.id);
        } else if (e.id.startsWith('ref-')) menu(e.id.slice(4));
      }}>
      <Background gap={21} size={1.1} color="#d9d7e1"/>
    </ReactFlow>
    {!windowBlock && all.length>1 && <button className="kb-arrange" type="button"
      title={ids.length>1 ? '只整理选中的节点及同组成员' : '整理当前画布，可撤销'}
      onClick={tidy}><Network size={16}/>{ids.length>1 ? '整理选中' : '自动整理'}</button>}
    {drag && <svg className="kb-drag" aria-hidden="true">
      {drag.kind === 'box'
        ? <rect x={Math.min(drag.x,drag.x+drag.dx)} y={Math.min(drag.y,drag.y+drag.dy)}
            width={Math.max(8,Math.abs(drag.dx))} height={Math.max(8,Math.abs(drag.dy))} rx="3"/>
        : <line x1={drag.x} y1={drag.y} x2={drag.x+drag.dx} y2={drag.y+drag.dy}/>}
    </svg>}
    {add && <div className="kb-add-menu" style={{left: add.x, top: add.y}}
      onPointerDown={e => e.stopPropagation()}>
      <strong>添加到画布</strong>
      <div className="kb-add-grid">
        {addOptions.map(([name, run]) => <button key={name} type="button" onClick={() => {
          setAdd(null); run();
        }}>{name}</button>)}
      </div>
      <small>双击写文本 · 长按框选 · 右键或 Alt + 左键拖线</small>
    </div>}
    {!all.length && <div className="kb-empty">双击空白处书写，或拖入图片和文件</div>}
    {logic && <select aria-label="关系范围" className="kb-scope" value={page.filter || '全部关系'}
      onChange={e => change(n => { pageBy(n,page.id).filter = e.target.value as NotePage['filter']; })}>
      <option>全部关系</option><option>文档主干</option><option>局部关系</option>
    </select>}
  </div>;
}
export function Board(props: Props) {
  return <ReactFlowProvider><Surface {...props}/></ReactFlowProvider>;
}
