// Spielt alle SQL-Dateien aus server/migrations der Reihe nach ein, jede nur einmal.
import { readdir, readFile } from 'node:fs/promises';
import { pool } from './db.js';

export async function migrate() {
  await pool.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');
  const dir = new URL('../migrations/', import.meta.url);
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await pool.query('select name from schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(new URL(file, dir), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (name) values ($1)', [file]);
      await client.query('commit');
      console.log(`[migrate] ${file} eingespielt`);
    } catch (err) {
      await client.query('rollback');
      throw new Error(`Migration ${file} fehlgeschlagen: ${err.message}`);
    } finally {
      client.release();
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  migrate().then(() => pool.end()).catch((err) => { console.error(err.message); process.exit(1); });
}
