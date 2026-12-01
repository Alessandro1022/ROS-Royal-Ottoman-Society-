import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { publicAvatarUrl } from '@/lib/media';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets } from '@/theme';
import { initials } from '@/utils/text';

import { AppText } from './AppText';

interface AvatarProps {
  path?: string | null;
  name?: string | null;
  id?: string | null;
  size?: number;
  ring?: boolean;
  group?: boolean;
  online?: boolean;
}

// Flaggor (två "regional indicator"-tecken) var som helst i namnet, eller en
// emoji först i namnet, t.ex. "SWE 🇸🇪 - Royal Ottoman Society" eller "📣 Nyheter".
const FLAG = /(?:\uD83C[\uDDE6-\uDDFF]){2}/;
const LEADING_EMOJI = /^(?:[\u2600-\u27BF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDEFF]|\uD83E[\uDD00-\uDEFF])\uFE0F?/;

/** Emoji att visa som gruppbild när gruppen saknar egen bild. */
export function groupEmoji(name?: string | null): string | null {
  if (!name) return null;
  return name.match(FLAG)?.[0] ?? name.trim().match(LEADING_EMOJI)?.[0] ?? null;
}

function hashIndex(value: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(hash) % length;
}

/** Profil- eller gruppbild. Utan bild: initialer på en mjuk färg, eller landets flagga för grupper. */
export const Avatar = memo(function Avatar({ path, name, id, size = 48, ring = false, group = false, online = false }: AvatarProps) {
  const { colors } = useTheme();
  const uri = publicAvatarUrl(path);
  const tone = hashIndex(id ?? name ?? '', colors.avatarBackgrounds.length);
  const background = colors.avatarBackgrounds[tone];
  const foreground = colors.avatarText[tone];
  const emoji = group && !uri ? groupEmoji(name) : null;
  const ringWidth = ring ? Math.max(2, size / 32) : 0;

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: ringWidth,
            borderColor: colors.surface,
            backgroundColor: uri ? colors.surfaceAlt : emoji ? colors.surfaceAlt : background,
          },
        ]}
      >
        {uri ? (
          <Image
            source={{ uri, cacheKey: path ?? undefined }}
            style={{ width: size - ringWidth * 2, height: size - ringWidth * 2, borderRadius: size / 2 }}
            contentFit="cover"
            transition={150}
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        ) : emoji ? (
          <AppText style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }} allowFontScaling={false}>
            {emoji}
          </AppText>
        ) : group && !name ? (
          <Ionicons name="people" size={size * 0.45} color={foreground} />
        ) : (
          <AppText
            style={{ fontFamily: fontAssets.bodySemiBold, fontSize: size * 0.38, lineHeight: size * 0.48 }}
            color={foreground}
            allowFontScaling={false}
          >
            {group ? initials(name).slice(0, 1) : initials(name)}
          </AppText>
        )}
      </View>
      {online ? (
        <View
          style={[
            styles.dot,
            {
              width: size * 0.28,
              height: size * 0.28,
              borderRadius: size * 0.14,
              backgroundColor: colors.success,
              borderColor: colors.surface,
            },
          ]}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderWidth: 2,
  },
});
