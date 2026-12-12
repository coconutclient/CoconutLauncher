import { loadConsent } from '../components/ConsentModal';

const UMAMI_ENDPOINT = 'https://cloud.umami.is/api/send';
const UMAMI_WEBSITE_ID = 'f2f5ab66-d51b-4cfd-9721-1a2d61dbe15d';
const UMAMI_HOSTNAME = 'coconutclient.dev';

/**
 * Sends a strictly anonymous, cookieless event to Umami Cloud only when the user
 * has explicitly enabled optional diagnostics in ConsentModal/Settings.
 * Never includes usernames, UUIDs, file paths, or IPs.
 */
export async function trackUmamiEvent(
  eventName?: string,
  urlPath = '/launcher',
  data?: Record<string, string | number | boolean>
): Promise<void> {
  const consent = loadConsent();
  if (!consent?.diagnostics) return;

  const payload = {
    hostname: UMAMI_HOSTNAME,
    language: navigator.language || 'de',
    screen: `${window.screen.width}x${window.screen.height}`,
    title: 'Coconut Client',
    url: urlPath,
    website: UMAMI_WEBSITE_ID,
    ...(eventName ? { name: eventName } : {}),
    ...(data ? { data } : {})
  };

  try {
    if (window.coconut?.analytics?.track) {
      await window.coconut.analytics.track(payload);
      return;
    }
    await fetch(UMAMI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        type: 'event',
        payload
      })
    });
  } catch {
    // Offline or blocked — ignore silently
  }
}
