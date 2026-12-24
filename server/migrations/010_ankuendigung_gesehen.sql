-- Bis zu welchem Zeitpunkt ein Spieler die Ankündigungen der Verwaltung bestätigt hat. Alles danach erscheint
-- als Fenster, bis er auf „Alles klar“ drückt. Neue Spieler sehen keine alten Ankündigungen.
alter table users add column announce_seen timestamptz not null default now();
-- Bestehende Spieler: Was bisher noch gezeigt wurde (3 Tage), bleibt bis zur Bestätigung offen, Älteres nicht
update users set announce_seen = greatest(created_at, now() - interval '3 days');
