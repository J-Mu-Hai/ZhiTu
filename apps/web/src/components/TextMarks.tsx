import type MarkdownIt from 'markdown-it';
import type { KeyboardEvent } from 'react';
import { Bold, Highlighter, Strikethrough, RemoveFormatting } from 'lucide-react';
import './text-marks.css';

const colors = { red:'红色', orange:'橙色', green:'绿色', blue:'蓝色', purple:'紫色' };
export type Mark = keyof typeof colors | 'highlight' | 'bold' | 'strike' | 'clear';

// Keep html disabled. Only exact, local style identifiers become non-clickable spans.
export function textMarks(md:MarkdownIt) {
  md.core.ruler.after('inline','zhitu_marks',state=>{
    for(const block of state.tokens){
      let marked=false;
      for(const token of block.children || []){
        if(token.type==='link_open'){
          const href=token.attrGet('href') || '';
          if(!/^zt:(red|orange|green|blue|purple|highlight)$/.test(href))continue;
          marked=true;
          token.type='span_open';
          token.tag='span';
          token.attrs=[['class','zt-ink-'+href.slice(3)]];
        }else if(marked && token.type==='link_close'){
          token.type='span_close';
          token.tag='span';
          marked=false;
        }
      }
    }
  });
}

export function emphasize(value:string,mark:Mark):string{
  // Keep math, code and links intact when a range spans several paragraphs.
  if(/\n/.test(value)){
    const protectedParts=/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\x60\n]+\x60|\\\[[\s\S]*?\\\]|\\\([^\n]*?\\\)|\r?\n)/g;
    return value.split(protectedParts).map((part,i)=>i%2?part:part.replace(/^(#{1,6}\s+|[-+*>]\s+|\d+\.\s+)?(.*)$/,(_,prefix,text)=>(prefix||'')+emphasize(text,mark))).join('');
  }
  const trimmed=value.trim();
  if(!trimmed)return value;
  const color=trimmed.match(/^\[([^\[\]]+)\]\(zt:(red|orange|green|blue|purple|highlight)\)$/);
  let inner=color?.[1] ?? trimmed;
  if(/[\[\]]/.test(inner))return value;
  const bold=inner.startsWith('**') && inner.endsWith('**') && inner.length>4;
  if(bold)inner=inner.slice(2,-2);
  const strike=inner.startsWith('~~') && inner.endsWith('~~') && inner.length>4;
  if(strike)inner=inner.slice(2,-2);
  if(mark!=='clear'){
    if(strike!==(mark==='strike'))inner='~~'+inner+'~~';
    if(bold!==(mark==='bold'))inner='**'+inner+'**';
    const ink=mark==='bold'||mark==='strike'?color?.[2]:mark;
    if(ink)inner='['+inner+'](zt:'+ink+')';
  }
  return value.replace(trimmed,()=>inner);
}

export function markKey(e:KeyboardEvent,apply:(mark:Mark)=>void){
  if(e.nativeEvent.isComposing||!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='b')return;
  e.preventDefault();
  apply('bold');
}

export function TextMarks({apply}:{apply:(mark:Mark)=>void}){
  return <div className="zt-marks nodrag nopan nowheel" role="group" aria-label="文字样式"
    onMouseDown={e=>e.preventDefault()} onClick={e=>e.stopPropagation()}>
    <button type="button" aria-label="加粗" title="加粗 (Ctrl+B)" onClick={()=>apply('bold')}><Bold/></button>
    <button type="button" aria-label="删除线" title="删除线" onClick={()=>apply('strike')}><Strikethrough/></button>
    <button type="button" aria-label="高亮" title="高亮" onClick={()=>apply('highlight')}><Highlighter/></button>
    {Object.entries(colors).map(([id,name])=><button key={id} type="button" title={'文字'+name}
      aria-label={'文字'+name} onClick={()=>apply(id as Mark)}><i className={'zt-ink-'+id}/></button>)}
    <button type="button" aria-label="清除强调" title="清除强调" onClick={()=>apply('clear')}><RemoveFormatting/></button>
  </div>;
}
