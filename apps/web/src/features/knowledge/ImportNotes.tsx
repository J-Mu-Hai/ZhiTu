import { useMemo, useState } from 'react';
import { FileUp } from 'lucide-react';
import { parseImport } from './markdown';
import { ancestors, title } from './model';
import { useDesk } from './desk';

export function ImportNotes({ close }: { close: () => void }) {
  const { d, p, change, select, edit } = useDesk();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [split, setSplit] = useState(false);
  const preview = useMemo(() => {
    try { return parseImport(text, p.section, split, name); }
    catch (e) { return (e as Error).message; }
  }, [text, p.section, split, name]);
  const demos = typeof preview === 'string' ? 0 : preview.blocks.filter(b=>b.kind==='demo').length;
  const repeated = typeof preview !== 'string' && preview.pages.some(a => d.pages.some(
    b => (a.origin && a.origin === b.origin) || a.title === b.title));
  return <>
    <h2>导入 Markdown</h2>
    <label className="kb-file"><FileUp size={16}/>{name || '选择 .md 文件'}
      <input type="file" accept=".md,.markdown,.txt" onChange={async e => {
        const file = e.target.files?.[0];
        if (file) { setName(file.name.replace(/\.[^.]+$/, '')); setText(await file.text()); }
      }}/>
    </label>
    <textarea autoFocus aria-label="Markdown 原文" rows={9} value={text}
      placeholder="粘贴 Markdown，支持 zt:page、zt:block、zt:canvas、zt:link" onChange={e => setText(e.target.value)}/>
    <label><input type="checkbox" checked={split} onChange={e => setSplit(e.target.checked)}/> 普通 Markdown 按标题拆页</label>
    {typeof preview === 'string' ? <p role="alert">{text && preview}</p> : <>
      <strong>导入预览 · {preview.pages.length} 页 · {preview.blocks.filter(b => b.window).length} 个窗口 · {preview.links.length + (preview.pages.some(i => i.origin) ? preview.blocks.filter(b => b.parent).length : 0)} 条关系</strong>
      <div className="kb-list">{preview.pages.map(page => <div key={page.id} style={{paddingLeft: ancestors(preview.pages, page).length * 18}}>{title(page)}</div>)}</div>
      {demos>0 && <p>包含 {demos} 个交互演示，确认后将在隔离窗口运行脚本。请只导入可信来源的演示。</p>}
      {repeated && <p role="alert">存在同名页面或重复 ID，将新建副本，保留原页。</p>}
    </>}
    <button className="primary" disabled={typeof preview === 'string'} onClick={() => {
      if (typeof preview === 'string') return;
      change(next => {
        next.pages.push(...preview.pages);
        next.blocks.push(...preview.blocks);
        next.links.push(...preview.links);
        next.current = preview.current;
      });
      select([]); edit(''); close();
    }}>确认导入</button>
  </>;
}
