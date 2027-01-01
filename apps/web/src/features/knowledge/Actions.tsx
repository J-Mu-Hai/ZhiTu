import {branch} from './editing';
import {inside} from './regions';
import {setText} from './editing';
import {checkEntrance,spacePath} from './spaces';
import {CreateRegion} from './RegionTools';
import { useState } from 'react';
import type { Library, NoteBlock } from '@/lib/v1-types';
import { useDesk } from './desk';
import { detachParent, ancestors, append, blockBy, checkOrder, collect, connect, documentBlocks, label, ordered, pageBy, release, uid } from './model';
import { Render } from './Editor';
import { NodeColors } from '@/components/NodeColors';

type Close = {close: () => void};

function BlockColors({ id, close, label }: Close & {id: string; label?: string}) {
  const {d, change} = useDesk();
  const block = blockBy(d, id);
  return <NodeColors value={block.color} label={label} onChange={color => {
    if (color !== (block.color ?? null)) change(n => { blockBy(n, id).color = color; });
    close();
  }}/>;
}

export function Relation({ start, end, existing, close }: Close & {start: string; end?: string; existing?: string}) {
  const { d, change, p,selected } = useDesk();
  const [search,setSearch]=useState('');
  const batch=selected.includes(start)&&selected.length>1&&!selected.includes(end||'');
  const [multiple,setMultiple]=useState(false);
  const [target, setTarget] = useState(end || '');
  const before = d.links.find(l => l.id === existing);
  const primary = existing?.startsWith('parent-');
  const initial = primary ? 'child' : before?.logical ? 'logic' : 'next';
  const [kind,setKind] = useState(initial);
  const [name, setName] = useState(before?.label || (primary && end ? blockBy(d,end).parentLabel || '包含' : '关联'));
  const [preview, setPreview] = useState<Library>();
  const [error, setError] = useState('');
  const restructuring = existing ? initial!==kind || target!==end : kind==='child';
  function prepare(remove: boolean) {
    const next = structuredClone(d);
    if (existing && end && !remove && !restructuring) {
      const caption=name.trim();
      if (!/^\S{1,10}$/u.test(caption)) { setError('关系名限 1 至 10 个非空白字符。'); return; }
      change(n=>{
        if (primary) blockBy(n,end).parentLabel=caption;
        else n.links.find(l=>l.id===existing)!.label=caption;
      });
      close();
      return;
    }
    if (primary && end) { detachParent(next,blockBy(next,end)); }
    if (existing) next.links = next.links.filter(l => l.id !== existing);
    try {
      if (!remove) connect(next, start, target, name.trim(),kind!=='child',kind==='logic');
      if (restructuring && !remove) setPreview(next);
      else { change(n => Object.assign(n, next)); close(); }
    } catch (e) { setError((e as Error).message); }
  }
  if (!existing && end) {
    function quick(mode:'next'|'child'|'logic') {
      const next = structuredClone(d);
      try {
        for(const from of multiple&&batch?selected:[start])connect(next,from,target,mode==='logic'?'关联':mode==='next'?'递进':'包含',mode!=='child',mode==='logic');
        change(n=>Object.assign(n,next));
        close();
      } catch(e) { setError((e as Error).message); }
    }
    return <>
      <h2>连接节点</h2>
      <p>{label(d,blockBy(d,start))} → {label(d,blockBy(d,end))}</p>
      {batch&&<label><input type="checkbox" checked={multiple} onChange={e=>setMultiple(e.target.checked)}/>将所选 {selected.length} 个节点连向此目标</label>}
      <small>实线主干 · 参与文章排列</small>
      <button className="primary" onClick={()=>quick('next')}>有向 → 递进</button>
      <button disabled={multiple} title={multiple?'每个子节点只有一个主父级':undefined} onClick={()=>quick('child')}>无向 ─ 下一级</button>
      <button onClick={()=>quick('logic')}>虚线 · 逻辑关联</button>
      <small>虚线只在画布中表示关联，不改变目录和阅读顺序。</small>
      <BlockColors id={end} label="目标节点颜色" close={close}/>
      {error && <p role="alert">{error}</p>}
      <button onClick={close}>取消</button>
    </>;
  }
  return <>
    <h2>{existing ? '编辑关系' : '建立关系'}</h2>
    <span>从「{label(d, blockBy(d, start))}」指向</span>
    <input placeholder="搜索路径或节点" value={search} onChange={e=>setSearch(e.target.value)}/>
    <select aria-label="关系目标" value={target} onChange={e => { setTarget(e.target.value); setPreview(undefined); }}>
      <option value="">请选择节点</option>
      {d.blocks.filter(b => b.id !== start && (b.id===target||(spacePath(d,pageBy(d,b.place),b.region)+label(d,b)).includes(search))).map(b => <option key={b.id} value={b.id}>{spacePath(d,pageBy(d,b.place),b.region)} / {label(d,b)}</option>)}
    </select>
    <input aria-label="关系名称" value={name} maxLength={10} onChange={e => { setName(e.target.value); setPreview(undefined); setError(''); }}/>
    <div className="kb-wrap">
      <button aria-pressed={kind==='next'} onClick={()=>{setKind('next');setPreview(undefined);}}>有向 → 递进</button>
      <button aria-pressed={kind==='child'} onClick={()=>{setKind('child');setPreview(undefined);}}>无向 ─ 下一级</button>
      <button aria-pressed={kind==='logic'} onClick={()=>{setKind('logic');setPreview(undefined);}}>虚线 · 逻辑关联</button>
      <small>实线组织文章，虚线只表示关联。改名不改变线型。</small>
    </div>
    {error && <p role="alert">{error}</p>}
    {preview ? <>
      <strong>调整后的阅读顺序</strong>
      <div className="kb-list">{ordered(documentBlocks(preview, p.id)).map(b =>
        <div key={b.id} style={{paddingLeft:ancestors(preview.blocks, b).length * 18}}>{label(preview,b)}</div>)}</div>
      <button className="primary" onClick={() => { change(n => Object.assign(n, preview)); close(); }}>确认调整</button>
    </> : <div className="kb-wrap">
      {before&&!before.logical&&<button onClick={()=>{
        change(n=>{
          const edge=n.links.find(l=>l.id===before.id)!;
          [edge.start,edge.end]=[edge.end,edge.start];
        });close();
      }}>反转连线</button>}
      {existing && <button onClick={() => prepare(true)}>移除关系</button>}
      <button className="primary" disabled={!target || !name.trim()} onClick={() => prepare(false)}>
        {restructuring ? '预览调整' : '保存关系'}
      </button>
    </div>}
  </>;
}

