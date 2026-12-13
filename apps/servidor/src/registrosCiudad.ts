import type { AlcancePermiso } from '@tumbite/compartido';
import { zonasDelAgente } from './agentes';
import type { QuienOpera } from './gerentesOperaciones';

/**
 * C-PALANCAS-GERENTE · «Ver registros de su ciudad» (12 dic 2026, Richard: «que vieran cuántos se
 * registraron hoy, cuántos ayer, los mismos datos que yo veo de los registros») — todos los países.
 *
 * Las cifras de registro de las ciudades de UN gerente: clientes, conductores y comercios de hoy,
 * ayer, siete y treinta días y el total; la curva de treinta días; cuántos confirmaron el celular y
 * cuántos conductores están aprobados; y la lista de los últimos registros (nombre, papel, ciudad y
 * fecha; celular y correo SOLO con su permiso aparte).
 *
 * - La ciudad sale SIEMPRE del gerente en la base: nunca de la petición (ni de la zona que el panel
 *   dice estar mirando). El gerente de operaciones ve la ciudad principal del panel de su Gerente.
 * - Solo cuentas reales (`es_prueba = 0`), con la misma regla de ciudad que «Campaña» del
 *   superadministrador (el conductor, por su ciudad de trabajo).
 * - Los días son los de la hora de SU ciudad (hoy empieza a su medianoche).
 * - Mirar no escribe: son consultas agregadas, en un solo viaje a la base.
 */
export const DIAS_CURVA_REGISTROS = 30;
export const TOPE_RECIENTES_REGISTROS = 50;

/** La ciudad de una cuenta, sobre `u` (igual que en Campaña; el comercio, por su tienda). */
const ZONA_SQL = `CASE u.rol
  WHEN 'repartidor' THEN COALESCE((SELECT r.zona_id FROM repartidores r WHERE r.usuario_id = u.id), u.zona_id)
  WHEN 'restaurante' THEN COALESCE((SELECT t.zona_id FROM restaurantes t WHERE t.dueno_id = u.id), u.zona_id)
  ELSE u.zona_id END`;

export type CifrasRegistro = {
  hoy: number;
  ayer: number;
  dias7: number;
  dias30: number;
  total: number;
  /** Cuántos de ese total confirmaron su celular. */
  celular: number;
};
type Grupo = {
  clientes: CifrasRegistro;
  conductores: CifrasRegistro & { aprobados: number };
  comercios: CifrasRegistro;
};
export type RegistrosCiudad = {
  alcance: AlcancePermiso;
  zonas: { id: string; nombre: string }[];
  /** El día de hoy en la hora de su ciudad. */
  hoy: string;
  totales: Grupo;
  porCiudad: ({ zonaId: string; ciudad: string } & Grupo)[];
  porDia: { dia: string; clientes: number; conductores: number; comercios: number }[];
  conContacto: boolean;
  recientes: {
    nombre: string;
    papel: 'cliente' | 'conductor' | 'comercio';
    ciudad: string;
    cuando: string;
    celularConfirmado: boolean;
    telefono?: string | null;
    correo?: string | null;
  }[];
};

const cifras = (): CifrasRegistro => ({
  hoy: 0,
  ayer: 0,
  dias7: 0,
  dias30: 0,
  total: 0,
  celular: 0,
});
const grupo = (): Grupo => ({
  clientes: cifras(),
  conductores: { ...cifras(), aprobados: 0 },
  comercios: cifras(),
});
const PAPEL = { cliente: 'clientes', repartidor: 'conductores', restaurante: 'comercios' } as const;
const NOMBRE_PAPEL = {
  cliente: 'cliente',
  repartidor: 'conductor',
  restaurante: 'comercio',
} as const;
type Rol = keyof typeof PAPEL;

/** Minutos que hay que sumarle a la hora del servidor (UTC) para tener la hora de esa ciudad. */
export function desfaseMinutos(zonaHoraria: string, ahora = new Date()): number {
  try {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(ahora);
    const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
    const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'));
    return Math.round((local - Math.floor(ahora.getTime() / 60_000) * 60_000) / 60_000);
  } catch {
    return 0;
  }
}

const diaDe = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Las ciudades que este gerente puede mirar, leídas de la base (no de la sesión ni de la petición):
 * las de su panel y sus cargos; el gerente de operaciones, la principal; con alcance «país», todas las
 * del país de su ciudad principal.
 */
export async function zonasDeRegistros(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  alcance: AlcancePermiso,
): Promise<{ zonas: { id: string; nombre: string }[]; zonaHoraria: string }> {
  const real = await db
    .prepare(
      `SELECT a.zona_id, a.usuario_id, z.nombre, z.pais, z.zona_horaria
         FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?`,
    )
    .bind(a.id)
    .first<{
      zona_id: string;
      usuario_id: string | null;
      nombre: string;
      pais: string;
      zona_horaria: string | null;
    }>();
  if (!real) return { zonas: [], zonaHoraria: 'America/Caracas' };
  const zonaHoraria = real.zona_horaria || 'America/Caracas';
  if (alcance === 'pais') {
    const { results } = await db
      .prepare('SELECT id, nombre FROM zonas WHERE pais = ? ORDER BY nombre')
      .bind(real.pais)
      .all<{ id: string; nombre: string }>();
    return { zonas: results, zonaHoraria };
  }
  if (a.operador) return { zonas: [{ id: real.zona_id, nombre: real.nombre }], zonaHoraria };
  return { zonas: await zonasDelAgente(db, real), zonaHoraria };
}

