import { useReactFlow } from '@xyflow/react';
import type { PointerEvent } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { blockBy } from './model';
import { useDesk } from './desk';

type Box = NoteBlock['canvas'];
export type Preview = (id:string,box?:Box)=>void;
const sides=['top','bottom','left','right','top left','top right','bottom left','bottom right'];

export function Resize({block,preview}:{block:NoteBlock;preview:Preview}) {
  const {change}=useDesk();
  const flow=useReactFlow();
  function start(e:PointerEvent<HTMLDivElement>,side:string) {
    if (!e.isPrimary || e.button!==0) return;
    e.stopPropagation();
    e.preventDefault();
    const handle=e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const {x,y,width,height}=block.canvas;
    const zoom=flow.getZoom();
    const left=side.includes('left'), top=side.includes('top');
    const horizontal=left || side.includes('right'), vertical=top || side.includes('bottom');
    // Always measure from pointer-down, never from the last painted (rounded) rectangle.
    function box(ev:globalThis.PointerEvent) {
      const dx=(ev.clientX-e.clientX)/zoom, dy=(ev.clientY-e.clientY)/zoom;
      const w=horizontal?Math.max(96,width+(left?-dx:dx)):width;
      const h=vertical?Math.max(48,height+(top?-dy:dy)):height;
      return {x:left?x+width-w:x,y:top?y+height-h:y,width:w,height:h};
    }
    function finish() {
      handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
      preview(block.id);
    }
    handle.onpointermove=ev=>{if (ev.pointerId===e.pointerId) preview(block.id,box(ev));};
    handle.onpointercancel=handle.onlostpointercapture=finish;
    handle.onpointerup=ev=>{
      if (ev.pointerId!==e.pointerId) return;
      const final=box(ev);
      finish();
      if (final.width===width && final.height===height) return;
      change(n=>{
        const b=blockBy(n,block.id);
        if (b) { b.canvas=final; b.autoSize=false; }
      });
    };
  }
  return sides.map(side=><div key={side}
    className={'react-flow__resize-control nodrag nopan '+side+' '+(side.includes(' ')?'handle':'line')}
    onPointerDown={e=>start(e,side)} onDoubleClick={e=>e.stopPropagation()}/>);
}
