// Prüft vor allem, dass keine Namen fehlen (no-undef), z. B. ein vergessener Import nach dem Aufteilen von Dateien.
// Auch der Browser-Code in public/js: map3d.js, kugel.js, planet*.js, port*.js, doerfer.js und dorf*.js sind Module, alle anderen sind klassische Skripte.
import globals from 'globals';

const rules = { 'no-undef': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] };

export default [
  {
    files: ['src/**/*.js', 'test/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules,
  },
  {
    files: ['public/js/**/*.js'],
    ignores: ['public/js/icons-data.js'], // wird von npm run icons erzeugt
    // Die Skripte teilen sich ein paar Namen über window (BCIcons aus icons.js, BCMap aus map3d.js, …)
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser, BCIcons: 'readonly', BCMap: 'readonly', BCLogos: 'readonly', BCSound: 'readonly' } },
    rules,
  },
  {
    files: ['public/js/map3d.js', 'public/js/kugel.js', 'public/js/planet*.js', 'public/js/port*.js', 'public/js/doerfer.js', 'public/js/dorf*.js', 'public/js/seewege.js', 'public/js/bauweise.js', 'public/js/raumfahrt.js', 'public/js/baustelle.js', 'public/js/umland*.js', 'public/js/raumfahrt-karte.js', 'public/js/konzern*.js'],
    languageOptions: { sourceType: 'module' },
  },
];