export async function leerRegistrosCiudad(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador'>,
  o: { alcance: AlcancePermiso; conContacto: boolean; ahora?: Date },
): Promise<RegistrosCiudad> {
  const ahora = o.ahora ?? new Date();
  const { zonas, zonaHoraria } = await zonasDeRegistros(db, a, o.alcance);
  const desfase = desfaseMinutos(zonaHoraria, ahora);
  const hoyMs = ahora.getTime() + desfase * 60_000;
  const hoy = diaDe(hoyMs);
  const ayer = diaDe(hoyMs - 86_400_000);
  const desde7 = diaDe(hoyMs - 6 * 86_400_000);
  const desde30 = diaDe(hoyMs - (DIAS_CURVA_REGISTROS - 1) * 86_400_000);
  const vacio: RegistrosCiudad = {
    alcance: o.alcance,
    zonas,
    hoy,
    totales: grupo(),
    porCiudad: [],
    porDia: [],
    conContacto: o.conContacto,
    recientes: [],
  };
  for (let i = DIAS_CURVA_REGISTROS - 1; i >= 0; i--)
    vacio.porDia.push({
      dia: diaDe(hoyMs - i * 86_400_000),
      clientes: 0,
      conductores: 0,
      comercios: 0,
    });
  if (!zonas.length) return vacio;

  const marcas = zonas.map((_, i) => `?${i + 6}`).join(', ');
  const ids = zonas.map((z) => z.id);
  const cuentas = `SELECT u.rol, u.nombre, u.telefono, u.correo, u.creado_en, u.activo,
                          date(u.creado_en, ?1) AS dia, ${ZONA_SQL} AS zona,
                          CASE WHEN u.telefono_verificado_en IS NOT NULL THEN 1 ELSE 0 END AS celular,
                          CASE WHEN u.rol = 'repartidor' AND EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = u.id AND k.estado = 'aprobado') THEN 1 ELSE 0 END AS aprobado
                     FROM usuarios u
                    WHERE u.rol IN ('cliente', 'repartidor', 'restaurante') AND u.es_prueba = 0`;
  const base = [`${desfase} minutes`, hoy, ayer, desde7, desde30, ...ids];
  const [porGrupo, curva, lista] = await db.batch([
    db
      .prepare(
        `WITH c AS (${cuentas})
         SELECT c.zona, c.rol, COUNT(*) AS total,
                SUM(c.dia = ?2) AS hoy, SUM(c.dia = ?3) AS ayer,
                SUM(c.dia >= ?4) AS dias7, SUM(c.dia >= ?5) AS dias30,
                SUM(c.celular) AS celular, SUM(c.aprobado) AS aprobados
           FROM c WHERE c.zona IN (${marcas}) GROUP BY c.zona, c.rol`,
      )
      .bind(...base),
    db
      .prepare(
        `WITH c AS (${cuentas})
         SELECT c.dia, c.rol, COUNT(*) AS n
           FROM c WHERE c.zona IN (${marcas}) AND c.dia >= ?5
          GROUP BY c.dia, c.rol`,
      )
      .bind(...base),
    db
      .prepare(
        `WITH c AS (${cuentas})
         SELECT c.nombre, c.rol, c.zona, c.creado_en, c.celular${o.conContacto ? ', c.telefono, c.correo' : ''}
           FROM c WHERE c.zona IN (${marcas}) AND COALESCE(c.activo, 1) = 1
          ORDER BY c.creado_en DESC LIMIT ${TOPE_RECIENTES_REGISTROS}`,
      )
      .bind(...base),
  ]);

  const n = (x: unknown) => Number(x ?? 0);
  const nombreDe = new Map(zonas.map((z) => [z.id, z.nombre]));
  const ciudades = new Map(
    zonas.map((z) => [z.id, { zonaId: z.id, ciudad: z.nombre, ...grupo() }]),
  );
  const sumar = (g: Grupo, f: Record<string, unknown>) => {
    const papel = PAPEL[f.rol as Rol];
    if (!papel) return;
    const c =
      papel === 'clientes' ? g.clientes : papel === 'conductores' ? g.conductores : g.comercios;
    c.hoy += n(f.hoy);
    c.ayer += n(f.ayer);
    c.dias7 += n(f.dias7);
    c.dias30 += n(f.dias30);
    c.total += n(f.total);
    c.celular += n(f.celular);
    if (papel === 'conductores') g.conductores.aprobados += n(f.aprobados);
  };
  for (const f of (porGrupo?.results ?? []) as Record<string, unknown>[]) {
    sumar(vacio.totales, f);
    const c = ciudades.get(String(f.zona));
    if (c) sumar(c, f);
  }
  const dias = new Map(vacio.porDia.map((d) => [d.dia, d]));
  for (const f of (curva?.results ?? []) as { dia: string; rol: Rol; n: number }[]) {
    const d = dias.get(f.dia);
    const papel = PAPEL[f.rol];
    if (!d || !papel) continue;
    if (papel === 'clientes') d.clientes += n(f.n);
    else if (papel === 'conductores') d.conductores += n(f.n);
    else d.comercios += n(f.n);
  }
  return {
    ...vacio,
    porCiudad: zonas.length > 1 ? [...ciudades.values()] : [],
    recientes: (
      (lista?.results ?? []) as {
        nombre: string;
        rol: Rol;
        zona: string;
        creado_en: string;
        celular: number;
        telefono?: string | null;
        correo?: string | null;
      }[]
    ).map((f) => ({
      nombre: f.nombre,
      papel: NOMBRE_PAPEL[f.rol],
      ciudad: nombreDe.get(f.zona) ?? '',
      cuando: f.creado_en,
      celularConfirmado: n(f.celular) === 1,
      ...(o.conContacto ? { telefono: f.telefono ?? null, correo: f.correo ?? null } : {}),
    })),
  };
}
