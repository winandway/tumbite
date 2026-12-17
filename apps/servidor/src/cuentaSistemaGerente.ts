import type { QuienOpera } from './gerentesOperaciones';

/**
 * C-KYC-ZONA (15 dic 2026, Richard por Gerencia: «cada Gerente de Zona y de Operaciones resuelve lo
 * local») — todos los países. La cuenta de sistema con la que una persona de la gerencia firma lo que
 * la base exige firmado por alguien del equipo (aprobar una identidad, atender un pánico): una por
 * persona, del equipo, INACTIVA (nunca entra: sin clave usable y `activo = 0`), con su nombre y su
 * papel. Es el mismo modelo que la cuenta del robot de verificación (`asegurarCuentaRobot`).
 *
 * Así cada decisión queda a nombre de quien la tomó (`revisado_por`, `auditoria_admin`,
 * `acciones_equipo`), y la base sigue aceptando solo identidades aprobadas por una cuenta del equipo
 * (disparador `cumplimientos_identidad_exige_kyc`).
 */
export const PREFIJO_CUENTA_GERENCIA = 'gerencia-';

export function idCuentaSistema(a: Pick<QuienOpera, 'id' | 'operador'>): string {
  return a.operador
    ? `${PREFIJO_CUENTA_GERENCIA}op-${a.operador.id}`
    : `${PREFIJO_CUENTA_GERENCIA}gz-${a.id}`;
}

export function nombreCuentaSistema(
  a: Pick<QuienOpera, 'nombre' | 'operador'>,
  idioma: 'es' | 'en' = 'es',
): string {
  const quien = (a.operador?.nombre ?? a.nombre).trim().slice(0, 80);
  const papel = a.operador
    ? idioma === 'en'
      ? 'Operations Manager'
      : 'Gerente de Operaciones'
    : idioma === 'en'
      ? 'Zone Manager'
      : 'Gerente de Zona';
  return `${quien} · ${papel}`;
}

/** Crea (una vez) y devuelve la cuenta de sistema de quien está en el panel. Mirar no escribe. */
export async function asegurarCuentaSistemaGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'nombre' | 'operador'>,
): Promise<string> {
  const id = idCuentaSistema(a);
  const nombre = nombreCuentaSistema(a);
  const hay = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ nombre: string }>();
  if (!hay)
    await db
      .prepare(
        `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
         VALUES (?, ?, ?, 'admin', '-', 0, 0)`,
      )
      .bind(id, `${id}@gerencia.divoox.invalid`, nombre)
      .run();
  // Si cambió el nombre en su perfil, la firma lo sigue (una escritura solo cuando cambia).
  else if (hay.nombre !== nombre)
    await db.prepare('UPDATE usuarios SET nombre = ? WHERE id = ?').bind(nombre, id).run();
  return id;
}
