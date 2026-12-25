import { useRef, type PointerEvent, type MouseEvent } from 'react';

type Point = { x: number; y: number };
type Motion = { from: Point; to: Point; scale: number };

function measure(points: Map<number, Point>) {
  const [a, b] = points.values();
  if (!b) return { center: a, distance: 0 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

// Capture background touches only. Node handles, editors and controls own their gestures.
export function useSurfaceTouch(move: (motion: Motion) => void, exclude: string) {
  const contacts = useRef(new Map<number, Point>());
  const moved = useRef(false);
  function position(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    contacts.current.delete(e.pointerId);
  }
  return {
    onPointerDownCapture(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType !== 'touch') { moved.current = false; return; }
      if (!contacts.current.size) {
        moved.current = false;
        if (!e.isPrimary || (e.target as Element).closest(exclude)) return;
      }
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      contacts.current.set(e.pointerId, position(e));
      if (contacts.current.size > 1) moved.current = true;
    },
    onPointerMoveCapture(e: PointerEvent<HTMLDivElement>) {
      const points = contacts.current;
      if (!points.has(e.pointerId)) return;
      e.stopPropagation();
      const before = measure(points);
      const next = position(e);
      if (!moved.current && Math.hypot(next.x - before.center.x, next.y - before.center.y) < 6) return;
      moved.current = true;
      points.set(e.pointerId, next);
      const after = measure(points);
      move({ from: before.center, to: after.center,
        scale: before.distance && after.distance ? after.distance / before.distance : 1 });
    },
    onPointerCancelCapture: end,
    onPointerUpCapture: end,
    onLostPointerCaptureCapture: end,
    onClickCapture(e: MouseEvent<HTMLDivElement>) {
      if (moved.current && e.detail) { e.preventDefault(); e.stopPropagation(); }
    },
  };
}
