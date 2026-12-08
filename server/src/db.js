import pg from 'pg';
import { createClient } from 'redis';
import { config } from './config.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
pool.on('error', (err) => console.error('[db] Verbindungsfehler:', err.message));

export const redis = createClient({ url: config.redisUrl });
redis.on('error', (err) => console.error('[redis] Verbindungsfehler:', err.message));

// Wartet beim Start, bis Datenbank und Redis erreichbar sind (Container starten nicht gleichzeitig).
export async function waitForServices(tries = 30) {
  for (let i = 1; i <= tries; i++) {
    try {
      await pool.query('select 1');
      if (!redis.isOpen) await redis.connect();
      await redis.ping();
      return;
    } catch (err) {
      console.log(`[start] Warte auf Datenbank/Redis (${i}/${tries}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Datenbank oder Redis nicht erreichbar');
}
