import { contextBridge, ipcRenderer } from 'electron';
import type {
  AccountSummary,
  CreatePackInput,
  DeviceCodeResponse,
  LaunchPackRequest,
  LaunchPackResult,
  ModrinthSearchParams,
  PollAuthResult,
  QuickJoinServer
} from '@coconut/shared-types';

export interface LogLineEntry {
  id: number;
  timestamp: string;
  level: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
  text: string;
}

export interface RunningInstanceInfo {
  packId: string;
  packName: string;
  username: string;
  mcVersion: string;
  loader: string;
  gameDir: string;
  pid: number;
  running: boolean;
  startedAt: number;
}

const coconutApi = {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close')
  },
  core: {
    getDataDir: () => ipcRenderer.invoke('core:getDataDir') as Promise<string>,
    detectJava: () => ipcRenderer.invoke('core:detectJava'),
    searchModrinth: (params: ModrinthSearchParams) =>
      ipcRenderer.invoke('core:searchModrinth', params),
    listPacks: () => ipcRenderer.invoke('core:listPacks'),
    createPack: (input: CreatePackInput) => ipcRenderer.invoke('core:createPack', input),
    deletePack: (packId: string) => ipcRenderer.invoke('core:deletePack', packId),
    togglePackMod: (packId: string, modId: string, enabled: boolean) =>
      ipcRenderer.invoke('core:togglePackMod', packId, modId, enabled),
    installModrinthMod: (packId: string, projectId: string, title: string) =>
      ipcRenderer.invoke('core:installModrinthMod', packId, projectId, title),
    exportMrpack: (packId: string) => ipcRenderer.invoke('core:exportMrpack', packId),
    importMrpack: () => ipcRenderer.invoke('core:importMrpack'),
    pingServer: (server: Pick<QuickJoinServer, 'id' | 'name' | 'address'>) =>
      ipcRenderer.invoke('core:pingServer', server),
    startMicrosoftLogin: () =>
      ipcRenderer.invoke('core:startMicrosoftLogin') as Promise<DeviceCodeResponse>,
    pollMicrosoftLogin: (deviceCode: string) =>
      ipcRenderer.invoke('core:pollMicrosoftLogin', deviceCode) as Promise<PollAuthResult>,
    loginMicrosoftWindow: () =>
      ipcRenderer.invoke('core:loginMicrosoftWindow') as Promise<AccountSummary | null>,
    listAccounts: () => ipcRenderer.invoke('core:listAccounts') as Promise<AccountSummary[]>,
    setActiveAccount: (accountId: string) =>
      ipcRenderer.invoke('core:setActiveAccount', accountId) as Promise<AccountSummary[]>,
    logoutAccount: (accountId: string) =>
      ipcRenderer.invoke('core:logoutAccount', accountId) as Promise<AccountSummary[]>,
    addOfflineAccount: (username: string) =>
      ipcRenderer.invoke('core:addOfflineAccount', username) as Promise<AccountSummary>,
    openExternal: (url: string) => ipcRenderer.invoke('core:openExternal', url) as Promise<void>,
    launchPack: (req: LaunchPackRequest) =>
      ipcRenderer.invoke('core:launchPack', req) as Promise<LaunchPackResult>,
    onLaunchProgress: (cb: (msg: string) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, msg: string) => cb(msg);
      ipcRenderer.on('launch:progress', listener);
      return () => {
        ipcRenderer.removeListener('launch:progress', listener);
      };
    }
  },
  logs: {
    getState: () =>
      ipcRenderer.invoke('logs:getState') as Promise<{
        logs: LogLineEntry[];
        instances: RunningInstanceInfo[];
      }>,
    openWindow: () => ipcRenderer.invoke('logs:openWindow') as Promise<void>,
    clear: () => ipcRenderer.invoke('logs:clear') as Promise<void>,
    stopInstance: (packId: string) =>
      ipcRenderer.invoke('logs:stopInstance', packId) as Promise<boolean>,
    openFolder: (dirPath: string) =>
      ipcRenderer.invoke('logs:openFolder', dirPath) as Promise<void>,
    getPackMedia: (packId: string) =>
      ipcRenderer.invoke('packs:getMedia', packId) as Promise<{
        packDir: string;
        screenshots: Array<{ name: string; fullPath: string; sizeKb: number; date: string; dataUrl: string }>;
        latestLog: string;
      }>,
    addPackModBuffer: (packId: string, fileName: string, base64Data: string) =>
      ipcRenderer.invoke('packs:addModBuffer', packId, fileName, base64Data) as Promise<boolean>,
    onLine: (cb: (entry: LogLineEntry) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, entry: LogLineEntry) => cb(entry);
      ipcRenderer.on('logs:line', listener);
      return () => {
        ipcRenderer.removeListener('logs:line', listener);
      };
    },
    onInstances: (cb: (list: RunningInstanceInfo[]) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, list: RunningInstanceInfo[]) => cb(list);
      ipcRenderer.on('logs:instances', listener);
      return () => {
        ipcRenderer.removeListener('logs:instances', listener);
      };
    }
  },
  privacy: {
    setDiagnostics: (enabled: boolean) =>
      ipcRenderer.invoke('privacy:setDiagnostics', enabled) as Promise<boolean>
  },
  analytics: {
    track: (payload: Record<string, unknown>) =>
      ipcRenderer.invoke('analytics:track', payload) as Promise<boolean>
  },
  updater: {
    check: () =>
      ipcRenderer.invoke('updater:check') as Promise<{
        status: 'up-to-date' | 'available' | 'dev-mode' | 'error';
        currentVersion: string;
        version?: string;
        message?: string;
      }>,
    download: () => ipcRenderer.invoke('updater:download') as Promise<boolean>,
    install: () => ipcRenderer.invoke('updater:install'),
    onAvailable: (cb: (info: { version: string; releaseDate?: string }) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, info: { version: string; releaseDate?: string }) =>
        cb(info);
      ipcRenderer.on('updater:available', listener);
      return () => {
        ipcRenderer.removeListener('updater:available', listener);
      };
    },
    onProgress: (cb: (info: { percent: number }) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, info: { percent: number }) => cb(info);
      ipcRenderer.on('updater:progress', listener);
      return () => {
        ipcRenderer.removeListener('updater:progress', listener);
      };
    },
    onDownloaded: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on('updater:downloaded', listener);
      return () => {
        ipcRenderer.removeListener('updater:downloaded', listener);
      };
    }
  },
  skins: {
    list: () =>
      ipcRenderer.invoke('skins:list') as Promise<
        Array<{
          id: string;
          name: string;
          variant: 'classic' | 'slim';
          fileName: string;
          isActive: boolean;
          createdAt: number;
          dataUrl: string;
        }>
      >,
    importFile: () => ipcRenderer.invoke('skins:importFile'),
    importDataUrl: (name: string, dataUrl: string, variant?: 'classic' | 'slim') =>
      ipcRenderer.invoke('skins:importDataUrl', name, dataUrl, variant),
    importUsername: (username: string) => ipcRenderer.invoke('skins:importUsername', username),
    apply: (id: string) => ipcRenderer.invoke('skins:apply', id),
    toggleVariant: (id: string) => ipcRenderer.invoke('skins:toggleVariant', id),
    delete: (id: string) => ipcRenderer.invoke('skins:delete', id)
  },
  servers: {
    quickJoin: () =>
      ipcRenderer.invoke('servers:quickJoin') as Promise<
        Array<{
          name: string;
          address: string;
          online: boolean;
          playersOnline: number;
          playersMax: number;
          icon?: string;
        }>
      >
  }
};

contextBridge.exposeInMainWorld('coconut', coconutApi);

export type CoconutBridgeApi = typeof coconutApi;
