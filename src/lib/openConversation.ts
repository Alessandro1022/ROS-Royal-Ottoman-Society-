import { setActiveConversation } from './notifications';

// Vilket samtal användaren tittar på just nu. Används för att inte räkna
// olästa eller visa notiser för det öppna samtalet.
let openConversationId: string | null = null;

export function setOpenConversation(id: string | null) {
  openConversationId = id;
  setActiveConversation(id);
}

export function getOpenConversation(): string | null {
  return openConversationId;
}
