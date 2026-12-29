import {TabTitle} from './TabTitle';
import type {Region,NoteBlock,NotePage} from '@/lib/v1-types';
import {useDesk} from './desk';
import {pageBy} from './model';
import {bounds,path,switchRegion} from './regions';
import {useReactFlow,ViewportPortal} from '@xyflow/react';

export function CreateRegion() {
  const {p,selected,change,select,d,space}=useDesk();
  const members=d.blocks.filter(b=>selected.includes(b.id));
  if (!members.length||members.some(b=>b.place!==p.id)) return null;
  const parent=members[0].region||'';
  return <>
    <button onClick={()=>space({kind:'region',ids:selected})}>创建区域</button>
    <button onClick={()=>space({kind:'canvas',ids:selected})}>创建画布</button>
    <button onClick={()=>space({kind:'existing',ids:selected})}>移入已有…</button>
    <button onClick={()=>space({kind:'existing',ids:selected,copy:true})}>复制到已有…</button>
    {parent && <button onClick={()=>{change(n=>{
      for(const b of n.blocks) if(selected.includes(b.id)) b.region=path(p,b.region).at(-1)?.parent||'';
    });select([]);}}>移出区域</button>}
  </>;
}
export function RegionTree(){
  const {p,region}=useDesk();
  function branch(parent:string,depth:number):React.ReactNode {
    return p.regions?.filter(r=>(r.parent||'')===parent).map(r=><div key={r.id}>
      <button className="zr-tree" style={{paddingLeft:8+depth*12}} aria-pressed={r.id===p.activeRegion}
        onClick={()=>region(r.id,'locate')} onDoubleClick={()=>region(r.id)}>▱ {r.title}</button>
      <button aria-label={'聚焦 '+r.title} onClick={()=>region(r.id)}>↗</button>
      {branch(r.id,depth+1)}
    </div>);
  }
  return <>{branch('',0)}</>;
}
export function RegionTabs(){
  const {p,region}=useDesk();
  return <>{p.regions?.filter(r=>r.opened!==false).map(r=><div key={r.id} className="kb-tab" data-open={p.activeRegion===r.id}>
    <TabTitle region id={r.id} name={'▱ '+r.title} active={p.activeRegion===r.id} open={()=>region(r.id)}/>
    <button className="kb-tab-close" aria-label={'关闭视野 '+r.title} onClick={()=>region(r.id,'close')}>×</button>
  </div>)}</>;
}
export const colors={紫:'#8057ce',蓝:'#327cb2',绿:'#238570',橙:'#c17738'};
export function RegionFrames({page,blocks,positions,move,zoom,hidden}:{
  page:NotePage;blocks:NoteBlock[];positions:Map<string,{x:number;y:number}>;
  move:(v:Map<string,{x:number;y:number}>)=>void;zoom:number;hidden:Set<string>
}) {
  const {space,change,region,select}=useDesk();
  const flow=useReactFlow();
  return <ViewportPortal>{page.regions?.map(r=>{
    if(hidden.has(r.id)||r.id===page.activeRegion||(page.activeRegion&&!path(page,r.id).some(i=>i.id===page.activeRegion))) return null;
    const box=bounds(page,r,blocks,positions);
    if(!box) return null;
    function update(fn:(i:Region)=>void){
      change(n=>fn(pageBy(n).regions!.find(i=>i.id===r.id)!));
    }
    function drag(e:React.PointerEvent<HTMLButtonElement>) {
      if(e.button!==0) return;
      e.stopPropagation();
      const el=e.currentTarget;
      el.setPointerCapture(e.pointerId);
      const coords=(ev:PointerEvent)=>new Map(box!.members.map(b=>[b.id,{x:b.canvas.x+(ev.clientX-e.clientX)/zoom,y:b.canvas.y+(ev.clientY-e.clientY)/zoom}]));
      el.onpointermove=ev=>move(coords(ev));
      el.onpointerup=ev=>{
        const result=coords(ev);
        if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>2)
          change(n=>{for(const b of n.blocks) if(result.has(b.id)) Object.assign(b.canvas,result.get(b.id));});
        clear();
      };
      function clear(){move(new Map());el.onpointermove=el.onpointerup=el.onlostpointercapture=null;}
      el.onlostpointercapture=clear;
    }
    const scale=Math.max(1,Math.min(.95/zoom,box.width/220));
    return <div className="zr-frame" key={r.id} style={{left:box.x,top:box.y,width:box.width,height:box.height,color:colors[r.color||'紫']}}>
      <div className="zr-head nodrag nopan" style={{transformOrigin:'left top',transform:'scale('+scale+')',width:(box.width-20)/scale}}>
        <button title="拖动移动区域，双击聚焦" onPointerDown={drag} onDoubleClick={()=>region(r.id)}>{r.title} · {box.members.length}</button>
        <button title="聚焦" onClick={()=>region(r.id)}>↗</button>
        <button title="折叠区域" onClick={()=>update(i=>{i.folded=true;})}>−</button>
        <details><summary>•••</summary><div>
          <button onClick={()=>space({kind:'convert',region:r.id,ids:[]})}>转为独立画布</button>
          <select aria-label="父文档展示" value={r.display||'原位显示'} onChange={e=>update(i=>{i.display=e.target.value as Region['display'];})}>
            {['原位显示','展开为章节','只展开内容','子页入口','仅画布显示'].map(t=><option key={t}>{t}</option>)}
          </select>
          <button onClick={()=>{const name=prompt('区域名称',r.title)?.trim();if(name)update(i=>{i.title=name;});}}>重命名</button>
          <button onClick={()=>{select(box.members.map(b=>b.id));void flow.fitBounds(box,{padding:.15});}}>选中全部</button>
          <button onClick={()=>update(i=>{i.padding=Math.min(2000,(i.padding||32)+24);})}>扩大范围</button>
          <button onClick={()=>update(i=>{i.padding=Math.max(16,(i.padding||32)-24);})}>缩小范围</button>
          {Object.keys(colors).map(c=><button key={c} onClick={()=>update(i=>{i.color=c as Region['color'];})}>{c}色</button>)}
          <button onClick={()=>change(n=>{
            const p=pageBy(n);
            if(p.activeRegion===r.id) switchRegion(p,'');
            p.regions=p.regions!.filter(i=>i.id!==r.id);
            for(const i of p.regions) if(i.parent===r.id)i.parent=r.parent||'';
            for(const b of n.blocks) if(b.place===p.id&&b.region===r.id)b.region=r.parent||'';
          })}>解散并保留节点</button>
        </div></details>
      </div>
    </div>;
  })}</ViewportPortal>;
}
