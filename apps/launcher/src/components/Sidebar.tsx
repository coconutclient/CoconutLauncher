import { Boxes, Compass, Play, Settings, Shirt, Sparkles } from 'lucide-react';
import logoImg from '../assets/logo.jpg';

export type NavTab = 'play' | 'packs' | 'modrinth' | 'skins' | 'capes' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

const ITEMS: Array<{ id: NavTab; label: string; icon: typeof Play }> = [
  { id: 'play', label: 'Play', icon: Play },
  { id: 'packs', label: 'Profiles', icon: Boxes },
  { id: 'modrinth', label: 'Mods', icon: Compass },
  { id: 'skins', label: 'Skins', icon: Shirt },
  { id: 'capes', label: 'Capes', icon: Sparkles }
];

export function Sidebar({ activeTab, onSelect }: SidebarProps) {
  return (
    <aside className="relative z-20 flex w-[68px] shrink-0 flex-col items-center justify-between border-r border-white/[0.07] bg-[#0d1016] py-3">
      <div className="flex w-full flex-col items-center gap-3 px-2">
        <button
          onClick={() => onSelect('play')}
          className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-white/10 transition hover:border-white/25"
        >
          <img src={logoImg} alt="Coconut Client" className="h-full w-full object-cover" />
        </button>

        <div className="h-px w-8 bg-white/[0.07]" />

        <nav className="flex w-full flex-col items-center gap-1">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`relative flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[10px] font-semibold tracking-wide transition ${
                  active
                    ? 'bg-white/[0.09] text-white'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-emerald-400" />
                )}
                <Icon className={`h-[17px] w-[17px] ${active ? 'text-emerald-400' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="w-full px-2">
        <button
          onClick={() => onSelect('settings')}
          title="Settings"
          className={`relative flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[10px] font-semibold transition ${
            activeTab === 'settings'
              ? 'bg-white/[0.09] text-white'
              : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
          }`}
        >
          {activeTab === 'settings' && (
            <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-emerald-400" />
          )}
          <Settings className={`h-[17px] w-[17px] ${activeTab === 'settings' ? 'text-emerald-400' : ''}`} />
        </button>
      </div>
    </aside>
  );
}
