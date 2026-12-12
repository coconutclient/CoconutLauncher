import { motion } from 'framer-motion';
import { FolderOpen, Maximize2, Minus, Search, Square, Terminal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LogLineEntry, RunningInstanceInfo } from '../../electron/preload';
import bgHero from '../assets/bg-hero.jpg';
import logoImg from '../assets/logo.jpg';
import { playClick } from '../utils/uiSounds';

type LevelFilter = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';

const LEVEL_BADGE: Record<LevelFilter, string> = {
  ERROR: 'text-rose-300',
  WARN: 'text-amber-200',
  INFO: 'text-slate-100',
  DEBUG: 'text-sky-200'
};

export function LogsWindow() {
  const [logs, setLogs] = useState<LogLineEntry[]>([]);
  const [instances, setInstances] = useState<RunningInstanceInfo[]>([]);
  const [query, setQuery] = useState('');
  const [enabledLevels, setEnabledLevels] = useState<Record<LevelFilter, boolean>>({
    ERROR: true,
    WARN: true,
    INFO: true,
    DEBUG: true
  });
  const [following, setFollowing] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.coconut.logs.getState().then((state) => {
      setLogs(state.logs);
      setInstances(state.instances);
    });

    const offLine = window.coconut.logs.onLine((entry) => {
      setLogs((prev) => {
        const next = [...prev, entry];
        return next.length > 3000 ? next.slice(-3000) : next;
      });
    });

    const offInstances = window.coconut.logs.onInstances((list) => {
      setInstances(list);
    });

    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      offLine();
      offInstances();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (following && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, following]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((line) => {
      if (!enabledLevels[line.level]) return false;
      if (q && !line.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, enabledLevels, query]);

  const activeInstance = instances.find((i) => i.running) ?? instances[instances.length - 1] ?? null;

  const formatUptime = (startedAt: number) => {
    const sec = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#06080d] text-slate-100 select-none">
      {/* Ambient Liquid Glass Wallpaper Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 scale-105 bg-cover bg-center opacity-30 blur-xl"
        style={{ backgroundImage: `url(${bgHero})` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#06080d]/70 via-[#06080d]/80 to-[#06080d]/95" />

      {/* Titlebar */}
      <header className="drag-region relative z-20 flex h-14 shrink-0 items-center justify-between px-6">
        <div className="no-drag flex items-center gap-3">
          <div className="h-8 w-8 overflow-hidden rounded-xl shadow-md ring-1 ring-white/20">
            <img src={logoImg} alt="Coconut" className="h-full w-full scale-125 object-cover" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-[0.18em] text-white">COCONUT</span>
            <span className="apple-glass rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
              Live Logs
            </span>
          </div>
        </div>

        <div className="no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => void window.coconut.window.minimize()}
            className="rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void window.coconut.window.maximize()}
            className="rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => void window.coconut.window.close()}
            className="rounded-full p-2 text-slate-400 transition hover:bg-rose-500/80 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Floating Apple Liquid Glass Panels */}
      <main className="relative z-10 flex min-h-0 flex-1 gap-4 px-6 pb-6">
        {/* Left: Frosted Glass Console Card */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="apple-glass flex min-w-0 flex-1 flex-col overflow-hidden rounded-[26px]"
        >
          {/* Filter Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 px-5 py-3.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Logs durchsuchen..."
                className="w-full rounded-full border border-white/12 bg-white/[0.06] py-1.5 pl-9 pr-3.5 text-xs text-white placeholder-slate-400 outline-none transition focus:border-white/30"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] p-1">
              {(['ERROR', 'WARN', 'INFO', 'DEBUG'] as LevelFilter[]).map((lvl) => {
                const on = enabledLevels[lvl];
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      playClick();
                      setEnabledLevels((prev) => ({ ...prev, [lvl]: !prev[lvl] }));
                    }}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider transition ${
                      on
                        ? 'bg-white/[0.16] text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Log Stream */}
          <div
            ref={scrollRef}
            onScroll={() => {
              const el = scrollRef.current;
              if (!el) return;
              const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
              if (atBottom !== following) setFollowing(atBottom);
            }}
            className="flex-1 overflow-y-auto bg-black/35 px-5 py-3.5 font-mono text-[11.5px] leading-relaxed select-text"
          >
            {filteredLogs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500">
                <Terminal className="h-6 w-6 opacity-50" />
                <p className="font-sans text-xs">Warte auf Minecraft-Ausgabe...</p>
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <div key={entry.id} className="whitespace-pre-wrap break-all py-[1.5px]">
                  <span className="mr-2.5 text-slate-500">[{entry.timestamp}]</span>
                  <span className={LEVEL_BADGE[entry.level]}>{entry.text}</span>
                </div>
              ))
            )}
          </div>

          {/* Console Footer */}
          <div className="flex items-center justify-between border-t border-white/10 px-5 py-2.5 text-[11px] text-slate-400">
            <div className="flex items-center gap-3">
              <span className="font-medium text-slate-300">{filteredLogs.length} Zeilen</span>
              <button
                type="button"
                onClick={() => setFollowing((f) => !f)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  following
                    ? 'bg-white/[0.12] text-white'
                    : 'bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              >
                {following ? '● Auto-Scroll' : 'Auto-Scroll pausiert'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                playClick();
                setLogs([]);
                void window.coconut.logs.clear();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
            >
              <Trash2 className="h-3 w-3" />
              Leeren
            </button>
          </div>
        </motion.section>

        {/* Right: Floating Liquid Glass Instances Sidebar */}
        <motion.aside
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.04 }}
          className="apple-glass flex w-72 shrink-0 flex-col justify-between rounded-[26px] p-5"
        >
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Instanzen
            </p>
            {instances.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-xs text-slate-400">
                Keine aktive Instanz.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {instances.map((inst) => (
                  <div
                    key={inst.packId}
                    className="rounded-2xl border border-white/15 bg-white/[0.07] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-white">{inst.packName}</p>
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          inst.running
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                            : 'bg-slate-500'
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {inst.username} · {inst.mcVersion} ({inst.loader})
                    </p>
                    {inst.running && (
                      <p className="mt-2 inline-block rounded-full bg-emerald-400/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                        Läuft · {formatUptime(inst.startedAt)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeInstance && (
            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="truncate font-bold text-white">{activeInstance.packName}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  PID {activeInstance.pid || '—'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!activeInstance.running}
                  onClick={() => {
                    playClick();
                    void window.coconut.logs.stopInstance(activeInstance.packId);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-slate-100 disabled:opacity-40"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stoppen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    void window.coconut.logs.openFolder(activeInstance.gameDir);
                  }}
                  title="Pack-Ordner öffnen"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.08] p-2 text-slate-200 transition hover:bg-white/[0.16] hover:text-white"
                >
                  <FolderOpen className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </motion.aside>
      </main>
    </div>
  );
}
