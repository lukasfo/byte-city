// Versionshinweise: Version in package.json passt, Einträge sind vollständig und sortiert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RELEASES, VERSION, compareVersions, unseenReleases } from '../src/releases.js';

test('package.json hat dieselbe Version wie der neueste Eintrag', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, VERSION, 'Version in server/package.json an releases.js anpassen');
});

test('Einträge sind vollständig, eindeutig und von neu nach alt sortiert', () => {
  const seen = new Set();
  RELEASES.forEach((r, i) => {
    assert.match(r.version, /^\d+\.\d+\.\d+$/, `Versionsnummer ${r.version}`);
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/, `Datum bei ${r.version}`);
    assert.ok(!seen.has(r.version), `${r.version} doppelt`); seen.add(r.version);
    assert.ok((r.features?.length || 0) + (r.fixes?.length || 0) > 0, `${r.version} ohne Inhalt`);
    for (const f of r.features || []) assert.ok(f.title && f.text, `Funktion ohne Titel oder Text in ${r.version}`);
    for (const t of r.fixes || []) assert.equal(typeof t, 'string');
    if (i) {
      assert.ok(compareVersions(RELEASES[i - 1].version, r.version) > 0, `${RELEASES[i - 1].version} muss neuer sein als ${r.version}`);
      assert.ok(RELEASES[i - 1].date >= r.date, `Datum bei ${RELEASES[i - 1].version}`);
    }
  });
});

test('Versionen vergleichen und ungelesene Einträge finden', () => {
  assert.ok(compareVersions('1.10.0', '1.9.3') > 0);
  assert.ok(compareVersions('1.0.0', '1.0.1') < 0);
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
  assert.deepEqual(unseenReleases(VERSION), [], 'aktuelle Version bestätigt: nichts zu zeigen');
  assert.deepEqual(unseenReleases(null), RELEASES.slice(0, 3), 'noch nie bestätigt: die neuesten drei');
  assert.deepEqual(unseenReleases(RELEASES[8].version), RELEASES.slice(0, 8), 'alle übersprungenen Versionen, nicht nur drei');
  assert.equal(unseenReleases('0.0.1').length, 25, 'nach sehr langer Pause begrenzt');
});
