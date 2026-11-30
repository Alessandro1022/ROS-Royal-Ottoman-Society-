// Skickar notiser via Expo Push API i omgångar om 100 och returnerar
// de tokens som Expo rapporterar som ogiltiga (avinstallerad app m.m.).

export interface ExpoPushMessage {
  to: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  channelId?: string;
  priority?: 'default' | 'normal' | 'high';
  badge?: number;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100;

export async function sendExpoPush(messages: ExpoPushMessage[]): Promise<{ sent: number; invalidTokens: string[] }> {
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const invalidTokens: string[] = [];
  let sent = 0;

  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(batch),
    });

    if (!res.ok) {
      console.error('Expo push misslyckades', res.status, await res.text());
      continue;
    }

    const json = (await res.json()) as { data?: ExpoTicket[] };
    (json.data ?? []).forEach((ticket, index) => {
      if (ticket.status === 'ok') {
        sent++;
      } else if (ticket.details?.error === 'DeviceNotRegistered') {
        invalidTokens.push(batch[index].to);
      } else {
        console.warn('Expo push-fel', ticket.message);
      }
    });
  }

  return { sent, invalidTokens };
}
