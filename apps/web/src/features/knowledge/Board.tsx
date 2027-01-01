import {branch} from './editing';
import {MiniWindow} from './SpaceUI';
import {RegionFrames,colors} from './RegionTools';
import {path,bounds as regionBounds,inside} from './regions';
import {useCamera} from './useCamera';
import { route, type Center } from './routes';
import { Resize, type Preview } from './Resize';
import { arrange } from './arrange';
import {
  Background, BaseEdge, type EdgeProps, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider,
  SelectionMode, useReactFlow, useStore, type Node, type NodeProps, type Edge,
} from '@xyflow/react';
import { ArrowUpRight, Network, Pencil, Ellipsis, Trash2 } from 'lucide-react';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import type { NoteBlock, NotePage, Region } from '@/lib/v1-types';
import { detachParent, append, blockBy, connect, documentBlocks, label, ordered, original, pageBy, uid } from './model';
import { useDesk } from './desk';
import { RichTitle, placeSelection } from './VisualText';
import { BlockBody, Editor, Render } from './Editor';
import { useBoardMouse } from './useBoardMouse';
import { demoSeed } from './Demo';

type CardNode = Node<{multi:boolean;block: NoteBlock; summary?:Region;snap?:boolean; logic: boolean; embedded: boolean; count: number; preview:Preview}, 'card'>;

function titleFont(b:NoteBlock){
  return Math.min(Math.max(20,b.font||16),Math.max(14,(b.canvas.height-16)/1.4));
}

function presentation(b: NoteBlock, editing: string) {
  if (!b.window && !b.ref && editing === b.id) return '原位编辑';
  if (b.compact) return '仅标题';
  return '全文';
}

function cardWidth(b: NoteBlock, editing: string) {
  const mode = presentation(b,editing);
  if (mode === '仅标题') return Math.min(b.canvas.width,212);
  return b.canvas.width;
}

function cardHeight(b: NoteBlock, editing: string) {
  const mode = presentation(b,editing);
  if (mode === '仅标题') return Math.min(b.canvas.height,68);
  return b.canvas.height;
}

