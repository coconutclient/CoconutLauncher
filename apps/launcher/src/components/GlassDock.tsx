import { useLayoutEffect, useRef, useState } from 'react';
import { Compass, House, Layers, Settings, Shirt } from 'lucide-react';
import { playClick, playDockTick } from '../utils/uiSounds';
import type { NavTab } from './Titlebar';
import './GlassDock.css';

type DockItem = {
  key: NavTab;
  label: string;
  Icon: typeof House;
};

const DOCK: DockItem[] = [
  { key: 'play', label: 'Home', Icon: House },
  { key: 'packs', label: 'Versions', Icon: Layers },
  { key: 'modrinth', label: 'Browse', Icon: Compass },
  { key: 'wardrobe', label: 'Wardrobe', Icon: Shirt },
  { key: 'settings', label: 'Settings', Icon: Settings }
];

export function GlassDock({
  activeTab,
  onSelectTab,
  magnify = 1.34,
  spread = 2,
  lift = 8,
  labels = true
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  magnify?: number;
  spread?: number;
  lift?: number;
  labels?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const bar = useRef<HTMLElement | null>(null);
  const down = useRef(false);
  const chose = useRef(false);

  const at = (clientX: number) => {
    const items = bar.current?.querySelectorAll('.gdock-item');
    if (!items?.length) return null;
    let best = 0;
    let gap = Infinity;
    items.forEach((el, i) => {
      const b = el.getBoundingClientRect();
      const d = Math.abs(clientX - (b.left + b.width / 2));
      if (d < gap) {
        gap = d;
        best = i;
      }
    });
    return best;
  };

  const to = (i: number | null) => {
    setHover((was) => {
      if (i !== null && i !== was) {
        playDockTick(i);
      }
      return i;
    });
  };

  const track = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' && !down.current) return;
    to(at(e.clientX));
  };

  return (
    <nav
      className="gdock no-drag"
      aria-label="Dock"
      ref={bar}
      onPointerDownCapture={(e) => {
        down.current = true;
        chose.current = false;
        to(at(e.clientX));
      }}
      onPointerMoveCapture={track}
      onPointerUpCapture={(e) => {
        if (down.current && e.pointerType !== 'mouse') {
          const i = at(e.clientX);
          if (i !== null) {
            chose.current = true;
            if (DOCK[i].key !== activeTab) {
              playClick();
              onSelectTab(DOCK[i].key);
            }
          }
        }
        down.current = false;
        if (e.pointerType !== 'mouse') to(null);
      }}
      onPointerCancelCapture={() => {
        down.current = false;
        to(null);
      }}
      onPointerLeave={() => {
        if (!down.current) to(null);
      }}
    >
      {DOCK.map(({ key, label, Icon }, i) => {
        const d = hover === null ? 99 : Math.abs(i - hover);
        const f = d > spread ? 0 : (1 + Math.cos((Math.PI * d) / (spread + 1))) / 2;
        const scale = 1 + (magnify - 1) * f;
        const isActive = activeTab === key;

        return (
          <button
            key={key}
            className="gdock-item"
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            data-near={d <= 1 ? d : undefined}
            data-active={isActive}
            onClick={() => {
              if (chose.current) return;
              playClick();
              onSelectTab(key);
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span
              className="gdock-glyph"
              style={{ transform: `translateY(${-lift * f}px) scale(${scale})` }}
            >
              <Icon size={20} strokeWidth={2} />
            </span>
            <span className="gdock-dot" data-on={isActive} />
          </button>
        );
      })}
      {labels && <DockTip bar={bar} at={hover} />}
    </nav>
  );
}

function DockTip({
  bar,
  at
}: {
  bar: React.RefObject<HTMLElement | null>;
  at: number | null;
}) {
  const [last, setLast] = useState(0);
  const [place, setPlace] = useState<{ x: number; w: number } | null>(null);
  const word = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);

  if (at !== null && at !== last) setLast(at);

  useLayoutEffect(() => {
    const nav = bar.current;
    const item = nav?.querySelectorAll<HTMLElement>('.gdock-item')[last];
    const text = word.current;
    if (!nav || !item || !text) return;
    const w = Math.ceil(text.scrollWidth) + 24;
    setPlace({ x: item.offsetLeft + item.offsetWidth / 2 - w / 2, w });
  }, [last, bar]);

  useLayoutEffect(() => {
    if (!place || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [place, ready]);

  return (
    <span
      className="gdock-tip"
      aria-hidden="true"
      data-on={at !== null && !!place}
      data-ready={ready || undefined}
      style={place ? { width: place.w, transform: `translateX(${place.x}px)` } : undefined}
    >
      <span ref={word}>{DOCK[last].label}</span>
    </span>
  );
}
