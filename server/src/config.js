// Alle Einstellungen kommen aus Umgebungsvariablen (siehe .env.example im Hauptordner).
export const config = {
  port: Number(process.env.PORT || 3000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://bytecity:bytecity@localhost:5432/bytecity',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  publicDir: process.env.PUBLIC_DIR || new URL('../public', import.meta.url).pathname,
  version: process.env.APP_VERSION || 'dev',
};