function Card({data, selected}: NodeProps<CardNode>) {
  const { region,change,d, menu, open, editing, edit, detail, select, remove } = useDesk();
  const {block: b, count} = data;

  const pending=useRef<{title:boolean;offset:number}|null>(null);
  const card=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(editing!==b.id||!pending.current)return;
    const {title,offset}=pending.current;
    pending.current=null;
    const field=card.current?.querySelector<HTMLElement>(title?'.kb-node-title':'.kb-paper-text');
    field?.focus({preventScroll:true});
    if(field)placeSelection(field,offset);
  },[editing,b.id]);
  const summary=data.summary;
  if(summary) return <div className="zr-summary" style={{color:colors[summary.color||'紫'],fontSize:b.font}}
    onDoubleClick={()=>region(summary.id)}>
    <button onClick={()=>region(summary.id)}>{summary.title} · {count}</button>
    {summary.folded && <button onClick={()=>change(n=>{pageBy(n).regions!.find(i=>i.id===summary.id)!.folded=false;})}>展开区域</button>}
  </div>;
  // React Flow can keep the outgoing card for one render after a subcanvas is dissolved.
  if (!blockBy(d, b.id)) return null;
  const raw = original(d, b);
  const mode = data.logic && !b.window && editing!==b.id?'仅标题':presentation(b,editing);
  const writing = mode === '原位编辑';
  const name = label(d, b);
  const enter = () => {
    if (b.window) open(b.window);
    else if (b.ref || b.kind === 'formula' || b.kind === 'demo' || b.title?.trim() || b.text.trim()) detail(b.id);
    else { select([b.id]); edit(b.id); }
  };
  return <div ref={card} className="kb-card" data-node-color={b.color}
    title={!writing && !b.window ? '单击选中 · 拖动移动 · 双击文字编辑 · 双击留白查看详情 · Ctrl 拖动分支 · 右键拖动连线' : undefined}
    data-snap={data.snap} data-active={selected} data-mode={writing ? '原位编辑' : mode}
    style={{fontSize:data.logic?titleFont(b):b.font||16}} onDoubleClick={e => {
      e.stopPropagation();
      const target=e.target as HTMLElement;
      if(writing||data.multi||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
        target.closest('a,button,textarea,input,iframe,.react-flow__handle'))return;
      if(b.ref||b.window){enter();return;}
      if(b.kind==='formula'&&target.closest('.katex')){edit(b.id);return;}
      if(b.kind&&b.kind!=='text'){enter();return;}
      const hit=document.caretRangeFromPoint?.(e.clientX,e.clientY);
      const node=hit?.startContainer;
      const titleRow=target.closest('.kb-card-title');
      if(titleRow&&b.title!==undefined){
        const before=document.createRange();
        before.selectNodeContents(titleRow);
        if(hit&&node&&titleRow.contains(node))before.setEnd(node,hit.startOffset);
        pending.current={title:true,offset:before.toString().length};
        edit(b.id);return;
      }
      if(target.closest('.katex')){edit(b.id);return;}
      if(!hit||!node||node.nodeType!==Node.TEXT_NODE||!target.closest('.kb-card-content')||!target.contains(node)){enter();return;}
      const line=document.createRange();
      line.selectNodeContents(node);
      if(!Array.from(line.getClientRects()).some(r=>r.left<=e.clientX&&r.right>=e.clientX&&r.top<=e.clientY&&r.bottom>=e.clientY)){enter();return;}
      const title=!!node.parentElement?.closest('.kb-card-title')||(mode==='仅标题'&&!!b.title);
      const before=document.createRange();
      before.selectNodeContents(target.closest('.kb-card-title,.kb-markdown,.kb-card-content')!);
      before.setEnd(node,hit.startOffset);
      pending.current={title,offset:before.toString().length};
      edit(b.id);
    }}>
    {selected && mode!=='仅标题' && <Resize block={b} preview={data.preview}/>}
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
        {mode !== '仅标题' && <MiniWindow id={b.window}/>}
      </> : mode === '仅标题' ? (raw.title?.trim()?<RichTitle text={raw.title}/>:<strong>{name}</strong>)
        : raw.kind === 'formula' || raw.kind === 'demo' || raw.title || raw.text ? <BlockBody b={raw}/> : <Render text="双击书写…"/>}
    </div>}
    <Handle type="source" position={Position.Right}/>
  </div>;
}
// Use the same immutable geometry for the card and both ends of every incident edge.
// All card positions are local to this board. React Flow applies the viewport once.
function cardBox(b:NoteBlock, editing:string, override?:NoteBlock['canvas']) {
  const width=override?.width ?? cardWidth(b,editing), height=override?.height ?? cardHeight(b,editing);
  const {x,y}=override ?? b.canvas;
  return {position:{x,y},width,height,center:{x:x+width/2,y:y+height/2,w:width/2,h:height/2}};
}
type Relation = Edge<{start:Center;end:Center;boxes:Center[];logical:boolean;right:boolean},'relation'>;
function RelationEdge(props: EdgeProps<Relation>) {
  if (!props.data) return null;
  const {start,end,boxes,right}=props.data;
  const [path,labelX,labelY]=route(start,end,boxes,right);
  return <BaseEdge path={path} labelX={labelX} labelY={labelY} markerEnd={props.markerEnd}
    label={props.label} style={props.style} labelStyle={props.labelStyle}
    labelBgStyle={props.labelBgStyle} interactionWidth={24} labelBgBorderRadius={5} labelBgPadding={[5,3]}/>;
}
const edgeTypes = {relation: RelationEdge};
const types = {card: Card};
// Only the meter and grid need the intermediate zoom frames.
function ZoomPercent() {
  const percent = useStore(s => Math.round(s.transform[2]*100));
  return <>{percent}%</>;
}

function CanvasGrid() {
  const zoom = useStore(s => s.transform[2]);
  return <Background gap={24*2**Math.ceil(Math.log2(.75/zoom))} size={1.1/zoom} color="#d9d7e1"/>;
}
type Props = {page: NotePage; windowBlock?: NoteBlock};

