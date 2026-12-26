import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronDown, ChevronRight, Ellipsis, FileText, FileUp, History, ListTree, Plus, Search, X } from 'lucide-react';
import { MobileWorkspace, WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';
import { addPage, ancestors, blockBy, checkOrder, documentBlocks, heading, label, move, ordered, pageBy, title, uid, append } from './model';
import { useDesk } from './desk';

export function Navigation({show, rename, legacy}: {
  show:(name:string)=>void; rename:(id:string)=>void; legacy:()=>void;
}) {
  const { d, p, change, open, select, edit } = useDesk();
  const mobile = useContext(MobileWorkspace);
  const sidebar = useContext(WorkspaceSidebarTarget);
  const section = d.sections.find(s => s.id === p.section)!;
  const target = document.getElementById('knowledge-sections');
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[section.id, mobile, target]);
  function create(parent = '') {
    change(n => {
      const next = addPage(n, section.id, '', parent);
      n.current = next.id; append(n,next.id);
    });
    select([]); edit(''); sidebar?.dismiss();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.kb-title')?.focus());
  }
  function switchTo(id: string) {
    const page = d.pages.find(i => i.section === id && !i.hidden) || d.pages.find(i => i.section === id);
    if (page) open(page.id);
  }
  function tree(parent = '', depth = 0): React.ReactNode {
    return d.pages.filter(i => i.section === section.id && (i.parent || '') === parent && !i.hidden).map(i => {
      const has = d.pages.some(c => c.parent === i.id && !c.hidden);
      return <div key={i.id}>
        <div className="kb-tree-row" data-current={i.id === p.id} style={{paddingLeft: Math.min(72, depth * 14)}}
          draggable onDragStart={e => e.dataTransfer.setData('zt-page', i.id)}
          onDragOver={e => e.preventDefault()} onDrop={e => {
            const id = e.dataTransfer.getData('zt-page');
            if (!id) return;
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            change(n => move(n.pages,id,i.id,e.clientY > rect.top + rect.height * .4));
          }}>
          <button aria-label={has ? i.folded ? '展开子页' : '折叠子页' : '打开页面'} onClick={() => has
            ? change(n => { pageBy(n,i.id).folded = !i.folded; }) : open(i.id)}>
            {has ? i.folded ? <ChevronRight/> : <ChevronDown/> : <FileText/>}
          </button>
          <button className="kb-name" title={title(i)} onClick={() => open(i.id)} onDoubleClick={() => rename(i.id)}>{title(i)}</button>
          <button aria-label="新建子页" onClick={() => create(i.id)}><Plus/></button>
          <button aria-label="页面操作" onClick={() => {sidebar?.dismiss();rename(i.id);}}><Ellipsis/></button>
        </div>
        {!i.folded && tree(i.id, depth+1)}
      </div>;
    });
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
    <div className="kb-strip" ref={strip}>{d.sections.filter(s => s.book === section.book).map(s =>
      <button key={s.id} aria-pressed={s.id === section.id} onDoubleClick={() => show('重命名分区')} onClick={() => switchTo(s.id)}>{s.title}</button>)}
      <button aria-label="新建分区" onClick={() => show('新建分区')}><Plus size={16}/></button>
    </div>
  </div>;
  return <>
    {!mobile && target ? createPortal(tabs,target) : tabs}
    <WorkspaceSidebar>
      <div className="kb kb-left">
        <div className="kb-wrap">
          <button className="primary" onClick={() => create()}><Plus/>新建页面</button>
          <button onClick={() => { show('导入'); sidebar?.dismiss(); }}><FileUp/>导入</button>
        </div>
        <div className="kb-caption">{section.title}<button aria-label="重命名分区" onClick={() => {show('重命名分区');sidebar?.dismiss();}}><Ellipsis/></button></div>
        <div className="kb-tree">{tree()}</div>
        <button onClick={() => {legacy();sidebar?.dismiss();}}><History/>历史记忆</button>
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
        <option value="">分区根目录</option>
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
  const items = ordered(documentBlocks(d,p.id));
  const canvasOnly = d.blocks.filter(b => b.place === p.id && b.display === '仅画布显示');
  const keyword = query.trim().toLowerCase();
  const related = d.links.filter(l => items.some(b => l.start === b.id || l.end === b.id));
  const go = (id:string) => {locate(id); if (mobile) close();};
  return <aside className="kb-inspector">
    <div className="kb-caption"><ListTree/>大纲与关联<button aria-label="关闭大纲" onClick={close}><X/></button></div>
    <label className="kb-search"><Search/><input placeholder="搜索全部知识" value={query} onChange={e => setQuery(e.target.value)}/></label>
    {keyword ? <>
      {d.pages.filter(i => title(i).toLowerCase().includes(keyword)).map(i => <button key={i.id} onClick={() => { open(i.id); if(mobile)close(); }}>{title(i)}</button>)}
      {d.blocks.filter(b => ((b.title || '') + ' ' + b.text + ' ' + (b.formula || '')).toLowerCase().includes(keyword)).map(b =>
        <button key={b.id} onClick={() => go(b.id)}>{title(pageBy(d,b.page))} / {label(d,b)}</button>)}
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
              if (next.links.some(l => l.label === '递进' && order.some(i => i.id === l.start) && order.some(i => i.id === l.end) &&
                order.indexOf(blockBy(next,l.start)) > order.indexOf(blockBy(next,l.end)))) throw Error('与递进顺序冲突，请先调整关系。');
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
        <button key={b.id} onClick={() => go(b.id)}>引用自 · {title(pageBy(d,b.page))}</button>)}
    </>}
  </aside>;
}
