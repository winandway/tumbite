import {
  type AlcancePermiso,
  PERMISOS_GERENTE_CONSTRUIDOS,
  PERMISO_KYC,
  type PapelGerencia,
  permisoGerente,
} from '@tumbite/compartido';
import { ErrorDatos } from './validar';
import type { QuienOpera } from './gerentesOperaciones';
import { exigirPalancaKyc, ponerKycGerente, ponerKycOperador, puedeKyc } from './palancaKyc';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia: «que nazca cerrado y que con el toggle yo
 * pueda poner qué ve y qué no ve cualquier gerente») — todos los países. La pieza ÚNICA de los
 * permisos por persona de la gerencia (Gerente de Zona y gerente de operaciones):
 *
 * - `exigirPermisoGerente` es LA función que lleva toda ruta protegida del panel del gerente. Sin
 *   fila encendida en `permisos_gerente`, 403 (`sin_permiso_gerente`): todo permiso nace cerrado.
 * - `ponerPermisoGerente` y `ponerPermisoMasivo` son las únicas escrituras; solo las llaman las rutas
 *   del superadministrador y cada cambio deja su fila en `auditoria_admin` (quién, a quién, qué,
 *   antes y después, cuándo).
 * - «kyc» (C-PALANCA-KYC) sigue viviendo en sus columnas `puede_kyc`, con sus valores de fábrica:
 *   aquí solo se lee y se mueve por sus mismas funciones. No hay migración de datos: nadie gana ni
 *   pierde la verificación de conductores por este cambio.
 * - Mirar no escribe: leer un permiso es una consulta.
 */
export const ERROR_SIN_PERMISO_GERENTE = 'sin_permiso_gerente';

export type Sujeto = { tipo: PapelGerencia; id: string };

/** Quién está en el panel: el gerente de operaciones de la sesión o el dueño del panel. */
export const sujetoDe = (a: Pick<QuienOpera, 'id' | 'operador'>): Sujeto =>
  a.operador ? { tipo: 'operaciones', id: a.operador.id } : { tipo: 'gerente', id: a.id };

type Fila = { permiso: string; activo: number; alcance: string };

async function filasDe(db: D1Database, s: Sujeto): Promise<Fila[]> {
  const { results } = await db
    .prepare(
      'SELECT permiso, activo, alcance FROM permisos_gerente WHERE sujeto_tipo = ? AND sujeto_id = ?',
    )
    .bind(s.tipo, s.id)
    .all<Fila>();
  return results;
}

const alcanceDe = (f: Fila | undefined): AlcancePermiso =>
  f?.alcance === 'pais' ? 'pais' : 'zonas';

/** ¿Lo tiene de verdad? Encendido, de su papel, construido y con el permiso del que depende. */
const inicial = (clave: string) =>
  ['ficha.estado', 'ficha.pago', 'ficha.corregir'].includes(clave) ? 1 : 0;
function resolver(
  clave: string,
  s: Sujeto,
  filas: Fila[],
  kyc: boolean,
): { activo: boolean; alcance: AlcancePermiso } {
  const p = permisoGerente(clave);
  if (!p || !p.construido || !p.papeles.includes(s.tipo))
    return { activo: false, alcance: 'zonas' };
  if (clave === PERMISO_KYC) return { activo: kyc, alcance: 'zonas' };
  const f = filas.find((x) => x.permiso === clave);
  if (Number(f?.activo ?? inicial(clave)) !== 1) return { activo: false, alcance: 'zonas' };
  if (p.requiere) {
    const base = resolver(p.requiere, s, filas, kyc);
    // El que depende de otro usa el alcance de ese otro (el contacto, el de los registros).
    return base.activo ? { activo: true, alcance: base.alcance } : base;
  }
  return { activo: true, alcance: p.conAlcancePais ? alcanceDe(f) : 'zonas' };
}

/** Lo que tiene encendido quien está en el panel (para que el panel esconda lo que no ve). */
export async function permisosDe(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador' | 'puede_kyc'>,
): Promise<Record<string, boolean>> {
  const s = sujetoDe(a);
  const filas = await filasDe(db, s);
  return Object.fromEntries(
    PERMISOS_GERENTE_CONSTRUIDOS.map((p) => [
      p.clave,
      resolver(p.clave, s, filas, puedeKyc(a)).activo,
    ]),
  );
}

