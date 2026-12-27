import type { Library, NoteBlock,Region } from '@/lib/v1-types';

type Tile = {width:number; height:number; move:(x:number,y:number)=>void};
type Vertex = Tile & {next:Set<Vertex>; near:Set<Vertex>; incoming:number; rank:number};
const gap = 32;

// Compose rows before writing coordinates so that split and merge points are centered.
function rows(lines:Tile[][], space:number, vertical:number):Tile {
  const sizes = lines.map(line=>({
    w:line.reduce((w,t)=>w+t.width+space,-space),
    h:Math.max(...line.map(t=>t.height)),
  }));
  const width = Math.max(...sizes.map(s=>s.w));
  return {width,height:sizes.reduce((h,s)=>h+s.h+vertical,-vertical),move(left,top) {
    lines.forEach((line,i)=>{
      let x = left+(width-sizes[i].w)/2;
      for (const t of line) {
        t.move(x,top+(sizes[i].h-t.height)/2);
        x += t.width+space;
      }
      top += sizes[i].h+vertical;
    });
  }};
}

function grid(items:Tile[],space=gap) {
  const count = Math.ceil(Math.sqrt(items.length));
  const lines:Tile[][] = [];
  for (let i=0;i<items.length;i+=count) lines.push(items.slice(i,i+count));
  return rows(lines,space,space);
}

// Alternate downward and upward passes so parallel paths stay in the same lane.
// Keep the row width bounded, and use spare room to align a lone successor.
function layered(lines:Vertex[][]):Tile {
  const span = (line:Vertex[])=>line.reduce((w,v)=>w+v.width+gap,-gap);
  const width = Math.max(...lines.map(span));
  const centers = new Map<Vertex,number>();
  for (const line of lines) {
    let x = (width-span(line))/2;
    for (const v of line) { centers.set(v,x+v.width/2); x+=v.width+gap; }
  }
  function align(line:Vertex[],down:boolean) {
    const target = new Map<Vertex,number>();
    for (const v of line) {
      const adjacent = [...v.near].filter(w=>down ? w.rank<v.rank : w.rank>v.rank);
      target.set(v,adjacent.length
        ? adjacent.reduce((sum,w)=>sum+centers.get(w)!,0)/adjacent.length : centers.get(v)!);
    }
    line.sort((a,b)=>target.get(a)!-target.get(b)!);
    let left=0, remaining=span(line);
    for (const v of line) {
      const x=Math.min(width-remaining,Math.max(left,target.get(v)!-v.width/2));
      centers.set(v,x+v.width/2);
      left=x+v.width+gap;
      remaining-=v.width+gap;
    }
  }
  for (let pass=0;pass<3;pass++) {
    for (let i=1;i<lines.length;i++) align(lines[i],true);
    for (let i=lines.length-2;i>=0;i--) align(lines[i],false);
  }
  return rows(lines.map(line=>[{
    width,height:Math.max(...line.map(v=>v.height)),
    move(x:number,y:number) {
      for (const v of line) v.move(x+centers.get(v)!-v.width/2,y+(this.height-v.height)/2);
    },
  }]),gap,Math.min(168,62+Math.max(0,Math.max(...lines.map(line=>line.length))-3)*24));
}

// Reserve a contiguous lane for every subtree, including unbalanced branches.
// Work iteratively so long chains do not require deep recursion.
function tree(queue:Vertex[]):Tile {
  const spans=new Map<Vertex,number>();
  const heights:number[]=[], branches:number[]=[];
  for(const v of [...queue].reverse()){
    let width=-gap;
    for(const child of v.next)width+=spans.get(child)!+gap;
    spans.set(v,Math.max(v.width,width));
    heights[v.rank]=Math.max(heights[v.rank]||0,v.height);
    branches[v.rank]=Math.max(branches[v.rank]||0,v.next.size);
  }
  const levels:number[]=[];
  let height=0;
  heights.forEach((h,i)=>{
    if(i)height+=Math.min(180,76+Math.max(0,branches[i-1]-3)*22);
    levels.push(height+h/2);
    height+=h;
  });
  const width=spans.get(queue[0])!;
  return {width,height,move(left,top){
    const center=new Map([[queue[0],left+width/2]]);
    for(const v of queue){
      const x=center.get(v)!;
      v.move(x-v.width/2,top+levels[v.rank]-v.height/2);
      let next=x-([...v.next].reduce((sum,c)=>sum+spans.get(c)!+gap,0)-gap)/2;
      for(const c of v.next){
        const w=spans.get(c)!;
        center.set(c,next+w/2);
        next+=w+gap;
      }
    }
  }};
}

function transpose(t:Tile):Tile {
  return {width:t.height,height:t.width,move(x,y){t.move(y,x);}};
}

