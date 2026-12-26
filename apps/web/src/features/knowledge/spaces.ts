import type {Library,NoteBlock,NotePage,Region} from '@/lib/v1-types';
import {addPage,ancestors,append,blockBy,regionRows,label,pageBy,title,uid} from './model';
import {inside,path,switchRegion} from './regions';

export type SpaceRequest = {
  kind:'canvas'|'region'|'existing'|'convert'|'expand';
  ids:string[]; name?:string; copy?:boolean; page?:string; region?:string; x?:number; y?:number;
};
export function spacePath(d:Library,p:NotePage,region?:string) {
  const section=d.sections.find(s=>s.id===p.section);
  return [d.books.find(b=>b.id===section?.book)?.title,section?.title,...[...ancestors(d.pages,p),p].map(title),
    ...path(p,region).map(r=>r.title)].filter(Boolean).join(' / ');
}
export function arcs(d:Library) {
  return [...d.links,...d.blocks.flatMap(b=>b.parent?[{id:'parent-'+b.id,start:b.parent,end:b.id,label:b.parentLabel||'包含',logical:false}]:[])];
}
export function descendants(d:Library,roots:string[]) {
  const seen=new Set(roots);
  for(const id of seen) {
    for(const b of d.blocks) if(b.place===id&&b.window)seen.add(b.window);
    for(const p of d.pages) if(p.parent===id)seen.add(p.id);
  }
  return seen;
}
export function checkEntrance(d:Library,from:string,to:string) {
  if(descendants(d,[to]).has(from))throw Error('不能嵌入自身或形成循环。');
}

function rect(items:NoteBlock[]) {
  const x=Math.min(...items.map(i=>i.canvas.x)), y=Math.min(...items.map(i=>i.canvas.y));
  return {x,y,width:Math.max(...items.map(i=>i.canvas.x+i.canvas.width))-x,height:Math.max(...items.map(i=>i.canvas.y+i.canvas.height))-y};
}
function intersects(a:NoteBlock['canvas'],b:NoteBlock['canvas']) {
  return a.x<b.x+b.width+36&&a.x+a.width+36>b.x&&a.y<b.y+b.height+64&&a.y+a.height+64>b.y;
}

// One ID map per entity type. Only the selected closure is copied; external references become snapshots.
function duplicate(d:Library,roots:NoteBlock[],nested:Set<string>,target:NotePage) {
  const picked=d.blocks.filter(b=>roots.includes(b)||nested.has(b.place));
  const ids=new Map(picked.map(b=>[b.id,uid()]));
  const pages=new Map([...nested].map(id=>[id,uid()]));
  const groups=new Map<string,string>();
  const regions=new Map<string,string>();
  for(const page of d.pages.filter(p=>nested.has(p.id))) {
    const p=structuredClone(page);
    p.id=pages.get(page.id)!;
    p.section=target.section;
    p.parent=pages.get(page.parent||'')||target.id;
    p.focus=ids.get(page.focus||'')||'';
    delete p.origin;
    for(const r of p.regions||[])regions.set(page.id+'/'+r.id,uid());
    for(const r of p.regions||[]){
      r.id=regions.get(page.id+'/'+r.id)!;
      r.parent=regions.get(page.id+'/'+r.parent)||'';
    }
    if(p.frame)p.frame.id=uid();
    p.activeRegion=regions.get(page.id+'/'+page.activeRegion)||'';
    d.pages.push(p);
  }
  const result:NoteBlock[]=[];
  for(const old of picked) {
    const snapshot=old.ref&&!ids.has(old.ref);
    const b=structuredClone(snapshot?blockBy(d,old.ref!):old);
    if(snapshot)Object.assign(b,{canvas:structuredClone(old.canvas),graph:structuredClone(old.graph),display:old.display,ref:''});
    b.id=ids.get(old.id)!;
    b.place=pages.get(old.place)||target.id;
    b.page=pages.get(old.page)||target.id;
    b.parent=ids.get(old.parent||'')||'';
    if(!b.parent)delete b.parentLabel;
    if(b.ref)b.ref=ids.get(b.ref)||'';
    if(b.window)b.window=pages.get(b.window)!;
    if(old.group&&!groups.has(old.group))groups.set(old.group,uid());
    b.group=groups.get(old.group||'')||'';
    if(!b.group)b.compact=false;
    b.region=regions.get(old.place+'/'+old.region)||'';
    delete b.source;
    if(roots.includes(old))result.push(b);
    d.blocks.push(b);
  }
  for(const l of [...d.links])if(ids.has(l.start)&&ids.has(l.end))
    d.links.push({...l,id:uid(),start:ids.get(l.start)!,end:ids.get(l.end)!});
  return result;
}

