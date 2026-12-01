/**
 * Bild som AI-fliken lämnar över till en ny chatt ("Granska en bild").
 * Bilden väljs direkt när man trycker (webbläsare tillåter bara filväljaren
 * vid ett tryck) och skickas hit i stället för i adressen.
 */
let draftImageUri: string | null = null;

export function setAiDraftImage(uri: string | null): void {
  draftImageUri = uri;
}

export function peekAiDraftImage(): string | null {
  return draftImageUri;
}

export function clearAiDraftImage(): void {
  draftImageUri = null;
}
