import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { publicAvatarUrl } from '@/lib/media';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets } from '@/theme';
import { colorFor, initials } from '@/utils/text';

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

/** Profil- eller gruppbild med initialer som reserv och tunn guldring. */
export const Avatar = memo(function Avatar({ path, name, id, size = 48, ring = false, group = false, online = false }: AvatarProps) {
  const { colors } = useTheme();
  const uri = publicAvatarUrl(path);
  const background = colorFor(id ?? name ?? '', colors.senderColors);
  const ringWidth = ring ? Math.max(1.5, size / 28) : 0;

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
            borderColor: colors.gold,
            backgroundColor: uri ? colors.surfaceAlt : background,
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
        ) : group && !name ? (
          <Ionicons name="people" size={size * 0.45} color="#FFF7E8" />
        ) : (
          <AppText
            style={{ fontFamily: fontAssets.display, fontSize: size * 0.42, lineHeight: size * 0.5 }}
            color="#FFF7E8"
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
