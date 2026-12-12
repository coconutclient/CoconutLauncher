import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import type { AccountSummary, CoconutPack } from '@coconut/shared-types';
import { ChristmasOverlay } from './components/ChristmasOverlay';
import { ConsentModal, loadConsent } from './components/ConsentModal';
import { GlassDock } from './components/GlassDock';
import { SpotlightModal } from './components/SpotlightModal';
import { Titlebar, type NavTab } from './components/Titlebar';
import { installSmoothWheelScroll } from './utils/smoothScroll';
import { trackUmamiEvent } from './utils/umami';
import { playKeySound } from './utils/uiSounds';
import { CapesView } from './views/CapesView';
import { ModrinthView } from './views/ModrinthView';
import { PacksView } from './views/PacksView';
import { PlayView } from './views/PlayView';
import { SettingsView } from './views/SettingsView';
import { SkinsView } from './views/SkinsView';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('play');
  const [wardrobeTab, setWardrobeTab] = useState<'skins' | 'capes'>('skins');
  const [packs, setPacks] = useState<CoconutPack[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [packDetailTargetId, setPackDetailTargetId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [username, setUsername] = useState('Steve');
  const [activeSkinUrl, setActiveSkinUrl] = useState<string | undefined>(undefined);
  const [activeCapeId, setActiveCapeId] = useState('coconut-emerald');
  const [activeCapeUrl, setActiveCapeUrl] = useState<string | undefined>(undefined);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState<boolean>(() => loadConsent() === null);
  const [christmasMode, setChristmasMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('coconut-christmas') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleChristmas = () => {
    setChristmasMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('coconut-christmas', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem('coconut-settings-v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { themeMode?: string; uiStyle?: string };
        if (parsed.themeMode) {
          const resolved =
            parsed.themeMode === 'system'
              ? window.matchMedia('(prefers-color-scheme: light)').matches
                ? 'light'
                : 'dark'
              : parsed.themeMode;
          document.documentElement.dataset.theme = resolved;
        }
        if (parsed.uiStyle) {
          document.documentElement.dataset.style = parsed.uiStyle;
        }
      }
    } catch {
      // ignore
    }
    const onChristmas = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setChristmasMode(Boolean(custom.detail));
    };
    window.addEventListener('coconut:christmas', onChristmas);
    return () => window.removeEventListener('coconut:christmas', onChristmas);
  }, []);

  useEffect(() => {
    const cleanupSmooth = installSmoothWheelScroll();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((o) => !o);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        playKeySound(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cleanupSmooth();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const refreshPacks = useCallback(async () => {
    const list = await window.coconut.core.listPacks();
    setPacks(list);
    setSelectedPackId((prev) => prev ?? list[0]?.id ?? null);
  }, []);

  const refreshActiveAccount = useCallback(async () => {
    try {
      const list = await window.coconut.core.listAccounts();
      setAccounts(list);
      const active = list.find((a) => a.isActive) ?? list[0];
      setUsername(active ? active.username : 'Steve');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshPacks();
    void refreshActiveAccount();
    void trackUmamiEvent('launcher_open', '/launcher');
    return window.coconut.core.onLaunchProgress((msg) => {
      setLaunchNotice(msg);
    });
  }, [refreshPacks, refreshActiveAccount]);

  const handleLaunch = async (pack: CoconutPack) => {
    setLaunchNotice(`Bereite "${pack.name}" (MC ${pack.mcVersion} · ${pack.loader}) vor...`);
    try {
      const res = await window.coconut.core.launchPack({
        packId: pack.id,
        username
      });
      void trackUmamiEvent('game_launch', '/launch', {
        mcVersion: pack.mcVersion,
        loader: res.loader
      });
      setLaunchNotice(
        `Minecraft gestartet! (${pack.mcVersion} · ${res.loader} · PID ${res.pid})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLaunchNotice(`Start fehlgeschlagen: ${msg}`);
    }
    setTimeout(() => setLaunchNotice(null), 6000);
  };

  return (
    <div className="coconut-app-shell relative flex h-screen w-screen flex-col overflow-hidden bg-[#06080d] text-slate-100">
      <ChristmasOverlay enabled={christmasMode} />
      <Titlebar
        onSelectTab={setActiveTab}
        username={username}
        accounts={accounts}
        onAccountsChanged={() => void refreshActiveAccount()}
        onCheckUpdates={() => void window.coconut.updater.check()}
        onOpenSpotlight={() => setSpotlightOpen(true)}
        christmasMode={christmasMode}
        onToggleChristmas={toggleChristmas}
      />

      <SpotlightModal
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        packs={packs}
        onSelectTab={setActiveTab}
        onSelectAndLaunchPack={(pack) => {
          setSelectedPackId(pack.id);
          setActiveTab('play');
          handleLaunch(pack);
        }}
      />

      {/* Dynamic Island Launch Notice */}
      <AnimatePresence>
        {launchNotice && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="apple-glass fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-full px-5 py-1.5 text-xs font-semibold text-white"
          >
            {launchNotice}
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {activeTab === 'play' && (
            <motion.div
              key="play"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              <PlayView
                packs={packs}
                selectedPackId={selectedPackId}
                onSelectPack={setSelectedPackId}
                onLaunch={handleLaunch}
                onOpenPacks={() => setActiveTab('packs')}
                onOpenSettings={() => {
                  const target = selectedPackId ?? packs[0]?.id ?? null;
                  setPackDetailTargetId(target);
                  setActiveTab('packs');
                }}
                christmasMode={christmasMode}
              />
            </motion.div>
          )}

          {activeTab === 'packs' && (
            <motion.div
              key="packs"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="h-full pb-24 pt-16"
            >
              <PacksView
                packs={packs}
                initialDetailPackId={packDetailTargetId}
                onClearInitialDetail={() => setPackDetailTargetId(null)}
                onRefresh={refreshPacks}
                onSelectPack={setSelectedPackId}
                onLaunch={handleLaunch}
                onBrowseModpacks={() => setActiveTab('modrinth')}
              />
            </motion.div>
          )}

          {activeTab === 'modrinth' && (
            <motion.div
              key="modrinth"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              <ModrinthView
                packs={packs}
                selectedPackId={selectedPackId}
                onSelectPack={setSelectedPackId}
                onInstalled={refreshPacks}
                onBackHome={() => setActiveTab('play')}
              />
            </motion.div>
          )}

          {activeTab === 'wardrobe' && (
            <motion.div
              key="wardrobe"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex h-full flex-col pb-24 pt-16"
            >
              <div className="flex items-center gap-2 px-6 pt-3">
                <div className="apple-glass flex rounded-full p-1">
                  {(['skins', 'capes'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setWardrobeTab(tab)}
                      className={`relative rounded-full px-4 py-1 text-xs font-semibold transition ${
                        wardrobeTab === tab ? 'text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {wardrobeTab === tab && (
                        <motion.span
                          layoutId="wardrobe-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                          className="absolute inset-0 rounded-full bg-white/[0.15]"
                        />
                      )}
                      <span className="relative z-10">
                        {tab === 'skins' ? 'Skins' : 'Capes & Cosmetics'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-hidden">
                {wardrobeTab === 'skins' ? (
                  <SkinsView
                    username={username}
                    activeSkinUrl={activeSkinUrl}
                    activeCapeUrl={activeCapeUrl}
                    onSelectSkin={(url) => {
                      setActiveSkinUrl(url);
                    }}
                    onQuickLaunch={() => {
                      const target = packs.find((p) => p.id === selectedPackId) ?? packs[0];
                      if (target) void handleLaunch(target);
                    }}
                  />
                ) : (
                  <CapesView
                    username={username}
                    activeSkinUrl={activeSkinUrl}
                    activeCapeId={activeCapeId}
                    activeCapeUrl={activeCapeUrl}
                    onSelectCape={(id, url) => {
                      setActiveCapeId(id);
                      setActiveCapeUrl(url);
                    }}
                  />
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="h-full pb-24 pt-16"
            >
              <SettingsView
                onAccountChange={(name) => setUsername(name || 'Steve')}
                onOpenConsent={() => setConsentOpen(true)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Apple GlassDock */}
      <div className="pointer-events-none fixed bottom-4 left-0 right-0 z-40 flex justify-center">
        <div className="pointer-events-auto">
          <GlassDock
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            magnify={1.32}
            spread={2}
            lift={8}
          />
        </div>
      </div>
      <AnimatePresence>
        {consentOpen && (
          <ConsentModal
            initialDiagnostics={loadConsent()?.diagnostics ?? true}
            onDone={(saved) => {
              setConsentOpen(false);
              if (saved.diagnostics) {
                void trackUmamiEvent('launcher_open', '/launcher');
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
