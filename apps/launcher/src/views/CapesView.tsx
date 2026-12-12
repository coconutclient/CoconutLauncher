import { Check, Sparkles } from 'lucide-react';
import { SkinViewer3D } from '../components/SkinViewer3D';

export interface CapePreset {
  id: string;
  name: string;
  tag: string;
  colors: [string, string, string];
}

export const CAPE_PRESETS: CapePreset[] = [
  { id: 'none', name: 'Kein Cape', tag: 'Standard', colors: ['#1e293b', '#0f172a', '#020617'] },
  { id: 'coconut-emerald', name: 'Coconut Emerald', tag: 'Founder', colors: ['#10b981', '#059669', '#064e3b'] },
  { id: 'sunset-island', name: 'Sunset Island', tag: 'Season 1', colors: ['#f59e0b', '#ea580c', '#7c2d12'] },
  { id: 'abyssal-cyan', name: 'Abyssal Cyan', tag: 'PvP', colors: ['#38bdf8', '#0284c7', '#0c4a6e'] },
  { id: 'obsidian-gold', name: 'Obsidian Gold', tag: 'VIP', colors: ['#eab308', '#1e293b', '#090d16'] }
];

export function generateCapeTexture(colors: [string, string, string]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 17);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.55, colors[1]);
    grad.addColorStop(1, colors[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 22, 17);

    // Subtle geometric emblem on cape front (x:1..11, y:1..17)
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(5, 5, 2, 2);
    ctx.fillRect(4, 7, 4, 4);
    ctx.fillRect(5, 11, 2, 2);
  }
  return canvas.toDataURL('image/png');
}

interface CapesViewProps {
  username: string;
  activeSkinUrl?: string;
  activeCapeId: string;
  activeCapeUrl?: string;
  onSelectCape: (capeId: string, capeUrl?: string) => void;
}

export function CapesView({
  username,
  activeSkinUrl,
  activeCapeId,
  activeCapeUrl,
  onSelectCape
}: CapesViewProps) {
  return (
    <div className="flex h-full w-full gap-6 p-6">
      <div className="glass-panel flex w-80 shrink-0 flex-col items-center justify-between rounded-xl p-5">
        <div className="flex w-full items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          Cape Vorschau (drehbar)
        </div>

        <SkinViewer3D
          username={username}
          skinUrl={activeSkinUrl}
          capeUrl={activeCapeUrl}
          width={240}
          height={320}
        />

        <div className="w-full rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-center text-[11px] text-slate-400">
          Ziehe den Charakter mit der Maus, um das Cape von hinten zu sehen.
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-white">Coconut Capes & Cosmetics</h2>
          <p className="text-xs text-slate-400">
            Wähle ein Cape — es wird direkt in der 3D-Vorschau und über die Client-Bridge
            synchronisiert.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {CAPE_PRESETS.map((cape) => {
            const selected = activeCapeId === cape.id;
            return (
              <button
                key={cape.id}
                onClick={() =>
                  onSelectCape(
                    cape.id,
                    cape.id === 'none' ? undefined : generateCapeTexture(cape.colors)
                  )
                }
                className={`glass-card relative flex flex-col gap-3 rounded-xl p-4 text-left transition ${
                  selected ? 'border-emerald-400/60 bg-emerald-400/10' : ''
                }`}
              >
                {selected && (
                  <span className="absolute right-3 top-3 rounded-full bg-emerald-400 p-0.5 text-slate-950">
                    <Check className="h-3 w-3" />
                  </span>
                )}
                <div
                  className="h-24 w-14 self-center rounded-md border border-white/15 shadow-lg"
                  style={{
                    background: `linear-gradient(180deg, ${cape.colors[0]}, ${cape.colors[1]}, ${cape.colors[2]})`
                  }}
                />
                <div>
                  <div className="text-sm font-bold text-white">{cape.name}</div>
                  <div className="text-[11px] text-slate-400">{cape.tag}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
