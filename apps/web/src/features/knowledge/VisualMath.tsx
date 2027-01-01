import { useEffect, useRef, useState } from 'react';
import type { MathfieldElement } from 'mathlive';
import 'mathlive/fonts.css';
import { Formula, stripMathDelimiters } from './formula';
import { useDesk } from './desk';
import { blockBy } from './model';
import type { NoteBlock } from '@/lib/v1-types';

export function VisualMath({initial,write,close}:{initial:string;write:(latex:string)=>void;close:()=>void}){
  const host=useRef<HTMLDivElement>(null);
  const field=useRef<MathfieldElement|null>(null);
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const [start]=useState(()=>stripMathDelimiters(initial));
  useEffect(()=>{
    let disposed=false;
    import('mathlive').then(({MathfieldElement})=>{
      if(disposed||!host.current)return;
      MathfieldElement.fontsDirectory=null;
      MathfieldElement.soundsDirectory=null;
      const editor=new MathfieldElement();
      editor.setAttribute('aria-label','可视公式');
      editor.mathVirtualKeyboardPolicy='manual';
      editor.setValue(start,{silenceNotifications:true});
      host.current.append(editor);
      field.current=editor;
      setReady(true);
      editor.focus();
    }).catch(()=>{if(!disposed)setFailed(true);});
    return ()=>{disposed=true;field.current?.remove();field.current=null;};
  },[start]);
  return <div className="zt-math-editor nodrag nowheel nopan" onKeyDown={e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close();}
  }}>
    {!ready&&<Formula latex={start} compact/>}
    {failed&&<span role="alert">公式编辑器加载失败，请重新打开。</span>}
    <div ref={host} onInput={()=>{if(field.current)write(field.current.value);}}/>
    <div className="kb-formula-tools">
      {Object.entries({'分数':'\\frac{#0}{#?}','根号':'\\sqrt{#0}','上标':'^{#?}','下标':'_{#?}','求和':'\\sum_{#?}^{#?}'}).map(([label,latex])=>
        <button key={label} type="button" disabled={!ready} onMouseDown={e=>e.preventDefault()}
          onClick={()=>field.current?.insert(latex,{focus:true})}>{label}</button>)}
      <button type="button" onClick={close}>完成</button>
    </div>
  </div>;
}

export function CanvasFormula({b}:{b:NoteBlock}){
  const {change,edit}=useDesk();
  return <VisualMath initial={b.formula||''} close={()=>edit('')}
    write={value=>change(n=>{blockBy(n,b.id).formula=value;})}/>;
}
