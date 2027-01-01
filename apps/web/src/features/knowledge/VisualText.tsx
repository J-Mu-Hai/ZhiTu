import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TextMarks, emphasize, markKey, type Mark } from '@/components/TextMarks';
import { draw, source, hasMarkup, caretOffset, restoreCaret } from './paperDom';
import { markdown } from './renderMarkdown';
import { normalizeMath } from './formula';
import { VisualMath } from './VisualMath';
import './visual-text.css';

export function RichTitle({text}:{text:string}){
  return <span className="kb-card-title" dangerouslySetInnerHTML={{__html:markdown.renderInline(normalizeMath(text))}}/>;
}

// Offset in visible text, independent of the length of Markdown delimiters.
// A rendered formula, code sample or link occupies one indivisible slot.
function units(node:Node):number {
  if(node.nodeType===Node.TEXT_NODE)return node.textContent?.length||0;
  if(node instanceof HTMLElement&&(node.dataset.markdown!==undefined||node.tagName==='BR'))return 1;
  return Array.from(node.childNodes).reduce((n,c)=>n+units(c),0);
}

export function placeSelection(root:HTMLElement,start:number,end=start){
  function point(offset:number):[Node,number]{
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(node){
        if(node.parentElement?.closest('[data-markdown]'))return NodeFilter.FILTER_REJECT;
        return node.nodeType===Node.TEXT_NODE||node.nodeName==='BR'||(node as HTMLElement).dataset.markdown!==undefined
          ?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
      },
    });
    while(walker.nextNode()){
      const node=walker.currentNode;
      const size=units(node);
      if(offset<=size){
        if(node.nodeType===Node.TEXT_NODE)return [node,offset];
        return [node.parentNode!,Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode)+offset];
      }
      offset-=size;
    }
    return [root,root.childNodes.length];
  }
  window.getSelection()?.setBaseAndExtent(...point(start),...point(end));
}

type Props={label:string;value:string;className:string;title?:boolean;onChange:(s:string)=>void;
  onEnter?:()=>void;onSlash?:(show:boolean)=>void;onFile?:(file:File)=>void};

