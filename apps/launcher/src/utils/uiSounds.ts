import clickSfx from '../assets/sounds/click.mp3';
import hoverSfx from '../assets/sounds/hover.mp3';
import keyClickSfx from '../assets/sounds/key-click.mp3';
import keyDeleteSfx from '../assets/sounds/key-delete.mp3';
import keyModSfx from '../assets/sounds/key-mod.mp3';
import launchSfx from '../assets/sounds/launch.mp3';
import toggleOffSfx from '../assets/sounds/toggle-off.mp3';
import toggleOnSfx from '../assets/sounds/toggle-on.mp3';

let muted = true;
let lastTickAt = 0;

export function isSoundMuted(): boolean {
  return muted;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
}

function playAudio(src: string, volume = 0.45, playbackRate = 1.0): void {
  if (muted || typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(src);
    audio.volume = volume;
    audio.playbackRate = playbackRate;
    void audio.play().catch(() => {
      // Ignore autoplay lock before first user gesture
    });
  } catch {
    // Ignore audio errors
  }
}

export function playDockTick(index: number): void {
  const nowMs = performance.now();
  if (nowMs - lastTickAt < 45) return;
  lastTickAt = nowMs;

  const rates = [0.95, 0.98, 1.0, 1.04, 1.08];
  const rate = rates[Math.max(0, Math.min(rates.length - 1, index))];
  playAudio(hoverSfx, 0.22, rate);
}

export function playClick(): void {
  playAudio(clickSfx, 0.3, 1.0);
}

export function playLaunch(): void {
  playAudio(launchSfx, 0.4, 1.0);
}

export function playToggle(on: boolean): void {
  playAudio(on ? toggleOnSfx : toggleOffSfx, 0.32, 1.0);
}

export function playKeySound(key: string): void {
  if (key === 'Backspace' || key === 'Delete') {
    playAudio(keyDeleteSfx, 0.28, 1.0);
  } else if (key === 'Enter' || key === ' ' || key === 'Tab' || key === 'Escape') {
    playAudio(keyModSfx, 0.28, 1.0);
  } else if (key.length === 1) {
    const pitch = 0.96 + Math.random() * 0.08;
    playAudio(keyClickSfx, 0.25, pitch);
  }
}
