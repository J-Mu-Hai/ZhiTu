import { useState } from 'react';
import { useDesk } from './desk';
import { applyRemoval, planRemoval, type Removal } from './deletion';
import { label, pageBy, tabName, title } from './model';

export function DeleteDialog({target,close}:{target:Removal;close:()=>void}) {
  const {d,change,edit,select} = useDesk();
  const [cascade,setCascade] = useState(false);
  const page = 'page' in target && pageBy(d,target.page);
  const {pages,removed,links,returning,lifted} = planRemoval(d,target,cascade);
  const windows = removed.filter(b => b.window).length;
  const refs = removed.filter(b => b.ref).length;
  const count = removed.length - windows - refs;
  const name = page ? (page.parent ? title(page) : tabName(d,page)) : removed.length === 1 ? label(d,removed[0]) : '所选内容';
  const last = page && !d.pages.some(p=>!pages.has(p.id) &&
    d.sections.find(s=>s.id===p.section)?.book===d.sections.find(s=>s.id===page.section)?.book);
  const onlyEntrance = !page && count === 0;
  return <>
    <h2>{onlyEntrance ? '移除' : '删除'}「{name}」？</h2>
    {'section' in target&&target.section&&target.section.length>1&&<label>
      <input type="checkbox" checked={cascade} onChange={e=>setCascade(e.target.checked)}/>
      删除整个章节（含下级共 {target.section.length} 个节点）
    </label>}
    {page && d.pages.some(p => p.parent === page.id) && <label>
      <input type="checkbox" checked={cascade} onChange={e => setCascade(e.target.checked)}/>
      同时删除下级页面和子画布
    </label>}
    {page && <p>将删除 {pages.size} 个页面及对应画布。{!cascade && '下级页面会保留并上移一级。'}</p>}
    {last && <small>这是本库最后一张画布，删除后知识库将为空，可以撤销或重新导入。</small>}
    <p>将移除 {count} 个内容节点、{windows} 个窗口或入口、{refs} 个引用和 {links.length} 条连线。</p>
    {(removed.length > 1 || page) && <div className="kb-list">
      {[...pages].map(id => <div key={id}>页面 · {title(pageBy(d,id))}</div>)}
      {removed.map(b => <div key={b.id}>{title(pageBy(d,b.place))} / {b.window ? '窗口' : b.ref ? '引用' : '节点'} · {label(d,b)}</div>)}
    </div>}
    {onlyEntrance && <p>保留原件。移除最后一个窗口后，可从目录打开原画布。</p>}
    {!!returning.length && <p>{returning.length} 个来自其他页面的节点将回到所属画布。</p>}
    {!!lifted.length && <p>保留 {lifted.length} 个直属子节点，并调整其上级。</p>}
    <small>成长笔记原文和附件会保留。关闭或刷新前可用顶部的撤销按钮恢复。</small>
    <div className="kb-wrap">
      <button autoFocus onClick={close}>取消</button>
      <button className="kb-danger" onClick={() => {
        change(n => applyRemoval(n,target,cascade)); edit(''); select([]); close();
      }}>{onlyEntrance ? '确认移除' : '确认删除'}</button>
    </div>
  </>;
}
