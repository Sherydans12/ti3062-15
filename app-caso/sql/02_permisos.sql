-- Permisos mínimos. El rol app15 ya existe (creado por deploy/setup-bd.sh).
-- Sin ALL, sin superusuario, sin UPDATE ni DELETE: la aplicación solo consulta e inserta.

-- Nadie más que los roles autorizados entra a la base ni crea objetos.
REVOKE ALL ON DATABASE ti3062_15 FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO ti3062_owner;

GRANT CONNECT ON DATABASE ti3062_15 TO app15;
GRANT USAGE ON SCHEMA public TO app15;

GRANT SELECT, INSERT ON categorias, equipos TO app15;
GRANT SELECT ON usuarios TO app15;
-- Las columnas IDENTITY no requieren permisos adicionales sobre secuencias.

ALTER ROLE app15 SET search_path = public;
ALTER ROLE app15 CONNECTION LIMIT 20;
