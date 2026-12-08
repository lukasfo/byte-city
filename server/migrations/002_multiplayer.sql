-- Multiplayer: Konten, Sitzungen und eine gemeinsame Welt.
-- Die Spielwelt läuft im Speicher des Servers und wird regelmäßig als JSON in "world" gesichert.
-- Die Tabellen aus 001 wurden nie benutzt und werden ersetzt.

drop table if exists project_staff, bids, contracts, projects, tenders, customers, employees, event_log, companies, worlds cascade;
drop table if exists users cascade;

create table users (
  id            bigserial primary key,
  username      text not null,
  display_name  text not null,
  password_hash text not null,
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now(),
  last_login    timestamptz
);
create unique index users_username_idx on users (lower(username));

create table sessions (
  token_hash  text primary key,
  user_id     bigint not null references users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index sessions_user_idx on sessions (user_id);

-- Genau eine Welt pro Server. state enthält Stadt, Firmen, Ausschreibungen, Mitarbeiter usw.
create table world (
  id          integer primary key check (id = 1),
  generation  integer not null,
  state       jsonb not null,
  saved_at    timestamptz not null default now()
);

-- Endstand jeder Welt vor einem Reset (für Abzeichen und Ruhmeshalle)
create table world_history (
  generation  integer primary key,
  ended_at    timestamptz not null default now(),
  ranking     jsonb not null
);

create table settings (
  key    text primary key,
  value  text not null
);
