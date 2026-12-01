import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useSignedUrl } from '@/hooks/useSignedUrl';
import { BUCKETS, type Bucket } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';

interface ChatImageProps {
  path: string | null;
  localUri?: string;
  width: number | null;
  height: number | null;
  maxWidth: number;
  bucket?: Bucket;
  radius?: number;
  onPress?: () => void;
  onLongPress?: () => void;
}

/** Bild i chatten eller flödet – visar lokal bild direkt, annars signerad länk. */
export function ChatImage({
  path,
  localUri,
  width,
  height,
  maxWidth,
  bucket = BUCKETS.chatMedia,
  radius = 14,
  onPress,
  onLongPress,
}: ChatImageProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const signed = useSignedUrl(bucket, localUri ? null : path);

  const ratio = width && height ? width / height : 4 / 3;
  const displayWidth = maxWidth;
  const displayHeight = Math.min(Math.max(displayWidth / ratio, 120), maxWidth * 1.35);

  const uri = localUri ?? signed.data;

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={300} accessibilityRole="imagebutton" accessibilityLabel={t('a11y.photo')}>
      <View style={[styles.frame, { width: displayWidth, height: displayHeight, borderRadius: radius, backgroundColor: colors.skeleton }]}>
        {uri ? (
          <Image
            source={{ uri, cacheKey: path ? `${bucket}/${path}` : undefined }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={180}
            cachePolicy="memory-disk"
            recyclingKey={path ?? localUri}
          />
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
