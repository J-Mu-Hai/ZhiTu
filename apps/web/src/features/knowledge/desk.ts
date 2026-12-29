import { createContext, useContext } from 'react';
import type { Library, NoteBlock, NotePage } from '@/lib/v1-types';
import type { Change } from './model';

import type { Removal } from './deletion';

export type Desk = {
  space:(q:import('./spaces').SpaceRequest)=>void;
  region:(id:string,action?:'locate'|'close')=>void;
  remove: (target: Removal) => void;
  d: Library; p: NotePage; change: Change;
  open: (page: string, target?: string) => void;
  locate: (id: string) => void;
  select: (ids: string[], batch?: boolean) => void;
  selected: string[];
  editing: string; edit: (id: string) => void;
  detail: (id:string)=>void;
  menu: (id: string) => void;
  link: (start: string, end?: string, existing?: string) => void;
  insert: (type: string, anchor?: string) => void;
  beside: (id:string, below:boolean)=>void;
  add: (options?: Partial<NoteBlock>) => void;
  upload: (file: File, anchor?: string, point?: { x: number; y: number }) => void;
  jump: {id: string; seq: number; center?:boolean};
  error: (text: string) => void;
};
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;
