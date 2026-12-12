import fs from 'node:fs';
import path from 'node:path';
import type {
  AccountSummary,
  CreatePackInput,
  DeviceCodeResponse,
  LaunchPackRequest,
  LaunchPackResult,
  ModrinthSearchParams,
  ModrinthSearchResult,
  CoconutPack,
  PollAuthResult,
  QuickJoinServer
} from '@coconut/shared-types';

interface NativeCore {
  getDefaultDataDir(): string;
  detectJava(): Array<{ path: string; version: string; majorVersion: number }>;
  searchModrinth(
    query: string,
    projectType?: string,
    mcVersion?: string,
    loader?: string,
    limit?: number,
    offset?: number
  ): Promise<{
    hits: Array<{
      projectId: string;
      slug: string;
      title: string;
      description: string;
      author: string;
      downloads: number;
      iconUrl?: string;
      projectType: string;
      categories: string[];
      versions: string[];
    }>;
    totalHits: number;
    offset: number;
    limit: number;
  }>;
  createPack(
    dataDir: string,
    req: {
      name: string;
      description?: string;
      mcVersion: string;
      loader: string;
      loaderVersion?: string;
      ramMb?: number;
    }
  ): NativePack;
  listPacks(dataDir: string): NativePack[];
  deletePack(dataDir: string, packId: string): void;
  togglePackMod(dataDir: string, packId: string, modId: string, enabled: boolean): NativePack;
  installModrinthMod(dataDir: string, packId: string, projectId: string, title: string): Promise<NativePack>;
  exportMrpack(dataDir: string, packId: string, outputPath: string): void;
  importMrpack(dataDir: string, mrpackPath: string): NativePack;
  pingServer(address: string): Promise<{
    address: string;
    online: boolean;
    playersOnline: number;
    playersMax: number;
    pingMs: number;
    motd?: string;
    faviconBase64?: string;
  }>;
  storeAccountSecret(accountId: string, secret: string): void;
  getAccountSecret(accountId: string): string | null;
  deleteAccountSecret(accountId: string): void;
  startMicrosoftLogin(): Promise<DeviceCodeResponse>;
  pollMicrosoftLogin(dataDir: string, deviceCode: string): Promise<PollAuthResult>;
  finishMicrosoftAuthCode(dataDir: string, code: string): Promise<AccountSummary>;
  listAccounts(dataDir: string): AccountSummary[];
  setActiveAccount(dataDir: string, accountId: string): AccountSummary[];
  logoutAccount(dataDir: string, accountId: string): AccountSummary[];
  addOfflineAccount(dataDir: string, username: string): AccountSummary;
  launchPack(dataDir: string, req: LaunchPackRequest): Promise<LaunchPackResult>;
  prepareLaunch(dataDir: string, req: LaunchPackRequest): Promise<{
    javaBin: string;
    args: string[];
    gameDir: string;
    mcVersion: string;
    loader: string;
    mainClass: string;
    packName: string;
  }>;
}

interface NativePack {
  id: string;
  name: string;
  description?: string;
  mcVersion: string;
  loader: string;
  loaderVersion: string;
  ramMb: number;
  jvmArgs: string[];
  createdAt: string;
  updatedAt: string;
  mods: Array<{
    id: string;
    name: string;
    fileName: string;
    enabled: boolean;
    modrinthProjectId?: string;
    modrinthVersionId?: string;
    versionNumber?: string;
  }>;
}

let cachedCore: NativeCore | null = null;

function loadNativeCore(): NativeCore {
  if (cachedCore) return cachedCore;
  // Resolves compiled napi-rs addon from workspace crate
  const corePath = path.resolve(__dirname, '../../../crates/coconut-core');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  cachedCore = require(corePath) as NativeCore;
  return cachedCore;
}

function mapPack(p: NativePack): CoconutPack {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    mcVersion: p.mcVersion,
    loader: p.loader as CoconutPack['loader'],
    loaderVersion: p.loaderVersion,
    ramMb: p.ramMb,
    jvmArgs: p.jvmArgs,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    mods: p.mods
  };
}

