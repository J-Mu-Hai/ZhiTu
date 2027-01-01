import type { ReactNode } from 'react';
import { WebWorkspaceShell } from '@/components/shell/WebWorkspaceShell';
import './workspace.css';
import './notebook.css';
import './paper.css';
import './mobile.css';
import './violet.css';
import './knowledge.css';
import './node-colors.css';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WebWorkspaceShell>{children}</WebWorkspaceShell>;
}
