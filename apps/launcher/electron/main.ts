import { initMainSentry, setDiagnosticsEnabled } from './sentry';
initMainSentry();

import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CreatePackInput,
  LaunchPackRequest,
  LaunchPackResult,
  ModrinthSearchParams,
  QuickJoinServer
} from '@coconut/shared-types';
import { coreBridge } from './coreBridge';
import { ClientWsBridge } from './wsBridge';
import { checkForUpdates, downloadUpdate, installUpdateAndRestart, setupAutoUpdater } from './updater';

interface LogLine {
  id: number;
  timestamp: string;
  level: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
  text: string;
}

interface RunningInstanceInfo {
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

let mainWindow: BrowserWindow | null = null;
let logsWindow: BrowserWindow | null = null;
const wsBridge = new ClientWsBridge();

let nextLogId = 1;
const logBuffer: LogLine[] = [];
const activeProcesses = new Map<string, ChildProcess>();
const instanceMap = new Map<string, RunningInstanceInfo>();

function inferLevel(line: string, isErr: boolean): LogLine['level'] {
  if (line.includes('/ERROR]') || line.includes('Exception') || line.includes('FATAL') || isErr) {
    return line.includes('/WARN]') ? 'WARN' : isErr && !line.includes('/INFO]') ? 'ERROR' : 'INFO';
  }
  if (line.includes('/WARN]')) return 'WARN';
  if (line.includes('/DEBUG]')) return 'DEBUG';
  return 'INFO';
}

function pushLog(text: string, level: LogLine['level'] = 'INFO'): void {
  const now = new Date();
  const timestamp = now.toTimeString().slice(0, 8);
  const entry: LogLine = { id: nextLogId++, timestamp, level, text };
  logBuffer.push(entry);
  if (logBuffer.length > 3000) logBuffer.shift();
  if (logsWindow && !logsWindow.isDestroyed()) {
    logsWindow.webContents.send('logs:line', entry);
  }
}

function broadcastInstances(): void {
  const list = Array.from(instanceMap.values());
  if (logsWindow && !logsWindow.isDestroyed()) {
    logsWindow.webContents.send('logs:instances', list);
  }
}

function getWindowIcon() {
  const candidates = [
    path.join(__dirname, '../../src/assets/icon.png'),
    path.join(__dirname, '../src/assets/icon.png'),
    path.join(__dirname, '../dist/icon.png')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return nativeImage.createFromPath(p);
  }
  return undefined;
}

function openLogsWindow(): void {
  if (logsWindow && !logsWindow.isDestroyed()) {
    if (logsWindow.isMinimized()) logsWindow.restore();
    logsWindow.focus();
    return;
  }

  logsWindow = new BrowserWindow({
    width: 980,
    height: 640,
    minWidth: 760,
    minHeight: 460,
    frame: false,
    backgroundColor: '#06080d',
    title: 'Coconut Logs',
    icon: getWindowIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void logsWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=logs`);
  } else {
    void logsWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      query: { window: 'logs' }
    });
  }

  logsWindow.on('closed', () => {
    logsWindow = null;
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 760,
    minWidth: 1024,
    minHeight: 640,
    frame: false,
    title: 'Coconut Client',
    icon: getWindowIcon(),
    backgroundColor: '#0c0f14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (logsWindow && !logsWindow.isDestroyed()) {
      logsWindow.close();
    }
  });

  setupAutoUpdater(mainWindow, 'stable');
}

function countDirFiles(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countDirFiles(path.join(dir, entry.name));
    else total += 1;
  }
  return total;
}

function registerIpcHandlers(): void {
  const dataDir = () => coreBridge.getDefaultDataDir();

  ipcMain.handle('window:minimize', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.minimize();
  });
  ipcMain.handle('window:maximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('window:close', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close();
  });

  ipcMain.handle('core:getDataDir', () => dataDir());
  ipcMain.handle('core:detectJava', () => coreBridge.detectJava());
  ipcMain.handle('core:searchModrinth', (_e, params: ModrinthSearchParams) =>
    coreBridge.searchModrinth(params)
  );
  ipcMain.handle('core:listPacks', () => coreBridge.listPacks(dataDir()));
  ipcMain.handle('core:createPack', (_e, input: CreatePackInput) =>
    coreBridge.createPack(dataDir(), input)
  );
  ipcMain.handle('core:deletePack', (_e, packId: string) =>
    coreBridge.deletePack(dataDir(), packId)
  );
  ipcMain.handle('core:togglePackMod', (_e, packId: string, modId: string, enabled: boolean) =>
    coreBridge.togglePackMod(dataDir(), packId, modId, enabled)
  );
  ipcMain.handle('core:installModrinthMod', (_e, packId: string, projectId: string, title: string) =>
    coreBridge.installModrinthMod(dataDir(), packId, projectId, title)
  );
  ipcMain.handle('core:exportMrpack', async (_e, packId: string) => {
    if (!mainWindow) return false;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Pack als .mrpack exportieren',
      defaultPath: 'coconut-pack.mrpack',
      filters: [{ name: 'Modrinth Pack', extensions: ['mrpack'] }]
    });
    if (res.canceled || !res.filePath) return false;
    coreBridge.exportMrpack(dataDir(), packId, res.filePath);
    return true;
  });
  ipcMain.handle('core:importMrpack', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '.mrpack importieren',
      filters: [{ name: 'Modrinth Pack', extensions: ['mrpack'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return coreBridge.importMrpack(dataDir(), res.filePaths[0]);
  });
  ipcMain.handle(
    'core:pingServer',
    (_e, server: Pick<QuickJoinServer, 'id' | 'name' | 'address'>) => coreBridge.pingServer(server)
  );
  ipcMain.handle('core:startMicrosoftLogin', () => coreBridge.startMicrosoftLogin());
  ipcMain.handle('core:pollMicrosoftLogin', (_e, deviceCode: string) =>
    coreBridge.pollMicrosoftLogin(dataDir(), deviceCode)
  );
  ipcMain.handle('core:loginMicrosoftWindow', () => {
    return new Promise((resolve, reject) => {
      const authUrl =
        'https://login.live.com/oauth20_authorize.srf?client_id=00000000402b5328&response_type=code&redirect_uri=https://login.live.com/oauth20_desktop.srf&scope=service::user.auth.xboxlive.com::MBI_SSL&prompt=select_account';

      const authWin = new BrowserWindow({
        width: 500,
        height: 640,
        title: 'Sign into Minecraft',
        backgroundColor: '#111827',
        autoHideMenuBar: true,
        parent: mainWindow ?? undefined,
        modal: Boolean(mainWindow),
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      let finished = false;
      const handleNav = async (urlStr: string) => {
        if (finished) return;
        if (!urlStr.startsWith('https://login.live.com/oauth20_desktop.srf')) return;
        try {
          const parsed = new URL(urlStr);
          const code = parsed.searchParams.get('code');
          const err = parsed.searchParams.get('error_description') || parsed.searchParams.get('error');
          if (err) {
            finished = true;
            authWin.close();
            reject(new Error(err));
            return;
          }
          if (code) {
            finished = true;
            authWin.close();
            const acc = await coreBridge.finishMicrosoftAuthCode(dataDir(), code);
            resolve(acc);
          }
        } catch (e) {
          finished = true;
          authWin.close();
          reject(e);
        }
      };

      authWin.webContents.on('will-redirect', (_ev, url) => void handleNav(url));
      authWin.webContents.on('did-navigate', (_ev, url) => void handleNav(url));
      authWin.on('closed', () => {
        if (!finished) resolve(null);
      });

      void authWin.loadURL(authUrl);
    });
  });
  ipcMain.handle('core:listAccounts', () => coreBridge.listAccounts(dataDir()));
  ipcMain.handle('core:setActiveAccount', (_e, accountId: string) =>
    coreBridge.setActiveAccount(dataDir(), accountId)
  );
  ipcMain.handle('core:logoutAccount', (_e, accountId: string) =>
    coreBridge.logoutAccount(dataDir(), accountId)
  );
  ipcMain.handle('core:addOfflineAccount', (_e, username: string) =>
    coreBridge.addOfflineAccount(dataDir(), username)
  );
  ipcMain.handle('core:openExternal', (_e, url: string) => shell.openExternal(url));

  ipcMain.handle('core:launchPack', async (_e, req: LaunchPackRequest): Promise<LaunchPackResult> => {
    openLogsWindow();
    pushLog(`Bereite Launch für Pack "${req.packId}" (${req.username}) vor...`, 'INFO');

    const assetsObjDir = path.join(dataDir(), 'assets', 'objects');
    let lastAssetCount = countDirFiles(assetsObjDir);
    const poll = setInterval(() => {
      const current = countDirFiles(assetsObjDir);
      if (current !== lastAssetCount) {
        lastAssetCount = current;
        pushLog(`Lade Minecraft-Assets herunter... (${current} Dateien im Cache)`, 'INFO');
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('launch:progress', `Lade Assets (${current} Dateien)...`);
        }
      }
    }, 800);

    try {
      const prep = await coreBridge.prepareLaunch(dataDir(), req);
      clearInterval(poll);

      pushLog(
        `Starte ${prep.packName} (MC ${prep.mcVersion} · ${prep.loader}) mit ${prep.javaBin}`,
        'INFO'
      );

      const child = spawn(prep.javaBin, prep.args, {
        cwd: prep.gameDir,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      const pid = child.pid ?? 0;
      activeProcesses.set(req.packId, child);
      instanceMap.set(req.packId, {
        packId: req.packId,
        packName: prep.packName,
        username: req.username || 'Steve',
        mcVersion: prep.mcVersion,
        loader: prep.loader,
        gameDir: prep.gameDir,
        pid,
        running: true,
        startedAt: Date.now()
      });
      broadcastInstances();

      const streamLines = (chunk: Buffer, isErr: boolean) => {
        const lines = chunk.toString('utf8').split(/\r?\n/);
        for (const raw of lines) {
          const trimmed = raw.trim();
          if (trimmed) pushLog(trimmed, inferLevel(trimmed, isErr));
        }
      };

      child.stdout?.on('data', (d: Buffer) => streamLines(d, false));
      child.stderr?.on('data', (d: Buffer) => streamLines(d, true));
      child.on('close', (code) => {
        activeProcesses.delete(req.packId);
        const existing = instanceMap.get(req.packId);
        if (existing) {
          instanceMap.set(req.packId, { ...existing, running: false });
          broadcastInstances();
        }
        pushLog(`Minecraft beendet (Exit-Code ${code ?? 0}).`, code && code !== 0 ? 'WARN' : 'INFO');
      });

      return {
        pid,
        mcVersion: prep.mcVersion,
        loader: prep.loader,
        gameDir: prep.gameDir,
        mainClass: prep.mainClass
      };
    } catch (err) {
      clearInterval(poll);
      const msg = err instanceof Error ? err.message : String(err);
      pushLog(`Launch fehlgeschlagen: ${msg}`, 'ERROR');
      throw err;
    }
  });

  ipcMain.handle('logs:getState', () => ({
    logs: logBuffer,
    instances: Array.from(instanceMap.values())
  }));
  ipcMain.handle('logs:openWindow', () => openLogsWindow());
  ipcMain.handle('logs:clear', () => {
    logBuffer.length = 0;
  });
  ipcMain.handle('logs:stopInstance', (_e, packId: string) => {
    const proc = activeProcesses.get(packId);
    if (proc) {
      proc.kill();
      pushLog(`Instanz "${packId}" wurde gestoppt.`, 'WARN');
      return true;
    }
    return false;
  });
  ipcMain.handle('logs:openFolder', async (_e, dirPath: string) => {
    await shell.openPath(dirPath);
  });

  ipcMain.handle('packs:getMedia', (_e, packId: string) => {
    const packDir = path.join(dataDir(), 'packs', packId);
    const shotsDir = path.join(packDir, 'screenshots');
    const screenshots: Array<{ name: string; fullPath: string; sizeKb: number; date: string; dataUrl: string }> = [];
    if (fs.existsSync(shotsDir)) {
      const files = fs
        .readdirSync(shotsDir)
        .filter((f) => /\.(png|jpg|jpeg)$/i.test(f))
        .slice(0, 24);
      for (const f of files) {
        try {
          const full = path.join(shotsDir, f);
          const stat = fs.statSync(full);
          const buf = fs.readFileSync(full);
          screenshots.push({
            name: f,
            fullPath: full,
            sizeKb: Math.round(stat.size / 1024),
            date: stat.mtime.toISOString().slice(0, 10),
            dataUrl: `data:image/${f.toLowerCase().endsWith('.png') ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`
          });
        } catch {
          // ignore
        }
      }
    }

    let latestLog = '';
    const logFile = path.join(packDir, 'logs', 'latest.log');
    if (fs.existsSync(logFile)) {
      try {
        latestLog = fs.readFileSync(logFile, 'utf8').slice(-40000);
      } catch {
        // ignore
      }
    }
    return { packDir, screenshots, latestLog };
  });

  ipcMain.handle(
    'packs:addModBuffer',
    (_e, packId: string, fileName: string, base64Data: string) => {
      const pDir = path.join(dataDir(), 'packs', packId);
      const modsDir = path.join(pDir, 'mods');
      fs.mkdirSync(modsDir, { recursive: true });
      const cleanName = path.basename(fileName);
      const buf = Buffer.from(base64Data, 'base64');
      fs.writeFileSync(path.join(modsDir, cleanName), buf);

      const manifestPath = path.join(pDir, 'coconut-pack.json');
      if (fs.existsSync(manifestPath)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
            mods?: Array<{ id: string; name: string; file_name: string; enabled: boolean }>;
            updated_at?: string;
          };
          if (!Array.isArray(manifest.mods)) manifest.mods = [];
          if (!manifest.mods.some((m) => m.file_name === cleanName)) {
            manifest.mods.push({
              id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              name: cleanName.replace(/\.jar$/i, ''),
              file_name: cleanName,
              enabled: true
            });
          }
          manifest.updated_at = new Date().toISOString();
          fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
        } catch {
          // ignore
        }
      }
      return true;
    }
  );

  ipcMain.handle('privacy:setDiagnostics', (_e, enabled: boolean) => {
    setDiagnosticsEnabled(Boolean(enabled));
    return true;
  });

  ipcMain.handle('analytics:track', async (_e, payload: Record<string, unknown>) => {
    try {
      await fetch('https://cloud.umami.is/api/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        body: JSON.stringify({ type: 'event', payload })
      });
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('updater:check', () => checkForUpdates());
  ipcMain.handle('updater:download', () => downloadUpdate());
  ipcMain.handle('updater:install', () => installUpdateAndRestart());

  // ── Skin Library (CoconutClient/skins.json + skins/*.png) ─────────────────
  interface SkinMeta {
    id: string;
    name: string;
    variant: 'classic' | 'slim';
    fileName: string;
    isActive: boolean;
    createdAt: number;
  }

  const skinsDir = () => path.join(dataDir(), 'skins');
  const skinsMetaPath = () => path.join(dataDir(), 'skins.json');

  const readSkinsMeta = (): SkinMeta[] => {
    try {
      if (fs.existsSync(skinsMetaPath())) {
        const parsed = JSON.parse(fs.readFileSync(skinsMetaPath(), 'utf8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  };

  const writeSkinsMeta = (list: SkinMeta[]) => {
    fs.mkdirSync(skinsDir(), { recursive: true });
    fs.writeFileSync(skinsMetaPath(), JSON.stringify(list, null, 2), 'utf8');
  };

  const hydrateSkins = (list: SkinMeta[]) =>
    list
      .filter((s) => fs.existsSync(path.join(skinsDir(), s.fileName)))
      .map((s) => {
        const buf = fs.readFileSync(path.join(skinsDir(), s.fileName));
        return {
          ...s,
          dataUrl: `data:image/png;base64,${buf.toString('base64')}`
        };
      });

  const saveSkinBuffer = (name: string, buf: Buffer, variant: 'classic' | 'slim' = 'classic') => {
    fs.mkdirSync(skinsDir(), { recursive: true });
    const id = `skin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const fileName = `${id}.png`;
    fs.writeFileSync(path.join(skinsDir(), fileName), buf);
    const list = readSkinsMeta();
    list.unshift({
      id,
      name: name.replace(/\.png$/i, '').slice(0, 32) || id,
      variant,
      fileName,
      isActive: list.length === 0,
      createdAt: Date.now()
    });
    writeSkinsMeta(list);
    if (list.length === 1) {
      fs.writeFileSync(path.join(dataDir(), 'active_skin.png'), buf);
    }
    return hydrateSkins(list);
  };

  ipcMain.handle('skins:list', () => hydrateSkins(readSkinsMeta()));

  ipcMain.handle('skins:importFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Minecraft Skin (.png) auswählen',
      filters: [{ name: 'PNG Skin', extensions: ['png'] }],
      properties: ['openFile', 'multiSelections']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    let updated = hydrateSkins(readSkinsMeta());
    for (const filePath of res.filePaths) {
      const buf = fs.readFileSync(filePath);
      updated = saveSkinBuffer(path.basename(filePath, '.png'), buf);
    }
    return updated;
  });

  ipcMain.handle(
    'skins:importDataUrl',
    (_e, name: string, dataUrl: string, variant: 'classic' | 'slim' = 'classic') => {
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const buf = Buffer.from(base64, 'base64');
      return saveSkinBuffer(name, buf, variant);
    }
  );

  ipcMain.handle('skins:importUsername', async (_e, username: string) => {
    const clean = username.trim();
    if (!clean) throw new Error('Username darf nicht leer sein');
    const resp = await fetch(`https://mc-heads.net/skin/${encodeURIComponent(clean)}`);
    if (!resp.ok) throw new Error(`Skin für "${clean}" nicht gefunden (${resp.status})`);
    const arr = await resp.arrayBuffer();
    return saveSkinBuffer(clean, Buffer.from(arr));
  });

  ipcMain.handle('skins:apply', (_e, id: string) => {
    const list = readSkinsMeta();
    const target = list.find((s) => s.id === id);
    if (!target) return hydrateSkins(list);
    for (const s of list) s.isActive = s.id === id;
    writeSkinsMeta(list);
    const src = path.join(skinsDir(), target.fileName);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dataDir(), 'active_skin.png'));
    }
    return hydrateSkins(list);
  });

  ipcMain.handle('skins:toggleVariant', (_e, id: string) => {
    const list = readSkinsMeta();
    for (const s of list) {
      if (s.id === id) s.variant = s.variant === 'slim' ? 'classic' : 'slim';
    }
    writeSkinsMeta(list);
    return hydrateSkins(list);
  });

  ipcMain.handle('skins:delete', (_e, id: string) => {
    const list = readSkinsMeta();
    const target = list.find((s) => s.id === id);
    const next = list.filter((s) => s.id !== id);
    if (target) {
      try {
        fs.unlinkSync(path.join(skinsDir(), target.fileName));
      } catch {
        // ignore
      }
    }
    writeSkinsMeta(next);
    return hydrateSkins(next);
  });

  // ── Quick Join Servers (servers.dat + mcsrvstat.us) ───────────────────────
  const parseServersNbt = (buf: Buffer): Array<{ name: string; address: string; icon?: string }> => {
    let off = 0;
    const readU8 = () => buf.readUInt8(off++);
    const readI16 = () => {
      const v = buf.readInt16BE(off);
      off += 2;
      return v;
    };
    const readI32 = () => {
      const v = buf.readInt32BE(off);
      off += 4;
      return v;
    };
    const readStr = () => {
      const len = buf.readUInt16BE(off);
      off += 2;
      const s = buf.toString('utf8', off, off + len);
      off += len;
      return s;
    };
    const skipPayload = (tag: number) => {
      if (tag === 1) off += 1;
      else if (tag === 2) off += 2;
      else if (tag === 3 || tag === 5) off += 4;
      else if (tag === 4 || tag === 6) off += 8;
      else if (tag === 7) off += readI32();
      else if (tag === 8) readStr();
      else if (tag === 9) {
        const sub = readU8();
        const cnt = readI32();
        for (let i = 0; i < cnt; i++) skipPayload(sub);
      } else if (tag === 10) {
        while (off < buf.length) {
          const t = readU8();
          if (t === 0) break;
          readStr();
          skipPayload(t);
        }
      } else if (tag === 11) off += readI32() * 4;
      else if (tag === 12) off += readI32() * 8;
    };

    try {
      const rootTag = readU8();
      if (rootTag !== 10) return [];
      readStr();
      while (off < buf.length) {
        const tag = readU8();
        if (tag === 0) break;
        const name = readStr();
        if (tag === 9 && name === 'servers') {
          const elemTag = readU8();
          const count = readI32();
          const out: Array<{ name: string; address: string; icon?: string }> = [];
          for (let i = 0; i < count; i++) {
            if (elemTag !== 10) {
              skipPayload(elemTag);
              continue;
            }
            let srvName = '';
            let ip = '';
            let icon = '';
            while (off < buf.length) {
              const ft = readU8();
              if (ft === 0) break;
              const fn = readStr();
              if (ft === 8) {
                const val = readStr();
                if (fn === 'name') srvName = val;
                else if (fn === 'ip') ip = val;
                else if (fn === 'icon') icon = val;
              } else {
                skipPayload(ft);
              }
            }
            if (ip) {
              out.push({
                name: srvName || ip,
                address: ip,
                icon: icon ? `data:image/png;base64,${icon}` : undefined
              });
            }
          }
          return out;
        }
        skipPayload(tag);
      }
    } catch {
      // ignore malformed NBT
    }
    return [];
  };

  ipcMain.handle('servers:quickJoin', async () => {
    const candidates: string[] = [];
    const packsRoot = path.join(dataDir(), 'packs');
    if (fs.existsSync(packsRoot)) {
      for (const entry of fs.readdirSync(packsRoot)) {
        const p = path.join(packsRoot, entry, 'servers.dat');
        if (fs.existsSync(p)) candidates.push(p);
      }
    }
    const appData = process.env.APPDATA;
    if (appData) {
      const vanillaDat = path.join(appData, '.minecraft', 'servers.dat');
      if (fs.existsSync(vanillaDat)) candidates.push(vanillaDat);
    }

    const seen = new Map<string, { name: string; address: string; icon?: string }>();
    for (const file of candidates) {
      try {
        const parsed = parseServersNbt(fs.readFileSync(file));
        for (const s of parsed) {
          const key = s.address.toLowerCase();
          if (!seen.has(key)) seen.set(key, s);
        }
      } catch {
        // ignore
      }
    }

    if (seen.size === 0) {
      seen.set('gommehd.net', { name: 'GommeHD.net', address: 'gommehd.net' });
      seen.set('centralpvp.net', { name: 'centralpvp.net', address: 'centralpvp.net' });
      seen.set('hypixel.net', { name: 'Hypixel', address: 'hypixel.net' });
    }

    const list = Array.from(seen.values()).slice(0, 6);
    const results = await Promise.all(
      list.map(async (srv) => {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3500);
          const resp = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(srv.address)}`, {
            signal: ctrl.signal
          });
          clearTimeout(timer);
          if (resp.ok) {
            const json = (await resp.json()) as {
              online?: boolean;
              players?: { online?: number; max?: number };
              icon?: string;
            };
            return {
              name: srv.name,
              address: srv.address,
              online: Boolean(json.online),
              playersOnline: json.players?.online ?? 0,
              playersMax: json.players?.max ?? 0,
              icon: json.icon || srv.icon
            };
          }
        } catch {
          // ignore
        }
        return {
          name: srv.name,
          address: srv.address,
          online: false,
          playersOnline: 0,
          playersMax: 0,
          icon: srv.icon
        };
      })
    );
    return results;
  });

  startMediaPoller(dataDir());
}

function startMediaPoller(dir: string) {
  if (process.platform !== 'win32') return;
  const coverPath = path.join(dir, 'now_playing_cover.png').replace(/'/g, "''");
  const script = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
Function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$cur = $mgr.GetCurrentSession()
if ($cur) {
  $props = Await ($cur.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $cur.GetPlaybackInfo()
  $tl = $cur.GetTimelineProperties()
  $hasCover = $false
  if ($props.Thumbnail) {
    try {
      $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $asStream = ([System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStream' -and $_.GetParameters().Count -eq 1 })[0]
      $netStream = $asStream.Invoke($null, @($stream))
      $ms = [System.IO.MemoryStream]::new()
      $netStream.CopyTo($ms)
      [System.IO.File]::WriteAllBytes('${coverPath}', $ms.ToArray())
      $ms.Dispose()
      $netStream.Close()
      $hasCover = $true
    } catch {}
  }
  [PSCustomObject]@{
    app=$cur.SourceAppUserModelId
    title=$props.Title
    artist=$props.Artist
    status=$pb.PlaybackStatus.ToString()
    pos=[int]$tl.Position.TotalSeconds
    end=[int]$tl.EndTime.TotalSeconds
    hasCover=$hasCover
  } | ConvertTo-Json -Compress
} else { '{}' }
`;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  let busy = false;
  const pollOnce = () => {
    if (busy) return;
    busy = true;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true
    });
    let out = '';
    child.stdout?.on('data', (d: Buffer) => {
      out += d.toString('utf8');
    });
    child.on('close', () => {
      busy = false;
      const trimmed = out.trim();
      if (!trimmed.startsWith('{')) return;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'now_playing.json'), trimmed, 'utf8');
      } catch {
        // ignore
      }
    });
    child.on('error', () => {
      busy = false;
    });
  };
  setTimeout(pollOnce, 1200);
  setInterval(pollOnce, 3000);
}

app.whenReady().then(() => {
  wsBridge.start();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  wsBridge.stop();
  if (process.platform !== 'darwin') app.quit();
});
