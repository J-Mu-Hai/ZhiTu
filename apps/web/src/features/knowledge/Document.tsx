import { ArrowUpRight, ChevronDown, ChevronRight, Ellipsis, FilePlus2, GitFork, ImagePlus, Plus, Shapes } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { ancestors, blockBy, documentBlocks, heading, label, ordered, pageBy, title } from './model';
import {inside} from './regions';
import { BlockBody, Editor } from './Editor';
import { useDesk } from './desk';
import { Board } from './Board';

function Window({b, path}: {b: NoteBlock; path: string[]}) {
  const { d, open, change, menu, remove } = useDesk();
  const page = pageBy(d, b.window);
  const cycle = path.includes(page.id);
  const expand = !cycle && (b.display === '展开为章节' || b.display === '只展开内容');
  return <section className="kb-window">
    {(!expand || b.display === '展开为章节') && <button className="kb-entry" onClick={() => open(page.id)}>
      <Shapes size={17}/>{title(page)}<ArrowUpRight size={16}/>
    </button>}
    {expand && <Rows page={page.id} path={[...path, page.id]}/>}
    {!cycle && b.display === '嵌入画布' && <div className="kb-embed"
      style={{height: b.windowHeight || 310, width: b.windowWidth || 650}}>
      <Board key={b.id} page={page} windowBlock={b}/>
      <button aria-label="调整窗口大小" className="kb-size" onPointerDown={e => {
        const handle = e.currentTarget;
        const rect = handle.parentElement!.getBoundingClientRect();
        const offsetX = rect.width - e.clientX, offsetY = rect.height - e.clientY;
        handle.setPointerCapture(e.pointerId);
        handle.onpointermove = event => {
          change(n => {
            const item = blockBy(n,b.id);
            item.windowWidth = Math.max(220,offsetX + event.clientX);
            item.windowHeight = Math.max(170,offsetY + event.clientY);
          },false);
        };
        handle.onlostpointercapture = () => { handle.onpointermove = null; };
      }}>◢</button>
    </div>}
    {cycle && <small>循环嵌入 · 点击跳转</small>}
    <button className="kb-alert" onClick={() => remove({ids:[b.id]})}>移除窗口</button>
    {path.length > 1 && <button onClick={() => menu(b.id)}>窗口设置</button>}
  </section>;
}

