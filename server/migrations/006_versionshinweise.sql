-- Welche Version ein Spieler zuletzt in den Neuigkeiten bestätigt hat. Leer = noch nie (zeigt alles ab 1.0.0).
alter table users add column notes_seen text;
