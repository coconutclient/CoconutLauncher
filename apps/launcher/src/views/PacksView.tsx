import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Box,
  Check,
  Download,
  FolderOpen,
  LayoutGrid,
  Layers,
  List,
  Package,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CoconutPack,
  CreatePackInput,
  ModLoader,
  ModrinthProjectHit,
  ProjectType
} from '@coconut/shared-types';
import bgAlpine from '../assets/bg-alpine.jpg';
import bgAurora from '../assets/bg-aurora.jpg';
import bgCanyon from '../assets/bg-canyon.jpg';
import bgCavern from '../assets/bg-cavern.jpg';
import bgHero from '../assets/bg-hero.jpg';
import bgSakura from '../assets/bg-sakura.jpg';
import { LiquidToggle } from '../components/AppleControls';
import { NewProfileModal } from '../components/NewProfileModal';
import { playClick, playLaunch } from '../utils/uiSounds';

interface PacksViewProps {
  packs: CoconutPack[];
  initialDetailPackId?: string | null;
  onClearInitialDetail?: () => void;
  onRefresh: () => Promise<void>;
  onSelectPack: (packId: string) => void;
  onLaunch?: (pack: CoconutPack) => void;
  onBrowseModpacks?: () => void;
}

const WALLPAPERS = [bgHero, bgSakura, bgAurora, bgAlpine, bgCavern, bgCanyon];

const BUILTIN_PRESETS: Array<{
  id: string;
  name: string;
  mcVersion: string;
  loader: ModLoader;
  ramMb: number;
  image: string;
}> = [
  { id: 'preset-26.4', name: 'Coconut 26.4', mcVersion: '26.4', loader: 'fabric', ramMb: 4096, image: bgHero },
  { id: 'preset-26.3', name: 'Coconut 26.3', mcVersion: '26.3', loader: 'fabric', ramMb: 4096, image: bgSakura },
  { id: 'preset-26.2', name: 'Coconut 26.2', mcVersion: '26.2', loader: 'fabric', ramMb: 4096, image: bgAurora },
  { id: 'preset-1.21.11', name: 'Coconut 1.21.11', mcVersion: '1.21.11', loader: 'fabric', ramMb: 4096, image: bgAurora },
  { id: 'preset-1.21.8', name: 'Coconut 1.21.8', mcVersion: '1.21.8', loader: 'fabric', ramMb: 4096, image: bgCanyon },
  { id: 'preset-1.21.4', name: 'Coconut 1.21.4', mcVersion: '1.21.4', loader: 'fabric', ramMb: 4096, image: bgSakura }
];

const GAME_VERSIONS = ['26.4', '26.3', '26.2', '1.21.11', '1.21.10', '1.21.8', '1.21.5', '1.21.4', '1.21.1', '1.20.1'];

type GroupFilter = 'ALL' | 'CUSTOM' | 'FABRIC' | 'PRESETS';

