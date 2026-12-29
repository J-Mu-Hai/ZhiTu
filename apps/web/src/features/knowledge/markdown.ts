import { extractDemos } from './demoImport';
import { arrange } from './arrange';
import type { Library, NoteBlock, NotePage } from '@/lib/v1-types';
import { addPage, append, connect, heading } from './model';

function lines(text: string) {
  let fence = '';
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((value, index) => {
    const code = !!fence;
    const token = /^ {0,3}(`{3,}|~{3,})/.exec(value)?.[1];
    if (token && !fence) fence = token;
    else if (token?.startsWith(fence) && value.trim() === token) fence = '';
    return { value, line: index + 1, code };
  });
}

export function chunks(text: string) {
  const parts: string[][] = [];
  for (const { value, code } of lines(text)) {
    if (!parts.length || (!code && heading(value))) parts.push([]);
    parts.at(-1)!.push(value);
  }
  return parts.map(p => p.join('\n')).filter(p => p.trim());
}

export function splitHeadings(d: Library, block: NoteBlock) {
  if (block.source?.shared || block.ref || block.window) return;
  const parts = chunks(block.text);
  if (parts.length <= 1) return;
  const stack = heading(parts[0]) ? [block] : [];
  block.text = parts.shift()!;
  let cursor = block;
  for (const part of parts) {
    while (stack.length && heading(stack.at(-1)!.text) >= heading(part)) stack.pop();
    const b = append(d, block.page, part, stack.at(-1)?.id || block.parent);
    b.place = block.place; b.spatial=block.spatial;
    b.region = block.region;
    b.display = block.display;
    d.blocks.pop();
    d.blocks.splice(d.blocks.indexOf(cursor) + 1, 0, b);
    cursor = b;
    stack.push(b);
  }
}

function fail(line: number, message: string): never {
  throw Error('第 ' + line + ' 行 · ' + message);
}

const valid = (id: string) => /^[a-z][a-z0-9_-]{0,39}$/.test(id);

// Build in isolation. Only confirmation merges the result into an open library.
export function parseImport(text: string, section: string, split: boolean, filename = '') {
  const imported = parsePages(text,section,split,filename);
  extractDemos(imported);
  for (const page of imported.pages) arrange(imported,page.id);
  return imported;
}

function parsePages(text:string,section:string,split:boolean,filename:string) {
  const d: Library = { current: '', books: [], sections: [], pages: [], blocks: [], links: [] };
  if (!text.trim()) throw Error('请粘贴 Markdown 或选择文件。');
  const input = lines(text);
  const structured = input.some(r => !r.code && /<!--\s*zt:/.test(r.value));
  if (!structured) {
    const parts = chunks(text);
    const first = parts[0].match(/^#\s+([^\n]+)/);
    const root = addPage(d, section, first?.[1].trim() || filename || '导入笔记');
    if (first) parts[0] = parts[0].slice(first[0].length).trimStart();
    const levels: {depth: number; page: NotePage}[] = [{ depth: 0, page: root }];
    if (split) {
      for (const part of parts) {
        const depth = heading(part);
        if (!depth) { if (part.trim()) append(d, root.id, part); continue; }
        while (levels.at(-1)!.depth >= depth) levels.pop();
        const parent = levels.at(-1)!.page;
        const [name, ...body] = part.split('\n');
        const page = addPage(d, section, name.replace(/^#+\s+/, ''), parent.id);
        append(d, parent.id).window = page.id;
        append(d, page.id, body.join('\n'));
        levels.push({ depth, page });
      }
    } else {
      splitHeadings(d, append(d, root.id, parts.join('\n').trimStart()));
    }
    d.current = root.id;
    return d;
  }

  const pages = new Map<string, NotePage>();
  const blocks = new Map<string, NoteBlock>();
  const windows: { b: NoteBlock; target: string; line: number }[] = [];
  const links: { page: string; args: string[]; line: number }[] = [];
  let page: NotePage | undefined, block: NoteBlock | undefined;
  for (let i = 0; i < input.length; i++) {
    const { value, line, code } = input[i];
    if (code || !/<!--\s*zt:/.test(value)) {
      if (!page && value.trim()) fail(line, '请先声明页面。');
      if (!page || (!block && !value.trim())) continue;
      if (!block) block = append(d, page.id);
      block.text += (block.text ? '\n' : '') + value;
      continue;
    }
    const directive = /^\s*<!-- zt:(page|block|canvas|link) (.+?) -->\s*$/.exec(value);
    if (!directive) fail(line, '指令格式错误，需单独占一行并保留空格。');
    const [, kind, fields] = directive;
    const args = fields.split(/ +/);
    const [id, parent] = args;
    if (!valid(id)) fail(line, 'ID 格式错误。');
    block = undefined;
    if (kind === 'page') {
      if (args.length > 2 || (parent && !pages.has(parent))) fail(line, '请先声明正确的父页。');
      if (pages.has(id)) fail(line, '重复页面 ID ' + id);
      const name = input[++i]?.value.match(/^#\s+(.+)$/)?.[1].trim();
      if (!name) fail(line + 1, '页面声明后需要一级标题。');
      page = addPage(d, section, name, pages.get(parent)?.id);
      page.origin = id;
      pages.set(id, page);
      if (!d.current) d.current = page.id;
      continue;
    }
    if (!page) fail(line, '请先声明页面。');
    if (kind === 'link') {
      if (![3,4].includes(args.length) || (args.length===4 && !['->','--','..'].includes(args[3])) || !valid(args[2]) || !/^\S{1,10}$/u.test(parent)) fail(line, '关系或目标 ID 格式错误。');
      links.push({ page: page.id, args, line });
    } else {
      if (args.length !== 1) fail(line, '只允许一个 ID。');
      if (kind === 'canvas') {
        const b = append(d, page.id);
        b.display = '嵌入画布';
        windows.push({ b, target: id, line });
      } else {
        const key = page.id + '/' + id;
        if (blocks.has(key)) fail(line, '重复块 ID ' + id);
        block = append(d, page.id);
        blocks.set(key, block);
      }
    }
  }
  for (const { b, target, line } of windows) {
    const child = pages.get(target);
    if (!child || child.parent !== b.page) fail(line, '画布必须指向直属子页 ' + target);
    b.window = child.id;
  }
  for (const { page, args: [start, name, end, direction], line } of links) {
    const a = blocks.get(page + '/' + start), b = blocks.get(page + '/' + end);
    if (!a || !b) fail(line, '本页找不到块 ' + (!a ? start : end));
    try {
      // Only legacy three-field imports used 包含 as the direction flag.
      connect(d, a.id, b.id, name, direction ? direction==='->' : name!=='包含', direction==='..');
    }
    catch (error) { fail(line, (error as Error).message); }
  }
  return d;
}
