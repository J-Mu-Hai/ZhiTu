import type { Library, NoteBlock } from '@/lib/v1-types';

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

function component(nodes:Vertex[]) {
  // Undirected neighbors stay near the first ranked node they touch.
  const directed = nodes.filter(t=>t.next.size || t.incoming);
  if (!directed.length) return grid(nodes);
  const queue = directed.filter(t=>!t.incoming);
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
  const known = new Set(queue);
  const lines:Vertex[][] = [];
  for (const v of queue) {
    (lines[v.rank] ??= []).push(v);
    for (const w of v.near) {
      if (known.has(w)) continue;
      known.add(w);
      w.rank = v.rank;
      queue.push(w);
    }
  }
  return rows(lines,gap,68);
}

function layout(blocks:NoteBlock[],links:Library['links']) {
  const groups = new Map<string,NoteBlock[]>();
  for (const b of blocks) {
    const key = b.group ? 'group:'+b.group : b.id;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(b);
  }
  const byId = new Map<string,Vertex>();
  for (const members of groups.values()) {
    const tile = grid(members.map(({canvas})=>({
      width:canvas.width,height:canvas.height,
      move(x:number,y:number) { Object.assign(canvas,{x,y}); },
    })),16);
    const node:Vertex = {...tile,next:new Set(),near:new Set(),incoming:0,rank:0};
    for (const b of members) byId.set(b.id,node);
  }
  function join(from:string,to:string,arrow:boolean) {
    const a = byId.get(from), b = byId.get(to);
    if (!a || !b || a===b) return;
    a.near.add(b);
    b.near.add(a);
    if (arrow && !a.next.has(b)) { a.next.add(b); b.incoming++; }
  }
  for (const b of blocks) if (b.parent) join(b.parent,b.id,false);
  for (const l of links) join(l.start,l.end,true);

  const unseen = new Set(byId.values());
  const parts:Tile[] = [], loose:Tile[] = [];
  for (const root of unseen) {
    unseen.delete(root);
    if (!root.near.size) { loose.push(root); continue; }
    const queue = [root];
    for (const v of queue) for (const w of v.near) if (unseen.delete(w)) queue.push(w);
    parts.push(component(queue));
  }
  if (loose.length) parts.push(grid(loose));
  return grid(parts,84);
}

export function arrange(d:Library,page:string,selection:string[] = []) {
  const all = d.blocks.filter(b=>b.place===page);
  const chosen = new Set(selection);
  const groups = new Set(all.filter(b=>b.group && chosen.has(b.id)).map(b=>b.group));
  const local = chosen.size>1;
  const moving = all.filter(b=>!local || chosen.has(b.id) || (b.group && groups.has(b.group)));
  if (!moving.length) return;
  const tile = layout(moving,d.links);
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