export function VisualText({label,value,className,title=false,onChange,onEnter,onSlash,onFile}:Props){
  const ref=useRef<HTMLDivElement>(null);
  const last=useRef<string|undefined>(undefined);
  const composing=useRef(false);
  const [focused,focus]=useState(false);
  const [selection,select]=useState(false);
  const [math,setMath]=useState<HTMLElement>();
  useLayoutEffect(()=>{
    if(last.current!==value&&!composing.current){
      draw(ref.current!,value,true,title);
      last.current=value;
    }
  },[value,title]);
  useEffect(()=>{
    if(!focused)return;
    const check=()=>{
      const sel=window.getSelection();
      select(!!sel?.rangeCount&&!sel.isCollapsed&&!!ref.current?.contains(sel.getRangeAt(0).commonAncestorContainer));
    };
    check();
    document.addEventListener('selectionchange',check);
    return ()=>document.removeEventListener('selectionchange',check);
  },[focused]);
  function publish(next:string){
    if(next===last.current)return;
    last.current=next;
    onChange(next);
  }
  function read(root:HTMLElement){
    return (root.dataset.prefix||'')+source(root);
  }
  function input(){
    if(composing.current)return;
    const root=ref.current!;
    const next=read(root);
    publish(next);
    const offset=caretOffset(root);
    if(offset!==undefined&&(hasMarkup(root)||(!title&&/^#{1,6}\s/.test(source(root))))){
      const previousPrefix=root.dataset.prefix||'';
      draw(root,next,true,title);
      restoreCaret(root,offset+previousPrefix.length-(root.dataset.prefix||'').length);
    }
    const sel=window.getSelection();
    onSlash?.(!!sel?.isCollapsed&&/(?:^|\s)\/$/.test(sel.anchorNode?.textContent?.slice(0,sel.anchorOffset)||''));
  }
  function format(mark:Mark){
    const root=ref.current,sel=window.getSelection();
    if(!root||!sel?.rangeCount||sel.isCollapsed||composing.current)return;
    const range=sel.getRangeAt(0);
    if(!root.contains(range.commonAncestorContainer))return;
    const before=document.createRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer,range.startOffset);
    const start=units(before.cloneContents()),end=start+units(range.cloneContents());
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const parts:{node:Text;from:number;to:number;left:string;right:string}[]=[];
    while(walker.nextNode()){
      const node=walker.currentNode as Text;
      if(!range.intersectsNode(node)||node.parentElement?.closest('[data-markdown]'))continue;
      const from=node===range.startContainer?range.startOffset:0;
      const to=node===range.endContainer?range.endOffset:node.length;
      if(!node.data.slice(from,to).trim())continue;
      const run=node.parentElement?.closest<HTMLElement>('[data-left]');
      parts.push({node,from,to,left:run?.dataset.left||'',right:run?.dataset.right||''});
    }
    if(!parts.length)return;
    // Apply a single consistent toggle to mixed selections, preserving other marks.
    const toggling=mark==='bold'||mark==='strike';
    const marked=(left:string)=>mark==='bold'?/\*\*|__/.test(left):left.includes('~~');
    const remove=toggling&&parts.every(part=>marked(part.left));
    for(const {node,from,to,left,right} of parts){
      if(toggling&&marked(left)!==remove)continue;
      const wrap=(text:string)=>text?left+text+right:'';
      const replacement=wrap(node.data.slice(0,from))+emphasize(wrap(node.data.slice(from,to)),mark)+wrap(node.data.slice(to));
      const run=node.parentElement?.closest<HTMLElement>('[data-left]');
      (run||node).replaceWith(document.createTextNode(replacement));
    }
    const next=read(root);
    draw(root,next,true,title);
    publish(next);
    placeSelection(root,start,end);
  }
  return <>
    <div ref={ref} className={className+' zt-visual'} role="textbox" aria-label={label}
      data-placeholder={title?'标题':'正文'} aria-multiline={!title} contentEditable="plaintext-only"
      suppressContentEditableWarning data-level={!title?value.match(/^(#{1,6})\s/)?.[1].length:undefined}
      onFocus={()=>focus(true)} onBlur={()=>{focus(false);select(false);onSlash?.(false);}}
      onInput={input} onCompositionStart={()=>{composing.current=true;}}
      onCompositionEnd={()=>{composing.current=false;input();}}
      onPaste={e=>{
        const file=e.clipboardData.files[0];
        if(file&&onFile){e.preventDefault();onFile(file);return;}
        if(title){e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain').replace(/[\r\n]+/g,' '));}
      }}
      onClick={e=>{if((e.target as Element).closest('a'))e.preventDefault();}}
      onDoubleClick={e=>{
        const atom=(e.target as Element).closest<HTMLElement>('[data-markdown]');
        if(!atom?.querySelector('.katex')||!/^\s*(?:\$|\\[([]|\\begin)/.test(atom.dataset.markdown||''))return;
        e.preventDefault();e.stopPropagation();setMath(atom);
      }}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        markKey(e,format);
        if(title&&e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();onEnter?.();}
      }}/>
    {selection&&!math&&<TextMarks apply={format}/>}
    {math&&<VisualMath initial={math.dataset.markdown!} write={latex=>{
      const previous=math.dataset.markdown!;
      const prefix=previous.match(/^(\$\$|\$|\\\[|\\\()/)?.[0]||'';
      const suffix=prefix==='\\['?'\\]':prefix==='\\('?'\\)':prefix;
      const next=prefix==='$$'?'$$\n'+latex+'\n$$':prefix+latex+suffix;
      math.dataset.markdown=next;
      math.innerHTML=math.classList.contains('kb-paper-object')?markdown.render(normalizeMath(next)):markdown.renderInline(normalizeMath(next));
      publish(read(ref.current!));
    }} close={()=>{setMath(undefined);ref.current?.focus();}}/>}
  </>;
}
