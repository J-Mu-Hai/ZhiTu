import {PaperText} from './PaperText';
import { useState } from 'react';
import { Maximize2, Minimize2, Pencil } from 'lucide-react';
import { DeskContext, useDesk } from './desk';
import { blockBy, original, pageBy, title } from './model';
import { BlockBody, Editor } from './Editor';

export function Detail({id,close}:{id:string;close:()=>void}) {
  const desk = useDesk();
  const {d,locate} = desk;
  const [focused,focus]=useState('');
  const [writing,setWriting] = useState(false);
  const [full,setFull] = useState(false);
  const b = blockBy(d,id);
  if (!b) return null;
  const item = original(d,b);
  const text=!item.kind||item.kind==='text';
  return <section className="kb-detail" data-full={full}>
    <header>
      <span>{title(pageBy(d,item.place))} · 节点详情</span>
      <button onClick={()=>setFull(!full)} aria-label={full?'退出全屏':'全屏阅读'}>
        {full?<Minimize2/>:<Maximize2/>}
      </button>
      {(!text||b.ref)&&<button className="primary" onClick={()=>{
        if (b.ref) { close(); locate(b.ref); }
        else setWriting(!writing);
      }}><Pencil/>{b.ref?'定位原文':writing?'完成编辑':'编辑节点'}</button>}
    </header>
    <div className="kb-detail-scroll" tabIndex={0}>
      <article>
        {!b.ref&&(text||writing)?<DeskContext.Provider value={{...desk,editing:focused,edit:i=>{focus(i);if(!text&&!i)setWriting(false);},
          insert:(type,anchor)=>{close();desk.insert(type,anchor);}}}>
          {text?<PaperText b={item} level={2} large/>:<Editor b={item} large/>}
        </DeskContext.Provider>:<BlockBody b={item}/>}
        {item.source?.excerpt && <blockquote>{item.source.excerpt}</blockquote>}
      </article>
    </div>
  </section>;
}
