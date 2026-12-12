import { AnimatePresence, motion } from 'framer-motion';
import { Compass, House, Layers, Play, Search, Settings, Shirt } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CoconutPack } from '@coconut/shared-types';
import { playClick, playDockTick, playLaunch } from '../utils/uiSounds';
import type { NavTab } from './Titlebar';

interface SpotlightModalProps {
  open: boolean;
  onClose: () => void;
  packs: CoconutPack[];
  onSelectTab: (tab: NavTab) => void;
  onSelectAndLaunchPack: (pack: CoconutPack) => void;
}

interface SpotlightItem {
  id: string;
  label: string;
  hint: string;
  Icon: typeof House;
  action: () => void;
}

export function SpotlightModal({
  open,
  onClose,
  packs,
  onSelectTab,
  onSelectAndLaunchPack
}: SpotlightModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<SpotlightItem[]>(() => {
    const base: SpotlightItem[] = [
      { id: 'nav-play', label: 'Home', hint: 'Tab', Icon: House, action: () => onSelectTab('play') },
      { id: 'nav-packs', label: 'Versions & Packs', hint: 'Tab', Icon: Layers, action: () => onSelectTab('packs') },
      { id: 'nav-browse', label: 'Browse Mods (Modrinth)', hint: 'Tab', Icon: Compass, action: () => onSelectTab('modrinth') },
      { id: 'nav-wardrobe', label: 'Wardrobe (Skins & Capes)', hint: 'Tab', Icon: Shirt, action: () => onSelectTab('wardrobe') },
      { id: 'nav-settings', label: 'Settings', hint: 'Tab', Icon: Settings, action: () => onSelectTab('settings') }
    ];

    const packItems: SpotlightItem[] = packs.map((p) => ({
      id: `pack-${p.id}`,
      label: `Launch ${p.name}`,
      hint: `MC ${p.mcVersion} • ${p.loader}`,
      Icon: Play,
      action: () => {
        playLaunch();
        onSelectAndLaunchPack(p);
      }
    }));

    const all = [...packItems, ...base];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q)
    );
  }, [packs, query, onSelectTab, onSelectAndLaunchPack]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => {
        const next = Math.min(items.length - 1, i + 1);
        playDockTick(next % 5);
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => {
        const next = Math.max(0, i - 1);
        playDockTick(next % 5);
        return next;
      });
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      playClick();
      items[selectedIndex].action();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-28 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ type: 'spring', stiffness: 440, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="apple-glass w-full max-w-lg overflow-hidden rounded-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Spotlight Suche — Packs, Tabs, Launch..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 outline-none"
              />
              <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5">
              {items.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">Keine Treffer</div>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.Icon;
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      onMouseEnter={() => {
                        if (selectedIndex !== idx) {
                          setSelectedIndex(idx);
                          playDockTick(idx % 5);
                        }
                      }}
                      onClick={() => {
                        playClick();
                        item.action();
                        onClose();
                      }}
                      className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                        active ? 'text-white' : 'text-slate-300'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="spotlight-active"
                          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-white/[0.12]"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-slate-300" />
                        <span className="font-semibold">{item.label}</span>
                      </div>
                      <span className="relative z-10 text-[11px] text-slate-400">{item.hint}</span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
