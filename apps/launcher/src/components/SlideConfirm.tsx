import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playClick } from '../utils/uiSounds';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const H = 44;
const PAD = 4;
const GRIP = H - PAD * 2;
const MIN = 220;
const MAX = 380;
const CORNER = H / 2;
const SWELL = 1.03;
const HOLD = 1500;

interface SlideConfirmProps {
  label?: string;
  doneLabel?: string;
  applied?: boolean;
  disabled?: boolean;
  width?: number;
  onConfirm?: () => void | Promise<void>;
}

export function SlideConfirm({
  label = 'Slide to apply',
  doneLabel = 'Applied',
  applied = false,
  disabled = false,
  width = 286,
  onConfirm
}: SlideConfirmProps) {
  const [done, setDone] = useState(false);
  const [held, setHeld] = useState(false);
  const [hot, setHot] = useState(false);
  const track = useRef<HTMLDivElement | null>(null);
  const grip = useRef<{ id: number; grab: number | null; moved: boolean } | null>(null);
  const beat = useRef(0);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const x = useMotionValue(0);
  const anchor = useMotionValue(0);
  const pulse = useMotionValue(1);
  const shown = useMotionValue(1);

  const span = clamp(Math.round(width), MIN, MAX);
  const TRAVEL = span - PAD * 2 - GRIP;
  const r = CORNER;
  const gripR = Math.max(0, r - PAD);
  const mark = TRAVEL * 0.92;

  const stiff = 260 + (50 / 100) * 640;
  const spring = {
    type: 'spring' as const,
    stiffness: stiff,
    damping: 2 * Math.sqrt(stiff * 0.9),
    mass: 0.9
  };
  const home = { ...spring, damping: 2 * Math.sqrt(stiff * 0.9) * 0.62 };

  useEffect(
    () => () => {
      window.clearTimeout(beat.current);
      loose.current?.();
    },
    []
  );

  const loose = useRef<(() => void) | null>(null);
  const live = useRef<{
    move: (e: PointerEvent) => void;
    up: (e: PointerEvent) => void;
  }>({ move: () => {}, up: () => {} });

  const watch = () => {
    loose.current?.();
    const onMove = (e: PointerEvent) => live.current.move(e);
    const onUp = (e: PointerEvent) => {
      live.current.up(e);
      loose.current?.();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    loose.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      loose.current = null;
    };
  };

  const seen = useTransform(x, (v) => clamp(v, 0, TRAVEL));
  const wide = useTransform([seen, anchor], ([v, a]: number[]) => GRIP + clamp(a - v, 0, TRAVEL));
  const over = useTransform(x, (v) => Math.max(0, -v));
  const squash = useTransform(over, (o) => 1 - Math.min(0.08, o / 110));
  const wash = useTransform(seen, (v) => v + GRIP);
  const say = useTransform(seen, [0, TRAVEL * 0.55], [1, 0]);
  const arrow = useTransform(
    [seen, shown],
    ([v, on]: number[]) => on * clamp(1 - (v - TRAVEL * 0.55) / (TRAVEL * 0.4), 0, 1)
  );

  const sx = useTransform(squash, (q) => q * (hot && !held && !done ? SWELL : 1));
  const sy = useTransform(squash, (q) => (1 / q) * (hot && !held && !done ? SWELL : 1));

  const local = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return 0;
    const k = box.width / span;
    return (clientX - box.left) / (k || 1);
  };

  const finish = () => {
    setDone(true);
    playClick();
    anchor.set(TRAVEL);
    x.set(TRAVEL);
    animate(shown, 0, { duration: 0.16 });
    animate(x, 0, spring);
    animate(pulse, [1, 0.974, 1], {
      duration: 0.42,
      times: [0, 0.62, 1],
      ease: [0.33, 0.55, 0.2, 1],
      delay: 0.1
    });
    void onConfirmRef.current?.();
    beat.current = window.setTimeout(() => {
      setDone(false);
      animate(shown, 1, { duration: 0.22, delay: 0.12 });
      animate(anchor, 0, { type: 'spring', stiffness: 380, damping: 34, mass: 0.9 });
    }, HOLD);
  };

  const down = (e: React.PointerEvent) => {
    if (done || disabled || applied) return;
    e.stopPropagation();
    grip.current = { id: e.pointerId, grab: null, moved: false };
    setHeld(true);
    try {
      track.current?.setPointerCapture(e.pointerId);
    } catch {
      // not live
    }
    watch();
  };

  const move = (e: PointerEvent | React.PointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    const at = local(e.clientX);
    if (g.grab === null) {
      g.grab = at - x.get();
      return;
    }
    const next = clamp(at - g.grab, 0, TRAVEL);
    if (Math.abs(next - x.get()) > 0.5) g.moved = true;
    x.set(next);
  };

  const up = (e: PointerEvent | React.PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    grip.current = null;
    try {
      track.current?.releasePointerCapture?.(e.pointerId);
    } catch {
      // never captured
    }
    setHeld(false);
    if (x.get() >= mark) finish();
    else animate(x, 0, home);
  };

  live.current = { move, up };

  if (applied && !done) {
    return (
      <div
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#34d17a]/20 text-xs font-semibold text-[#3ce085] ring-1 ring-[#34d17a]/35"
        style={{ height: H }}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        <span>{doneLabel}</span>
      </div>
    );
  }

  return (
    <div className="mt-3 flex w-full items-center justify-center" style={{ height: H }}>
      <motion.div
        ref={track}
        onPointerDown={down}
        style={{ width: span, height: H, borderRadius: r, scale: pulse, touchAction: 'none' }}
        className={`relative flex select-none items-center overflow-hidden bg-white/[0.08] ring-1 ring-white/15 ${
          disabled ? 'opacity-40' : 'cursor-pointer'
        }`}
      >
        {/* Wash behind handle */}
        <motion.i
          aria-hidden="true"
          className="pointer-events-none absolute left-[4px] top-[4px] bottom-[4px] bg-white/[0.12]"
          style={{ width: wash, borderRadius: gripR }}
        />

        {/* Track label */}
        <motion.span
          style={{ opacity: say }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center pl-6 text-xs font-semibold tracking-tight text-slate-300"
        >
          {label}
        </motion.span>

        {/* Sliding Handle */}
        <motion.button
          type="button"
          onPointerEnter={() => setHot(true)}
          onPointerLeave={() => setHot(false)}
          style={{
            x: seen,
            scaleX: sx,
            scaleY: sy,
            width: wide,
            height: GRIP,
            borderRadius: gripR,
            left: PAD,
            top: PAD
          }}
          transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.7 }}
          aria-label={done ? doneLabel : label}
          className={`absolute flex items-center justify-center overflow-hidden shadow-md transition-colors duration-200 ${
            done ? 'bg-[#34d17a] text-[#04140a]' : 'bg-white text-black'
          }`}
        >
          <motion.span
            style={{ opacity: arrow }}
            aria-hidden="true"
            className="pointer-events-none absolute flex items-center justify-center"
          >
            <ArrowRight size={17} strokeWidth={2.3} />
          </motion.span>

          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{ opacity: done ? 1 : 0, scale: done ? 1 : 0.7 }}
            transition={{ duration: 0.16, ease: [0.33, 0.55, 0.2, 1] }}
            className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap text-xs font-bold"
          >
            <Check size={16} strokeWidth={2.6} />
            <span>{doneLabel}</span>
          </motion.span>
        </motion.button>
      </motion.div>
    </div>
  );
}
