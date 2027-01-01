import MarkdownIt from 'markdown-it';
import math from '@vscode/markdown-it-katex';
import { textMarks } from '@/components/TextMarks';

export const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(textMarks).use(math, { throwOnError: false });
