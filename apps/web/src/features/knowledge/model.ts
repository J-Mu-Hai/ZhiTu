import { requestId } from '../../lib/request-id';
import type { Library, NoteBlock, NotePage } from '@/lib/v1-types';

export type Change = (run: (draft: Library) => void, remember?: boolean) => void;
export const uid = requestId;
export const pageBy = (d: Library, id = d.current) => d.pages.find(p => p.id === id)!;
export const blockBy = (d: Library, id: string) => d.blocks.find(b => b.id === id)!;
export const original = (d: Library, b: NoteBlock) => b.ref ? blockBy(d, b.ref) : b;
export const title = (p: NotePage) => p.title.trim() || '未命名页面';
export function tabName(d:Library,p:NotePage) {
  if (p.title.trim()) return p.title.trim();
  const group = d.sections.find(s=>s.id===p.section)!;
  const roots = d.pages.filter(i=>!i.parent && d.sections.some(s=>s.book===group.book && s.id===i.section));
  if (group.title !== '默认分区' && roots.filter(r=>r.section===p.section).length===1) return group.title;
  return '画布 '+(roots.indexOf(p)+1);
}
export const heading = (s: string) => /^(#{1,6})[ \t]+/.exec(s)?.[1].length || 0;
export function label(d: Library, item: NoteBlock) {
  const b = original(d, item);
  if (b.window) return title(pageBy(d, b.window));
  if (b.kind === 'formula') return b.formula?.trim()
    ? '公式 · ' + b.formula.replace(/\s+/g, ' ').slice(0, 36)
    : '公式';
  if (b.kind === 'demo') return b.text.trim() || '交互演示';
  if (b.title?.trim()) return b.title.trim().replace(/\[(.*?)\]\(zt:\w+\)/g,'$1').replace(/(\*\*|~~)(.+?)\1/g,'$2');
  return b.text.trim().split('\n')[0].replace(/^#+\s*/, '').replace(/!?\[(.*?)\]\(.*?\)/g, '$1').replace(/(\*\*|~~)(.+?)\1/g, '$2').slice(0, 60) || '未命名节点';
}

export function addPage(d: Library, section: string, name = '', parent = '') {
  const page: NotePage = { id: uid(), section, title: name, parent, view: 'doc' };
  d.pages.push(page);
  if (parent) pageBy(d, parent).folded = false;
  return page;
}

export function append(d: Library, page: string, text = '', parent = '') {
  const i = d.blocks.filter(b => b.place === page).length;
  const b: NoteBlock = {
    region:pageBy(d,page)?.activeRegion || undefined, id: uid(), page, place: page, text, parent, heading: !!heading(text),
    canvas: { x: 48 + (i % 2) * 360, y: 48 + Math.floor(i / 2) * 246, width: 302, height: 186 },
    graph: { x: 55 + (i % 3) * 284, y: 60 + Math.floor(i / 3) * 170, width: 224, height: 106 },
  };
  d.blocks.push(b);
  return b;
}

export function fresh(): Library {
  const book = { id: uid(), title: '知途' };
  const sections = ['默认分区'].map(title => ({ id: uid(), title, book: book.id }));
  const d: Library = { books: [book], sections, pages: [], blocks: [], links: [], current: '' };
  for (const s of sections) {
    const p = addPage(d, s.id);
    append(d, p.id);
    d.current = p.id;
  }
  return d;
}

export function ancestors<T extends {id: string; parent?: string}>(items: T[], item?: T) {
  const result: T[] = [];
  while (item?.parent) {
    const parent = items.find(p => p.id === item?.parent);
    if (!parent || result.includes(parent)) break;
    result.unshift(parent);
    item = parent;
  }
  return result;
}

export function move<T extends {id: string; parent?: string; folded?: boolean}>(items: T[], id: string, target: string, inside: boolean) {
  const a = items.find(i => i.id === id), b = items.find(i => i.id === target);
  if (!a || !b || a === b || ancestors(items, b).includes(a)) throw Error('不能移入自身或后代。');
  if ('parentLabel' in a && a.parent !== (inside ? b.id : b.parent)) delete a.parentLabel;
  a.parent = inside ? b.id : b.parent;
  if (inside) b.folded = false;
  items.splice(items.indexOf(a), 1);
  items.splice(items.indexOf(b) + Number(inside), 0, a);
}

export function ordered(items: NoteBlock[], visible = false) {
  const ids = new Set(items.map(b => b.id));
  const children = new Map<string, NoteBlock[]>();
  for (const item of items) {
    const parent = item.parent && ids.has(item.parent) ? item.parent : '';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(item);
  }
  const result: NoteBlock[] = [];
  function visit(b: NoteBlock) {
    result.push(b);
    if (!visible || !b.folded) children.get(b.id)?.forEach(visit);
  }
  children.get('')?.forEach(visit);
  return result;
}

// Stable topological order within sibling lists. A backward loop keeps its
// original order. No caption or canvas coordinate participates in this decision.
export function readingOrder(d:Library,items:NoteBlock[]) {
  const byId = new Map(items.map(b=>[b.id,b]));
  // A cross-branch arrow orders the two branches at their first divergence.
  // Keep each subtree together and never move a child ahead of its own parent.
  function lineage(node:NoteBlock) {
    const chain=[node];
    while(node.parent){
      const parent=byId.get(node.parent);
      if(!parent||chain.includes(parent))break;
      chain.push(parent);
      node=parent;
    }
    return chain.reverse();
  }
  const incoming = new Map<string,Set<string>>();
  const outgoing = new Map<string,string[]>();
  for (const l of d.links) {
    if (l.logical) continue;
    let a = byId.get(l.start), b = byId.get(l.end);
    if (!a || !b || a.page!==b.page || a===b) continue;
    if ((a.parent||'')!==(b.parent||'')) {
      const left=lineage(a), right=lineage(b);
      let i=0;
      while(left[i] && left[i]===right[i])i++;
      a=left[i]; b=right[i];
      if(!a||!b||a.page!==b.page||(a.parent||'')!==(b.parent||''))continue;
    }
    if (!incoming.has(a.id)) incoming.set(a.id,new Set());
    if (!incoming.has(b.id)) incoming.set(b.id,new Set());
    incoming.get(b.id)!.add(a.id);
    if (!outgoing.has(a.id)) outgoing.set(a.id,[]);
    outgoing.get(a.id)!.push(b.id);
  }
  const lists = new Map<string,NoteBlock[]>();
  for (const b of items) if (incoming.has(b.id)) {
    const key = b.page+'/'+(b.parent||'');
    if (!lists.has(key)) lists.set(key,[]);
    lists.get(key)!.push(b);
  }
  const replace = new Map<NoteBlock,NoteBlock>();
  for (const list of lists.values()) {
    const pending = new Set(list);
    for (const slot of list) {
      let next:NoteBlock|undefined;
      for (const b of pending) if (!incoming.get(b.id)!.size) { next=b; break; }
      next ??= pending.values().next().value!;
      replace.set(slot,next);
      pending.delete(next);
      for (const id of outgoing.get(next.id)||[]) incoming.get(id)!.delete(next.id);
    }
  }
  return items.map(b=>replace.get(b)||b);
}

export function insertBeside(d:Library,id:string,below:boolean) {
  const anchor = blockBy(d,id);
  // Commit the visible order before inserting into a reordered list.
  const siblings = d.blocks.filter(b=>b.page===anchor.page && (b.parent||'')===(anchor.parent||''));
  const sorted = readingOrder(d,siblings);
  const slots = new Map(siblings.map((b,i)=>[b,sorted[i]]));
  d.blocks = d.blocks.map(b=>slots.get(b)||b);
  const inside = below && d.blocks.some(b=>b.parent===id);
  if (inside) anchor.folded=false;
  const b = append(d,anchor.page,'',inside?id:anchor.parent);
  b.place = anchor.place; b.spatial=anchor.spatial; b.region=anchor.region;
  d.blocks.pop();
  const index = inside ? d.blocks.findIndex(i=>i.parent===id) : d.blocks.indexOf(anchor)+Number(below);
  d.blocks.splice(index,0,b);
  const box = b.canvas;
  box.x=anchor.canvas.x;
  box.y=below ? anchor.canvas.y+anchor.canvas.height+32 : anchor.canvas.y-box.height-32;
  const others=d.blocks.filter(i=>i!==b && i.place===b.place).map(i=>i.canvas);
  for (const other of others.sort((a,b)=>a.x-b.x)) {
    if (box.x+box.width>other.x && box.x<other.x+other.width &&
        box.y+box.height>other.y && box.y<other.y+other.height) box.x=other.x+other.width+32;
  }
  return b;
}

export function documentBlocks(d: Library, page: string) {
  const items = d.blocks.filter(b => (!b.spatial && b.page === page || b.place === page) && b.display !== '仅画布显示');
  // Grouping itself is spatial. Only an explicit expansion replaces the in-place reading order.
  const expanded = new Set(items.filter(b => b.window && b.window !== page &&
    (b.display === '展开为章节' || b.display === '只展开内容')).map(b => b.window));
  // Resolve the complete article before projecting it into physical spaces.
  // Removing the middle of a cycle first would reverse the surviving endpoints.
  const visible=new Set(items.filter(b=>!expanded.has(b.place)));
  const owners=new Set(items.map(b=>b.page));
  const article=d.blocks.filter(b=>visible.has(b)||b.spatial&&owners.has(b.page)&&b.display!=='仅画布显示');
  return readingOrder(d,article).filter(b=>visible.has(b));
}

// Only explicit chapter/content displays gather disjoint members at the first
// occurrence. Default regions leave the article in place.
export function regionRows(d:Library,p:NotePage,include:(b:NoteBlock)=>boolean) {
  const rows=ordered(documentBlocks(d,p.id).filter(include));
  const active=d.current===p.id?p.activeRegion:'';
  const groups=new Map<string,NoteBlock[]>();
  const chains=new Map(rows.map(b=>{
    const region=p.regions?.find(r=>r.id===b.region);
    const path=region?[...ancestors(p.regions!,region),region]:[];
    const chain=path.slice(path.findIndex(r=>r.id===active)+1);
    for(const r of chain)if(r.display==='展开为章节'||r.display==='只展开内容'){
      if(!groups.has(r.id))groups.set(r.id,[]);
      groups.get(r.id)!.push(b);
    }
    return [b,chain] as const;
  }));
  const emitted=new Set<string>();
  const result:typeof rows=[];
  function emit(b:NoteBlock){
    if(emitted.has(b.id))return;
    for(const r of chains.get(b)!){
      const group=groups.get(r.id);
      if(!group)continue;
      groups.delete(r.id);
      group.forEach(emit);
      return;
    }
    emitted.add(b.id);
    result.push(b);
  }
  rows.forEach(emit);
  const seen=new Set<string>();
  return result.map(b=>{
    const headers=[];
    let hidden=false;
    for(const r of chains.get(b)!){
      if(!seen.has(r.id)&&(r.display==='子页入口'||r.display==='展开为章节')){
        headers.push(r);seen.add(r.id);
      }
      if(r.display==='仅画布显示'||r.display==='子页入口'){hidden=true;break;}
    }
    return {b,headers,hidden};
  });
}

export function checkOrder(d: Library) {
  const stack = new Set<string>(), visited = new Set<string>();
  function visit(id: string) {
    if (visited.has(id)) return;
    if (stack.has(id)) throw Error('关系成环，涉及 ' + Array.from(stack, k => label(d, blockBy(d, k))).join(' → ') + '。');
    stack.add(id);
    for (const b of d.blocks) if (b.parent === id) visit(b.id);
    stack.delete(id);
    visited.add(id);
  }
  d.blocks.forEach(b => visit(b.id));
}

export function shiftDepth(d:Library,root:NoteBlock,delta:number,includeRoot=true){
  for(const b of d.blocks){
    if(b.source?.shared||!heading(b.text)||b.place!==root.place||b.page!==root.page)continue;
    if(b===root?!includeRoot:!ancestors(d.blocks,b).includes(root))continue;
    const depth=Math.min(6,Math.max(1,heading(b.text)+delta));
    b.text='#'.repeat(depth)+' '+b.text.replace(/^#{1,6}[ \t]+/,'');
  }
}

export function detachParent(d:Library,item:NoteBlock){
  const parent=item.parent&&blockBy(d,item.parent);
  if(parent&&heading(item.text)){
    const root=ancestors(d.blocks,item)[0];
    shiftDepth(d,item,(heading(root.text)||1)-heading(item.text));
  }
  item.parent='';
  delete item.parentLabel;
}

export function connect(d: Library, start: string, end: string, name: string, directed = true, logical = false) {
  if (start === end) throw Error('请选择两个不同的节点。');
  if (!/^\S{1,10}$/u.test(name)) throw Error('关系名限 1 至 10 个非空白字符。');
  const a = blockBy(d, start), b = blockBy(d, end);
  if (logical) {
    if (!d.links.some(l=>l.logical && l.label===name && ((l.start===start && l.end===end) || (l.start===end && l.end===start))))
      d.links.push({id:uid(),start,end,label:name,logical:true});
    return;
  }
  if (!directed) {
    if (a.page !== b.page) throw Error('跨页内容请用引用或关联。');
    if(heading(b.text))shiftDepth(d,b,(heading(a.text)||ancestors(d.blocks,a).length+1)+1-heading(b.text));
    b.parent = a.id;
    b.parentLabel = name;
    a.heading = true;
    b.heading = true;
    a.folded = false;
  } else {
    if (d.links.some(l => !l.logical && l.start === start && l.end === end && l.label === name)) return;
    d.links.push({ id: uid(), start, end, label: name });
  }
  if (!directed) checkOrder(d);
}

// A subcanvas changes spatial membership only. The document still owns its blocks.
export function collect(d: Library, ids: string[], promote: boolean) {
  const page = pageBy(d);
  const chosen = d.blocks.filter(b => ids.includes(b.id));
  if (!chosen.length || chosen.some(b => b.place !== page.id)) throw Error('请在同一画布内选择。');
  if (promote && chosen.some(b => !b.spatial && b.page !== page.id)) throw Error('请在正文所属页面提为子页。');
  const sub = addPage(d, page.section, '未命名子画布', page.id);
  sub.hidden = !promote;
  sub.view = promote ? 'doc' : 'canvas';
  const win = append(d, page.id);
  win.window = sub.id;
  win.display = promote ? '子页入口' : '仅画布显示';
  win.canvas = { ...chosen[0].canvas };
  win.graph = { ...chosen[0].graph };
  if (promote) {
    win.parent = chosen[0].parent;
    while (win.parent && ids.includes(win.parent)) win.parent = blockBy(d,win.parent).parent;
    if(win.parent&&blockBy(d,win.parent).page!==page.id)win.parent='';
    d.blocks.pop();
    d.blocks.splice(d.blocks.indexOf(chosen[0]), 0, win);
    for (const b of d.blocks) {
      if (ids.includes(b.id)) b.page = sub.id;
      if (b.parent && blockBy(d, b.parent).page !== b.page) { b.parent=''; delete b.parentLabel; }
    }
  }
  for (const b of chosen) { b.place = sub.id; b.region=''; b.group = ''; b.compact = false; }
  return win;
}

export function release(d: Library, win: NoteBlock) {
  const sub = pageBy(d, win.window);
  if (!win.window || sub.id === win.place || sub.parent !== win.place ||
      d.blocks.some(b => b !== win && (b.window === sub.id || b.ref === win.id))) {
    throw Error('此画布存在其他入口，请先移除多余窗口。');
  }
  for (const b of d.blocks) {
    if (b.place === sub.id) {b.place = win.place; b.region=win.region;}
    if (b.page === sub.id) b.page = win.page;
    if (b.parent === win.id) { b.parent = win.parent; delete b.parentLabel; }
  }
  d.pages.forEach(p => { if (p.parent === sub.id) p.parent = sub.parent; });
  removeBlock(d, win.id);
  d.pages = d.pages.filter(p => p !== sub);
}

export function removeBlock(d: Library, id: string) {
  const block = blockBy(d, id);
  if (d.blocks.some(b => b.ref === id)) throw Error('请先移除指向原件的引用。');
  if (block.window) pageBy(d, block.window).hidden = false;
  d.blocks.forEach(b => { if (b.parent === id) { b.parent = block.parent; delete b.parentLabel; } });
  d.blocks = d.blocks.filter(b => b.id !== id);
  d.links = d.links.filter(l => l.start !== id && l.end !== id);
}

export function exportText(d: Library, p: NotePage, name=title(p), include:(b:NoteBlock)=>boolean=()=>true) {
  return ['# ' + name, ...regionRows(d,p,include).map(({b,headers,hidden}) => {
    const sections=headers.map(r=>r.display==='子页入口'?'['+r.title+'](#'+r.id+')':'## '+r.title);
    if(hidden)return sections.join('\n\n');
    const prefix = '#'.repeat(Math.min(6, ancestors(d.blocks, b).length + 2)) + ' ';
    let body: string;
    if (b.ref || b.window) body = '[' + label(d, b) + '](#' + (b.ref || b.window) + ')';
    else if (b.kind === 'formula') body = '$$\n' + (b.formula || '') + '\n$$';
    else if (b.kind === 'demo') body = [
      '**交互演示：'+(b.text.trim() || '交互演示')+'**', '',
      '```html', b.html || '', '```', '', '```css', b.css || '', '```', '', '```js', b.js || '', '```',
    ].join('\n');
    else if (b.title !== undefined) body = (b.title.trim() ? prefix + b.title.trim() + '\n\n' : '') + b.text;
    else body = b.heading || heading(b.text) ? prefix + b.text.replace(/^#+\s+/, '') : b.text;
    const links = d.links.filter(l => !l.logical && l.start === b.id).map(l => l.label + ' → [' + label(d, blockBy(d, l.end)) + '](#' + l.end + ')');
    return [...sections,'<a id="' + b.id + '"></a>', body, ...links].join('\n\n');
  })].join('\n\n');
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
