import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useReactFlow, type Viewport } from '@xyflow/react';

type Drag = {source?:string;target?:string;kind:'box'|'wire';x:number;y:number;dx:number;dy:number};

export function useBoardMouse(choose:(ids:string[])=>void, link:(a:string,b:string)=>void,
  menu:(id:string)=>void, save:(v:Viewport)=>void, dismiss:()=>void) {
  const flow = useReactFlow();
  const [drag,setDrag] = useState<Drag>();
  const cancel = useRef<() => void>(()=>{});
  const ignoreClick = useRef(false);
  const releaseMenuGuard = useRef<()=>void>(()=>{});
  useEffect(()=>()=>{cancel.current(); releaseMenuGuard.current();},[]);

  // Windows may dispatch contextmenu after mouseup, over the dialog or outside the canvas.
  function guardRightDrag() {
    releaseMenuGuard.current();
    const stop = (event:Event)=>{ event.preventDefault(); event.stopPropagation(); };
    const clear = ()=>{
      window.removeEventListener('contextmenu',stop,true);
      window.removeEventListener('auxclick',stop,true);
      window.removeEventListener('pointerdown',clear,true);
      releaseMenuGuard.current = ()=>{};
    };
    window.addEventListener('contextmenu',stop,true);
    window.addEventListener('auxclick',stop,true);
    window.addEventListener('pointerdown',clear,true);
    releaseMenuGuard.current = clear;
    return clear;
  }

  function down(e:MouseEvent<HTMLDivElement>) {
    ignoreClick.current = false;
    const el = e.target as HTMLElement;
    if ((e.nativeEvent as globalThis.MouseEvent & {sourceCapabilities?:{firesTouchEvents:boolean}}).sourceCapabilities?.firesTouchEvents || el.closest('textarea,input,button,select,[contenteditable]') || (el.closest('a') && e.button !== 2 && !e.altKey)) return;
    const board = e.currentTarget;
    const source = e.button === 2 || (e.button === 0 && e.altKey) ? el.closest<HTMLElement>('.react-flow__node')?.dataset.id : '';
    if (source?.startsWith('region:'))return;
    if (!source && !(e.button === 0 && el.classList.contains('react-flow__pane'))) return;
    e.stopPropagation();
    cancel.current();
    const clearGuard = source && e.button===2 ? guardRightDrag() : undefined;
    if (source) e.preventDefault();
    board.focus({preventScroll:true});
    const bounds = board.getBoundingClientRect(), view = flow.getViewport();
    const x = e.clientX - bounds.left, y = e.clientY - bounds.top;
    const anchor = flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
    let held = false, moved = false;
    const timer = window.setTimeout(()=>{
      if (source?.startsWith('region:'))return;
    if (!source && !moved) {
        held = true;
        dismiss();
        setDrag({kind:'box',x,y,dx:0,dy:0});
      }
    },320);
    function nearest(ev:globalThis.MouseEvent){
      const hit=document.elementFromPoint(ev.clientX,ev.clientY)?.closest<HTMLElement>('.react-flow__node');
      if(hit && board.contains(hit)) return hit.dataset.id===source || hit.dataset.id?.startsWith('region:')?undefined:hit.dataset.id;
      if(ev.clientX<bounds.left||ev.clientX>bounds.right||ev.clientY<bounds.top||ev.clientY>bounds.bottom)return;
      const pos=flow.screenToFlowPosition({x:ev.clientX,y:ev.clientY});
      let best=14/view.zoom,id:string|undefined;
      for(const node of flow.getNodes()){
        if(node.id===source||node.id.startsWith('region:'))continue;
        const x=pos.x-node.position.x,y=pos.y-node.position.y;
        const dist=Math.hypot(Math.max(0,-x,x-(node.width||0)),Math.max(0,-y,y-(node.height||0)));
        if(dist<best){best=dist;id=node.id;}
      }
      return id;
    }
    function move(ev:globalThis.MouseEvent) {
      const dx = ev.clientX-e.clientX, dy = ev.clientY-e.clientY;
      if (!moved && Math.hypot(dx,dy)<4) return;
      ev.preventDefault();
      if (!moved) dismiss();
      moved = true;
      if (source || held) setDrag({source:source||undefined,target:source?nearest(ev):undefined,kind:source?'wire':'box',x,y,dx,dy});
      else void flow.setViewport({...view,x:view.x+dx,y:view.y+dy});
    }
    function finish() {
      clearTimeout(timer);
      if (clearGuard) window.setTimeout(clearGuard,350);
      window.removeEventListener('mousemove',move,true);
      window.removeEventListener('mouseup',up,true);
      window.removeEventListener('keydown',escape,true);
      window.removeEventListener('blur',finish);
      setDrag(undefined);
      ignoreClick.current = moved || held || !!source;
      cancel.current = ()=>{};
    }
    function escape(ev:KeyboardEvent) {
      if (ev.key === 'Escape') { finish(); ignoreClick.current = true; dismiss(); }
    }
    function up(ev:globalThis.MouseEvent) {
      if (ev.button !== e.button) return;
      if (source) ev.preventDefault();
      finish();
      if (source) {
        if (!moved) { menu(source); return; }
        const target=nearest(ev);
        if (target) link(source,target);
      } else if (held && moved) {
        const end = flow.screenToFlowPosition({x:ev.clientX,y:ev.clientY});
        const area = {x:Math.min(anchor.x,end.x),y:Math.min(anchor.y,end.y),
          width:Math.abs(anchor.x-end.x),height:Math.abs(anchor.y-end.y)};
        choose(flow.getIntersectingNodes(area,true).map(n=>n.id).filter(id=>!id.startsWith('region:')));
      } else if (moved) save(flow.getViewport());
    }
    cancel.current = finish;
    window.addEventListener('mousemove',move,true);
    window.addEventListener('mouseup',up,true);
    window.addEventListener('keydown',escape,true);
    window.addEventListener('blur',finish);
  }
  return {drag,down,ignoreClick};
}
