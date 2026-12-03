'use client';

import Link from 'next/link';
import { ArrowLeft, Database, FileText, LockKeyhole, Sparkles } from 'lucide-react';
import { profileEntries } from '@/features/profile/content';

const EMPTY: Record<string, { title: string; body: string; icon: typeof Sparkles }> = {
  archive: { title: '成长档案', body: '个人基础资料可在「我的」概览中维护。更丰富的自述、关注事项和长期目标将在档案数据契约明确后接入。', icon: FileText },
  status: { title: '成长状态', body: '基础统计会只读取已有的任务、排期、执行反馈和随笔正式记录。随笔与统一统计服务尚未接入，因此这里不会展示无来源的数字。', icon: Database },
  reports: { title: '成长报告', body: '基于真实数据的周期回顾将在成长记录与统计口径落地后提供；当前不会用样例文本冒充你的报告。', icon: FileText },
  memory: { title: 'AI 记忆', body: '长期记忆仍处于后续阶段。系统上线后会在这里区分候选、已确认、已撤回的信息，并允许你查看和纠正。', icon: Sparkles },
  settings: { title: '设置', body: '账户资料已可在概览中编辑。AI 主动性、数据授权与静默时段需要相应后端策略支持后才会开放。', icon: LockKeyhole },
};

export function ProfileDetail({ slug }: { slug: string }) {
  // 兼容旧的「用户画像／行为数据／成长资产」链接；它们现在分别落到诚实的
  // 档案或状态空页面，不再展示预设个人结论。
  const normalizedSlug = ({ profile: 'archive', behavior: 'status', assets: 'archive' } as Record<string, string>)[slug] ?? slug;
  const entry = profileEntries.find(item => item.slug === normalizedSlug);
  const content = EMPTY[normalizedSlug];
  if (!entry || !content) return <div className="editorial-page"><h1>没有找到这个页面</h1><Link href="/me">返回我的</Link></div>;
  const Icon = content.icon;
  return <div className="editorial-page detail-page profile-empty-page"><Link className="back-link" href="/me"><ArrowLeft size={14}/>我的</Link><header className="editorial-header"><span className="eyebrow">YOUR DATA, YOUR CONTROL</span><h1>{content.title}</h1><p>{entry.detail}。</p></header><section className="profile-honest-empty"><Icon size={28}/><h2>正在准备中</h2><p>{content.body}</p><Link className="text-button" href="/me">返回概览</Link></section></div>;
}

export function ReportDetail({ period }: { period?: string } = {}) {
  void period;
  return <div className="editorial-page detail-page profile-empty-page"><Link className="back-link" href="/me/reports"><ArrowLeft size={14}/>成长报告</Link><section className="profile-honest-empty"><FileText size={28}/><h1>报告尚未生成</h1><p>当前版本不会显示未经真实数据支持的示例报告。</p></section></div>;
}
