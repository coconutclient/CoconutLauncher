import { useEffect, useRef } from 'react';

interface Spring {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const makeSpring = (x: number, k = 260, c = 22): Spring => ({ x, v: 0, t: x, k, c });
const stepSpring = (s: Spring, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function WeightWave({
  text,
  className = ''
}: {
  text: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const REST = 700;
    const LIGHT = 400;
    const BOLD = 850;
    const SPREAD = 0.16;

    el.innerHTML = '';
    const letters = [...text].map((ch) => {
      const span = document.createElement('span');
      span.textContent = ch;
      span.style.display = 'inline-block';
      span.style.whiteSpace = 'pre';
      span.style.fontWeight = String(REST);
      el.appendChild(span);
      return { el: span, w: makeSpring(REST, 260, 22) };
    });

    const focus = makeSpring(0.5, 180, 24);
    let hover = false;
    let raf = 0;
    let last = performance.now();

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      hover = true;
      focus.t = (e.clientX - r.left) / (r.width || 1);
    };
    const onLeave = () => {
      hover = false;
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      for (let k = 0; k < 4; k++) {
        stepSpring(focus, dt / 4);
        letters.forEach((l) => stepSpring(l.w, dt / 4));
      }

      const total = el.offsetWidth || 1;
      const centres = letters.map((l) => (l.el.offsetLeft + l.el.offsetWidth / 2) / total);

      letters.forEach((l, k) => {
        if (hover) {
          const d = (centres[k] - focus.x) / SPREAD;
          const g = Math.exp(-d * d);
          l.w.t = LIGHT + (BOLD - LIGHT) * g;
        } else {
          l.w.t = REST;
        }
        l.el.style.fontWeight = clamp(l.w.x, 100, 900).toFixed(1);
      });

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [text]);

  return <p ref={containerRef} aria-label={text} className={className} />;
}
