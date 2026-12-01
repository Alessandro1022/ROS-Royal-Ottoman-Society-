import type { TextStyle } from 'react-native';

// Inter för hela gränssnittet (modernt och tydligt på alla skärmar).
// Cormorant Garamond används bara för varumärket "Royal Ottoman Society".
export const fontAssets = {
  display: 'CormorantGaramond_600SemiBold',
  displayBold: 'CormorantGaramond_700Bold',
  displayItalic: 'CormorantGaramond_500Medium_Italic',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export type TextVariant =
  | 'hero'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'captionStrong'
  | 'label'
  | 'overline';

export const textVariants: Record<TextVariant, TextStyle> = {
  hero: { fontFamily: fontAssets.displayBold, fontSize: 40, lineHeight: 44, letterSpacing: 0.2 },
  title: { fontFamily: fontAssets.bodyBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heading: { fontFamily: fontAssets.bodySemiBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  subheading: { fontFamily: fontAssets.bodySemiBold, fontSize: 16, lineHeight: 21 },
  body: { fontFamily: fontAssets.body, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fontAssets.bodySemiBold, fontSize: 16, lineHeight: 22 },
  caption: { fontFamily: fontAssets.body, fontSize: 13, lineHeight: 17 },
  captionStrong: { fontFamily: fontAssets.bodySemiBold, fontSize: 13, lineHeight: 17 },
  label: { fontFamily: fontAssets.bodyMedium, fontSize: 14, lineHeight: 18 },
  overline: { fontFamily: fontAssets.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: 'uppercase' },
};
