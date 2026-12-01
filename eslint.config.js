// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/*'],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // TypeScript kontrollerar redan namnrymder, och regeln hittar inte
      // enums som Expo-paketen exporterar (t.ex. Notifications.AndroidImportance).
      'import/namespace': 'off',
    },
  },
]);
