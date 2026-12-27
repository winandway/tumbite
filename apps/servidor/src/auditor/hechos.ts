import { quienPorMotivo } from './depende';
import type { Hecho } from './expediente';
import { aSql, DIA, HORA, ms } from './reglas';

/**
 * C-CAMILA-AUDITOR: lo que consta de cada cuenta, leído en lote (nunca una consulta por persona) y por el
 * índice de la cuenta. Solo SELECT, y solo las tablas de la lista cerrada (fuentes.ts). Cada consulta
 * corre únicamente si alguna cuenta tiene un tema que la necesita.
 */
export type Cuenta = {
  id: string;
  /** El correo de la cuenta: hay tickets que entran solo por él. */
  correo: string;
};

/** Qué cuenta, qué temas y qué tramo de tiempo (de `desde` a `hasta`, los dos incluidos). */
export type Pedido = {
  cuenta: Cuenta;
  temas: ReadonlySet<string>;
  desde: number;
  hasta: number;
};

/** Las cuentas enlazadas con enlace firme (`camila_personas.usuario_id`). Lo demás es todo de conductor. */
export async function leerCuentas(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, Cuenta>> {
  if (!ids.length) return new Map();
  const { results } = await db
    .prepare('SELECT id, correo FROM usuarios WHERE id IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(ids))
    .all<{ id: string; correo: string | null }>();
  return new Map(results.map((f) => [f.id, { id: f.id, correo: f.correo ?? '' }]));
}

type Poner = (cuenta: string, tema: string, h: Omit<Hecho, 'tema'>) => void;
const lista = (xs: readonly string[]) => JSON.stringify(xs);

/** Rechazado y conectado son dos filas distintas, cada una con su hora. */
async function leerConexiones(db: D1Database, pedidos: readonly Pedido[], poner: Poner) {
  const tramos = pedidos.map((p) => ({ c: p.cuenta.id, d: aSql(p.desde), h: aSql(p.hasta) }));
  const { results } = await db
    .prepare(
      `SELECT x.conductor_id AS cuenta, x.evento, x.motivo, x.detalle, x.veces, x.en
         FROM json_each(?1) j CROSS JOIN conexion_intentos x
           ON x.conductor_id = json_extract(j.value, '$.c')
          AND x.en >= json_extract(j.value, '$.d') AND x.en <= json_extract(j.value, '$.h')
        ORDER BY x.en, x.id`,
    )
    .bind(JSON.stringify(tramos))
    .all<{
      cuenta: string;
      evento: string;
      motivo: string;
      detalle: string | null;
      veces: number;
      en: string;
    }>();
  for (const f of results) {
    const en = ms(f.en);
    if (en === null) continue;
    const bien = f.evento === 'conectado';
    poner(f.cuenta, 'conectarse', {
      cosa: 'cuenta',
      lado: bien ? 'bien' : 'mal',
      clase: bien ? 'conexion' : 'rechazo_conexion',
      tabla: 'conexion_intentos',
      en,
      // Solo se anota al pasar de desconectado a conectado.
      ...(bien ? { antesMal: true } : { quien: quienPorMotivo(f.motivo, f.detalle) }),
      // Los rechazos iguales de los diez minutos siguientes solo suman en su fila, sin su hora.
      ...(!bien && Number(f.veces) > 1 ? { dudaHasta: en + HORA / 6 } : {}),
    });
  }
}

/** Cuántos días antes del asunto puede haberse pedido la recarga que reclama. */
export const DIAS_RECARGA = 30;

/** La misma recarga: pedida a una hora, atendida a otra. */
async function leerRecargas(db: D1Database, pedidos: readonly Pedido[], poner: Poner) {
  const tramos = pedidos.map((p) => ({
    c: p.cuenta.id,
    d: aSql(p.desde - DIAS_RECARGA * DIA),
    h: aSql(p.hasta),
  }));
  const { results } = await db
    .prepare(
      `SELECT x.conductor_id AS cuenta, x.id, x.estado, x.creado_en, x.atendida_en,
              EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas a
                       WHERE a.venta_id >= 'va-' || substr(x.agente_id, 1, 8) || '-' || x.id
                         AND a.venta_id < 'va-' || substr(x.agente_id, 1, 8) || '-' || x.id || '.') AS anulada
         FROM json_each(?1) j CROSS JOIN recargas_pago_movil x
           ON x.conductor_id = json_extract(j.value, '$.c')
          AND x.creado_en >= json_extract(j.value, '$.d') AND x.creado_en <= json_extract(j.value, '$.h')
        ORDER BY x.creado_en, x.id`,
    )
    .bind(JSON.stringify(tramos))
    .all<{
      cuenta: string;
      id: string;
      estado: string;
      creado_en: string;
      atendida_en: string | null;
      anulada: number;
    }>();
  for (const f of results) {
    const tabla = 'recargas_pago_movil';
    const pedida = ms(f.creado_en);
    const atendida = ms(f.atendida_en);
    if (pedida === null) continue;
    poner(f.cuenta, 'saldo_recarga', {
      cosa: f.id,
      lado: 'mal',
      espera: true,
      quien: 'equipo',
      clase: 'recarga_pedida',
      tabla,
      en: pedida,
    });
    if (atendida === null || f.estado === 'pendiente') continue;
    const bien = f.estado === 'aprobada';
    poner(f.cuenta, 'saldo_recarga', {
      cosa: f.id,
      lado: bien ? 'bien' : 'mal',
      clase: bien ? 'recarga_aprobada' : 'recarga_rechazada',
      tabla,
      en: atendida,
      // Le anularon una venta: ya había estado aprobada, y esa hora se reescribió.
      ...(bien ? { antesMal: Number(f.anulada) ? null : true } : {}),
    });
  }
}

type Documento = {
  cuenta: string;
  /** De quién es: del conductor o de uno de sus vehículos. */
  de: string;
  /** Con qué nombre lo anota la bitácora del equipo. */
  objeto: string;
  tipo: string;
  estado: string;
  motivo: string | null;
  creado_en: string;
  revisado_en: string | null;
};
type Decision = { objeto: string; antes: string | null; despues: string | null; creado_en: string };
type Papel = Documento & { tabla: string; creado: number };

/**
 * Los papeles del mismo tipo y del mismo dueño, uno detrás del otro: el que se volvió a subir sigue la historia
 * del que reemplazó. Uno que no está reemplazado termina la suya; si hay dos vigentes, son dos historias.
 */
function historias(papeles: readonly Papel[]): Papel[][] {
  const salida: Papel[][] = [];
  const abierta = new Map<string, Papel[]>();
  const reemplazado = (d: Papel) => d.estado === 'reemplazado';
  const enOrden = [...papeles].sort(
    (a, b) => a.creado - b.creado || Number(reemplazado(b)) - Number(reemplazado(a)),
  );
  for (const d of enOrden) {
    const llave = `${d.de} ${d.tipo}`;
    const suya = abierta.get(llave) ?? [];
    if (!suya.length) salida.push(suya);
    suya.push(d);
    abierta.set(llave, reemplazado(d) ? suya : []);
  }
  return salida;
}

/**
 * Cómo estuvo un papel desde que se subió hasta que lo reemplazó el siguiente (`hasta`), solo con lo que
 * consta: cada decisión de la bitácora o, si no hay ninguna, su fecha de revisión y su motivo.
 */
function estadosDe(d: Papel, decisiones: readonly Decision[], hasta: number | null) {
  const cosa = { tipo: d.tipo };
  const subido = { ...cosa, lado: 'mal', clase: 'documento_subido', tabla: d.tabla } as const;
  const salida: Omit<Hecho, 'tema' | 'cosa'>[] = [
    { ...subido, espera: true, quien: 'equipo', en: d.creado },
  ];
  const noConsta = (en: number) => salida.push({ ...subido, en, noConsta: true });
  let ultimo = d.creado;
  let quedo = '';
  for (const a of decisiones) {
    const en = ms(a.creado_en);
    if (en === null || (a.despues !== 'aprobado' && a.despues !== 'rechazado')) continue;
    // Una decisión sobre un papel que ya habían reemplazado no es de lo que está vigente.
    if (hasta !== null && en > hasta) continue;
    const bien = a.despues === 'aprobado';
    salida.push({
      ...cosa,
      lado: bien ? 'bien' : 'mal',
      clase: bien ? 'documento_aprobado' : 'documento_rechazado',
      tabla: 'auditoria_admin',
      en,
      ...(bien
        ? { antesMal: a.antes ? a.antes !== 'aprobado' : null }
        : { quien: 'persona' as const }),
    });
    ultimo = en;
    quedo = a.despues;
  }
  const vigente = d.estado !== 'reemplazado';
  if (quedo) {
    // Hoy no está como dice la bitácora: algo lo cambió sin anotarlo.
    if (vigente && quedo !== d.estado && (quedo === 'aprobado' || d.estado === 'aprobado'))
      noConsta(ultimo);
  } else {
    const revisado = ms(d.revisado_en);
    const enSuTiempo = revisado !== null && (hasta === null || revisado <= hasta);
    if (d.estado === 'aprobado')
      // Esa hora se reescribe: dice que está bien, no desde cuándo.
      salida.push({
        ...cosa,
        lado: 'bien',
        clase: 'documento_aprobado',
        tabla: d.tabla,
        en: revisado ?? d.creado,
        antesMal: null,
      });
    else if (enSuTiempo && (d.estado === 'rechazado' || (!vigente && d.motivo)))
      salida.push({
        ...cosa,
        lado: 'mal',
        clase: 'documento_rechazado',
        tabla: d.tabla,
        en: revisado,
        quien: 'persona',
      });
    else if (vigente ? d.estado !== 'pendiente' : revisado !== null) noConsta(revisado ?? ultimo);
  }
  // Lo reemplazaron sin subir otro: no consta cuándo.
  if (!vigente && hasta === null) noConsta(ultimo);
  return salida;
}

/** Cada papel: cuándo se subió, cada decisión que consta y cuándo se volvió a subir. */
async function leerDocumentos(db: D1Database, cuentas: readonly string[], poner: Poner) {
  const [propios, delVehiculo] = await db.batch<Documento>([
    db
      .prepare(
        `SELECT d.conductor_id AS cuenta, d.conductor_id AS de,
                'conductor:' || d.conductor_id || ':' || d.id AS objeto,
                d.tipo, d.estado, d.motivo, d.creado_en, d.revisado_en
           FROM conductor_documentos d
          WHERE d.conductor_id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(lista(cuentas)),
    db
      .prepare(
        `SELECT v.conductor_id AS cuenta, d.vehiculo_id AS de,
                'vehiculo:' || d.vehiculo_id || ':' || d.id AS objeto,
                d.tipo, d.estado, d.motivo, d.creado_en, d.revisado_en
           FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
          WHERE v.conductor_id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(lista(cuentas)),
  ]);
  const papeles = [
    ...(propios?.results ?? []).map((d) => ({ ...d, tabla: 'conductor_documentos' })),
    ...(delVehiculo?.results ?? []).map((d) => ({ ...d, tabla: 'vehiculo_documentos' })),
  ].flatMap((d) => {
    const creado = ms(d.creado_en);
    return creado === null ? [] : [{ ...d, creado }];
  });
  if (!papeles.length) return;
  const { results } = await db
    .prepare(
      `SELECT a.objeto, json_extract(a.antes_json, '$.estado') AS antes,
              json_extract(a.despues_json, '$.estado') AS despues, a.creado_en
         FROM json_each(?1) j CROSS JOIN auditoria_admin a ON a.objeto = j.value
        WHERE a.accion IN ('conductor.documento', 'vehiculo.documento') ORDER BY a.id`,
    )
    .bind(lista(papeles.map((d) => d.objeto)))
    .all<Decision>();
  for (const historia of historias(papeles)) {
    const cosa = historia[0]?.objeto ?? '';
    for (const [i, d] of historia.entries()) {
      const suyas = results.filter((x) => x.objeto === d.objeto);
      for (const h of estadosDe(d, suyas, historia[i + 1]?.creado ?? null))
        poner(d.cuenta, 'documentos_aprobacion', { ...h, cosa });
    }
  }
}

/** Lo que consta de esas cuentas, por cuenta. */
export async function leerHechos(
  db: D1Database,
  pedidos: readonly Pedido[],
): Promise<Map<string, Hecho[]>> {
  const porCuenta = new Map<string, Hecho[]>();
  const poner: Poner = (cuenta, tema, h) => {
    const suyos = porCuenta.get(cuenta);
    if (suyos) suyos.push({ ...h, tema });
    else porCuenta.set(cuenta, [{ ...h, tema }]);
  };
  const con = (tema: string) => pedidos.filter((p) => p.temas.has(tema));
  const conexion = con('conectarse');
  if (conexion.length) await leerConexiones(db, conexion, poner);
  const saldo = con('saldo_recarga');
  if (saldo.length) await leerRecargas(db, saldo, poner);
  const documentos = con('documentos_aprobacion');
  if (documentos.length)
    await leerDocumentos(
      db,
      documentos.map((p) => p.cuenta.id),
      poner,
    );
  return porCuenta;
}

/** De esas cuentas, las que hoy tienen un bloqueo puesto o un papel pedido de nuevo sin entregar. */
export async function leerFrenadas(
  db: D1Database,
  cuentas: readonly string[],
  ahora: number,
): Promise<ReadonlySet<string>> {
  if (!cuentas.length) return new Set();
  const r = await db.batch<{ cuenta: string }>([
    db
      .prepare(
        `SELECT DISTINCT b.conductor_id AS cuenta FROM conductor_bloqueos b
          WHERE b.conductor_id IN (SELECT value FROM json_each(?1))
            AND b.levantado_en IS NULL AND (b.hasta IS NULL OR b.hasta > ?2)`,
      )
      .bind(lista(cuentas), aSql(ahora)),
    db
      .prepare(
        `SELECT DISTINCT p.conductor_id AS cuenta FROM pedidos_reemplazo p
          WHERE p.conductor_id IN (SELECT value FROM json_each(?1)) AND p.resuelto_en IS NULL`,
      )
      .bind(lista(cuentas)),
  ]);
  return new Set(r.flatMap((x) => x.results.map((f) => f.cuenta)));
}
