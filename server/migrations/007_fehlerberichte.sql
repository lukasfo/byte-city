-- Fehlerberichte, die Spieler über "Fehler melden" schicken. Der Admin sieht sie in der Verwaltung.
create table bug_reports (
  id          bigserial primary key,
  user_id     bigint references users(id) on delete set null,
  username    text not null default '', -- bleibt lesbar, auch wenn das Konto später gelöscht wird
  firm        text not null default '',
  text        text not null,
  version     text not null default '',
  game_time   double precision,
  area        text not null default '', -- welcher Bereich im Spiel offen war
  browser     text not null default '',
  screen      text not null default '',
  done        boolean not null default false,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index bug_reports_created_idx on bug_reports (created_at desc);
