import 'katex/dist/katex.min.css';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { useDesk } from './desk';
import { blockBy } from './model';
import { setText } from './editing';
import { Formula, FormulaEditor, normalizeMath } from './formula';
import { Demo, DemoEditor } from './Demo';
import { VisualText, RichTitle } from './VisualText';
import { CanvasFormula } from './VisualMath';
import { markdown } from './renderMarkdown';
export { markdown } from './renderMarkdown';

export const templates: Record<string, string> = {
  '文字': '', '标题': '## ', '列表': '- ', '表格': '| 列一 | 列二 |\n| --- | --- |\n|   |   |\n',
  '代码': '```\n\n```\n', '引用': '> ',
};
export const commands = ['文字', '标题', '列表', '表格', '公式', '代码', '引用', '交互演示',
  '图片', '文件', '引用知识', '子页面', '局部画布', '嵌入已有画布'];

export const Render = memo(function Render({ text }: {text: string}) {
  return <div className="kb-markdown" dangerouslySetInnerHTML={{__html: markdown.render(normalizeMath(text))}}/>;
});

export function BlockBody({ b, text }: { b: NoteBlock; text?: string }) {
  if (b.kind === 'formula') return <Formula latex={b.formula || ''}/>;
  if (b.kind === 'demo') return <Demo title={b.text} html={b.html || ''} css={b.css || ''} js={b.js || ''}/>;
  const body = text ?? b.text;
  if (b.title !== undefined) return <div className="kb-text-card">
    {b.title.trim() && <RichTitle text={b.title}/>}
    {body && <Render text={body}/>}
  </div>;
  return <Render text={body}/>;
}

export function Editor({ b, compact = false }: { b: NoteBlock; compact?: boolean; large?:boolean }) {
  if (b.kind === 'formula') return compact ? <CanvasFormula b={b}/> : <FormulaEditor b={b}/>;
  if (b.kind === 'demo') return <DemoEditor b={b}/>;
  return <TextEditor b={b}/>;
}

function TextEditor({b}:{b:NoteBlock}){
  const {d,change,edit,upload,insert}=useDesk();
  const live=blockBy(d,b.id)??b;
  const root=useRef<HTMLDivElement>(null);
  const [opened,setOpened]=useState(!!live.text);
  const [slash,setSlash]=useState(false);
  const bodyOpen=live.title===undefined||!!live.text||opened;
  const focusBody=()=>root.current?.querySelector<HTMLElement>('.kb-paper-text')?.focus();
  useLayoutEffect(()=>{
    if(!bodyOpen)root.current?.querySelector<HTMLElement>('.kb-node-title')?.focus();
    else focusBody();
  },[bodyOpen]);
  useLayoutEffect(()=>{
    if(!live.autoSize||!root.current)return;
    const title=root.current.querySelector<HTMLElement>('.kb-node-title');
    const body=root.current.querySelector<HTMLElement>('.kb-paper-text');
    const ctx=document.createElement('canvas').getContext('2d');
    if(!ctx||!title)return;
    const style=getComputedStyle(title);
    ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    const width=Math.min(430,Math.max(bodyOpen?220:134,Math.ceil(ctx.measureText(title.innerText).width)+48));
    const height=Math.min(620,Math.max(60,title.scrollHeight+32)+(body?(live.text?Math.max(36,body.scrollHeight+8):36):0));
    if(live.canvas.width!==width||live.canvas.height!==height)change(n=>{
      const item=blockBy(n,b.id);
      if(item?.autoSize)Object.assign(item.canvas,{width,height});
    },false);
  },[live,change,b.id,bodyOpen]);
  return <div ref={root} className="kb-editor nodrag nowheel nopan" onKeyDown={e=>{
    if(e.nativeEvent.isComposing)return;
    if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){
      e.preventDefault();e.stopPropagation();edit('');
    }
  }}>
    {live.title!==undefined&&<VisualText title className="kb-node-title" label="节点标题" value={live.title}
      onChange={value=>change(n=>{blockBy(n,b.id).title=value;})}
      onEnter={()=>{setOpened(true);focusBody();}}/>}
    {bodyOpen&&<VisualText label="节点正文" className="kb-markdown kb-paper-text" value={live.text}
      onFile={file=>upload(file,b.id)} onSlash={setSlash}
      onChange={value=>change(n=>{setText(n,blockBy(n,b.id),value);})}/>}
    {slash&&<div className="kb-slash" role="menu" onMouseDown={e=>e.preventDefault()}>
      {commands.map(key=><button key={key} role="menuitem" onClick={()=>{
        setSlash(false);
        document.execCommand('delete');
        if(key in templates)document.execCommand('insertText',false,templates[key]);
        else insert(key,b.id);
      }}>{key}</button>)}
    </div>}
  </div>;
}
