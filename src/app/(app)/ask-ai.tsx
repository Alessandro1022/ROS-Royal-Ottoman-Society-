import { Redirect, useLocalSearchParams } from 'expo-router';

/** Gamla adressen till Ask AI: öppnar en ny chatt i AI-fliken. */
export default function AskAiRedirect() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  return <Redirect href={{ pathname: '/ai/[id]', params: typeof q === 'string' && q ? { id: 'new', q } : { id: 'new' } }} />;
}
