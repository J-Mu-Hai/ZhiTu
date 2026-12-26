export const workspaceSections = [
  { slug: 'home', label: '首页', empty: '暂无计划', panel: null },
  { slug: 'conversations', label: '对话', empty: '暂无会话', panel: 'chat' },
  { slug: 'spaces', label: '成长空间', empty: '暂无成长空间', panel: 'workspace' },
  { slug: 'journal', label: '日记', empty: '暂无日记', panel: 'diary' },
  { slug: 'memory', label: '知识库', empty: '暂无知识库', panel: 'memory' },
] as const;
