-- Fusión App MYA · alta de clientes con el OBD-II MYA.
-- Cada caja lleva un código MYA-XXXX-XXXX (y su QR). Aquí solo se guarda su SHA-256 y los 4 últimos
-- caracteres: con la base de datos no se puede reconstruir ningún código.
-- En Render se aplica solo antes de cada despliegue (aplicar-esquema.js). Es idempotente.

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefono TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS privacidad_aceptada_en TIMESTAMPTZ;  -- cuándo aceptó la política al crear la cuenta

CREATE TABLE IF NOT EXISTS codigos_obd (
  hash         CHAR(64) PRIMARY KEY,                         -- SHA-256 del código MYA-XXXX-XXXX
  sufijo       CHAR(4) NOT NULL,                             -- 4 últimos, para reconocer la caja
  lote         TEXT NOT NULL CHECK (lote ~ '^[A-Za-z0-9_-]{1,40}$'),
  estado       TEXT NOT NULL DEFAULT 'libre' CHECK (estado IN ('libre', 'vendido', 'activado', 'anulado')),
  usuario_id   BIGINT REFERENCES usuarios(id),
  matricula    TEXT,                                         -- la que escribe el cliente; el VIN lo confirma el taller
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  vendido_en   TIMESTAMPTZ,
  activado_en  TIMESTAMPTZ,
  CHECK ((estado = 'activado') = (usuario_id IS NOT NULL AND matricula IS NOT NULL AND activado_en IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS codigos_obd_lote_idx ON codigos_obd (lote, creado_en);
CREATE INDEX IF NOT EXISTS codigos_obd_usuario_idx ON codigos_obd (usuario_id);
