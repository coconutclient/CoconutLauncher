import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { playClick, playToggle } from '../utils/uiSounds';

export function LiquidToggle({
  checked,
  onChange,
  label
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        const next = !checked;
        playToggle(next);
        onChange(next);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked
          ? 'bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
          : 'bg-white/15'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`h-5 w-5 rounded-full bg-white shadow-md ${
          checked ? 'ml-auto' : 'ml-0'
        }`}
      />
    </button>
  );
}

interface Spring {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const makeSpring = (x: number, k = 400, c = 30): Spring => ({ x, v: 0, t: x, k, c });
const tuneSpring = (s: Spring, k: number, c: number) => {
  s.k = k;
  s.c = c;
};
const stepSpring = (s: Spring, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Jelly Slider (DesignBookmark): thumb stretches with velocity and a gooey
 * liquid value drop peels out of the thumb while dragging.
 */
export function TactileSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix = ''
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  suffix?: string;
}) {
  const filterId = `jelly-goo-${useId().replace(/:/g, '')}`;
  const railRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const dropLabelRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const initialRatio = clamp((value - min) / Math.max(max - min, 1), 0, 1);
  const ratioRef = useRef(initialRatio);

  useEffect(() => {
    ratioRef.current = clamp((value - min) / Math.max(max - min, 1), 0, 1);
  }, [value, min, max]);

  useEffect(() => {
    const rail = railRef.current;
    const fill = fillRef.current;
    const thumb = thumbRef.current;
    const drop = dropRef.current;
    const dropLabel = dropLabelRef.current;
    if (!rail || !fill || !thumb || !drop || !dropLabel) return;

    const R = 11;
    const TR = 13;
    const D = 17;
    const OX = 40;
    const OY = 76;
    const CY = 16;
    const RISE = -34;
    const REST_DROP = 0.45;

    let Wd = rail.clientWidth || 220;
    const span = () => Math.max(Wd - 2 * R, 1);
    const toX = (r: number) => R + r * span();
    const toRatio = (x: number) => clamp((x - R) / span(), 0, 1);

    const X = makeSpring(toX(ratioRef.current), 900, 50);
    const DX = makeSpring(toX(ratioRef.current), 260, 18);
    const DY = makeSpring(CY, 420, 22);
    const DS = makeSpring(REST_DROP, 420, 22);
    const PS = makeSpring(1, 520, 16);

    const rubber = (x: number, lo: number, hi: number, d = 16) =>
      x < lo
        ? lo - (1 - 1 / (((lo - x) * 0.55) / d + 1)) * d
        : x > hi
          ? hi + (1 - 1 / (((x - hi) * 0.55) / d + 1)) * d
          : x;

    let dragging = false;
    let hover = false;
    let lastEmitted = value;

    const sync = () => {
      DY.t = dragging ? CY + RISE : CY;
      DS.t = dragging ? 1 : REST_DROP;
      PS.t = dragging ? 1.15 : hover ? 1.07 : 1;
    };

    const emitFromX = (x: number) => {
      const r = toRatio(x);
      const raw = min + r * (max - min);
      const snapped = Math.round(raw / step) * step;
      const clampedVal = clamp(snapped, min, max);
      if (clampedVal !== lastEmitted) {
        lastEmitted = clampedVal;
        onChangeRef.current(clampedVal);
      }
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      try {
        rail.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      tuneSpring(X, 900, 50);
      const lx = e.clientX - rail.getBoundingClientRect().left;
      X.t = rubber(lx, R, Wd - R);
      emitFromX(X.t);
      sync();
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const lx = e.clientX - rail.getBoundingClientRect().left;
      X.t = rubber(lx, R, Wd - R);
      emitFromX(X.t);
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      tuneSpring(X, 300, 14);
      const r = toRatio(X.t);
      const raw = min + r * (max - min);
      const snapped = clamp(Math.round(raw / step) * step, min, max);
      const snappedRatio = (snapped - min) / Math.max(max - min, 1);
      X.t = toX(snappedRatio);
      emitFromX(X.t);
      sync();
    };

    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        hover = true;
        sync();
      }
    };

    const onLeave = () => {
      hover = false;
      sync();
    };

    rail.addEventListener('pointerdown', onDown);
    rail.addEventListener('pointermove', onMove);
    rail.addEventListener('pointerup', onEnd);
    rail.addEventListener('pointercancel', onEnd);
    rail.addEventListener('pointerenter', onEnter);
    rail.addEventListener('pointerleave', onLeave);

    const ro = new ResizeObserver(() => {
      const w = rail.clientWidth;
      if (!w || w === Wd) return;
      Wd = w;
      X.x = X.t = DX.x = DX.t = toX(ratioRef.current);
      X.v = DX.v = 0;
    });
    ro.observe(rail);

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      if (!dragging) {
        X.t = toX(ratioRef.current);
      }
      DX.t = X.x;

      for (let k = 0; k < 4; k++) {
        stepSpring(X, dt / 4);
        stepSpring(DX, dt / 4);
        stepSpring(DY, dt / 4);
        stepSpring(DS, dt / 4);
        stepSpring(PS, dt / 4);
      }

      const x = X.x;
      const st = 1 + Math.min(Math.abs(X.v) / 2400, 0.38);
      thumb.style.transform = `translate(${x - TR + OX}px,${CY - TR + OY}px) scale(${st * PS.x},${PS.x / st})`;

      const tilt = clamp((DX.x - X.x) * 0.9, -26, 26);
      const dTr = `translate(${DX.x - D}px,${DY.x - D}px) rotate(${tilt}deg) scale(${DS.x})`;
      drop.style.transform = `translate(${OX}px,${OY}px) ${dTr}`;
      dropLabel.style.transform = dTr;
      dropLabel.style.opacity = String(clamp((DS.x - 0.7) / 0.25, 0, 1));

      const dispVal = clamp(Math.round(min + toRatio(x) * (max - min)), min, max);
      dropLabel.textContent = `${dispVal}${suffix ? '' : ''}`;

      fill.style.width = `${clamp(x, 0, Math.max(Wd, 0)) * clamp((x - R) / R, 0, 1)}px`;

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      rail.removeEventListener('pointerdown', onDown);
      rail.removeEventListener('pointermove', onMove);
      rail.removeEventListener('pointerup', onEnd);
      rail.removeEventListener('pointercancel', onEnd);
      rail.removeEventListener('pointerenter', onEnter);
      rail.removeEventListener('pointerleave', onLeave);
    };
  }, [min, max, step, suffix]);

  const tickCount = Math.floor((max - min) / step);

  return (
    <div className="relative select-none pt-1">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
          <feColorMatrix
            in="b"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
            result="g"
          />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </svg>

      <div ref={railRef} className="relative h-8 cursor-pointer touch-none">
        <div className="absolute left-0 right-0 top-[13px] h-1.5 overflow-hidden rounded-full bg-white/15">
          <div ref={fillRef} className="h-full rounded-full bg-white" />
        </div>

        <div
          className="pointer-events-none absolute -left-10 -right-10 -top-[76px] h-[132px]"
          style={{ filter: `url(#${filterId})` }}
        >
          <div
            ref={dropRef}
            className="absolute left-0 top-0 h-[34px] w-[34px] rounded-full bg-white will-change-transform"
          />
          <div
            ref={thumbRef}
            className="absolute left-0 top-0 h-[26px] w-[26px] rounded-full bg-white will-change-transform"
          />
        </div>

        <div
          ref={dropLabelRef}
          className="pointer-events-none absolute left-0 top-0 grid h-[34px] w-[34px] place-items-center text-[11px] font-bold tabular-nums text-slate-950 will-change-transform"
        >
          {value}
        </div>
      </div>

      {/* Scale ticks */}
      <div className="mt-1 flex justify-between px-[11px]">
        {Array.from({ length: tickCount + 1 }).map((_, idx) => {
          const tickVal = min + idx * step;
          const on = tickVal <= value;
          const major = idx === 0 || idx === tickCount || idx % 4 === 0;
          return (
            <span
              key={tickVal}
              className={`w-[1.5px] rounded-full transition-colors ${
                major ? 'h-2' : 'h-1'
              } ${on ? 'bg-white/80' : 'bg-white/20'}`}
            />
          );
        })}
      </div>

      {suffix && (
        <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
          <span>
            {min}
            {suffix}
          </span>
          <span>
            {max}
            {suffix}
          </span>
        </div>
      )}
    </div>
  );
}

