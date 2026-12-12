import type { AccountSummary } from '@coconut/shared-types';
import { motion } from 'framer-motion';
import {
  Check,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  FolderOpen,
  Globe,
  History,
  LogIn,
  LogOut,
  Maximize2,
  Monitor,
  Palette,
  Power,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  UserPlus,
  Users
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LiquidToggle } from '../components/AppleControls';
import { setLang, tr, useLauncherLang, type LauncherLang } from '../utils/i18n';
import { playClick } from '../utils/uiSounds';

interface JavaInfo {
  path: string;
  version: string;
  majorVersion: number;
}

interface SettingsViewProps {
  onAccountChange?: (username: string) => void;
  onOpenConsent?: () => void;
}

type SettingsSection =
  | 'launcher'
  | 'java'
  | 'storage'
  | 'appearance'
  | 'language'
  | 'accounts'
  | 'minecraft'
  | 'about';

interface LauncherPrefs {
  discordRpc: boolean;
  crashReporting: boolean;
  startMaximized: boolean;
  openLogOnLaunch: boolean;
  whilePlaying: 'keep' | 'minimize';
  onClose: 'exit' | 'tray';
  defaultRamGb: number;
  christmasTheme: boolean;
  themeMode: 'light' | 'dark' | 'system';
  uiStyle: 'polyglass' | 'minecraft';
  accentColor: string;
  parallaxBg: boolean;
  animationsEnabled: boolean;
  language: string;
  forceFullscreen: boolean;
  resWidth: number;
  resHeight: number;
  jvmArgs: string;
  gameArgs: string;
}

const DEFAULT_PREFS: LauncherPrefs = {
  discordRpc: true,
  crashReporting: true,
  startMaximized: false,
  openLogOnLaunch: true,
  whilePlaying: 'keep',
  onClose: 'exit',
  defaultRamGb: 4,
  christmasTheme: true,
  themeMode: 'dark',
  uiStyle: 'polyglass',
  accentColor: '#2B4BFF',
  parallaxBg: true,
  animationsEnabled: true,
  language: 'de',
  forceFullscreen: false,
  resWidth: 854,
  resHeight: 480,
  jvmArgs: '-XX:+UseG1GC',
  gameArgs: ''
};

