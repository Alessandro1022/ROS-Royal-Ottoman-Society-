import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/ui/ListRow';
import { Sheet } from '@/components/ui/Sheet';
import { languages, type Language } from '@/i18n';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';

interface LanguageSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Språkväljare som en bottenpanel – används på startskärmen innan inloggning. */
export function LanguageSheet({ visible, onClose }: LanguageSheetProps) {
  const { t, language, setLanguage } = useI18n();
  const { colors } = useTheme();

  const choose = (code: Language) => {
    setLanguage(code);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('settings.language')}>
      <ScrollView style={styles.list} bounces={false}>
        {languages.map((option, index) => (
          <ListRow
            key={option.code}
            title={option.label}
            subtitle={option.english !== option.label ? option.english : undefined}
            onPress={() => choose(option.code)}
            chevron={false}
            divider={index < languages.length - 1}
            right={
              language === option.code ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
              ) : (
                <View style={styles.placeholder} />
              )
            }
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 0,
  },
  placeholder: {
    width: 22,
    height: 22,
  },
});
