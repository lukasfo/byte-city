-- Welche Version ein Spieler zuletzt in den Neuigkeiten bestätigt hat. Leer = noch nie (zeigt die neueste).
alter table users add column notes_seen text;
