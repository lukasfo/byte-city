-- Eigene Firmenlogos: ein Bild pro Spielerkonto. Der Browser verkleinert es vorher auf höchstens 128 × 128 Pixel,
-- der Server nimmt nur PNG an und speichert es ohne Zusatzdaten. Ausgeliefert wird es über den Hash (/api/logo/<hash>.png).
create table if not exists logos (
  user_id    bigint primary key references users(id) on delete cascade,
  hash       text not null,
  data       bytea not null,
  updated_at timestamptz not null default now()
);
create index if not exists logos_hash on logos (hash);
