'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const WorkspaceSidebarTarget = createContext<HTMLElement | null>(null);

export function WorkspaceSidebar({ children }: { children: ReactNode }) {
  const target = useContext(WorkspaceSidebarTarget);
  return target ? createPortal(children, target) : children;
}
