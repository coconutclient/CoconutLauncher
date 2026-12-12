import { useEffect, useRef } from 'react';

interface Spring {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const makeSpring = (x: number, k = 420, c = 26): Spring => ({ x, v: 0, t: x, k, c });
const stepSpring = (s: Spring, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function WordRoll({
  lead = 'Built for',
  words = ['players', 'builders', 'creators', 'speed'],
  className = ''
}: {
  lead?: string;
  words?: string[];
  className?: string;
}) {
  const slotRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;

    slot.innerHTML = '';
    const width = makeSpring(0, 320, 30);
    let live: Array<{
      el: HTMLSpanElement;
      letters: Array<{ el: HTMLSpanElement; s: Spring }>;
      out: boolean;
    }> = [];
    let idx = 0;
    let raf = 0;
    let last = performance.now();
    const timers: Array<{ t: number; fn: () => void }> = [];

    const after = (sec: number, fn: () => void) => {
      const t = { t: sec, fn };
      timers.push(t);
      return t;
    };

    const makeWord = (word: string) => {
      const el = document.createElement('span');
      el.style.position = 'absolute';
      el.style.left = '0';
      el.style.top = '0';
      el.style.display = 'flex';
      const letters = [...word].map((ch) => {
        const l = document.createElement('span');
        l.textContent = ch;
        l.style.display = 'inline-block';
        l.style.whiteSpace = 'pre';
        l.style.willChange = 'transform,opacity';
        el.appendChild(l);
        return { el: l, s: makeSpring(1, 420, 26) };
      });
      slot.appendChild(el);
      return { el, letters, out: false };
    };

    const show = (word: string, first = false) => {
      live.forEach((w) => {
        if (w.out) return;
        w.out = true;
        w.letters.forEach((l, k) => after(k * 0.022, () => { l.s.t = -1; }));
        after(1, () => {
          w.el.remove();
          live = live.filter((x) => x !== w);
        });
      });

      const w = makeWord(word);
      w.letters.forEach((l, k) => {
        if (first) {
          l.s.x = 0;
          l.s.t = 0;
        } else {
          after(0.06 + k * 0.028, () => { l.s.t = 0; });
        }
      });
      live.push(w);
      width.t = w.el.offsetWidth;
      if (first) width.x = width.t;
    };

    show(words[0], true);

    let elapsed = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      elapsed += dt;

      if (elapsed >= 2.5) {
        elapsed = 0;
        idx = (idx + 1) % words.length;
        show(words[idx], false);
      }

      for (let i = timers.length - 1; i >= 0; i--) {
        if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
      }

      for (let k = 0; k < 4; k++) {
        stepSpring(width, dt / 4);
        live.forEach((w) => w.letters.forEach((l) => stepSpring(l.s, dt / 4)));
      }

      slot.style.width = `${width.x}px`;
      live.forEach((w) =>
        w.letters.forEach((l) => {
          const y = l.s.x;
          l.el.style.transform = `translateY(${y * 105}%)`;
          l.el.style.opacity = String(clamp(1 - Math.abs(y) * 0.9, 0, 1));
        })
      );

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
    };
  }, [words]);

  return (
    <div className={`flex items-center gap-[0.28em] whitespace-nowrap ${className}`}>
      <span className="text-slate-400">{lead}</span>
      <span
        ref={slotRef}
        className="relative block h-[1.25em] text-white"
        style={{ clipPath: 'inset(0 -0.5em)' }}
      />
    </div>
  );
}