function component(nodes:Vertex[]) {
  // Both article hierarchies and reading sequences constrain the layers.
  const directed = nodes;
  const queue = directed.filter(t=>!t.incoming);
  const isTree=queue.length===1 && nodes.every(v=>v.incoming<=1);
  const pending = new Set(directed);
  for (let i=0;pending.size;i++) {
    // Legacy labels may form cycles. Break ties locally without editing any edge.
    if (i===queue.length) queue.push(pending.values().next().value!);
    const v = queue[i];
    pending.delete(v);
    for (const w of v.next) {
      if (!pending.has(w)) continue;
      w.rank = Math.max(w.rank,v.rank+1);
      if (!--w.incoming) queue.push(w);
    }
  }
  if(isTree)return tree(queue);
  // Skip long cross-level links in alignment when an immediate predecessor
  // exists. The links themselves still participate in ranking and drawing.
  for(const v of queue){
    for(const w of v.near)if(Math.abs(w.rank-v.rank)>1 &&
      [...v.near].some(n=>n.rank-v.rank===Math.sign(w.rank-v.rank)))v.near.delete(w);
  }
  const lines:Vertex[][] = [];
  for (const v of queue) (lines[v.rank] ??= []).push(v);
  return layered(lines);
}

function layout(blocks:NoteBlock[],links:Library['links'],regions:Region[]=[],parent='',right=false):Tile {
  // Each immediate child occupies one tile, even when collapsed. Hide only on screen.
  const owners=new Map<string,Region>();
  const byRegion=new Map(regions.map(r=>[r.id,r]));
  for(const b of blocks){
    let r=byRegion.get(b.region||'');
    while(r && (r.parent||'')!==parent)r=byRegion.get(r.parent||'');
    if(r)owners.set(b.id,r);
  }
  const groups = new Map<string,NoteBlock[]>();
  for (const b of blocks) {
    const key = owners.has(b.id)?'region:'+owners.get(b.id)!.id:b.group ? 'group:'+b.group : b.id;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(b);
  }
  const byId = new Map<string,Vertex>();
  for (const members of groups.values()) {
    const region=owners.get(members[0].id);
    const sub=region && layout(members,links,regions,region.id,right);
    const pad=region?.padding||32;
    const tile:Tile = sub ? {
      width:Math.max(285,sub.width+2*pad),height:sub.height+2*pad+40,
      move(x,y){sub.move(x+pad,y+pad+40);}
    } : grid(members.map(({canvas})=>({
      width:canvas.width,height:canvas.height,
      move(x:number,y:number) { Object.assign(canvas,{x,y}); },
    })),16);
    const node:Vertex = {...(right?transpose(tile):tile),next:new Set(),near:new Set(),incoming:0,rank:0};
    for (const b of members) byId.set(b.id,node);
  }
  function join(from:string,to:string) {
    const a = byId.get(from), b = byId.get(to);
    if (!a || !b || a===b) return;
    a.near.add(b);
    b.near.add(a);
    if (!a.next.has(b)) { a.next.add(b); b.incoming++; }
  }
  for (const b of blocks) if (b.parent) join(b.parent,b.id);
  for (const l of links) if (!l.logical) join(l.start,l.end);

  const unseen = new Set(byId.values());
  const parts:Tile[] = [], loose:Tile[] = [];
  for (const root of unseen) {
    unseen.delete(root);
    if (!root.near.size) { loose.push(right?transpose(root):root); continue; }
    const queue = [root];
    for (const v of queue) for (const w of v.near) if (unseen.delete(w)) queue.push(w);
    const part=component(queue);
    parts.push(right?transpose(part):part);
  }
  if (loose.length) parts.push(grid(loose));
  if(right && parts.length>1){
    // Align independent topics at the left margin in their original order.
    return {width:Math.max(...parts.map(t=>t.width)),height:parts.reduce((h,t)=>h+t.height+92,-92),
      move(x,y){for(const part of parts){part.move(x,y);y+=part.height+92;}}};
  }
  // Wrap whole components according to their real footprint, including long chains.
  const limit=Math.max(...parts.map(t=>t.width),Math.sqrt(parts.reduce((a,t)=>a+(t.width+64)*(t.height+64),0)*1.45));
  const lines:Tile[][]=[[]];
  let used=0;
  for (const part of parts) {
    if (used && used+part.width>limit) { lines.push([]); used=0; }
    lines.at(-1)!.push(part);
    used+=part.width+64;
  }
  return rows(lines,64,64);
}

export function arrange(d:Library,page:string,selection:string[] = [], scoped=false, direction:'down'|'right'='down') {
  const all = d.blocks.filter(b=>b.place===page);
  const chosen = new Set(selection);
  const groups = new Set(all.filter(b=>b.group && chosen.has(b.id)).map(b=>b.group));
  const local = scoped || chosen.size>1;
  const moving = all.filter(b=>!local || chosen.has(b.id) || (!scoped && b.group && groups.has(b.group)));
  if (!moving.length) return;
  const owner=d.pages.find(p=>p.id===page);
  const tile = layout(moving,d.links,owner?.regions,scoped?owner?.activeRegion:'',direction==='right');
  let x = 48, y = 64;
  if (local) {
    x = Math.min(...moving.map(b=>b.canvas.x));
    y = Math.min(...moving.map(b=>b.canvas.y));
    const moved = new Set(moving);
    const fixed = all.filter(b=>!moved.has(b)).map(b=>b.canvas).sort((a,b)=>a.y-b.y);
    for (const b of fixed) {
      if (x+tile.width+gap>b.x && x<b.x+b.width+gap && y+tile.height+gap>b.y && y<b.y+b.height+gap)
        y = b.y+b.height+gap;
    }
  }
  tile.move(x,y);
  return {x,y,width:tile.width,height:tile.height};
}
