-- Grundgerüst der Datenbank für das Multiplayer-Spiel.
-- Die Spiellogik nutzt diese Tabellen noch nicht; der Prototyp speichert im Browser.

create table users (
  id            bigserial primary key,
  email         text not null unique,
  display_name  text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- Eine Welt ist eine gemeinsame Stadt. Der Ersteller ist Admin und kann sie zurücksetzen.
create table worlds (
  id          bigserial primary key,
  name        text not null,
  invite_code text not null unique,
  admin_id    bigint not null references users(id),
  speed       text not null default 'normal' check (speed in ('normal', 'schnell', 'test')),
  game_hours  double precision not null default 8,
  generation  integer not null default 1,      -- zählt hoch bei jedem Reset durch den Admin
  created_at  timestamptz not null default now(),
  reset_at    timestamptz
);

create table companies (
  id          bigserial primary key,
  world_id    bigint not null references worlds(id) on delete cascade,
  user_id     bigint not null references users(id),
  name        text not null,
  color       text not null,
  level       integer not null default 1,
  cash        numeric(14,2) not null default 5000,
  reputation  integer not null default 10,
  hq_x        integer not null,
  hq_y        integer not null,
  policies    jsonb not null default '{}',
  unique (world_id, user_id)
);

create table employees (
  id          bigserial primary key,
  world_id    bigint not null references worlds(id) on delete cascade,
  company_id  bigint references companies(id) on delete cascade, -- null = auf dem Arbeitsmarkt
  name        text not null,
  role        text not null check (role in ('tech', 'admin', 'berater', 'sec')),
  skill       integer not null check (skill between 1 and 10),
  salary_day  integer not null,
  motivation  integer not null default 85,
  xp          double precision not null default 0
);

create table customers (
  id        bigserial primary key,
  world_id  bigint not null references worlds(id) on delete cascade,
  name      text not null,
  district  text not null,
  tile_x    integer not null,
  tile_y    integer not null,
  services  text[] not null
);

create table tenders (
  id           bigserial primary key,
  world_id     bigint not null references worlds(id) on delete cascade,
  customer_id  bigint not null references customers(id) on delete cascade,
  service      text not null,
  budget       integer not null,
  ends_at_hour double precision not null,
  resolved     boolean not null default false,
  winner_id    bigint references companies(id)
);

-- Angebote sind verdeckt: Erst nach Fristende wertet der Server alle gleichzeitig aus.
create table bids (
  tender_id   bigint not null references tenders(id) on delete cascade,
  company_id  bigint not null references companies(id) on delete cascade,
  price_pct   integer not null check (price_pct between 60 and 120),
  placed_at   timestamptz not null default now(),
  primary key (tender_id, company_id)
);

create table projects (
  id           bigserial primary key,
  world_id     bigint not null references worlds(id) on delete cascade,
  company_id   bigint not null references companies(id) on delete cascade,
  customer_id  bigint not null references customers(id),
  service      text not null,
  price        integer not null,
  work_total   double precision not null,
  work_done    double precision not null default 0,
  due_hour     double precision not null,
  finished     boolean not null default false
);

create table project_staff (
  project_id   bigint not null references projects(id) on delete cascade,
  employee_id  bigint not null references employees(id) on delete cascade,
  primary key (project_id, employee_id)
);

create table contracts (
  customer_id  bigint primary key references customers(id) on delete cascade,
  company_id   bigint not null references companies(id) on delete cascade,
  fee_day      integer not null,
  satisfaction integer not null default 80
);

create table event_log (
  id          bigserial primary key,
  world_id    bigint not null references worlds(id) on delete cascade,
  company_id  bigint references companies(id) on delete cascade, -- null = für alle sichtbar
  game_hour   double precision not null,
  kind        text not null default '',
  text        text not null,
  created_at  timestamptz not null default now()
);
create index event_log_company_idx on event_log (company_id, id desc);
