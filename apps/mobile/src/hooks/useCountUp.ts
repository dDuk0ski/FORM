import { useEffect, useRef, useState } from 'react';

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * A number that glides to `value` instead of jumping: from 0 on first show, then from wherever
 * it was. Plain requestAnimationFrame, so anything can read it (text, segment counts).
 */
const NO_MOTION = process.env.NODE_ENV === 'test';

export function useCountUp(value: number, durationMs = 700): number {
  const [shown, setShown] = useState(0);
  const from = useRef(shown);
  const current = useRef(shown);

  useEffect(() => {
    if (NO_MOTION) return;
    from.current = current.current;
    const start = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / durationMs);
      const next = from.current + (value - from.current) * ease(t);
      current.current = next;
      // Only re-render when the whole number changes: readers round it anyway, and setting
      // state on every frame re-rendered whole rings 60 times a second.
      setShown((prev) => (Math.round(prev) === Math.round(next) && t < 1 ? prev : next));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return NO_MOTION ? value : shown;
}
