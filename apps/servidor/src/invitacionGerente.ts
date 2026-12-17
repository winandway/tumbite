import type { InvitacionGerente } from '@tumbite/compartido';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026, todos los países): a quién se invita a ser Gerente de Zona después
 * de registrarse. Pieza pequeña, sin dependencias, para que el lugar de la cuenta la use sin ciclos.
 */

/** Sin el «(pruebas)» de las zonas del sitio de pruebas: así lo lee la persona. */
export const nombreVisible = (n: string) => n.replace(/\s*\((pruebas|test)\)\s*/gi, ' ').trim();

/** ¿La zona tiene hoy un Gerente de Zona (nombrado y sin fecha de fin)? */
export async function zonaConGerente(db: D1Database, zonaId: string): Promise<boolean> {
  const f = await db
    .prepare('SELECT 1 AS si FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL LIMIT 1')
    .bind(zonaId)
    .first<{ si: number }>();
  return Boolean(f);
}

/**
 * La invitación a ser Gerente de Zona para una cuenta, o null. Sin servicio en su ciudad: «eres de los
 * primeros, te avisamos». Con servicio pero sin Gerente: «¿quieres hacer crecer Divoox aquí?».
 */
export async function invitacionGerente(
  db: D1Database,
  r: {
    enEspera: boolean;
    zona: { id: string; nombre: string } | null;
    lugar: { ciudad: string } | null;
    /** Quién pregunta: al Socio de Flota con su flota activa no se le ofrece ser Gerente. */
    usuarioId?: string;
  },
): Promise<InvitacionGerente | null> {
  // C-FLOTA-REGIMEN (16 dic 2026, Gerencia): el socio ya tiene su flota; la franja «Puedes ser el
  // Gerente de Zona» no es para él, en ningún idioma ni app.
  if (
    r.usuarioId &&
    (await db
      .prepare('SELECT 1 FROM socios_flota WHERE usuario_id = ? AND activo = 1 LIMIT 1')
      .bind(r.usuarioId)
      .first())
  )
    return null;
  if (r.enEspera && r.lugar?.ciudad) return { motivo: 'sin_servicio', zona: r.lugar.ciudad };
  if (r.zona && !(await zonaConGerente(db, r.zona.id)))
    return { motivo: 'sin_gerente', zona: nombreVisible(r.zona.nombre) };
  return null;
}
