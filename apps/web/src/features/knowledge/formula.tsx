import katex from 'katex';
import { memo, useMemo, useRef, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { useDesk } from './desk';
import { blockBy } from './model';

const CODE = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`/g;
const MATH = /\$\$[\s\S]*?\$\$|\$(?!\$)(?:\\.|[^$\n\\])+\$/g;
const ENVIRONMENT = /\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?|eqnarray\*?|flalign\*?)\}([\s\S]*?)\\end\{\1\}/g;

/**
 * Markdown-it-katex understands $ and $$. Scientific notes often arrive with
 * \(...\), \[...\], or bare LaTeX environments instead; normalize those while
 * leaving fenced code and inline code untouched.
 */
export function normalizeMath(source: string): string {
  if (!source || (!source.includes('$') && !source.includes('\\'))) return source;
  const code: string[] = [];
  const math: string[] = [];
  const codeSlot = (value: string) => `\u0001${code.push(value) - 1}\u0002`;
  const mathSlot = (value: string) => `\u0003${math.push(value) - 1}\u0004`;
  let text = source.replace(CODE, codeSlot);
  text = text.replace(MATH, mathSlot);
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, body: string) =>
    mathSlot(`\n$$\n${body.trim()}\n$$\n`));
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, body: string) => mathSlot(`$${body}$`));
  text = text.replace(ENVIRONMENT, match => `\n$$\n${match}\n$$\n`);
  text = text.replace(/\u0003(\d+)\u0004/g, (_, index: string) => math[Number(index)]);
  return text.replace(/\u0001(\d+)\u0002/g, (_, index: string) => code[Number(index)]);
}

export function stripMathDelimiters(value: string): string {
  const text = value.trim();
  if (text.startsWith('$$') && text.endsWith('$$') && text.length > 4) return text.slice(2, -2).trim();
  if (text.startsWith('$') && text.endsWith('$') && text.length > 2) return text.slice(1, -1).trim();
  if (text.startsWith('\\[') && text.endsWith('\\]') && text.length > 4) return text.slice(2, -2).trim();
  if (text.startsWith('\\(') && text.endsWith('\\)') && text.length > 4) return text.slice(2, -2).trim();
  return value;
}

export const Formula = memo(function Formula({ latex, compact = false }: { latex: string; compact?: boolean }) {
  const html = useMemo(() => katex.renderToString(latex.trim() || '\\text{空公式}', {
    displayMode: true, throwOnError: false, strict: 'ignore',
  }), [latex]);
  return <div className={`kb-formula${compact ? ' is-compact' : ''}`} dangerouslySetInnerHTML={{ __html: html }}/>;
});

const palette = [
  ['分数', '\\frac{a}{b}'],
  ['根号', '\\sqrt{x}'],
  ['求和', '\\sum_{i=1}^{n}'],
  ['积分', '\\int_{a}^{b}'],
  ['矩阵', '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}'],
  ['α', '\\alpha'],
  ['β', '\\beta'],
  ['θ', '\\theta'],
];

export function FormulaEditor({ b }: { b: NoteBlock }) {
  const { d, p, change, edit } = useDesk();
  const live = blockBy(d, b.id) ?? b;
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(() => stripMathDelimiters(live.formula || ''));
  function write(value: string) {
    setDraft(value);
    change(next => {
      const item = blockBy(next, b.id);
      if (item) item.formula = value;
    });
  }
  function insert(snippet: string) {
    const element = ref.current;
    const start = element?.selectionStart ?? draft.length;
    const end = element?.selectionEnd ?? start;
    write(draft.slice(0, start) + snippet + draft.slice(end));
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }
  return <div className="kb-formula-editor nodrag nowheel nopan">
    <div className="kb-formula-preview"><Formula latex={draft} compact/></div>
    <div className="kb-formula-tools">
      {palette.map(([name, snippet]) => <button key={name} type="button"
        onMouseDown={event => event.preventDefault()} onClick={() => insert(snippet)}>{name}</button>)}
    </div>
    <textarea autoFocus ref={ref} aria-label="公式 LaTeX" rows={3} value={draft}
      placeholder="输入 LaTeX，例如 \frac{a}{b}" onChange={event => write(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape') edit(''); }}
      onBlur={e => { if (p.view === 'doc' && !e.currentTarget.closest('dialog') && !e.currentTarget.parentElement?.contains(e.relatedTarget)) edit(''); }}/>
    <div className="kb-formula-actions"><button type="button" onClick={() => edit('')}>完成</button></div>
  </div>;
}
