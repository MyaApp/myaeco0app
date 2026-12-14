-- Biblioteca compartida de enlaces multimedia por identificador estable de tarea.
-- En una base ya creada, aplícalo con:
--   docker compose exec -T db psql -U mya -d mya -v ON_ERROR_STOP=1 < db/init/003_recursos_tarea.sql

CREATE TABLE IF NOT EXISTS recursos_tarea (
  id          UUID PRIMARY KEY,
  tarea_id    TEXT NOT NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('video', 'audio')),
  titulo      TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 120),
  url         TEXT NOT NULL CHECK (url ~ '^https://'),
  creado_por  TEXT NOT NULL CHECK (creado_por IN ('ceo', 'jefe')),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recursos_tarea_tarea_idx ON recursos_tarea (tarea_id, creado_en);
