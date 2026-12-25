-- Exclusivo del catálogo de pruebas de Colombia. Sin referencias personales.
CREATE TABLE IF NOT EXISTS piloto_consultas (id TEXT PRIMARY KEY NOT NULL, vence INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS piloto_consultas_expiran ON piloto_consultas(vence);
