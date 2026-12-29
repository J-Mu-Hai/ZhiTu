import type { Library } from '@/lib/v1-types';
import { ancestors, blockBy, pageBy, shiftDepth } from './model';

export type Removal = {ids: string[];section?:string[]} | {page: string};

export function planRemoval(d: Library, target: Removal, cascade: boolean) {
  const pages = new Set<string>();
  const ids = new Set('ids' in target ? (cascade&&target.section?target.section:target.ids) : []);
  if ('page' in target) {
    pages.add(target.page);
    if (cascade) for (const p of d.pages) {
      if (ancestors(d.pages,p).some(a => a.id === target.page)) pages.add(p.id);
    }
  }
  for (const b of d.blocks) {
    if (pages.has(b.spatial?b.place:b.page) || (b.window && pages.has(b.window))) ids.add(b.id);
  }
  for (const b of d.blocks) if (b.ref && ids.has(b.ref)) ids.add(b.id);
  const removed = d.blocks.filter(b => ids.has(b.id));
  const links = d.links.filter(l => ids.has(l.start) || ids.has(l.end));
  const returning = d.blocks.filter(b => !ids.has(b.id) && pages.has(b.place));
  const lifted = d.blocks.filter(b => !ids.has(b.id) && b.parent && ids.has(b.parent));
  return {pages,ids,removed,links,returning,lifted};
}

export function applyRemoval(d: Library, target: Removal, cascade: boolean) {
  const {pages,ids,removed,returning,lifted} = planRemoval(d,target,cascade);
  const current = pageBy(d);
  const root = 'page' in target ? pageBy(d,target.page) : undefined;
  for (const b of lifted) {
    let levels=0;
    while (b.parent && ids.has(b.parent)) { b.parent = blockBy(d,b.parent).parent; delete b.parentLabel; levels++; }
    shiftDepth(d,b,-levels);
  }
  for (const b of returning) {
    b.place = b.page; b.region='';
    b.group = '';
    b.compact = false;
  }
  d.links = d.links.filter(l => !ids.has(l.start) && !ids.has(l.end));
  d.blocks = d.blocks.filter(b => !ids.has(b.id));
  d.pages = d.pages.filter(p => !pages.has(p.id));
  // Keep surviving article families on a common owner even when their windows differ.
  const rehome=new Map<string,string>();
  for(const b of d.blocks)if(pages.has(b.page)){
    const root=ancestors(d.blocks,b)[0]||b;
    if(!rehome.has(root.id))rehome.set(root.id,root.place);
    b.page=rehome.get(root.id)!;
  }
  const entrances = new Set(d.blocks.map(b => b.window));
  const lost = new Set(removed.map(b => b.window));
  for (const p of d.pages) {
    if (p.focus && ids.has(p.focus)) p.focus = '';
    if (p.parent && pages.has(p.parent)) {
      p.parent = root?.parent || '';
      p.hidden = false;
    }
    if (lost.has(p.id) && !entrances.has(p.id)) {
      p.hidden = false;
      for (const a of ancestors(d.pages,p)) { a.hidden = false; a.folded = false; }
    }
  }
  const groups = new Map<string,number>();
  for (const b of d.blocks) if (b.group) groups.set(b.group,(groups.get(b.group) || 0)+1);
  for (const b of d.blocks) if (b.group && groups.get(b.group) === 1) {
    b.group = ''; b.compact = false;
  }
  if (root) {
    const siblings = d.pages.filter(p => p.section === root.section);
    const fallback = (root.parent && pageBy(d,root.parent)) || siblings.find(p => !p.hidden) || siblings[0];
    if (!fallback) {
      const book = d.sections.find(s=>s.id===root.section)!.book;
      const other = d.pages.find(p=>!p.parent && d.sections.some(s=>s.id===p.section && s.book===book));
      if (other) {
        d.sections = d.sections.filter(s=>s.id!==root.section);
        if (pages.has(current.id)) d.current = other.id;
        return;
      }
      d.current = '';
      d.emptySection = root.section;
      return;
    }
    if (!siblings.some(p => !p.hidden && !p.parent)) {
      const top = ancestors(d.pages,fallback)[0] || fallback;
      top.hidden = false;
    }
    if (pages.has(current.id)) d.current = fallback.id;
  }
}
