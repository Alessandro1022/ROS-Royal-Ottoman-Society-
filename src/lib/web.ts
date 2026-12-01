import { useLayoutEffect, type RefObject } from 'react';
import { Platform, type TextInputKeyPressEvent } from 'react-native';

/** Animated kan bara använda den inbyggda drivern i mobilen; webben kör i JS. */
export const NATIVE_DRIVER = Platform.OS !== 'web';

interface ContextMenuEvent {
  preventDefault: () => void;
  stopPropagation?: () => void;
}

/**
 * Högerklick i webbläsaren öppnar samma meny som ett långt tryck i mobilen.
 * Sprid resultatet på en Pressable; i mobilen blir det ett tomt objekt.
 */
export function contextMenuProps(onOpen: () => void): object {
  if (Platform.OS !== 'web') return {};
  return {
    onContextMenu: (event: ContextMenuEvent) => {
      event.preventDefault();
      event.stopPropagation?.();
      onOpen();
    },
  };
}

/** Webbläsarens tangenthändelse har fler fält än React Natives typ. */
type WebKeyData = { key: string; shiftKey?: boolean; isComposing?: boolean };

/**
 * I webbläsaren skickar Enter och Shift+Enter ger en ny rad, som i andra
 * chattappar. Ge resultatet till onKeyPress på ett flerradigt TextInput.
 */
export function enterToSubmit(onSubmit: () => void): ((event: TextInputKeyPressEvent) => void) | undefined {
  if (Platform.OS !== 'web') return undefined;
  return (event) => {
    const { key, shiftKey, isComposing } = event.nativeEvent as unknown as WebKeyData;
    // isComposing: användaren skriver t.ex. med ett asiatiskt tangentbord.
    if (key !== 'Enter' || shiftKey || isComposing) return;
    event.preventDefault();
    onSubmit();
  };
}

/** Flerradiga fält börjar på en rad i webbläsaren (annars visar <textarea> två). */
export const WEB_SINGLE_ROW = Platform.OS === 'web' ? 1 : undefined;

/**
 * På webben är flerradiga fält <textarea>: låt fältet växa med texten upp
 * till maxHeight och krympa igen när det töms, som i WhatsApp. I mobilen
 * sköter React Native det själv.
 */
export function useAutoGrow(ref: RefObject<unknown>, value: string, maxHeight: number, enabled = true): void {
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return;
    const node = ref.current as HTMLTextAreaElement | null;
    if (!node?.style) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, maxHeight)}px`;
  }, [ref, value, maxHeight, enabled]);
}
