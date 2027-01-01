import { TextMarks, emphasize, markKey, type Mark } from '@/components/TextMarks';
import {addHeading,paragraphStyle,sectionIds} from './outline';
import {setText} from './editing';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { append, blockBy, collect, heading, uid } from './model';
import { chunks, splitHeadings } from './markdown';
import { commands, templates } from './Editor';
import { draw, source, hasMarkup, caretOffset, restoreCaret } from './paperDom';
import { VisualText } from './VisualText';
import { useDesk } from './desk';

function selectedSource(root: HTMLElement, value: string): [number,number] | undefined {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return;
  const selected = sel.getRangeAt(0);
  if (!root.contains(selected.commonAncestorContainer)) return;
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(selected.startContainer, selected.startOffset);
  const start = (root.dataset.prefix || '').length + source(before.cloneContents()).length;
  const text = source(selected.cloneContents());
  if (text.trim() && value.slice(start,start+text.length) === text) return [start,start+text.length];
}

export function PaperText({ b, level, large=false }: { b: NoteBlock; level: number; large?:boolean }) {
  const {change, edit, editing, detail, upload, insert, select, link, p, d, remove} = useDesk();
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | undefined>(undefined);
  const original = useRef<string | undefined>(undefined);
  const [slash,setSlash] = useState(false);
  const [range, setRange] = useState<[number, number]>();
  const active = editing === b.id;
  const composing=useRef(false);
  const raw=useRef(false);
  const boldRun=useRef<{start:number; end:number; text:string} | null>(null);
  useLayoutEffect(() => {
    const root = ref.current!;
    if (last.current !== b.text) {
      draw(root,b.text);
      last.current = b.text;
    }
    if (active && !root.contains(document.activeElement)) root.focus({preventScroll:true});
  }, [b.text, active]);

  function read() {
    const root = ref.current!;
    const body = source(root);
    return (heading(body) ? '' : root.dataset.prefix || '') + body;
  }
  function write(value: string) {
    if (last.current === value) return;
    original.current ??= last.current;
    last.current = value;
    change(n => {
      const item = blockBy(n,b.id);
      if(item)setText(n,item,value);
    });
  }
  function focusNode(id:string,end=true){
    original.current=undefined;
    edit(id);
    requestAnimationFrame(()=>{
      const field=document.querySelector<HTMLElement>('.kb-row[data-block="'+CSS.escape(id)+'"] .kb-paper-text');
      if(!field)return;
      field.focus({preventScroll:true});
      restoreCaret(field,end?source(field).length:0);
      field.scrollIntoView({block:'nearest'});
    });
  }
  function style(depth:number){
    let id=b.id;
    change(n=>{id=paragraphStyle(n,b.id,depth);});
    focusNode(id);
  }
  function input() {
    const value = read();
    const root=ref.current!;
    const run=boldRun.current;
    if(run && composing.current)return;
    if(run){
      // Extend one Markdown run, including a completed IME composition.
      const previous=last.current || '';
      const added=value.length-previous.length;
      const insert=value.slice(run.end,run.end+added);
      if(added>0 && !/[\r\n]/.test(insert) &&
          previous===value.slice(0,run.end)+value.slice(run.end+added)){
        run.text+=insert;
        const marked=emphasize(run.text,'bold');
        if(!run.text.trim() || marked.trim().startsWith('**') && marked.trim().endsWith('**')){
          const next=previous.slice(0,run.start)+marked+previous.slice(run.end);
          run.end=run.start+marked.length;
          write(next);
          draw(root,next);
          restoreCaret(root,run.end-(root.dataset.prefix||'').length);
          return;
        }
      }
      boldRun.current=null;
    }
    if(!large&&!b.source?.shared&&!composing.current&&!raw.current){
      const previous=last.current||'';
      if(value.includes('\n#')&&chunks(value).length>chunks(previous).length){
        const [first,...rest]=chunks(value);
        let id=b.id;
        change(n=>{
          let cursor=blockBy(n,b.id);
          setText(n,cursor,first);
          for(const part of rest)cursor=addHeading(n,cursor,part);
          id=cursor.id;
        });
        last.current=undefined;
        focusNode(id);
        return;
      }
      if(heading(source(root))){
        const offset=caretOffset(root)??value.length;
        write(value);
        draw(root,value);
        restoreCaret(root,offset-(root.dataset.prefix||'').length);
        return;
      }
    }
    write(value);
    const sel = window.getSelection();
    // Keep ordinary keystrokes and IME composition entirely native.
    if(!composing.current&&!raw.current&&hasMarkup(root)){
      const offset=caretOffset(root);
      if(offset!==undefined){
        const position=offset+(root.dataset.prefix||'').length;
        draw(root,value);
        restoreCaret(root,position-(root.dataset.prefix||'').length);
      }
    }
    setRange(undefined);
    setSlash(!!sel?.isCollapsed && sel.anchorNode?.nodeType === Node.TEXT_NODE &&
      /(?:^|\s)\/$/.test(sel.anchorNode.textContent?.slice(0,sel.anchorOffset) || ''));
  }
  function extract(action: string) {
    if (!range) return;
    const [start, end] = range;
    const chosen = b.text.slice(start, end);
    const id = start === 0 ? b.id : uid();
    change(n => {
      const item = blockBy(n,b.id);
      const before = item.text.slice(0,start);
      const after = item.text.slice(end);
      const parent = item.heading && start ? item.id : item.parent;
      function afterBlock(previous: NoteBlock, text: string) {
        const next = append(n,item.page,text,parent);
        next.place = item.place; next.spatial=item.spatial;
        next.region = item.region;
        n.blocks.pop();
        n.blocks.splice(n.blocks.indexOf(previous)+1,0,next);
        return next;
      }
      item.text = before;
      const target = start ? afterBlock(item,chosen) : item;
      target.id = id;
      target.text = chosen;
      target.heading = true;
      if (after.trim()) afterBlock(target,after);
      if (action === '提为子页') collect(n,[id],true);
    });
    edit('');
    if (action === '关联已有知识') link(id);
    if (action === '设为知识节点') select([id]);
  }
  // React's synthetic select event skips contenteditable="plaintext-only".
  useEffect(()=>{
    if(!active)return;
    function selection() {
      if(ref.current)setRange(selectedSource(ref.current,b.text));
    }
    document.addEventListener('selectionchange',selection);
    return ()=>document.removeEventListener('selectionchange',selection);
  },[active,b.text]);
  function format(mark:Mark){
    const root=ref.current;
    if(!root||composing.current)return;
    const value=read();
    if(value!==b.text)return;
    const selected=selectedSource(root,value);
    if(!selected){
      const at=caretOffset(root);
      if(mark==='bold' && at!==undefined && !raw.current){
        const start=at+(root.dataset.prefix||'').length;
        boldRun.current=boldRun.current?null:{start,end:start,text:''};
      }
      return;
    }
    boldRun.current=null;
    const [start,end]=selected;
    const text=value.slice(start,end);
    const replacement=emphasize(text,mark);
    if(replacement===text)return;
    const next=value.slice(0,start)+replacement+value.slice(end);
    write(next);
    draw(root,next);
    // Keep the same source span selected so color and bold can be combined.
    const offset=start-(root.dataset.prefix||'').length;
    restoreCaret(root,offset);
    const sel=window.getSelection();
    if(sel?.anchorNode){
      const anchor=sel.anchorNode,at=sel.anchorOffset;
      restoreCaret(root,offset+replacement.length);
      if(sel.anchorNode)sel.setBaseAndExtent(anchor,at,sel.anchorNode,sel.anchorOffset);
    }
    setRange([start,start+replacement.length]);
  }
  function choose(key:string) {
    setSlash(false);
    const sel = window.getSelection();
    if (!sel?.isCollapsed || !ref.current?.contains(sel.anchorNode) ||
        sel.anchorNode?.textContent?.[sel.anchorOffset-1] !== '/') return;
    document.execCommand('delete');
    if (key in templates) document.execCommand('insertText',false,templates[key]);
    else insert(key,b.id);
  }
  return <div className="kb-readable">
    {b.title !== undefined && <VisualText title label="节点标题" value={b.title} className="kb-card-title"
      onChange={value=>change(n=>{blockBy(n,b.id).title=value;})} onEnter={()=>ref.current?.focus()}/>}
    <div ref={ref} role="textbox" aria-multiline="true" aria-label={large?'节点正文':active?'Markdown 正文':'正文'}
      className="kb-markdown kb-paper-text" data-level={heading(b.text)||(b.heading?level:undefined)}
      contentEditable="plaintext-only" suppressContentEditableWarning
      onFocus={()=>edit(b.id)} onInput={input} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;input();}}
      onPaste={e=>{
        const file=e.clipboardData.files[0];
        if(file) {e.preventDefault(); upload(file,b.id);}
      }}
      onClick={e=>{
        const link=(e.target as HTMLElement).closest('a');
        const atom=(e.target as HTMLElement).closest<HTMLElement>('[data-markdown]');
        if(atom&&!link&&window.getSelection()?.isCollapsed){
          const root=e.currentTarget;
          root.focus({preventScroll:true});
          const box=atom.getBoundingClientRect();
          const after=e.clientX>=box.left+box.width/2;
          window.getSelection()?.collapse(root,Array.from(root.childNodes).indexOf(atom)+Number(after));
        }
        if(link) {e.preventDefault(); window.open(link.href,'_blank','noopener,noreferrer');}
      }}
      onDoubleClick={e=>{
        const atom=(e.target as HTMLElement).closest<HTMLElement>('[data-markdown]');
        if(!atom||atom.closest('a')||(e.target as HTMLElement).closest('a'))return;
        e.preventDefault();
        const node=document.createTextNode(atom.dataset.markdown!);
        atom.replaceWith(node);raw.current=true;ref.current?.focus();
        window.getSelection()?.collapse(node,node.length);
      }}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing) return;
        markKey(e,format);
        if(e.defaultPrevented)return;
        if(!large){
          const root=e.currentTarget,offset=caretOffset(root);
          const depth=heading(b.text);
          const blockText=source(root);
          const selection=window.getSelection();
          if(e.key==='Delete'||e.key==='Backspace'){
            const whole=selection&&!selection.isCollapsed&&selection.rangeCount&&
              source(selection.getRangeAt(0).cloneContents())===blockText;
            if((e.ctrlKey&&e.shiftKey||whole||!blockText)&&!b.title){
              e.preventDefault();remove({ids:[b.id],section:sectionIds(d,b)});return;
            }
          }
          if(!b.source?.shared){
            if(e.key==='Backspace'&&depth&&offset===0){e.preventDefault();style(0);return;}
            if(e.key==='Tab'&&depth){
              e.preventDefault();style(Math.max(1,Math.min(6,depth+(e.shiftKey?-1:1))));return;
            }
            if(e.key==='Enter'&&depth&&!e.shiftKey&&offset!==undefined&&offset>0&&offset===blockText.split('\n')[0].length){
              e.preventDefault();
              let id=b.id;
              change(n=>{id=addHeading(n,blockBy(n,b.id),'#'.repeat(depth)+' ',true).id;});
              focusNode(id);return;
            }
          }
        }
        if(e.key==='Backspace'&&heading(b.text)&&caretOffset(e.currentTarget)===0){
          e.preventDefault();
          const value=b.text.replace(/^#{1,6}[ \t]+/,'');
          write(value);draw(e.currentTarget,value);restoreCaret(e.currentTarget,0);return;
        }
        if(!large&&(e.key==='ArrowUp'||e.key==='ArrowDown')&&!e.shiftKey){
          const root=e.currentTarget,at=caretOffset(root),up=e.key==='ArrowUp';
          if(at===(up?0:source(root).length)){
            const fields=Array.from(root.closest('.kb-paper')!.querySelectorAll<HTMLElement>('.kb-paper-text'));
            const neighbor=fields[fields.indexOf(root)+(up?-1:1)];
            if(neighbor){e.preventDefault();neighbor.focus();restoreCaret(neighbor,up?source(neighbor).length:0);}
          }
        }
        if(e.key==='Escape') { e.preventDefault(); e.currentTarget.blur(); }
        if(!large&&e.key==='F2') { e.preventDefault(); detail(b.id); }
      }}
      onBlur={e=>{
        boldRun.current=null;
        setSlash(false); setRange(undefined);
        if(raw.current){raw.current=false;draw(e.currentTarget,last.current||'');}
        if(original.current !== undefined) {
          const initial = original.current;
          original.current = undefined;
          const value=last.current!;
          if(!large&&!b.source?.shared && /\n#{1,6}[ \t]/.test(value) && chunks(value).length > chunks(initial).length) {
            change(n=>{const item=blockBy(n,b.id); if(item) splitHeadings(n,item);},false);
          }
          draw(e.currentTarget,value);
        }
        if(active) edit('');
      }}/>
    {range && <div className="kb-wrap kb-paper-selection" onMouseDown={e=>e.preventDefault()}>
      <TextMarks apply={format}/>
      {!large&&!b.source&&(b.spatial?b.place:b.page)===p.id&&['设为知识节点','关联已有知识','提为子页'].map(action =>
        <button key={action} onClick={()=>{ setRange(undefined); extract(action); }}>{action}</button>)}
    </div>}
    {slash && <div className="kb-slash" role="menu" onMouseDown={e=>e.preventDefault()}>
      {commands.map(key=><button key={key} role="menuitem" onClick={()=>choose(key)}>{key}</button>)}
    </div>}
  </div>;
}
