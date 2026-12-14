import { perfilPasajeros } from '@tumbite/compartido';
import type { Env } from './env';
import {
  type Accion,
  type Alternativa,
  type Decision,
  type Medida,
  type Motivo,
  PB_SUBIDA,
  SEGUNDOS_ENTRE_MEDIDAS,
  SEGUNDOS_PRIMER_AVISO,
  decidir,
  medirBusqueda,
  mensajeFijo,
  minutosLlegada,
  ponerRellenos,
  rellenos,
  textoAccion,
} from './asistenteBusqueda';
import { redactarConIa } from './asistenteBusquedaIa';
import { SERVICIOS_DINAMICA } from './viajesDinamica';

/**
 * C-ASISTENTE-BUSQUEDA · lo que ve el pasajero (14 dic 2026). La app consulta su viaje cada 4
 * segundos; aquí se decide si toca medir otra vez (cada `SEGUNDOS_ENTRE_MEDIDAS`), se arma el mensaje
 * fijo en el momento (nunca se espera a la IA) y, si la situación cambió, la IA lo reescribe por
 * detrás (`waitUntil`). Escribe una fila por viaje y la pone al día como mucho cada 25 segundos
 * mientras busca (un viaje busca 10 minutos como mucho: unas 24 escrituras pequeñas por viaje).
 */

/** Lo que recibe la app en `viaje.asistente`. */
export type AsistentePublico = {
  /** Para «Reportar esta respuesta» y para saber que el mensaje cambió. */
  id: string;
  mensaje: string;
  motivo: Motivo;
  acciones: {
    accion: Accion;
    texto: string;
    /** Cambiar de servicio o subir la tarifa: la cotización que se pide al tocar. */
    cotizacionId?: string;
    servicio?: string;
    total?: number;
    moneda?: string;
  }[];
};

type Fila = {
  medido_hace: number;
  clave: string;
  motivo: Motivo;
  idioma: string;
  mensaje: string;
  acciones_json: string;
  alternativas_json: string;
  version: number;
};

