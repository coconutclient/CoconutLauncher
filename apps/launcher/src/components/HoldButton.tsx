import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playClick } from '../utils/uiSounds';

interface HoldButtonProps {
  label: string;
  done?: boolean;
  disabled?: boolean;
  holdMs?: number;
  onComplete: () => void | Promise<void>;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const makeSpring = (x: number, k: number, c: number): SpringState => ({ x, v: 0, t: x, k, c });
const stepSpring = (s: SpringState, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};

export function HoldButton({
  label,
  done = false,
  disabled = false,
  holdMs = 950,
  onComplete
}: HoldButtonProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const topRef = useRef<HTMLSpanElement | null>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const doneRef = useRef(done);
  doneRef.current = done;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const [isDoneAnim, setIsDoneAnim] = useState(false);

  const stateRef = useRef({
    holding: false,
    mode: 'idle' as 'idle' | 'holding' | 'done',
    fullW: 260,
    p: makeSpring(0, 260, 14),
    w: makeSpring(260, 320, 20),
    sc: makeSpring(1, 520, 20),
    shake: makeSpring(0, 700, 9),
    resetTimer: 0 as number
  });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const width = el.clientWidth || 260;
      stateRef.current.fullW = width;
      if (stateRef.current.mode !== 'done') {
        stateRef.current.w.x = width;
        stateRef.current.w.t = width;
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const st = stateRef.current;

      const sub = 4;
      const sdt = dt / sub;
      for (let i = 0; i < sub; i++) {
        if (st.holding && st.mode === 'holding') {
          st.p.x = Math.min(1, st.p.x + sdt / (holdMs / 1000));
          st.p.v = 0;
          st.p.t = st.p.x;
          if (st.p.x >= 1) {
            st.holding = false;
            st.mode = 'done';
            st.w.t = 42;
            st.sc.t = 1;
            st.sc.v += 2.5;
            setIsDoneAnim(true);
            playClick();
            void onCompleteRef.current();
            window.clearTimeout(st.resetTimer);
            st.resetTimer = window.setTimeout(() => {
              st.w.t = st.fullW;
              st.p.x = 0;
              st.p.v = 0;
              st.p.t = 0;
              st.mode = 'idle';
              setIsDoneAnim(false);
            }, 1350);
          }
        } else {
          stepSpring(st.p, sdt);
        }
        stepSpring(st.w, sdt);
        stepSpring(st.sc, sdt);
        stepSpring(st.shake, sdt);
      }

      if (btnRef.current && fillRef.current && topRef.current) {
        const w = Math.max(42, st.w.x);
        const fw = Math.max(0, st.p.x) * w;
        btnRef.current.style.width = `${w.toFixed(2)}px`;
        btnRef.current.style.transform = `translateX(${st.shake.x.toFixed(2)}px) scale(${st.sc.x.toFixed(4)})`;
        fillRef.current.style.width = `${fw.toFixed(2)}px`;
        topRef.current.style.clipPath = `inset(0 ${Math.max(0, w - fw).toFixed(2)}px 0 0)`;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(stateRef.current.resetTimer);
    };
  }, [holdMs]);

  const start = () => {
    const st = stateRef.current;
    if (disabledRef.current || doneRef.current || st.mode !== 'idle') return;
    st.holding = true;
    st.mode = 'holding';
    st.sc.t = 0.96;
  };

  const stop = () => {
    const st = stateRef.current;
    if (st.mode !== 'holding') return;
    st.holding = false;
    st.mode = 'idle';
    st.sc.t = 1;
    if (st.p.x < 1) {
      st.p.t = 0;
      st.shake.v += 240 * Math.min(1, st.p.x * 2 + 0.3);
    }
  };

  return (
    <div ref={wrapRef} className="mt-3 flex h-[42px] w-full items-center justify-center">
      {done && !isDoneAnim ? (
        <div className="flex h-[42px] w-full items-center justify-center gap-1.5 rounded-full bg-white/[0.08] text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Applied</span>
        </div>
      ) : (
        <button
          ref={btnRef}
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            start();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          onContextMenu={(e) => e.preventDefault()}
          style={{ touchAction: 'none' }}
          className={`relative h-[42px] cursor-pointer select-none overflow-hidden rounded-full text-xs font-bold tracking-tight outline-none transition-colors duration-200 ${
            isDoneAnim
              ? 'bg-[#34d17a] text-[#04140a]'
              : 'bg-white/[0.12] text-white ring-1 ring-white/15 hover:bg-white/[0.16]'
          }`}
        >
          <span
            className={`pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap transition-all duration-200 ${
              isDoneAnim ? 'opacity-0 blur-[4px]' : 'opacity-100'
            }`}
          >
            {label}
          </span>

          <span
            ref={fillRef}
            className={`pointer-events-none absolute bottom-0 left-0 top-0 rounded-full bg-white transition-opacity duration-200 ${
              isDoneAnim ? 'opacity-0' : 'opacity-100'
            }`}
            style={{ width: 0 }}
          />

          <span
            ref={topRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap text-black transition-all duration-200 ${
              isDoneAnim ? 'opacity-0 blur-[4px]' : 'opacity-100'
            }`}
            style={{ clipPath: 'inset(0 100% 0 0)' }}
          >
            {label}
          </span>

          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-[#04140a] transition-opacity duration-150 ${
              isDoneAnim ? 'opacity-100 delay-100' : 'opacity-0'
            }`}
          >
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              style={{
                strokeDasharray: 24,
                strokeDashoffset: isDoneAnim ? 0 : 24,
                transition: 'stroke-dashoffset 0.42s cubic-bezier(.65,0,.35,1) 0.14s'
              }}
            />
          </svg>
        </button>
      )}
    </div>
  );
}
