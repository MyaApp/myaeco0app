-- Fusión App MYA · órdenes de trabajo con tareas, tensión e historial.
-- En una base ya creada, aplícalo a mano:
--   docker compose exec -T db psql -U mya -d mya < db/init/002_ordenes.sql

ALTER TABLE ordenes_trabajo ADD COLUMN IF NOT EXISTS tareas    JSONB NOT NULL DEFAULT '[]';  -- TareaOrden[] (fases del plan)
ALTER TABLE ordenes_trabajo ADD COLUMN IF NOT EXISTS tension   JSONB;                         -- { reposoV, marchaV, fecha } medida por el técnico
ALTER TABLE ordenes_trabajo ADD COLUMN IF NOT EXISTS historial JSONB NOT NULL DEFAULT '[]';  -- quién hizo qué y cuándo
CREATE INDEX IF NOT EXISTS ordenes_trabajo_vin_idx ON ordenes_trabajo (vin);
