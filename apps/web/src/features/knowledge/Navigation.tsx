import {TabTitle} from './TabTitle';
import {inside} from './regions';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronDown, ChevronRight, Minus, FileText, ListTree, Plus, Search, Trash2, X } from 'lucide-react';
import { MobileWorkspace, WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';
import { addPage, ancestors, blockBy, checkOrder, documentBlocks, heading, label, move, readingOrder, ordered, pageBy, tabName, title, uid, append } from './model';
import {RegionTree,RegionTabs} from './RegionTools';
import { useDesk } from './desk';

export function Navigation({show, rename}: {
  show:(name:string)=>void; rename:(id:string)=>void;
}) {
  const { d, p, change, open, select, edit, editing, remove, selected } = useDesk();
  const mobile = useContext(MobileWorkspace);
  const sidebar = useContext(WorkspaceSidebarTarget);
  const section = d.sections.find(s => s.id === p.section)!;
  const root = ancestors(d.pages,p)[0] || p;
  const sections = d.sections.filter(s=>s.book === section.book);
  const roots = d.pages.filter(i=>!i.parent && sections.some(s=>s.id === i.section));
  const visible = useMemo(()=>(p.view === 'canvas' ? d.blocks.filter(b=>b.place === p.id) : documentBlocks(d,p.id)).filter(b=>inside(p,b)),[d,p]);
  const nodes = useMemo(()=>ordered(p.view==='canvas'?readingOrder(d,visible):visible).filter(b=>!b.window && (b.title || b.text || b.kind || b.ref)),[p.view,d,visible]);
  const children = d.pages.filter(i=>i.parent === p.id && !i.hidden && (!p.activeRegion||visible.some(b=>b.window===i.id)));
  const entries = visible.filter(b=>b.window && !children.some(c=>c.id===b.window));
  const [collapsed,setCollapsed] = useState(new Set<string>());
  const [font,setFont] = useState(14);
  const scope = (p.view || 'doc')+':'+p.id+'/';
  const groupKey = 'pages:'+scope;
  const rootKey = 'root:'+scope;
  const keyFor = (id:string)=>scope+id;
  const parents = new Set(nodes.map(b=>b.parent).filter(Boolean));
  const allKeys = [rootKey,groupKey,...nodes.map(b=>keyFor(b.id))];
  const closed = collapsed.has(rootKey);
  const tree = useRef<HTMLDivElement>(null);
  const current = editing || selected.at(-1);
  const prior = useRef({page:p.id, view:p.view, current, nodes, links:d.links});
  const pending = useRef('');
  useLayoutEffect(()=>{
    const prev=prior.current;
    prior.current={page:p.id,view:p.view,current,nodes,links:d.links};
    if(prev.page!==p.id || prev.view!==p.view){pending.current='';return;}
    const oldParents=new Map(prev.nodes.map(b=>[b.id,b.parent]));
    const moved=nodes.find(b=>!oldParents.has(b.id)||oldParents.get(b.id)!==b.parent);
    const edges=new Map(prev.links.filter(l=>!l.logical).map(l=>[l.id,l]));
    const changed=d.links.find(l=>!l.logical && (edges.get(l.id)?.end!==l.end||edges.get(l.id)?.start!==l.start));
    const target=pending.current || moved?.id || changed?.end || (current!==prev.current && current);
    pending.current='';
    if(!target)return;
    const item=nodes.find(b=>b.id===target);
    if(!item)return;
    const keys=[rootKey,...ancestors(visible,item).map(a=>scope+a.id)];
    if(keys.some(k=>collapsed.has(k))){
      pending.current=target;
      setCollapsed(new Set([...collapsed].filter(k=>!keys.includes(k))));
      return;
    }
    tree.current?.querySelector<HTMLElement>('[data-node="'+CSS.escape(target)+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[p.id,p.view,current,nodes,d.links,rootKey,visible,scope,collapsed]);
  function toggle(key:string) {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key); else next.add(key);
    setCollapsed(next);
  }
  function foldButton(key:string, name:string) {
    const folded = collapsed.has(key);
    return <button className="kb-disclosure" aria-label={(folded?'展开 ':'折叠 ')+name}
      aria-expanded={!folded} onClick={()=>toggle(key)}>{p.view==='canvas' ? (folded?<ChevronRight/>:<ChevronDown/>) : (folded?<Plus size={14}/>:<Minus size={14}/>)}</button>;
  }
  const target = document.getElementById('knowledge-sections');
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[root.id, mobile, target]);
  function create() {
    change(n => {
      const next = addPage(n,section.id);
      n.current = next.id;
      if (p.view === 'canvas') next.view = 'canvas';
      else append(n,next.id);
    });
    select([]); edit(''); sidebar?.dismiss();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.kb-title')?.focus());
  }
  function switchTo(id: string) {
    const page = d.pages.find(i => i.section === id && !i.hidden) || d.pages.find(i => i.section === id);
    if (page) open(page.id);
    else {
      change(n=>{n.current=''; n.emptySection=id;},false);
      select([]); edit(''); sidebar?.dismiss();
    }
  }
  const tabs = <div className="kb-tabs kb">
    <BookOpen size={18}/>
    <select aria-label="切换知识库" value={section.book} onChange={e => {
      if (e.target.value === '+') show('新建知识库');
      else if (e.target.value === 'edit') show('重命名知识库');
      else switchTo(d.sections.find(s => s.book === e.target.value)!.id);
    }}>
      {d.books.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
      <option value="+">＋ 新建知识库</option><option value="edit">重命名知识库</option>
    </select>
    <div className="kb-strip" ref={strip}>{roots.map(i=>{
      const name = tabName(d,i);
      return <div key={i.id} className="kb-tab" data-open={i.id===root.id&&!p.activeRegion}>
        <TabTitle id={i.id} name={name} active={i.id===root.id&&!p.activeRegion} rename={()=>rename(i.id)} open={()=>open(i.id)}/>
        <button className="kb-tab-close" aria-label={'删除画布 '+name} title={'删除画布 '+name}
          onClick={()=>remove({page:i.id})}><Trash2 size={13}/></button>
      </div>;
    })}<RegionTabs/></div>
    <button aria-label="新建画布" title="新建画布" onClick={create}><Plus size={16}/></button>
  </div>;
  return <>
    {!mobile && target ? createPortal(tabs,target) : tabs}
    <WorkspaceSidebar>
      <div className="kb kb-left">
        <div className="kb-outline-tools">
          <button onClick={()=>setCollapsed(new Set([...collapsed,...allKeys]))}>全部收起</button>
          <button onClick={()=>setCollapsed(new Set([...collapsed].filter(k=>!allKeys.includes(k))))}>全部展开</button>
          <button aria-label="缩小目录字号" title="缩小目录字号" disabled={font<=12} onClick={()=>setFont(font-1)}><Minus/></button>
          <button aria-label="放大目录字号" title="放大目录字号" disabled={font>=20} onClick={()=>setFont(font+1)}><Plus/></button>
        </div>
        {p.parent && <button onClick={()=>open(p.parent!)}>← 返回上一级</button>}
        <div className="kb-caption kb-tree-title">{foldButton(rootKey,'当前目录')}{!p.id?'目录为空':p.parent ? title(p) : tabName(d,p)}</div>
        {!closed && <div ref={tree} className="kb-tree" style={{fontSize:font}}>
          <RegionTree/>
          {nodes.filter(b=>!ancestors(visible,b).some(a=>collapsed.has(keyFor(a.id)))).map(b=><div className="kb-tree-row" key={b.id} data-node={b.id} data-current={editing ? editing===b.id : selected.includes(b.id)}
            style={{paddingLeft:Math.min(60,ancestors(visible,b).length*14)}}>
            {parents.has(b.id) ? foldButton(keyFor(b.id),label(d,b)) : <span className="kb-leaf"/>}
            <button className="kb-name" title={label(d,b)} aria-label={'定位 '+label(d,b)} onClick={()=>open(p.id,b.id)}>{label(d,b)}</button>
          </div>)}
          {!nodes.length && !children.length && !entries.length && <small>写下内容后，点目录可定位节点。</small>}
          {(children.length>0 || entries.length>0) && <div className="kb-subtitle">{foldButton(groupKey,'子页与画布')}子页与画布</div>}
          {!collapsed.has(groupKey) && children.map(i=><div className="kb-tree-row" key={i.id}><FileText size={14}/>
            <button className="kb-name" aria-label={'进入 '+title(i)} onClick={()=>open(i.id)}>{title(i)}</button></div>)}
          {!collapsed.has(groupKey) && entries.map(b=><div className="kb-tree-row" key={b.id}><FileText size={14}/>
            <button className="kb-name" aria-label={'进入 '+label(d,b)} onClick={()=>open(b.window!)}>{label(d,b)}</button></div>)}
        </div>}
      </div>
    </WorkspaceSidebar>
  </>;
}

export function Naming({action, id, close}: {action:string; id:string; close:()=>void}) {
  const {d,p,change,open,remove} = useDesk();
  const section = d.sections.find(s => s.id === p.section)!;
  const page = pageBy(d,id);
  const book = d.books.find(b => b.id === section.book)!;
  const start = page?.title || (action === '重命名分区' ? section.title : action === '重命名知识库' ? book.title : '');
  const [value, setValue] = useState(start);
  const [parent,setParent] = useState(page?.parent || '');
  return <form onSubmit={e => {
    e.preventDefault();
    if (!value.trim()) return;
    change(n => {
      const name = value.trim();
      if (page) {
        const item = pageBy(n,id);
        item.title = name;
        item.parent = parent;
        if (parent) pageBy(n,parent).folded = false;
      } else if (action === '重命名分区') n.sections.find(s => s.id === section.id)!.title = name;
      else if (action === '重命名知识库') n.books.find(b => b.id === book.id)!.title = name;
      else {
        const newBook = action === '新建知识库';
        const owner = newBook ? uid() : book.id;
        if (newBook) n.books.push({id:owner, title:name});
        const s = {id:uid(), title:newBook ? '默认分区' : name, book:owner};
        n.sections.push(s);
        const item = addPage(n,s.id);
        append(n,item.id); n.current = item.id;
      }
    });
    close();
  }}>
    <h2>{action}</h2>
    <input aria-label="名称" autoFocus required placeholder="输入名称" value={value} onChange={e => setValue(e.target.value)}/>
    {page && <>
      <label>上级页面 <select value={parent} onChange={e => setParent(e.target.value)}>
        <option value="">顶部画布</option>
        {d.pages.filter(i => i.id !== id && !i.hidden && i.section === p.section && !ancestors(d.pages,i).includes(page))
          .map(i => <option key={i.id} value={i.id}>{title(i)}</option>)}
      </select></label>
      {d.blocks.some(b => b.window === id) && <button type="button" onClick={() => {
        change(n => { pageBy(n,id).hidden = true; }); if (page.parent) open(page.parent); close();
      }}>从目录移除，保留画布</button>}
    </>}
    <button className="primary">保存名称</button>
    {page && <button type="button" className="kb-alert" onClick={() => remove({page:id})}>删除页面和画布</button>}
  </form>;
}

export function Inspector({close}:{close:()=>void}) {
  const {d,p,change,locate,open,link} = useDesk();
  const [query,setQuery] = useState('');
  const mobile = useContext(MobileWorkspace);
  const items = ordered(documentBlocks(d,p.id).filter(b=>inside(p,b)));
  const canvasOnly = d.blocks.filter(b => b.place === p.id && inside(p,b) && b.display === '仅画布显示');
  const keyword = query.trim().toLowerCase();
  const related = d.links.filter(l => items.some(b => l.start === b.id || l.end === b.id));
  const go = (id:string) => {locate(id); if (mobile) close();};
  return <aside className="kb-inspector">
    <div className="kb-caption"><ListTree/>大纲与关联<button aria-label="关闭大纲" onClick={close}><X/></button></div>
    <label className="kb-search"><Search/><input placeholder="搜索全部知识" value={query} onChange={e => setQuery(e.target.value)}/></label>
    {keyword ? <>
      {d.pages.filter(i => title(i).toLowerCase().includes(keyword)).map(i => <button key={i.id} onClick={() => { open(i.id); if(mobile)close(); }}>{title(i)}</button>)}
      {d.blocks.filter(b => ((b.title || '') + ' ' + b.text + ' ' + (b.formula || '')).toLowerCase().includes(keyword)).map(b =>
        <button key={b.id} onClick={() => go(b.id)}>{title(pageBy(d,b.place))} / {label(d,b)}</button>)}
    </> : <>
      <small>当前页面</small>
      {items.filter(b => b.heading || b.window || heading(b.text) || b.parent).map(b =>
        <button key={b.id} draggable style={{paddingLeft: 8 + ancestors(d.blocks,b).length * 14}} onClick={() => go(b.id)}
          onDragStart={e => e.dataTransfer.setData('zt-outline', b.id)} onDragOver={e => e.preventDefault()}
          onDrop={e => {
            const id = e.dataTransfer.getData('zt-outline');
            if (!id || blockBy(d,id).page !== b.page) return;
            const r = e.currentTarget.getBoundingClientRect();
            const inside = e.clientY > r.top + r.height * .45;
            const next = structuredClone(d);
            try {
              move(next.blocks,id,b.id,inside); checkOrder(next);
              const order = ordered(documentBlocks(next,p.id));
              if (window.confirm('确认新的阅读顺序？\n' + order.map(i => '　'.repeat(ancestors(next.blocks,i).length) + label(next,i)).join('\n'))) {
                change(n => { n.blocks = next.blocks; });
              }
            } catch (e) { window.alert((e as Error).message); }
          }}>{label(d,b)}</button>)}
      <small>待整理</small>
      {[...items.filter(b => !b.parent && !b.heading && !heading(b.text) && !b.window), ...canvasOnly].map(b =>
        <button key={b.id} onClick={() => go(b.id)}>{label(d,b)}</button>)}
      <small>关联内容 · {related.length}</small>
      {related.map(l => <div key={l.id} className="kb-backlink">
        <button onClick={() => go(l.start)}>{label(d,blockBy(d,l.start))}</button>
        <button onClick={() => link(l.start,l.end,l.id)}>{l.label} →</button>
        <button onClick={() => go(l.end)}>{label(d,blockBy(d,l.end))}</button>
      </div>)}
      {d.blocks.filter(b => items.some(i => i.id === b.ref)).map(b =>
        <button key={b.id} onClick={() => go(b.id)}>引用自 · {title(pageBy(d,b.place))}</button>)}
    </>}
  </aside>;
}
