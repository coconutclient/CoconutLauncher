import type { ModLoader } from '@coconut/shared-types';

export function LoaderIcon({ loader, className = 'h-7 w-7' }: { loader: ModLoader; className?: string }) {
  switch (loader) {
    case 'fabric':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 7.5C8.5 5.84 9.84 4.5 11.5 4.5H23.5C25.16 4.5 26.5 5.84 26.5 7.5V10.5C26.5 11.33 25.83 12 25 12H23V23.5C23 25.43 21.43 27 19.5 27H8.5C6.84 27 5.5 25.66 5.5 24V21.5C5.5 20.67 6.17 20 7 20H9V9C9 8.17 8.5 7.5 8.5 7.5Z"
            fill="#DBD0B4"
          />
          <path
            d="M11.5 4.5H23.5C25.16 4.5 26.5 5.84 26.5 7.5V10.5C26.5 11.33 25.83 12 25 12H11.5C9.84 12 8.5 10.66 8.5 9V7.5C8.5 5.84 9.84 4.5 11.5 4.5Z"
            fill="#EDE4CC"
          />
          <path
            d="M7 20H20.5C21.88 20 23 21.12 23 22.5V23.5C23 25.43 21.43 27 19.5 27H8.5C6.84 27 5.5 25.66 5.5 24V21.5C5.5 20.67 6.17 20 7 20Z"
            fill="#C7BA99"
          />
          <path d="M12.5 15H19.5M12.5 17.5H17.5" stroke="#8C7E5E" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'vanilla':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Isometric Grass Block */}
          <path d="M16 4L27 10.2L16 16.4L5 10.2L16 4Z" fill="#5DBB4D" />
          <path d="M5 10.2L16 16.4V28L5 21.8V10.2Z" fill="#7D5538" />
          <path d="M27 10.2L16 16.4V28L27 21.8V10.2Z" fill="#614029" />
          <path d="M5 10.2L16 16.4V19.6L12.5 17.6V19L9 17V15.5L5 13.3V10.2Z" fill="#4BA33C" />
          <path d="M27 10.2L16 16.4V19.6L19.5 17.6V19L23 17V15.5L27 13.3V10.2Z" fill="#3D8A30" />
        </svg>
      );

    case 'forge':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Classic Blacksmith Anvil */}
          <path
            d="M4 11H28L25.5 15.5H21V20.5L24.5 24.5V26.5H7.5V24.5L11 20.5V15.5H8.5C6 15.5 4.3 13.4 4 11Z"
            fill="#C4CDD8"
          />
          <path d="M4 11H28L26.8 13.2H5.2L4 11Z" fill="#E6ECF2" />
          <path d="M11 15.5H21V20.5H11V15.5Z" fill="#9AA5B4" />
          <path d="M7.5 24.5H24.5V26.5H7.5V24.5Z" fill="#828E9E" />
        </svg>
      );

    case 'neoforge':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Sleek NeoForge Fox */}
          <path d="M6 6L12.5 11.5H19.5L26 6L27 16L16 27L5 16L6 6Z" fill="#E66927" />
          <path d="M6 6L12.5 11.5L9.5 15L5 16L6 6Z" fill="#F28B3C" />
          <path d="M26 6L19.5 11.5L22.5 15L27 16L26 6Z" fill="#D45318" />
          <path d="M9.5 15L16 27L22.5 15H9.5Z" fill="#F6F1EA" />
          <path d="M14 23.5L16 27L18 23.5H14Z" fill="#23252C" />
          <circle cx="11.5" cy="15.5" r="1.4" fill="#1F2128" />
          <circle cx="20.5" cy="15.5" r="1.4" fill="#1F2128" />
        </svg>
      );

    case 'quilt':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Patchwork Quilt Grid */}
          <rect x="5" y="5" width="22" height="22" rx="5" fill="#2B1E45" />
          <rect x="7" y="7" width="8.5" height="8.5" rx="2" fill="#9747FF" />
          <rect x="16.5" y="7" width="8.5" height="8.5" rx="2" fill="#38BDF8" />
          <rect x="7" y="16.5" width="8.5" height="8.5" rx="2" fill="#F472B6" />
          <rect x="16.5" y="16.5" width="8.5" height="8.5" rx="2" fill="#A78BFA" />
        </svg>
      );
  }
}

