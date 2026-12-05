'use client';

import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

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

export function DiaryBodyEditor({ value, disabled, onChange }: {
  value: string; disabled: boolean; onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const localValue = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const editor = ref.current;
    if (!editor || localValue.current === value) return;
    renderEditor(editor, value);
    localValue.current = value;
  }, [value]);

  function publish() {
    const editor = ref.current;
    if (!editor) return;
    const value = readMarkdown(editor);
    localValue.current = value;
    onChange(value);
  }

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

  return <div ref={ref} className="web-diary-body-editor" role="textbox" aria-label="正文"
    aria-multiline="true" aria-readonly={disabled} contentEditable={!disabled}
    onInput={publish} onKeyDown={formatHeading}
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