export async function tienePermisoGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador' | 'puede_kyc'>,
  clave: string,
) {
  const s = sujetoDe(a);
  return resolver(clave, s, clave === PERMISO_KYC ? [] : await filasDe(db, s), puedeKyc(a));
}

/**
 * LA puerta de toda ruta protegida del panel del gerente. Devuelve el alcance con el que lo tiene.
 * Sin el permiso: 403, con un mensaje claro y su código.
 */
export async function exigirPermisoGerente(
  db: D1Database,
  a: Pick<QuienOpera, 'id' | 'operador' | 'puede_kyc'>,
  clave: string,
): Promise<{ alcance: AlcancePermiso }> {
  if (clave === PERMISO_KYC) {
    exigirPalancaKyc(a);
    return { alcance: 'zonas' };
  }
  const r = await tienePermisoGerente(db, a, clave);
  if (!r.activo)
    throw new ErrorDatos(
      'Tu cuenta no tiene permiso para ver esta sección. Si lo necesitas, pídeselo a Divoox.',
      undefined,
      403,
      ERROR_SIN_PERMISO_GERENTE,
    );
  return { alcance: r.alcance };
}

// ───────────────────────────── El superadministrador ─────────────────────────────

export type PersonaGerencia = {
  tipo: PapelGerencia;
  id: string;
  /** El panel al que pertenece (el suyo, o el de su Gerente si es de operaciones). */
  agenteId: string;
  nombre: string;
  /** Solo para el Gerente: ¿tiene hoy el cargo de Gerente de Zona? (si no, solo vende saldo). */
  esGerenteDeZona: boolean;
  /** De quién es el equipo (solo gerente de operaciones). */
  gerente: string | null;
  estado: string;
  otrasCiudades: string[];
  permisos: Record<string, boolean>;
  alcances: Record<string, AlcancePermiso>;
  /** C-DELEGAR-GERENTE: solo del Gerente: lo que Divoox no le deja pasar a su equipo. */
  sinDelegar?: string[];
};

export type CiudadGerencia = {
  zonaId: string;
  ciudad: string;
  pais: string;
  personas: PersonaGerencia[];
};