export function PacksView({
  packs,
  initialDetailPackId,
  onClearInitialDetail,
  onRefresh,
  onSelectPack,
  onLaunch,
  onBrowseModpacks
}: PacksViewProps) {
  const [group, setGroup] = useState<GroupFilter>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Profile Detail View (OneClient + NoRisk-style)
  const [detailPackId, setDetailPackId] = useState<string | null>(initialDetailPackId ?? null);
  const [detailTab, setDetailTab] = useState<'overview' | 'logs' | 'screenshots' | 'mods' | 'settings'>('mods');
  const [modSearch, setModSearch] = useState('');
  const [contentTab, setContentTab] = useState<'mods' | 'resourcepacks' | 'shaders' | 'datapacks'>('mods');
  const [packMedia, setPackMedia] = useState<{
    packDir: string;
    screenshots: Array<{ name: string; fullPath: string; sizeKb: number; date: string; dataUrl: string }>;
    latestLog: string;
  } | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logLevel, setLogLevel] = useState<'ALL' | 'ERROR' | 'WARN' | 'INFO'>('ALL');
  const [zoomShot, setZoomShot] = useState<string | null>(null);
  const [modIcons, setModIcons] = useState<Record<string, string>>({});
  const [jarDragOver, setJarDragOver] = useState(false);

  useEffect(() => {
    if (initialDetailPackId) {
      setDetailPackId(initialDetailPackId);
      setDetailTab('overview');
    }
  }, [initialDetailPackId]);

  // Add Mods Drawer (NoRisk-style)
  const [addModsOpen, setAddModsOpen] = useState(false);
  const [addType, setAddType] = useState<ProjectType>('mod');
  const [addQuery, setAddQuery] = useState('');
  const [addVersion, setAddVersion] = useState<string>('1.21.11');
  const [addHits, setAddHits] = useState<ModrinthProjectHit[]>([]);
  const [addLoading, setAddLoading] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const detailPack = useMemo(
    () => packs.find((p) => p.id === detailPackId) ?? null,
    [packs, detailPackId]
  );

  const refreshPackMedia = () => {
    if (!detailPackId) return;
    void window.coconut.logs.getPackMedia(detailPackId).then(setPackMedia).catch(() => setPackMedia(null));
  };

  useEffect(() => {
    refreshPackMedia();
  }, [detailPackId, detailTab]);

  useEffect(() => {
    if (!detailPack) return;
    let alive = true;
    for (const mod of detailPack.mods) {
      if (mod.iconUrl || modIcons[mod.id]) continue;
      const url = mod.modrinthProjectId
        ? `https://api.modrinth.com/v2/project/${encodeURIComponent(mod.modrinthProjectId)}`
        : `https://api.modrinth.com/v2/search?query=${encodeURIComponent(mod.name)}&limit=1`;
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { icon_url?: string; hits?: Array<{ icon_url?: string }> } | null) => {
          if (!alive || !data) return;
          const icon = data.icon_url ?? data.hits?.[0]?.icon_url;
          if (icon) {
            setModIcons((prev) => (prev[mod.id] ? prev : { ...prev, [mod.id]: icon }));
          }
        })
        .catch(() => {
          // ignore
        });
    }
    return () => {
      alive = false;
    };
  }, [detailPack, modIcons]);

  const filteredPacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packs.filter((p) => {
      if (group === 'FABRIC' && p.loader !== 'fabric') return false;
      if (group === 'PRESETS') return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.mcVersion.toLowerCase().includes(q);
    });
  }, [packs, group, search]);

  const filteredPresets = useMemo(() => {
    if (group === 'CUSTOM') return [];
    const q = search.trim().toLowerCase();
    return BUILTIN_PRESETS.filter(
      (pr) => !q || pr.name.toLowerCase().includes(q) || pr.mcVersion.toLowerCase().includes(q)
    );
  }, [group, search]);

  const filteredMods = useMemo(() => {
    if (!detailPack) return [];
    const q = modSearch.trim().toLowerCase();
    return detailPack.mods.filter(
      (m) => !q || m.name.toLowerCase().includes(q) || m.fileName.toLowerCase().includes(q)
    );
  }, [detailPack, modSearch]);

  useEffect(() => {
    if (!addModsOpen) return;
    let alive = true;
    setAddLoading(true);
    const timer = window.setTimeout(() => {
      void window.coconut.core
        .searchModrinth({
          query: addQuery.trim(),
          projectType: addType,
          mcVersion: addVersion || undefined,
          loader: addType === 'mod' && detailPack ? detailPack.loader : undefined,
          limit: 18,
          offset: 0
        })
        .then((res) => {
          if (alive) setAddHits(res.hits);
        })
        .catch(() => {
          if (alive) setAddHits([]);
        })
        .finally(() => {
          if (alive) setAddLoading(false);
        });
    }, 220);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [addModsOpen, addType, addQuery, addVersion, detailPack]);

  const handleCreate = async (input: CreatePackInput) => {
    const created = await window.coconut.core.createPack(input);
    await onRefresh();
    onSelectPack(created.id);
    setDetailPackId(created.id);
  };

  const handleCreateFromPreset = async (preset: (typeof BUILTIN_PRESETS)[number]) => {
    playLaunch();
    const created = await window.coconut.core.createPack({
      name: preset.name,
      mcVersion: preset.mcVersion,
      loader: preset.loader,
      ramMb: preset.ramMb
    });
    await onRefresh();
    onSelectPack(created.id);
    onLaunch?.(created);
  };

  const handleImport = async () => {
    const imported = await window.coconut.core.importMrpack();
    if (imported) {
      await onRefresh();
      onSelectPack(imported.id);
      setDetailPackId(imported.id);
    }
  };

  const handleToggleMod = async (packId: string, modId: string, enabled: boolean) => {
    playClick();
    await window.coconut.core.togglePackMod(packId, modId, enabled);
    await onRefresh();
  };

  const handleDelete = async (packId: string) => {
    playClick();
    await window.coconut.core.deletePack(packId);
    if (detailPackId === packId) setDetailPackId(null);
    await onRefresh();
  };

  const handleInstallMod = async (hit: ModrinthProjectHit) => {
    if (!detailPack) return;
    playClick();
    setInstallingId(hit.projectId);
    try {
      await window.coconut.core.installModrinthMod(detailPack.id, hit.projectId, hit.title);
      await onRefresh();
    } finally {
      setInstallingId(null);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // 1. PROFILE DETAIL VIEW (NoRiskClient-inspired, Apple Liquid Glass)
  // ───────────────────────────────────────────────────────────────────────────
  if (detailPack) {
    const packIdx = Math.max(0, packs.findIndex((p) => p.id === detailPack.id));
    const coverImg = WALLPAPERS[packIdx % WALLPAPERS.length];

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setJarDragOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setJarDragOver(false);
          }
        }}
        onDrop={async (e) => {
          e.preventDefault();
          setJarDragOver(false);
          const jars = Array.from(e.dataTransfer.files).filter((f) =>
            f.name.toLowerCase().endsWith('.jar')
          );
          for (const jar of jars) {
            const arr = await jar.arrayBuffer();
            let binary = '';
            const bytes = new Uint8Array(arr);
            for (let i = 0; i < bytes.byteLength; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            const b64 = btoa(binary);
            await window.coconut.logs.addPackModBuffer(detailPack.id, jar.name, b64);
          }
          if (jars.length > 0) {
            playClick();
            setDetailTab('mods');
            await onRefresh();
          }
        }}
        className="relative flex h-full w-full flex-col gap-4 px-6 pb-4 pt-3"
      >
        {/* Full-Bleed Atmospheric Pack Wallpaper Backdrop */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={coverImg}
            alt=""
            className="h-full w-full scale-110 object-cover opacity-30 blur-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090c12]/35 via-[#090c12]/70 to-[#090c12]/92" />
        </div>

        {jarDragOver && (
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md">
            <div className="apple-glass flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-white/25 px-12 py-9 text-center shadow-2xl">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.08] text-white">
                <LayoutGrid className="h-6 w-6" />
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-white/20 bg-white/20 text-white">
                  <Plus className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              </div>
              <div className="text-sm font-extrabold text-white">Drop to add to this profile</div>
              <div className="text-xs text-slate-400">.jar Mod-Dateien direkt installieren</div>
            </div>
          </div>
        )}
        {/* Top Breadcrumb + Actions */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <button
            onClick={() => {
              playClick();
              setDetailPackId(null);
              onClearInitialDetail?.();
            }}
            className="apple-glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
            <span className="text-slate-500">/</span>
            <span className="text-white">{detailPack.name}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                playClick();
                void window.coconut.core.exportMrpack(detailPack.id);
              }}
              title="Als .mrpack exportieren"
              className="apple-glass flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            <button
              onClick={() => void handleDelete(detailPack.id)}
              title="Profil löschen"
              className="apple-glass rounded-full p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Profile Banner */}
        <div className="apple-glass relative z-10 flex items-center justify-between gap-4 rounded-3xl p-4">
          <div className="flex items-center gap-3.5">
            <img
              src={coverImg}
              alt=""
              className="h-14 w-14 rounded-xl object-cover ring-1 ring-white/20"
            />
            <div>
              <h2 className="text-lg font-extrabold text-white">{detailPack.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-slate-200">
                  MC {detailPack.mcVersion}
                </span>
                <span className="rounded-lg bg-white/10 px-2 py-0.5 capitalize text-slate-200">
                  {detailPack.loader}
                </span>
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-slate-300">
                  {detailPack.ramMb} MB RAM
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              playLaunch();
              onSelectPack(detailPack.id);
              onLaunch?.(detailPack);
            }}
            className="liquid-btn flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5 fill-white" />
            <span>Play</span>
          </button>
        </div>

        {/* OneClient-Style Apple Tab Bar */}
        <div className="apple-glass relative z-10 inline-flex w-fit items-center gap-1 rounded-full p-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'logs', label: 'Logs' },
              { id: 'screenshots', label: 'Screenshots' },
              { id: 'mods', label: `Mods (${detailPack.mods.length})` },
              { id: 'settings', label: 'Settings' }
            ] as const
          ).map((tab) => {
            const active = detailTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  playClick();
                  setDetailTab(tab.id);
                }}
                className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="pack-detail-tab-pill"
                    transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-white/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── TAB: OVERVIEW ── */}
        {detailTab === 'overview' && (
          <div className="relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Minecraft', value: detailPack.mcVersion },
                { label: 'Loader', value: detailPack.loader.toUpperCase() },
                { label: 'Aktive Mods', value: `${detailPack.mods.filter((m) => m.enabled).length} / ${detailPack.mods.length}` },
                { label: 'Arbeitsspeicher', value: `${detailPack.ramMb} MB` }
              ].map((stat) => (
                <div key={stat.label} className="apple-glass rounded-2xl p-4">
                  <div className="text-[11px] font-medium text-slate-400">{stat.label}</div>
                  <div className="mt-1 text-xl font-extrabold text-white">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="apple-glass flex flex-wrap items-center gap-2 rounded-2xl p-4 text-xs">
              <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 font-semibold text-slate-200">
                Fabric {detailPack.loaderVersion || 'Latest'}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 font-semibold text-slate-200">
                Coconut Clean UI Ready
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 font-semibold text-slate-300">
                {packMedia?.screenshots.length ?? 0} Screenshots
              </span>
            </div>
          </div>
        )}

        {/* ── TAB: LOGS ── */}
        {detailTab === 'logs' && (
          <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="apple-glass flex flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search this log..."
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
                />
              </div>

              <div className="apple-glass flex items-center gap-1 rounded-full p-1 text-[11px]">
                {(['ALL', 'ERROR', 'WARN', 'INFO'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => {
                      playClick();
                      setLogLevel(lvl);
                    }}
                    className={`rounded-full px-2.5 py-1 font-semibold transition ${
                      logLevel === lvl ? 'bg-white/[0.16] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  playClick();
                  refreshPackMedia();
                }}
                className="apple-glass rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                Aktualisieren
              </button>
            </div>

            <div className="apple-glass flex-1 overflow-y-auto rounded-2xl p-3 font-mono text-[11px] leading-relaxed text-slate-200">
              {!packMedia?.latestLog ? (
                <div className="py-10 text-center text-slate-400">
                  Noch kein `logs/latest.log` für dieses Profil vorhanden.
                </div>
              ) : (
                packMedia.latestLog
                  .split(/\r?\n/)
                  .filter((line) => {
                    if (logLevel !== 'ALL' && !line.includes(`/${logLevel}]`)) return false;
                    if (logSearch.trim() && !line.toLowerCase().includes(logSearch.trim().toLowerCase())) return false;
                    return true;
                  })
                  .slice(-250)
                  .map((line, i) => (
                    <div
                      key={i}
                      className={`whitespace-pre-wrap break-all px-1.5 py-0.5 ${
                        line.includes('/ERROR]')
                          ? 'text-rose-300'
                          : line.includes('/WARN]')
                            ? 'text-amber-300'
                            : 'text-slate-300'
                      }`}
                    >
                      <span className="mr-3 select-none text-slate-600">{i + 1}</span>
                      {line}
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* ── TAB: SCREENSHOTS ── */}
        {detailTab === 'screenshots' && (
          <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3">
            {!packMedia?.screenshots.length ? (
              <div className="apple-glass flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl text-xs text-slate-400">
                <span>Noch keine Screenshots in diesem Profil (`F2` im Spiel).</span>
              </div>
            ) : (
              <div className="grid flex-1 auto-rows-max grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {packMedia.screenshots.map((shot) => (
                  <button
                    key={shot.name}
                    onClick={() => setZoomShot(shot.dataUrl)}
                    className="apple-glass group overflow-hidden rounded-2xl text-left transition hover:ring-1 hover:ring-white/30"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-black/40">
                      <img
                        src={shot.dataUrl}
                        alt={shot.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-3 py-2">
                      <div className="truncate text-xs font-bold text-white">{shot.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {shot.sizeKb} KB · {shot.date}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {zoomShot && (
              <div
                onClick={() => setZoomShot(null)}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8 backdrop-blur-md"
              >
                <img src={zoomShot} alt="" className="max-h-full max-w-full rounded-2xl shadow-2xl" />
              </div>
            )}
          </div>
        )}

        {/* ── TAB: SETTINGS ── */}
        {detailTab === 'settings' && (
          <div className="relative z-10 flex flex-col gap-3">
            <div className="apple-glass flex items-center justify-between rounded-2xl p-4">
              <div>
                <div className="text-xs font-bold text-white">Profil-Ordner öffnen</div>
                <div className="text-[11px] text-slate-400">{packMedia?.packDir ?? detailPack.id}</div>
              </div>
              <button
                onClick={() => {
                  playClick();
                  if (packMedia?.packDir) void window.coconut.logs.openFolder(packMedia.packDir);
                }}
                className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/25"
              >
                Ordner öffnen
              </button>
            </div>
          </div>
        )}

        {/* ── TAB: MODS ── */}
        {detailTab === 'mods' && (
        <div className="relative z-10 flex min-h-0 flex-1 gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* Search Mods + Add Mods */}
            <div className="flex items-center gap-3">
              <div className="apple-glass flex flex-1 items-center gap-2 rounded-xl px-3.5 py-2">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  value={modSearch}
                  onChange={(e) => setModSearch(e.target.value)}
                  placeholder="Search mods..."
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
                />
              </div>

              <button
                onClick={() => {
                  playClick();
                  setAddVersion(detailPack.mcVersion);
                  setAddType(contentTab === 'mods' ? 'mod' : contentTab === 'resourcepacks' ? 'resourcepack' : 'shader');
                  setAddModsOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Mods</span>
              </button>
            </div>

            {/* 2-Column Installed Mods Grid */}
            <div className="grid flex-1 auto-rows-max content-start grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
              {filteredMods.length === 0 ? (
                <div className="apple-glass col-span-full flex flex-col items-center justify-center gap-2 rounded-2xl py-12 text-center">
                  <Package className="h-7 w-7 text-slate-500" />
                  <div className="text-xs font-semibold text-slate-300">
                    Noch keine Mods in diesem Profil
                  </div>
                  <button
                    onClick={() => {
                      playClick();
                      setAddVersion(detailPack.mcVersion);
                      setAddModsOpen(true);
                    }}
                    className="mt-1 rounded-xl bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                  >
                    + Mods von Modrinth hinzufügen
                  </button>
                </div>
              ) : (
                filteredMods.map((mod) => {
                  const iconSrc = mod.iconUrl || modIcons[mod.id];
                  return (
                  <div
                    key={mod.id}
                    className="apple-glass flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {iconSrc ? (
                        <img
                          src={iconSrc}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-slate-200">
                          <Box className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div
                          className={`truncate text-xs font-bold ${
                            mod.enabled ? 'text-white' : 'text-slate-500 line-through'
                          }`}
                        >
                          {mod.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">{mod.fileName}</div>
                      </div>
                    </div>

                    <LiquidToggle
                      checked={mod.enabled}
                      onChange={(next) => void handleToggleMod(detailPack.id, mod.id, next)}
                    />
                  </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Content Sidebar */}
          <aside className="apple-glass hidden w-60 shrink-0 flex-col justify-between rounded-2xl p-3.5 lg:flex">
            <div className="flex flex-col gap-1">
              <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Content
              </div>
              {(
                [
                  { id: 'mods', label: 'Mods', count: detailPack.mods.length },
                  { id: 'resourcepacks', label: 'Resource Packs' },
                  { id: 'shaders', label: 'Shader Packs' },
                  { id: 'datapacks', label: 'Data Packs' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    playClick();
                    setContentTab(item.id);
                    if (item.id !== 'mods') {
                      setAddVersion(detailPack.mcVersion);
                      setAddType(
                        item.id === 'resourcepacks'
                          ? 'resourcepack'
                          : item.id === 'shaders'
                            ? 'shader'
                            : 'mod'
                      );
                      setAddModsOpen(true);
                    }
                  }}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                    contentTab === item.id
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {'count' in item && (
                    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">
                      {item.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="border-t border-white/10 pt-3">
              <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quick Actions
              </div>
              <button
                onClick={() => {
                  playClick();
                  void window.coconut.logs.openWindow();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Logs & Konsole</span>
              </button>
            </div>
          </aside>
        </div>
        )}

        {/* Add Mods Slide-Over Drawer (NoRisk-style) */}
        <AnimatePresence>
          {addModsOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAddModsOpen(false)}
              className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ x: 40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 40, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="apple-glass flex h-full w-full max-w-4xl flex-col gap-4 border-l border-white/15 p-5 shadow-2xl"
              >
                {/* Drawer Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Sparkles className="h-4 w-4 text-sky-400" />
                    <span>ADD MODS</span>
                    <span className="text-slate-500">/</span>
                    <span className="text-slate-300">{detailPack.name}</span>
                  </div>
                  <button
                    onClick={() => setAddModsOpen(false)}
                    className="rounded-full bg-white/10 p-1.5 text-slate-300 transition hover:bg-white/20 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Tabs + Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex rounded-full bg-white/[0.06] p-1 text-xs">
                    {(
                      [
                        { id: 'mod', label: 'Mods' },
                        { id: 'resourcepack', label: 'Resourcepacks' },
                        { id: 'shader', label: 'Shaders' },
                        { id: 'modpack', label: 'Modpacks' }
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          playClick();
                          setAddType(t.id);
                        }}
                        className={`rounded-full px-3.5 py-1 font-semibold transition ${
                          addType === t.id ? 'bg-white/20 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="apple-glass flex w-64 items-center gap-2 rounded-xl px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={addQuery}
                      onChange={(e) => setAddQuery(e.target.value)}
                      placeholder="Search Modrinth..."
                      className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
                    />
                  </div>
                </div>

                {/* Drawer Body: Modrinth Results + Right Version Filter */}
                <div className="flex min-h-0 flex-1 gap-4">
                  <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
                    {addLoading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="h-20 animate-pulse rounded-xl bg-white/[0.05]" />
                      ))
                    ) : (
                      addHits.map((hit) => {
                        const isInstalled = detailPack.mods.some(
                          (m) => m.modrinthProjectId === hit.projectId
                        );
                        const busy = installingId === hit.projectId;
                        return (
                          <div
                            key={hit.projectId}
                            className="apple-glass flex items-center justify-between gap-3 rounded-xl p-3"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {hit.iconUrl ? (
                                <img
                                  src={hit.iconUrl}
                                  alt=""
                                  className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/15"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
                                  <Box className="h-5 w-5 text-slate-300" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-xs font-bold text-white">
                                    {hit.title}
                                  </span>
                                  <span className="text-[10px] text-slate-400">by {hit.author}</span>
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-300/80">
                                  {hit.description}
                                </p>
                              </div>
                            </div>

                            <button
                              disabled={isInstalled || busy}
                              onClick={() => void handleInstallMod(hit)}
                              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                                isInstalled
                                  ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/30'
                                  : 'bg-white text-slate-950 hover:bg-slate-200'
                              }`}
                            >
                              {isInstalled ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Installed</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{busy ? '...' : 'Install'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Game Versions Filter Column */}
                  <div className="hidden w-40 shrink-0 flex-col gap-1 overflow-y-auto border-l border-white/10 pl-3 sm:flex">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Game Versions
                    </div>
                    {GAME_VERSIONS.map((ver) => (
                      <button
                        key={ver}
                        onClick={() => {
                          playClick();
                          setAddVersion((prev) => (prev === ver ? '' : ver));
                        }}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          addVersion === ver
                            ? 'bg-white/15 text-white'
                            : 'text-slate-400 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span>{ver}</span>
                        {addVersion === ver && <Check className="h-3 w-3 text-sky-400" />}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. PROFILES LIST VIEW (NoRiskClient-inspired, Apple Liquid Glass)
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full w-full gap-5 px-6 pb-4 pt-3">
      {/* Left/Main: Search + Create + Profiles Rows */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="apple-glass flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-2">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search profiles..."
              className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
            />
          </div>

          <div className="apple-glass flex items-center gap-0.5 rounded-xl p-1">
            <button
              onClick={() => {
                playClick();
                setViewMode('list');
              }}
              title="Listenansicht"
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'list' ? 'bg-white/20 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                playClick();
                setViewMode('grid');
              }}
              title="Kartenansicht"
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'grid' ? 'bg-white/20 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={() => {
              playClick();
              setCreateOpen(true);
            }}
            className="apple-glass flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:bg-white/15"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create</span>
          </button>
        </div>

        {/* Profile Rows or Grid Cards */}
        <div
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0px, black 10px, black calc(100% - 18px), transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0px, black 10px, black calc(100% - 18px), transparent 100%)'
          }}
          className={
            viewMode === 'grid'
              ? 'grid flex-1 auto-rows-max content-start grid-cols-1 gap-3.5 overflow-y-auto pb-4 pt-2 pr-1 sm:grid-cols-2 lg:grid-cols-3'
              : 'flex flex-1 flex-col gap-2.5 overflow-y-auto pb-4 pt-2 pr-1'
          }
        >
          {viewMode === 'grid' ? (
            <>
              {filteredPacks.map((pack, idx) => (
                <div
                  key={pack.id}
                  onClick={() => {
                    playClick();
                    onSelectPack(pack.id);
                    setDetailPackId(pack.id);
                  }}
                  role="button"
                  tabIndex={0}
                  className="apple-glass group relative flex h-36 cursor-pointer flex-col justify-end overflow-hidden rounded-2xl p-4 transition hover:ring-1 hover:ring-white/30"
                >
                  <img
                    src={WALLPAPERS[idx % WALLPAPERS.length]}
                    alt=""
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75 transition duration-300 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="relative z-10 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-lg font-extrabold text-white">{pack.name}</div>
                      <div className="text-[11px] font-medium text-slate-300">
                        {pack.mcVersion} · <span className="capitalize">{pack.loader}</span> · {pack.mods.length} Mods
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playLaunch();
                        onSelectPack(pack.id);
                        onLaunch?.(pack);
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 shadow transition hover:scale-105"
                    >
                      <Play className="h-3.5 w-3.5 fill-slate-950" />
                    </button>
                  </div>
                </div>
              ))}

              {filteredPresets.map((preset) => (
                <div
                  key={preset.id}
                  onClick={() => void handleCreateFromPreset(preset)}
                  role="button"
                  tabIndex={0}
                  className="apple-glass group relative flex h-36 cursor-pointer flex-col justify-end overflow-hidden rounded-2xl p-4 transition hover:ring-1 hover:ring-white/30"
                >
                  <img
                    src={preset.image}
                    alt=""
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70 transition duration-300 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="relative z-10 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-lg font-extrabold text-white">{preset.mcVersion}</div>
                      <div className="text-[11px] font-medium text-slate-300">
                        {preset.name} · <span className="capitalize">{preset.loader}</span>
                      </div>
                    </div>
                    <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md">
                      Play
                    </span>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <>
              {filteredPacks.map((pack, idx) => (
            <div
              key={pack.id}
              className="apple-glass flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5 transition hover:bg-white/[0.1]"
            >
              <div
                onClick={() => {
                  playClick();
                  onSelectPack(pack.id);
                  setDetailPackId(pack.id);
                }}
                role="button"
                tabIndex={0}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5"
              >
                <img
                  src={WALLPAPERS[idx % WALLPAPERS.length]}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{pack.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
                    <span>{pack.mcVersion}</span>
                    <span className="text-slate-500">|</span>
                    <span className="capitalize">{pack.loader}</span>
                    <span className="text-slate-500">|</span>
                    <span>{pack.mods.length} Mods</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => {
                    playLaunch();
                    onSelectPack(pack.id);
                    onLaunch?.(pack);
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-200"
                >
                  <Play className="h-3 w-3 fill-slate-950" />
                  <span>Play</span>
                </button>
                <button
                  onClick={() => {
                    playClick();
                    onSelectPack(pack.id);
                    setDetailPackId(pack.id);
                  }}
                  className="apple-glass flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/15"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>MODS</span>
                </button>
                <button
                  onClick={() => void handleDelete(pack.id)}
                  title="Profil löschen"
                  className="apple-glass rounded-xl p-2 text-slate-400 transition hover:bg-rose-500/25 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          {filteredPresets.map((preset) => (
            <div
              key={preset.id}
              className="apple-glass flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5 opacity-90 transition hover:bg-white/[0.1] hover:opacity-100"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <img
                  src={preset.image}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white/15"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-white">{preset.name}</span>
                    <span className="rounded-md bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-200">
                      Preset
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{preset.mcVersion}</span>
                    <span>|</span>
                    <span className="capitalize">{preset.loader}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => void handleCreateFromPreset(preset)}
                className="apple-glass flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <Play className="h-3 w-3 fill-white" />
                <span>Create & Play</span>
              </button>
            </div>
          ))}
            </>
          )}
        </div>
      </div>

      {/* Right Sidebar: Groups (NoRisk-style) */}
      <aside className="apple-glass hidden w-64 shrink-0 flex-col justify-between rounded-2xl p-4 lg:flex">
        <div className="flex flex-col gap-1">
          <div className="mb-1.5 px-2 text-xs font-bold text-slate-200">Groups</div>
          {(
            [
              { id: 'ALL', label: 'ALL', count: packs.length + BUILTIN_PRESETS.length, icon: Layers },
              { id: 'CUSTOM', label: 'PROFILES', count: packs.length, icon: Package },
              {
                id: 'FABRIC',
                label: 'FABRIC',
                count: packs.filter((p) => p.loader === 'fabric').length,
                icon: Box
              },
              { id: 'PRESETS', label: 'COCONUT', count: BUILTIN_PRESETS.length, icon: Sparkles }
            ] as const
          ).map((g) => {
            const Icon = g.icon;
            const active = group === g.id;
            return (
              <button
                key={g.id}
                onClick={() => {
                  playClick();
                  setGroup(g.id);
                }}
                className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                  active ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{g.label}</span>
                </span>
                <span className="text-[11px] font-semibold text-slate-400">{g.count}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => {
            playClick();
            onBrowseModpacks?.();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Modrinth durchsuchen</span>
        </button>
      </aside>

      <NewProfileModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreate}
        onImportFile={handleImport}
        onBrowseModpacks={() => onBrowseModpacks?.()}
      />
    </div>
  );
}
