import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronDown,
  Maximize2,
  Minus,
  Plus,
  Search,
  Settings,
  Snowflake,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AccountSummary } from '@coconut/shared-types';
import logoImg from '../assets/logo.jpg';
import { tr, useLauncherLang } from '../utils/i18n';
import { isSoundMuted, playClick, setSoundMuted } from '../utils/uiSounds';
import { GooMorphText } from './GooMorphText';

const BRAND_WORDS = ['COCONUT', 'CLIENT'];

export type NavTab = 'play' | 'packs' | 'modrinth' | 'wardrobe' | 'settings';

interface TitlebarProps {
  onSelectTab: (tab: NavTab) => void;
  username: string;
  accounts: AccountSummary[];
  onAccountsChanged: () => void;
  onCheckUpdates: () => void;
  onOpenSpotlight: () => void;
  christmasMode: boolean;
  onToggleChristmas: () => void;
}

export function Titlebar({
  onSelectTab,
  username,
  accounts,
  onAccountsChanged,
  onCheckUpdates,
  onOpenSpotlight,
  christmasMode,
  onToggleChristmas
}: TitlebarProps) {
  const lang = useLauncherLang();
  const [muted, setMuted] = useState(isSoundMuted());
  const [accOpen, setAccOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const accRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accRef.current && !accRef.current.contains(e.target as Node)) {
        setAccOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [accOpen]);

  const handleAddAccount = async () => {
    playClick();
    setAuthBusy(true);
    setAuthErr(null);
    try {
      const added = await window.coconut.core.loginMicrosoftWindow();
      if (added) {
        onAccountsChanged();
      }
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchAccount = async (id: string) => {
    playClick();
    await window.coconut.core.setActiveAccount(id);
    onAccountsChanged();
  };

  const handleDeleteAccount = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    playClick();
    await window.coconut.core.logoutAccount(id);
    onAccountsChanged();
  };

  const toggleSound = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    if (!next) playClick();
  };

  return (
    <header className="drag-region absolute left-0 right-0 top-0 z-30 flex h-16 items-center justify-between px-7">
      <div className="no-drag flex items-center gap-3">
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            playClick();
            onSelectTab('play');
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="relative h-9 w-9 overflow-visible">
            <div className="h-9 w-9 overflow-hidden rounded-xl shadow-md ring-1 ring-white/20">
              <img
                src={logoImg}
                alt="Coconut"
                className="h-full w-full scale-125 object-cover"
              />
            </div>
            {christmasMode && (
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -top-2.5 h-5 w-5 rotate-12 drop-shadow"
              >
                <path d="M5 17C5 10 10 4 17 5C14 8 15 12 18 17H5Z" fill="#e11d48" />
                <rect x="4" y="16" width="15" height="3.2" rx="1.6" fill="#ffffff" />
                <circle cx="17.5" cy="5.2" r="2.2" fill="#ffffff" />
              </svg>
            )}
          </div>
          <GooMorphText
            words={BRAND_WORDS}
            className="min-w-[120px] text-base font-extrabold tracking-[0.22em] text-white"
          />
        </motion.button>
      </div>

      <div className="no-drag flex items-center gap-1.5">
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            playClick();
            onOpenSpotlight();
          }}
          title="Spotlight (Ctrl+K)"
          className="apple-glass mr-1 flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-slate-300 transition hover:text-white"
        >
          <Search className="h-3 w-3" />
          <span>{tr('search', lang)}</span>
          <kbd className="rounded bg-white/10 px-1.5 py-0.2 text-[9px] text-slate-400">Ctrl K</kbd>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            playClick();
            onToggleChristmas();
          }}
          title={christmasMode ? 'Winter-Modus deaktivieren' : 'Winter-Modus aktivieren'}
          className={`rounded-full p-2 transition hover:bg-white/10 ${
            christmasMode ? 'bg-sky-400/15 text-sky-200 ring-1 ring-sky-300/30' : 'text-slate-200/80 hover:text-white'
          }`}
        >
          <Snowflake className="h-4 w-4" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={toggleSound}
          title={muted ? 'UI-Sounds aktivieren' : 'UI-Sounds stummschalten'}
          className="rounded-full p-2 text-slate-200/80 transition hover:bg-white/10 hover:text-white"
        >
          {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4" />}
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => playClick()}
          title="Freunde"
          className="rounded-full p-2 text-slate-200/80 transition hover:bg-white/10 hover:text-white"
        >
          <Users className="h-4 w-4" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            playClick();
            onCheckUpdates();
          }}
          title="Updates & Benachrichtigungen"
          className="rounded-full p-2 text-slate-200/80 transition hover:bg-white/10 hover:text-white"
        >
          <Bell className="h-4 w-4" />
        </motion.button>

        <div ref={accRef} className="relative ml-1">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              playClick();
              setAuthErr(null);
              setAccOpen((o) => !o);
            }}
            title={`Account: ${username}`}
            className="apple-glass relative flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition"
          >
            <img
              src={`https://mc-heads.net/avatar/${encodeURIComponent(username)}/24`}
              alt={username}
              className="h-6 w-6 rounded-full ring-1 ring-white/20"
            />
            <span className="text-xs font-medium text-white">{username}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-300/80 transition-transform ${
                accOpen ? 'rotate-180' : ''
              }`}
            />
          </motion.button>

          <AnimatePresence>
            {accOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="apple-glass absolute right-0 top-full z-50 mt-2.5 w-72 rounded-2xl p-3 shadow-2xl"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-white">Minecraft Accounts</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        playClick();
                        setAccOpen(false);
                        onSelectTab('settings');
                      }}
                      title="Einstellungen"
                      className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setAccOpen(false)}
                      className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {accounts.length === 0 ? (
                    <div className="rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs text-slate-400">
                      Kein Account verknüpft — Standard: <span className="font-semibold text-white">{username}</span>
                    </div>
                  ) : (
                    accounts.map((acc) => (
                      <div
                        key={acc.id}
                        onClick={() => void handleSwitchAccount(acc.id)}
                        role="button"
                        tabIndex={0}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition ${
                          acc.isActive
                            ? 'bg-white/[0.14] ring-1 ring-white/20'
                            : 'bg-white/[0.04] hover:bg-white/[0.09]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={`https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/28`}
                            alt=""
                            className="h-7 w-7 shrink-0 rounded-lg ring-1 ring-white/15"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">
                              {acc.username}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {acc.accountType === 'microsoft' ? 'Microsoft' : 'Offline'}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={(e) => void handleDeleteAccount(acc.id, e)}
                          title="Account entfernen"
                          className="rounded-lg bg-white/[0.06] p-1.5 text-slate-400 transition hover:bg-rose-500/80 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {authErr && (
                  <div className="mt-2 rounded-xl bg-rose-500/15 px-2.5 py-2 text-[11px] text-rose-200">
                    {authErr}
                  </div>
                )}

                <button
                  disabled={authBusy}
                  onClick={() => void handleAddAccount()}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2 text-xs font-bold text-white transition hover:bg-white/25 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{authBusy ? 'Anmeldung läuft...' : 'Add Account'}</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="ml-1 flex items-center gap-0.5 text-slate-300/80">
          <button
            onClick={() => window.coconut.window.minimize()}
            className="rounded-full p-2 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => window.coconut.window.maximize()}
            className="rounded-full p-2 transition hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            onClick={() => window.coconut.window.close()}
            className="rounded-full p-2 transition hover:bg-rose-500/30 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
