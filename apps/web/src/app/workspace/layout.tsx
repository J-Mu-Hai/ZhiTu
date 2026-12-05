import type { ReactNode } from 'react';
import { WebWorkspaceShell } from '@/components/shell/WebWorkspaceShell';
import './workspace.css';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WebWorkspaceShell>{children}</WebWorkspaceShell>;
}
