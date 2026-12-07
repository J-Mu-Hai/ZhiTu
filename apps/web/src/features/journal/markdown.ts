import MarkdownIt from 'markdown-it';

export interface DiaryHeading {
  /** Stable DOM id used by both the preview and the outline. */
  id: string;
  level: number;
  text: string;
}

export interface RenderedDiary {
  html: string;
  headings: DiaryHeading[];
}

/**
 * Render the diary Markdown and derive its table of contents from the same token
 * stream. Parsing tokens (instead of scanning lines with a regex) is what keeps a
 * `#` inside a fenced code block out of the outline; numbering the headings by
 * position keeps duplicate titles independently targetable.
 *
 * `html: false` is deliberate: the editor is user-authored content, and raw HTML
 * is not part of the V0.1 document model.
 */
export function renderDiaryMarkdown(source: string): RenderedDiary {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
  md.inline.ruler.before('emphasis', 'diary_underline', (state, silent) => {
    if (!state.src.startsWith('++', state.pos)) return false;
    const end = state.src.indexOf('++', state.pos + 2);
    if (end <= state.pos + 2 || end >= state.posMax) return false;
    const content = state.src.slice(state.pos + 2, end);
    if (content.includes('\n') || content.trim() !== content) return false;
    if (!silent) {
      state.push('underline_open', 'u', 1);
      state.push('text', '', 0).content = content;
      state.push('underline_close', 'u', -1);
    }
    state.pos = end + 2;
    return true;
  });
  const tokens = md.parse(source, {});
  const headings: DiaryHeading[] = [];

  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open') return;
    const inline = tokens[index + 1];
    const text = (inline?.children ?? [])
      .filter((child) => child.type === 'text' || child.type === 'code_inline')
      .map((child) => child.content)
      .join('')
      .trim() || inline?.content.trim() || '未命名标题';
    const id = `diary-heading-${headings.length + 1}`;
    token.attrSet('id', id);
    headings.push({ id, level: Number(token.tag.slice(1)), text });
  });

  return { html: md.renderer.render(tokens, md.options, {}), headings };
}