/** Todos los que tienen panel de gerencia, por ciudad y papel, con cada permiso construido. */
export async function listarGerencia(db: D1Database): Promise<CiudadGerencia[]> {
  const [ag, op, pe, ot] = await db.batch([
    db.prepare(
      `SELECT a.id, a.nombre, a.estado, a.puede_kyc, a.zona_id, z.nombre AS ciudad, z.pais,
              EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.usuario_id = a.usuario_id AND g.fin_en IS NULL) AS es_gerente
         FROM agentes a JOIN zonas z ON z.id = a.zona_id
        ORDER BY z.nombre, a.nombre`,
    ),
    db.prepare(
      `SELECT o.id, o.agente_id, o.nombre, o.estado, o.puede_kyc, a.nombre AS gerente
         FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
        WHERE o.estado != 'quitado' ORDER BY o.nombre`,
    ),
    db.prepare('SELECT sujeto_tipo, sujeto_id, permiso, activo, alcance FROM permisos_gerente'),
    db.prepare(
      `SELECT a.id, z.nombre FROM agentes a
         JOIN gerentes_zona g ON g.usuario_id = a.usuario_id AND g.fin_en IS NULL AND g.zona_id != a.zona_id
         JOIN zonas z ON z.id = g.zona_id ORDER BY z.nombre`,
    ),
  ]);
  type FilaAgente = {
    id: string;
    nombre: string;
    estado: string;
    puede_kyc: number;
    zona_id: string;
    ciudad: string;
    pais: string;
    es_gerente: number;
  };
  type FilaOperador = {
    id: string;
    agente_id: string;
    nombre: string;
    estado: string;
    puede_kyc: number;
    gerente: string;
  };
  const filas = new Map<string, Fila[]>();
  for (const f of (pe?.results ?? []) as (Fila & { sujeto_tipo: string; sujeto_id: string })[]) {
    const k = `${f.sujeto_tipo}:${f.sujeto_id}`;
    filas.set(k, [...(filas.get(k) ?? []), f]);
  }
  const otras = new Map<string, string[]>();
  for (const f of (ot?.results ?? []) as { id: string; nombre: string }[])
    otras.set(f.id, [...(otras.get(f.id) ?? []), f.nombre]);
  const estado = (s: Sujeto, kyc: boolean) => {
    const suyas = filas.get(`${s.tipo}:${s.id}`) ?? [];
    const permisos: Record<string, boolean> = {};
    const alcances: Record<string, AlcancePermiso> = {};
    for (const p of PERMISOS_GERENTE_CONSTRUIDOS) {
      if (!p.papeles.includes(s.tipo)) continue;
      // En la pantalla se ve la palanca tal como está guardada (aunque dependa de otra apagada).
      permisos[p.clave] =
        p.clave === PERMISO_KYC
          ? kyc
          : Number(suyas.find((x) => x.permiso === p.clave)?.activo ?? inicial(p.clave)) === 1;
      if (p.conAlcancePais) alcances[p.clave] = alcanceDe(suyas.find((x) => x.permiso === p.clave));
    }
    return { permisos, alcances };
  };
  const ciudades = new Map<string, CiudadGerencia>();
  const zonaDeAgente = new Map<string, string>();
  for (const a of (ag?.results ?? []) as FilaAgente[]) {
    zonaDeAgente.set(a.id, a.zona_id);
    const c = ciudades.get(a.zona_id) ?? {
      zonaId: a.zona_id,
      ciudad: a.ciudad,
      pais: a.pais.toUpperCase(),
      personas: [],
    };
    c.personas.push({
      tipo: 'gerente',
      id: a.id,
      agenteId: a.id,
      nombre: a.nombre,
      esGerenteDeZona: Number(a.es_gerente) === 1,
      gerente: null,
      estado: a.estado,
      otrasCiudades: otras.get(a.id) ?? [],
      ...estado({ tipo: 'gerente', id: a.id }, Number(a.puede_kyc) === 1),
      sinDelegar: (filas.get(`gerente:${a.id}`) ?? [])
        .filter((f) => f.permiso.startsWith('bloqueo:') && Number(f.activo) === 1)
        .map((f) => f.permiso.slice('bloqueo:'.length))
        .sort(),
    });
    ciudades.set(a.zona_id, c);
  }
  for (const o of (op?.results ?? []) as FilaOperador[]) {
    const c = ciudades.get(zonaDeAgente.get(o.agente_id) ?? '');
    if (!c) continue;
    c.personas.push({
      tipo: 'operaciones',
      id: o.id,
      agenteId: o.agente_id,
      nombre: o.nombre,
      esGerenteDeZona: false,
      gerente: o.gerente,
      estado: o.estado,
      otrasCiudades: [],
      ...estado({ tipo: 'operaciones', id: o.id }, Number(o.puede_kyc) === 1),
    });
  }
  return [...ciudades.values()];
}

function exigirEncendible(clave: string, tipo: PapelGerencia) {
  const p = permisoGerente(clave);
  if (!p) throw new ErrorDatos('Ese permiso no existe.', 'permiso', 404);
  if (!p.construido)
    throw new ErrorDatos(
      'Ese permiso todavía no tiene su pantalla: sigue cerrado para todos.',
      'permiso',
      409,
    );
  if (!p.papeles.includes(tipo))
    throw new ErrorDatos('Ese permiso no aplica a ese tipo de gerente.', 'permiso', 422);
  return p;
}

async function panelDe(db: D1Database, s: Sujeto) {
  const f =
    s.tipo === 'gerente'
      ? await db
          .prepare('SELECT id AS agente_id, nombre FROM agentes WHERE id = ?')
          .bind(s.id)
          .first<{ agente_id: string; nombre: string }>()
      : await db
          .prepare(
            "SELECT agente_id, nombre FROM gerentes_operaciones WHERE id = ? AND estado != 'quitado'",
          )
          .bind(s.id)
          .first<{ agente_id: string; nombre: string }>();
  if (!f) throw new ErrorDatos('Esa persona ya no tiene panel de gerencia.', undefined, 404);
  return f;
}

