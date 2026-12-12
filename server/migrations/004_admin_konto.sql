-- Eigene Admin-Konten: Sie haben keine Firma und melden sich nur in der Verwaltung unter /admin an.
-- Spielerkonten sind ab jetzt immer normale Spieler. Die alte Spalte is_admin bleibt nur als Übergang:
-- Ein Spieler mit is_admin darf einmalig das erste Admin-Konto anlegen, danach wird sie überall gelöscht.
alter table users add column role text not null default 'player';
alter table users add constraint users_role_check check (role in ('player', 'admin'));
