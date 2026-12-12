import crypto from 'node:crypto';
import { grantCape } from './store';

/**
 * Maps Tebex package IDs (configured in your Tebex store) to Coconut cape/cosmetic IDs.
 * Add your real Tebex package IDs here once you connect your Tebex store.
 */
const TEBEX_PACKAGE_TO_CAPE: Record<string, string> = {
  'coconut-cape-obsidian': 'coconut-obsidian',
  'coconut-cape-aurora': 'coconut-aurora',
  'coconut-cape-winter': 'coconut-winter'
};

export interface TebexWebhookResult {
  statusCode: number;
  body: Record<string, unknown>;
}

/**
 * Verifies Tebex X-Signature (HMAC-SHA256 of SHA256(rawBody) or rawBody depending on webhook version).
 */
export function verifyTebexSignature(rawBody: string, signatureHeader: string | undefined, secret: string): boolean {
  if (!secret) return true; // Allow local testing when TEBEX_WEBHOOK_SECRET is not set
  if (!signatureHeader) return false;

  const bodyHash = crypto.createHash('sha256').update(rawBody).digest('hex');
  const expected = crypto.createHmac('sha256', secret).update(bodyHash).digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(signatureHeader, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

export function handleTebexWebhook(
  rawBody: string,
  signatureHeader: string | undefined,
  secret = process.env.TEBEX_WEBHOOK_SECRET ?? ''
): TebexWebhookResult {
  if (!verifyTebexSignature(rawBody, signatureHeader, secret)) {
    return { statusCode: 403, body: { error: 'Invalid Tebex webhook signature' } };
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return { statusCode: 400, body: { error: 'Invalid JSON payload' } };
  }

  // Tebex validation handshake
  if (event.type === 'validation.webhook') {
    return { statusCode: 200, body: { id: event.id } };
  }

  if (event.type === 'payment.completed') {
    const subject = (event.subject ?? {}) as Record<string, unknown>;
    const customer = (subject.customer ?? {}) as Record<string, unknown>;
    const usernameObj = (customer.username ?? {}) as Record<string, unknown>;
    const playerUuid = typeof usernameObj.id === 'string' ? usernameObj.id : '';
    const products = Array.isArray(subject.products) ? (subject.products as Array<Record<string, unknown>>) : [];

    if (!playerUuid) {
      return { statusCode: 400, body: { error: 'Missing Minecraft player UUID in Tebex payload' } };
    }

    const granted: string[] = [];
    for (const product of products) {
      const pkgKey = String(product.custom ?? product.id ?? '');
      const capeId = TEBEX_PACKAGE_TO_CAPE[pkgKey];
      if (capeId) {
        grantCape(playerUuid, capeId);
        granted.push(capeId);
      }
    }

    return { statusCode: 200, body: { ok: true, uuid: playerUuid, granted } };
  }

  return { statusCode: 200, body: { ok: true, ignored: event.type ?? 'unknown' } };
}
