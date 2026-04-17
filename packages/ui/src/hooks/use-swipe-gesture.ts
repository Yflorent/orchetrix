import { useRef, useCallback, useEffect, type RefObject } from "react";

export interface SwipeHandlers {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
}

interface SwipeState {
  startX: number;
  startY: number;
  startTime: number;
}

const SWIPE_THRESHOLD = 50;
const SWIPE_VELOCITY = 0.3;

export function useSwipeGesture<T extends HTMLElement>(
  ref: RefObject<T | null>,
  handlers: SwipeHandlers,
) {
  const state = useRef<SwipeState | null>(null);

  const onTouchStart = useCallback((e: TouchEvent) => {
    const touch = e.touches[0] as Touch | undefined;
    if (!touch) return;
    state.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
    };
  }, []);

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (!state.current) return;
      const touch = e.changedTouches[0] as Touch | undefined;
      if (!touch) return;
      const dx = touch.clientX - state.current.startX;
      const dy = touch.clientY - state.current.startY;
      const dt = Date.now() - state.current.startTime;
      const vx = Math.abs(dx) / dt;
      const vy = Math.abs(dy) / dt;

      state.current = null;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) >= SWIPE_THRESHOLD && vx >= SWIPE_VELOCITY) {
          if (dx > 0) handlers.onSwipeRight?.();
          else handlers.onSwipeLeft?.();
        }
      } else {
        if (Math.abs(dy) >= SWIPE_THRESHOLD && vy >= SWIPE_VELOCITY) {
          if (dy > 0) handlers.onSwipeDown?.();
          else handlers.onSwipeUp?.();
        }
      }
    },
    [handlers],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [ref, onTouchStart, onTouchEnd]);
}
