import Link from 'next/link';
import { WebPlans } from '@/features/growth/WebPlans';

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  return <><Link href="/workspace/home">返回首页</Link><WebPlans view="list" focusPlanId={planId}/></>;
}
