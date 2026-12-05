'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import { AuthProvider } from '@/features/auth/provider';
import { DemoProvider } from '@/features/growth/provider';

export function WorkspaceEntry({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/account') return <main className="auth-main">{children}</main>;
  // `/` and the legacy `/today` only issue a server redirect into the v1
  // workspace. Wrapping them in the legacy AppShell lets its old auth guard
  // race the redirect and send the visitor to the old `/login` instead.
  if (pathname === '/' || pathname === '/today') return <>{children}</>;
  if (pathname === '/workspace' || pathname.startsWith('/workspace/')) return children;
  return <AuthProvider><DemoProvider><AppShell>{children}</AppShell></DemoProvider></AuthProvider>;
}
