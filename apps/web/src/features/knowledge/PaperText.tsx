import { useLayoutEffect, useRef, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { append, blockBy, collect, heading, uid } from './model';
import { chunks, splitHeadings } from './markdown';
import { commands, markdown, templates } from './Editor';
import { normalizeMath } from './formula';
import { useDesk } from './desk';

// Keep Markdown as the source of truth. The browser owns the caret and IME;
// rendered objects retain their exact source, never KaTeX's duplicated DOM text.
const objects = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|\\\$|\$\$[\s\S]+?\$\$|\$(?!\$)(?:\\.|[^$\n\\])+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?|eqnarray\*?|flalign\*?)\}[\s\S]*?\\end\{\1\}|!?\[[^\]\n]*\]\([^\n)]+\)|\*\*[^\n]+?\*\*|__[^\n]+?__/g;

function draw(root: HTMLElement, text: string) {
  // Reuse unchanged formula elements across focus changes.
  const existing = Array.from(root.querySelectorAll<HTMLElement>('[data-markdown]'));
  const fragment = document.createDocumentFragment();
  const prefix = text.match(/^#{1,6}[ \t]+/)?.[0] || '';
  root.dataset.prefix = prefix;
  const body = text.slice(prefix.length);
  function atom(source: string, block: boolean) {
    const saved = existing.shift();
    if (saved?.dataset.markdown === source) {
      fragment.append(saved);
      return;
    }
    const el = document.createElement('span');
    el.contentEditable = 'false';
    el.dataset.markdown = source;
    el.innerHTML = block ? markdown.render(normalizeMath(source)) : markdown.renderInline(normalizeMath(source));
    if (block) el.className = 'kb-paper-object';
    fragment.append(el);
  }
  function prose(source: string) {
    let pos = 0;
    for (const m of source.matchAll(objects)) {
      if (m[0] === '\\$') continue;
      fragment.append(source.slice(pos,m.index));
      atom(m[0], /^(?:\$\$|\\\[|\\begin|```|~~~)/.test(m[0]));
      pos = m.index + m[0].length;
    }
    fragment.append(source.slice(pos));
  }
  // Keep tables, lists, quotes and code intact, including their indentation.
  const lines = body.split('\n');
  let start = 0;
  for (const token of markdown.parse(body, {})) {
    if (token.level || !token.map || !['table_open','bullet_list_open','ordered_list_open','blockquote_open','fence','code_block'].includes(token.type)) continue;
    const [from,to] = token.map;
    if (from > start) prose(lines.slice(start,from).join('\n')+'\n');
    atom(lines.slice(from,to).join('\n'),true);
    if (to < lines.length) fragment.append('\n');
    start = to;
  }
  prose(lines.slice(start).join('\n'));
  root.replaceChildren(fragment);
}

function source(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (node instanceof HTMLElement && node.dataset.markdown !== undefined) return node.dataset.markdown;
  if (node.nodeName === 'BR') return node.nextSibling ? '\n' : '';
  // Chromium may paste lines as sibling divs even in plaintext-only mode.
  return Array.from(node.childNodes,(child,i) => {
    const line = i > 0 && (child.nodeName === 'DIV' || child.previousSibling?.nodeName === 'DIV');
    return (line ? '\n' : '') + source(child);
  }).join('');
}

export function PaperText({ b, level }: { b: NoteBlock; level: number }) {
  const {change, edit, editing, detail, upload, insert, select, link, p} = useDesk();
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | undefined>(undefined);
  const original = useRef<string | undefined>(undefined);
  const [slash,setSlash] = useState(false);
  const [range, setRange] = useState<[number, number]>();
  const active = editing === b.id;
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
      if (heading(value) || heading(item.text)) item.heading = !!heading(value);
      item.text = value;
    });
  }
  function input() {
    const value = read();
    write(value);
    const sel = window.getSelection();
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
  function selection() {
    setRange(undefined);
    const sel = window.getSelection();
    const root = ref.current!;
    if (!sel?.rangeCount || sel.isCollapsed || b.source || (b.spatial?b.place:b.page) !== p.id) return;
    const selected = sel.getRangeAt(0);
    if (!root.contains(selected.commonAncestorContainer)) return;
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(selected.startContainer, selected.startOffset);
    const start = (root.dataset.prefix || '').length + source(before.cloneContents()).length;
    const text = source(selected.cloneContents());
    if (text.trim() && b.text.slice(start,start + text.length) === text) setRange([start,start+text.length]);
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
    {b.title !== undefined && <input className="kb-card-title" aria-label="节点标题" value={b.title}
      placeholder="标题" onChange={e=>change(n=>{ blockBy(n,b.id).title=e.target.value; })}
      onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing) ref.current?.focus();}}/>}
    <div ref={ref} role="textbox" aria-multiline="true" aria-label={active?'Markdown 正文':'正文'}
      className="kb-markdown kb-paper-text" data-level={b.heading || heading(b.text) ? level : undefined}
      contentEditable="plaintext-only" suppressContentEditableWarning
      onFocus={()=>edit(b.id)} onInput={input} onCompositionEnd={input} onSelect={selection}
      onPaste={e=>{
        const file=e.clipboardData.files[0];
        if(file) {e.preventDefault(); upload(file,b.id);}
      }}
      onClick={e=>{
        const link=(e.target as HTMLElement).closest('a');
        if(link) {e.preventDefault(); window.open(link.href,'_blank','noopener,noreferrer');}
      }}
      onDoubleClick={e=>{if ((e.target as HTMLElement).closest('[data-markdown]') && !(e.target as HTMLElement).closest('a')) detail(b.id);}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing) return;
        if(e.key==='Escape') { e.preventDefault(); e.currentTarget.blur(); }
        if(e.key==='F2') { e.preventDefault(); detail(b.id); }
      }}
      onBlur={e=>{
        setSlash(false); setRange(undefined);
        if(original.current !== undefined) {
          const initial = original.current;
          original.current = undefined;
          const value=last.current!;
          if(!b.source?.shared && /\n#{1,6}[ \t]/.test(value) && chunks(value).length > chunks(initial).length) {
            change(n=>{const item=blockBy(n,b.id); if(item) splitHeadings(n,item);},false);
          }
          draw(e.currentTarget,value);
        }
        if(active) edit('');
      }}/>
    {range && <div className="kb-wrap kb-paper-selection" onMouseDown={e=>e.preventDefault()}>
      {['设为知识节点','关联已有知识','提为子页'].map(action =>
        <button key={action} onClick={()=>{ setRange(undefined); extract(action); }}>{action}</button>)}
    </div>}
    {slash && <div className="kb-slash" role="menu" onMouseDown={e=>e.preventDefault()}>
      {commands.map(key=><button key={key} role="menuitem" onClick={()=>choose(key)}>{key}</button>)}
    </div>}
  </div>;
}
