import type {NoteBlock,NotePage,Region} from '@/lib/v1-types';
import { ancestors } from './model';

export function path(p:NotePage,id?:string) {
  const r=p.regions?.find(i=>i.id===id);
  return r?[...ancestors(p.regions!,r),r]:[];
}
export function inside(p:NotePage,b:NoteBlock,id=p.activeRegion) {
  return !id || path(p,b.region).some(r=>r.id===id);
}
export function switchRegion(p:NotePage,id:string) {
  const old=p.regions?.find(i=>i.id===p.activeRegion);
  const next=p.regions?.find(i=>i.id===id);
  if (old===next) return;
  if (old) Object.assign(old,{canvas:p.canvas,view:p.view,scroll:p.scroll});
  else Object.assign(p,{home:p.canvas,homeView:p.view,homeScroll:p.scroll});
  p.activeRegion=id;
  p.focus='';
  if (next) {
    next.opened=true;
    p.canvas=next.canvas;
    p.view=next.view || 'canvas';
    p.scroll=next.scroll||0;
  } else {
    p.canvas=p.home;
    p.view=p.homeView||'canvas';
    p.scroll=p.homeScroll||0;
  }
}
export function bounds(p:NotePage,r:Region,blocks:NoteBlock[],positions=new Map<string,{x:number;y:number}>()) {
  const members=blocks.filter(b=>inside(p,b,r.id));
  if (!members.length) return;
  const boxes=members.map(b=>{
    const chain=path(p,b.region);
    const pad=chain.slice(chain.indexOf(r)).reduce((v,i)=>v+(i.padding||32),0);
    const {x,y}=positions.get(b.id)||b.canvas;
    return {x:x-pad,y:y-pad-40*(chain.length-chain.indexOf(r)),right:x+b.canvas.width+pad,bottom:y+b.canvas.height+pad};
  });
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
  const width=Math.max(285,Math.max(...boxes.map(b=>b.right))-x);
  return {x,y,width,height:Math.max(...boxes.map(b=>b.bottom))-y,members};
}
export function regionAt(p:NotePage,blocks:NoteBlock[],x:number,y:number) {
  return (p.regions||[]).filter(r=>{
    if (r.folded || (p.activeRegion && !path(p,r.id).some(i=>i.id===p.activeRegion))) return false;
    const box=bounds(p,r,blocks);
    return box && x>=box.x && x<=box.x+box.width && y>=box.y && y<=box.y+box.height;
  }).sort((a,b)=>path(p,b.id).length-path(p,a.id).length)[0]?.id || p.activeRegion || '';
}
