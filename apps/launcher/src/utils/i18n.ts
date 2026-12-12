import { useEffect, useState } from 'react';

export type LauncherLang = 'de' | 'en' | 'es' | 'fr' | 'fi' | 'it';

const DICTS: Record<string, Record<string, string>> = {
  de: {
    search: 'Suche',
    searchSettings: 'Einstellungen suchen...',
    launcherSettings: 'Launcher-Einstellungen',
    java: 'Java',
    storage: 'Speicher',
    appearance: 'Aussehen',
    language: 'Sprache',
    minecraftSettings: 'Minecraft-Einstellungen',
    accounts: 'Accounts',
    about: 'Entwickler & Info',
    general: 'Allgemein',
    system: 'System',
    theme: 'Design-Modus',
    style: 'Oberflächen-Stil',
    availableLanguages: 'Verfügbare Sprachen',
    game: 'Spiel',
    openFolder: 'Ordner öffnen',
    signInMicrosoft: 'Mit Microsoft anmelden',
    winterMode: 'Winter & Schneefall-Modus',
    winterModeDesc: 'Schneeflocken, Lichterkette und Winter-Hero-Hintergründe.'
  },
  en: {
    search: 'Search',
    searchSettings: 'Search settings...',
    launcherSettings: 'Launcher settings',
    java: 'Java',
    storage: 'Storage',
    appearance: 'Appearance',
    language: 'Language',
    minecraftSettings: 'Minecraft settings',
    accounts: 'Accounts',
    about: 'Developer & Info',
    general: 'General',
    system: 'System',
    theme: 'Theme',
    style: 'Style',
    availableLanguages: 'Available Languages',
    game: 'Game',
    openFolder: 'Open Folder',
    signInMicrosoft: 'Sign in with Microsoft',
    winterMode: 'Winter & Snowfall Mode',
    winterModeDesc: 'Enables snowflakes, fairy lights and winter hero wallpapers.'
  },
  es: {
    search: 'Buscar',
    searchSettings: 'Buscar ajustes...',
    launcherSettings: 'Ajustes del Launcher',
    java: 'Java',
    storage: 'Almacenamiento',
    appearance: 'Apariencia',
    language: 'Idioma',
    minecraftSettings: 'Ajustes de Minecraft',
    accounts: 'Cuentas',
    about: 'Desarrollador e Info',
    general: 'General',
    system: 'Sistema',
    theme: 'Tema',
    style: 'Estilo',
    availableLanguages: 'Idiomas disponibles',
    game: 'Juego',
    openFolder: 'Abrir carpeta',
    signInMicrosoft: 'Iniciar sesión con Microsoft',
    winterMode: 'Modo Invierno y Nieve',
    winterModeDesc: 'Activa copos de nieve y fondos de invierno.'
  },
  fr: {
    search: 'Rechercher',
    searchSettings: 'Rechercher...',
    launcherSettings: 'Paramètres du Launcher',
    java: 'Java',
    storage: 'Stockage',
    appearance: 'Apparence',
    language: 'Langue',
    minecraftSettings: 'Paramètres Minecraft',
    accounts: 'Comptes',
    about: 'Développeur & Info',
    general: 'Général',
    system: 'Système',
    theme: 'Thème',
    style: 'Style',
    availableLanguages: 'Langues disponibles',
    game: 'Jeu',
    openFolder: 'Ouvrir le dossier',
    signInMicrosoft: 'Connexion Microsoft',
    winterMode: 'Mode Hiver & Neige',
    winterModeDesc: 'Active la neige et les fonds d’écran hivernaux.'
  }
};

export function getLang(): LauncherLang {
  try {
    const saved = localStorage.getItem('coconut-lang');
    if (saved) return saved as LauncherLang;
  } catch {
    // ignore
  }
  return 'de';
}

export function setLang(lang: LauncherLang): void {
  try {
    localStorage.setItem('coconut-lang', lang);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('coconut:lang', { detail: lang }));
}

export function tr(key: string, lang: LauncherLang = getLang()): string {
  return DICTS[lang]?.[key] ?? DICTS.en[key] ?? key;
}

export function useLauncherLang(): LauncherLang {
  const [lang, setState] = useState<LauncherLang>(getLang);
  useEffect(() => {
    const onChange = (e: Event) => {
      const custom = e as CustomEvent<LauncherLang>;
      setState(custom.detail ?? getLang());
    };
    window.addEventListener('coconut:lang', onChange);
    return () => window.removeEventListener('coconut:lang', onChange);
  }, []);
  return lang;
}
