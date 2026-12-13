-- Wann ein Konto zuletzt etwas getan hat (nicht nur angemeldet). Für "Zuletzt da" in der Verwaltung.
alter table users add column last_seen timestamptz;
update users set last_seen = last_login;
