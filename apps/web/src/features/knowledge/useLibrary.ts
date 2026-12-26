import { useCallback, useEffect, useRef, useState } from 'react';
import { v1Fetch, webAuth } from '@/lib/v1-api';
import type { Library } from '@/lib/v1-types';
import { type Change, fresh } from './model';

export function useLibrary() {
  const [data, setData] = useState<Library>();
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('正在加载');
  const current = useRef<Library | undefined>(undefined);
  const history = useRef<Library[]>([]);
  const queue = useRef({ tag: '', csrf: '', dirty: false, busy: false, timer: 0, versions: {} as Record<string, number> });

  const flush = useCallback(async function save() {
    const q = queue.current;
    if (!current.current || !q.dirty || q.busy) return;
    q.busy = true;
    setStatus('正在保存');
    try {
      while (q.dirty) {
        q.dirty = false;
        const body = structuredClone(current.current);
        for (const b of body.blocks) {
          if (b.source?.shared && q.versions[b.id]) b.source.version = q.versions[b.id];
        }
        const saved = await v1Fetch<Record<string, number>>('/knowledge', {
          method: 'PUT', body, csrfToken: q.csrf, ifMatch: q.tag,
        });
        q.tag = saved.etag!;
        Object.assign(q.versions, saved.data);
      }
      setStatus('已保存');
    } catch (e) {
      q.dirty = true;
      setStatus('未保存');
      setMessage((e as Error).message);
    } finally { q.busy = false; }
  }, []);

  useEffect(() => {
    let alive = true;
    const q = queue.current;
    Promise.all([v1Fetch<Library | null>('/knowledge'), webAuth.csrf()]).then(([result, token]) => {
      if (!alive) return;
      q.tag = result.etag!;
      q.csrf = token.data.csrf_token;
      current.current = result.data || fresh();
      for (const page of current.current.pages) {
        if (page.view !== 'graph') continue;
        page.view = 'canvas';
        page.canvas = {...(page.canvas || {x:0,y:0}),zoom:.6};
      }
      setData(current.current);
      setStatus('已就绪');
    }).catch(e => { if (alive) setMessage(e.message); });
    const warn = (e: BeforeUnloadEvent) => {
      if (q.dirty || q.busy) { e.preventDefault(); void flush(); }
    };
    const background = () => { if (document.hidden) void flush(); };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', background);
    return () => {
      alive = false;
      clearTimeout(q.timer);
      void flush();
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', background);
    };
  }, [flush]);

  const change: Change = useCallback((run, remember = true) => {
    if (!current.current) return;
    const next = structuredClone(current.current);
    try { run(next); } catch (e) { setMessage((e as Error).message); return; }
    if (next.current) delete next.emptySection;
    if (remember) {
      history.current.push(current.current);
      if (history.current.length > 40) history.current.shift();
    }
    current.current = next;
    setData(next);
    const q = queue.current;
    q.dirty = true;
    setStatus('待保存');
    clearTimeout(q.timer);
    q.timer = window.setTimeout(flush, 400);
  }, [flush]);

  function undo() {
    const last = history.current.pop();
    if (last) change(d => Object.assign(d, last), false);
  }
  return { data, change, undo, canUndo: !!history.current.length, message, setMessage, status, flush };
}
