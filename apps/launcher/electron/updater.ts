import { app, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { ReleaseChannel } from '@coconut/shared-types';

export interface UpdateCheckResult {
  status: 'up-to-date' | 'available' | 'dev-mode' | 'error';
  currentVersion: string;
  version?: string;
  message?: string;
}

export function setupAutoUpdater(mainWindow: BrowserWindow, channel: ReleaseChannel): void {
  autoUpdater.autoDownload = false;
  autoUpdater.channel = channel;

  autoUpdater.on('update-available', (info) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:available', {
        version: info.version,
        releaseDate: info.releaseDate
      });
    }
  });

  autoUpdater.on('update-not-available', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:not-available');
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:progress', {
        percent: Math.round(progress.percent)
      });
    }
  });

  autoUpdater.on('update-downloaded', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:downloaded');
    }
  });

  autoUpdater.on('error', (err) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:error', {
        message: err?.message ?? 'Update check failed'
      });
    }
  });
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion();
  if (!app.isPackaged) {
    return { status: 'dev-mode', currentVersion };
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    const nextVersion = result?.updateInfo?.version;
    if (nextVersion && nextVersion !== currentVersion) {
      return { status: 'available', currentVersion, version: nextVersion };
    }
    return { status: 'up-to-date', currentVersion };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      message: err instanceof Error ? err.message : 'Offline oder kein Release gefunden'
    };
  }
}

export async function downloadUpdate(): Promise<boolean> {
  if (!app.isPackaged) return false;
  try {
    await autoUpdater.downloadUpdate();
    return true;
  } catch {
    return false;
  }
}

export function installUpdateAndRestart(): void {
  autoUpdater.quitAndInstall();
}
