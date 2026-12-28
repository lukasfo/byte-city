-- Spielzeit je Konto und Tag, für die Verwaltung. open_s: Spiel war irgendwo offen, auch in einem Hintergrund-Tab.
-- active_s: davon war es im Vordergrund. Mehrere Tabs oder Geräte gleichzeitig zählen nur einmal.
create table play_time (
  user_id bigint not null references users(id) on delete cascade,
  day date not null,
  open_s integer not null default 0,
  active_s integer not null default 0,
  primary key (user_id, day)
);
