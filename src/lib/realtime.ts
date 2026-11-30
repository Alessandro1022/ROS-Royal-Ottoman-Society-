// Broadcast-meddelanden kommer i formen { type, event, payload }.
// Databasens broadcast_changes lägger raden i payload.record, medan
// realtime.send och klientsända händelser lägger datat direkt i payload.

interface BroadcastEnvelope {
  payload?: unknown;
}

export function extractPayload<T>(message: unknown): T | null {
  if (!message || typeof message !== 'object') return null;
  const payload = (message as BroadcastEnvelope).payload;
  if (!payload || typeof payload !== 'object') return null;
  return payload as T;
}

export function extractRecord<T>(message: unknown): T | null {
  const payload = extractPayload<{ record?: T } & Record<string, unknown>>(message);
  if (!payload) return null;
  if (payload.record && typeof payload.record === 'object') return payload.record as T;
  return null;
}
