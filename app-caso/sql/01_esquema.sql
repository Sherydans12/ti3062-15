-- Esquema de la base ti3062_15 (PostgreSQL).
-- Se ejecuta como superusuario local (postgres) en la instancia bd-15; los objetos pertenecen al rol ti3062_owner.
SET ROLE ti3062_owner;

CREATE TABLE IF NOT EXISTS usuarios (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    identificador  VARCHAR(40)  NOT NULL UNIQUE,
    password_hash  TEXT         NOT NULL,
    rol            VARCHAR(12)  NOT NULL CHECK (rol IN ('registrador', 'lector')),
    creado_en      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categorias (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS equipos (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo       VARCHAR(20)  NOT NULL UNIQUE,
    nombre       VARCHAR(100) NOT NULL,
    categoria_id INTEGER      NOT NULL REFERENCES categorias (id),
    ubicacion    VARCHAR(100) NOT NULL DEFAULT '',
    estado       VARCHAR(20)  NOT NULL CHECK (estado IN ('Operativo', 'En reparación', 'En bodega', 'Dado de baja')),
    creado_por   INTEGER      REFERENCES usuarios (id),
    creado_en    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_equipos_categoria ON equipos (categoria_id);
CREATE INDEX IF NOT EXISTS idx_equipos_estado    ON equipos (estado);
CREATE INDEX IF NOT EXISTS idx_equipos_creado    ON equipos (creado_en DESC, id DESC);

-- Categorías iniciales (datos ficticios del caso). Los equipos se ingresan desde la aplicación.
INSERT INTO categorias (nombre) VALUES
    ('Computadores'), ('Servidores'), ('Impresoras'), ('Redes y comunicaciones'), ('Periféricos'), ('Dispositivos móviles')
ON CONFLICT (nombre) DO NOTHING;

RESET ROLE;