function Surface({page, windowBlock}: Props) {
  const {d, change, select, selected, edit, editing, link, jump, upload, menu, remove, insert} = useDesk();
  const flow = useReactFlow<CardNode>();
  const [multi,toggle]=useState(false);
  const [local, setLocal] = useState<string[]>([]);
  const [add, setAdd] = useState<{x: number; y: number; flowX: number; flowY: number} | null>(null);
  const addTimer = useRef(0);
  useEffect(() => () => clearTimeout(addTimer.current), []);
  // View preferences stay on this device. Zoom never changes the user's choice.
  const key='zhitu.cards.v1:'+page.id+':'+(page.activeRegion||'');
  const [modes,setModes]=useState<{titles:boolean;exceptions:string[]}>(()=>{
    const fallback={titles:false,exceptions:[]};
    if(windowBlock)return fallback;
    try{
      const raw=localStorage.getItem(key);
      if(!raw||raw==='full'||raw==='title')return {...fallback,titles:raw==='title'};
      const saved=JSON.parse(raw);
      if(typeof saved.titles==='boolean'&&Array.isArray(saved.exceptions))return saved;
    }catch{/* fall back when storage is disabled */}
    return fallback;
  });
  const [direction,setDirection]=useState<'right'|'down'>(()=>{
    try{return localStorage.getItem(key+':direction')==='right'?'right':'down';}catch{return 'down';}
  });
  const right=direction==='right';
  const exceptions=new Set(modes.exceptions);
  const isTitle=(id:string)=>modes.titles!==exceptions.has(id);
  const ids = (windowBlock ? local : selected).filter(id => blockBy(d,id)?.place === page.id);
  const movingBranch=useRef('');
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
  const {drag,down,ignoreClick} = useBoardMouse(choose,link,id=>{
    if(ids.length&&!ids.includes(id)&&!windowBlock)link(ids[0],id);
    else menu(id);
  },saveViewport,dismiss);
  const camera = windowBlock ? windowBlock.camera : page.canvas;
  const zoom = camera?.zoom ?? (windowBlock ? (window.innerWidth <= 760 ? .46 : .85) : 1);
  const indexed = new Map(d.blocks.map(b=>[b.id,b]));
  const all = d.blocks.filter(b => b.place === page.id && (windowBlock || inside(page,b)));
  const hidden=new Set<string>();
  const summaries=new Map<string,{r:Region;count:number}>();
  const redirects=new Map<string,string>();
  if(!windowBlock) for(const b of all) {
    const chain=path(page,b.region);
    const inner=chain.slice(page.activeRegion?chain.findIndex(i=>i.id===page.activeRegion)+1:0);
    const index=inner.findIndex(r=>r.folded);
    if(index<0) continue;
    for(const item of inner.slice(index))hidden.add(item.id);
    const r=inner[index],id='region:'+r.id;
    redirects.set(b.id,id);
    summaries.set(id,{r,count:(summaries.get(id)?.count||0)+1});
  }
  const shown = all.filter(b => !redirects.has(b.id) && (!b.compact || all.find(i => i.group === b.group) === b));
  for(const [id,{r}] of summaries){
    const box=regionBounds(page,r,all)!;
    const scale=Math.min(12,Math.max(1,.55/zoom));
    const width=248*scale,height=98*scale;
    shown.push({...box.members[0],id,compact:false,font:17*scale,canvas:{x:box.x+(box.width-width)/2,y:box.y+(box.height-height)/2,width,height}});
  }
  // Map endpoints for painting only. Saved links always identify the real blocks.
  function endpoint(id: string): string | undefined {
    if(redirects.has(id))return redirects.get(id);
    const b = indexed.get(id);
    if (!b) return;
    if (b.place === page.id) return b.compact ? shown.find(i => i.group === b.group)?.id : id;
    const visited=new Set([b.place]);
    for(const place of visited){
      const wrapper=all.find(i=>i.window===place);
      if(wrapper)return redirects.get(wrapper.id)||wrapper.id;
      for(const w of d.blocks)if(w.window===place&&w.place!==page.id)visited.add(w.place);
    }
    return shown.find(i => i.ref === id)?.id;
  }
  // Keep pointer previews local. Only commit the final resize to history and storage.
  const [resize,setResize]=useState<{id:string;box:NoteBlock['canvas']}>();
  const preview:Preview=(id,box)=>setResize(box?{id,box}:undefined);
  const [positions,setPositions]=useState(new Map<string,{x:number;y:number}>());
  const targets=shown.filter(b=>!b.window&&!b.compact&&!summaries.has(b.id)&&(!ids.length||ids.includes(b.id)));
  const countTitles=targets.filter(b=>isTitle(b.id)).length;
  const mixed=countTitles>0&&countTitles<targets.length;
  function displayMode(value:boolean){
    if(!targets.length)return;
    if(ids.length){
      for(const b of targets){
        if(value===modes.titles)exceptions.delete(b.id);
        else exceptions.add(b.id);
      }
    }
    const next=ids.length?{titles:modes.titles,exceptions:[...exceptions]}:{titles:value,exceptions:[]};
    setModes(next);
    try{localStorage.setItem(key,JSON.stringify(next));}catch{/* session only */}
  }
  const titleOnly=(b:NoteBlock)=>isTitle(b.id) && !b.window && !b.compact && !summaries.has(b.id) && editing!==b.id;
  const offsets=new Map<string,{x:number;y:number}>();
  const boxes = new Map(shown.map(b=>{
    const box=cardBox(b,editing,resize?.id===b.id?resize.box:undefined);
    if(titleOnly(b)){
      // Keep original centers and dimensions in storage, including on drag.
      const units=Array.from(label(d,b)).reduce((n,c)=>n+(/^[ -~]$/.test(c) ? .57 : 1),0);
      const font=titleFont(b);
      const width=Math.min(box.width,Math.max(112,Math.min(300,Math.ceil(units*font)+36)));
      const height=Math.min(box.height,Math.ceil(font*(units*font>width-28?2.8:1.45))+20);
      const offset={x:(box.width-width)/2,y:(box.height-height)/2};
      offsets.set(b.id,offset);
      box.position={x:box.position.x+offset.x,y:box.position.y+offset.y};
      box.width=width;box.height=height;
      box.center.w=width/2;box.center.h=height/2;
    }
    const position=positions.get(b.id);
    if (position) {
      const shift=offsets.get(b.id);
      box.position={x:position.x+(shift?.x||0),y:position.y+(shift?.y||0)};
      box.center.x=box.position.x+box.center.w;
      box.center.y=box.position.y+box.center.h;
    }
    return [b.id,box];
  }));
  const centers:Center[]=[];
  const groups = new Map<string,number>();
  for (const b of all) if (b.group) groups.set(b.group,(groups.get(b.group)||0)+1);
  const [hovered,hover]=useState('');
  const edges: Relation[] = [];
  function edge(id: string, a: string, b: string, name: string, main = false) {
    const source = endpoint(a), target = endpoint(b);
    if (!source || !target || source === target) return;
    const start=boxes.get(source)?.center, end=boxes.get(target)?.center;
    if (!start || !end) return;
    const aggregate=source!==a||target!==b;
    if(aggregate){
      id='aggregate:'+id;
      const current=edges.find(e=>e.id.startsWith('aggregate:')&&e.source===source&&e.target===target&&e.data?.logical===!main);
      if(current){current.label=String(Number(current.label)+1);return;}
      name='1';
    }
    if (edges.some(e => e.source === source && e.target === target && e.label === name && Boolean(e.style?.strokeDasharray)===!main && e.id.startsWith('parent-')===id.startsWith('parent-'))) return;
    const related = ids.includes(source) || ids.includes(target) || hovered===source || hovered===target;
    const labeled = aggregate;
    const faded = (!!hovered||ids.length>0) && !related;
    const color = main ? '#8163cc' : '#497d9b';
    edges.push({id, source, target, reconnectable:source===a&&target===b&&!id.startsWith('ref-'), data:{start,end,boxes:centers,logical:!main,right}, label: name, type: 'relation', animated: false,
      markerEnd: !main || id.startsWith('parent-') ? undefined : {type: MarkerType.ArrowClosed, color}, className:main?'kb-trunk':'kb-association',
      style: {stroke:color, strokeDasharray:main?undefined:(6/zoom)+' '+(5/zoom), strokeWidth:(related?2:main?1.45:1.18)/zoom, opacity:faded ? .14 : related ? 1 : main ? .8 : .6},
      labelStyle: {opacity: labeled ? 1 : 0, fontSize: 12*Math.min(5,1/zoom), fill: '#665789'},
      labelBgStyle:{opacity:labeled ? .96 : 0,fill:'#f4f0ff'}});
  }
  for (const b of d.blocks) {
    if (b.parent) edge('parent-' + b.id, b.parent, b.id, b.parentLabel || '包含', true);
    if (b.ref && page.filter !== '文档主干') edge('ref-' + b.id, b.id, b.ref, '引用');
  }
  const spine = page.filter==='文档主干'
    ? new Map(ordered(documentBlocks(d,page.id)).map((b,i)=>[b.id,i])) : undefined;
  for (const l of d.links) {
    if(spine){
      const start=endpoint(l.start),end=endpoint(l.end);
      if(l.logical||!start||!end||!spine.has(start)||!spine.has(end)||spine.get(start)!>=spine.get(end)!)continue;
    }
    edge(l.id, l.start, l.end, l.label, !l.logical);
  }
  const focus = ids[0] || page.focus;
  const visible = page.filter === '局部关系' && focus && shown.some(i => i.id === focus)
    ? shown.filter(i => i.id === focus || edges.some(e => (e.source === focus && e.target === i.id) || (e.target === focus && e.source === i.id))) : shown;
  const visibleIds = new Set(visible.map(b=>b.id));
  for(const b of visible)centers.push(boxes.get(b.id)!.center);
  const displayed = edges.filter(e=>visibleIds.has(e.source) && visibleIds.has(e.target) &&
    (page.filter!=='局部关系' || !focus || !visibleIds.has(focus) || e.source===focus || e.target===focus));
  const nodes: CardNode[] = visible.map(b => {
    const {position,width,height}=boxes.get(b.id)!;
    return {
      id:b.id, draggable:!summaries.has(b.id),selectable:!summaries.has(b.id),connectable:!summaries.has(b.id), type:'card', selected:ids.includes(b.id), position,width,height,
      handles:[
        {type:'target',position:Position.Left,x:-6,y:height/2-6,width:12,height:12},
        {type:'source',position:Position.Right,x:width-6,y:height/2-6,width:12,height:12},
      ],
      data:{multi,block:b,logic:titleOnly(b),snap:drag?.target===b.id,summary:summaries.get(b.id)?.r,preview,embedded:!!windowBlock,count:summaries.get(b.id)?.count || (b.group ? groups.get(b.group)||1 : 1)},
    };
  });
  const container = useRef<HTMLDivElement>(null);
  const {travel,remember,wheeling,settle}=useCamera(container);
  const dragTransform=useStore(s=>drag?.source ? s.transform : null);
  const jumpTarget = useRef('');
  useEffect(()=>{
    if(windowBlock||!flow.viewportInitialized)return;
    if(jump.id.startsWith('region:')){
      const r=page.regions?.find(i=>i.id===jump.id.slice(7));
      const rect=r&&regionBounds(page,r,all);
      if(rect && jumpTarget.current!==jump.id+jump.seq){
        jumpTarget.current=jump.id+jump.seq;
        const area=container.current?.getBoundingClientRect();
        if(area){
          remember();
          const zoom=Math.max(.01,Math.min(1.2,(area.width-48)/rect.width,(area.height-140)/rect.height));
          void flow.setCenter(rect.x+rect.width/2,rect.y+rect.height/2,{zoom,duration:200});
        }
      }
    }

  },[jump,page,all,flow,windowBlock,remember]);
  const start=drag?.source?boxes.get(drag.source)?.center:undefined;
  const end=drag?.target?boxes.get(drag.target)?.center:undefined;
  function fitAll(){
    const area=container.current?.getBoundingClientRect();
    if(!area||!all.length)return;
    dismiss();
    remember();
    // Include nested headings, not just React Flow nodes. Reserve both toolbars.
    const rects=all.map(b=>b.canvas);
    for(const r of page.regions||[]){
      if((r.parent||'')!==(page.activeRegion||''))continue;
      const frame=regionBounds(page,r,all);
      if(frame)rects.push(frame);
    }
    const left=Math.min(...rects.map(b=>b.x)), top=Math.min(...rects.map(b=>b.y));
    const width=Math.max(...rects.map(b=>b.x+b.width))-left;
    const height=Math.max(...rects.map(b=>b.y+b.height))-top;
    const zoom=Math.max(.01,Math.min(1,(area.width-36)/width,(area.height-132)/height));
    void flow.setViewport({zoom,x:area.width/2-(left+width/2)*zoom,y:area.height/2-(top+height/2)*zoom});
  }
  function tidy(axis=direction) {
    const bounds = container.current?.getBoundingClientRect();
    if (!bounds) return;
    dismiss();
    edit('');
    change(next=>{
      remember();
      const box = arrange(next,page.id,page.activeRegion&&ids.length<2?all.map(b=>b.id):ids,!!page.activeRegion,axis);
      if (!box) return;
      const zoom = Math.max(.01,Math.min(1,(bounds.width-40)/box.width,(bounds.height-88)/box.height));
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
        void flow.setCenter(x,y,{zoom:jump.center?Math.max(.9,viewport.zoom):viewport.zoom});
      }
    });
    return () => { cancelAnimationFrame(timer); jumpTarget.current = ''; };
  }, [jumpId, jump, windowBlock, flow]);

  function create(x: number, y: number, parent = '') {
    const id = uid();
    change(n => {
      const source=parent?blockBy(n,parent):undefined;
      const b = append(n, source?.page||page.id, '', parent);
      b.place=page.id;
      b.spatial=source?.spatial||b.place!==b.page;
      b.id = id;
      if(!windowBlock)b.region=page.activeRegion;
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
      if(!windowBlock)b.region=page.activeRegion;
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
    onMouseDownCapture={e=>{
      const node=(e.target as HTMLElement).closest<HTMLElement>('.react-flow__node');
      movingBranch.current=e.button===0&&(e.ctrlKey||e.metaKey)?node?.dataset.id||'':'';
      if(e.button===0&&(e.target as HTMLElement).classList.contains('react-flow__pane'))remember();
      if(node){clearTimeout(addTimer.current);setAdd(null);}
      down(e);
    }}
    onContextMenuCapture={e => {
      if (!(e.target as HTMLElement).closest('textarea,input,[contenteditable],.react-flow__edge')) {
        e.preventDefault(); e.stopPropagation();
      }
    }}
    onAuxClickCapture={e=>{ if (e.button===2) { e.preventDefault(); e.stopPropagation(); } }}
    onClickCapture={e=>{if (ignoreClick.current) { ignoreClick.current=false; e.stopPropagation(); }}}
    tabIndex={0} onKeyDown={e => {
      if (e.key === 'Escape' && add) { dismiss(); return; }
      if ((e.target as HTMLElement).closest('button,textarea,select,input,[contenteditable],math-field,dialog')) return;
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
      if (!b || b.place !== page.id) return;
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
        create(point.x, point.y, current && current.place === page.id ? current.heading ? current.id : current.parent : '');
      }
    }}
    onDragOver={e => e.preventDefault()} onDrop={e => {
      e.stopPropagation(); e.preventDefault();
      const point = flow.screenToFlowPosition({x: e.clientX, y: e.clientY});
      Array.from(e.dataTransfer.files).forEach((file, i) => upload(file, windowBlock?.id, { x: point.x + i * 36, y: point.y + i * 36 }));
    }}>
    <ReactFlow<CardNode> nodes={nodes} nodeTypes={types} edgeTypes={edgeTypes} edges={displayed} minZoom={.01} maxZoom={8} zoomOnScroll={false}
      fitView={!!page.activeRegion&&!camera&&!windowBlock&&!!nodes.length} fitViewOptions={{padding:.2,maxZoom:1}}
      nodeDragThreshold={0} zoomOnDoubleClick={false} deleteKeyCode={null} multiSelectionKeyCode={['Meta','Control','Shift']}
      selectionOnDrag={false} panOnDrag selectionMode={SelectionMode.Partial}
      defaultViewport={camera || {x:0,y:0,zoom}}
      onMoveStart={() => { clearTimeout(addTimer.current); setAdd(null); }}
      onMoveEnd={(_,v)=>settle(()=>saveViewport(v))}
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

      onNodeMouseEnter={(_,node)=>{if(!wheeling.current)hover(node.id);}}
      onNodeMouseLeave={()=>hover('')}
      onNodeClick={(e, node) => {
        clearTimeout(addTimer.current);
        setAdd(null);
        if (!(e.target as HTMLElement).closest('button,textarea,input,a,select,[contenteditable],math-field')) container.current?.focus({preventScroll:true});
        if(multi&&!node.data.summary){choose(ids.includes(node.id)?ids.filter(i=>i!==node.id):[...ids,node.id]);return;}
        if (!node.data.summary && node.data.block.group && !e.shiftKey && !e.ctrlKey) choose(all.filter(i => i.group === node.data.block.group).map(i => i.id));
      }}
      onNodesChange={changes => {
        const picks = changes.filter(c => c.type === 'select');
        if (!multi&&picks.length) {
          const next = new Set(ids);
          for (const c of picks) { if (c.selected) next.add(c.id); else next.delete(c.id); }
          choose([...next]);
        }
        const moves=new Map<string,{x:number;y:number}>();
        let moving=false;
        for (const c of changes) if (c.type==='position' && c.position) {
          const shift=offsets.get(c.id);
          moves.set(c.id,{x:c.position.x-(shift?.x||0),y:c.position.y-(shift?.y||0)});
          moving ||= !!c.dragging;
        }
        if (!moves.size) return;
        const root=movingBranch.current;
        const anchor=moves.get(root);
        if(anchor){
          const origin=blockBy(d,root).canvas;
          const dx=anchor.x-origin.x,dy=anchor.y-origin.y;
          moves.clear();
          for(const id of branch(d,all,[root])){
            const {x,y}=blockBy(d,id).canvas;
            moves.set(id,{x:x+dx,y:y+dy});
          }
        }
        if(!moving)movingBranch.current='';
        if (moving) { setPositions(moves); return; }
        setPositions(new Map());
        change(n=>{
          for (const [id,position] of moves) {
            const b=blockBy(n,id);
            if (!b) continue;
            if (b.group && b.compact) for (const other of n.blocks) {
              if (other!==b && other.group===b.group && !moves.has(other.id)) {
                other.canvas.x+=position.x-b.canvas.x;
                other.canvas.y+=position.y-b.canvas.y;
              }
            }

            Object.assign(b.canvas,position);
          }
        });
      }}
      onConnect={c => link(c.source, c.target)}
      onReconnect={(edge,c)=>{
        if(!c.source||!c.target||c.source===c.target)return;
        change(n=>{
          const old=n.links.find(i=>i.id===edge.id);
          if(old){
            n.links=n.links.filter(i=>i.id!==old.id);
            connect(n,c.source,c.target,old.label,true,!!old.logical);
          } else if(edge.id.startsWith('parent-')){
            const child=blockBy(n,edge.id.slice(7));
            const label=child.parentLabel||'包含';
            detachParent(n,child);
            connect(n,c.source,c.target,label,false);
          }
        });
      }}
      onEdgeContextMenu={(event,e)=>{
        event.preventDefault();
        if(e.reconnectable)link(e.source,e.target,e.id);
      }}
      onEdgeClick={(_, e) => {
        if(e.id.startsWith('aggregate:')||summaries.has(e.source)||summaries.has(e.target))return;
        const l = d.links.find(i => i.id === e.id);
        if (l) link(l.start, l.end, l.id);
        else if (e.id.startsWith('parent-')) {
          const child = blockBy(d,e.id.slice(7));
          if (child?.parent) link(child.parent,child.id,e.id);
        } else if (e.id.startsWith('ref-')) menu(e.id.slice(4));
      }}>
      {!windowBlock&&!!page.regions?.length&&<RegionFrames page={page} blocks={all} positions={positions} move={setPositions} zoom={zoom} hidden={hidden}/>}
      <CanvasGrid/>
    </ReactFlow>
    {!windowBlock&&<div className="zr-meter">
      <button aria-pressed={multi} onClick={()=>toggle(!multi)}>多选</button>
      <button aria-label="上一个视野" title="上一个视野" onClick={()=>travel(true)}>←</button>
      <button aria-label="下一个视野" title="下一个视野" onClick={()=>travel(false)}>→</button>
      <button aria-label="缩小画布"  onClick={()=>{remember();void flow.zoomOut({duration:160});}}>−</button>
      <button title="恢复 100%" onClick={()=>{remember();void flow.zoomTo(1,{duration:180});}}><ZoomPercent/></button>
      <button aria-label="放大画布" onClick={()=>{remember();void flow.zoomIn({duration:160});}}>＋</button>
    {all.length>0 && <div className="kb-card-modes" role="group" aria-label="节点显示">
      <span>{ids.length?'选中 '+targets.length:'全部'}{mixed?' · 混合':''}</span>
      <button disabled={!targets.length} aria-pressed={!!targets.length&&!countTitles} onClick={()=>displayMode(false)}>全文</button>
      <button disabled={!targets.length} aria-pressed={!!targets.length&&countTitles===targets.length} onClick={()=>displayMode(true)}>仅标题</button>
    </div>}
    </div>}
    {!windowBlock && all.length>0 && <button className="kb-fit" title="适应全部可见节点"
      onClick={fitAll}>适应全部</button>}
    {!windowBlock && all.length>1 && <select className="kb-direction" aria-label="整理方向" title="选择方向并整理" value={direction} onChange={e=>{
      const next=e.target.value==='right'?'right':'down';
      setDirection(next);
      try{localStorage.setItem(key+':direction',next);}catch{/* session only */}
      tidy(next);
    }}>
      <option value="down">↓ 向下</option><option value="right">→ 向右</option>
    </select>}
    {!windowBlock && all.length>1 && <button className="kb-arrange" type="button"
      title={ids.length>1 ? '只整理选中的节点及同组成员' : '整理当前画布，可撤销'}
      onClick={()=>tidy()}><Network size={16}/>{ids.length>1 ? '整理选中' : '自动整理'}</button>}
    {drag && <svg className="kb-drag" aria-hidden="true">
      {drag.kind === 'box'
        ? <rect x={Math.min(drag.x,drag.x+drag.dx)} y={Math.min(drag.y,drag.y+drag.dy)}
            width={Math.max(8,Math.abs(drag.dx))} height={Math.max(8,Math.abs(drag.dy))} rx="3"/>
        : start && end && dragTransform ? <path fill="none" vectorEffect="non-scaling-stroke" transform={`translate(${dragTransform[0]} ${dragTransform[1]}) scale(${dragTransform[2]})`} d={route(start,end,centers,right)[0]}/>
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
    {!windowBlock && (all.length>1 || zoom<.75) && <select aria-label="关系范围" className="kb-scope" value={page.filter || '全部关系'}
      onChange={e => change(n => { pageBy(n,page.id).filter = e.target.value as NotePage['filter']; })}>
      <option>全部关系</option><option>文档主干</option><option>局部关系</option>
    </select>}
  </div>;
}
export function Board(props: Props) {
  return <ReactFlowProvider><Surface key={props.page.id+':'+(props.page.activeRegion||'')} {...props}/></ReactFlowProvider>;
}
