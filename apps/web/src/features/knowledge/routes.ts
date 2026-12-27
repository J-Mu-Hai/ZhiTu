export type Center={x:number;y:number;w:number;h:number};

// Clip the center ray to the real rectangle. For a crowded row of siblings,
// facing top/bottom ports can keep the entire segment in the gap between rows.
function rim(a:Center,b:Center) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const ratio=Math.max(Math.abs(dx)/a.w,Math.abs(dy)/a.h);
  return ratio?{x:a.x+dx/ratio,y:a.y+dy/ratio}:{x:a.x+a.w,y:a.y};
}

function crosses(a:{x:number;y:number},b:{x:number;y:number},box:Center) {
  let lo=0,hi=1;
  for(const axis of ['x','y'] as const){
    const delta=b[axis]-a[axis],center=box[axis]-a[axis],r=axis==='x'?box.w:box.h;
    if(!delta){if(Math.abs(center)>=r)return false;continue;}
    const u=(center-r)/delta,v=(center+r)/delta;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
    if(lo>=hi)return false;
  }
  return true;
}

export function route(start:Center,end:Center,boxes:Center[],right=false):[string,number,number] {
  const dx=end.x-start.x,dy=end.y-start.y;
  const vertical=Math.abs(dy)>start.h+end.h;
  const horizontal=Math.abs(dx)>start.w+end.w;
  const options=[[rim(start,end),rim(end,start)]];
  if(vertical){
    const port=(a:Center,b:Center)=>({
      x:a.x+.78*a.w*Math.tanh((b.x-a.x)/(Math.max(a.w*3,680))),
      y:a.y+Math.sign(b.y-a.y)*a.h,
    });
    // Prefer a consistent fan for adjacent rows, so outer siblings don't cross inner branches.
    const facing=[port(start,end),port(end,start)];
    if(Math.abs(dy)-start.h-end.h>=24)options.unshift(facing);
    else options.push(facing);
  }
  if(horizontal){
    const port=(a:Center,b:Center)=>({
      x:a.x+Math.sign(b.x-a.x)*a.w,
      y:a.y+.78*a.h*Math.tanh((b.y-a.y)/(a.h*3)),
    });
    const facing=[port(start,end),port(end,start)];
    if(right && Math.abs(dx)-start.w-end.w>=24)options.unshift(facing);
    else options.push(facing);
  }
  const [a,b]=options.find(([u,v])=>!boxes.some(c=>c!==start&&c!==end&&crosses(u,v,c)))||options[0];
  return [`M${a.x},${a.y} L${b.x},${b.y}`,(a.x+b.x)/2,(a.y+b.y)/2];
}
