/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE (22 dic 2026, Gerencia por orden de Richard) — Venezuela (todo país con pago
 * móvil). Una sola pieza decide a qué pago móvil le paga un conductor:
 *
 * 1. Si atiende a los conductores un Gerente de Operaciones ACTIVO de ese Gerente (C-CONTACTO-DE-ATENCION)
 *    y tiene su pago móvil cargado en «Mi perfil» (C-OPERACIONES-PERFIL), el suyo, con su nombre.
 * 2. Si no, el del Gerente de Zona («Datos para mi equipo»).
 * 3. Si ninguno lo tiene, null: el conductor ve el motivo y el Gerente su aviso, nunca una tarjeta vacía.
 *
 * La usan la tarjeta de Driver (`/repartidor/mi-gerente`), «Ya pagué» (`recargaDelConductor`), el freno
 * de pedir una recarga, el aviso diario y el aviso del panel del Gerente. La solicitud sigue llegando a la
 * bandeja del Gerente, que comparte con sus Gerentes de Operaciones.
 */
export type PagoMovilVisible = {
  /** De quién es: el Gerente de Zona o el Gerente de Operaciones que atiende. */
  cargo: 'zona' | 'operaciones';
  /** Nombre de quien cobra cuando es el Gerente de Operaciones (null = el del Gerente de Zona). */
  nombre: string | null;
  banco: string;
  telefono: string | null;
  documento: string | null;
};

export async function pagoMovilDeQuienAtiende(
  db: D1Database,
  gerenteUsuarioId: string | null,
): Promise<PagoMovilVisible | null> {
  if (!gerenteUsuarioId) return null;
  const f = await db
    .prepare(
      `SELECT c.pm_banco, c.pm_telefono, c.pm_documento,
              o.nombre AS op_nombre, p.pm_banco AS op_banco, p.pm_telefono AS op_telefono,
              p.pm_documento AS op_documento
         FROM gerente_contacto c
         LEFT JOIN gerentes_operaciones o ON o.id = c.atiende_operador_id AND o.estado = 'activo'
               AND o.agente_id IN (SELECT id FROM agentes WHERE usuario_id = c.usuario_id)
         LEFT JOIN operaciones_perfil p ON p.operador_id = o.id
        WHERE c.usuario_id = ?`,
    )
    .bind(gerenteUsuarioId)
    .first<{
      pm_banco: string | null;
      pm_telefono: string | null;
      pm_documento: string | null;
      op_nombre: string | null;
      op_banco: string | null;
      op_telefono: string | null;
      op_documento: string | null;
    }>();
  if (!f) return null;
  if (f.op_nombre && f.op_banco)
    return {
      cargo: 'operaciones',
      nombre: f.op_nombre,
      banco: f.op_banco,
      telefono: f.op_telefono,
      documento: f.op_documento,
    };
  if (f.pm_banco)
    return {
      cargo: 'zona',
      nombre: null,
      banco: f.pm_banco,
      telefono: f.pm_telefono,
      documento: f.pm_documento,
    };
  return null;
}
