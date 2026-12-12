import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type { BridgeMessage } from '@coconut/shared-types';

export class ClientWsBridge {
  private wss: WebSocketServer | null = null;
  private readonly sessionToken: string;
  private clients = new Set<WebSocket>();

  constructor() {
    this.sessionToken = crypto.randomBytes(24).toString('hex');
  }

  getToken(): string {
    return this.sessionToken;
  }

  start(port = 29412): number {
    this.wss = new WebSocketServer({ host: '127.0.0.1', port });

    this.wss.on('connection', (ws, req) => {
      const auth = req.headers['x-coconut-token'];
      if (auth !== this.sessionToken) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      this.clients.add(ws);
      ws.on('close', () => this.clients.delete(ws));
      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as BridgeMessage;
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'ping', payload: { ok: true } }));
          }
        } catch {
          // Ignore malformed client payloads
        }
      });
    });

    return port;
  }

  broadcast(message: BridgeMessage): void {
    const serialized = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  stop(): void {
    for (const client of this.clients) {
      client.close();
    }
    this.clients.clear();
    this.wss?.close();
    this.wss = null;
  }
}
