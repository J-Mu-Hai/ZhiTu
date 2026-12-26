import { useState } from 'react';
import { Maximize2, Minimize2, Pencil } from 'lucide-react';
import { useDesk } from './desk';
import { blockBy, original, pageBy, title } from './model';
import { BlockBody } from './Editor';

export function Detail({id,close}:{id:string;close:()=>void}) {
  const {d,edit,select,locate} = useDesk();
  const [full,setFull] = useState(false);
  const b = blockBy(d,id);
  if (!b) return null;
  const item = original(d,b);
  return <section className="kb-detail" data-full={full}>
    <header>
      <span>{title(pageBy(d,item.page))} · 节点详情</span>
      <button onClick={()=>setFull(!full)} aria-label={full?'退出全屏':'全屏阅读'}>
        {full?<Minimize2/>:<Maximize2/>}
      </button>
      <button className="primary" onClick={()=>{
        close();
        if (b.ref) locate(b.ref);
        else { select([id]); edit(id); }
      }}><Pencil/>{b.ref?'定位原文':'编辑节点'}</button>
    </header>
    <div className="kb-detail-scroll" tabIndex={0}>
      <article>
        <BlockBody b={item}/>
        {item.source?.excerpt && <blockquote>{item.source.excerpt}</blockquote>}
      </article>
    </div>
  </section>;
}
