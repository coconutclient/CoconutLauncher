import { useEffect, useRef } from 'react';

interface ChristmasOverlayProps {
  enabled: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
}

const LIGHT_COLORS = [
  'rgba(255, 214, 130, 0.85)', // warm gold
  'rgba(180, 225, 255, 0.80)', // frost ice
  'rgba(255, 115, 120, 0.78)', // soft berry red
  'rgba(130, 235, 185, 0.75)'  // pine emerald
];

export function ChristmasOverlay({ enabled }: ChristmasOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const flakes: Flake[] = Array.from({ length: 44 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.1 + Math.random() * 2.4,
      vy: 14 + Math.random() * 24,
      vx: -6 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.45
    }));

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx.clearRect(0, 0, width, height);
      const t = now * 0.001;

      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(t * 0.9 + f.phase) * 9) * dt;
        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        if (f.x < -8) f.x = width + 8;
        if (f.x > width + 8) f.x = -8;

        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.1);
        grad.addColorStop(0, `rgba(255, 255, 255, ${f.alpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(220, 238, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      {/* Subtle Apple-clean top micro-fairy lights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex h-3 items-start justify-around px-10 opacity-80"
      >
        {Array.from({ length: 18 }).map((_, idx) => {
          const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
          const delay = `${(idx * 0.27) % 2.4}s`;
          return (
            <span
              key={idx}
              className="mt-[3px] h-[4px] w-[4px] rounded-full animate-pulse"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 8px 2px ${color}`,
                animationDelay: delay,
                animationDuration: '3.2s'
              }}
            />
          );
        })}
      </div>

      {/* Soft falling snow canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      />
    </>
  );
}
