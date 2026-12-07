'use client';

import { Bold, Code, Eye, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Underline, Undo2 } from 'lucide-react';
import { useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from 'react';

const headingLine = /^(#{1,6})[ \t]+(.*)$/;
const blockTags = /^(DIV|P|H[1-6])$/;

function readMarkdown(editor: HTMLDivElement) {
  const lines: string[] = [];
  let inline = '';
  for (const node of editor.childNodes) {
    if (node instanceof HTMLElement && blockTags.test(node.tagName)) {
      if (inline) lines.push(inline);
      inline = '';
      const prefix = /^H[1-6]$/.test(node.tagName) ? `${'#'.repeat(Number(node.tagName[1]))} ` : '';
      const text = node.innerText.replace(/\n$/, '');
      lines.push(prefix + text);
    } else {
      inline += node instanceof HTMLBRElement ? '\n' : node.textContent ?? '';
    }
  }
  if (inline) lines.push(inline);
  return lines.join('\n').replace(/\u00a0/g, ' ');
}

function updateFence(line: string, fence: string) {
  const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!marker) return fence;
  if (!fence) return marker[1];
  return marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim() ? '' : fence;
}

function renderEditor(editor: HTMLDivElement, value: string) {
  let fence = '';
  const blocks = document.createDocumentFragment();
  for (const line of value.split('\n')) {
    const heading = !fence ? line.match(headingLine) : null;
    fence = updateFence(line, fence);
    const block = document.createElement(heading ? `h${heading[1].length}` : 'div');
    const text = heading ? heading[2] : line;
    if (text) block.textContent = text;
    else block.append(document.createElement('br'));
    blocks.append(block);
  }
  editor.replaceChildren(blocks);
}

type Format = 'undo' | 'redo' | 'bold' | 'italic' | 'underline' | 'bullet' | 'numbered' | 'quote' | 'code' | 'link' | 'block';

export interface DiaryFormatting {
  apply: (format: Format, option?: string) => void;
}

export function DiaryBodyEditor({ value, disabled, onChange, label = "正文", ref: formatRef }: {
  label?: string; value: string; disabled: boolean; onChange: (value: string) => void; ref: Ref<DiaryFormatting>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const localValue = useRef<string | undefined>(undefined);
  const savedSelection = useRef<Range | null>(null);

  useLayoutEffect(() => {
    const editor = ref.current;
    if (!editor || localValue.current === value) return;
    renderEditor(editor, value);
    savedSelection.current = null;
    localValue.current = value;
  }, [value]);

  function publish() {
    const editor = ref.current;
    if (!editor) return;
    const value = readMarkdown(editor);
    localValue.current = value;
    onChange(value);
  }

  function rememberSelection() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !ref.current?.contains(selection.anchorNode) ||
      !ref.current.contains(selection.focusNode)) return;
    savedSelection.current = selection.getRangeAt(0).cloneRange();
  }

  useImperativeHandle(formatRef, () => ({
    apply(format, option) {
      const editor = ref.current;
      const selection = window.getSelection();
      if (!editor || !selection || disabled) return;
      rememberSelection();
      editor.focus();
      if (savedSelection.current && editor.contains(savedSelection.current.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(savedSelection.current);
      } else {
        selection.selectAllChildren(editor);
        selection.collapseToEnd();
      }
      if (format === 'undo' || format === 'redo') document.execCommand(format);
      else if (format === 'block' && option) document.execCommand('formatBlock', false, option);
      else if (format === 'bullet' || format === 'numbered' || format === 'quote') {
        if (selection.isCollapsed && selection.rangeCount) {
          let block = selection.anchorNode;
          while (block?.parentNode && block.parentNode !== editor) block = block.parentNode;
          if (block && block !== editor && editor.contains(block)) selection.selectAllChildren(block);
        }
        const line = selection.toString() || '内容';
        const markdown = line.split('\n').map((text, index) => {
          const marker = format === 'bullet' ? '- ' : format === 'quote' ? '> ' : `${index + 1}. `;
          return marker + text.replace(/^(?:[-*+] |\d+\. |> )/, '');
        }).join('\n');
        document.execCommand('insertText', false, markdown);
      } else {
        const text = selection.toString();
        if (format === 'link' && option) {
          const label = (text || '链接').replace(/[\\[\]]/g, '\\$&');
          document.execCommand('insertText', false, `[${label}](<${option}>)`);
        } else {
          const marker = { bold: '**', italic: '*', underline: '++', code: '`' }[format as 'bold' | 'italic' | 'underline' | 'code'];
          if (marker) document.execCommand('insertText', false, `${marker}${text || '文字'}${marker}`);
        }
      }
      rememberSelection();
      if (readMarkdown(editor) !== localValue.current) publish();
    },
  }));

  function formatHeading(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== ' ' || event.nativeEvent.isComposing || !ref.current) return;
    const editor = ref.current;
    const selection = window.getSelection();
    if (!selection?.isCollapsed || !selection.rangeCount) return;
    const caret = selection.getRangeAt(0);
    let block = caret.startContainer;
    if (block === editor) return;
    while (block.parentNode && block.parentNode !== editor) block = block.parentNode;
    if (block.parentNode !== editor || (block instanceof HTMLElement && /^H[1-6]$/.test(block.tagName))) return;

    const prefix = caret.cloneRange();
    prefix.setStart(block, 0);
    const marker = prefix.toString();
    if (!/^#{1,6}$/.test(marker)) return;
    let fence = '';
    for (let node = editor.firstChild; node && node !== block; node = node.nextSibling) {
      for (const line of (node.textContent ?? '').split('\n')) fence = updateFence(line, fence);
    }
    if (fence) return;

    event.preventDefault();
    selection.removeAllRanges();
    selection.addRange(prefix);
    document.execCommand('delete');
    document.execCommand('formatBlock', false, `h${marker.length}`);
    publish();
  }

  return <div ref={ref} className="web-diary-body-editor" role="textbox" aria-label={label}
    data-empty={!value} aria-placeholder="开始写下你的想法…"
    aria-multiline="true" aria-readonly={disabled} contentEditable={!disabled}
    onInput={publish} onKeyDown={formatHeading} onBlur={rememberSelection}
    onPaste={(event) => {
      event.preventDefault();
      const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
      const editor = event.currentTarget;
      const selection = window.getSelection();
      const contents = document.createRange();
      contents.selectNodeContents(editor);
      if (selection && selection.toString() === contents.toString() && text.includes('\n')) {
        renderEditor(editor, text);
        selection.collapse(editor, editor.childNodes.length);
        localValue.current = text;
        onChange(text);
      } else {
        document.execCommand('insertText', false, text);
      }
    }}/>;
}

const commands = [
  ['undo', '撤销', Undo2], ['redo', '重做', Redo2], ['bold', '加粗', Bold], ['italic', '斜体', Italic],
  ['underline', '下划线', Underline], ['bullet', '无序列表', List], ['numbered', '有序列表', ListOrdered],
  ['quote', '引用', Quote], ['code', '行内代码', Code],
] as const;

export function DiaryFormattingToolbar({ disabled, editor, onImage, onPreview }: {
  disabled: boolean; editor: RefObject<DiaryFormatting | null>; onImage: () => void; onPreview: () => void;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  function commandButton([command, label, Icon]: (typeof commands)[number]) {
    return <button key={command} type="button" disabled={disabled} title={label} aria-label={label}
      onMouseDown={(event) => event.preventDefault()} onClick={() => editor.current?.apply(command)}><Icon size={17}/></button>;
  }
  return <div className="web-diary-formatting" role="group" aria-label="文档工具栏">
    {commands.slice(0, 2).map(commandButton)}
    <select aria-label="标题层级" disabled={disabled} value="" onChange={(event) => editor.current?.apply('block', event.target.value)}>
      <option value="" disabled>段落样式</option>
      <option value="div">正文</option>
      {Array.from({ length: 6 }, (_, index) => <option key={index} value={`h${index + 1}`}>标题 {index + 1}</option>)}
    </select>
    {commands.slice(2).map(commandButton)}
    <button type="button" disabled={disabled} title="插入图片" aria-label="插入图片" onClick={onImage}><ImagePlus size={17}/></button>
    <div className="web-diary-link-anchor">
      <button type="button" disabled={disabled} title="插入链接" aria-label="插入链接" aria-expanded={linkOpen}
        onClick={() => setLinkOpen(!linkOpen)}><Link2 size={17}/></button>
      {linkOpen && <form className="web-diary-popover web-diary-link-form" onKeyDown={(event) => {
        if (event.key === 'Escape') setLinkOpen(false);
      }} onSubmit={(event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem('url') as HTMLInputElement;
        const url = new URL(field.value);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          field.setCustomValidity('请输入 HTTP 或 HTTPS 链接。');
          field.reportValidity();
          return;
        }
        editor.current?.apply('link', url.href);
        setLinkOpen(false);
      }}>
        <input type="url" name="url" required autoFocus aria-label="链接地址" placeholder="https://"
          onInput={(event) => event.currentTarget.setCustomValidity('')}/>
        <button disabled={disabled}>插入</button>
      </form>}
    </div>
    <button type="button" disabled={disabled} title="预览正文" aria-label="预览正文" onClick={onPreview}><Eye size={17}/></button>
  </div>;
}
