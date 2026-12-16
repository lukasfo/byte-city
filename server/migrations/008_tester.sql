-- Rolle "Tester": Der Admin kann sie Spielerkonten geben. Tester bekommen im Spiel Test-Werkzeuge
-- (Wartezeiten überspringen, Ruf, Geld, Stufe), um alles durchzuprobieren, ohne lange mitzuspielen.
alter table users add column if not exists tester boolean not null default false;
