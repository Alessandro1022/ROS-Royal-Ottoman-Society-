import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { IznikPattern } from '@/components/ottoman/IznikPattern';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { BUCKETS } from '@/lib/supabase';
import { useTheme } from '@/providers/ThemeProvider';
import type { ArticleCategory } from '@/types/models';

import { CATEGORY_META } from './categories';

interface ArticleCoverProps {
  category: ArticleCategory;
  coverPath: string | null;
  height: number;
  style?: StyleProp<ViewStyle>;
}

/** Omslagsbild, eller ett kakelmönster i kategorins färg när bild saknas. */
export const ArticleCover = memo(function ArticleCover({ category, coverPath, height, style }: ArticleCoverProps) {
  const { colors } = useTheme();
  const meta = CATEGORY_META[category] ?? CATEGORY_META.history;
  const url = useSignedUrl(BUCKETS.postMedia, coverPath);

  return (
    <View style={[styles.cover, { height, backgroundColor: meta.color(colors) }, style]}>
      {coverPath && url.data ? (
        <Image source={{ uri: url.data }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={coverPath} transition={150} />
      ) : (
        <>
          <IznikPattern opacity={0.22} tile={64} color="#FFFFFF" />
          <View style={styles.icon}>
            <Ionicons name={meta.icon} size={Math.round(height * 0.3)} color="rgba(255,255,255,0.92)" />
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  cover: {
    width: '100%',
    overflow: 'hidden',
  },
  icon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
