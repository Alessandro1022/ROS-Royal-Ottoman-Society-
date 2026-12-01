import { Fragment, memo, useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';

import { AppText } from './AppText';

type Block = { type: 'heading'; text: string } | { type: 'paragraph'; text: string } | { type: 'list'; items: string[] };

/** Enkel textmarkering: "## Rubrik", "- punkt", tomrad mellan stycken och **fet** text. */
export function parseRichText(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: 'list', items: list });
    list = [];
  };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
    } else if (/^#{1,3}\s+/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', text: line.replace(/^#{1,3}\s+/, '') });
    } else if (/^[-*•]\s+/.test(line)) {
      flushParagraph();
      list.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

function Inline({ text }: { text: string }) {
  // Varannan del mellan ** är fetstil.
  const parts = text.split('**');
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          // Vanlig Text ärver storlek och färg från stycket.
          <Text key={index} style={styles.bold}>
            {part}
          </Text>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

interface RichTextProps {
  source: string;
  /** article: större text för läsning; chat: kompakt i pratbubblor. */
  size?: 'article' | 'chat';
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export const RichText = memo(function RichText({ source, size = 'article', color, style }: RichTextProps) {
  const { colors } = useTheme();
  const blocks = useMemo(() => parseRichText(source), [source]);
  const article = size === 'article';
  const bodyStyle: TextStyle = article ? styles.articleBody : styles.chatBody;
  const textColor = color ?? colors.text;

  return (
    <View style={[article ? styles.articleGap : styles.chatGap, style]}>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return (
            <AppText key={index} variant={article ? 'heading' : 'bodyStrong'} color={textColor} style={article ? styles.articleHeading : undefined} accessibilityRole="header">
              {block.text}
            </AppText>
          );
        }
        if (block.type === 'list') {
          return (
            <View key={index} style={styles.list}>
              {block.items.map((item, itemIndex) => (
                <View key={itemIndex} style={styles.listItem}>
                  <View style={[styles.bullet, article && styles.bulletArticle, { backgroundColor: colors.gold }]} />
                  <AppText style={[bodyStyle, styles.listText]} color={textColor}>
                    <Inline text={item} />
                  </AppText>
                </View>
              ))}
            </View>
          );
        }
        return (
          <AppText key={index} style={bodyStyle} color={textColor} selectable>
            <Inline text={block.text} />
          </AppText>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  articleGap: {
    gap: spacing.lg,
  },
  chatGap: {
    gap: spacing.sm,
  },
  articleBody: {
    fontFamily: fontAssets.body,
    fontSize: 17,
    lineHeight: 27,
  },
  chatBody: {
    fontFamily: fontAssets.body,
    fontSize: 16,
    lineHeight: 22,
  },
  articleHeading: {
    marginTop: spacing.sm,
  },
  bold: {
    fontFamily: fontAssets.bodySemiBold,
  },
  list: {
    gap: spacing.sm,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 8,
  },
  bulletArticle: {
    marginTop: 11,
  },
  listText: {
    flex: 1,
  },
});
