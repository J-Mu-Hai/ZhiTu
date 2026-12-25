'use client';

import { requestId } from '@/lib/request-id';
import { MobileWorkspace, WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';
import { ArrowUp, CalendarDays, Check, ChevronDown, ChevronLeft, Ellipsis, Filter, ListTree, PenLine, Plus, Tag, X } from 'lucide-react';

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ApiError } from '@/lib/api';
import { uploadAsset, v1Fetch, webAuth } from '@/lib/v1-api';
import type { DiaryEntry, DiaryListItem, DiaryWrite, TagEntry, TagListItem } from '@/lib/v1-types';
import { renderDiaryMarkdown, type DiaryHeading } from './markdown';
import { DiaryBodyEditor, DiaryFormattingToolbar, type DiaryFormatting } from './DiaryBodyEditor';

const localDate = (timezone: string) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

interface Draft {
  id?: string;
  revision?: number;
  key?: string;
  values: DiaryWrite & { title: string };
}

function canSave(draft: Draft) {
  const { title, content, diary_date, tag_ids } = draft.values;
  return Boolean(diary_date && (draft.id || title.trim() || content.trim() || tag_ids?.length));
}

function diaryLabel(title: string, content: string) {
  const snippet = content.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/^[\s#>*`~-]+/, '')
    .replace(/\s+/g, ' ').trim();
  const characters = Array.from(snippet);
  return title.trim() || (characters.length > 28 ? `${characters.slice(0, 28).join('')}…` : snippet) || '新日记';
}

type DiaryPage = { items: DiaryListItem[]; next_cursor: string | null };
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
  const mobile = useContext(MobileWorkspace);
  const sidebar = useContext(WorkspaceSidebarTarget);
  const [diaries, setDiaries] = useState<DiaryListItem[]>([]);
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
  /*
   * `refreshing` 只表达「换筛选条件后正在重读」。
   *
   * 这里刻意不再把列表清空、也不再禁用「新建」：清空列表会让侧栏先闪成空态再长回来，
   * 而禁用按钮会在每次请求期间把整排操作压暗一次。列表保留到新结果替换为止，
   * 只用 `aria-busy` 和一条淡入提示表示在读取。
   */
  const [refreshing, setRefreshing] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const openingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState(false);
  const [sidebarView, setSidebarView] = useState<'date' | 'tags' | 'outline'>('date');
  const [tagExpanded, setTagExpanded] = useState(false);
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [activeHeading, setActiveHeading] = useState('');
  const [closedHeadings, setClosedHeadings] = useState<ReadonlySet<string>>(new Set());
  const [diaryCount, setDiaryCount] = useState<number | null>(null);
  const [pendingHeading, setPendingHeading] = useState<string | null>(null);
  const [autoState, setAutoState] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'failed' | 'conflict'>('idle');
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [manageTagOpen, setManageTagOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const previewRef = useRef<HTMLElement | null>(null);
  const imageInput = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef<Promise<boolean> | null>(null);
  const createAttempt = useRef<{ key: string; values: Draft['values'] } | null>(null);
  const editor = useRef<DiaryFormatting>(null);
  const pickerAnchor = useRef<HTMLDivElement>(null);
  const pickerSearch = useRef<HTMLInputElement>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const rendered = useMemo(
    () => renderDiaryMarkdown(draft?.values.content ?? ''),
    [draft?.values.content],
  );
  const outline = useMemo(() => buildOutline(rendered.headings), [rendered.headings]);

  useEffect(() => {
    if (!tagPickerOpen) return;
    pickerSearch.current?.focus({ preventScroll: true });
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !pickerAnchor.current?.contains(event.target)) {
        setTagPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [tagPickerOpen]);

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
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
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

  const replaceDraft = useCallback((value: Draft | null) => {
    draftRef.current = value;
    setDraft(value);
  }, []);


  useEffect(() => {
    if (!focusDiaryId) return;
    const controller = new AbortController();
    v1Fetch<DiaryEntry>(`/diaries/${encodeURIComponent(focusDiaryId)}`, { signal: controller.signal })
      .then(({ data }) => {
        replaceDraft({ id: data.id, revision: data.revision, values: {
          title: data.title, content: data.content, diary_date: data.diary_date,
          tag_ids: data.tags?.map(({ id }) => id), ai_access: data.ai_access,
        } });
        setAutoState('saved');
        setPreview(true);
      }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [focusDiaryId, replaceDraft]);

  const persist = useCallback((): Promise<boolean> => {
    if (savingRef.current) return savingRef.current;
    const current = draftRef.current;
    if (!current || !dirtyRef.current || (!canSave(current) && !createAttempt.current)) return Promise.resolve(true);
    if (busyRef.current) return Promise.resolve(false);
    const attempt = !current.id
      ? (createAttempt.current ??= { key: current.key!, values: current.values })
      : null;
    const sent = attempt?.values ?? current.values;
    setAutoState('saving');
    const operation = (async () => {
      try {
        const { data: { csrf_token } } = await webAuth.csrf();
        const { data } = attempt
          ? await v1Fetch<DiaryEntry>('/diaries', { method: 'POST', body: sent, csrfToken: csrf_token, idempotencyKey: attempt.key })
          : await v1Fetch<DiaryEntry>(`/diaries/${current.id}`, {
            method: 'PATCH', body: sent, csrfToken: csrf_token, ifMatch: `"${current.revision}"`,
          });
        createAttempt.current = null;
        const latest = draftRef.current!;
        dirtyRef.current = latest.values !== sent;
        replaceDraft({ ...latest, id: data.id, key: undefined, revision: data.revision });
        setAutoState(dirtyRef.current ? 'pending' : 'saved');
        setError('');
        setReload((value) => value + 1);
        return true;
      } catch (reason) {
        const conflict = reason instanceof ApiError && reason.status === 412;
        setAutoState(conflict ? 'conflict' : 'failed');
        setError(conflict ? '这篇日记已在别处更新，当前输入仍保留。'
          : '保存失败，内容仍在编辑框中。可按 Ctrl + S 重试。');
        return false;
      } finally {
        savingRef.current = null;
      }
    })();
    savingRef.current = operation;
    return operation;
  }, [replaceDraft]);

  useEffect(() => {
    if (!draft || !canSave(draft) || !dirtyRef.current || busy || autoState !== 'pending') return;
    const timer = window.setTimeout(() => { void persist(); }, 900);
    return () => window.clearTimeout(timer);
  }, [draft, busy, autoState, persist]);

  useEffect(() => {
    if (!draft) return;
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void persist();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [draft, persist]);

  async function flushDraft() {
    if (busyRef.current) return false;
    while (savingRef.current || (draftRef.current && dirtyRef.current && (canSave(draftRef.current) || createAttempt.current))) {
      if (!await persist()) return false;
    }
    return true;
  }

  async function action(run: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await run(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败，请重试。'); }
    finally { busyRef.current = false; setBusy(false); }
  }

  /*
   * 打开另一篇日记是「读」，不是「写」：不进入 busy、不禁用整排按钮。
   * 只标记正在打开的那一行，读回来之前界面保持原样。
   */
  async function openEntry(entry: DiaryListItem) {
    sidebar?.dismiss();
    if (draftRef.current?.id === entry.id) return;
    if (openingRef.current || !await flushDraft()) return;
    openingRef.current = true;
    setOpeningId(entry.id);
    setError('');
    try {
      const { data } = await v1Fetch<DiaryEntry>(`/diaries/${entry.id}`);
      edit(data);
      document.getElementById('diary-document-top')?.closest('main')?.scrollTo({ top: 0 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法打开这篇日记。');
    } finally {
      openingRef.current = false;
      setOpeningId(null);
    }
  }

  function edit(entry: DiaryEntry) {
    setConfirmDelete(false);
    setNotice('');
    dirtyRef.current = false;
    setAutoState('saved');
    setTagPickerOpen(false);
    setMenuOpen(false);
    replaceDraft({ id: entry.id, revision: entry.revision, values: {
      title: entry.title, content: entry.content, diary_date: entry.diary_date,
      ai_access: entry.ai_access, tag_ids: (entry.tags ?? []).map((tag) => tag.id),
    } });
    setPreview(true);
    setClosedHeadings(new Set());
    setActiveHeading('');
    setPendingHeading(null);
  }

  function change(values: Partial<DiaryWrite>) {
    const current = draftRef.current;
    if (!current) return;
    const next = { ...current, values: { ...current.values, ...values } };
    dirtyRef.current = true;
    if (!savingRef.current) setAutoState(canSave(next) ? 'pending' : 'idle');
    replaceDraft(next);
  }

  function remove() {
    const current = draftRef.current;
    if (!current?.id || savingRef.current) return;
    const { id, revision } = current;
    void action(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/diaries/${id}`, { method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${revision}"` });
      setDiaries((items) => items.filter((entry) => entry.id !== id));
      dirtyRef.current = false;
      setAutoState('idle');
      replaceDraft(null);
      setConfirmDelete(false);
      setNotice('日记已删除');
    });
  }

  function applyFilter(update: () => void) {
    update();
    setCursor(null);
    setRefreshing(true);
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
      const current = draftRef.current;
      replaceDraft(current ? {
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

  const newDiary = async () => {
      if (!await flushDraft()) return;
      setNotice(''); setConfirmDelete(false); setPreview(false); setActiveHeading(''); setPendingHeading(null);
      setClosedHeadings(new Set());
      dirtyRef.current = false; setAutoState('idle');
      setTagPickerOpen(false); setMenuOpen(false);
      sidebar?.dismiss();
      replaceDraft({ key: requestId(), values: {
        title: '', diary_date: localDate(timezone), content: '',
        tag_ids: sidebarView === 'tags' && tagExpanded && filterTag ? [filterTag] : [],
      } });
    };

  const diaryResults = <>
    {loading && <p role="status" className="web-diary-loading-note">正在读取日记…</p>}
    {!loading && error && <button disabled={busy} onClick={() => {
      setLoading(true); setError(''); setReload((value) => value + 1);
    }}>重新读取列表</button>}
    {!loading && !refreshing && !error && !diaries.length && (!draft || draft.id) && <p>暂无日记</p>}
    {(diaries.length > 0 || (draft && !draft.id)) && <ul className="web-diary-list" aria-label="日记列表"
      aria-busy={refreshing || undefined}>
    {draft && !draft.id && <li><span className="web-diary-local-row" aria-current="true">
      {diaryLabel(draft.values.title, draft.values.content)}
    </span></li>}
    {diaries.map((entry) => <li key={entry.id}>
      <button disabled={busy} aria-label={`${diaryLabel(entry.title, entry.excerpt)} · ${entry.diary_date}`}
        aria-current={draft?.id === entry.id ? 'true' : undefined} data-opening={openingId === entry.id || undefined}
        onClick={() => void openEntry(entry)}>
        <span>{diaryLabel(entry.title, entry.excerpt)}</span><time dateTime={entry.diary_date}>{entry.diary_date.slice(5).replace('-', '/')}</time>
        {entry.title && entry.excerpt.trim() && <small>{entry.excerpt.trim().replace(/^#{1,6}\s+/, '')}</small>}
      </button>
    </li>)}
    </ul>}
    {cursor && <button disabled={busy} onClick={() => void action(async () => {
      const { data } = await v1Fetch<DiaryPage>(diaryPath(filterDate, cursor, filterTag, filterQuery));
      setDiaries((items) => [...items, ...data.items.filter((entry) => !items.some(({ id }) => id === entry.id))]);
      setCursor(data.next_cursor);
    })}>更多日记</button>}
  </>;

  return <section className="web-workspace-module web-journal" data-diary-mode={draft && !preview ? 'editing' : undefined}>
    <WorkspaceSidebar>
    <div className="web-diary-sidebar" data-view={sidebarView}>
    <button className="web-diary-add web-diary-add-entry" aria-label="新建日记" disabled={busy || !!openingId}
      onClick={newDiary}><Plus size={16}/> 新建</button>
    <div className="web-diary-views" role="group" aria-label="日记侧栏视图">
      {([['date', '日期', CalendarDays], ['tags', '标签', Tag], ['outline', '目录', ListTree]] as const).map(([value, label, Icon]) =>
        <button key={value} type="button" aria-pressed={sidebarView === value}
          onClick={() => {
            setSidebarView(value);
            if (value === 'date') {
              setTagExpanded(false);
              if (filterTag) applyFilter(() => setFilterTag(''));
            }
            if (value === 'tags' && (filterDate || filterQuery)) applyFilter(() => {
              setFilterDate(''); setFilterQuery(''); setSearchText('');
            });
          }}><Icon size={17}/>{label}</button>)}
    </div>
    {sidebarView !== 'outline' && <>
    {sidebarView === 'date' && <div className="web-diary-filter-area">
      <button type="button" aria-label="筛选日记" aria-expanded={showDateFilters}
        className="web-diary-filter-trigger" onClick={() => setShowDateFilters((open) => !open)}>
        <Filter size={17}/>{(filterDate || filterQuery) && <span>已筛选</span>}
      </button>
    {showDateFilters && <div className="web-diary-filters">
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
    </div>}
    {sidebarView === 'tags' ? <>
      <ul className="web-diary-tag-list" aria-label="按标签筛选">
      {[{ id: '', name: '全部', diary_count: diaryCount }, ...tags].map((tag) => {
        const expanded = tagExpanded && filterTag === tag.id;
        return <li key={tag.id}>
          <div className="web-diary-tag-row"><button type="button" className="web-diary-tag-toggle" aria-label={tag.name}
            aria-expanded={expanded} disabled={busy} onClick={() => {
              setTagExpanded(!expanded);
              if (filterTag !== tag.id) applyFilter(() => setFilterTag(tag.id));
            }}>
            <ChevronDown size={14} aria-hidden="true"/><Tag size={16} aria-hidden="true"/>
            <span>{tag.id ? tag.name : '全部标签'}</span><small>{tag.diary_count}</small>
          </button>
          {tag.id && <button type="button" className="web-diary-tag-manage" aria-label={`管理标签 ${tag.name}`}
            aria-expanded={manageTagOpen && manageTag === tag.id}
            onClick={() => {
              setManageTagOpen(!(manageTagOpen && manageTag === tag.id));
              setManageTag(tag.id);
              setRenameText(tag.name);
            }}><Ellipsis size={16}/></button>}</div>
          {tag.id && manageTagOpen && manageTag === tag.id && <div className="web-diary-tag-management">
            <input aria-label="标签新名称" maxLength={40} value={renameText} disabled={busy}
              onChange={(event) => setRenameText(event.target.value)}/>
            <button type="button" disabled={busy || !renameText.trim() || renameText.trim() === tag.name} onClick={renameTag}>重命名</button>
            <button type="button" disabled={busy || autoState === 'saving'} onClick={removeTag}>删除标签</button>
          </div>}
          {expanded && <div className="web-diary-tag-entries">{diaryResults}</div>}
        </li>;
      })}
      </ul>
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
    </> : diaryResults}
    </>}
    {sidebarView === 'outline' && <div className="web-diary-outline" aria-label="正文目录">
      <div className="web-diary-current"><small>当前文档</small>
        <h3>{draft ? diaryLabel(draft.values.title, draft.values.content) : '未选择日记'}</h3>
      </div>
      {outline.length ? renderOutline(outline) : <p>正文中还没有标题</p>}
      {draft && <button className="web-diary-top" type="button" onClick={() =>
        document.getElementById('diary-document-top')?.scrollIntoView({ block: 'start' })
      }><ArrowUp size={18}/> 返回文档顶部</button>}
    </div>}
    </div>
    </WorkspaceSidebar>
    {(error || notice) && <div className="web-diary-feedback">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>}
    {!draft && (mobile ? <section className="phone-diaries" aria-label="我的日记">
      <header>
        <h1>我的日记</h1>
        <button aria-label="新建日记" disabled={busy || loading || !!openingId} onClick={newDiary}><Plus size={18}/>写日记</button>
      </header>
      {(filterDate || filterTag || filterQuery) && <button onClick={() => applyFilter(() => {
        setFilterDate(''); setFilterTag(''); setFilterQuery(''); setSearchText(''); setTagExpanded(false);
      })}>清除筛选</button>}
      {diaryResults}
    </section> : <div className="diary-start">
      <h1>今天，想记下什么？</h1>
      <button disabled={busy || loading || !!openingId} onClick={newDiary}><PenLine size={16}/>写日记</button>
      <button onClick={() => sidebar?.reveal()}>打开日记目录</button>
    </div>)}
    {draft && <div className="web-diary-editor" id="diary-document-top">
      <header className="web-diary-document-bar" onKeyDown={(event) => {
        if (event.key === 'Escape') { setMenuOpen(false); setConfirmDelete(false); }
      }}>
        {mobile && <button aria-label="返回日记列表" disabled={busy || !!openingId} onClick={async () => {
          if (!await flushDraft()) return;
          dirtyRef.current = false;
          setMenuOpen(false); setTagPickerOpen(false); setNotice('');
          replaceDraft(null);
          if (focusDiaryId) window.history.replaceState(null, '', '/workspace/journal');
        }}><ChevronLeft size={22}/></button>}
        <div className="web-diary-document-date">
          <CalendarDays size={18} aria-hidden="true"/>
          {preview ? <time dateTime={draft.values.diary_date}>{draft.values.diary_date.replaceAll('-', '/')}</time>
            : <input aria-label="日期" type="date" required disabled={busy} value={draft.values.diary_date}
              onChange={(event) => { if (event.target.value) change({ diary_date: event.target.value }); }}/>}
          <span>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' }).format(new Date(draft.values.diary_date))}</span>
        </div>
        <small className="web-diary-save-state" role="status" title="Ctrl + S 手动保存">
          {autoState === 'saved' && <Check size={16}/>}
          {{ idle: '未保存', pending: '等待保存', saving: '保存中…', saved: '已保存',
            failed: '保存失败', conflict: '保存冲突' }[autoState]}
        </small>
        {preview && <button type="button" aria-label="编辑正文" disabled={busy} onClick={() => setPreview(false)}>编辑</button>}
        <div className="web-diary-document-menu">
          <button type="button" aria-label="更多日记操作" aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}><Ellipsis size={20}/></button>
          {menuOpen && <div className="web-diary-popover">
            <button type="button" disabled={busy} onClick={() => {
              setMenuOpen(false); setTagPickerOpen(false); setPreview(!preview);
            }}>{preview ? '编辑日记' : '预览正文'}</button>
            <button type="button" onClick={() => {
              setMenuOpen(false); setSidebarView('outline'); sidebar?.reveal();
            }}>查看目录</button>
            {draft.id && <button type="button" className="web-diary-danger" disabled={busy || autoState === 'saving'}
              onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}>删除日记</button>}
          </div>}
        </div>
      </header>
      {confirmDelete && <div className="web-diary-delete-confirm" role="group" aria-label="确认删除日记">
        <span>确定删除这篇日记？</span>
        <button type="button" disabled={busy || autoState === 'saving'} onClick={remove}>确认删除</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消</button>
      </div>}
      {preview ? (draft.values.title.trim() && <h1 className="web-diary-document-title">{draft.values.title}</h1>)
        : <input className="web-diary-edit-title" aria-label="标题" placeholder="输入标题（可选）"
          maxLength={200} disabled={busy} value={draft.values.title}
          onChange={(event) => change({ title: event.target.value })}/>}
      {(!preview || draft.values.tag_ids?.length) ? <div className="web-diary-document-tags" aria-label="当前日记标签">
        {tags.filter((tag) => draft.values.tag_ids?.includes(tag.id)).map((tag) => <span className="web-diary-chip" key={tag.id}>
          {tag.name}{!preview && <button type="button" disabled={busy} aria-label={`移除标签 ${tag.name}`}
            onClick={() => toggleTag(tag.id, false)}><X size={14}/></button>}
        </span>)}
        {!preview && <div ref={pickerAnchor} className="web-diary-tag-picker-anchor" onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setTagPickerOpen(false);
            pickerButton.current?.focus({ preventScroll: true });
          }
        }}>
          <button ref={pickerButton} type="button" disabled={busy} aria-expanded={tagPickerOpen}
            onClick={() => { setNewTag(''); setTagPickerOpen(!tagPickerOpen); }}><Plus size={16}/> 添加标签</button>
          {tagPickerOpen && <form className="web-diary-popover web-diary-picker" aria-label="选择标签" onSubmit={(event) => {
            event.preventDefault();
            const matching = tags.find((tag) => tag.name.toLowerCase() === newTag.trim().toLowerCase());
            if (matching) toggleTag(matching.id, true);
            else addTag(newTag, true);
            setNewTag('');
          }}>
            <input ref={pickerSearch} aria-label="搜索或创建标签" maxLength={40} value={newTag} disabled={busy}
              placeholder="搜索或创建标签" onChange={(event) => setNewTag(event.target.value)}/>
            <div className="web-diary-tag-options">
              {tags.filter((tag) => tag.name.toLowerCase().includes(newTag.trim().toLowerCase())).map((tag) => {
                const selected = draft.values.tag_ids?.includes(tag.id) ?? false;
                return <button key={tag.id} type="button" aria-pressed={selected} disabled={busy}
                  onClick={() => toggleTag(tag.id, !selected)}><span>{tag.name}</span>{selected && <Check size={15}/>}</button>;
              })}
            </div>
            {newTag.trim() && !tags.some((tag) => tag.name.toLowerCase() === newTag.trim().toLowerCase()) &&
              <button disabled={busy}><Plus size={15}/> 创建「{newTag.trim()}」</button>}
          </form>}
        </div>}
      </div> : null}
      {preview ? <article ref={previewRef} className="web-diary-preview" aria-label="日记预览"
        dangerouslySetInnerHTML={{ __html: rendered.html }}/> : <>
        <DiaryBodyEditor ref={editor} value={draft.values.content} disabled={busy} onChange={(content) => change({ content })}/>
        <div className="web-diary-edit-dock">
          <DiaryFormattingToolbar disabled={busy} editor={editor} onImage={() => imageInput.current?.click()}
            onPreview={async () => { if (await flushDraft()) { setTagPickerOpen(false); setPreview(true); } }}/>
          <small>{Array.from(draft.values.content.trim()).length} 字</small>
        </div>
        <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp"
          aria-label="上传图片" hidden onChange={insertImage}/>
      </> }
    </div>}
  </section>;
}