function preview(d:Library,page:NotePage){
  return regionRows(d,page,b=>inside(page,b)).flatMap(({b,headers,hidden})=>[
    ...headers.map(r=>r.title),...hidden?[]:[label(d,b)]
  ]);
}

export function planSpace(input:Library,q:SpaceRequest) {
  const next=structuredClone(input), home=pageBy(next);
  const convert=q.kind==='convert', expand=q.kind==='expand', existing=q.kind==='existing';
  const asCanvas=q.kind==='canvas'||convert;
  const win=expand?blockBy(next,q.ids[0]):undefined;
  const src=expand&&win?.window?pageBy(next,win.window):home;
  if(!src||expand&&(!win?.window||src===home||win.place!==home.id))throw Error('请选择有效画布窗口。');
  const frame=convert?home.regions?.find(r=>r.id===q.region):undefined;
  if(convert&&!frame)throw Error('找不到区域。');
  const wanted=new Set(q.ids);
  const roots=next.blocks.filter(b=>b.place===src.id&&(expand|| (frame?inside(src,b,frame.id):wanted.has(b.id))));
  if(!roots.length||(!expand&&!convert&&roots.length!==wanted.size))throw Error('请选择同一画布内的节点。');
  if(win){
    if(next.blocks.some(b=>b!==win&&(b.window===src.id||b.ref===win.id)))
      throw Error('此画布有其他入口或引用，请先移除多余窗口或引用：'+next.blocks.filter(b=>b!==win&&(b.window===src.id||b.ref===win.id)).map(b=>spacePath(next,pageBy(next,b.place),b.region)).join('、'));
    if(arcs(next).some(a=>a.start===win.id||a.end===win.id))throw Error('窗口自身有关联，请先将这些关系改接内部节点。');
    if(descendants(next,[src.id]).has(home.id))throw Error('无法展开循环嵌入。');
  }
  const nested=descendants(next,roots.flatMap(b=>b.window?[b.window]:[]));
  const selected=new Set(next.blocks.filter(b=>roots.includes(b)||nested.has(b.place)).map(b=>b.id));
  const edges=arcs(next);
  const stats={nodes:selected.size,internal:edges.filter(l=>selected.has(l.start)&&selected.has(l.end)).length,
    cross:edges.filter(l=>selected.has(l.start)!==selected.has(l.end)).length};
  const before=preview(next,home);
  const box=rect(roots);
  const name=(q.name??frame?.title??(win?title(src):'')).trim();
  if(nested.has(src.id))throw Error('原画布存在循环入口，请先移除循环。');
  if(!existing&&!name)throw Error('请填写名称。');
  const dest=existing?pageBy(next,q.page):home;
  if(!dest||existing&&!q.page)throw Error('请选择目标。');
  if(nested.has(dest.id))throw Error('目标不能是自身或后代画布。');
  if(existing&&q.region&&!dest.regions?.some(r=>r.id===q.region))throw Error('目标区域不存在。');
  if(existing&&src===dest&&roots.every(b=>(b.region||'')===(q.region||''))&&!q.copy)
    throw Error('已在目标内，不能移入自身。');
  // Carry complete subtrees only. A partial selection never absorbs siblings.
  const counts=new Map<string,{total:number;picked:number}>();
  for(const b of next.blocks)if(b.place===src.id){
    for(const r of path(src,b.region)){
      const count=counts.get(r.id)||{total:0,picked:0};
      count.total++;
      if(selected.has(b.id))count.picked++;
      counts.set(r.id,count);
    }
  }
  const complete=new Set([...counts].filter(([,c])=>c.total===c.picked).map(([id])=>id));
  if(existing&&src===dest&&path(src,q.region).some(r=>complete.has(r.id)))
    throw Error('目标不能是自身或后代区域。');
  const movedRegions=(src.regions||[]).filter(r=>expand||path(src,r.id).some(i=>frame?i===frame:complete.has(i.id)));
  const common=path(home,roots[0].region).filter(r=>!complete.has(r.id)&&roots.every(b=>inside(home,b,r.id))).at(-1)?.id||'';
  if(frame&&frame.id===home.activeRegion)switchRegion(home,frame.parent||'');
  const outer=win?win.region:frame?frame.parent:common;
  const page=asCanvas?addPage(next,home.section,name,home.id):dest;
  if(asCanvas) {
    page.view='canvas';page.independent=true;
    if(frame)page.frame=structuredClone(frame);
  }
  let assignment=existing?q.region||'':'';
  if(!asCanvas&&!existing) {
    const r:Region={...src.frame && expand?structuredClone(src.frame):{},title:name,parent:outer||'',id:expand&&src.frame?.id||uid(),folded:false,opened:true};
    if(home.regions?.some(i=>i.id===r.id))r.id=uid();
    (home.regions??=[]).push(r);
    assignment=r.id;
  }
  const moving=q.copy?duplicate(next,roots,nested,page):roots;
  const siblings=next.blocks.filter(b=>b.place===page.id&&!moving.includes(b)&&b!==win);
  const area={...box,x:asCanvas?80:win?.canvas.x??box.x,y:asCanvas?100:win?.canvas.y??box.y};
  const relocate=expand||q.copy||existing&&(src!==page||!!assignment);
  if(relocate&&!asCanvas) {
    const near=siblings.filter(b=>!assignment||inside(page,b,assignment));
    if(!expand&&near.length){const used=rect(near);area.x=used.x+used.width+120;area.y=used.y;}
    for(const b of [...siblings].sort((a,b)=>a.canvas.x-b.canvas.x))
      if(intersects(area,b.canvas))area.x=b.canvas.x+b.canvas.width+120;
  }
  if(Number.isFinite(q.x))area.x=q.x!;
  if(Number.isFinite(q.y))area.y=q.y!;
  const conflicts=relocate?siblings.filter(b=>intersects(area,b.canvas)).map(b=>label(next,b)):[];
  const regionIds=new Map<string,string>();
  if(movedRegions.length){
    if(!q.copy){
      if(movedRegions.some(r=>r.id===src.activeRegion))switchRegion(src,'');
      src.regions=src.regions!.filter(r=>!movedRegions.includes(r));
    }
    for(const r of movedRegions)if(r!==frame){
      regionIds.set(r.id,q.copy||page.regions?.some(i=>i.id===r.id)?uid():r.id);
    }
    for(const r of movedRegions)if(r!==frame){
      const item=structuredClone(r);
      item.id=regionIds.get(r.id)!;
      item.parent=regionIds.get(r.parent||'')||assignment;
      if(item.canvas){
        item.canvas.x-=(area.x-box.x)*item.canvas.zoom;
        item.canvas.y-=(area.y-box.y)*item.canvas.zoom;
      }
      (page.regions??=[]).push(item);
    }
  }
  for(const [index,b] of moving.entries()) {
    b.place=page.id;
    if(asCanvas||existing&&src!==page||expand)b.spatial=true;
    b.region=regionIds.get(roots[index].region||'')||assignment;
    if(relocate||asCanvas){b.canvas.x+=area.x-box.x;b.canvas.y+=area.y-box.y;}
    if(b.window&&!q.copy){
      const child=pageBy(next,b.window);
      if(child.parent===src.id&&page!==src&&!next.blocks.some(o=>o!==b&&o.window===child.id&&o.place===src.id)){
        child.parent=page.id;
        for(const sub of next.pages)if(sub===child||ancestors(next.pages,sub).includes(child))sub.section=page.section;
      }
    }
  }
  if(asCanvas){
    const wrapper=append(next,home.id);
    wrapper.window=page.id;wrapper.region=outer||'';wrapper.display=frame?.display&&frame.display!=='原位显示'?frame.display:'子页入口';
    wrapper.canvas={x:box.x,y:box.y,width:300,height:188};
    const occupied=next.blocks.filter(b=>b.place===home.id&&b!==wrapper).sort((a,b)=>a.canvas.x-b.canvas.x);
    for(const other of occupied)if(intersects(wrapper.canvas,other.canvas))wrapper.canvas.x=other.canvas.x+other.canvas.width+80;
    if(!q.copy){
      next.blocks.pop();
      next.blocks.splice(next.blocks.indexOf(roots[0]),0,wrapper);
    }
  }
  if(win){
    for(const b of next.blocks)if(b.page===src.id)b.page=home.id;
    for(const p of next.pages)if(p.parent===src.id){p.parent=home.id;for(const sub of next.pages)if(sub===p||ancestors(next.pages,sub).includes(p))sub.section=home.section;}
    next.blocks=next.blocks.filter(b=>b!==win);
    next.pages=next.pages.filter(p=>p!==src);
  }
  if(!q.copy) {
    if(home.activeRegion&&!next.blocks.some(b=>b.place===home.id&&inside(home,b)))switchRegion(home,'');
    for(const p of next.pages)if(p.focus&&!next.blocks.some(b=>b.id===p.focus&&b.place===p.id))p.focus='';
    for(const b of moving)if(b.group&&next.blocks.some(o=>o.group===b.group&&o.place!==b.place)){
      b.group='';b.compact=false;
    }
  }
  for(const b of moving)if(b.window)checkEntrance(next,b.place,b.window);
  const after=preview(next,home);
  return {next,stats,area,conflicts,before,after,target:page.id,region:assignment};
}
