export type ModLoader = 'fabric' | 'vanilla' | 'quilt' | 'neoforge' | 'forge';

export type ProjectType = 'mod' | 'modpack' | 'resourcepack' | 'shader';

export type ReleaseChannel = 'stable' | 'beta';

export interface AccountInfo {
  uuid: string;
  username: string;
  accountType: 'microsoft' | 'offline';
  skinUrl?: string;
  active: boolean;
}

export interface InstalledMod {
  id: string;
  name: string;
  fileName: string;
  enabled: boolean;
  modrinthProjectId?: string;
  modrinthVersionId?: string;
  versionNumber?: string;
  iconUrl?: string;
}

export interface CoconutPack {
  id: string;
  name: string;
  description?: string;
  mcVersion: string;
  loader: ModLoader;
  loaderVersion: string;
  ramMb: number;
  jvmArgs: string[];
  iconPath?: string;
  createdAt: string;
  updatedAt: string;
  mods: InstalledMod[];
}

export interface CreatePackInput {
  name: string;
  description?: string;
  mcVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  ramMb?: number;
}

export interface ModrinthSearchParams {
  query: string;
  projectType?: ProjectType;
  mcVersion?: string;
  loader?: ModLoader;
  limit?: number;
  offset?: number;
}

export interface ModrinthProjectHit {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  downloads: number;
  iconUrl?: string;
  projectType: ProjectType;
  categories: string[];
  versions: string[];
}

export interface ModrinthSearchResult {
  hits: ModrinthProjectHit[];
  totalHits: number;
  offset: number;
  limit: number;
}

export interface QuickJoinServer {
  id: string;
  name: string;
  address: string;
  online: boolean;
  playersOnline: number;
  playersMax: number;
  pingMs: number;
  motd?: string;
  faviconBase64?: string;
}

export interface LauncherSettings {
  language: 'de' | 'en';
  releaseChannel: ReleaseChannel;
  maxConcurrentDownloads: number;
  defaultRamMb: number;
  javaPath?: string;
  dataDir: string;
  closeOnLaunch: boolean;
}

export interface DownloadProgressEvent {
  taskId: string;
  label: string;
  completedFiles: number;
  totalFiles: number;
  bytesDownloaded: number;
  bytesTotal: number;
  percentage: number;
}

export interface GameLogEvent {
  packId: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';
  line: string;
  timestamp: string;
}

export interface BridgeMessage {
  type: 'auth_sync' | 'pack_info' | 'module_toggle' | 'status_update' | 'ping';
  payload: Record<string, unknown>;
}

export interface CoconutError {
  code: string;
  message: string;
  details?: string;
}

export interface LaunchPackRequest {
  packId: string;
  username: string;
  uuid?: string;
  accessToken?: string;
  bundledModPath?: string;
}

export interface DeviceCodeResponse {
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface AccountSummary {
  id: string;
  username: string;
  uuid: string;
  accountType: 'microsoft' | 'offline' | string;
  isActive: boolean;
}

export interface PollAuthResult {
  status: 'pending' | 'ok' | 'error' | string;
  error?: string;
  account?: AccountSummary;
}

export interface LaunchPackResult {
  pid: number;
  mcVersion: string;
  loader: string;
  gameDir: string;
  mainClass: string;
}

export interface FeaturedServerManifest {
  id: string;
  name: string;
  address: string;
  mcVersion: string;
  motd: string;
}

export interface ModPresetManifest {
  id: string;
  name: string;
  description: string;
  projectIds: string[];
}

export interface ClientManifest {
  schemaVersion: number;
  launcherVersion: string;
  minLauncherVersion: string;
  clientMod: {
    mcVersion: string;
    loader: ModLoader;
    version: string;
    downloadUrl: string;
    sha256?: string;
  };
  featuredServers: FeaturedServerManifest[];
  presets: ModPresetManifest[];
  announcement?: {
    id: string;
    title: string;
    message: string;
    url?: string;
  };
}

export interface PlayerCosmetics {
  uuid: string;
  activeCapeId: string | null;
  ownedCapes: string[];
  updatedAt: number;
}

export interface CrashReportPayload {
  launcherVersion: string;
  mcVersion: string;
  os: string;
  summary: string;
  logTail: string;
}
