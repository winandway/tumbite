import { telefonoCanonico } from '@tumbite/compartido';
import { type Bienvenida, bienvenidaAgente, correoInterno } from './agentesEntrada';
import { nuevoId } from './cripto';
import type { Env } from './env';

/**
 * C-GERENTE-CON-PANEL (8 dic 2026, fallo real en producción) — todos los países.
 *
 * Lo que pasó: Yuswaldo (Guayana) y Heriberto (Tucaní) fueron nombrados Gerentes de Zona desde el
 * superadmin, pero su cuenta del panel del Gerente (fila en `agentes`) se creaba en un SEGUNDO paso
 * aparte («Nombrar desde su cuenta» en Agentes) que nadie hizo. Al escribir su celular en el panel
 * veían «Escribe el código que te mandamos» y nunca les llegaba nada: la entrada responde igual a un
 * número desconocido (anti-enumeración, C-AGENTE-SOLO-CELULAR).
 *
 * El arreglo: el cargo y su panel nacen JUNTOS. Esta es la pieza ÚNICA que asegura la fila de
 * `agentes` de un Gerente de Zona; la usan nombrar, cambiar de zona, «Nombrar desde su cuenta» y la
 * entrada por celular (red de seguridad para cualquier cargo que haya quedado sin panel).
 *
 * El panel no depende de que la ciudad tenga encendida la venta de saldo (`agentes_ciudad`): como en
 * los grandes, el gerente entra a su panel desde el primer día (ve su equipo y su código); vender
 * saldo sigue esperando a que el equipo encienda la ciudad, y el panel lo dice.
 */

export type EstadoPanelGerente =
  /** Tiene su cuenta del panel y puede entrar con su celular. */
  | 'listo'
  /** Su cuenta de Divoox no tiene un celular válido: no puede entrar hasta que se agregue. */
  | 'sin_celular'
  /** Ese celular ya es de la cuenta del panel de OTRA persona. */
  | 'celular_de_otro'
  /** Tiene cuenta del panel, pero el equipo la suspendió. */
  | 'suspendido'
  /** Tiene celular pero todavía no su cuenta del panel (se crea sola al nombrar o al entrar). */
  | 'sin_panel';

export type PanelGerente = {
  estado: EstadoPanelGerente;
  agenteId: string | null;
  creado: boolean;
  bienvenida: Bienvenida | null;
};

type FilaCelular = { id: string; usuario_id: string | null; telefono: string; pais: string };

/**
 * El agente de un celular. Los celulares se guardaron como se escribieron: se filtra por los últimos
 * 7 dígitos y se compara la llave completa con el país de la ciudad de cada uno («0414…» en Venezuela
 * es +58 414…). `columnas` son columnas de `agentes` (sin prefijo).
 */
export async function agentePorCelular<T extends { telefono: string | null }>(
  db: D1Database,
  escrito: string,
  columnas: string,
): Promise<(T & { pais: string }) | null> {
  const digitos = escrito.replace(/\D/g, '');
  if (digitos.length < 7) return null;
  const r = await db
    .prepare(
      `SELECT ${columnas
        .split(',')
        .map((x) => `a.${x.trim()}`)
        .join(', ')}, z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id
        WHERE a.telefono IS NOT NULL
          AND replace(replace(replace(replace(replace(a.telefono, ' ', ''), '-', ''), '(', ''), ')', ''), '.', '') LIKE '%' || ?`,
    )
    .bind(digitos.slice(-7))
    .all<T & { pais: string }>();
  return (
    r.results.find((x) => {
      const suyo = telefonoCanonico(x.telefono, x.pais);
      return suyo !== null && suyo === telefonoCanonico(escrito, x.pais);
    }) ?? null
  );
}

/**
 * Asegura la cuenta del panel del Gerente de Zona `usuarioId` en `zonaId`. Idempotente: si ya existe,
 * la deja en su zona (si es de la misma moneda: su caja está en esa moneda) y no manda nada. Si la
 * crea (o la une a su cuenta), manda la bienvenida por WhatsApp cuando `bienvenida` es true.
 */
