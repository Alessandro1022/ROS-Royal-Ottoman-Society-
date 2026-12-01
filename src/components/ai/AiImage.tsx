import { Image } from 'expo-image';
import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useSignedUrl } from '@/hooks/useSignedUrl';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius } from '@/theme';

interface AiImageProps {
  /** Sökväg i ai-media (privat, visas med en tidsbegränsad länk). */
  path: string | null;
  /** Lokal bild medan den skickas, eller som man precis skickat. */
  localUri?: string | null;
  onOpen: () => void;
}

/** Bilden som medlemmen skickade till AI:n, i pratbubblan. */
export const AiImage = memo(function AiImage({ path, localUri = null, onOpen }: AiImageProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const signed = useSignedUrl(BUCKETS.aiMedia, localUri ? null : path);
  const uri = localUri ?? signed.data;

  return (
    <Pressable onPress={onOpen} accessibilityRole="imagebutton" accessibilityLabel={t('a11y.photo')}>
      {uri ? (
        <Image
          source={{ uri, cacheKey: path ? `${BUCKETS.aiMedia}/${path}` : undefined }}
          style={styles.photo}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.photo, styles.loading, { backgroundColor: colors.surfaceAlt }]}>
          <ActivityIndicator color={colors.textSubtle} />
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  photo: {
    width: 220,
    height: 165,
    borderRadius: radius.md,
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