export function NodeMenu({ id, close }: Close & {id: string}) {
  const {d, p, change, edit, open, select, link, locate, remove, space, detail} = useDesk();
  const b = blockBy(d, id);
  if (!b) return null;
  const child = b.window && pageBy(d, b.window);
  const update = (props: Partial<NoteBlock>) => change(n => Object.assign(blockBy(n,id), props));
  return <>
    <h2>{label(d,b)}</h2>
    <BlockColors id={id} close={close}/>
    <div className="kb-wrap">
      <button onClick={() => { close(); if (child) open(child.id); else if (b.ref) locate(b.ref); else { select([id]); edit(id); } }}>
        {child ? '进入空间' : b.ref ? '定位原文' : b.kind === 'formula' ? '编辑公式' : b.kind === 'demo' ? '编辑演示' : '原位编辑'}</button>
      {p.view !== 'doc' && !child && <button onClick={()=>detail(id)}>查看详情</button>}
      <button onClick={() => link(id)}>建立关系</button>
      {!b.window && !b.ref && <button onClick={() => change(n=>{const item=blockBy(n,id);setText(n,item,b.heading?b.text.replace(/^#+\s+/,''):'## '+b.text,!!b.heading);})}>
        {b.heading ? '转为正文' : '设为知识节点'}</button>}
      {!child && <button onClick={() => { change(n => collect(n, [id], true)); close(); }}>提为子页</button>}
    </div>
    <label>文档展示 <select value={b.display || '子页入口'} onChange={e => update({display:e.target.value as NoteBlock['display']})}>
      {(child ? ['展开为章节','只展开内容','嵌入画布','子页入口','仅画布显示'] : ['子页入口','仅画布显示']).map(s =>
        <option key={s} value={s}>{!child && s === '子页入口' ? '显示正文' : s}</option>)}
    </select></label>
    <label>字号 {b.font || 16} px <input type="range" min={12} max={32} value={b.font || 16} onChange={e => update({font:Number(e.target.value)})}/></label>
    {child && <>
      <input aria-label="子画布名称" value={child.title} onChange={e => change(n => { pageBy(n, child.id).title = e.target.value; })}/>
      <div className="kb-wrap">
        <button onClick={() => change(n => { pageBy(n,child.id).hidden = !child.hidden; })}>{child.hidden ? '加入目录' : '从目录移除'}</button>
        <button onClick={()=>space({kind:'expand',ids:[id]})}>展开为区域</button>
        <button className="kb-alert" onClick={()=>remove({page:child.id})}>删除画布及内容</button>
        {!child.independent && <button onClick={() => { change(n => release(n, blockBy(n,id))); select([]); close(); }}>解散子画布</button>}
      </div>
    </>}
    {b.parent && <button onClick={() => link(b.parent!, id, 'parent-' + id)}>修改主父级关系</button>}
    {b.source?.shared && <button onClick={() => update({source:{...b.source!,shared:false}})}>改为独立副本</button>}
    <button className="kb-alert" onClick={() => remove({ids:[id]})}>{b.window ? '移除窗口' : b.ref ? '移除引用' : '删除节点'}</button>

  </>;
}

export function Selection({ compare }: {compare: () => void}) {
  const {d,p,selected,select,change,link,menu,remove,detail,edit} = useDesk();
  const items = d.blocks.filter(b => selected.includes(b.id));
  if (!items.length) return null;
  const first = items[0];
  const grouped = first.group && items.every(b => b.group === first.group);
  function setGroup(group: string, compact: boolean) {
    change(n => {
      for (const b of n.blocks) {
        if (selected.includes(b.id) || (grouped && b.group === first.group)) Object.assign(b,{group,compact});
      }
    });
  }
  return <div className="kb-selection">
    <button onClick={() => select([])}>× 已选 {items.length}</button>
    <CreateRegion/>
    {p.view==='canvas'&&<button onClick={()=>select(branch(d,d.blocks.filter(b=>b.place===p.id&&inside(p,b)),selected))}>选中分支</button>}
    {items.length===1&&<select aria-label="节点连线" value="" onChange={e=>{
      const id=e.target.value;
      const edge=d.links.find(l=>l.id===id);
      if(edge)link(edge.start,edge.end,edge.id);
      else if(id.startsWith('parent-')){
        const child=blockBy(d,id.slice(7));
        link(child.parent!,child.id,id);
      }
    }}>
      <option value="">查看连线</option>
      {d.blocks.filter(b=>b.parent&&(b.parent===first.id||b===first)).map(b=>
        <option key={b.id} value={'parent-'+b.id}>{b===first?'←':'→'} {b.parentLabel||'包含'} · {label(d,b===first?blockBy(d,b.parent!):b)}</option>)}
      {d.links.filter(l=>l.start===first.id||l.end===first.id).map(l=>
        <option key={l.id} value={l.id}>{l.start===first.id?'→':'←'} {l.label} · {label(d,blockBy(d,l.start===first.id?l.end:l.start))}</option>)}
    </select>}
    <button className="kb-alert" onClick={() => remove({ids:selected})}>{items.length === 1 && first.window ? '移除窗口' : items.length === 1 && first.ref ? '移除引用' : '删除所选'}</button>
    {items.length === 1 && !first.window && !first.ref && <button onClick={()=>edit(first.id)}>直接编辑</button>}
    {p.view !== 'doc' && items.length === 1 && !first.window && <button onClick={()=>detail(first.id)}>查看详情</button>}
    {items.length === 1 && <button onClick={() => menu(first.id)}>节点设置</button>}
    {items.length <= 2 && <button onClick={() => link(first.id, items[1]?.id)}>连线</button>}
    {items.length > 1 && <button onClick={compare}>摊开比较</button>}
    {items.length > 1 && !grouped && <button onClick={() => setGroup(uid(),false)}>临时组合</button>}
    {grouped && <>
      <button onClick={() => setGroup(first.group!, !first.compact)}>{first.compact ? '展开组合' : '折叠组合'}</button>
      <button onClick={() => setGroup('',false)}>解组</button>
    </>}

    {p.view === 'doc' && <button onClick={() => { change(n => collect(n,selected,true)); select([]); }}>提为子页</button>}
  </div>;
}

export function Compare() {
  const {d,selected} = useDesk();
  return <><h2>摊开比较</h2><div className="kb-compare">{ordered(d.blocks).filter(b => selected.includes(b.id)).map(b =>
    <div key={b.id}><Render text={blockBy(d,b.ref || b.id).text || label(d,b)}/></div>)}</div></>;
}

export function Picker({ type, close }: Close & { type: string }) {
  const {d,p,change} = useDesk();
  const [query,setQuery] = useState('');
  const [warning,warn]=useState('');
  const windows = type === '嵌入已有画布';
  return <>
    <h2>{type}</h2>{warning&&<p role="alert">{warning}</p>}{!windows&&<small>引用共享原文，独立复制不共享编辑。</small>}
    <input placeholder="搜索全部页面" value={query} onChange={e => setQuery(e.target.value)}/>
    <div className="kb-list">{(windows ? d.pages : d.blocks.filter(b => !b.ref && !b.window)).map(item => {
      const text = 'text' in item ? spacePath(d,pageBy(d,item.place),item.region) + ' / ' + label(d,item) : spacePath(d,item);
      if (!text.includes(query)) return null;
      return <button key={item.id} onClick={() => {
        if(windows)try{checkEntrance(d,p.id,item.id);}catch(e){warn((e as Error).message);return;}
        change(n => {
          const b = append(n,p.id);
          if (windows) { b.window = item.id; b.display = '嵌入画布'; }
          else b.ref = item.id;
          checkOrder(n);
        }); close();
      }}>{text}</button>;
    })}</div>
  </>;
}
