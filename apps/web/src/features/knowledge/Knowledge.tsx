'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import { ChevronRight, Cloud, Download, FileText, FileUp, History, ListTree, Shapes, Undo2, X } from 'lucide-react';
import { WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';
import { WebMemories } from '@/features/profile/WebMemories';
import { assetDownloadUrl, uploadAsset, v1Fetch, webAuth } from '@/lib/v1-api';
import type { CanvasEntry, NoteBlock, NotePage, TextNodeEntry } from '@/lib/v1-types';
import { useLibrary } from './useLibrary';
import { addPage, ancestors, append, blockBy, download, exportText, insertBeside, pageBy, tabName, title, uid } from './model';
import { DeskContext, type Desk } from './desk';
import type { Removal } from './deletion';
import { Detail } from './Detail';
import { DeleteDialog } from './DeleteDialog';
import { Board } from './Board';
import { Document } from './Document';
import { Inspector, Naming, Navigation } from './Navigation';
import { ImportNotes } from './ImportNotes';
import { Compare, NodeMenu, Picker, Relation, Selection } from './Actions';
import {inside,switchRegion,path} from './regions';
import { demoSeed } from './Demo';

import {SpaceBar,SpaceDialog} from './SpaceUI';
import type {SpaceRequest} from './spaces';

const views = [['doc','文档',FileText],['canvas','自由画布',Shapes]] as const;

export function Knowledge({canvas,node}: {canvas?: string; node?: string}) {
  const {data:d, change, undo, canUndo, status, flush, message, setMessage} = useLibrary();
  const sidebar = useContext(WorkspaceSidebarTarget);
  const [undoVersion,setUndoVersion] = useState(0);
  const [panel,setPanel] = useState(false);
  const [legacy,setLegacy] = useState(false);
  const [request,prepare]=useState<SpaceRequest>();
  const [tabs,setTabs]=useState<string[]>([]);
  const [dialog,show] = useState('');
  const [removal,setRemoval] = useState<Removal>();
  const [id,setId] = useState('');
  const [relation,setRelation] = useState<{start:string; end?:string; existing?:string}>({start:''});
  const [editing,edit] = useState('');
  const lastEdited = useRef({page:'', id:''});
  const [{selected,batch},setSelection] = useState({selected:[] as string[],batch:false});
  function select(selected:string[],batch=false){ setSelection({selected,batch}); }
  const [jump,setJump] = useState<Desk['jump']>({id:'',seq:0});
  const [source,setSource] = useState<TextNodeEntry>();
  const [excerpt,setExcerpt] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const anchor = useRef('');
  const modal = useRef<HTMLDialogElement>(null);
  const ready = !!d;
  const workspace=useRef<HTMLElement>(null);
  useEffect(() => {
    if (!canvas || !node) return;
    const controller = new AbortController();
    v1Fetch<CanvasEntry>(`/canvases/${encodeURIComponent(canvas)}`,{signal:controller.signal}).then(({data}) => {
      const entry = data.nodes.find(n => n.id === node && n.node_type === 'text');
      if (!entry) throw Error('原始笔记已不可用。');
      setSource(entry); setExcerpt(entry.markdown); show('收录');
    }).catch(e => { if (!controller.signal.aborted) setMessage(e.message); });
    return () => controller.abort();
  }, [canvas,node,setMessage]);
  useEffect(() => {
    if (dialog && ready) modal.current?.showModal();
  }, [dialog, ready]);
  function close() {
    if(dialog==='删除')requestAnimationFrame(()=>workspace.current?.focus({preventScroll:true}));
    if (dialog === '收录') window.history.replaceState(null,'','/workspace/memory');
    show(''); setId('');
  }
  if (!d) return <div className="kb-load">{message || '正在打开知识库…'}{message && <button onClick={() => location.reload()}>重试</button>}</div>;
  if (legacy) return <><div className="kb"><button onClick={() => setLegacy(false)}>← 返回知识库</button></div><WebMemories/></>;
  // Context for navigation/import only. An empty book has no saved placeholder page.
  const p:NotePage = pageBy(d) ?? {id:'',section:d.emptySection!,title:'',view:'doc'};
  const section = d.sections.find(s => s.id === p.section)!;
  const book = d.books.find(b => b.id === section.book)!;
  const view = p.view || 'doc';
  const localTitle=p.regions?.find(r=>r.id===p.activeRegion)?.title||title(p);
  const active = selected.filter(i => {
    const b = blockBy(d,i);
    return b && inside(p,b) && (b.place === p.id || (view === 'doc' && b.page === p.id));
  });
  function open(page:string, target = '') {
    if(pageBy(d!,page)?.independent)setTabs(t=>[...new Set([...t,page])]);
    change(n => {
      n.current = page;
      const dest=pageBy(n);
      if(target&&(!inside(dest,blockBy(n,target))||dest.view==='doc'&&path(dest,blockBy(n,target).region).some(r=>['子页入口','仅画布显示'].includes(r.display||''))))
        switchRegion(dest,blockBy(n,target).region||'');
      else if(!target&&dest===pageBy(n,p.id))switchRegion(dest,'');
      ancestors(n.pages,pageBy(n)).forEach(a => {a.folded = false;});
      if (target) {
        for(const r of path(dest,blockBy(n,target).region))r.folded=false;
        if (pageBy(n).filter === '局部关系') pageBy(n).focus = target;
        ancestors(n.blocks,blockBy(n,target)).forEach(a => {a.folded = false;});
        if (blockBy(n,target).display === '仅画布显示') pageBy(n).view = 'canvas';
      }
    },false);
    sidebar?.dismiss(); edit(''); select(target ? [target] : []);
    setJump(j => ({id:target,seq:j.seq+1,center:true}));
  }
  function locate(id:string) {
    const b = blockBy(d!,id);
    if (!b) return;
    open(b.place,id);
  }
  function switchView(next:NotePage['view']) {
    const previous = lastEdited.current;
    const focus = editing || active[0] || (previous.page === p.id && blockBy(d!,previous.id) ? previous.id : '');
    change(n => {
      pageBy(n).view = next;
      pageBy(n).focus = focus;
    },false);
    select(selected);
    edit('');
    setJump(j => ({id:focus,seq:j.seq+1}));
  }
  function beside(anchor:string,below:boolean) {
    const id = uid();
    change(n=>{ insertBeside(n,anchor,below).id=id; });
    select([]); edit(id);
    setJump(j=>({id,seq:j.seq+1}));
  }
  function add(props: Partial<NoteBlock> = {}) {
    const id = uid();
    change(n => { Object.assign(append(n,p.id),props,{id}); });
    edit(id); select([]);
    setJump(j => ({id,seq:j.seq+1}));
  }
  async function upload(f:File, to?:string, point?:{x:number;y:number}) {
    try {
      const asset = await uploadAsset(f,(await webAuth.csrf()).data.csrf_token);
      const text = (asset.mime_type.startsWith('image/') ? '!' : '') + '[' + asset.file_name.replace(/[\[\]\\]/g,'_') + '](' + assetDownloadUrl(asset.id) + ')';
      change(n => {
        const b = to && blockBy(n,to);
        if (b && !b.window && !point) b.text += '\n\n' + text;
        else {
          const item = append(n,(b && b.window) || p.id,text);
          if (point) Object.assign(item.canvas,point);
        }
      });
      edit('');
    } catch(e) { setMessage((e as Error).message); }
  }
  function insert(type:string, to = '') {
    if (type === '图片' || type === '文件') {
      anchor.current = to;
      if (file.current) {
        file.current.accept = type === '图片' ? 'image/*' : '';
        file.current.click();
      }
    } else if (type === '子页面' || type === '局部画布') {
      const sub = type === '子页面';
      change(n => {
        const page = addPage(n,p.section,sub ? '' : '局部画布',p.id);
        page.hidden = !sub;
        page.view = sub ? 'doc' : 'canvas';
        const win = append(n,p.id);
        win.window = page.id;
        win.display = sub ? '子页入口' : '嵌入画布';
        if (to) {
          n.blocks.pop(); n.blocks.splice(n.blocks.findIndex(b => b.id === to)+1,0,win);
        }
        if (sub) { append(n,page.id); n.current = page.id; }
      });
      edit(''); select([]);
    } else if (type === '公式' || type === '交互演示') {
      let targetId = '';
      change(n => {
        const target = to ? blockBy(n, to) : undefined;
        const reuse = target && !target.title && !target.source
          && (!target.kind || target.kind === 'text') && !target.window && !target.ref && !target.text.trim();
        const block = reuse ? target : target ? insertBeside(n,target.id,true) : append(n, p.id);
        if (!reuse) block.id = uid();
        block.text = type === '公式' ? '公式' : '交互演示';
        if (type === '公式') {
          block.kind = 'formula';
          block.formula = 'x^2';
          block.canvas.height = 128;
          block.graph.height = 84;
        } else {
          block.kind = 'demo';
          block.html = demoSeed.html;
          block.css = demoSeed.css;
          block.js = demoSeed.js;
          block.canvas.width = 360;
          block.canvas.height = 260;
          block.graph.width = 240;
          block.graph.height = 156;
        }
        n.current = p.id;
        targetId = block.id;
      });
      edit(targetId); select([]);
      setJump(j => ({id: targetId, seq:j.seq+1}));
    } else show(type);
  }
  function collectSource(shared:boolean) {
    if (!source || !canvas) return;
    const previous = d!.blocks.find(b => b.source?.content === source.content_id && b.source.shared);
    if (shared && previous) { locate(previous.id); close(); return; }
    change(n => {
      const page = addPage(n,p.section,source.title || '成长笔记');
      const b = append(n,page.id,shared ? source.markdown : '');
      b.source = {content:source.content_id,node:source.id,canvas,version:source.content_revision,shared,excerpt:shared ? '' : excerpt};
      n.current = page.id;
    });
    edit(''); select([]); close();
  }
  function region(id:string,action?:'locate'|'close') {
    change(n=>{
      const page=pageBy(n);
      const r=page.regions?.find(i=>i.id===id);
      if(action==='close'){
        if(page.activeRegion===id) switchRegion(page,'');
        if(r) r.opened=false;
      } else if(action==='locate'){
        switchRegion(page,'');
        page.view='canvas';
        for(const item of path(page,id))item.folded=false;
      } else switchRegion(page,id);
    },false);
    edit('');select([]);
    setJump(j=>({id:action==='locate'?'region:'+id:'',seq:j.seq+1}));
    if(action!=='locate')sidebar?.dismiss();
  }
  const desk: Desk = {space:q=>{prepare(q);show('空间操作');},region,d,p,change,open,locate,select,selected:active,editing,insert,beside,add,upload,jump,error:setMessage,
    edit: i => { if (i) lastEdited.current = {page:p.id,id:i}; edit(i); },
    remove: target => { setRemoval(target); show('删除'); },
    detail: i => { edit(''); setId(i); show('节点详情'); },
    menu: i => { setId(i); show('节点'); },
    link: (start,end,existing) => {setRelation({start,end,existing});show('关系');}};
  return <DeskContext.Provider value={desk}>
    <section className="kb kb-root" ref={workspace} tabIndex={-1} data-view={view} onKeyDownCapture={e=>{
      if(dialog||view!=='doc'||!canUndo||e.nativeEvent.isComposing||!(e.ctrlKey||e.metaKey)||e.shiftKey||e.key.toLowerCase()!=='z')return;
      if((e.target as HTMLElement).closest('textarea,input'))return;
      e.preventDefault();undo();select([]);
    }}>
      <Navigation show={show} rename={i => {setId(i);show('页面操作');}}/>
      <input ref={file} type="file" hidden aria-label="上传附件" onChange={e => {
        if (e.target.files?.[0]) void upload(e.target.files[0],anchor.current); e.target.value = '';
      }}/>
      <header className="kb-bar">
        <nav className="kb-crumb" aria-label="知识库路径">
          <span>{book.title}</span>
          {ancestors(d.pages,p).map(a => <span key={a.id}><ChevronRight/><button onClick={() => open(a.id)}>{title(a)}</button></span>)}
          {p.id && <><ChevronRight/><button onClick={() => { setId(p.id);show('页面操作'); }}>{p.parent ? title(p) : tabName(d,p)}</button></>}
        </nav>
        <div className="kb-views">
          {p.id && views.map(([key,name,Icon]) => <button key={key} aria-pressed={key === view} onClick={() => switchView(key)}><Icon/>{name}</button>)}
        </div>
        <div className="kb-ops">
          <button aria-label="保存知识库" title={status} onClick={() => void flush()}><Cloud/><span>{status}</span></button>
          <button aria-label="撤销" disabled={!canUndo} onClick={() => {undo();setUndoVersion(v=>v+1);select([]);edit('');}}><Undo2/></button>
          <button aria-label="导入" title="导入 Markdown" onClick={()=>show('导入')}><FileUp/></button>
          <button aria-label="历史记忆" title="历史记忆" onClick={()=>setLegacy(true)}><History/></button>
          <button disabled={!p.id} aria-label="导出" onClick={() => show('导出')}><Download/></button>
          <button disabled={!p.id} aria-label="大纲与搜索" aria-pressed={panel} onClick={() => setPanel(!panel)}><ListTree/></button>
        </div>
      </header>
      {p.id&&<SpaceBar tabs={tabs} drop={id=>{
        if(id===p.id){
          const fallback=pageBy(d,p.parent||'')||d.pages.find(i=>i.id!==id);
          if(!fallback)return;
          open(fallback.id);
        }
        setTabs(t=>t.filter(i=>i!==id));
      }}/>}
      {p.activeRegion && <div className="zr-trail"><button onClick={()=>region('')}>← 返回全局</button>
        {path(p,p.activeRegion).map(r=><button key={r.id} onClick={()=>region(r.id)}> / {r.title}</button>)}</div>}
      {view === 'canvas' && !!active.length && <Selection compare={() => show('比较')}/>}
      {message && <div role="alert" className="kb-error">{message}
        {status === '未保存' && <><button onClick={() => download('知识库草稿.json',JSON.stringify(d))}>备份草稿</button>
          <button onClick={() => {setMessage(''); void flush();}}>重新保存</button></>}
        <button aria-label="关闭提示" onClick={() => setMessage('')}><X/></button>
      </div>}
      <div className="kb-body">
        {!p.id ? <div className="kb-no-pages">
          <Shapes size={36}/><h2>知识库为空</h2>
          <p>新建画布开始记录，或导入 Markdown。</p>
          <div className="kb-wrap">
            <button className="primary" onClick={()=>change(n=>{
              const page=addPage(n,p.section);
              n.current=page.id; append(n,page.id);
            })}>创建第一张画布</button>
            <button onClick={()=>show('导入')}>导入 Markdown</button>
          </div>
        </div> : view === 'doc' ? <Document key={p.id+p.activeRegion}/> : <Board page={p} key={p.id+view+undoVersion+p.activeRegion}/>}
        {p.id && panel && <Inspector close={() => setPanel(false)}/>}
      </div>
      {view === 'doc' && batch && !!active.length && <Selection compare={() => show('比较')}/>}
      {dialog && <dialog aria-label={dialog} key={dialog} className="kb-dialog" ref={modal} onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
        <div className="kb-dialog-inner">
          <button className="kb-close" aria-label="关闭" onClick={close}><X/></button>
          {dialog==='空间操作'&&request?<SpaceDialog request={request} close={close}/>: dialog === '导入' ? <ImportNotes close={close}/> : dialog === '节点' ? <NodeMenu id={id} close={close}/>
          : dialog === '节点详情' ? <Detail id={id} close={close}/>
          : dialog === '删除' && removal ? <DeleteDialog target={removal} close={close}/>
          : dialog === '关系' ? <Relation {...relation} close={close}/> : dialog === '比较' ? <Compare/>
          : ['引用知识','嵌入已有画布'].includes(dialog) ? <Picker type={dialog} close={close}/>
          : dialog === '导出' ? <>
            <h2>导出「{localTitle}」</h2>
            <button className="primary" onClick={() => download(localTitle+'.md',exportText(d,p,localTitle,b=>inside(p,b)))}>{p.activeRegion?'当前区域':'当前页'} Markdown</button>
            <button onClick={() => download(book.title+'.json', JSON.stringify(d,null,2))}>完整知识库与布局 JSON</button>
            <small>Markdown 保留标题、正文和引用。附件链接仍需原账号访问。</small>
          </> : dialog === '收录' && source ? <>
            <h2>收录成长笔记</h2>
            <p>{source.title} · 版本 {source.content_revision}</p>
            <textarea aria-label="来源片段" rows={6} value={excerpt} onChange={e => setExcerpt(e.target.value)}/>
            <button className="primary" onClick={() => collectSource(true)}>收录整篇，共享原文</button>
            <button disabled={!excerpt || !source.markdown.includes(excerpt)} onClick={() => collectSource(false)}>保留以上片段，另写结论</button>
          </> : <Naming action={dialog} id={id} close={close}/>}
        </div>
      </dialog>}
    </section>
  </DeskContext.Provider>;
}
