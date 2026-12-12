// Prüft vor allem, dass keine Namen fehlen (no-undef), z. B. ein vergessener Import nach dem Aufteilen von Dateien.
import globals from 'globals';

export default [
  {
    files: ['src/**/*.js', 'test/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-undef': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] },
  },
];
