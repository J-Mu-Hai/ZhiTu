'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const MobileWorkspace = createContext(false);

export const WorkspaceSidebarTarget = createContext<{
  target: HTMLElement | null;
  reveal: () => void;
  dismiss: () => void;
} | null>(null);

export function WorkspaceSidebar({ children }: { children: ReactNode }) {
  const target = useContext(WorkspaceSidebarTarget)?.target;
  return target ? createPortal(children, target) : children;
}
