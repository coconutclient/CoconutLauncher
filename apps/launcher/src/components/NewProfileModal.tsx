import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  FolderUp,
  PackagePlus,
  Search,
  Sparkles,
  Star,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CreatePackInput, ModLoader } from '@coconut/shared-types';
import { playClick, playLaunch } from '../utils/uiSounds';
import { LiquidSelect, LiquidToggle, TactileSlider } from './AppleControls';
import { LoaderBanner, LoaderIcon } from './LoaderArtwork';

interface NewProfileModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreatePackInput) => Promise<void>;
  onImportFile: () => Promise<void>;
  onBrowseModpacks: () => void;
}

type Step = 1 | 2 | 3 | 4;
type VersionFilter = 'all' | 'recommended' | 'classic';

interface VersionEntry {
  version: string;
  tag: string;
  recommended?: boolean;
  classic?: boolean;
}

const MC_VERSIONS: VersionEntry[] = [
  { version: '26.4', tag: 'Neueste Edition', recommended: true },
  { version: '26.3', tag: 'Release' },
  { version: '26.2', tag: 'Release' },
  { version: '26.1.2', tag: 'Hotfix' },
  { version: '26.1.1', tag: 'Release' },
  { version: '26.1', tag: 'Release' },
  { version: '1.21.11', tag: 'Mounts of Mayhem', recommended: true },
  { version: '1.21.10', tag: 'Release' },
  { version: '1.21.9', tag: 'Release' },
  { version: '1.21.8', tag: 'Release' },
  { version: '1.21.7', tag: 'Release' },
  { version: '1.21.6', tag: 'Release' },
  { version: '1.21.5', tag: 'Spring to Life' },
  { version: '1.21.4', tag: 'Stable', recommended: true },
  { version: '1.21.1', tag: 'Modding-Standard', recommended: true },
  { version: '1.21', tag: 'Tricky Trials' },
  { version: '1.20.4', tag: 'SMP & PvP', classic: true },
  { version: '1.20.1', tag: 'Modpack-Klassiker', classic: true },
  { version: '1.19.4', tag: 'Leichtgewicht', classic: true },
  { version: '1.16.5', tag: 'Nether Update', classic: true },
  { version: '1.8.9', tag: 'Classic PvP', recommended: true, classic: true }
];

const LOADERS: Array<{
  id: ModLoader;
  label: string;
  subtitle: string;
  recommended?: boolean;
  versions: string[];
}> = [
  {
    id: 'fabric',
    label: 'Fabric',
    subtitle: 'Schnell, leicht & Coconut API-kompatibel',
    recommended: true,
    versions: ['0.20.1 (Stable)', '0.16.10', '0.16.9']
  },
  {
    id: 'vanilla',
    label: 'Vanilla',
    subtitle: 'Unmodifiziertes Original-Minecraft',
    versions: ['Native']
  },
  {
    id: 'forge',
    label: 'Forge',
    subtitle: 'Klassischer Mod-Loader für große Modpacks',
    versions: ['54.1.0 (Latest)', '52.0.28', '47.3.12']
  },
  {
    id: 'neoforge',
    label: 'NeoForge',
    subtitle: 'Moderne Forge-Architektur für neue Versionen',
    versions: ['21.4.123-beta', '21.1.132']
  },
  {
    id: 'quilt',
    label: 'Quilt',
    subtitle: 'Modulare Fabric-Alternative',
    versions: ['0.28.1-beta', '0.26.4']
  }
];

const STEP_META: Array<{ id: Step; label: string }> = [
  { id: 1, label: 'Quelle' },
  { id: 2, label: 'Version' },
  { id: 3, label: 'Loader' },
  { id: 4, label: 'Setup' }
];

