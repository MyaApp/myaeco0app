-- Fusión App MYA · comparación de DTC objetivo antes/después en la orden de trabajo (Quality Gate v2.1).
-- En una base ya creada, aplícalo a mano:
--   docker compose exec -T db psql -U mya -d mya < db/init/003_comparacion_dtc.sql

ALTER TABLE ordenes_trabajo ADD COLUMN IF NOT EXISTS comparacion_dtc JSONB;  -- ComparacionDtcOrden: objetivo, nuevos, estado, informes usados
