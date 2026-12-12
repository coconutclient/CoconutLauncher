import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import { LayoutGrid, Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CoconutPack } from '@coconut/shared-types';
import bgAlpine from '../assets/bg-alpine.jpg';
import bgAurora from '../assets/bg-aurora.jpg';
import bgHero from '../assets/bg-hero.jpg';
import bgSakura from '../assets/bg-sakura.jpg';
import logoImg from '../assets/logo.jpg';
import { TactileSlider } from '../components/AppleControls';
import { AppleTiltCard } from '../components/AppleTiltCard';
import { WeightWave } from '../components/WeightWave';
import { WordRoll } from '../components/WordRoll';
import { playClick, playLaunch } from '../utils/uiSounds';

interface PlayViewProps {
  packs: CoconutPack[];
  selectedPackId: string | null;
  onSelectPack: (packId: string) => void;
  onLaunch: (pack: CoconutPack) => void;
  onOpenPacks: () => void;
  onOpenSettings: () => void;
  christmasMode?: boolean;
}

const DEFAULT_WALLPAPERS = [bgHero, bgSakura, bgAurora];
const WINTER_WALLPAPERS = [bgAurora, bgAlpine, bgHero];

const FALLBACK_CARDS = [
  { id: 'demo-1', title: '26.4 Fabric', subtitle: 'Minecraft 26.4 • Fabric' },
  { id: 'demo-2', title: '1.21.11 Fabric', subtitle: 'Minecraft 1.21.11 • Sakura Pack' },
  { id: 'demo-3', title: '1.21.5 Fabric', subtitle: 'Minecraft 1.21.5 • Aurora PvP' }
];

