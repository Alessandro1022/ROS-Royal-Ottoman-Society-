import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { BUCKETS, type Bucket } from '@/lib/supabase';

function toBucket(value?: string): Bucket {
  return value === BUCKETS.postMedia ? BUCKETS.postMedia : BUCKETS.chatMedia;
}

/** Helskärmsvisning av en bild med nypzoom (iOS) och stängknapp. */
export default function ImageViewerScreen() {
  const params = useLocalSearchParams<{ bucket?: string; path?: string; local?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const bucket = toBucket(params.bucket);
  const local = params.local || undefined;
  const signed = useSignedUrl(bucket, local ? null : params.path || null);
  const uri = local ?? signed.data;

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
        label="Stäng"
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
