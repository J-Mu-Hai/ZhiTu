import { markdown } from './renderMarkdown';
import { normalizeMath } from './formula';
// Keep Markdown as the source of truth. The browser owns the caret and IME;
// rendered objects retain their exact source, never KaTeX's duplicated DOM text.
const objects = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|\\\$|\$\$[\s\S]+?\$\$|\$(?!\$)(?:\\.|[^$\n\\])+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?|eqnarray\*?|flalign\*?)\}[\s\S]*?\\end\{\1\}|!?\[[^\]\n]*\]\([^\n)]+\)|\*\*[^\n]+?\*\*|__[^\n]+?__|~~[^\n]+?~~/g;

export function draw(root: HTMLElement, text: string, visual=false, title=false) {
  // Reuse unchanged formula elements across focus changes.
  const existing = Array.from(root.querySelectorAll<HTMLElement>('[data-markdown]'));
  const fragment = document.createDocumentFragment();
  const prefix = title ? '' : text.match(/^#{1,6}[ \t]+/)?.[0] || '';
  root.dataset.prefix = prefix;
  const body = text.slice(prefix.length);
  function atom(source: string, block: boolean) {
    if(visual&&!block&&appendRun(fragment,source))return;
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
  for (const token of title?[]:markdown.parse(body, {})) {
    if (token.level || !token.map || !['table_open','bullet_list_open','ordered_list_open','blockquote_open','fence','code_block'].includes(token.type)) continue;
    const [from,to] = token.map;
    if (from > start) prose(lines.slice(start,from).join('\n')+'\n');
    atom(lines.slice(from,to).join('\n'),true);
    if (to < lines.length) fragment.append('\n');
    start = to;
  }
  prose(lines.slice(start).join('\n'));
  // Chromium needs a caret stop after a terminal non-editable block.
  if(fragment.lastElementChild?.hasAttribute('data-markdown')&&!fragment.lastChild?.textContent)
    fragment.append(document.createElement('br'));
  root.replaceChildren(fragment);
}

export function source(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (node instanceof HTMLElement && node.dataset.markdown !== undefined) return node.dataset.markdown;
  if(node instanceof HTMLElement && node.dataset.left!==undefined){
    const body=Array.from(node.childNodes,source).join('');
    return body ? node.dataset.left+body+(node.dataset.right||'') : '';
  }
  if (node.nodeName === 'BR') return node.nextSibling ? '\n' : '';
  // Chromium may paste lines as sibling divs even in plaintext-only mode.
  return Array.from(node.childNodes,(child,i) => {
    const line = i > 0 && (child.nodeName === 'DIV' || child.previousSibling?.nodeName === 'DIV');
    return (line ? '\n' : '') + source(child);
  }).join('');
}

// A multiline paste can arrive as DIV/BR siblings, including split math delimiters.
export function hasMarkup(root:HTMLElement){
  const hasObjects=(text:string)=>Array.from(text.matchAll(objects)).some(m=>m[0].length>2);
  if(!root.querySelector('[data-markdown],[data-left]'))return hasObjects(source(root));
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(!node.parentElement?.closest('[data-markdown]')&&hasObjects(node.textContent||''))return true;
  }
  return false;
}

export function caretOffset(root:HTMLElement){
  const selection=window.getSelection();
  if(!selection?.isCollapsed||!selection.anchorNode||!root.contains(selection.anchorNode))return;
  const range=document.createRange();
  range.selectNodeContents(root);
  range.setEnd(selection.anchorNode,selection.anchorOffset);
  return source(range.cloneContents()).length;
}

export function restoreCaret(root:HTMLElement,offset:number){
  const selection=window.getSelection();
  for(const node of root.childNodes){
    const length=source(node).length;
    if(node.nodeType===Node.TEXT_NODE&&offset<=length){
      selection?.collapse(node,Math.max(0,offset));return;
    }
    if(offset<length){selection?.collapse(root,Array.from(root.childNodes).indexOf(node)+1);return;}
    offset-=length;
  }
  selection?.collapse(root,root.childNodes.length);
}


// Editable text runs keep their Markdown delimiters outside the browser's text.
function appendRun(fragment:DocumentFragment,raw:string){
  const color=raw.match(/^\[([^\[\]\n]+)\]\(zt:(red|orange|green|blue|purple|highlight)\)$/);
  let text=color?.[1]??raw;
  const bold=text.match(/^(\*\*|__)(.+)\1$/);
  if(bold)text=bold[2];
  const strike=text.match(/^~~(.+)~~$/);
  if(strike)text=strike[1];
  if(!(bold||strike||color)||/[\x60$]|\\\(|!?(?:\[.*\]\()/.test(text))return false;
  const run=document.createElement('span');
  const offset=(color?1:0)+(bold?2:0)+(strike?2:0);
  run.dataset.left=raw.slice(0,offset);
  run.dataset.right=raw.slice(offset+text.length);
  if(color)run.className='zt-ink-'+color[2];
  if(bold)run.style.fontWeight='800';
  if(strike)run.style.textDecoration='line-through';
  run.textContent=text;
  fragment.append(run);
  return true;
}
