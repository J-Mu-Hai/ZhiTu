import {useEffect, useRef, type PointerEvent} from 'react';
import {GripVertical} from 'lucide-react';
import {useDesk} from './desk';

type Props={id:string; name:string; active:boolean; region?:boolean; open:()=>void; rename?:()=>void};

export function TabTitle({id,name,active,region=false,open,rename}:Props){
  const {change,p}=useDesk();
  const drag=useRef<{x:number;y:number;pointer:number;started:boolean;frame:number;target?:HTMLElement} | null>(null);
  const suppress=useRef(false);
  const group=region?'region':'page';
  function swap(other:string){
    if(!other||other===id)return;
    change(d=>{
      const list=region ? d.pages.find(page=>page.id===p.id)?.regions : d.pages;
      if(!list)return;
      const a=list.findIndex(item=>item.id===id), b=list.findIndex(item=>item.id===other);
      if(a>=0&&b>=0)[list[a],list[b]]=[list[b],list[a]];
    });
  }
  function cancel(){
    const state=drag.current;
    if(!state)return;
    cancelAnimationFrame(state.frame);
    state.target?.classList.remove('kb-drop-tab');
    drag.current=null;
  }
  useEffect(()=>cancel,[]);
  function start(e:PointerEvent<HTMLButtonElement>){
    cancel();
    suppress.current=false;
    if(e.button!==0||!e.isPrimary)return;
    if(e.pointerType==='touch'&&!(e.target as Element).closest('.kb-grip'))return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,started:false,frame:0};
  }
  function move(e:PointerEvent<HTMLButtonElement>){
    const state=drag.current;
    if(!state||state.pointer!==e.pointerId)return;
    if(!state.started&&Math.hypot(e.clientX-state.x,e.clientY-state.y)<6)return;
    state.started=true;
    suppress.current=true;
    state.x=e.clientX; state.y=e.clientY;
    const strip=e.currentTarget.closest<HTMLElement>('.kb-strip')!;
    function locate(){
      if(!state||drag.current!==state)return;
      const bounds=strip.getBoundingClientRect();
      const hit=document.elementFromPoint(state.x,state.y)?.closest('.kb-tab');
      const button=hit?.querySelector<HTMLElement>('[data-tab-group="'+group+'"]');
      state.target?.classList.remove('kb-drop-tab');
      state.target=button&&strip.contains(button)&&button.dataset.tabId!==id?button:undefined;
      state.target?.classList.add('kb-drop-tab');
      if(state.y<bounds.top||state.y>bounds.bottom)return;
      const delta=state.x<bounds.left+22?-10:state.x>bounds.right-22?10:0;
      if(delta){
        const x=strip.scrollLeft;
        strip.scrollLeft+=delta;
        if(x!==strip.scrollLeft)state.frame=requestAnimationFrame(locate);
      }
    }
    cancelAnimationFrame(state.frame);
    locate();
  }
  return <button aria-pressed={active} title={name} data-tab-group={group} data-tab-id={id}
    aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
    onKeyDown={e=>{
      if(e.key==='Escape'){cancel();return;}
      if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const tab=e.currentTarget.closest('.kb-tab')!;
      const neighbor=e.key==='ArrowLeft'?tab.previousElementSibling:tab.nextElementSibling;
      swap(neighbor?.querySelector<HTMLElement>('[data-tab-group="'+group+'"]')?.dataset.tabId||'');
    }}
    onPointerDown={start} onPointerMove={move} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerUp={e=>{
      if(drag.current?.pointer!==e.pointerId)return;
      if(drag.current.started)move(e);
      const other=drag.current?.target?.dataset.tabId;
      cancel();
      if(other)swap(other);
    }}
    onDoubleClick={()=>{if(!suppress.current)rename?.();}}
    onClick={e=>{if(!e.detail||!suppress.current)open();}}>
    <span className="kb-grip" aria-hidden="true"><GripVertical size={15}/></span>{name}
  </button>;
}
