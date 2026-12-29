import MarkdownIt from 'markdown-it';
import type { Library } from '@/lib/v1-types';
import { append } from './model';

const parser = new MarkdownIt();

// Only inspect top-level fences. Quoted examples and unmarked partial snippets remain code.
export function extractDemos(d: Library) {
  for (const owner of [...d.blocks]) {
    if (owner.window || owner.ref || owner.source || (owner.kind && owner.kind !== 'text') ||
        !/<html[\s>]|交互演示/i.test(owner.text)) continue;
    const lines = owner.text.split(/\r?\n/);
    const parts: {start:number; end:number; html:string; name:string; css:string; js:string}[] = [];
    const tokens = parser.parse(owner.text, {});
    for (const [index,token] of tokens.entries()) {
      if (token.type !== 'fence' || token.level || !token.map || !/^html$/i.test(token.info.trim())) continue;
      const [from,end] = token.map;
      const html = token.content.trim();
      if (!lines[end-1].trim().startsWith(token.markup)) continue;
      let start = from;
      while (start > 0 && !lines[start-1].trim()) start--;
      const marker = lines[start-1]?.trim().match(/^(?:\*\*)?交互演示[：:]\s*(.+?)(?:\*\*)?$/);
      if (marker) start--;
      else if (!/^(?:<!doctype html>\s*)?<html[\s>][\s\S]*<\/html>$/i.test(html) || !/<script[\s>]/i.test(html)) continue;
      const name = marker?.[1] || html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '交互演示';
      const css=tokens[index+1], js=tokens[index+2];
      const bundle=marker && css?.type==='fence' && css.info.trim()==='css' &&
        js?.type==='fence' && js.info.trim()==='js' && js.map && lines[js.map[1]-1].trim().startsWith(js.markup);
      parts.push({start,end:bundle ? js.map![1] : end,html,name:name.trim(),
        css:bundle ? css.content.replace(/\n$/,'') : '', js:bundle ? js.content.replace(/\n$/,'') : ''});
    }
    if (!parts.length) continue;
    const intro = lines.slice(0,parts[0].start).join('\n').trimEnd();
    owner.text = intro;
    let cursor = owner;
    function child(text:string) {
      const item = append(d,owner.page,text,owner.id);
      item.place=owner.place;
      item.region=owner.region;
      item.spatial=owner.spatial;
      item.display=owner.display;
      d.blocks.pop();
      d.blocks.splice(d.blocks.indexOf(cursor)+1,0,item);
      cursor=item;
      return item;
    }
    parts.forEach(({end,name,html,css,js},i)=>{
      const demo = i===0 && !intro && !owner.title ? owner : child(name);
      Object.assign(demo,{kind:'demo',text:name,html,css,js,heading:false});
      Object.assign(demo.canvas,{width:620,height:480});
      const rest=lines.slice(end,parts[i+1]?.start).join('\n').trim();
      if(rest)child(rest);
    });
  }
}
