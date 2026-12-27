import type {Library,NoteBlock} from '@/lib/v1-types';
import {ancestors,blockBy,heading} from './model';

// A graph can have converging paths or feedback. Visit each endpoint only once.
export function branch(d:Library,scope:NoteBlock[],roots:string[]){
  const ids=new Set(scope.map(b=>b.id));
  const children=new Map<string,string[]>();
  function add(a:string,b:string){
    if(!ids.has(a)||!ids.has(b))return;
    if(!children.has(a))children.set(a,[]);
    children.get(a)!.push(b);
  }
  for(const b of scope)if(b.parent)add(b.parent,b.id);
  for(const l of d.links)if(!l.logical)add(l.start,l.end);
  const result=new Set(roots.filter(id=>ids.has(id)));
  for(const id of result)for(const child of children.get(id)||[])result.add(child);
  return [...result];
}

// Recompute only Markdown-derived containment in the affected outline.
// Explicitly named canvas relations and content in other spaces stay intact.
export function setText(d:Library,b:NoteBlock,value:string,plain=false){
  const old=heading(b.text),depth=heading(value);
  if(depth===old&&!plain){b.text=value;return;}
  // Use source order: projecting through the old tree first can put a promoted
  // grandchild ahead of the paragraph that was just demoted.
  const rows=d.blocks.filter(i=>i.display!=='仅画布显示'&&i.page===b.page&&i.place===b.place&&(i.region||'')===(b.region||''));
  const index=rows.indexOf(b);
  b.text=value;
  b.heading=!!depth;
  if(index<0||b.source?.shared)return;
  const stack:NoteBlock[]=[];
  const boundary=Math.min(old||7,depth||7);
  for(const [i,item] of rows.entries()){
    const rank=heading(item.text);
    if(i>index&&rank&&rank<=boundary)break;
    if(!rank&&item!==b)continue;
    if(rank)while(stack.length&&heading(stack.at(-1)!.text)>=rank)stack.pop();
    if(i>=index&&!item.parentLabel&&!item.window&&!item.ref){
      const prev=item.parent?blockBy(d,item.parent):undefined;
      const next=rank?stack.at(-1):undefined;
      if((!prev||prev===b||rows.includes(prev)&&heading(prev.text))&&
        (!next||!ancestors(d.blocks,next).includes(item))){
        item.parent=next?.id||'';
      }
    }
    if(rank)stack.push(item);
  }
}
