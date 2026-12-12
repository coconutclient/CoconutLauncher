import { useEffect, useRef } from 'react';

interface GooMorphTextProps {
  words?: string[];
  meltSeconds?: number;
  holdSeconds?: number;
  className?: string;
}

export function GooMorphText({
  words = ['COCONUT', 'CLIENT'],
  meltSeconds = 0.8,
  holdSeconds = 3.2,
  className = ''
}: GooMorphTextProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const aRef = useRef<HTMLSpanElement>(null);
  const bRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const A = aRef.current;
    const B = bRef.current;
    if (!box || !A || !B || words.length < 2) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cur = 0;
    let nxt = 0;
    let t = 0;
    let melting = false;
    let hold = holdSeconds;
    let last = performance.now();
    let raf = 0;

    A.textContent = words[0];
    A.style.filter = 'none';
    A.style.opacity = '1';
    A.style.transform = 'scale(1)';
    B.textContent = '';
    B.style.opacity = '0';

    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const ease = (x: number) => x * x * (3 - 2 * x);

    const applyLook = (el: HTMLSpanElement, f: number) => {
      const blur = (1 - f) * 6;
      el.style.filter = f >= 0.995 ? 'none' : `blur(${blur.toFixed(2)}px)`;
      el.style.opacity = Math.pow(clamp(f, 0, 1), 0.7).toFixed(3);
      el.style.transform = `scale(${(0.96 + 0.04 * f).toFixed(4)})`;
    };

    const startMelt = (targetIdx: number) => {
      if (melting || targetIdx === cur) return;
      nxt = targetIdx;
      t = 0;
      melting = true;
      A.textContent = words[cur];
      B.textContent = words[nxt];
    };

    const onEnter = () => {
      if (!melting) {
        startMelt((cur + 1) % words.length);
      }
    };
    box.addEventListener('pointerenter', onEnter);

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      if (!reduce) {
        if (melting) {
          t += dt / meltSeconds;
          if (t >= 1) {
            cur = nxt;
            melting = false;
            hold = holdSeconds;
            A.textContent = words[cur];
            B.textContent = '';
            applyLook(A, 1);
            B.style.opacity = '0';
          } else {
            const f = ease(clamp(t, 0, 1));
            applyLook(A, 1 - f);
            applyLook(B, f);
          }
        } else {
          hold -= dt;
          if (hold <= 0) {
            startMelt((cur + 1) % words.length);
          }
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      box.removeEventListener('pointerenter', onEnter);
    };
  }, [words, meltSeconds, holdSeconds]);

  return (
    <span
      ref={boxRef}
      aria-label={words.join(' ')}
      className={`relative inline-grid items-center justify-items-start ${className}`}
    >
      <span
        ref={aRef}
        aria-hidden="true"
        className="col-start-1 row-start-1 origin-left whitespace-nowrap will-change-[filter,opacity,transform]"
      />
      <span
        ref={bRef}
        aria-hidden="true"
        className="col-start-1 row-start-1 origin-left whitespace-nowrap will-change-[filter,opacity,transform]"
      />
    </span>
  );
}
