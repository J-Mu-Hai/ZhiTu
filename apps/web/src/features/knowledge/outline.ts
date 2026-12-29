import type {Library,NoteBlock} from '@/lib/v1-types';
import {ancestors,blockBy,heading,insertBeside,documentBlocks,ordered,shiftDepth} from './model';
import {setText} from './editing';
import {applyRemoval} from './deletion';

const sameScope=(a:NoteBlock,b:NoteBlock)=>a.page===b.page&&a.place===b.place&&(a.region||'')===(b.region||'');
const textNode=(b:NoteBlock)=>!b.window&&!b.ref&&!b.source?.shared&&(!b.kind||b.kind==='text');
export function sectionIds(d:Library,b:NoteBlock){
  const ids=new Set([b.id]);
  for(const id of ids)for(const child of d.blocks)
    if(child.parent===id&&sameScope(b,child)&&child.display!=='仅画布显示')ids.add(child.id);
  return [...ids];
}

export function paragraphStyle(d:Library,id:string,depth:number){
  const b=blockBy(d,id);
  const body=b.text.replace(/^#{1,6}[ \t]+/,'');
  if(depth){
    const delta=depth-heading(b.text);
    if(heading(b.text)&&delta)shiftDepth(d,b,delta,false);
    delete b.parentLabel;
    setText(d,b,'#'.repeat(depth)+' '+body);
    return id;
  }
  const rows=ordered(documentBlocks(d,b.place));
  const prev=rows[rows.indexOf(b)-1];
  if(!prev||!sameScope(prev,b)||!textNode(prev)||!textNode(b)||b.source||prev.source){
    setText(d,b,body,true);
    return id;
  }
  const content=[b.title,body].filter(Boolean).join('\n');
  prev.text=[prev.text,content].filter(Boolean).join('\n\n');
  // Preserve incoming references and non-hierarchical edges on the surviving text.
  for(const item of d.blocks)if(item.ref===id)item.ref=prev.id;
  for(const l of d.links){
    if(l.start===id)l.start=prev.id;
    if(l.end===id)l.end=prev.id;
  }
  d.links=d.links.filter(l=>l.start!==l.end);
  applyRemoval(d,{ids:[id]},false);
  return prev.id;
}

export function addHeading(d:Library,anchor:NoteBlock,text:string,sibling=false){
  let cursor=anchor;
  if(sibling){
    for(const item of d.blocks)if(sameScope(item,anchor)&&ancestors(d.blocks,item).includes(anchor))cursor=item;
  }
  const child=insertBeside(d,cursor.id,true);
  child.display=anchor.display;
  child.parent='';
  // Insert in source order even if the preceding card already has children.
  d.blocks.splice(d.blocks.indexOf(child),1);
  d.blocks.splice(d.blocks.indexOf(cursor)+1,0,child);
  setText(d,child,text);
  if(sibling)child.parent=anchor.parent;
  return child;
}