export function NewProfileModal({
  open,
  onClose,
  onCreate,
  onImportFile,
  onBrowseModpacks
}: NewProfileModalProps) {
  const [step, setStep] = useState<Step>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  const [versionQuery, setVersionQuery] = useState('');
  const [versionFilter, setVersionFilter] = useState<VersionFilter>('all');
  const [mcVersion, setMcVersion] = useState('26.4');

  const [loader, setLoader] = useState<ModLoader>('fabric');
  const [loaderVersion, setLoaderVersion] = useState('0.20.1 (Stable)');

  const [name, setName] = useState('');
  const [groupTag, setGroupTag] = useState('');
  const [ramGb, setRamGb] = useState(4);
  const [coconutMod, setCoconutMod] = useState(true);
  const [sharedFolder, setSharedFolder] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setDirection(1);
      setVersionQuery('');
      setVersionFilter('all');
      setMcVersion('26.4');
      setLoader('fabric');
      setLoaderVersion('0.20.1 (Stable)');
      setName('');
      setGroupTag('');
      setRamGb(4);
      setCoconutMod(true);
      setSharedFolder(false);
    }
  }, [open]);

  const goToStep = (next: Step) => {
    playClick();
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const filteredVersions = useMemo(() => {
    const q = versionQuery.trim().toLowerCase();
    return MC_VERSIONS.filter((item) => {
      if (versionFilter === 'recommended' && !item.recommended) return false;
      if (versionFilter === 'classic' && !item.classic) return false;
      if (q && !item.version.toLowerCase().includes(q) && !item.tag.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [versionQuery, versionFilter]);

  const activeLoaderMeta = useMemo(
    () => LOADERS.find((l) => l.id === loader) ?? LOADERS[0],
    [loader]
  );

  const handleSelectLoader = (nextLoader: ModLoader) => {
    playClick();
    setLoader(nextLoader);
    const meta = LOADERS.find((l) => l.id === nextLoader);
    if (meta?.versions[0]) setLoaderVersion(meta.versions[0]);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      playLaunch();
      const descParts: string[] = [];
      if (coconutMod) descParts.push('Coconut In-Game Menü & HUD API');
      if (groupTag.trim()) descParts.push(`Gruppe: ${groupTag.trim()}`);
      if (sharedFolder) descParts.push('Geteilter Ordner');
      await onCreate({
        name: name.trim() || `Coconut ${mcVersion}`,
        description: descParts.length > 0 ? descParts.join(' • ') : undefined,
        mcVersion,
        loader,
        ramMb: ramGb * 1024
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="apple-glass flex w-full max-w-[580px] flex-col overflow-hidden rounded-[28px]"
          >
            {/* Header + Step Pills */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.1] text-white">
                  <PackagePlus className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-white">
                    Neues Pack erstellen
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Schritt {step} von 4 · {STEP_META[step - 1].label}
                  </p>
                </div>
              </div>

              {/* Liquid Step Indicator */}
              <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] p-1 sm:flex">
                {STEP_META.map((s) => {
                  const isActive = step === s.id;
                  const isDone = step > s.id;
                  const canJump = s.id <= step;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!canJump}
                      onClick={() => canJump && goToStep(s.id)}
                      className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        isActive
                          ? 'text-white'
                          : isDone
                            ? 'text-slate-300 hover:text-white'
                            : 'cursor-default text-slate-500'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="wizard-step-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-white/[0.16]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1">
                        {isDone && <Check className="h-2.5 w-2.5 text-emerald-400" />}
                        {s.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  onClose();
                }}
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step Body */}
            <div className="relative min-h-[370px] p-6">
              <AnimatePresence mode="wait" initial={false}>
                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="flex flex-col gap-3"
                  >
                    <p className="text-xs font-medium text-slate-400">
                      Wie möchtest du dein neues Coconut-Profil starten?
                    </p>

                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="group flex items-center justify-between rounded-[20px] border border-white/20 bg-white/[0.09] p-4 text-left transition hover:border-white/40 hover:bg-white/[0.14]"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-sm">
                          <Sparkles className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-white">Eigenes Coconut Pack</p>
                          <p className="text-xs text-slate-300">
                            Minecraft-Version (bis 26.4), Loader & RAM selbst konfigurieren
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>

                    <div className="my-1 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                      <span className="h-px flex-1 bg-white/10" />
                      oder importieren
                      <span className="h-px flex-1 bg-white/10" />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        onClose();
                        onBrowseModpacks();
                      }}
                      className="group flex items-center justify-between rounded-[18px] border border-white/10 bg-white/[0.04] p-3.5 text-left transition hover:border-white/25 hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/[0.08] text-slate-200">
                          <Compass className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">Modrinth Modpack</p>
                          <p className="text-xs text-slate-400">
                            Kuratierte Modpacks direkt aus Modrinth laden
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        void onImportFile().then(onClose);
                      }}
                      className="group flex items-center justify-between rounded-[18px] border border-white/10 bg-white/[0.04] p-3.5 text-left transition hover:border-white/25 hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/[0.08] text-slate-200">
                          <FolderUp className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">Aus Datei importieren</p>
                          <p className="text-xs text-slate-400">
                            Lokales <code className="text-slate-300">.mrpack</code> oder{' '}
                            <code className="text-slate-300">.zip</code> Archiv auswählen
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="flex flex-col gap-3.5"
                  >
                    {/* Search & Filter */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          value={versionQuery}
                          onChange={(e) => setVersionQuery(e.target.value)}
                          placeholder="Version suchen (z. B. 26.4 oder 1.21.5)..."
                          className="w-full rounded-full border border-white/12 bg-white/[0.05] py-2 pl-9 pr-3.5 text-xs text-white placeholder-slate-400 outline-none focus:border-white/30"
                        />
                      </div>

                      <div className="inline-flex rounded-full border border-white/10 bg-white/[0.05] p-0.5">
                        {(
                          [
                            { id: 'all', label: 'Alle' },
                            { id: 'recommended', label: 'Empfohlen' },
                            { id: 'classic', label: 'Klassiker' }
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              playClick();
                              setVersionFilter(tab.id);
                            }}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                              versionFilter === tab.id
                                ? 'bg-white/[0.16] text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Version Grid */}
                    <div className="grid max-h-[240px] grid-cols-3 gap-2 overflow-y-auto pr-1">
                      {filteredVersions.map((item) => {
                        const selected = mcVersion === item.version;
                        return (
                          <button
                            key={item.version}
                            type="button"
                            onClick={() => {
                              playClick();
                              setMcVersion(item.version);
                            }}
                            className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                              selected
                                ? 'border-white/80 bg-white/[0.16] shadow-[0_0_0_1px_rgba(255,255,255,0.25)]'
                                : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span className="text-sm font-bold text-white">{item.version}</span>
                              {item.recommended && (
                                <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                              )}
                            </div>
                            <span className="mt-0.5 truncate text-[10px] text-slate-400">
                              {item.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Footer */}
                    <div className="mt-1 flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Zurück
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-100"
                      >
                        Weiter · {mcVersion}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="flex flex-col gap-4"
                  >
                    <p className="text-xs font-medium text-slate-400">
                      Wähle den Mod-Loader für <span className="text-white">{mcVersion}</span>:
                    </p>

                    <div className="grid grid-cols-2 gap-2.5">
                      {LOADERS.map((item) => {
                        const unavailable = item.id === 'quilt' && mcVersion.startsWith('26.');
                        const selected = loader === item.id && !unavailable;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={unavailable}
                            onClick={() => !unavailable && handleSelectLoader(item.id)}
                            className={`group relative flex flex-col items-start gap-2 overflow-hidden rounded-[20px] border p-3.5 text-left transition ${
                              item.id === 'quilt' ? 'col-span-2 sm:col-span-1' : ''
                            } ${
                              unavailable
                                ? 'cursor-not-allowed border-white/5 bg-white/[0.02] opacity-45'
                                : selected
                                  ? 'border-white/80 bg-white/[0.12] shadow-[0_0_24px_rgba(255,255,255,0.08)]'
                                  : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                            }`}
                          >
                            <LoaderBanner loader={item.id} active={selected} />
                            <div className="relative z-10 flex w-full items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                                    selected
                                      ? 'border-white/30 bg-white/[0.16] shadow-sm'
                                      : 'border-white/10 bg-black/30'
                                  }`}
                                >
                                  <LoaderIcon loader={item.id} className="h-6 w-6" />
                                </div>
                                <span className="text-sm font-bold text-white">{item.label}</span>
                              </div>
                              {unavailable ? (
                                <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-slate-400">
                                  Nicht verfügbar
                                </span>
                              ) : item.recommended ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.16] px-2 py-0.5 text-[10px] font-semibold text-white">
                                  <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
                                  Empfohlen
                                </span>
                              ) : null}
                            </div>
                            <p className="relative z-10 text-[11px] leading-snug text-slate-300/85">
                              {unavailable ? `Für ${mcVersion} noch nicht verfügbar` : item.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Loader Version */}
                    <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5">
                      <span className="text-xs font-semibold text-slate-300">
                        {activeLoaderMeta.label} Version
                      </span>
                      <LiquidSelect
                        value={loaderVersion}
                        options={activeLoaderMeta.versions}
                        onChange={setLoaderVersion}
                        direction="up"
                      />
                    </div>

                    <div className="mt-1 flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Zurück
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(4)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-100"
                      >
                        Weiter · {activeLoaderMeta.label}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 4 && (
                  <motion.form
                    key="step-4"
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    onSubmit={(e) => void handleFinish(e)}
                    className="flex flex-col gap-3.5"
                  >
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                          Pack-Name
                        </label>
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={`Coconut ${mcVersion}`}
                          autoFocus
                          className="w-full rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-white/35"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                          Gruppe (Optional)
                        </label>
                        <input
                          value={groupTag}
                          onChange={(e) => setGroupTag(e.target.value)}
                          placeholder="z. B. PvP"
                          className="w-full rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-white/35"
                        />
                      </div>
                    </div>

                    {/* Jelly Slider for RAM */}
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-200">
                          Arbeitsspeicher (RAM)
                        </span>
                        <span className="rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          {ramGb * 1024} MB · Empfohlen: 4 GB
                        </span>
                      </div>
                      <TactileSlider
                        value={ramGb}
                        min={2}
                        max={16}
                        step={1}
                        suffix=" GB"
                        onChange={setRamGb}
                      />
                    </div>

                    {/* Liquid Toggles */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Sparkles className="h-4 w-4 text-white" />
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Coconut In-Game Menü & HUD API
                            </p>
                            <p className="text-[10px] text-slate-400">
                              ClickGUI (Right Shift), HUD-Editor & Addon-Schnittstelle
                            </p>
                          </div>
                        </div>
                        <LiquidToggle checked={coconutMod} onChange={setCoconutMod} />
                      </div>

                      <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Geteilter Ressourcen-Ordner
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Welten & Resourcepacks innerhalb der Gruppe teilen
                          </p>
                        </div>
                        <LiquidToggle checked={sharedFolder} onChange={setSharedFolder} />
                      </div>
                    </div>

                    <div className="mt-1 flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Zurück
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-slate-100 disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {submitting ? 'Erstelle Pack...' : 'Pack erstellen'}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
