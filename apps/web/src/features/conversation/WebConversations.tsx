'use client';

import { requestId } from '@/lib/request-id';
import { useContext } from 'react';
import { WorkspaceSidebar, WorkspaceSidebarTarget } from '@/components/shell/WorkspaceSidebar';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import type {
  ConversationEntry, MessageEntry, Page_MessageEntry_, SpaceEntry,
} from '@/lib/v1-types';

type ConversationPage = { items: ConversationEntry[]; next_cursor: string | null };
type SpacePage = { items: SpaceEntry[]; next_cursor: string | null };

const SCOPE_LABEL: Record<ConversationEntry['scope'], string> = {
  global: '全局', workspace: '空间',
};

export function WebConversations({ focusConversationId, focusSequence }: {
  focusConversationId?: string; focusSequence?: number;
}) {
  const [conversations, setConversations] = useState<ConversationEntry[]>([]);
  const [spaces, setSpaces] = useState<SpaceEntry[]>([]);
  const [scopeFilter, setScopeFilter] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const sidebar = useContext(WorkspaceSidebarTarget);
  const [selected, setSelected] = useState<ConversationEntry | null>(null);
  const [messages, setMessages] = useState<MessageEntry[]>([]);
  const [messageCursor, setMessageCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const pending = useRef<{ content: string; id: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ limit: '50' });
    if (scopeFilter) query.set('scope', scopeFilter);
    v1Fetch<ConversationPage>(`/conversations?${query}`, { signal: controller.signal })
      .then(({ data }) => { setConversations(data.items); setCursor(data.next_cursor); setReady(true); })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '会话读取失败。'); });
    return () => controller.abort();
  }, [scopeFilter, reload]);

  useEffect(() => {
    const controller = new AbortController();
    v1Fetch<SpacePage>('/workspaces?limit=100', { signal: controller.signal })
      .then(({ data }) => setSpaces(data.items))
      .catch(() => { /* the conversation list owns the visible error */ });
    return () => controller.abort();
  }, []);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法完成，请重试。'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!focusConversationId) return;
    const controller = new AbortController();
    const id = encodeURIComponent(focusConversationId);
    const cursor = Math.max(0, (focusSequence ?? 1) - 1);
    const options = { signal: controller.signal };
    Promise.all([
      v1Fetch<ConversationEntry>(`/conversations/${id}`, options),
      v1Fetch<Page_MessageEntry_>(`/conversations/${id}/messages?limit=50&cursor=${cursor}`, options),
    ]).then(([thread, page]) => {
      setSelected(thread.data);
      setMessages(page.data.items);
      setMessageCursor(page.data.next_cursor);
      requestAnimationFrame(() => {
        if (page.data.items[0]) document.getElementById(`message-${page.data.items[0].id}`)?.scrollIntoView({ block: 'center' });
      });
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [focusConversationId, focusSequence]);

  async function open(conversation: ConversationEntry) {
    setSelected(conversation);
    setConfirmDelete(false);
    setMessages([]);
    setMessageCursor(null);
    await run(async () => {
      const { data } = await v1Fetch<Page_MessageEntry_>(
        `/conversations/${conversation.id}/messages?limit=50`,
      );
      setMessages(data.items);
      setMessageCursor(data.next_cursor);
    });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const scope = String(form.get('scope')) as ConversationEntry['scope'];
    const workspaceId = String(form.get('workspace_id') ?? '');
    const title = String(form.get('title') ?? '').trim();
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<ConversationEntry>('/conversations', {
        method: 'POST', csrfToken: csrf_token,
        body: {
          scope,
          workspace_id: scope === 'workspace' ? workspaceId : null,
          ...(title ? { title } : {}),
        },
      });
      setCreating(false);
      setReload((value) => value + 1);
      setSelected(data);
      setMessages([]);
      setMessageCursor(null);
      setNotice('会话已创建');
    });
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !draft.trim()) return;
    const content = draft.trim();
    const clientId = pending.current?.content === content
      ? pending.current.id
      : requestId();
    pending.current = { content, id: clientId };
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<MessageEntry>(
        `/conversations/${selected.id}/messages`,
        { method: 'POST', csrfToken: csrf_token, body: { content, client_message_id: clientId } },
      );
      setMessages((items) => items.some((item) => item.id === data.id)
        ? items
        : [...items, data]);
      setSelected((current) => current
        ? { ...current, revision: current.revision + 1, last_message_at: data.created_at }
        : current);
      setDraft('');
      pending.current = null;
      setReload((value) => value + 1);
      setNotice('消息已保存');
    });
  }

  function toggleArchive() {
    if (!selected) return;
    const status = selected.status === 'active' ? 'archived' : 'active';
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<ConversationEntry>(`/conversations/${selected.id}`, {
        method: 'PATCH', body: { status }, csrfToken: csrf_token,
        ifMatch: `"${selected.revision}"`,
      });
      setSelected(data);
      setReload((value) => value + 1);
      setNotice(status === 'archived' ? '会话已归档' : '会话已恢复');
    });
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const title = String(new FormData(event.currentTarget).get('title') ?? '').trim();
    if (!title) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      const { data } = await v1Fetch<ConversationEntry>(`/conversations/${selected.id}`, {
        method: 'PATCH', body: { title }, csrfToken: csrf_token,
        ifMatch: `"${selected.revision}"`,
      });
      setSelected(data);
      setReload((value) => value + 1);
      setNotice('会话标题已更新');
    });
  }

  function remove() {
    if (!selected) return;
    void run(async () => {
      const { data: { csrf_token } } = await webAuth.csrf();
      await v1Fetch<void>(`/conversations/${selected.id}`, {
        method: 'DELETE', csrfToken: csrf_token, ifMatch: `"${selected.revision}"`,
      });
      setSelected(null);
      setConfirmDelete(false);
      setReload((value) => value + 1);
      setNotice('会话已删除');
    });
  }

  return <section className="web-workspace-module web-journal">
    <h1>对话</h1>
    <p className="web-conversation-note" role="note">AI 能力尚未接入：这里只保存你手动输入的记录，不会生成助手回复。</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <WorkspaceSidebar><div className="web-diary-filters">
      <label>范围<select aria-label="会话范围筛选" value={scopeFilter} disabled={busy}
        onChange={(event) => setScopeFilter(event.target.value)}>
        <option value="">全部会话</option>
        <option value="global">全局会话</option>
        <option value="workspace">空间会话</option>
      </select></label>
      <button disabled={busy} onClick={() => { sidebar?.dismiss(); setCreating(!creating); }}>
        {creating ? '取消新建' : '新建会话'}
      </button>
    </div>
    </WorkspaceSidebar>
    {creating && <form onSubmit={create}>
      <label>会话范围<select name="scope" defaultValue="global" disabled={busy}>
        <option value="global">全局</option>
        <option value="workspace">空间</option>
      </select></label>
      <label>成长空间<select name="workspace_id" disabled={busy}>
        <option value="">全局不需要空间</option>
        {spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
      </select></label>
      <label>会话标题<input name="title" maxLength={200} disabled={busy} placeholder="新对话"/></label>
      <button disabled={busy}>创建会话</button>
    </form>}
    <WorkspaceSidebar>
    {ready && !conversations.length && <p>暂无会话</p>}
    {!ready && !error && <p role="status">正在读取会话…</p>}
    <ul aria-label="会话列表">
      {conversations.map((conversation) => <li key={conversation.id}>
        <button disabled={busy} aria-pressed={selected?.id === conversation.id}
          onClick={() => { sidebar?.dismiss(); void open(conversation); }}>{conversation.title}</button>
        <small>{SCOPE_LABEL[conversation.scope]} · {conversation.status === 'archived' ? '已归档' : '进行中'}</small>
      </li>)}
    </ul>
    {cursor && <button disabled={busy} onClick={() => void run(async () => {
      const query = new URLSearchParams({ limit: '50', cursor });
      if (scopeFilter) query.set('scope', scopeFilter);
      const { data } = await v1Fetch<ConversationPage>(`/conversations?${query}`);
      setConversations((items) => [...items, ...data.items.filter(
        (entry) => !items.some(({ id }) => id === entry.id),
      )]);
      setCursor(data.next_cursor);
    })}>更多会话</button>}
    </WorkspaceSidebar>

    {selected && <div className="web-conversation-detail">
      <h2>{selected.title}</h2>
      <form onSubmit={rename} className="web-conversation-title">
        <input name="title" aria-label="会话标题" defaultValue={selected.title}
          maxLength={200} disabled={busy}/>
        <button disabled={busy}>保存标题</button>
        <button type="button" disabled={busy} onClick={toggleArchive}>
          {selected.status === 'active' ? '归档会话' : '恢复会话'}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>删除会话</button>
      </form>
      {confirmDelete && <p>确定删除这个会话及其消息？ <button type="button" disabled={busy}
        onClick={remove}>确认删除</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>取消</button></p>}
      <ol aria-label="消息历史" className="web-conversation-messages">
        {messages.map((message) => <li key={message.id} id={`message-${message.id}`}>
          <small>{message.role === 'user' ? '你' : message.role} · {message.sequence}</small>
          <p>{message.content}</p>
        </li>)}
      </ol>
      {!messages.length && <p>还没有消息</p>}
      {messageCursor && <button disabled={busy} onClick={() => void run(async () => {
        const { data } = await v1Fetch<Page_MessageEntry_>(
          `/conversations/${selected.id}/messages?limit=50&cursor=${messageCursor}`,
        );
        setMessages((items) => [...items, ...data.items.filter(
          (entry) => !items.some(({ id }) => id === entry.id),
        )]);
        setMessageCursor(data.next_cursor);
      })}>更多消息</button>}
      <form onSubmit={send} className="web-conversation-send">
        <label>消息内容<textarea aria-label="消息内容" rows={3} maxLength={20000} value={draft}
          disabled={busy || selected.status === 'archived'}
          onChange={(event) => setDraft(event.target.value)}/></label>
        <button disabled={busy || !draft.trim() || selected.status === 'archived'}>发送消息</button>
        {selected.status === 'archived' && <small>会话已归档，恢复后才能继续记录。</small>}
        <small>助手回复未接入；重复提交同一条消息不会产生重复记录。</small>
      </form>
    </div>}
  </section>;
}