function sentencias(
  db: D1Database,
  actorId: string,
  s: Sujeto,
  panel: { agente_id: string; nombre: string },
  clave: string,
  activo: boolean,
  alcance: AlcancePermiso,
  antes: { activo: boolean; alcance: AlcancePermiso },
) {
  return [
    db
      .prepare(
        `INSERT INTO permisos_gerente (sujeto_tipo, sujeto_id, permiso, activo, alcance, cambiado_por)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(sujeto_tipo, sujeto_id, permiso) DO UPDATE SET
           activo = excluded.activo, alcance = excluded.alcance,
           cambiado_por = excluded.cambiado_por, cambiado_en = datetime('now')`,
      )
      .bind(s.tipo, s.id, clave, activo ? 1 : 0, alcance, actorId),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actorId,
        'gerente.permiso',
        `agente:${panel.agente_id}`,
        JSON.stringify({ permiso: clave, ...antes }),
        JSON.stringify({
          permiso: clave,
          activo,
          alcance,
          tipo: s.tipo,
          persona: s.id,
          nombre: panel.nombre,
        }),
      ),
  ];
}

/** El superadministrador enciende o apaga UN permiso de UNA persona. Deja su bitácora. */
export async function ponerPermisoGerente(
  db: D1Database,
  actorId: string,
  d: {
    tipo: PapelGerencia;
    id: string;
    permiso: string;
    activo: boolean;
    alcance?: AlcancePermiso;
  },
) {
  const p = exigirEncendible(d.permiso, d.tipo);
  const s: Sujeto = { tipo: d.tipo, id: d.id };
  const panel = await panelDe(db, s);
  // La verificación de conductores se mueve por su pieza de siempre (sus columnas y su bitácora).
  if (d.permiso === PERMISO_KYC) {
    if (s.tipo === 'gerente') await ponerKycGerente(db, actorId, s.id, d.activo);
    else await ponerKycOperador(db, actorId, panel.agente_id, s.id, d.activo);
    return { activo: d.activo, alcance: 'zonas' as AlcancePermiso };
  }
  const f = (await filasDe(db, s)).find((x) => x.permiso === d.permiso);
  const antes = { activo: Number(f?.activo ?? inicial(d.permiso)) === 1, alcance: alcanceDe(f) };
  const alcance: AlcancePermiso = p.conAlcancePais ? (d.alcance ?? antes.alcance) : 'zonas';
  await db.batch(sentencias(db, actorId, s, panel, d.permiso, d.activo, alcance, antes));
  return { activo: d.activo, alcance };
}

/**
 * Un permiso para TODOS los de una ciudad o de un papel, de una vez. Solo toca a quien cambia de
 * verdad, y cada persona queda en la bitácora con su propia fila. No cambia el alcance de nadie.
 */
export async function ponerPermisoMasivo(
  db: D1Database,
  actorId: string,
  d: { permiso: string; activo: boolean; zonaId?: string; papel?: PapelGerencia },
) {
  if (!d.zonaId && !d.papel)
    throw new ErrorDatos('Elige una ciudad o un tipo de gerente.', undefined, 422);
  const personas = (await listarGerencia(db))
    .filter((c) => !d.zonaId || c.zonaId === d.zonaId)
    .flatMap((c) => c.personas)
    .filter((x) => (!d.papel || x.tipo === d.papel) && x.estado === 'activo');
  let cambiados = 0;
  for (const x of personas) {
    const p = permisoGerente(d.permiso);
    if (!p?.papeles.includes(x.tipo)) continue;
    exigirEncendible(d.permiso, x.tipo);
    if (x.permisos[d.permiso] === d.activo) continue;
    await ponerPermisoGerente(db, actorId, {
      tipo: x.tipo,
      id: x.id,
      permiso: d.permiso,
      activo: d.activo,
    });
    cambiados++;
  }
  // Sin nadie a quien aplique, el permiso igual tiene que existir y estar construido.
  if (!personas.length) exigirEncendible(d.permiso, d.papel ?? 'gerente');
  return { cambiados, personas: personas.length };
}
