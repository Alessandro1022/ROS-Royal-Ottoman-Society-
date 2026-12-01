import type Ionicons from '@expo/vector-icons/Ionicons';

import type { TranslationKey } from '@/i18n';
import type { Palette } from '@/theme';
import type { ArticleCategory } from '@/types/models';

interface CategoryMeta {
  label: TranslationKey;
  icon: keyof typeof Ionicons.glyphMap;
  color: (colors: Palette) => string;
}

export const CATEGORY_META: Record<ArticleCategory, CategoryMeta> = {
  history: { label: 'library.catHistory', icon: 'hourglass-outline', color: (c) => c.primary },
  culture: { label: 'library.catCulture', icon: 'color-palette-outline', color: (c) => c.iznik },
  society: { label: 'library.catSociety', icon: 'people-outline', color: (c) => c.turquoise },
  guide: { label: 'library.catGuide', icon: 'compass-outline', color: (c) => c.gold },
};
