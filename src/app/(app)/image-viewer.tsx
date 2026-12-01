import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { BUCKETS, type Bucket } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { layout } from '@/theme';

function toBucket(value?: string): Bucket {
  if (value === BUCKETS.postMedia || value === BUCKETS.aiMedia) return value;
  return BUCKETS.chatMedia;
}

/** Helskärmsvisning av en bild med nypzoom (iOS) och stängknapp. */
export default function ImageViewerScreen() {
  const params = useLocalSearchParams<{ bucket?: string; path?: string; local?: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const height = window.height;
  // I webben visas appen i en kolumn, så bilden får inte bli bredare än den.
  const width = Platform.OS === 'web' ? Math.min(window.width, layout.maxContentWidth) : window.width;
  const bucket = toBucket(params.bucket);
  const local = params.local || undefined;
  const signed = useSignedUrl(bucket, local ? null : params.path || null);
  const uri = local ?? signed.data;

  // Esc stänger bilden i webbläsaren.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') router.back();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [router]);

  return (
    <View style={styles.root}>
      <ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={styles.center}
        maximumZoomScale={4}
        minimumZoomScale={1}
        centerContent
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
      >
        {uri ? (
          <Image
            source={{ uri, cacheKey: params.path ? `${bucket}/${params.path}` : undefined }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <ActivityIndicator color="#E2C37A" />
        )}
      </ScrollView>
      <IconButton
        name="close"
        label={t('common.close')}
        onPress={() => router.back()}
        color="#FFF"
        style={[styles.close, { top: insets.top + 8 }]}
        size={26}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    position: 'absolute',
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
});
