import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CoconutPack, ModrinthProjectHit, ProjectType } from '@coconut/shared-types';
import bgAlpine from '../assets/bg-alpine.jpg';
import bgAurora from '../assets/bg-aurora.jpg';
import bgHero from '../assets/bg-hero.jpg';
import bgSakura from '../assets/bg-sakura.jpg';
import { resetSmoothScroll } from '../utils/smoothScroll';
import { playClick, playLaunch } from '../utils/uiSounds';

const PACK_BGS = [bgAurora, bgHero, bgSakura, bgAlpine];

interface ModrinthViewProps {
  packs: CoconutPack[];
  selectedPackId: string | null;
  onSelectPack?: (packId: string) => void;
  onInstalled: () => Promise<void>;
  onBackHome?: () => void;
}

const PROJECT_TYPES: Array<{ id: ProjectType; label: string }> = [
  { id: 'mod', label: 'Mods' },
  { id: 'resourcepack', label: 'Textures' },
  { id: 'shader', label: 'Shaders' },
  { id: 'modpack', label: 'Modpacks' }
];

const CATEGORIES = [
  'All',
  'Optimization',
  'Utility',
  'Library',
  'Decoration',
  'Adventure',
  'Equipment',
  'Magic',
  'Social',
  'Storage'
];

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function ModrinthView({
  packs,
  selectedPackId,
  onSelectPack,
  onInstalled,
  onBackHome
}: ModrinthViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [packPickerOpen, setPackPickerOpen] = useState(false);
  const [packSearch, setPackSearch] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [projectType, setProjectType] = useState<ProjectType>('mod');
  const [hits, setHits] = useState<ModrinthProjectHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const pageSize = 12;
  const activePack = packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null;

  const fetchResults = async (targetPage = page) => {
    setLoading(true);
    setStatusMsg(null);
    const effectiveQuery =
      query.trim() || (category !== 'All' ? category.toLowerCase() : '');
    try {
      const res = await window.coconut.core.searchModrinth({
        query: effectiveQuery,
        projectType,
        mcVersion: activePack?.mcVersion,
        loader: activePack?.loader,
        limit: pageSize,
        offset: targetPage * pageSize
      });
      setHits(res.hits);
      setTotalHits(res.totalHits);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Modrinth-Suche fehlgeschlagen');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
    void fetchResults(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectType, category]);

  const handleInstall = async (hit: ModrinthProjectHit) => {
    if (!activePack) {
      setStatusMsg('Bitte erstelle zuerst ein Pack im Versions-Tab.');
      return;
    }
    playClick();
    setInstallingId(hit.projectId);
    setStatusMsg(null);
    try {
      await window.coconut.core.installModrinthMod(activePack.id, hit.projectId, hit.title);
      await onInstalled();
      playLaunch();
      setStatusMsg(`${hit.title} in "${activePack.name}" installiert.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Installation fehlgeschlagen');
    } finally {
      setInstallingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalHits / pageSize));

  return (
    <div ref={scrollRef} className="relative h-full w-full overflow-y-auto bg-[#090c12]">
      <div className="relative flex min-h-full w-full flex-col pb-28 pt-16">
        {/* Full-Bleed Top Artwork Bleed */}
        <div className="pointer-events-none absolute left-0 right-0 top-0 h-60 overflow-hidden">
          <img src={bgHero} alt="" className="h-full w-full object-cover opacity-25 blur-[2px]" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090c12]/30 via-[#090c12]/75 to-[#090c12]" />
        </div>

      {/* Compact Top Toolbar (no bulky hero header) */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-8 pt-2">
        <div className="flex flex-wrap items-center gap-2.5">
          {onBackHome && (
            <button
              onClick={() => {
                playClick();
                onBackHome();
              }}
              title="Zurück"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Apple Segmented Control Sub-Tabs */}
          <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] p-1 backdrop-blur-xl">
            {PROJECT_TYPES.map((pt) => {
              const active = projectType === pt.id;
              return (
                <button
                  key={pt.id}
                  onClick={() => {
                    playClick();
                    setProjectType(pt.id);
                    resetSmoothScroll(scrollRef.current, 0);
                  }}
                  className={`relative rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="browse-tab-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                    />
                  )}
                  <span className="relative z-10">{pt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              setPackPickerOpen(true);
            }}
            className="apple-glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/15 hover:text-white"
          >
            <span>
              {activePack
                ? `${activePack.mcVersion} ${activePack.loader} • ${activePack.name}`
                : 'Kein Pack ausgewählt'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            playClick();
            setPage(0);
            resetSmoothScroll(scrollRef.current, 0);
            void fetchResults(0);
          }}
          className="relative flex items-center"
        >
          <Search className="pointer-events-none absolute left-3.5 z-10 h-3.5 w-3.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Modrinth durchsuchen..."
            className="w-64 rounded-full border border-white/12 bg-white/[0.06] py-1.5 pl-9 pr-4 text-xs text-white placeholder-slate-400 outline-none backdrop-blur-xl transition focus:border-white/25 focus:bg-white/[0.1]"
          />
        </form>
      </div>

      {/* Main Content: Left Categories + 3-Col Mod Grid */}
      <div className="relative z-10 flex flex-1 items-start gap-6 px-8 pt-4">
        {/* Left Categories */}
        <aside className="hidden w-40 shrink-0 flex-col gap-1 pr-2 md:sticky md:top-20 md:flex md:self-start">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Categories
          </div>
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                onClick={() => {
                  playClick();
                  setCategory(cat);
                }}
                className={`rounded-full px-3 py-1.5 text-left text-xs font-medium transition ${
                  active
                    ? 'bg-white/[0.12] text-white'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </aside>

        {/* Right Grid */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span>
              {formatDownloads(totalHits)} results • page {page + 1} of {totalPages}
            </span>
            {statusMsg && <span className="font-medium text-emerald-300">{statusMsg}</span>}
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {loading
              ? Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[92px] animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]"
                  />
                ))
              : hits.map((hit, idx) => {
                  const isInstalled =
                    activePack?.mods.some((m) => m.modrinthProjectId === hit.projectId) ?? false;
                  const isInstalling = installingId === hit.projectId;
                  const tags = hit.categories.slice(0, 4);

                  return (
                    <motion.div
                      key={hit.projectId}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.15) }}
                      className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 backdrop-blur-md transition-[background-color,border-color] duration-200 hover:border-white/[0.16] hover:bg-white/[0.075]"
                    >
                      {/* Mod Icon */}
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.05] shadow-sm">
                        {hit.iconUrl ? (
                          <img
                            src={hit.iconUrl}
                            alt={hit.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-sm font-bold text-slate-400">
                            {hit.title.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>

                      {/* Title, Author, Description & Tags */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 truncate">
                          <h3 className="truncate text-[14px] font-semibold tracking-tight text-white">
                            {hit.title}
                          </h3>
                          <span className="shrink-0 text-xs text-slate-400">by {hit.author}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-slate-300/85">
                          {hit.description}
                        </p>
                        {tags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-white/[0.08] bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium capitalize text-slate-300"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Right Downloads + Install Pill */}
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <div className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Download className="h-3 w-3" />
                          <span>{formatDownloads(hit.downloads)}</span>
                        </div>
                        <motion.button
                          layout
                          transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                          whileHover={!isInstalling && !isInstalled && activePack ? { scale: 1.03 } : undefined}
                          whileTap={!isInstalling && !isInstalled && activePack ? { scale: 0.94 } : undefined}
                          disabled={isInstalling || isInstalled || !activePack}
                          onClick={() => void handleInstall(hit)}
                          className={`relative flex items-center justify-center overflow-hidden rounded-full px-4 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                            isInstalled
                              ? 'border border-white/15 bg-white/[0.08] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                              : isInstalling
                                ? 'border border-white/15 bg-white/[0.12] text-white'
                                : 'bg-white text-slate-950 shadow-sm hover:bg-slate-200 disabled:opacity-45'
                          }`}
                        >
                          {isInstalling && (
                            <motion.span
                              aria-hidden="true"
                              initial={{ x: '-100%' }}
                              animate={{ x: '100%' }}
                              transition={{ repeat: Infinity, duration: 1.05, ease: 'easeInOut' }}
                              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                            />
                          )}
                          <AnimatePresence mode="popLayout" initial={false}>
                            {isInstalled ? (
                              <motion.span
                                key="installed"
                                initial={{ opacity: 0, scale: 0.78, y: 4 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.82, y: -4 }}
                                transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                                className="relative z-10 flex items-center gap-1.5"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="h-3.5 w-3.5 text-emerald-400"
                                >
                                  <motion.path
                                    d="M5 12.5l4.5 4.5L19 7.5"
                                    initial={{ pathLength: 0 }}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1], delay: 0.05 }}
                                  />
                                </svg>
                                <span>Installed</span>
                              </motion.span>
                            ) : isInstalling ? (
                              <motion.span
                                key="loading"
                                initial={{ opacity: 0, scale: 0.82, y: 4 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.82, y: -4 }}
                                transition={{ type: 'spring', stiffness: 480, damping: 30 }}
                                className="relative z-10 flex items-center gap-1.5"
                              >
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                <span>Lädt...</span>
                              </motion.span>
                            ) : (
                              <motion.span
                                key="install"
                                initial={{ opacity: 0, scale: 0.86, y: 4 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.86, y: -4 }}
                                transition={{ type: 'spring', stiffness: 480, damping: 30 }}
                                className="relative z-10 flex items-center gap-1.5"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Installieren</span>
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </motion.button>
                      </div>
                    </motion.div>
                  );
                })}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-2 py-6">
            <button
              disabled={page === 0}
              onClick={() => {
                playClick();
                const next = Math.max(0, page - 1);
                setPage(next);
                resetSmoothScroll(scrollRef.current, 0);
                void fetchResults(next);
              }}
              className="rounded-full border border-white/10 bg-white/[0.05] p-2 text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-xs font-medium text-slate-300">
              {page + 1} / {totalPages}
            </span>
            <button
              disabled={page + 1 >= totalPages}
              onClick={() => {
                playClick();
                const next = page + 1;
                setPage(next);
                resetSmoothScroll(scrollRef.current, 0);
                void fetchResults(next);
              }}
              className="rounded-full border border-white/10 bg-white/[0.05] p-2 text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      </div>

      {/* OneClient-Style Target Pack / Instance Selector Modal */}
      <AnimatePresence>
        {packPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPackPickerOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="apple-glass flex max-h-[80vh] w-full max-w-3xl flex-col gap-4 rounded-2xl border border-white/15 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-white">Ziel-Profil auswählen</span>
                <div className="flex items-center gap-2">
                  <div className="apple-glass flex items-center gap-2 rounded-xl px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={packSearch}
                      onChange={(e) => setPackSearch(e.target.value)}
                      placeholder="Instanzen suchen..."
                      className="w-44 bg-transparent text-xs text-white placeholder-slate-400 outline-none"
                    />
                  </div>
                  <button
                    onClick={() => setPackPickerOpen(false)}
                    className="rounded-lg bg-white/10 p-1.5 text-slate-300 transition hover:bg-white/20 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {packs
                  .filter(
                    (p) =>
                      !packSearch.trim() ||
                      p.name.toLowerCase().includes(packSearch.trim().toLowerCase()) ||
                      p.mcVersion.toLowerCase().includes(packSearch.trim().toLowerCase())
                  )
                  .map((p, idx) => {
                    const active = p.id === activePack?.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => {
                          playClick();
                          onSelectPack?.(p.id);
                          setPackPickerOpen(false);
                        }}
                        className={`apple-glass group relative flex h-32 flex-col justify-end overflow-hidden rounded-2xl p-3.5 text-left transition ${
                          active ? 'ring-2 ring-white' : 'hover:ring-1 hover:ring-white/30'
                        }`}
                      >
                        <img
                          src={PACK_BGS[idx % PACK_BGS.length]}
                          alt=""
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70 transition duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                        <div className="relative z-10">
                          <div className="truncate text-base font-extrabold text-white">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-medium text-slate-300">
                            {p.mcVersion} · <span className="capitalize">{p.loader}</span> ·{' '}
                            {p.mods.length} Mods
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