export async function asegurarPanelGerente(
  env: Env | undefined,
  db: D1Database,
  d: {
    usuarioId: string;
    zonaId: string;
    actorId: string | null;
    bienvenida?: boolean;
    lugar?: {
      direccion?: string;
      horario?: string;
      lat?: number | null;
      lng?: number | null;
    };
  },
): Promise<PanelGerente> {
  const [cuenta, zona] = await Promise.all([
    db
      .prepare(
        'SELECT id, nombre, correo, telefono, idioma FROM usuarios WHERE id = ? AND activo = 1',
      )
      .bind(d.usuarioId)
      .first<{
        id: string;
        nombre: string;
        correo: string | null;
        telefono: string | null;
        idioma: string | null;
      }>(),
    db
      .prepare('SELECT id, nombre, pais, moneda FROM zonas WHERE id = ?')
      .bind(d.zonaId)
      .first<{ id: string; nombre: string; pais: string; moneda: string }>(),
  ]);
  const sinPanel = (estado: EstadoPanelGerente, agenteId: string | null = null): PanelGerente => ({
    estado,
    agenteId,
    creado: false,
    bienvenida: null,
  });
  if (!cuenta || !zona) return sinPanel('sin_celular');

  const suyo = await db
    .prepare(
      `SELECT a.id, a.estado, a.zona_id, z.moneda FROM agentes a LEFT JOIN zonas z ON z.id = a.zona_id
        WHERE a.usuario_id = ? ORDER BY a.creado_en LIMIT 1`,
    )
    .bind(cuenta.id)
    .first<{ id: string; estado: string; zona_id: string; moneda: string | null }>();
  if (suyo) {
    // C-GERENTE-DOS-ZONAS: con un cargo activo en la zona de su panel, el panel no se mueve (dirige
    // varias zonas desde el mismo panel); sin él (cambió de zona), el panel se va con él.
    const sigueAlli =
      suyo.zona_id === zona.id ||
      Boolean(
        await db
          .prepare(
            'SELECT 1 FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
          )
          .bind(cuenta.id, suyo.zona_id)
          .first(),
      );
    if (!sigueAlli && suyo.moneda === zona.moneda)
      await db.prepare('UPDATE agentes SET zona_id = ? WHERE id = ?').bind(zona.id, suyo.id).run();
    return sinPanel(suyo.estado === 'activo' ? 'listo' : 'suspendido', suyo.id);
  }

  if (!cuenta.telefono || !telefonoCanonico(cuenta.telefono, zona.pais))
    return sinPanel('sin_celular');

  const idioma: 'es' | 'en' = cuenta.idioma === 'en' ? 'en' : 'es';
  const avisar = async (agenteId: string): Promise<PanelGerente> => ({
    estado: 'listo',
    agenteId,
    creado: true,
    bienvenida: d.bienvenida
      ? await bienvenidaAgente(env, db, {
          nombre: cuenta.nombre,
          telefono: cuenta.telefono,
          idioma,
          ciudad: zona.nombre,
          usuarioId: cuenta.id,
          agenteId,
        })
      : null,
  });

  // Ya hay una cuenta del panel con ese celular: si no es de nadie (nació suelta), se une a la suya.
  const conCelular = await agentePorCelular<FilaCelular>(
    db,
    cuenta.telefono,
    'id, usuario_id, telefono',
  );
  if (conCelular) {
    if (conCelular.usuario_id && conCelular.usuario_id !== cuenta.id)
      return sinPanel('celular_de_otro');
    await db
      .prepare('UPDATE agentes SET usuario_id = ? WHERE id = ? AND usuario_id IS NULL')
      .bind(cuenta.id, conCelular.id)
      .run();
    return avisar(conCelular.id);
  }

  const id = nuevoId();
  const lugar = d.lugar ?? {};
  const insertar = (correo: string) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO agentes (id, nombre, correo, telefono, idioma, zona_id, direccion, horario, usuario_id, lat, lng, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        cuenta.nombre,
        correo,
        cuenta.telefono,
        idioma,
        zona.id,
        lugar.direccion ?? '',
        lugar.horario ?? '',
        cuenta.id,
        lugar.lat ?? null,
        lugar.lng ?? null,
        d.actorId,
      )
      .run();
  // El correo es único en `agentes`: si otra cuenta del panel ya lo usa, va con la dirección interna.
  let r = await insertar(cuenta.correo || correoInterno(id));
  if (!r.meta.changes && cuenta.correo) r = await insertar(correoInterno(id));
  if (!r.meta.changes) {
    // Dos nombramientos a la vez: el otro ya la creó.
    const ya = await db
      .prepare('SELECT id FROM agentes WHERE usuario_id = ?')
      .bind(cuenta.id)
      .first<{ id: string }>();
    return ya ? sinPanel('listo', ya.id) : sinPanel('celular_de_otro');
  }
  return avisar(id);
}

/**
 * El estado del panel de un Gerente SIN escribir nada (para la lista del superadmin: mirar no
 * escribe). `agentesPorCelular` son las cuentas del panel que ya se le encontraron por su celular.
 */
export async function estadoPanelGerente(
  db: D1Database,
  usuarioId: string,
  agentesPorCelular: { id: string }[],
  tieneCelular: boolean,
): Promise<EstadoPanelGerente> {
  const suyo = await db
    .prepare('SELECT estado FROM agentes WHERE usuario_id = ? ORDER BY creado_en LIMIT 1')
    .bind(usuarioId)
    .first<{ estado: string }>();
  if (suyo) return suyo.estado === 'activo' ? 'listo' : 'suspendido';
  if (agentesPorCelular.length) return 'listo';
  return tieneCelular ? 'sin_panel' : 'sin_celular';
}
