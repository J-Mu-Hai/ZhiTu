import {setText} from './editing';
import {MiniWindow} from './SpaceUI';
import { ArrowUpRight, Ellipsis, FilePlus2, GitFork, ImagePlus, Plus, Shapes } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { ancestors, blockBy, documentBlocks, regionRows, heading, label, ordered, pageBy, title } from './model';
import {inside,switchRegion} from './regions';
import { BlockBody, Editor } from './Editor';
import { useDesk } from './desk';
import { PaperText } from './PaperText';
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
      {page.independent?<MiniWindow id={page.id}/>:<Board key={b.id} page={page} windowBlock={b}/>}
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
  const { d, select, selected, editing, edit, menu, locate, link, change } = useDesk();
  const items=regionRows(d,pageBy(d,page),b=>page!==d.current||inside(pageBy(d),b));
  return <>{items.map(({b,headers:sections,hidden}) => {
    const headers=sections.map(r=><button className="kb-entry" key={r.id} onClick={()=>{
      change(n=>{n.current=page;switchRegion(pageBy(n),r.id);pageBy(n).view='doc';},false);
    }}>{r.display==='子页入口'?'↗ ':''}{r.title}</button>);
    if(hidden)return headers.length?<div key={b.id}>{headers}</div>:null;
    const level = Math.min(6, 2 + ancestors(d.blocks, b).length);
    const isTitle = b.heading || !!heading(b.text);
    const special = b.kind === 'formula' || b.kind === 'demo';
    const links = d.links.filter(l => !l.logical && l.start === b.id);
    const chosen = selected.includes(b.id);
    return <section className="kb-row" key={b.id} data-block={b.id} data-chosen={chosen} data-heading={isTitle}
      onMouseDownCapture={e=>{
        if ((e.ctrlKey || e.metaKey) && (e.target as HTMLElement).closest('.kb-readable') && !(e.target as HTMLElement).closest('a,button,input,textarea,iframe')) e.preventDefault();
      }}
      onClickCapture={e=>{
        const target=e.target as HTMLElement;
        if (!(e.ctrlKey || e.metaKey) || target.closest('.kb-row') !== e.currentTarget ||
            !target.closest('.kb-readable') || target.closest('a,button,input,textarea,iframe')) return;
        e.preventDefault();
        e.stopPropagation();
        select(chosen ? selected.filter(id=>id!==b.id) : [...selected,b.id]);
      }}>
      {headers}<div className="kb-handles">
        {!special&&!b.window&&!b.ref&&<select aria-label="段落样式" value={heading(b.text)||(b.heading?level:0)}
          onChange={e=>{
            const depth=Number(e.target.value);
            change(n=>{
              const item=blockBy(n,b.id);
              const text=item.text.replace(/^#{1,6}[ \t]+/,'');
              setText(n,item,(depth?'#'.repeat(depth)+' ':'')+text,!depth);
            });
            edit(b.id);
          }}>
          <option value="0">正文</option>
          {[1,2,3,4,5,6].map(i=><option key={i} value={i}>标题 {i}</option>)}
        </select>}
        <button aria-label="节点操作" onClick={() => menu(b.id)}><Ellipsis size={16}/></button>
      </div>
      {b.window ? <Window b={b} path={path}/> : b.ref
        ? <button className="kb-entry" onClick={() => locate(b.ref!)}><ArrowUpRight size={16}/>{label(d, b)}</button>
        : !special ? <PaperText b={b} level={level}/>
        : editing === b.id ? <Editor b={b}/>
        : <div className="kb-readable" tabIndex={0} title="单击或按 Enter 编辑" onClick={e => {
          if ((e.target as HTMLElement).closest('a,button,input,textarea,iframe') || window.getSelection()?.toString()) return;
          edit(b.id);
        }} onKeyDown={e => { if (e.key === 'Enter' && e.target===e.currentTarget) { e.preventDefault(); edit(b.id); } }}>
          <BlockBody b={b}/>
        </div>}
      {b.source && <a className="kb-source" href={'/workspace/spaces/' + b.source.canvas + '?node=' + b.source.node}
        title={b.source.excerpt}>{b.source.shared ? '共享原文' : '来源片段'} · 成长空间 v{b.source.version} ↗</a>}
      {links.map(l => <div key={l.id} className="kb-backlink">
        <button onClick={() => link(l.start, l.end, l.id)}>{l.label}</button>
        <button onClick={() => locate(l.end)}>→ {label(d, blockBy(d, l.end))}</button>
      </div>)}
    </section>;
  })}</>;
}

export function Document() {
  const { d, p, jump, change, add, insert, edit, upload } = useDesk();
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
    <article className="kb-paper" onClick={e=>{
      if(e.target!==e.currentTarget||e.ctrlKey||e.metaKey)return;
      const fields=e.currentTarget.querySelectorAll<HTMLElement>('.kb-paper-text');
      const last=fields[fields.length-1];
      if(last&&e.clientY>last.getBoundingClientRect().bottom){
        last.focus();
        window.getSelection()?.collapse(last,last.childNodes.length);
      }else if(!rows.length)add();
    }}>
      <input className="kb-title" aria-label="页面标题" placeholder="未命名页面" value={region?.title??p.title}
        onChange={e => change(n => { (pageBy(n).regions?.find(r=>r.id===p.activeRegion)??pageBy(n)).title = e.target.value; })}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          const first = ordered(rows).find(b=>!b.window && !b.ref && (!b.kind || b.kind === "text"));
          if (first) edit(first.id); else add();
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
