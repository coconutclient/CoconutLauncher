import fs from 'node:fs';
import path from 'node:path';
import type { CrashReportPayload, PlayerCosmetics } from '@coconut/shared-types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const COSMETICS_PATH = path.join(DATA_DIR, 'cosmetics.json');
const CRASHES_DIR = path.join(DATA_DIR, 'crashes');

const DEFAULT_FREE_CAPES = ['coconut-emerald', 'coconut-frost'];

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(CRASHES_DIR, { recursive: true });
}

export function normalizeUuid(raw: string): string {
  return raw.trim().toLowerCase().replace(/-/g, '');
}

function readAllCosmetics(): Record<string, PlayerCosmetics> {
  ensureDirs();
  if (!fs.existsSync(COSMETICS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(COSMETICS_PATH, 'utf8')) as Record<string, PlayerCosmetics>;
  } catch {
    return {};
  }
}

function writeAllCosmetics(db: Record<string, PlayerCosmetics>): void {
  ensureDirs();
  fs.writeFileSync(COSMETICS_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function getPlayerCosmetics(rawUuid: string): PlayerCosmetics {
  const uuid = normalizeUuid(rawUuid);
  const db = readAllCosmetics();
  const existing = db[uuid];
  if (existing) return existing;
  return {
    uuid,
    activeCapeId: DEFAULT_FREE_CAPES[0],
    ownedCapes: [...DEFAULT_FREE_CAPES],
    updatedAt: Date.now()
  };
}

export function setActiveCape(rawUuid: string, activeCapeId: string | null): PlayerCosmetics {
  const uuid = normalizeUuid(rawUuid);
  const db = readAllCosmetics();
  const current = db[uuid] ?? getPlayerCosmetics(uuid);

  if (activeCapeId && !current.ownedCapes.includes(activeCapeId)) {
    throw new Error(`Cape "${activeCapeId}" is not owned by ${uuid}`);
  }

  const next: PlayerCosmetics = {
    ...current,
    activeCapeId,
    updatedAt: Date.now()
  };
  db[uuid] = next;
  writeAllCosmetics(db);
  return next;
}

export function grantCape(rawUuid: string, capeId: string): PlayerCosmetics {
  const uuid = normalizeUuid(rawUuid);
  const db = readAllCosmetics();
  const current = db[uuid] ?? getPlayerCosmetics(uuid);
  const ownedCapes = current.ownedCapes.includes(capeId)
    ? current.ownedCapes
    : [...current.ownedCapes, capeId];

  const next: PlayerCosmetics = {
    ...current,
    ownedCapes,
    activeCapeId: current.activeCapeId ?? capeId,
    updatedAt: Date.now()
  };
  db[uuid] = next;
  writeAllCosmetics(db);
  return next;
}

export function saveCrashReport(payload: CrashReportPayload): string {
  ensureDirs();
  const id = `crash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const target = path.join(CRASHES_DIR, `${id}.json`);
  fs.writeFileSync(
    target,
    JSON.stringify({ id, receivedAt: new Date().toISOString(), ...payload }, null, 2),
    'utf8'
  );
  return id;
}
