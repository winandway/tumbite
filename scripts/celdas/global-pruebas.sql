-- Divoox · v1 exclusivamente para divoox-global-pruebas, inicialmente vacía.
-- Acreditar cuenta, UUID, entorno y copia antes de aplicar en una transacción.
-- No importar en schema.sql. Los tiempos de sesiones y pases son milisegundos UTC.
CREATE TABLE IF NOT EXISTS piloto_versiones (
  version INTEGER PRIMARY KEY CHECK(version >= 1),
  destino TEXT NOT NULL CHECK(destino = 'divoox-global-pruebas')
);
CREATE TABLE IF NOT EXISTS piloto_directorio (
  identidad TEXT NOT NULL PRIMARY KEY,
  pais TEXT NOT NULL CHECK(pais IN ('VE','CO')),
  usuario TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
  UNIQUE(pais,usuario)
);
CREATE TRIGGER IF NOT EXISTS piloto_cambia_estado AFTER UPDATE OF activo ON piloto_directorio
WHEN OLD.activo<>NEW.activo BEGIN
  UPDATE piloto_directorio SET revision=OLD.revision+1 WHERE identidad=NEW.identidad;
END;
CREATE TABLE IF NOT EXISTS piloto_residencias (
  identidad TEXT NOT NULL PRIMARY KEY REFERENCES piloto_directorio(identidad),
  territorio TEXT NOT NULL CHECK(territorio IN ('VE-CAR','CO-MAG'))
);
-- Invalidar el vínculo territorial antes de aceptar otra inscripción de residencia.
CREATE TRIGGER IF NOT EXISTS piloto_cambia_origen AFTER UPDATE OF pais,usuario ON piloto_directorio
WHEN OLD.pais<>NEW.pais OR OLD.usuario<>NEW.usuario BEGIN
  UPDATE piloto_directorio SET revision=OLD.revision+1 WHERE identidad=NEW.identidad;
  DELETE FROM piloto_residencias WHERE identidad=NEW.identidad;
END;
-- Solo el operador del laboratorio escribe decisiones sintéticas ya aprobadas.
-- La transición completa se aplica en una sola sentencia o se revierte.
CREATE TABLE IF NOT EXISTS piloto_cambios_aprobados (
  decision TEXT NOT NULL PRIMARY KEY CHECK(length(decision)>0),
  identidad TEXT NOT NULL REFERENCES piloto_directorio(identidad),
  revision INTEGER NOT NULL,
  territorio TEXT NOT NULL CHECK(territorio IN ('VE-CAR','CO-MAG')),
  usuario_nuevo TEXT NOT NULL CHECK(length(usuario_nuevo)>0),
  UNIQUE(identidad,revision)
);
CREATE TRIGGER IF NOT EXISTS piloto_aplicar_cambio AFTER INSERT ON piloto_cambios_aprobados BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM piloto_directorio
    WHERE identidad=NEW.identidad AND activo=1 AND revision=NEW.revision
      AND pais<>substr(NEW.territorio,1,2)
  ) THEN RAISE(ABORT,'Cambio no permitido') END;
  UPDATE piloto_directorio SET pais=substr(NEW.territorio,1,2),usuario=NEW.usuario_nuevo
    WHERE identidad=NEW.identidad;
  INSERT INTO piloto_residencias(identidad,territorio) VALUES(NEW.identidad,NEW.territorio);
END;
CREATE TABLE IF NOT EXISTS piloto_sesiones_origen (
  referencia TEXT NOT NULL PRIMARY KEY CHECK(length(referencia)=64 AND referencia NOT GLOB '*[^a-f0-9]*'),
  identidad TEXT NOT NULL REFERENCES piloto_directorio(identidad),
  revision INTEGER NOT NULL CHECK(revision>=1),
  vence INTEGER NOT NULL CHECK(vence>0),
  revocada INTEGER NOT NULL DEFAULT 0 CHECK(revocada IN (0,1))
);
CREATE INDEX IF NOT EXISTS piloto_origen_identidad ON piloto_sesiones_origen(identidad,revision);
CREATE INDEX IF NOT EXISTS piloto_origen_caduca ON piloto_sesiones_origen(vence);
CREATE TABLE IF NOT EXISTS piloto_pases (
  huella TEXT PRIMARY KEY NOT NULL,
  identidad TEXT NOT NULL REFERENCES piloto_directorio(identidad),
  revision INTEGER NOT NULL,
  referencia TEXT NOT NULL REFERENCES piloto_sesiones_origen(referencia),
  origen TEXT NOT NULL CHECK(origen IN ('VE','CO')),
  destino TEXT NOT NULL CHECK(destino IN ('VE','CO') AND destino<>origen),
  vence INTEGER NOT NULL,
  usado INTEGER NOT NULL DEFAULT 0 CHECK(usado IN (0,1))
);
CREATE INDEX IF NOT EXISTS piloto_pases_identidad ON piloto_pases(identidad,vence);
CREATE INDEX IF NOT EXISTS piloto_pases_referencia ON piloto_pases(referencia);
CREATE INDEX IF NOT EXISTS piloto_pases_caducan ON piloto_pases(usado,vence);
-- El comprobante del canal usa segundos UTC, como su JWT.
CREATE TABLE IF NOT EXISTS piloto_consultas (
  id TEXT PRIMARY KEY NOT NULL, vence INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS piloto_consultas_expiran ON piloto_consultas(vence);
CREATE TABLE IF NOT EXISTS piloto_intentos (
  actor TEXT NOT NULL, ventana INTEGER NOT NULL, total INTEGER NOT NULL,
  PRIMARY KEY(actor,ventana)
);
CREATE INDEX IF NOT EXISTS piloto_intentos_expiran ON piloto_intentos(ventana);
CREATE TABLE IF NOT EXISTS piloto_auditoria (
  ventana INTEGER NOT NULL, servicio TEXT NOT NULL, resultado TEXT NOT NULL, total INTEGER NOT NULL,
  PRIMARY KEY(ventana,servicio,resultado)
);
CREATE TABLE IF NOT EXISTS piloto_servicios (
  pais TEXT NOT NULL CHECK(pais IN ('CO','VE')),
  finalidad TEXT NOT NULL CHECK(finalidad IN ('canje','estado')),
  activo INTEGER NOT NULL DEFAULT 0 CHECK(activo IN (0,1)),
  PRIMARY KEY(pais,finalidad)
);
INSERT INTO piloto_servicios(pais,finalidad)
VALUES ('VE','canje'),('VE','estado'),('CO','canje'),('CO','estado')
ON CONFLICT(pais,finalidad) DO NOTHING;
INSERT INTO piloto_versiones(version,destino) VALUES (1,'divoox-global-pruebas')
ON CONFLICT(version) DO NOTHING;
