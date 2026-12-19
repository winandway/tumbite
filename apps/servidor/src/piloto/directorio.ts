import { rolDeSesion, type FilaSesion } from '../sesion';

type Pais = 'VE' | 'CO';
// El identificador lo crea el servidor. Nunca vincular perfiles por correo o nombre.
export const esquemaDirectorio = `CREATE TABLE IF NOT EXISTS piloto_directorio(
  identidad TEXT NOT NULL PRIMARY KEY, pais TEXT NOT NULL CHECK(pais IN ('VE','CO')),
  usuario TEXT NOT NULL, activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(pais,usuario)
);
CREATE TRIGGER IF NOT EXISTS piloto_cambia_estado AFTER UPDATE OF activo ON piloto_directorio
WHEN OLD.activo<>NEW.activo BEGIN
 UPDATE piloto_directorio SET revision=OLD.revision+1 WHERE identidad=NEW.identidad;
END;`;

export function directorioPiloto(global: D1Database, origen: D1Database, pais: Pais) {
  async function cliente(ref: string) {
    if (!/^[a-f0-9]{64}$/.test(ref)) return null;
    const u = await origen
      .prepare(
        `SELECT u.id, u.rol, s.papel, unixepoch(s.expira_en)*1000 vence,
    (SELECT p.estado FROM usuario_papeles p WHERE p.usuario_id=u.id AND p.papel=COALESCE(s.papel,u.rol)) estado_papel
    FROM sesiones s JOIN usuarios u ON u.id=s.usuario_id WHERE s.id=? AND u.activo=1
    AND s.actua_como IS NULL AND s.expira_en>datetime('now')`,
      )
      .bind(ref)
      .first<Pick<FilaSesion, 'rol' | 'papel' | 'estado_papel' | 'id'> & { vence: number }>();
    if (
      !u ||
      rolDeSesion(u) !== 'cliente' ||
      (u.papel && u.papel !== 'cliente') ||
      (u.estado_papel !== null && u.estado_papel !== 'activo') ||
      !Number.isSafeInteger(u.vence)
    )
      return null;
    return u;
  }
  async function validar(ref: string) {
    const u = await cliente(ref);
    if (!u) return null;
    const fila = await global
      .prepare(
        'SELECT identidad,revision FROM piloto_directorio WHERE pais=? AND usuario=? AND activo=1',
      )
      .bind(pais, u.id)
      .first<{ identidad: string; revision: number }>();
    return fila
      ? { globalId: fila.identidad, revision: fila.revision, pais, rol: 'cliente', vence: u.vence }
      : null;
  }
  return {
    validar,
    // Solo el titular con sesión de origen válida puede cerrar todas sus visitas.
    // La revisión revoca también los pases pendientes, sin tocar sesiones nacionales.
    async cerrarVisitas(ref: string) {
      const u = await cliente(ref);
      if (!u) throw new Error('Sesión no disponible');
      const r = await global
        .prepare(
          'UPDATE piloto_directorio SET revision=revision+1 WHERE pais=? AND usuario=? AND activo=1',
        )
        .bind(pais, u.id)
        .run();
      if (r.meta.changes !== 1) throw new Error('Sesión no disponible');
    },
    async inscribir(ref: string) {
      const u = await cliente(ref);
      if (!u) throw new Error('Sesión no disponible');
      await global
        .prepare(
          'INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES(?,?,?) ON CONFLICT(pais,usuario) DO NOTHING',
        )
        .bind(crypto.randomUUID(), pais, u.id)
        .run();
      const ficha = await validar(ref);
      if (!ficha) throw new Error('Sesión no disponible');
      return ficha.globalId;
    },
  };
}
