-- Fusión App MYA · lecturas del OBD-II MYA que envía la MyaApp (contrato mya.hardware.v1).
-- La clave es (usuario, id de sesión): repetir el envío de la misma lectura no la duplica.
-- En Render se aplica solo antes de cada despliegue (aplicar-esquema.js). Es idempotente.

CREATE TABLE IF NOT EXISTS lecturas_obd (
  usuario_id  BIGINT NOT NULL REFERENCES usuarios(id),
  id          TEXT NOT NULL CHECK (length(id) <= 100),   -- session.id del paquete (hw-AAAAMMDDThhmmss-xxxxxxxx)
  matricula   TEXT,
  vin         TEXT,
  nivel       TEXT NOT NULL,                             -- semáforo del paquete (verde, ámbar, rojo…)
  capturada   TIMESTAMPTZ NOT NULL,
  paquete     JSONB NOT NULL,                            -- el paquete tal cual: son hechos de la lectura
  recibida    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, id)
);
CREATE INDEX IF NOT EXISTS lecturas_obd_recibida_idx ON lecturas_obd (recibida DESC);
CREATE INDEX IF NOT EXISTS lecturas_obd_matricula_idx ON lecturas_obd (matricula);
