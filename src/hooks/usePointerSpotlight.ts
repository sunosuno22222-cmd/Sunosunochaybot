import { useCallback } from 'react';
import type React from 'react';

export function usePointerSpotlight() {
  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);
  }, []);

  return { onPointerMove: handlePointerMove };
}