export function PlayView({
  packs,
  selectedPackId,
  onSelectPack,
  onLaunch,
  onOpenPacks,
  onOpenSettings,
  christmasMode = true
}: PlayViewProps) {
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [ramGb, setRamGb] = useState(4);
  const [demoIndex, setDemoIndex] = useState(0);
  const [featuredSrv, setFeaturedSrv] = useState<{
    online: boolean;
    playersOnline: number;
    playersMax: number;
    icon?: string;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('https://api.mcsrvstat.us/3/cavefight.de')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { online?: boolean; players?: { online?: number; max?: number }; icon?: string } | null) => {
        if (!alive || !json) return;
        setFeaturedSrv({
          online: Boolean(json.online),
          playersOnline: json.players?.online ?? 0,
          playersMax: json.players?.max ?? 500,
          icon: json.icon
        });
      })
      .catch(() => {
        // ignore
      });
    return () => {
      alive = false;
    };
  }, []);

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const bgX = useSpring(px, { stiffness: 90, damping: 24 });
  const bgY = useSpring(py, { stiffness: 90, damping: 24 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    px.set(-nx * 18);
    py.set(-ny * 12);
  };

  const activePack = packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null;

  const wallpapers = christmasMode ? WINTER_WALLPAPERS : DEFAULT_WALLPAPERS;

  const cards =
    packs.length > 0
      ? packs.slice(0, 3).map((p, idx) => ({
          id: p.id,
          title: p.name,
          subtitle: `Minecraft ${p.mcVersion} • ${p.loader} • ${p.mods.length} Mods`,
          image: wallpapers[idx % wallpapers.length],
          isReal: true
        }))
      : FALLBACK_CARDS.map((c, idx) => ({
          ...c,
          image: wallpapers[idx % wallpapers.length],
          isReal: false
        }));

  const selectedIndex = activePack
    ? Math.max(0, cards.findIndex((c) => c.id === activePack.id))
    : demoIndex;
  const activeCard = cards[selectedIndex] ?? cards[0];

  return (
    <div
      onMouseMove={handleMouseMove}
      className="relative flex h-full w-full flex-col justify-end overflow-hidden px-12 pb-24 pt-20"
    >
      {/* Crossfading Parallax Hero Artwork */}
      <AnimatePresence mode="sync">
        <motion.img
          key={activeCard.image}
          initial={{ opacity: 0, scale: 1.07 }}
          animate={{ opacity: 1, scale: 1.04 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          style={{ x: bgX, y: bgY }}
          src={activeCard.image}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06080d]/75 via-[#06080d]/20 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06080d]/60 via-transparent to-[#06080d]/45" />

      {/* Left-Aligned Ultra-Clean Apple Hero */}
      <div className="relative z-10 mb-auto mt-auto max-w-xl">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeCard.title}
            initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <WeightWave
              text={activeCard.title}
              className="text-5xl tracking-tight text-white drop-shadow-sm"
            />
            <div className="mt-2 flex items-center gap-3 text-sm font-medium text-slate-300/80">
              <span>{activeCard.subtitle}</span>
              <span className="text-slate-600">•</span>
              <WordRoll
                lead="Built for"
                words={['players', 'builders', 'creators', 'speed']}
                className="text-sm font-semibold"
              />
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="relative mt-6 flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
            onClick={() => {
              if (activePack) {
                playLaunch();
                onLaunch(activePack);
              } else {
                playClick();
                onOpenPacks();
              }
            }}
            className="liquid-btn flex items-center gap-2 rounded-full px-7 py-2.5 text-sm font-semibold text-white"
          >
            <Play className="h-4 w-4 fill-white" />
            <span>{activePack ? 'Launch' : 'Create Pack'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            onClick={() => {
              playClick();
              onOpenSettings();
            }}
            title="Pack Details (Overview, Logs, Screenshots, Mods)"
            className="apple-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-100"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </motion.button>
        </div>

        {/* Featured Server: cavefight.de */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08 }}
          className="apple-glass mt-5 flex w-fit items-center gap-3.5 rounded-2xl px-3.5 py-2.5 pr-3"
        >
          <img
            src={featuredSrv?.icon ?? 'https://api.mcstatus.io/v2/icon/cavefight.de'}
            alt="cavefight.de"
            onError={(e) => {
              e.currentTarget.src = logoImg;
            }}
            className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
          />
          <div className="min-w-[140px]">
            <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-rose-300">
              <Sparkles className="h-2.5 w-2.5" />
              <span>Featured Server</span>
            </div>
            <div className="text-xs font-bold text-white">cavefight.de</div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  featuredSrv?.online !== false ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-slate-500'
                }`}
              />
              <span>
                {featuredSrv
                  ? featuredSrv.online
                    ? `${featuredSrv.playersOnline}/${featuredSrv.playersMax} Spieler`
                    : 'Offline'
                  : '1.21.11 · Bereit'}
              </span>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              if (activePack) {
                playLaunch();
                onLaunch(activePack);
              } else {
                playClick();
                onOpenPacks();
              }
            }}
            className="rounded-xl bg-white/15 px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/25"
          >
            Join
          </motion.button>
        </motion.div>

        <div className="relative mt-0">

          <AnimatePresence>
            {quickSheetOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="apple-glass absolute left-0 top-full z-40 mt-3 w-72 rounded-2xl p-4"
              >
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-white">
                  <span>Arbeitsspeicher (RAM)</span>
                  <span className="font-mono text-slate-300">{ramGb} GB</span>
                </div>
                <TactileSlider
                  value={ramGb}
                  min={2}
                  max={16}
                  step={1}
                  suffix=" GB"
                  onChange={setRamGb}
                />
                <button
                  onClick={() => {
                    playClick();
                    setQuickSheetOpen(false);
                    onOpenSettings();
                  }}
                  className="mt-3 w-full rounded-xl bg-white/10 py-2 text-xs font-medium text-white transition hover:bg-white/15"
                >
                  Alle Einstellungen öffnen
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Bottom Apple tvOS 3D Tilt Card Strip + Grid Tile */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex items-stretch gap-4"
      >
        <div className="grid flex-1 grid-cols-3 gap-4">
          {cards.map((card, index) => {
            const isSelected = activePack ? card.id === activePack.id : index === demoIndex;
            return (
              <AppleTiltCard
                key={card.id}
                onClick={() => {
                  playClick();
                  if (card.isReal) onSelectPack(card.id);
                  else setDemoIndex(index);
                }}
                className="h-36"
              >
                <img
                  src={card.image}
                  alt=""
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

                {isSelected && (
                  <motion.span
                    layoutId="active-pack-ring"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="pointer-events-none absolute inset-0 rounded-[20px] ring-2 ring-inset ring-white/90"
                  />
                )}

                <div className="absolute bottom-3.5 left-4 right-4">
                  <div className="truncate text-base font-bold tracking-tight text-white">
                    {card.title}
                  </div>
                </div>
              </AppleTiltCard>
            );
          })}
        </div>

        <motion.button
          whileHover={{ y: -6, scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          onClick={() => {
            playClick();
            onOpenPacks();
          }}
          title="Alle Packs & Versionen verwalten"
          className="apple-glass flex w-24 shrink-0 items-center justify-center rounded-[20px] text-white"
        >
          <LayoutGrid className="h-6 w-6" />
        </motion.button>
      </motion.div>
    </div>
  );
}
