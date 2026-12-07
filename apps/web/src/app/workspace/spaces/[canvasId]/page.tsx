import { WebCanvas } from '@/features/growth/WebCanvas';

export default async function CanvasPage({ params, searchParams }: {
  params: Promise<{ canvasId: string }>;
  searchParams: Promise<{ node?: string | string[] }>;
}) {
  const { node } = await searchParams;
  const { canvasId } = await params;
  return <WebCanvas key={canvasId} canvasId={canvasId} focusNodeId={typeof node === 'string' ? node : undefined}/>;
}
