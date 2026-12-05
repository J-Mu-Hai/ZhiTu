'use client';

import { WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';
import { ArrowUp, ChevronDown, ListTree, Plus, Tag } from 'lucide-react';

import { useContext, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { uploadAsset, v1Fetch, webAuth } from '@/lib/v1-api';
import type { DiaryEntry, DiaryWrite, TagEntry, TagListItem } from '@/lib/v1-types';
import { renderDiaryMarkdown, type DiaryHeading } from './markdown';
import { DiaryBodyEditor } from './DiaryBodyEditor';

const localDate = (timezone: string) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

interface Draft {
  id?: string;
  revision?: number;
  key?: string;
  values: DiaryWrite;
}

type ListItem = Omit<DiaryEntry, 'content'>;
type DiaryPage = { items: ListItem[]; next_cursor: string | null };
type TagPage = { items: TagListItem[]; next_cursor: string | null };

type OutlineHeading = DiaryHeading & { children: OutlineHeading[] };

function buildOutline(headings: DiaryHeading[]) {
  const roots: OutlineHeading[] = [];
  const parents: OutlineHeading[] = [];
  for (const heading of headings) {
    while (parents.length && parents[parents.length - 1].level >= heading.level) parents.pop();
    const node = { ...heading, children: [] };
    (parents[parents.length - 1]?.children ?? roots).push(node);
    parents.push(node);
  }
  return roots;
}

function diaryPath(date: string, cursor?: string, tagId?: string, search?: string): `/${string}` {
  const query = new URLSearchParams();
  if (date) { query.set('date_from', date); query.set('date_to', date); }
  if (tagId) query.append('tag_ids', tagId);
  if (search) query.set('q', search);
  if (cursor) query.set('cursor', cursor);
  return `/diaries?${query}`;
}

export function WebJournal({ focusDiaryId }: { focusDiaryId?: string }) {
  const sidebar = useContext(WorkspaceSidebarTarget);
  const [diaries, setDiaries] = useState<ListItem[]>([]);
  const [tags, setTags] = useState<TagListItem[]>([]);
  const [filterDate, setFilterDate] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [searchText, setSearchText] = useState('');
  const [newTag, setNewTag] = useState('');
  const [sidebarTagName, setSidebarTagName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);
  const [manageTag, setManageTag] = useState('');
  const [renameText, setRenameText] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [timezone, setTimezone] = useState('Asia/Shanghai');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState(false);
  const [sidebarView, setSidebarView] = useState<'date' | 'tags' | 'outline'>('date');
  const [activeHeading, setActiveHeading] = useState('');
  const [closedHeadings, setClosedHeadings] = useState<ReadonlySet<string>>(new Set());
  const [diaryCount, setDiaryCount] = useState<number | null>(null);
  const [pendingHeading, setPendingHeading] = useState<string | null>(null);
  const [autoState, setAutoState] = useState<'idle' | 'saving' | 'saved' | 'conflict'>('idle');
  const previewRef = useRef<HTMLElement | null>(null);
  const imageInput = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const busyRef = useRef(false);
  const rendered = useMemo(
    () => renderDiaryMarkdown(draft?.values.content ?? ''),
    [draft?.values.content],
  );
  const outline = useMemo(() => buildOutline(rendered.headings), [rendered.headings]);

  useEffect(() => {
    let active = true;
    Promise.all([
      v1Fetch<DiaryPage>(diaryPath(filterDate, undefined, filterTag, filterQuery)),
      webAuth.settings(),
      v1Fetch<TagPage>('/tags'),
    ]).then(([page, settings, tagPage]) => {
      if (!active) return;
      setDiaries(page.data.items);
      setCursor(page.data.next_cursor);
      if (!filterDate && !filterTag && !filterQuery) {
        setDiaryCount(page.data.next_cursor ? null : page.data.items.length);
      }
      setTimezone(settings.data.timezone);
      setTags(tagPage.data.items);
    }).catch(() => { if (active) setError('暂时无法读取日记。'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filterDate, filterTag, filterQuery, reload]);

  useEffect(() => {
    if (!preview || !pendingHeading) return;
    const node = document.getElementById(pendingHeading);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setPendingHeading(null);
  }, [preview, pendingHeading, rendered.html]);

  useEffect(() => {
    if (!preview) return;
    const container = previewRef.current;
    if (!container) return;
    const scroller = container.closest('main');
    const sync = () => {
      let current = '';
      const threshold = Math.max(scroller?.getBoundingClientRect().top ?? 0, 0) + 104;
      container.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6').forEach((node) => {
        if (node.getBoundingClientRect().top <= threshold) current = node.id;
      });
      setActiveHeading(current);
    };
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    scroller?.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('scroll', sync);
      scroller?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [preview, rendered.html]);

  useEffect(() => { draftRef.current = draft; }, [draft]);
  useEffect(() => { busyRef.current = busy; }, [busy]);

  useEffect(() => {
    if (!draft?.id || !dirtyRef.current || busy) return;
    const timer = window.setTimeout(() => { void autosave(); }, 900);
    return () => window.clearTimeout(timer);
  }, [draft?.id, draft?.values, draft?.revision, busy]);

  useEffect(() => {
    if (!focusDiaryId) return;
    const controller = new AbortController();
    v1Fetch<DiaryEntry>(`/diaries/${encodeURIComponent(focusDiaryId)}`, { signal: controller.signal })
      .then(({ data }) => {
        setDraft({ id: data.id, revision: data.revision, values: {
          title: data.title, content: data.content, diary_date: data.diary_date,
          tag_ids: data.tags?.map(({ id }) => id), ai_access: data.ai_access,
        } });
        setPreview(true);
      }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [focusDiaryId]);

  async function autosave() {
    const current = draftRef.current;
    if (!current?.id || !dirtyRef.current || savingRef.current || busyRef.current) return;
    const sent = current.values;
    savingRef.current = true;
    setAutoState('saving');
    try {
      const { data: { csrf_token } } = await webAuth.csrf();
      const response = await v1Fetch<DiaryEntry>(`/diaries/${current.id}`, {
        method: 'PATCH', body: sent, csrfToken: csrf_token, ifMatch: `"${current.revision}"`,
      });
      setDraft((now) => now && now.id === current.id
        ? { ...now, revision: response.data.revision }
        : now);
      if (draftRef.current?.values === sent) dirtyRef.current = false;
      setAutoState('saved');
      setError('');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 412) {
        dirtyRef.current = false;
        setAutoState('conflict');
        setError('这篇日记已在别处更新，当前输入仍保留。请核对后再保存。');
      } else {
        setAutoState('idle');
        setError('自动保存失败，内容仍在编辑框中。');
      }
    } finally {
      savingRef.current = false;
    }
  }

  async function action(run: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await run(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败，请重试。'); }
    finally { setBusy(false); }
  }

  function edit(entry: DiaryEntry, resetView = true) {
    setConfirmDelete(false);
    setNotice('');
    dirtyRef.current = false;
    setAutoState('idle');
    setDraft({ id: entry.id, revision: entry.revision, values: {
      title: entry.title, content: entry.content, diary_date: entry.diary_date,
      ai_access: entry.ai_access, tag_ids: (entry.tags ?? []).map((tag) => tag.id),
    } });
    if (resetView) {
      setPreview(true);
      setClosedHeadings(new Set());
      setActiveHeading('');
      setPendingHeading(null);
    }
  }

  function change(values: Partial<DiaryWrite>) {
    dirtyRef.current = true;
    setAutoState('idle');
    setDraft((current) => current && {
      ...current, key: current.id ? undefined : crypto.randomUUID(), values: { ...current.values, ...values },
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    dirtyRef.current = false;
    setAutoState('idle');
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const response = draft.id
        ? await v1Fetch<DiaryEntry>(`/diaries/${draft.id}`, {
          method: 'PATCH', body: draft.values, csrfToken: csrf_token, ifMatch: `"${draft.revision}"`,
        })
        : await v1Fetch<DiaryEntry>('/diaries', {
          method: 'POST', body: draft.values, csrfToken: csrf_token, idempotencyKey: draft.key,
        });
      edit(response.data, false);
      setReload((value) => value + 1);
      setNotice('日记已保存');
    });
  }

  function remove() {
    if (!draft?.id) return;
    const { id, revision } = draft;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/diaries/${id}`, { method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${revision}"` });
      setDiaries((items) => items.filter((entry) => entry.id !== id));
      dirtyRef.current = false;
      setAutoState('idle');
      setDraft(null);
      setConfirmDelete(false);
      setNotice('日记已删除');
    });
  }

  function applyFilter(update: () => void) {
    update();
    setCursor(null);
    setDiaries([]);
    setLoading(true);
    setError('');
  }

  function renderOutline(nodes: OutlineHeading[]) {
    return <ol>{nodes.map(({ id, text, children }) => {
      const open = !closedHeadings.has(id);
      return <li key={id}>
        <div className="web-diary-outline-row">
          {children.length > 0 && <button type="button" className="web-diary-outline-toggle"
            aria-label={`${open ? '收起' : '展开'} ${text}`} aria-expanded={open}
            onClick={() => setClosedHeadings((previous) => {
              const next = new Set(previous);
              if (open) next.add(id);
              else next.delete(id);
              return next;
            })}><ChevronDown size={16}/></button>}
          <button type="button" disabled={busy} aria-current={activeHeading === id ? 'location' : undefined}
            onClick={() => { setPendingHeading(id); setPreview(true); }}>{text}</button>
        </div>
        {open && children.length > 0 && renderOutline(children)}
      </li>;
    })}</ol>;
  }

  function toggleTag(id: string, checked: boolean) {
    const current = draft?.values.tag_ids ?? [];
    change({
      tag_ids: checked
        ? [...new Set([...current, id])]
        : current.filter((tagId) => tagId !== id),
    });
  }

  function insertImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !draft) return;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const asset = await uploadAsset(file, csrf_token);
      const current = draftRef.current?.values.content ?? '';
      const separator = current && !current.endsWith('\n') ? '\n' : '';
      change({ content: `${current}${separator}![${asset.file_name}](${asset.download_url})\n` });
      setNotice('图片已插入');
    });
  }

  function addTag(input: string, attach: boolean) {
    const name = input.trim();
    if (!name) return;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      let tag: TagEntry;
      try {
        tag = (await v1Fetch<TagEntry>('/tags', {
          method: 'POST', body: { name }, csrfToken: csrf_token,
        })).data;
      } catch (reason) {
        if (!(reason instanceof ApiError) || reason.status !== 409) throw reason;
        const page = await v1Fetch<TagPage>('/tags');
        const existing = page.data.items.find(
          (item) => item.name.toLowerCase() === name.toLowerCase(),
        );
        if (!existing) throw reason;
        setTags(page.data.items);
        tag = existing;
      }
      setTags((items) => items.some((item) => item.id === tag.id)
        ? items
        : [...items, { ...tag, diary_count: 0 }]);
      if (attach && draftRef.current) {
        change({ tag_ids: [...new Set([...(draftRef.current.values.tag_ids ?? []), tag.id])] });
        setNewTag('');
      } else {
        setSidebarTagName('');
        setCreatingTag(false);
        setNotice('标签已创建');
      }
    });
  }

  function renameTag() {
    const target = tags.find((tag) => tag.id === manageTag);
    const name = renameText.trim();
    if (!target || !name) return;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const updated = (await v1Fetch<TagEntry>(`/tags/${target.id}`, {
        method: 'PATCH', body: { name }, csrfToken: csrf_token,
      })).data;
      setTags((items) => items.map((item) => item.id === updated.id
        ? { ...item, name: updated.name, color: updated.color }
        : item));
      setRenameText('');
      setReload((value) => value + 1);
      setNotice('标签已重命名');
    });
  }

  function removeTag() {
    const target = tags.find((tag) => tag.id === manageTag);
    if (!target) return;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/tags/${target.id}`, { method: 'DELETE', csrfToken: csrf_token });
      setTags((items) => items.filter((item) => item.id !== target.id));
      setManageTag('');
      setDraft((current) => current ? {
        ...current,
        values: {
          ...current.values,
          tag_ids: (current.values.tag_ids ?? []).filter((id) => id !== target.id),
        },
      } : current);
      if (filterTag === target.id) applyFilter(() => setFilterTag(''));
      else setReload((value) => value + 1);
      setNotice('标签已删除，日记正文保留');
    });
  }

  return <section className="web-workspace-module web-journal">
    <WorkspaceSidebar>
    <div className="web-diary-views" role="group" aria-label="日记侧栏视图">
      {([['date', '日期'], ['tags', '标签'], ['outline', '目录']] as const).map(([value, label]) =>
        <button key={value} type="button" aria-pressed={sidebarView === value}
          onClick={() => {
            setSidebarView(value);
            if (value === 'date' && filterTag) applyFilter(() => setFilterTag(''));
            if (value === 'tags' && (filterDate || filterQuery)) applyFilter(() => {
              setFilterDate(''); setFilterQuery(''); setSearchText('');
            });
          }}>{label}</button>)}
    </div>
    {sidebarView !== 'outline' && <>
    {sidebarView === 'date' && <div className="web-diary-filters">
      <label>筛选日期<input type="date" value={filterDate} disabled={busy} onChange={(event) => {
        applyFilter(() => setFilterDate(event.target.value));
      }}/></label>
      <label>搜索日记<input aria-label="搜索日记" value={searchText} disabled={busy}
        onChange={(event) => setSearchText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            applyFilter(() => setFilterQuery(searchText.trim()));
          }
        }}/></label>
      <button type="button" disabled={busy}
        onClick={() => applyFilter(() => setFilterQuery(searchText.trim()))}>搜索</button>
    </div>}
    <button className="web-diary-add" disabled={busy || loading} onClick={() => {
      setNotice(''); setConfirmDelete(false); setPreview(false); setActiveHeading(''); setPendingHeading(null);
      setClosedHeadings(new Set());
      dirtyRef.current = false; setAutoState('idle');
      setDraft({ key: crypto.randomUUID(), values: {
        title: '', diary_date: localDate(timezone), content: '',
        tag_ids: sidebarView === 'tags' && filterTag ? [filterTag] : [],
      } });
    }}><Plus size={17}/> 新建日记</button>
    {sidebarView === 'tags' && <>
      <button type="button" className="web-diary-add web-diary-add-tag" disabled={busy}
        aria-expanded={creatingTag} onClick={() => setCreatingTag(!creatingTag)}><Plus size={17}/> 新建标签</button>
      {creatingTag && <form className="web-diary-sidebar-tag-form" onSubmit={(event) => {
        event.preventDefault();
        addTag(sidebarTagName, false);
      }}>
        <input aria-label="标签名称" autoFocus maxLength={40} value={sidebarTagName} disabled={busy}
          onChange={(event) => setSidebarTagName(event.target.value)}/>
        <button disabled={busy || !sidebarTagName.trim()}>创建标签</button>
      </form>}
      <ul className="web-diary-tag-list" aria-label="按标签筛选">
      {[{ id: '', name: '全部', diary_count: diaryCount }, ...tags].map((tag) => <li key={tag.id}>
        <button type="button" aria-label={tag.name} aria-pressed={filterTag === tag.id} disabled={busy}
          onClick={() => { if (filterTag !== tag.id) applyFilter(() => setFilterTag(tag.id)); }}>
          <Tag size={17}/><span>{tag.name}</span><small>{tag.diary_count}</small>
        </button>
      </li>)}
    </ul></>}
    {loading && <p role="status">正在读取日记…</p>}
    {!loading && error && <button disabled={busy} onClick={() => {
      setLoading(true); setError(''); setReload((value) => value + 1);
    }}>重新读取列表</button>}
    {!loading && !error && !diaries.length && !draft && <p>暂无日记</p>}
    {diaries.length > 0 && <ul className="web-diary-list" aria-label="日记列表">
      {diaries.map((entry) => <li key={entry.id}>
        <button disabled={busy} aria-label={`${entry.title} · ${entry.diary_date}`}
          aria-current={draft?.id === entry.id ? 'true' : undefined} onClick={() => void action(async () => {
          const { data } = await v1Fetch<DiaryEntry>(`/diaries/${entry.id}`);
          edit(data);
          document.getElementById('diary-document-top')?.closest('main')?.scrollTo({ top: 0 });
        })}><time>{entry.diary_date}</time><span>{entry.title}</span></button>
      </li>)}
    </ul>}
    {cursor && <button disabled={busy} onClick={() => void action(async () => {
      const { data } = await v1Fetch<DiaryPage>(diaryPath(filterDate, cursor, filterTag, filterQuery));
      setDiaries((items) => [...items, ...data.items.filter((entry) => !items.some(({ id }) => id === entry.id))]);
      setCursor(data.next_cursor);
    })}>更多日记</button>}
    </>}
    {sidebarView === 'outline' && <div className="web-diary-outline" aria-label="正文目录">
      <div className="web-diary-current"><small>当前文档</small>
        <h3>{draft?.values.title || (draft ? '未命名日记' : '未选择日记')}</h3>
      </div>
      {outline.length ? renderOutline(outline) : <p>正文中还没有标题</p>}
      {draft && <button className="web-diary-top" type="button" onClick={() =>
        document.getElementById('diary-document-top')?.scrollIntoView({ block: 'start' })
      }><ArrowUp size={18}/> 返回文档顶部</button>}
    </div>}
    </WorkspaceSidebar>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!draft && <p>从侧栏选择一篇日记，或新建日记。</p>}
    {draft && <div className="web-diary-editor" id="diary-document-top">
      <form onSubmit={save}>
        {preview && <header className="web-diary-reading">
          <div className="web-diary-reading-bar">
            <span>日记 / <time>{draft.values.diary_date}</time></span>
            <button type="button" aria-label="编辑正文" disabled={busy} onClick={() => setPreview(false)}>编辑</button>
            <button type="button" aria-label="查看目录" onClick={() => {
              setSidebarView('outline');
              sidebar?.reveal();
            }}><ListTree size={20}/></button>
          </div>
          <h1>{draft.values.title || '未命名日记'}</h1>
        </header>}
        {!preview && <div className="web-diary-fields">
        <input className="web-diary-edit-title" aria-label="标题" placeholder="未命名日记" required maxLength={200} disabled={busy} value={draft.values.title}
          onChange={(event) => change({ title: event.target.value })}/>
        <div className="web-diary-edit-meta">
        <label className="web-diary-edit-date">日期<input type="date" required disabled={busy} value={draft.values.diary_date}
          onChange={(event) => change({ diary_date: event.target.value })}/></label>
        <details className="web-diary-edit-tags">
          <summary>{tags.filter((tag) => draft.values.tag_ids?.includes(tag.id)).map((tag) => tag.name).join(' · ') || '添加标签'}</summary>
          <div className="web-diary-tag-picker" role="group" aria-label="日记标签">
          {tags.length ? tags.map((tag) => <label key={tag.id}>
            <input type="checkbox" disabled={busy}
              checked={(draft.values.tag_ids ?? []).includes(tag.id)}
              onChange={(event) => toggleTag(tag.id, event.target.checked)}/>{tag.name}
          </label>) : <small>还没有标签</small>}
          <span className="web-diary-new-tag">
            <input aria-label="新标签" value={newTag} maxLength={40} disabled={busy}
              onChange={(event) => setNewTag(event.target.value)}/>
            <button type="button" disabled={busy || !newTag.trim()} onClick={() => addTag(newTag, true)}>新建并添加</button>
          </span>
          {tags.length > 0 && <span className="web-diary-new-tag">
            <select aria-label="管理标签" value={manageTag} disabled={busy}
              onChange={(event) => setManageTag(event.target.value)}>
              <option value="">选择要管理的标签</option>
              {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select>
            <input aria-label="标签新名称" value={renameText} maxLength={40} disabled={busy}
              onChange={(event) => setRenameText(event.target.value)}/>
            <button type="button" disabled={busy || !manageTag || !renameText.trim()}
              onClick={renameTag}>重命名</button>
            <button type="button" disabled={busy || !manageTag} onClick={removeTag}>删除标签</button>
          </span>}
          </div>
        </details>
        </div>
        </div>}
        <div className="web-diary-toolbar" hidden={preview}>
          <button type="button" disabled={busy} onClick={() => setPreview((value) => !value)}>
            {preview ? '编辑正文' : '预览正文'}
          </button>
          <button type="button" disabled={busy} onClick={() => imageInput.current?.click()}>插入图片</button>
          <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp"
            aria-label="上传图片" hidden onChange={insertImage}/>
          <small>{rendered.headings.length} 个标题</small>
          <small role="status" aria-live="polite">
            {autoState === 'saving' ? '自动保存中…'
              : autoState === 'saved' ? '已自动保存'
                : autoState === 'conflict' ? '自动保存遇到版本冲突' : ''}
          </small>
        </div>
        {preview ? <article ref={previewRef} className="web-diary-preview" aria-label="日记预览"
          dangerouslySetInnerHTML={{ __html: rendered.html }}/> : <DiaryBodyEditor
          value={draft.values.content} disabled={busy} onChange={(content) => change({ content })}/>}
        <div hidden={preview}><button disabled={busy}>保存日记</button>
          {draft.id && <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>删除日记</button>}</div>
        {confirmDelete && <p>确定删除这篇日记？ <button type="button" disabled={busy} onClick={remove}>确认删除</button>
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消</button></p>}
      </form>
    </div>}
  </section>;
}
