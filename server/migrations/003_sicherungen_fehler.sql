-- Sicherungen der Spielwelt (Admin kann sie in der Verwaltung zurückholen) und ein Fehlerprotokoll für Admins.

create table world_snapshots (
  id          bigserial primary key,
  generation  integer not null,
  game_t      double precision not null default 0,
  note        text not null default '',
  state       bytea not null, -- Spielwelt als gzip-komprimiertes JSON
  taken_at    timestamptz not null default now()
);

create table error_log (
  id        bigserial primary key,
  source    text not null,        -- 'server' oder 'browser'
  message   text not null,
  detail    text not null default '',
  user_id   bigint,
  count     integer not null default 1,
  first_at  timestamptz not null default now(),
  last_at   timestamptz not null default now()
);
create index error_log_last_idx on error_log (last_at desc);
