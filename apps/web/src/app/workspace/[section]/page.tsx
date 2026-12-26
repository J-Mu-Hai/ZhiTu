import { notFound } from 'next/navigation';
import { workspaceSections } from '@/components/shell/workspace-sections';
import { WebJournal } from '@/features/journal/WebJournal';
import { WebSpaces } from '@/features/growth/WebSpaces';
import { WebConversations } from '@/features/conversation/WebConversations';
import { Knowledge } from '@/features/knowledge/Knowledge';

export default async function SectionPage({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;
  const { diary, conversation, sequence, canvas, node } = await searchParams;
  if (section === 'settings') return null;
  const entry = workspaceSections.find((item) => item.slug === section);
  if (!entry) notFound();
  if (section === 'journal') return <WebJournal focusDiaryId={typeof diary === 'string' ? diary : undefined}/>;
  if (section === 'spaces') return <WebSpaces/>;
  if (section === 'conversations') return <WebConversations
    focusConversationId={typeof conversation === 'string' ? conversation : undefined}
    focusSequence={typeof sequence === 'string' && /^\d+$/.test(sequence) ? Number(sequence) : undefined}/>;
  if (section === 'memory') return <Knowledge canvas={typeof canvas === 'string' ? canvas : undefined} node={typeof node === 'string' ? node : undefined}/>;
  return <div className="web-workspace-module"><h1>{entry.label}</h1><p>{entry.empty}</p></div>;
}