const leerFila = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT CAST((julianday('now') - julianday(medido_en)) * 86400 AS INTEGER) AS medido_hace,
              clave, motivo, idioma, mensaje, acciones_json, alternativas_json, version
         FROM asistente_busqueda WHERE operacion_id = ?`,
    )
    .bind(id)
    .first<Fila>();

/** Lee un JSON guardado por este módulo; si viniera dañado, se anota y se sigue con lo de siempre. */
function leerJson<T>(texto: string, siFalla: T): T {
  try {
    return JSON.parse(texto) as T;
  } catch (e) {
    console.error('asistente de búsqueda: JSON dañado', String(e));
    return siFalla;
  }
}

function aPublico(id: string, f: Pick<Fila, 'mensaje' | 'motivo' | 'acciones_json' | 'version'>) {
  if (!f.mensaje) return null;
  const acciones = leerJson<AsistentePublico['acciones']>(f.acciones_json, []);
  return { id: `${id}:${f.version}`, mensaje: f.mensaje, motivo: f.motivo, acciones };
}

/** ¿La tarifa de este viaje todavía puede subir? (solo servicios con dinámica, por debajo del tope). */
async function subidaPosible(db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT o.servicio_id, c.multiplicador_pb, t.tope_dinamico_pb, z.pais,
              EXISTS (SELECT 1 FROM asistente_busqueda_cambios x WHERE x.operacion_nueva = o.id AND x.accion = 'subir_tarifa') AS ya_subio
         FROM operaciones o
         JOIN cotizaciones_viaje c ON c.operacion_id = o.id
         JOIN tarifas_viaje t ON t.id = c.tarifa_id
         JOIN zonas z ON z.id = o.zona_id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      servicio_id: string;
      multiplicador_pb: number;
      tope_dinamico_pb: number | null;
      pais: string;
      ya_subio: number;
    }>();
  if (!f || f.ya_subio === 1) return false;
  if (!(SERVICIOS_DINAMICA as readonly string[]).includes(f.servicio_id)) return false;
  const tope = Math.min(
    Number(f.tope_dinamico_pb ?? 10_000),
    perfilPasajeros(f.pais).carro.dinamica.topePb,
  );
  return Number(f.multiplicador_pb) + PB_SUBIDA <= tope;
}

/**
 * Prepara las cotizaciones de las acciones con precio (el precio que se muestra es EXACTAMENTE el que
 * se cobra al tocar). Una cotización vale 5 minutos; se vuelve a preparar solo si venció.
 */
async function prepararAlternativas(
  env: Env,
  db: D1Database,
  clienteId: string,
  id: string,
  m: Medida,
  d: Decision,
  previas: Alternativa[],
): Promise<Alternativa[]> {
  const quiere = d.acciones.filter(
    (a): a is Alternativa['accion'] => a === 'cambiar_servicio' || a === 'subir_tarifa',
  );
  if (!quiere.length) return [];
  const v = await db
    .prepare(
      `SELECT v.origen_lat, v.origen_lng, v.origen_direccion, v.destino_lat, v.destino_lng,
              v.destino_direccion, COALESCE(v.categoria, 'estandar') AS categoria, o.servicio_id
         FROM viajes v JOIN operaciones o ON o.id = v.operacion_id WHERE v.operacion_id = ?`,
    )
    .bind(id)
    .first<{
      origen_lat: number;
      origen_lng: number;
      origen_direccion: string;
      destino_lat: number;
      destino_lng: number;
      destino_direccion: string;
      categoria: string;
      servicio_id: string;
    }>();
  if (!v) return [];
  const { results: paradas } = await db
    .prepare(
      "SELECT lat, lng, direccion FROM paradas_viaje WHERE operacion_id = ? AND estado <> 'quitada' ORDER BY orden",
    )
    .bind(id)
    .all<{ lat: number; lng: number; direccion: string }>();
  const { cotizarParaCliente } = await import('./rutas/viajesPasajero');
  const ahora = Date.now();
  const listas: Alternativa[] = [];
  for (const accion of quiere) {
    const previa = previas.find((p) => p.accion === accion);
    if (previa && Date.parse(`${previa.venceEn.replace(' ', 'T')}Z`) - ahora > 60_000) {
      listas.push(previa);
      continue;
    }
    const servicio = accion === 'cambiar_servicio' ? m.otro?.servicio : v.servicio_id;
    if (!servicio) continue;
    try {
      const c = await cotizarParaCliente(
        env,
        db,
        clienteId,
        {
          servicio: servicio as 'moto',
          // Al cambiar de servicio, la categoría de siempre; al subir la tarifa, la del viaje.
          categoria: (accion === 'subir_tarifa' ? v.categoria : 'estandar') as 'estandar',
          origen: { lat: v.origen_lat, lng: v.origen_lng, direccion: v.origen_direccion },
          destino: { lat: v.destino_lat, lng: v.destino_lng, direccion: v.destino_direccion },
          paradas: paradas.map((p) => ({ lat: p.lat, lng: p.lng, direccion: p.direccion })),
          // Solo la app que muestra el asistente puede tocar estas cotizaciones: sabe mostrar la
          // tarifa de servicio aparte.
          tarifaServicio: true,
          ayudantes: 0,
        },
        null,
        accion === 'subir_tarifa' ? PB_SUBIDA : 0,
      );
      if (accion === 'subir_tarifa' && !c.subida) continue;
      listas.push({
        accion,
        servicio,
        cotizacionId: c.id,
        total: c.total,
        moneda: c.moneda,
        minutos: accion === 'cambiar_servicio' && m.otro ? minutosLlegada(m.otro.kmCercano) : null,
        venceEn: c.venceEn,
      });
    } catch (e) {
      // Sin precio para esa opción (la ciudad no la tiene, el trayecto no se puede): no se ofrece.
      console.warn('asistente de búsqueda: sin cotización', accion, String(e));
    }
  }
  return listas;
}

/**
 * El asistente del viaje para la app del pasajero. Null mientras no toca hablar (antes de los
 * primeros segundos, o si el viaje ya no busca).
 */
export async function asistenteDelViaje(
  env: Env,
  db: D1Database,
  esperar: ((p: Promise<unknown>) => void) | null,
  v: { id: string; estado: string; clienteId: string; idioma: 'es' | 'en' },
): Promise<AsistentePublico | null> {
  if (v.estado !== 'buscando') return null;
  const fila = await leerFila(db, v.id);
  if (fila && fila.idioma === v.idioma && fila.medido_hace < SEGUNDOS_ENTRE_MEDIDAS)
    return aPublico(v.id, fila);
  const m = await medirBusqueda(db, v.id);
  if (!m || m.segundos < SEGUNDOS_PRIMER_AVISO) return fila ? aPublico(v.id, fila) : null;
  const d = decidir(m, { subidaPosible: await subidaPosible(db, v.id) });
  const previas = fila ? leerJson<Alternativa[]>(fila.alternativas_json, []) : [];
  const alternativas = await prepararAlternativas(env, db, v.clienteId, v.id, m, d, previas);
  const igual =
    fila &&
    fila.clave === d.clave &&
    fila.idioma === v.idioma &&
    JSON.stringify(previas.map((a) => a.cotizacionId)) ===
      JSON.stringify(alternativas.map((a) => a.cotizacionId));
  if (igual) {
    // Nada cambió: solo se anota que se midió (el mensaje sigue siendo el mismo).
    await db
      .prepare("UPDATE asistente_busqueda SET medido_en = datetime('now') WHERE operacion_id = ?")
      .bind(v.id)
      .run();
    return aPublico(v.id, fila);
  }
  // Las acciones que de verdad se pueden tocar: las de precio, solo con su cotización lista.
  const hay = (a: Accion) =>
    a === 'cambiar_servicio' || a === 'subir_tarifa'
      ? alternativas.some((x) => x.accion === a)
      : true;
  const posibles = d.acciones.filter(hay);
  const acciones = posibles.length === 1 && posibles[0] === 'seguir_esperando' ? [] : posibles;
  const decision: Decision = { ...d, acciones };
  const r = rellenos(m, alternativas, v.idioma);
  const mensaje = ponerRellenos(
    mensajeFijo(decision, m, v.idioma, {
      cambio: alternativas.some((a) => a.accion === 'cambiar_servicio'),
      subida: alternativas.some((a) => a.accion === 'subir_tarifa'),
    }),
    r,
  );
  const botones = (lista: Accion[]) =>
    JSON.stringify(
      lista.map((a) => {
        const alt = alternativas.find((x) => x.accion === a);
        return {
          accion: a,
          texto: textoAccion(a, r, v.idioma),
          ...(alt
            ? {
                cotizacionId: alt.cotizacionId,
                servicio: alt.servicio,
                total: alt.total,
                moneda: alt.moneda,
              }
            : {}),
        };
      }),
    );
  const nueva = await db
    .prepare(
      `INSERT INTO asistente_busqueda (operacion_id, medido_en, clave, motivo, idioma, mensaje, fuente,
              acciones_json, alternativas_json, datos_json, version)
       VALUES (?1, datetime('now'), ?2, ?3, ?4, ?5, 'fijo', ?6, ?7, ?8, 1)
       ON CONFLICT(operacion_id) DO UPDATE SET medido_en = excluded.medido_en, clave = excluded.clave,
         motivo = excluded.motivo, idioma = excluded.idioma, mensaje = excluded.mensaje, fuente = 'fijo',
         acciones_json = excluded.acciones_json, alternativas_json = excluded.alternativas_json,
         datos_json = excluded.datos_json, version = asistente_busqueda.version + 1
       RETURNING version`,
    )
    .bind(
      v.id,
      decision.clave,
      decision.motivo,
      v.idioma,
      mensaje,
      botones(acciones),
      JSON.stringify(alternativas),
      JSON.stringify(m),
    )
    .first<{ version: number }>();
  const version = Number(nueva?.version ?? 1);
  // La IA reescribe el mensaje por detrás; si llega, la próxima consulta ya lo trae. Solo cuando
  // hay algo que decir de verdad (un problema con opciones o un motivo nuevo).
  if (esperar && decision.motivo !== 'buscando' && decision.motivo !== 'ofreciendo') {
    esperar(
      redactarConIa(env, db, m, decision, v.idioma)
        .then(async (red) => {
          if (!red) return;
          await db
            .prepare(
              `UPDATE asistente_busqueda SET mensaje = ?, acciones_json = ?, fuente = 'ia', version = version + 1
                WHERE operacion_id = ? AND version = ? AND clave = ?`,
            )
            .bind(
              ponerRellenos(red.mensaje, r),
              botones(red.acciones),
              v.id,
              version,
              decision.clave,
            )
            .run();
        })
        .catch((e: unknown) => console.error('asistente de búsqueda: redacción', String(e))),
    );
  }
  return aPublico(v.id, {
    mensaje,
    motivo: decision.motivo,
    acciones_json: botones(acciones),
    version,
  });
}

/**
 * El pasajero tocó una acción del asistente que cambia su viaje (pedir el otro servicio o subir la
 * tarifa): queda anotado, con la cotización usada, para el equipo y para no ofrecer dos subidas.
 */
export async function anotarCambio(
  db: D1Database,
  c: {
    anterior: string;
    nueva: string;
    accion: 'cambiar_servicio' | 'subir_tarifa';
    clienteId: string;
  },
) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO asistente_busqueda_cambios (operacion_anterior, operacion_nueva, accion, cliente_id)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(c.anterior, c.nueva, c.accion, c.clienteId)
    .run();
}
