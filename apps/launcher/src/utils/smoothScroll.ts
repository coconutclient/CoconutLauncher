interface ScrollState {
  target: number;
  current: number;
  raf: number | null;
  lastTime: number;
}

const states = new WeakMap<HTMLElement, ScrollState>();

function isScrollable(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const oy = style.overflowY;
  if (oy !== 'auto' && oy !== 'scroll') return false;
  return el.scrollHeight > el.clientHeight + 1;
}

function findScrollContainer(start: EventTarget | null): HTMLElement | null {
  let node = start instanceof HTMLElement ? start : null;
  while (node && node !== document.documentElement) {
    if (node.dataset.nativeScroll === 'true') return null;
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
}

function animate(el: HTMLElement, state: ScrollState) {
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
  state.lastTime = now;

  // Exponential Apple-like inertia easing (~16 Hz responsiveness)
  const alpha = 1 - Math.exp(-15 * dt);
  state.current += (state.target - state.current) * alpha;

  const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
  state.target = Math.max(0, Math.min(maxScroll, state.target));
  state.current = Math.max(0, Math.min(maxScroll, state.current));

  el.scrollTop = state.current;

  if (Math.abs(state.target - state.current) < 0.45) {
    el.scrollTop = state.target;
    state.current = state.target;
    state.raf = null;
    return;
  }

  state.raf = requestAnimationFrame(() => animate(el, state));
}

export function resetSmoothScroll(el: HTMLElement | null, top = 0) {
  if (!el) return;
  const state = states.get(el);
  if (state) {
    if (state.raf !== null) {
      cancelAnimationFrame(state.raf);
      state.raf = null;
    }
    state.target = top;
    state.current = top;
  }
  el.scrollTo({ top, behavior: 'smooth' });
}

export function installSmoothWheelScroll(): () => void {
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (Math.abs(e.deltaY) < 0.5 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    const el = findScrollContainer(e.target);
    if (!el) return;

    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 36;
    else if (e.deltaMode === 2) delta *= el.clientHeight;

    if (delta === 0) return;

    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 0) return;

    // Respect boundary if already at top/bottom so parent containers can scroll if nested
    const atTop = el.scrollTop <= 0 && delta < 0;
    const atBottom = el.scrollTop >= maxScroll - 1 && delta > 0;
    if (atTop || atBottom) return;

    e.preventDefault();

    let state = states.get(el);
    if (!state) {
      state = {
        target: el.scrollTop,
        current: el.scrollTop,
        raf: null,
        lastTime: performance.now(),
      };
      states.set(el, state);
    } else if (state.raf === null || Math.abs(el.scrollTop - state.current) > 4) {
      // Sync if scrollbar was dragged or scrolled programmatically
      state.current = el.scrollTop;
      state.target = el.scrollTop;
    }

    state.target = Math.max(0, Math.min(maxScroll, state.target + delta * 1.05));

    if (state.raf === null) {
      state.lastTime = performance.now();
      state.raf = requestAnimationFrame(() => animate(el, state!));
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  return () => window.removeEventListener('wheel', onWheel);
}
