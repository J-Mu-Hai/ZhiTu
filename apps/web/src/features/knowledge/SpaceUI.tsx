import {useState} from 'react';
import {useDesk} from './desk';
import {arcs,planSpace,spacePath,type SpaceRequest} from './spaces';
import {blockBy,label,pageBy,title} from './model';
import {inside} from './regions';

export function SpaceDialog({request,close}:{request:SpaceRequest;close:()=>void}) {
  const {d,change,edit,select}=useDesk();
  const {kind}=request;
  const [q,set]=useState({...request,name:kind==='canvas'?'新画布':kind==='region'?'新区域':undefined});
  const [search,find]=useState('');
  const choices=kind==='existing'?d.pages.flatMap(p=>['',...(p.regions||[]).map(r=>r.id)].map(region=>({
    page:p.id,region,text:(region?'区域':'画布')+' · '+spacePath(d,p,region)+' · '+(region||p.id).slice(-6)
  }))).filter(c=>c.text.includes(search)):[];
  let plan:ReturnType<typeof planSpace>|undefined,warning='';
  try{plan=planSpace(d,q);}catch(e){warning=(e as Error).message;}
  const result=plan;
  const area=result?.area;
  const nearby=area&&kind==='expand'?d.blocks.filter(b=>b.place===d.current&&!q.ids.includes(b.id)&&b.canvas.x<area.x+area.width+400&&b.canvas.x+b.canvas.width>area.x-400&&b.canvas.y<area.y+area.height+400&&b.canvas.y+b.canvas.height>area.y-400):[];
  const heading={region:'创建区域',canvas:'创建画布',expand:'展开为区域',convert:'转为独立画布',existing:q.copy?'复制到已有空间':'移入已有空间'};
  return <>
    <h2>{heading[kind]}</h2>
    {q.name!==undefined&&<>
      <input aria-label="空间名称" maxLength={200} value={q.name} onChange={e=>set({...q,name:e.target.value})}/>
      <div className="kb-wrap">{['融合原节点','独立复制'].map((mode,i)=>
        <button key={mode} aria-pressed={!!q.copy===!!i} onClick={()=>set({...q,copy:!!i})}>{mode}</button>)}</div>
    </>}
    {kind==='existing'&&<>
      <input placeholder="搜索空间路径" value={search} onChange={e=>{find(e.target.value);set({...q,page:'',region:''});}}/>
      <div className="kb-list">{choices.map(c=><button key={c.page+'/'+c.region} aria-pressed={c.page===q.page&&c.region===q.region}
        onClick={()=>set({...q,page:c.page,region:c.region})}>{c.text}</button>)}</div>
    </>}
    <small>{q.copy?'副本独立编辑，仅复制内部连线，外部引用转为快照。':'保留节点身份和真实连线。'}</small>
    {warning&&<p role="alert">{warning}</p>}
    {result&&<>
      <strong>{result.stats.nodes} 个节点 · 内部连线 {result.stats.internal} · 跨边界连线 {result.stats.cross}</strong>
      {kind==='expand'&&area&&<>
        <svg height="138" width="100%" aria-label="展开位置预览" viewBox={[area.x-400,area.y-400,area.width+800,area.height+800].join(' ')}>
          {nearby.map(b=><rect key={b.id} {...b.canvas} fill="#d4cde8" rx="12"><title>{label(d,b)}</title></rect>)}
          <rect {...area} fill="#8a60d844" stroke={result.conflicts.length?'#be4058':'#7950c0'} strokeWidth="8" rx="16"/>
        </svg>
        <span>展开范围 {Math.ceil(result.area.width)} × {Math.ceil(result.area.height)}，可调整左上角位置</span>
        <div className="kb-wrap">{(['x','y'] as const).map(k=><label key={k}>{k.toUpperCase()}
          <input type="number" value={Number.isNaN(q[k])?"":q[k]??Math.round(result.area[k])} onChange={e=>set({...q,[k]:e.target.valueAsNumber})}/></label>)}</div>
        <small>{result.conflicts.length?'可能重叠：'+result.conflicts.join('、'):'落点无节点冲突'}</small>
      </>}
      {result.before.join('\n')!==result.after.join('\n')&&<div className="zs-order">
        <b>父文档顺序将变化，非连续选区可能合并</b>
        <p>当前　{result.before.join(' → ')}</p><p>确认后　{result.after.join(' → ')}</p>
      </div>}
    </>}
    <div className="kb-wrap"><button onClick={close}>取消</button>
      <button className="primary" disabled={!result} onClick={()=>{
        if(!result)return;
        change(n=>{Object.assign(n,result.next);});
        edit('');select([]);close();
      }}>确认{heading[kind]}</button></div>
  </>;
}

export function MiniWindow({id}:{id:string}){
  const {d}=useDesk();
  const members=d.blocks.filter(b=>b.place===id);
  const cards=members.slice(0,40);
  const x=Math.min(...cards.map(b=>b.canvas.x)),y=Math.min(...cards.map(b=>b.canvas.y));
  const width=Math.max(...cards.map(b=>b.canvas.x+b.canvas.width))-x;
  const height=Math.max(...cards.map(b=>b.canvas.y+b.canvas.height))-y;
  const points=new Map(cards.map(({id,canvas:b})=>[id,{x:b.x+b.width/2,y:b.y+b.height/2}]));
  return <div className="zs-mini"><small>{members.length} 个节点</small>
    {!!cards.length&&<svg viewBox={[x,y,width,height].join(' ')} aria-label="结构缩略图">
      {arcs(d).map(e=>{
        const a=points.get(e.start),b=points.get(e.end);
        return a&&b&&<line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8460ce" strokeWidth="6" strokeDasharray={e.logical?'12 8':undefined}/>;
      })}
      {cards.map(b=><rect key={b.id} {...b.canvas} rx="16" fill={b.window?'#bea7fa':'#eae3fc'} stroke="#9676db" strokeWidth="4"/>)}
    </svg>}
  </div>;
}

export function SpaceBar({back,tabs,drop}:{back?:()=>void;tabs:string[];drop:(id:string)=>void}){
  const {p,d,open,locate}=useDesk();
  const local=new Set(d.blocks.filter(b=>b.place===p.id&&inside(p,b)).map(b=>b.id));
  const external=arcs(d).filter(e=>local.has(e.start)!==local.has(e.end));
  const pages=d.pages.filter(i=>i.independent&&(tabs.includes(i.id)||i===p));
  if(!external.length&&!pages.length&&!back)return null;
  return <div className="zr-trail">
    {back&&<button onClick={back}>← 返回原视野</button>}
    {!!external.length&&<select aria-label="外部关联" value="" onChange={e=>locate(e.target.value)}>
      <option value="">外部关联 · {external.length}</option>
      {external.map(e=>{
        const outgoing=local.has(e.start);
        const other=blockBy(d,outgoing?e.end:e.start);
        return <option key={e.id} value={other.id}>{label(d,blockBy(d,outgoing?e.start:e.end))} {outgoing?'→':'←'} {e.label} · {spacePath(d,pageBy(d,other.place),other.region)} / {label(d,other)}</option>;
      })}
    </select>}
    {pages.map(i=><span key={i.id}><button aria-pressed={p===i} onClick={()=>open(i.id)}>{title(i)}</button>
      <button aria-label={'关闭画布视野 '+title(i)} onClick={()=>drop(i.id)}>×</button></span>)}
  </div>;
}