function Rows({ page, path }: {page: string; path: string[]}) {
  const { d, change, select, selected, editing, edit, menu, locate, link, beside } = useDesk();
  const items = ordered(documentBlocks(d, page).filter(b=>page!==d.current||inside(pageBy(d),b)), true);
  return <>{items.map(b => {
    const level = Math.min(6, 2 + ancestors(d.blocks, b).length);
    const isTitle = b.heading || !!heading(b.text);
    const special = b.kind === 'formula' || b.kind === 'demo';
    const links = d.links.filter(l => !l.logical && l.start === b.id);
    function begin() {
      if (b.folded) change(n=>{blockBy(n,b.id).folded=false;});
      edit(b.id);
    }
    const chosen = selected.includes(b.id);
    const text = isTitle ? '#'.repeat(level) + ' ' + b.text.replace(/^#+\s+/, '') : b.text;
    return <section className="kb-row" key={b.id} data-block={b.id} data-chosen={chosen} data-heading={isTitle}>
      <div className="kb-handles">
        <button aria-label="节点操作" onClick={() => menu(b.id)}><Ellipsis size={16}/></button>
      </div>
      <div className="kb-row-actions" onMouseDown={e=>e.preventDefault()}>
        <button aria-label="在上方插入" onClick={()=>beside(b.id,false)}>＋上方</button>
        {!b.ref && !b.window && <button onClick={()=>{
          if (b.folded) change(n=>{blockBy(n,b.id).folded=false;});
          edit(editing===b.id?'':b.id);
        }}>{editing===b.id?'收起编辑':'编辑'}</button>}
        <button aria-label="在下方插入" onClick={()=>beside(b.id,true)}>＋下方</button>
      </div>
      {isTitle && <button className="kb-fold" aria-label={b.folded ? '展开章节' : '折叠章节'}
        onClick={() => change(n => { blockBy(n, b.id).folded = !b.folded; })}>
        {b.folded ? <ChevronRight size={16}/> : <ChevronDown size={16}/>}</button>}
      {b.window ? <Window b={b} path={path}/> : b.ref
        ? <button className="kb-entry" onClick={() => locate(b.ref!)}><ArrowUpRight size={16}/>{label(d, b)}</button>
        : editing === b.id && !b.folded ? <Editor b={b}/>
        : <div className="kb-readable" tabIndex={0} title="单击编辑 · Ctrl / ⌘ 单击多选" onClick={e => {
          if((e.ctrlKey||e.metaKey)&&!(e.target as HTMLElement).closest('a')){
            select(chosen?selected.filter(id=>id!==b.id):[...selected,b.id]);return;
          }
          if ((e.target as HTMLElement).closest('a,button,input,textarea,iframe') || window.getSelection()?.toString()) return;
          begin();
        }} onKeyDown={e => { if (e.key === 'Enter' && e.target===e.currentTarget) { e.preventDefault(); begin(); } }}>
          {special || b.title?.trim() || b.text.trim() ? <BlockBody b={b} text={b.folded ? text.split('\n')[0] : text}/> : <span>开始书写，输入 / 插入内容…</span>}
        </div>}
      {b.source && <a className="kb-source" href={'/workspace/spaces/' + b.source.canvas + '?node=' + b.source.node}
        title={b.source.excerpt}>{b.source.shared ? '共享原文' : '来源片段'} · 成长空间 v{b.source.version} ↗</a>}
      {!b.folded && links.map(l => <div key={l.id} className="kb-backlink">
        <button onClick={() => link(l.start, l.end, l.id)}>{l.label}</button>
        <button onClick={() => locate(l.end)}>→ {label(d, blockBy(d, l.end))}</button>
      </div>)}
    </section>;
  })}</>;
}

export function Document() {
  const { d, p, jump, change, add, beside, insert, edit, upload } = useDesk();
  const scroll = useRef<HTMLDivElement>(null);
  const rows = documentBlocks(d, p.id).filter(b=>inside(p,b));
  const region=p.regions?.find(r=>r.id===p.activeRegion);
  const empty = rows.length === 1 && !rows[0].text && !rows[0].window && !rows[0].ref
    && (!rows[0].kind || rows[0].kind === 'text');
  const scrollTimer = useRef(0);
  useLayoutEffect(()=>()=>clearTimeout(scrollTimer.current),[]);
  const initial = useRef(p.scroll || 0);
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = initial.current; }, []);
  useLayoutEffect(() => {
    if (jump.id) scroll.current?.querySelector('[data-block="' + jump.id + '"]')?.scrollIntoView({ block: 'center' });
  }, [jump]);
  return <div className="kb-scroll" ref={scroll} onScroll={e => {
    const top = e.currentTarget.scrollTop;
    clearTimeout(scrollTimer.current);
    if (top !== (p.scroll || 0)) scrollTimer.current = window.setTimeout(()=>{
      change(n => { const page = pageBy(n,p.id); if (page) page.scroll = top; },false);
    },120);
  }} onDragOver={e => e.preventDefault()} onDrop={e => {
    e.preventDefault();
    for (const file of e.dataTransfer.files) upload(file);
  }}>
    <article className="kb-paper">
      <input className="kb-title" aria-label="页面标题" placeholder="未命名页面" value={region?.title??p.title}
        onChange={e => change(n => { (pageBy(n).regions?.find(r=>r.id===p.activeRegion)??pageBy(n)).title = e.target.value; })}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          if (empty) edit(rows[0].id); else if (rows[0]) beside(rows[0].id,false); else add();
        } }}/>
      <Rows page={p.id} path={[p.id]}/>
      <div className="kb-quick">
        <button onClick={() => empty ? edit(rows[0].id) : add()}><Plus size={16}/>{empty ? '写正文' : '添加内容'}</button>
        <button onClick={() => insert('图片')}><ImagePlus size={16}/>图片</button>
        <button onClick={() => insert('子页面')}><FilePlus2 size={16}/>子页面</button>
        <button onClick={() => insert('局部画布')}><Shapes size={16}/>局部画布</button>
        <button onClick={() => insert('引用知识')}><GitFork size={16}/>引用知识</button>
      </div>
    </article>
  </div>;
}
