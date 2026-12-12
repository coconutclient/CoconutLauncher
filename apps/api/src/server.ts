import http from 'node:http';
import type { ClientManifest, CrashReportPayload } from '@coconut/shared-types';
import { getPlayerCosmetics, saveCrashReport, setActiveCape } from './store';
import { handleTebexWebhook } from './tebex';

const PORT = Number(process.env.PORT ?? 4780);
const HOST = process.env.HOST ?? '0.0.0.0';
const START_TIME = Date.now();

const CLIENT_MANIFEST: ClientManifest = {
  schemaVersion: 1,
  launcherVersion: '0.1.0',
  minLauncherVersion: '0.1.0',
  clientMod: {
    mcVersion: '1.21.11',
    loader: 'fabric',
    version: '0.1.0',
    downloadUrl:
      'https://github.com/coconut-client/coconut-client/releases/latest/download/coconut-client-1.21.11.jar'
  },
  featuredServers: [
    {
      id: 'cavefight',
      name: 'CaveFight',
      address: 'cavefight.de',
      mcVersion: '1.21.11',
      motd: 'PvP & Practice'
    }
  ],
  presets: [
    {
      id: 'fps-boost',
      name: 'FPS Boost',
      description: 'Sodium, Lithium, FerriteCore & Entity Culling für maximale FPS.',
      projectIds: ['AANobbMI', 'gvQqBUqZ', 'uXXizFIs', 'NNAgCjsB']
    },
    {
      id: 'winter-cozy',
      name: 'Cozy Winter + Shaders',
      description: 'Iris Shaders & Sodium für stimmungsvolle Winter-Welten.',
      projectIds: ['AANobbMI', 'YL57xq9U']
    }
  ]
};

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Signature'
  });
  res.end(payload);
}

function readBody(req: http.IncomingMessage, maxBytes = 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'coconut-api',
        version: '0.1.0',
        uptimeSec: Math.floor((Date.now() - START_TIME) / 1000)
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/v1/manifest') {
      sendJson(res, 200, CLIENT_MANIFEST);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/v1/cosmetics/batch') {
      const uuidsParam = url.searchParams.get('uuids') ?? '';
      const uuids = uuidsParam
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean)
        .slice(0, 64);
      const result: Record<string, string | null> = {};
      for (const uuid of uuids) {
        const c = getPlayerCosmetics(uuid);
        result[c.uuid] = c.activeCapeId;
      }
      sendJson(res, 200, { capes: result });
      return;
    }

    const cosmeticsMatch = /^\/api\/v1\/cosmetics\/([a-fA-F0-9-]{32,36})$/.exec(pathname);
    if (cosmeticsMatch) {
      const uuid = cosmeticsMatch[1];
      if (req.method === 'GET') {
        sendJson(res, 200, getPlayerCosmetics(uuid));
        return;
      }
      if (req.method === 'PUT') {
        const raw = await readBody(req);
        const body = JSON.parse(raw) as { activeCapeId?: string | null };
        const updated = setActiveCape(uuid, body.activeCapeId ?? null);
        sendJson(res, 200, updated);
        return;
      }
    }

    if (req.method === 'POST' && pathname === '/api/v1/webhooks/tebex') {
      const raw = await readBody(req);
      const sig = typeof req.headers['x-signature'] === 'string' ? req.headers['x-signature'] : undefined;
      const result = handleTebexWebhook(raw, sig);
      sendJson(res, result.statusCode, result.body);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/v1/crash-reports') {
      const raw = await readBody(req);
      const payload = JSON.parse(raw) as CrashReportPayload;
      if (!payload.summary || !payload.launcherVersion) {
        sendJson(res, 400, { error: 'Missing required crash report fields' });
        return;
      }
      const id = saveCrashReport(payload);
      sendJson(res, 201, { ok: true, id });
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error'
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[coconut-api] listening on http://${HOST}:${PORT}`);
});
