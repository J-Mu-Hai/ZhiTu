import MarkdownIt from 'markdown-it';
import math from '@vscode/markdown-it-katex';
import 'katex/dist/katex.min.css';
import { memo, useLayoutEffect, useEffect, useRef, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { useDesk } from './desk';
import { append, blockBy, collect, heading, uid } from './model';
import { splitHeadings } from './markdown';
import { Formula, FormulaEditor, normalizeMath } from './formula';
import { Demo, DemoEditor } from './Demo';

const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(math, { throwOnError: false });
const templates: Record<string, string> = {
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
    {b.title.trim() && <strong className="kb-card-title">{b.title}</strong>}
    {body && <Render text={body}/>}
  </div>;
  return <Render text={body}/>;
}

export function Editor({ b, compact = false, large = false }: { b: NoteBlock; compact?: boolean; large?:boolean }) {
  if (b.kind === 'formula') return <FormulaEditor b={b}/>;
  if (b.kind === 'demo') return <DemoEditor b={b}/>;
  return <TextEditor b={b} compact={compact} large={large}/>;
}

function TextEditor({ b, compact = false, large = false }: { b: NoteBlock; compact?: boolean; large?:boolean }) {
  const { d, change, edit, insert, upload, beside, p, select, link } = useDesk();
  const ref = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const live = blockBy(d, b.id) ?? b;
  const titleField = live.title !== undefined;
  const [slash, setSlash] = useState(-1);
  const [range, setRange] = useState<[number, number]>();
  // The card inside React Flow receives its block through the node store, which
  // updates one render behind the library. Keep the editor's own draft so an IME
  // composition is never reset by that stale value prop between keystrokes.
  const [draft, setDraft] = useState(() => live.text);
  const [titleDraft, setTitleDraft] = useState(() => live.title ?? '');
  const [bodyOpen, setBodyOpen] = useState(() => !compact || !!live.text);
  const composing = useRef(false);
  const shownId = useRef(b.id);
  useEffect(() => {
    if (shownId.current !== b.id) {
      shownId.current = b.id;
      const current = blockBy(d, b.id);
      setDraft(current?.text ?? b.text);
      setTitleDraft(current?.title ?? b.title ?? '');
      setBodyOpen(!compact || !!(current?.text ?? b.text));
      return;
    }
    if (!composing.current && document.activeElement !== ref.current) setDraft(b.text);
    if (titleField && document.activeElement !== titleRef.current) setTitleDraft(b.title ?? '');
  }, [b.id, b.text, b.title, titleField, d, compact]);
  function updateTitle(value: string) {
    setTitleDraft(value);
    change(next => {
      const item = blockBy(next, b.id);
      if (item && item.title !== value) item.title = value;
    });
  }
  useLayoutEffect(()=>{
    const field = titleRef.current;
    if (!compact || !field || !live.autoSize) return;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return;
    const style = getComputedStyle(field);
    ctx.font = style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    const titleWidth = ctx.measureText(titleDraft).width;
    const width = Math.min(430,Math.max(bodyOpen ? 220 : 134,Math.ceil(titleWidth)+48));
    const lines = Math.max(1,Math.ceil(titleWidth/(width-32)));
    const height = Math.min(620,60+(lines-1)*25+(bodyOpen ? Math.max(36,draft ? (ref.current?.scrollHeight || 0)+8 : 36) : 0));
    if (live.canvas.width !== width || live.canvas.height !== height) change(n=>{
      const item = blockBy(n,b.id);
      if (item?.autoSize) Object.assign(item.canvas,{width,height});
    },false);
  },[compact,live.autoSize,live.canvas.width,live.canvas.height,b.id,titleDraft,bodyOpen,draft,change]);
  function openBody() {
    setBodyOpen(true);
    requestAnimationFrame(() => ref.current?.focus());
  }
  function extract(action: string) {
    if (!range) return;
    const [start, end] = range;
    const chosen = draft.slice(start, end);
    const id = start === 0 ? b.id : uid();
    change(n => {
      const item = blockBy(n,b.id);
      const before = item.text.slice(0,start);
      const after = item.text.slice(end);
      const parent = item.heading && start ? item.id : item.parent;
      function afterBlock(previous: NoteBlock, text: string) {
        const next = append(n,item.page,text,parent);
        next.place = item.place; next.region=item.region;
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
  function update(text: string) {
    change(next => {
      const item = blockBy(next, b.id);
      if (!item || item.text === text) return;
      if (heading(text) || heading(item.text)) item.heading = !!heading(text);
      item.text = text;
    });
  }
  // Use original Markdown offsets, never KaTeX's generated text or normalized delimiters.
  const anchors: {label:string;offset:number}[] = [];
  if (!compact) {
    const title = draft.match(/^#{1,6}[ \t]+[^\n]*/);
    if (title) anchors.push({label:'标题下方',offset:title[0].length});
    const formulas = [...draft.matchAll(/```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}[\s\S]*?\\end\{\1\}/g)]
      .filter(m=>!m[0].startsWith('`') && !m[0].startsWith('~'));
    formulas.forEach((m,i)=>{
      const label='公式'+(formulas.length>1?i+1:'');
      anchors.push({label:label+'上方',offset:m.index},{label:label+'下方',offset:m.index+m[0].length});
    });
  }
  const pendingCaret=useRef<number|null>(null);
  useLayoutEffect(()=>{
    if (pendingCaret.current===null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(pendingCaret.current,pendingCaret.current);
    pendingCaret.current=null;
  },[draft]);
  function insertLine(offset:number) {
    const left=draft.slice(0,offset), right=draft.slice(offset);
    const prefix=left+(!left || left.endsWith('\n\n')?'':left.endsWith('\n')?'\n':'\n\n');
    const next=prefix+(!right || right.startsWith('\n\n')?'':right.startsWith('\n')?'\n':'\n\n')+right;
    pendingCaret.current=prefix.length;
    setDraft(next);
    update(next);
  }
  function choose(key: string) {
    const start = slash < 0 ? draft.length : slash;
    const value = templates[key] ?? '';
    const next = draft.slice(0, start) + value + draft.slice(slash < 0 ? start : start + 1);
    setDraft(next);
    update(next);
    setSlash(-1);
    if (!(key in templates)) insert(key, b.id);
    else requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(start + value.length, start + value.length);
    });
  }
  return <div className="kb-editor nodrag nowheel nopan">
    {titleField && <input ref={titleRef} className="kb-node-title" aria-label="节点标题" placeholder="标题"
      autoFocus={!bodyOpen} value={titleDraft} onChange={event => updateTitle(event.target.value)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') { edit(''); return; }
        if (event.key === 'Enter') { event.preventDefault(); openBody(); }
      }}/>}
    {!!anchors.length && <div className="kb-insert-line" onMouseDown={e=>e.preventDefault()}>
      {anchors.map(a=><button key={a.label} onClick={()=>insertLine(a.offset)}>＋{a.label}</button>)}
    </div>}
    {(!titleField || bodyOpen) && <textarea ref={ref} aria-label={compact || large ? '节点正文' : 'Markdown 正文'}
      autoFocus={!titleField || bodyOpen} rows={compact && !titleField ? 3 : 1}
      placeholder={compact && titleField ? "正文" : "开始书写，输入 / 插入内容…"} value={draft}
      onChange={e => {
        const { value, selectionStart } = e.target;
        setSlash(value[selectionStart - 1] === '/' && (!value[selectionStart - 2] || /\s/.test(value[selectionStart - 2])) ? selectionStart - 1 : -1);
        setDraft(value);
        update(value);
      }}
      onSelect={e => {
        const {selectionStart:a,selectionEnd:z,value} = e.currentTarget;
        setRange(!large && !compact && !b.source && b.page === p.id && value.slice(a,z).trim() ? [a,z] : undefined);
      }}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={e => {
        composing.current = false;
        setDraft(e.currentTarget.value);
        update(e.currentTarget.value);
      }}
      onPaste={e => {
        const file = e.clipboardData.files[0];
        if (file) { e.preventDefault(); upload(file, b.id); }
      }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { setSlash(-1); edit(''); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          if (!compact && !large) beside(b.id,true);
          else edit('');
        }
      }}
      onBlur={event => {
        composing.current = false;
        const live = blockBy(d, b.id);
        if (live && live.text !== draft) setDraft(live.text);
        setSlash(-1);
        const text = live?.text ?? draft;
        if (!large && !b.source?.shared && /^#{1,6}\s/m.test(text) && text.includes('\n#')) {
          change(next => {
            const item = blockBy(next, b.id);
            if (item) splitHeadings(next, item);
          }, false);
        }
        if (!large && !compact && p.view === 'doc' && event.relatedTarget !== titleRef.current) edit('');
      }}/>}
    {range && <div className="kb-wrap" onMouseDown={e => e.preventDefault()}>
      {['设为知识节点','关联已有知识','提为子页'].map(action =>
        <button key={action} onClick={() => extract(action)}>{action}</button>)}
    </div>}
    {slash >= 0 && <div className="kb-slash" role="menu" onMouseDown={e => e.preventDefault()}>
      {commands.map(key => <button role="menuitem" key={key} onClick={() => choose(key)}>{key}</button>)}
    </div>}
  </div>;
}