export function LoaderBanner({ loader, active }: { loader: ModLoader; active: boolean }) {
  const opacity = active ? 'opacity-90' : 'opacity-45 group-hover:opacity-70';

  switch (loader) {
    case 'fabric':
      return (
        <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity ${opacity}`}>
          <div className="absolute -right-6 -top-8 h-32 w-44 rounded-full bg-amber-200/20 blur-2xl" />
          <div className="absolute -bottom-8 left-4 h-24 w-36 rounded-full bg-stone-300/10 blur-2xl" />
          <svg viewBox="0 0 240 100" className="absolute inset-0 h-full w-full opacity-25" preserveAspectRatio="xMidYMid slice">
            <path d="M155 -10L250 30L230 110L135 70Z" fill="#DBD0B4" fillOpacity="0.16" />
            <path d="M175 5L245 35L232 90L162 60Z" fill="#EDE4CC" fillOpacity="0.14" />
          </svg>
        </div>
      );

    case 'vanilla':
      return (
        <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity ${opacity}`}>
          <div className="absolute -right-6 -top-8 h-32 w-44 rounded-full bg-emerald-400/20 blur-2xl" />
          <div className="absolute -bottom-8 left-4 h-24 w-40 rounded-full bg-amber-800/20 blur-2xl" />
          <svg viewBox="0 0 240 100" className="absolute inset-0 h-full w-full opacity-30" preserveAspectRatio="xMidYMid slice">
            <rect x="0" y="0" width="240" height="28" fill="#4BA33C" fillOpacity="0.22" />
            <rect x="0" y="28" width="240" height="72" fill="#614029" fillOpacity="0.16" />
          </svg>
        </div>
      );

    case 'forge':
      return (
        <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity ${opacity}`}>
          <div className="absolute -right-6 -top-6 h-32 w-44 rounded-full bg-sky-300/15 blur-2xl" />
          <div className="absolute bottom-0 right-10 h-20 w-32 rounded-full bg-amber-500/15 blur-2xl" />
          <svg viewBox="0 0 240 100" className="absolute inset-0 h-full w-full opacity-25" preserveAspectRatio="xMidYMid slice">
            <path d="M135 28H235L218 52H195V80H165V52H150L135 28Z" fill="#C4CDD8" fillOpacity="0.18" />
          </svg>
        </div>
      );

    case 'neoforge':
      return (
        <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity ${opacity}`}>
          <div className="absolute -right-6 -top-8 h-32 w-44 rounded-full bg-orange-500/25 blur-2xl" />
          <div className="absolute -bottom-8 left-6 h-24 w-36 rounded-full bg-amber-500/15 blur-2xl" />
          <svg viewBox="0 0 240 100" className="absolute inset-0 h-full w-full opacity-25" preserveAspectRatio="xMidYMid slice">
            <path d="M150 10L185 38L220 10L228 65L185 98L142 65Z" fill="#E66927" fillOpacity="0.22" />
          </svg>
        </div>
      );

    case 'quilt':
      return (
        <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity ${opacity}`}>
          <div className="absolute -right-6 -top-8 h-32 w-44 rounded-full bg-violet-500/20 blur-2xl" />
          <div className="absolute -bottom-8 left-4 h-24 w-36 rounded-full bg-sky-400/15 blur-2xl" />
          <svg viewBox="0 0 240 100" className="absolute inset-0 h-full w-full opacity-20" preserveAspectRatio="xMidYMid slice">
            <rect x="145" y="10" width="38" height="38" rx="6" fill="#9747FF" fillOpacity="0.24" />
            <rect x="188" y="10" width="38" height="38" rx="6" fill="#38BDF8" fillOpacity="0.24" />
            <rect x="145" y="53" width="38" height="38" rx="6" fill="#F472B6" fillOpacity="0.24" />
          </svg>
        </div>
      );
  }
}
