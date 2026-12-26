import { useMemo, useState } from 'react';
import type { NoteBlock } from '@/lib/v1-types';
import { useDesk } from './desk';
import { blockBy } from './model';

export const demoSeed = {
  html: '<div class="card">\n  <h3>你好，知途</h3>\n  <button id="counter">点我 +1</button>\n  <p>点击次数：<span id="count">0</span></p>\n</div>',
  css: 'body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: sans-serif; background: #f6f2ff; }\n.card { padding: 22px 26px; border-radius: 14px; background: white; box-shadow: 0 8px 30px #31205c1a; text-align: center; }\nbutton { padding: 8px 14px; border: 0; border-radius: 8px; background: #7b61c9; color: white; cursor: pointer; }\nbutton:hover { filter: brightness(.94); }',
  js: 'let count = 0;\ndocument.querySelector("#counter").addEventListener("click", () => {\n  count += 1;\n  document.querySelector("#count").textContent = String(count);\n});',
};

function buildDocument(html: string, css: string, js: string) {
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>
<body>${html}<script>${js}<\/script></body>
</html>`;
}

export function Demo({ title = '', html = '', css = '', js = '' }: {
  title?: string; html?: string; css?: string; js?: string;
}) {
  const source = useMemo(() => buildDocument(html, css, js), [html, css, js]);
  return <div className="kb-demo">
    {title.trim() && <strong className="kb-demo-title">{title}</strong>}
    <iframe className="kb-demo-frame" title={title.trim() || '交互演示'} sandbox="allow-scripts allow-modals allow-forms" srcDoc={source}/>
  </div>;
}

const tabs = [['preview', '预览'], ['html', 'HTML'], ['css', 'CSS'], ['js', 'JS']] as const;

export function DemoEditor({ b }: { b: NoteBlock }) {
  const { d, change, edit } = useDesk();
  const live = blockBy(d, b.id) ?? b;
  const [title, setTitle] = useState(live.text || '交互演示');
  const [html, setHtml] = useState(live.html || '');
  const [css, setCss] = useState(live.css || '');
  const [js, setJs] = useState(live.js || '');
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('preview');
  function stash(patch: Partial<NoteBlock>) {
    change(next => {
      const item = blockBy(next, b.id);
      if (item) Object.assign(item, patch);
    });
  }
  const value = tab === 'html' ? html : tab === 'css' ? css : js;
  function write(code: string) {
    if (tab === 'html') { setHtml(code); stash({ html: code }); }
    else if (tab === 'css') { setCss(code); stash({ css: code }); }
    else { setJs(code); stash({ js: code }); }
  }
  return <div className="kb-demo-editor nodrag nowheel nopan">
    <input className="kb-demo-name" aria-label="演示名称" value={title}
      onChange={event => { setTitle(event.target.value); stash({ text: event.target.value }); }}/>
    <div className="kb-demo-tabs">
      {tabs.map(([key, name]) => <button key={key} type="button" aria-pressed={tab === key}
        onClick={() => setTab(key)}>{name}</button>)}
    </div>
    <div className="kb-demo-body">
      {tab === 'preview' ? <Demo html={html} css={css} js={js}/> :
        <textarea aria-label={`${tab.toUpperCase()} 代码`} value={value} spellCheck={false}
          onChange={event => write(event.target.value)}/>}
    </div>
    <div className="kb-demo-actions"><button type="button" onClick={() => edit('')}>完成</button></div>
  </div>;
}
