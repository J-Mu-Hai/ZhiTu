import {useEffect,useRef,useCallback} from 'react';
import {useReactFlow,type Viewport} from '@xyflow/react';

export function useCamera(ref:React.RefObject<HTMLDivElement|null>) {
  const flow=useReactFlow();
  const wheeling=useRef(false);
  const pending=useRef<(() => void) | undefined>(undefined);
  function settle(save:()=>void){
    if(wheeling.current)pending.current=save;
    else {pending.current=undefined;save();}
  }
  const history=useRef({past:[] as Viewport[],future:[] as Viewport[],restoring:false});
  const remember=useCallback(()=>{
    const h=history.current;
    if(h.restoring)return;
    const v=flow.getViewport(),last=h.past.at(-1);
    if(last&&Math.abs(v.zoom-last.zoom)<.001&&Math.hypot(v.x-last.x,v.y-last.y)<2)return;
    h.past.push(v);
    if(h.past.length>50)h.past.shift();
    h.future=[];
  },[flow]);
  function travel(back:boolean){
    const h=history.current;
    const v=(back?h.past:h.future).pop();
    if(!v)return;
    (back?h.future:h.past).push(flow.getViewport());
    h.restoring=true;
    void flow.setViewport(v,{duration:180}).finally(()=>{h.restoring=false;});
  }
  useEffect(()=>{
    const board=ref.current;
    if (!board) return;
    let frame=0,idle=0,target=0,x=0,y=0;
    function stop(){
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      frame=0;
      wheeling.current=false;
    }
    function interrupt(){
      stop();
      pending.current?.();
      pending.current=undefined;
    }
    function tick(){
      const v=flow.getViewport();
      const zoom=Math.abs(Math.log(target/v.zoom))<.008?target:v.zoom*(target/v.zoom)**.55;
      history.current.restoring=true;
      void flow.setViewport({zoom,x:x-(x-v.x)*zoom/v.zoom,y:y-(y-v.y)*zoom/v.zoom});
      history.current.restoring=false;
      frame=zoom!==target?requestAnimationFrame(tick):0;
      // Small trackpad deltas may reach their target within a single frame.
      // Wait for the gesture to finish before updating the library snapshot.
      if(!frame)idle=window.setTimeout(interrupt,65);
    }
    function wheel(e:WheelEvent){
      const el=e.target as HTMLElement;
      if(el.closest('input,textarea,select,.kb-add-menu,.nowheel'))return;
      const scroll=el.closest('.kb-card-content');
      if(scroll&&!e.ctrlKey&&scroll.scrollHeight>scroll.clientHeight+1 &&
        (e.deltaY>0?scroll.scrollTop+scroll.clientHeight<scroll.scrollHeight-1:scroll.scrollTop>0))return;
      if(!e.deltaY)return;
      e.preventDefault();e.stopPropagation();
      const rect=board!.getBoundingClientRect();
      x=e.clientX-rect.left;y=e.clientY-rect.top;
      const amount=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?600:1);
      if(!wheeling.current)remember();
      clearTimeout(idle);
      wheeling.current=true;
      target=Math.max(.01,Math.min(8,(frame?target:flow.getZoom())*Math.exp(-amount*(e.ctrlKey ? .006 : .00135))));
      if(!frame)frame=requestAnimationFrame(tick);
    }
    board.addEventListener('wheel',wheel,{capture:true,passive:false});
    board.addEventListener('pointerdown',interrupt,true);
    board.addEventListener('keydown',interrupt,true);
    return ()=>{stop();board.removeEventListener('wheel',wheel,true);board.removeEventListener('pointerdown',interrupt,true);board.removeEventListener('keydown',interrupt,true);};
  },[ref,flow,remember]);
  return {travel,remember,wheeling,settle};
}
