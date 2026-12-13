-- Fusión App MYA · esquema inicial (PostgreSQL 16)
-- Se carga automáticamente la primera vez que arranca el contenedor `db`.

CREATE TABLE IF NOT EXISTS vehiculos (
  vin           CHAR(17) PRIMARY KEY CHECK (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  matricula     TEXT,
  marca         TEXT,
  modelo        TEXT,
  anio          SMALLINT,
  km            INTEGER CHECK (km IS NULL OR km >= 0),
  organizacion  TEXT,            -- flota B2B; un gestor solo ve los de su organización
  propietario   TEXT,            -- cliente B2C; solo ve los suyos
  salud         NUMERIC(4,1),    -- último Score MYA-HS v1
  verificado    BOOLEAN NOT NULL DEFAULT false,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vehiculos_matricula_idx ON vehiculos (matricula);
CREATE INDEX IF NOT EXISTS vehiculos_organizacion_idx ON vehiculos (organizacion);

-- Informes Launch importados (desde Drive o a mano). El PDF original se guarda aparte con su hash.
CREATE TABLE IF NOT EXISTS informes_launch (
  id              BIGSERIAL PRIMARY KEY,
  vin             TEXT,            -- VIN tal como viene en el informe (puede faltar o estar mal)
  vehiculo_vin    CHAR(17) REFERENCES vehiculos(vin),  -- solo si se ha podido unir al vehículo
  vehiculo_match  TEXT NOT NULL DEFAULT 'pendiente' CHECK (vehiculo_match IN ('ok', 'nuevo', 'pendiente')),
  momento         TEXT NOT NULL CHECK (momento IN ('pre', 'post', 'otro')),
  tipo            TEXT,            -- AllSystemDTC, Codigodeerror…
  equipo          TEXT,            -- p. ej. X-431 IMMO ELITE
  matricula       TEXT,
  tecnico         TEXT,
  cliente         TEXT,
  observaciones   TEXT,
  sha256          CHAR(64) UNIQUE, -- NULL solo si el archivo original aún no está en el sistema
  drive_file_id   TEXT UNIQUE,
  nombre_archivo  TEXT,
  origen          TEXT NOT NULL DEFAULT 'manual' CHECK (origen IN ('drive', 'manual', 'semilla')),
  km_informe      INTEGER,
  unidad_km       TEXT NOT NULL DEFAULT 'km' CHECK (unidad_km IN ('km', 'millas')),
  sistemas_ok     JSONB NOT NULL DEFAULT '[]',
  avisos          JSONB NOT NULL DEFAULT '[]',
  fecha           TIMESTAMPTZ,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS informes_launch_vin_idx ON informes_launch (vehiculo_vin);

-- DTC exactos tal como salen en el informe. Nunca se escriben a mano sin informe.
CREATE TABLE IF NOT EXISTS dtcs (
  id            BIGSERIAL PRIMARY KEY,
  informe_id    BIGINT NOT NULL REFERENCES informes_launch(id) ON DELETE CASCADE,
  codigo        TEXT NOT NULL,
  descripcion   TEXT,
  ecu           TEXT,            -- ECU que informa
  regla_sistema TEXT,            -- cómo se propuso el sistema (descripción, centralita, prefijo)
  sistema       TEXT NOT NULL,   -- sistema causante (jerarquía v3.2), propuesto
  sistema_confirmado BOOLEAN NOT NULL DEFAULT false,  -- lo confirma el técnico
  estado        TEXT NOT NULL CHECK (estado IN ('activo', 'intermitente', 'historico', 'sin_estado')),
  estado_literal TEXT            -- texto exacto del informe (Corriente, Historia…)
);

CREATE TABLE IF NOT EXISTS ordenes_trabajo (
  id            BIGSERIAL PRIMARY KEY,
  codigo        TEXT UNIQUE NOT NULL,           -- p. ej. OT-2026-0145
  vin           CHAR(17) NOT NULL REFERENCES vehiculos(vin),
  estado        TEXT NOT NULL DEFAULT 'abierta'
                CHECK (estado IN ('abierta', 'presupuestada', 'aprobada', 'en_curso', 'cerrada')),
  tecnico       TEXT,
  senior        TEXT,            -- el técnico en prácticas no cierra sin senior
  creada_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  cerrada_en    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS presupuestos (
  id                 BIGSERIAL PRIMARY KEY,
  orden_id           BIGINT NOT NULL REFERENCES ordenes_trabajo(id) ON DELETE CASCADE,
  base_cent          INTEGER NOT NULL,
  iva_cent           INTEGER NOT NULL,
  total_cent         INTEGER NOT NULL,
  provisional        BOOLEAN NOT NULL DEFAULT false,
  detalle            JSONB NOT NULL,            -- resultado completo de calcularPresupuesto()
  aprobado_cliente   BOOLEAN NOT NULL DEFAULT false,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fotos (
  id            BIGSERIAL PRIMARY KEY,
  vin           CHAR(17) NOT NULL REFERENCES vehiculos(vin),
  orden_id      BIGINT REFERENCES ordenes_trabajo(id),
  url           TEXT NOT NULL,
  descripcion   TEXT,
  creada_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Usuarios con acceso a la app. El perfil sale de aquí, nunca de una cabecera del cliente.
CREATE TABLE IF NOT EXISTS usuarios (
  id          BIGSERIAL PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  nombre      TEXT NOT NULL,
  perfil      TEXT NOT NULL CHECK (perfil IN ('ceo', 'jefe', 'practicas', 'cliente', 'flotas', 'gestoria')),
  clave_hash  TEXT NOT NULL,      -- scrypt$sal$hash (nunca la contraseña)
  activo      BOOLEAN NOT NULL DEFAULT true,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