export function LiquidSelect({
  value,
  options,
  onChange,
  direction = 'down'
}: {
  value: string;
  options: string[];
  onChange: (next: string) => void;
  direction?: 'up' | 'down';
}) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hlId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeHighlight = hovered ?? value;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          playClick();
          setOpen((v) => !v);
        }}
        className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.14]"
      >
        <span>{value}</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          className="inline-flex text-slate-300"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: direction === 'up' ? 8 : -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: direction === 'up' ? 6 : -6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            onMouseLeave={() => setHovered(null)}
            className={`apple-glass absolute right-0 z-50 min-w-[185px] rounded-[18px] p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.6)] ${
              direction === 'up' ? 'bottom-full mb-2 origin-bottom-right' : 'top-full mt-2 origin-top-right'
            }`}
          >
            {options.map((opt) => {
              const selected = opt === value;
              const isLit = activeHighlight === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onMouseEnter={() => setHovered(opt)}
                  onClick={() => {
                    playClick();
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={`relative flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    selected || isLit ? 'text-white' : 'text-slate-300'
                  }`}
                >
                  {isLit && (
                    <motion.span
                      layoutId={`select-hl-${hlId}`}
                      transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white/[0.14]"
                    />
                  )}
                  <span className="relative z-10">{opt}</span>
                  {selected && <Check className="relative z-10 h-3.5 w-3.5 text-white" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
