import {getBezierPath,Position} from '@xyflow/react';

export type Center={x:number;y:number;w:number;h:number};
type Point={x:number;y:number};
const transpose=({x,y,w,h}:Center):Center=>({x:y,y:x,w:h,h:w});
const swap=({x,y}:Point)=>({x:y,y:x});

// Try a clear channel between rows, then either outer side. Work in board units.
function channel(a:Center,b:Center,others:Center[],offset:number) {
  const mid=(a.y+b.y+Math.sign(b.y-a.y)*(a.h-b.h))/2;
  const tracks=[mid,Math.min(a.y-a.h,b.y-b.h)-offset,Math.max(a.y+a.h,b.y+b.h)+offset];
  const low=Math.min(a.x,b.x), high=Math.max(a.x,b.x);
  function blocked(x:number,y:number,target:number) {
    return others.some(c=>Math.abs(c.x-x)<c.w+5 && Math.max(y,target)>c.y-c.h-5 && Math.min(y,target)<c.y+c.h+5);
  }
  for (const y of tracks) {
    if (Math.abs(y-a.y)<a.h+8 || Math.abs(y-b.y)<b.h+8) continue;
    if (blocked(a.x,a.y,y) || blocked(b.x,b.y,y)) continue;
    if (others.some(c=>Math.abs(y-c.y)<c.h+5 && low<c.x+c.w+5 && high>c.x-c.w-5)) continue;
    return [{x:a.x,y:a.y+Math.sign(y-a.y)*a.h},{x:a.x,y},{x:b.x,y},{x:b.x,y:b.y+Math.sign(y-b.y)*b.h}];
  }
}

function rounded([a,b,c,d]:Point[]):[string,number,number] {
  const r=Math.min(12,Math.hypot(b.x-a.x,b.y-a.y)/2,Math.hypot(c.x-b.x,c.y-b.y)/2,Math.hypot(d.x-c.x,d.y-c.y)/2);
  const near=(p:Point,q:Point)=>(p.x+Math.sign(q.x-p.x)*r)+','+(p.y+Math.sign(q.y-p.y)*r);
  return [`M${a.x},${a.y} L${near(b,a)} Q${b.x},${b.y} ${near(b,c)} L${near(c,b)} Q${c.x},${c.y} ${near(c,d)} L${d.x},${d.y}`,
    (b.x+c.x)/2,(b.y+c.y)/2];
}

export function route(start:Center,end:Center,boxes:Center[],logical:boolean):[string,number,number] {
  const dx=end.x-start.x,dy=end.y-start.y;
  const gy=Math.abs(dy)-start.h-end.h, gx=Math.abs(dx)-start.w-end.w;
  const vertical=gy>gx || (!logical && gy>=32 && gy<=110);
  const others=boxes.filter(c=>c!==start && c!==end);
  const offset=logical?30:16;
  const across=()=>channel(start,end,others,offset);
  const along=()=>channel(transpose(start),transpose(end),others.map(transpose),offset)?.map(swap);
  // A long cross-reference can follow the outside of a column instead of
  // sharing the central spine with the main reading sequence.
  const useSide = logical && gy>120 && gx<0;
  const points=vertical && !useSide ? across() || along() : along() || across();
  if (points && (logical || others.some(c=>
    Math.abs(c.x-(start.x+end.x)/2)<Math.abs(dx)/2+c.w &&
    Math.abs(c.y-(start.y+end.y)/2)<Math.abs(dy)/2+c.h))) return rounded(points);
  const direction=(vertical?dy:dx)>0?1:-1;
  const [path,x,y]=getBezierPath({
    sourceX:start.x+(vertical?0:direction*start.w),
    targetX:end.x-(vertical?0:direction*end.w),
    sourceY:start.y+(vertical?direction*start.h:0),
    targetY:end.y-(vertical?direction*end.h:0),
    sourcePosition:vertical ? dy>0?Position.Bottom:Position.Top : dx>0?Position.Right:Position.Left,
    targetPosition:vertical ? dy>0?Position.Top:Position.Bottom : dx>0?Position.Left:Position.Right,
  });
  return [path,x,y];
}
