import { motion } from 'framer-motion';
import { Activity, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useLauncherLang } from '../utils/i18n';
import { playClick } from '../utils/uiSounds';
import { LiquidToggle } from './AppleControls';

export const CONSENT_STORAGE_KEY = 'coconut-consent-v1';

export interface ConsentState {
  version: number;
  acceptedAt: number;
  essential: true;
  diagnostics: boolean;
}

export function loadConsent(): ConsentState | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ConsentState;
  } catch {
    return null;
  }
}

export function saveConsent(diagnostics: boolean): ConsentState {
  const next: ConsentState = {
    version: 1,
    acceptedAt: Date.now(),
    essential: true,
    diagnostics
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    const rawSettings = localStorage.getItem('coconut-settings-v1');
    const parsed = rawSettings ? (JSON.parse(rawSettings) as Record<string, unknown>) : {};
    localStorage.setItem(
      'coconut-settings-v1',
      JSON.stringify({ ...parsed, crashReporting: diagnostics })
    );
    void window.coconut?.privacy?.setDiagnostics(diagnostics);
  } catch {
    // ignore storage quota errors
  }
  return next;
}

interface ConsentModalProps {
  initialDiagnostics?: boolean;
  onDone: (consent: ConsentState) => void;
}

export function ConsentModal({ initialDiagnostics = true, onDone }: ConsentModalProps) {
  const lang = useLauncherLang();
  const isDe = lang === 'de';
  const [diagnostics, setDiagnostics] = useState(initialDiagnostics);

  const finish = (allowDiagnostics: boolean) => {
    playClick();
    const saved = saveConsent(allowDiagnostics);
    onDone(saved);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-5 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="apple-glass flex w-full max-w-md flex-col gap-5 rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.08] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">
              {isDe ? 'Datenschutz & Einwilligung' : 'Privacy & Consent'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isDe
                ? 'Open-Source Launcher · Alle Daten bleiben standardmäßig lokal.'
                : 'Open-Source Launcher · Your data stays local by default.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
              <div>
                <div className="text-xs font-semibold text-white">
                  {isDe ? 'Technisch notwendig (Cookies & Speicher)' : 'Essential Storage'}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  {isDe
                    ? 'Speichert lokal deine Session, Profile, Sprache, Theme und Einstellungen.'
                    : 'Stores your session, profiles, language, theme, and preferences locally.'}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
              {isDe ? 'Aktiv' : 'Required'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3">
            <div className="flex items-start gap-3">
              <Activity className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
              <div>
                <div className="text-xs font-semibold text-white">
                  {isDe ? 'Optionale Diagnose & Auto-Updates' : 'Optional Diagnostics & Updates'}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  {isDe
                    ? 'Erlaubt anonyme Crash-Berichte und automatische Update-Prüfungen über GitHub.'
                    : 'Allows anonymous crash reports and automatic update checks via GitHub.'}
                </p>
              </div>
            </div>
            <div className="pt-0.5">
              <LiquidToggle checked={diagnostics} onChange={setDiagnostics} />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => finish(false)}
            className="rounded-full border border-white/12 bg-white/[0.05] px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
          >
            {isDe ? 'Nur Notwendige' : 'Essential Only'}
          </button>
          <button
            type="button"
            onClick={() => finish(diagnostics)}
            className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
          >
            {isDe ? 'Auswahl speichern' : 'Save & Continue'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