export const coreBridge = {
  getDefaultDataDir(): string {
    return loadNativeCore().getDefaultDataDir();
  },

  detectJava() {
    return loadNativeCore().detectJava();
  },

  async searchModrinth(params: ModrinthSearchParams): Promise<ModrinthSearchResult> {
    const res = await loadNativeCore().searchModrinth(
      params.query,
      params.projectType,
      params.mcVersion,
      params.loader,
      params.limit,
      params.offset
    );
    return {
      hits: res.hits.map((h) => ({
        ...h,
        projectType: h.projectType as ModrinthSearchResult['hits'][number]['projectType']
      })),
      totalHits: res.totalHits,
      offset: res.offset,
      limit: res.limit
    };
  },

  createPack(dataDir: string, input: CreatePackInput): CoconutPack {
    return mapPack(loadNativeCore().createPack(dataDir, input));
  },

  listPacks(dataDir: string): CoconutPack[] {
    return loadNativeCore().listPacks(dataDir).map(mapPack);
  },

  deletePack(dataDir: string, packId: string): void {
    loadNativeCore().deletePack(dataDir, packId);
  },

  togglePackMod(dataDir: string, packId: string, modId: string, enabled: boolean): CoconutPack {
    return mapPack(loadNativeCore().togglePackMod(dataDir, packId, modId, enabled));
  },

  async installModrinthMod(dataDir: string, packId: string, projectId: string, title: string): Promise<CoconutPack> {
    return mapPack(await loadNativeCore().installModrinthMod(dataDir, packId, projectId, title));
  },

  exportMrpack(dataDir: string, packId: string, outputPath: string): void {
    loadNativeCore().exportMrpack(dataDir, packId, outputPath);
  },

  importMrpack(dataDir: string, mrpackPath: string): CoconutPack {
    return mapPack(loadNativeCore().importMrpack(dataDir, mrpackPath));
  },

  async pingServer(server: Pick<QuickJoinServer, 'id' | 'name' | 'address'>): Promise<QuickJoinServer> {
    const res = await loadNativeCore().pingServer(server.address);
    return {
      id: server.id,
      name: server.name,
      address: server.address,
      online: res.online,
      playersOnline: res.playersOnline,
      playersMax: res.playersMax,
      pingMs: res.pingMs,
      motd: res.motd,
      faviconBase64: res.faviconBase64
    };
  },

  storeSecret(accountId: string, secret: string): void {
    loadNativeCore().storeAccountSecret(accountId, secret);
  },

  getSecret(accountId: string): string | null {
    return loadNativeCore().getAccountSecret(accountId);
  },

  async startMicrosoftLogin() {
    return loadNativeCore().startMicrosoftLogin();
  },

  async finishMicrosoftAuthCode(dataDir: string, code: string): Promise<AccountSummary> {
    return loadNativeCore().finishMicrosoftAuthCode(dataDir, code);
  },

  async pollMicrosoftLogin(dataDir: string, deviceCode: string) {
    return loadNativeCore().pollMicrosoftLogin(dataDir, deviceCode);
  },

  listAccounts(dataDir: string) {
    return loadNativeCore().listAccounts(dataDir);
  },

  setActiveAccount(dataDir: string, accountId: string) {
    return loadNativeCore().setActiveAccount(dataDir, accountId);
  },

  logoutAccount(dataDir: string, accountId: string) {
    return loadNativeCore().logoutAccount(dataDir, accountId);
  },

  addOfflineAccount(dataDir: string, username: string) {
    return loadNativeCore().addOfflineAccount(dataDir, username);
  },

  async launchPack(dataDir: string, req: LaunchPackRequest): Promise<LaunchPackResult> {
    const modCandidates = [
      path.resolve(process.cwd(), '../client-mod/build/libs/coconut-client-mod-0.1.0.jar'),
      path.resolve(__dirname, '../../../client-mod/build/libs/coconut-client-mod-0.1.0.jar'),
      path.join(process.resourcesPath ?? '', 'coconut-client-mod-0.1.0.jar')
    ];
    const bundledModPath = req.bundledModPath ?? modCandidates.find((p) => fs.existsSync(p));
    return loadNativeCore().launchPack(dataDir, { ...req, bundledModPath });
  },

  async prepareLaunch(dataDir: string, req: LaunchPackRequest) {
    const modCandidates = [
      path.resolve(process.cwd(), '../client-mod/build/libs/coconut-client-mod-0.1.0.jar'),
      path.resolve(__dirname, '../../../client-mod/build/libs/coconut-client-mod-0.1.0.jar'),
      path.join(process.resourcesPath ?? '', 'coconut-client-mod-0.1.0.jar')
    ];
    const bundledModPath = req.bundledModPath ?? modCandidates.find((p) => fs.existsSync(p));
    return loadNativeCore().prepareLaunch(dataDir, { ...req, bundledModPath });
  }
};
