'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, PenLine, Search, Tag, X } from 'lucide-react';
import { useDemo } from '@/features/growth/provider';

/** User 级入口；GrowthRecord 后端未实施时，严格限定为会话内记录。 */
export function Journal() {
  const { journals, publishJournal } = useDemo();
  const [content, setContent] = useState('');
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState('');
  const [writing, setWriting] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const visible = useMemo(() => journals.filter(entry => `${entry.content} ${(entry.tags ?? []).join(' ')}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [journals, query]);
  const current = visible.find(entry => entry.id === selected) ?? visible[0] ?? null;
  function publish() { if (!content.trim()) return; publishJournal(content, tag.trim() ? [tag.trim()] : [], [], []); setContent(''); setTag(''); setWriting(false); setSelected(null); }

  return <div className="editorial-page journal-page journal-global-page">
    <header className="editorial-header"><span className="eyebrow">A PLACE FOR YOUR OWN WORDS</span><h1>随笔</h1><p>不必先建立目标。先把此刻想留下的事写下来。</p></header>
    <div className="journal-limit" role="status"><span><CalendarDays size={16}/>随笔的正式云端保存正在接入</span><p>当前内容只保留在本次页面会话中；刷新、退出或换设备前，请另存重要文字。</p></div>
    <section className="journal-toolbar" aria-label="随笔操作"><label className="journal-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索本次记录" /></label><button className="primary-button" onClick={() => setWriting(true)}><PenLine size={16}/>新建随笔</button></section>
    {writing && <section className="journal-composer journal-global-composer"><header><div><span className="eyebrow">NEW NOTE</span><h2>写下此刻</h2></div><button className="icon-button" aria-label="关闭编辑器" onClick={() => setWriting(false)}><X size={17}/></button></header><textarea autoFocus value={content} onChange={event => setContent(event.target.value)} maxLength={10000} placeholder="不必写得完整，先从一句话开始。" aria-label="随笔内容" /><footer><label><Tag size={15}/><input value={tag} onChange={event => setTag(event.target.value)} maxLength={16} placeholder="标签（可选）" /></label><button className="primary-button" disabled={!content.trim()} onClick={publish}>仅保存到本次会话</button></footer></section>}
    <div className="journal-reading-layout"><section className="journal-list" aria-label="本次会话的随笔"><header><h2>本次记录 <small>{visible.length} 篇</small></h2><span>按创建顺序</span></header>{!visible.length && <div className="empty-note"><PenLine size={24}/><p>{query ? '没有匹配的记录。' : '这里还没有记录。写下第一篇随笔吧。'}</p></div>}{visible.map(entry => <button key={entry.id} className={`journal-list-item ${current?.id === entry.id ? 'selected' : ''}`} onClick={() => setSelected(entry.id)}><time>{entry.date}</time><div><h3>{entry.content.split('\n')[0]}</h3><p>{entry.content}</p><div className="journal-tags">{entry.tags?.map(item => <span key={item}>{item}</span>)}</div></div></button>)}</section><article className="journal-reader" aria-label="随笔阅读区">{current ? <><time>{current.date}</time><h2>{current.content.split('\n')[0]}</h2><p className="journal-full-text">{current.content}</p><div className="journal-tags">{current.tags?.map(item => <span key={item}>{item}</span>)}</div></> : <div className="journal-reader-empty"><PenLine size={28}/><h2>让想法有个落点</h2><p>在左侧选择一篇随笔，或新建一篇记录。</p></div>}</article></div>
  </div>;
}
