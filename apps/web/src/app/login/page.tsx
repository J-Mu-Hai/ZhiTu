import { AuthScreen } from '@/features/auth/AuthScreen';
import Link from 'next/link';

export default function LoginPage() {
  return <><AuthScreen/><p><Link href="/account">进入新版账户</Link></p></>;
}