function loadPrefs(): LauncherPrefs {
  try {
    const raw = localStorage.getItem('coconut-settings-v1');
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

export function SettingsView({ onAccountChange, onOpenConsent }: SettingsViewProps) {
  const lang = useLauncherLang();
  const [section, setSection] = useState<SettingsSection>('launcher');
  const [search, setSearch] = useState('');
  const [prefs, setPrefs] = useState<LauncherPrefs>(loadPrefs);

  const [dataDir, setDataDir] = useState('');
  const [javas, setJavas] = useState<JavaInfo[]>([]);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [offlineName, setOfflineName] = useState('');
  const [updateStatus, setUpdateStatus] = useState<{
    phase: 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'downloaded' | 'dev-mode' | 'error';
    version?: string;
    currentVersion?: string;
    percent?: number;
    message?: string;
  }>({ phase: 'idle', currentVersion: '0.1.0' });

  const updatePref = <K extends keyof LauncherPrefs>(key: K, val: LauncherPrefs[K]) => {
    playClick();
    setPrefs((prev) => {
      const next = { ...prev, [key]: val };
      try {
        localStorage.setItem('coconut-settings-v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (key === 'themeMode') {
        const resolved =
          val === 'system'
            ? window.matchMedia('(prefers-color-scheme: light)').matches
              ? 'light'
              : 'dark'
            : String(val);
        document.documentElement.dataset.theme = resolved;
      }
      if (key === 'uiStyle') {
        document.documentElement.dataset.style = String(val);
      }
      if (key === 'christmasTheme') {
        try {
          localStorage.setItem('coconut-christmas', String(val));
        } catch {
          // ignore
        }
        window.dispatchEvent(new CustomEvent('coconut:christmas', { detail: Boolean(val) }));
      }
      return next;
    });
  };

  const loadAccounts = async () => {
    const list = await window.coconut.core.listAccounts();
    setAccounts(list);
    const active = list.find((a) => a.isActive) ?? list[0];
    onAccountChange?.(active ? active.username : 'Steve');
  };

  useEffect(() => {
    void window.coconut.core.getDataDir().then(setDataDir);
    void window.coconut.core.detectJava().then(setJavas);
    void loadAccounts();
    const offProgress = window.coconut.updater.onProgress(({ percent }) => {
      setUpdateStatus((prev) => ({ ...prev, phase: 'downloading', percent }));
    });
    const offDownloaded = window.coconut.updater.onDownloaded(() => {
      setUpdateStatus((prev) => ({ ...prev, phase: 'downloaded', percent: 100 }));
    });
    return () => {
      offProgress();
      offDownloaded();
    };
  }, []);

  const handleCheckUpdates = async () => {
    playClick();
    setUpdateStatus((prev) => ({ ...prev, phase: 'checking' }));
    const res = await window.coconut.updater.check();
    setUpdateStatus({
      phase: res.status,
      currentVersion: res.currentVersion,
      version: res.version,
      message: res.message
    });
  };

  const startMicrosoftLogin = async () => {
    playClick();
    setAuthError(null);
    setAuthStatus('Öffne Microsoft-Anmeldung...');
    try {
      const acc = await window.coconut.core.loginMicrosoftWindow();
      if (acc) {
        setAuthStatus(`Angemeldet als ${acc.username}`);
        await loadAccounts();
      } else {
        setAuthStatus(null);
      }
    } catch (err) {
      setAuthStatus(null);
      setAuthError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSetActive = async (id: string) => {
    playClick();
    await window.coconut.core.setActiveAccount(id);
    await loadAccounts();
  };

  const handleLogout = async (id: string) => {
    playClick();
    await window.coconut.core.logoutAccount(id);
    await loadAccounts();
  };

  const handleAddOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineName.trim()) return;
    playClick();
    setAuthError(null);
    try {
      await window.coconut.core.addOfflineAccount(offlineName.trim());
      setOfflineName('');
      await loadAccounts();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err));
    }
  };

  const navGroups: Array<{
    heading: string;
    items: Array<{ id: SettingsSection; label: string; Icon: typeof Rocket }>;
  }> = [
    {
      heading: 'Launcher Settings',
      items: [
        { id: 'launcher', label: tr('launcherSettings', lang), Icon: Rocket },
        { id: 'java', label: tr('java', lang), Icon: Code2 },
        { id: 'storage', label: tr('storage', lang), Icon: Database },
        { id: 'appearance', label: tr('appearance', lang), Icon: Palette },
        { id: 'language', label: tr('language', lang), Icon: Globe }
      ]
    },
    {
      heading: 'Game Settings',
      items: [
        { id: 'minecraft', label: tr('minecraftSettings', lang), Icon: Sliders },
        { id: 'accounts', label: tr('accounts', lang), Icon: Users }
      ]
    },
    {
      heading: 'About',
      items: [{ id: 'about', label: tr('about', lang), Icon: History }]
    }
  ];

  const sectionTitle = useMemo(() => {
    for (const g of navGroups) {
      const hit = g.items.find((i) => i.id === section);
      if (hit) return hit.label;
    }
    return 'Settings';
  }, [section]);

  const matchesQuery = (text: string) => {
    const q = search.trim().toLowerCase();
    return !q || text.toLowerCase().includes(q);
  };

  return (
    <div className="flex h-full w-full gap-6 px-6 pb-4 pt-3">
      {/* Left Sidebar (OneClient-inspired, Apple Liquid Glass) */}
      <aside className="apple-glass hidden w-56 shrink-0 flex-col justify-between rounded-2xl p-3.5 md:flex">
        <div className="flex flex-col gap-4">
          {navGroups.map((group) => (
            <div key={group.heading} className="flex flex-col gap-0.5">
              <div className="mb-1 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.heading}
              </div>
              {group.items.map(({ id, label, Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      playClick();
                      setSection(id);
                    }}
                    className={`relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                      active ? 'text-white' : 'text-slate-300/80 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-nav-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-white/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                    <span className="relative z-10 truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 px-2 pt-3 text-[10px] leading-relaxed text-slate-400">
          <div className="font-bold text-slate-200">Coconut Client v0.1.0</div>
          <div>Fabric 1.21.11 · Rust Core</div>
          <div>{javas.length} Java Runtime(s)</div>
        </div>
      </aside>

      {/* Right Main Settings Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
        {/* Header + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold tracking-tight text-white">{sectionTitle}</h2>
          <div className="apple-glass flex w-64 items-center gap-2 rounded-xl px-3 py-2">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('searchSettings', lang)}
              className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
            />
          </div>
        </div>

        {/* ── LAUNCHER SETTINGS ── */}
        {section === 'launcher' && (
          <div className="flex flex-col gap-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              General
            </div>
            <div className="flex flex-col gap-2">
              {matchesQuery('Discord RPC Rich Presence') && (
                <SettingRow
                  icon={<ExternalLink className="h-4 w-4 text-sky-300" />}
                  title="Discord RPC"
                  desc="Zeige deinen aktuellen Server & Version auf Discord."
                  control={
                    <LiquidToggle
                      checked={prefs.discordRpc}
                      onChange={(v) => updatePref('discordRpc', v)}
                    />
                  }
                />
              )}
              {matchesQuery('Crash Reporting Fehlerberichte') && (
                <SettingRow
                  icon={<ShieldAlert className="h-4 w-4 text-amber-300" />}
                  title="Crash Reporting"
                  desc="Anonyme Crash-Logs speichern, um Probleme schneller zu fixen."
                  control={
                    <LiquidToggle
                      checked={prefs.crashReporting}
                      onChange={(v) => updatePref('crashReporting', v)}
                    />
                  }
                />
              )}
              {matchesQuery('Start Maximized Vollbild') && (
                <SettingRow
                  icon={<Maximize2 className="h-4 w-4 text-slate-200" />}
                  title="Start Maximized"
                  desc="Launcher beim Start direkt maximiert öffnen."
                  control={
                    <LiquidToggle
                      checked={prefs.startMaximized}
                      onChange={(v) => updatePref('startMaximized', v)}
                    />
                  }
                />
              )}
            </div>

            <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              System
            </div>
            <div className="flex flex-col gap-2">
              {matchesQuery('While Playing Launcher Verhalten') && (
                <SettingRow
                  icon={<Monitor className="h-4 w-4 text-slate-200" />}
                  title="While Playing"
                  desc="Was der Launcher macht, sobald Minecraft läuft."
                  control={
                    <button
                      onClick={() =>
                        updatePref('whilePlaying', prefs.whilePlaying === 'keep' ? 'minimize' : 'keep')
                      }
                      className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      {prefs.whilePlaying === 'keep' ? 'Keep visible' : 'Minimize'}
                    </button>
                  }
                />
              )}
              {matchesQuery('Open Game Log on Launch Konsole') && (
                <SettingRow
                  icon={<Terminal className="h-4 w-4 text-emerald-300" />}
                  title="Open Game Log on Launch"
                  desc="Öffnet beim Start automatisch das Live-Log-Fenster."
                  control={
                    <LiquidToggle
                      checked={prefs.openLogOnLaunch}
                      onChange={(v) => updatePref('openLogOnLaunch', v)}
                    />
                  }
                />
              )}
              {matchesQuery('When Closed Beenden') && (
                <SettingRow
                  icon={<Power className="h-4 w-4 text-rose-300" />}
                  title="When Closed"
                  desc="Aktion beim Schließen des Launcher-Fensters."
                  control={
                    <button
                      onClick={() => updatePref('onClose', prefs.onClose === 'exit' ? 'tray' : 'exit')}
                      className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      {prefs.onClose === 'exit' ? 'Exit' : 'Keep in background'}
                    </button>
                  }
                />
              )}
            </div>
          </div>
        )}

        {/* ── JAVA ── */}
        {section === 'java' && (
          <div className="flex flex-col gap-2.5">
            {javas.length === 0 ? (
              <div className="apple-glass rounded-2xl p-4 text-xs text-slate-400">
                Keine Java-Installationen gefunden.
              </div>
            ) : (
              javas.map((j) => (
                <div
                  key={j.path}
                  className="apple-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                      <Cpu className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Java {j.majorVersion}</div>
                      <div className="truncate font-mono text-[11px] text-slate-400">{j.path}</div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-sky-200">
                    {j.version}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── STORAGE ── */}
        {section === 'storage' && (
          <div className="flex flex-col gap-2.5">
            <SettingRow
              icon={<FolderOpen className="h-4 w-4 text-amber-300" />}
              title="Datenverzeichnis"
              desc={dataDir || 'Wird geladen...'}
              control={
                <button
                  onClick={() => {
                    playClick();
                    if (dataDir) void window.coconut.logs.openFolder(dataDir);
                  }}
                  className="rounded-xl bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                >
                  Ordner öffnen
                </button>
              }
            />
          </div>
        )}

        {/* ── APPEARANCE ── */}
        {section === 'appearance' && (
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">Theme</div>
              <div className="apple-glass grid grid-cols-3 gap-1 rounded-full p-1">
                {(['light', 'dark', 'system'] as const).map((mode) => {
                  const active = prefs.themeMode === mode;
                  return (
                    <button
                      key={mode}
                      onClick={() => updatePref('themeMode', mode)}
                      className={`relative rounded-full py-2 text-xs font-bold capitalize transition ${
                        active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="appearance-theme-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-white shadow"
                        />
                      )}
                      <span className="relative z-10">{mode}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">Style</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'polyglass',
                      name: 'PolyGlass',
                      desc: 'Clean, rounded and modern.',
                      round: 'rounded-2xl'
                    },
                    {
                      id: 'minecraft',
                      name: 'Minecraft',
                      desc: 'Pixel font and blocky edges.',
                      round: 'rounded-none'
                    }
                  ] as const
                ).map((st) => {
                  const active = prefs.uiStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      onClick={() => updatePref('uiStyle', st.id)}
                      className={`apple-glass flex flex-col gap-3 p-3.5 text-left transition ${st.round} ${
                        active ? 'ring-2 ring-white/55 bg-white/[0.12]' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                        <span>COCONUT</span>
                        <span className="h-2 w-2 rounded-full bg-white/30" />
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2">
                        <div>
                          <div className="text-xs font-bold text-white">Survival</div>
                          <div className="text-[10px] text-slate-400">1.21.11 Fabric</div>
                        </div>
                        <span className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-950">
                          Play
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-white">{st.name}</div>
                          <div className="text-[10px] text-slate-400">{st.desc}</div>
                        </div>
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                            active ? 'border-white bg-white text-slate-950' : 'border-white/25'
                          }`}
                        >
                          {active && <Check className="h-2.5 w-2.5 stroke-[2.8]" />}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <SettingRow
                icon={<Palette className="h-4 w-4 text-sky-300" />}
                title="Accent color"
                desc="Hauptfarbe des Launchers."
                control={
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold text-white" style={{ backgroundColor: prefs.accentColor }}>
                    <input
                      type="color"
                      value={prefs.accentColor}
                      onChange={(e) => updatePref('accentColor', e.target.value)}
                      className="sr-only"
                    />
                    <span className="font-mono uppercase">{prefs.accentColor}</span>
                  </label>
                }
              />
              <SettingRow
                icon={<Monitor className="h-4 w-4 text-slate-200" />}
                title="Parallax background"
                desc="Bewegt den Hintergrund sanft mit dem Mauszeiger."
                control={
                  <LiquidToggle
                    checked={prefs.parallaxBg}
                    onChange={(v) => updatePref('parallaxBg', v)}
                  />
                }
              />
              <SettingRow
                icon={<Rocket className="h-4 w-4 text-emerald-300" />}
                title="Animations"
                desc="Aktiviert alle Apple-Motion-Übergänge im Launcher."
                control={
                  <LiquidToggle
                    checked={prefs.animationsEnabled}
                    onChange={(v) => updatePref('animationsEnabled', v)}
                  />
                }
              />
              <SettingRow
                icon={<Palette className="h-4 w-4 text-sky-200" />}
                title="Winter & Schneefall-Modus"
                desc="Schneeflocken, Lichterkette und Winter-Hero-Hintergründe."
                control={
                  <LiquidToggle
                    checked={prefs.christmasTheme}
                    onChange={(v) => updatePref('christmasTheme', v)}
                  />
                }
              />
            </div>
          </div>
        )}

        {/* ── LANGUAGE ── */}
        {section === 'language' && (
          <div className="flex flex-col gap-2">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Available Languages
            </div>
            {[
              { id: 'en', name: 'English', sub: 'English (US)', pct: '100% localized' },
              { id: 'de', name: 'Deutsch', sub: 'German', pct: '100% localized' },
              { id: 'es', name: 'Español (España)', sub: 'Spanish (Spain)', pct: '86% localized' },
              { id: 'fr', name: 'Français', sub: 'French', pct: '92% localized' },
              { id: 'fi', name: 'Suomi', sub: 'Finnish', pct: '64% localized' },
              { id: 'it', name: 'Italiano', sub: 'Italian', pct: '78% localized' }
            ]
              .filter((l) => matchesQuery(`${l.name} ${l.sub}`))
              .map((langItem) => {
                const active = prefs.language === langItem.id;
                return (
                  <button
                    key={langItem.id}
                    onClick={() => {
                      updatePref('language', langItem.id);
                      setLang(langItem.id as LauncherLang);
                    }}
                    className={`apple-glass flex items-center justify-between rounded-2xl px-4 py-3 text-left transition ${
                      active ? 'ring-1 ring-white/55 bg-white/[0.12]' : 'hover:bg-white/[0.08]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{langItem.name}</div>
                      <div className="text-[11px] text-slate-400">{langItem.sub}</div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{langItem.pct}</span>
                      {active && <Check className="h-4 w-4 text-white" />}
                    </div>
                  </button>
                );
              })}
          </div>
        )}

        {/* ── MINECRAFT SETTINGS ── */}
        {section === 'minecraft' && (
          <div className="flex flex-col gap-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Game</div>
            <SettingRow
              icon={<Maximize2 className="h-4 w-4 text-sky-300" />}
              title="Force Fullscreen"
              desc="Startet Minecraft automatisch im Vollbildmodus."
              control={
                <LiquidToggle
                  checked={prefs.forceFullscreen}
                  onChange={(v) => updatePref('forceFullscreen', v)}
                />
              }
            />
            <SettingRow
              icon={<Monitor className="h-4 w-4 text-slate-200" />}
              title="Resolution"
              desc="Standard-Fensterauflösung in Pixeln."
              control={
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={prefs.resWidth}
                    onChange={(e) => updatePref('resWidth', Number(e.target.value) || 854)}
                    className="w-16 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-1 text-center text-xs font-semibold text-white outline-none"
                  />
                  <span className="text-xs text-slate-500">×</span>
                  <input
                    type="number"
                    value={prefs.resHeight}
                    onChange={(e) => updatePref('resHeight', Number(e.target.value) || 480)}
                    className="w-16 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-1 text-center text-xs font-semibold text-white outline-none"
                  />
                </div>
              }
            />
            <SettingRow
              icon={<Database className="h-4 w-4 text-emerald-300" />}
              title="Memory"
              desc="Zugewiesener Arbeitsspeicher für Minecraft."
              control={
                <div className="flex items-center gap-1 rounded-full bg-white/[0.06] p-1">
                  {[2, 4, 6, 8].map((gb) => {
                    const active = prefs.defaultRamGb === gb;
                    return (
                      <button
                        key={gb}
                        onClick={() => updatePref('defaultRamGb', gb)}
                        className={`relative rounded-full px-3 py-1 text-xs font-bold transition ${
                          active ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-ram-pill"
                            transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-white shadow"
                          />
                        )}
                        <span className="relative z-10">{gb} GB</span>
                      </button>
                    );
                  })}
                </div>
              }
            />
            <SettingRow
              icon={<Terminal className="h-4 w-4 text-amber-300" />}
              title="JVM Arguments"
              desc="Zusätzliche Java-Startargumente."
              control={
                <input
                  value={prefs.jvmArgs}
                  onChange={(e) => updatePref('jvmArgs', e.target.value)}
                  className="w-48 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 font-mono text-[11px] text-white outline-none"
                />
              }
            />
            <SettingRow
              icon={<Sliders className="h-4 w-4 text-slate-300" />}
              title="Game Arguments"
              desc="Zusätzliche Argumente für Minecraft."
              control={
                <input
                  value={prefs.gameArgs}
                  onChange={(e) => updatePref('gameArgs', e.target.value)}
                  placeholder="--width 1920 ..."
                  className="w-48 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 font-mono text-[11px] text-white placeholder-slate-500 outline-none"
                />
              }
            />
          </div>
        )}

        {/* ── ACCOUNTS ── */}
        {section === 'accounts' && (
          <div className="flex flex-col gap-3">
            <div className="apple-glass flex items-center justify-between rounded-2xl p-4">
              <div>
                <div className="text-sm font-bold text-white">Minecraft Accounts</div>
                <div className="text-xs text-slate-400">
                  Verknüpfe deinen Microsoft-Account für Online-Server & echten Skin.
                </div>
              </div>
              <button
                onClick={() => void startMicrosoftLogin()}
                className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Mit Microsoft anmelden</span>
              </button>
            </div>

            {authStatus && (
              <div className="apple-glass rounded-xl px-4 py-2.5 text-xs font-medium text-sky-200">
                {authStatus}
              </div>
            )}
            {authError && (
              <div className="rounded-xl bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => void handleSetActive(acc.id)}
                  role="button"
                  tabIndex={0}
                  className={`apple-glass flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 transition ${
                    acc.isActive ? 'ring-1 ring-sky-400/50 bg-white/[0.11]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={`https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/32`}
                      alt=""
                      className="h-8 w-8 rounded-lg ring-1 ring-white/15"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{acc.username}</span>
                        {acc.isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <Check className="h-2.5 w-2.5" /> Aktiv
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {acc.accountType === 'microsoft' ? 'Microsoft' : 'Offline'} · {acc.uuid}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleLogout(acc.id);
                    }}
                    className="rounded-xl bg-white/[0.06] p-2 text-slate-400 transition hover:bg-rose-500/80 hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddOffline} className="flex gap-2">
              <input
                value={offlineName}
                onChange={(e) => setOfflineName(e.target.value)}
                placeholder="Offline-/Dev-Name hinzufügen..."
                className="apple-glass flex-1 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none"
              />
              <button
                type="submit"
                className="apple-glass flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:bg-white/15"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Offline</span>
              </button>
            </form>
          </div>
        )}

        {/* ── ABOUT ── */}
        {section === 'about' && (
          <div className="flex flex-col gap-3">
            <div className="apple-glass flex flex-col gap-2 rounded-2xl p-5 text-xs text-slate-300">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-bold text-white">Coconut Client</div>
                <span className="rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                  v{updateStatus.currentVersion ?? '0.1.0'} · Open Source
                </span>
              </div>
              <p>Apple Liquid Glass Launcher & Fabric 1.21.11 Client Mod.</p>
              <p className="text-slate-400">
                Native Rust Core (`@coconut/core`) · Electron · React · Framer Motion
              </p>
            </div>

            <SettingRow
              icon={<RefreshCw className={`h-4 w-4 text-slate-200 ${updateStatus.phase === 'checking' ? 'animate-spin' : ''}`} />}
              title="Software-Updates (GitHub Releases)"
              desc={
                updateStatus.phase === 'checking'
                  ? 'Suche nach neuen Versionen...'
                  : updateStatus.phase === 'available'
                    ? `Version v${updateStatus.version} verfügbar`
                    : updateStatus.phase === 'downloading'
                      ? `Lädt Update herunter (${updateStatus.percent ?? 0}%)`
                      : updateStatus.phase === 'downloaded'
                        ? 'Update bereit zur Installation'
                        : updateStatus.phase === 'up-to-date'
                          ? 'Du nutzt bereits die neueste Version.'
                          : updateStatus.phase === 'dev-mode'
                            ? 'Dev-Modus aktiv — Auto-Update läuft im gepackten Release.'
                            : updateStatus.phase === 'error'
                              ? updateStatus.message ?? 'Update-Prüfung fehlgeschlagen'
                              : 'Automatische Updates über GitHub Releases'
              }
              control={
                updateStatus.phase === 'available' ? (
                  <button
                    onClick={() => {
                      playClick();
                      setUpdateStatus((prev) => ({ ...prev, phase: 'downloading', percent: 0 }));
                      void window.coconut.updater.download();
                    }}
                    className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                  >
                    Herunterladen
                  </button>
                ) : updateStatus.phase === 'downloaded' ? (
                  <button
                    onClick={() => {
                      playClick();
                      void window.coconut.updater.install();
                    }}
                    className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                  >
                    Neu starten
                  </button>
                ) : (
                  <button
                    disabled={updateStatus.phase === 'checking' || updateStatus.phase === 'downloading'}
                    onClick={() => void handleCheckUpdates()}
                    className="apple-glass rounded-full px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
                  >
                    Nach Updates suchen
                  </button>
                )
              }
            />

            <SettingRow
              icon={<ShieldCheck className="h-4 w-4 text-slate-200" />}
              title="Datenschutz & Einwilligung"
              desc="Lokaler Speicher, Diagnose & Update-Einstellungen verwalten"
              control={
                <button
                  onClick={() => {
                    playClick();
                    onOpenConsent?.();
                  }}
                  className="apple-glass rounded-full px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
                >
                  Anpassen
                </button>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SettingRow({
  icon,
  title,
  desc,
  control
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  control: React.ReactNode;
}) {
  return (
    <div className="apple-glass flex items-center justify-between gap-4 rounded-2xl px-4 py-3">
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] ring-1 ring-white/10">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-white">{title}</div>
          <div className="truncate text-[11px] text-slate-400">{desc}</div>
        </div>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}
