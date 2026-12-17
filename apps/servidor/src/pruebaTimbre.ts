import { CAPACIDAD_OFERTAS_BUCLE } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { avisoOfertaOperacion } from './operaciones';
import { guardarTickets } from './recibosAvisos';
import { leerSegundosOferta, segundosOfertaOperacion } from './tiempoOferta';

/**
 * C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia; nace en El Vigía, donde conductores conectados no
 * recibían ofertas o no les sonaban y nadie se enteraba) — todos los países, solo servidor y panel.
 *
 * «Probar timbre de la zona»: una oferta de PRUEBA a cada conductor de una ciudad con un servicio
 * activo, conectado o no. Llega por el MISMO camino que una oferta real: el mismo aviso al celular
 * (`notificar` + `avisoOfertaOperacion`, con su sonido, su canal y su vigencia) y la misma pantalla de
 * oferta de Driver (sale en `GET /conductor/operaciones/ofertas` con la forma de siempre). Funciona
 * con las apps ya instaladas: no cambia nada de Driver.
 *
 * Lo que NO es: no hay operación, ni viaje, ni oferta real (`ofertas_operacion`), ni cobro, ni
 * comisión, ni bono, ni conductor ocupado, ni puntos, ni tasa de aceptación. Vive solo en
 * `pruebas_timbre`; por eso nunca aparece en el historial de viajes ni en las métricas. Aceptar o
 * rechazar solo anota «Me llegó» (y los segundos que tardó); ignorarla no cuenta en su contra.
 *
 * Cuidados: nunca a quien está en un viaje u oferta real; si una oferta real le llega mientras la
 * prueba está abierta, la real manda y la prueba no se muestra; una prueba por conductor cada 24
 * horas, salvo «Repetir a los que faltan»; quien ya confirmó queda verificado y no la vuelve a
 * recibir ese día.
 */

/** Lo que Driver ve como id del viaje: nunca choca con el id de una operación real. */
export const PREFIJO_PRUEBA = 'ptb_';
export const esIdPrueba = (id: string) => id.startsWith(PREFIJO_PRUEBA);

/** Una prueba por conductor cada tantas horas (salvo «Repetir a los que faltan»). */
export const HORAS_ENTRE_PRUEBAS = 24;
/** Como mucho tantos conductores por botón (las ciudades piloto tienen decenas). */
export const TOPE_CONDUCTORES_PRUEBA = 1000;
/** «Repetir» no manda otra a quien recibió una hace menos de esto: el timbre no es spam. */
export const SEGUNDOS_MINIMOS_ENTRE_REPETICIONES = 60;

export const SERVICIOS_PRUEBA = ['moto', 'carro'] as const;
export type ServicioPrueba = (typeof SERVICIOS_PRUEBA)[number];

/** El texto que sale tal cual en el celular y en la pantalla de la oferta. */
export const TEXTO_PRUEBA = {
  es: {
    titulo: 'PRUEBA DE TIMBRE',
    cuerpo: 'PRUEBA DE TIMBRE · toca Aceptar para confirmar que te llegó',
    destino: 'No es un viaje real: no cobras ni pagas nada.',
  },
  en: {
    titulo: 'RING TEST',
    cuerpo: 'RING TEST · tap Accept to confirm you got it',
    destino: 'This is not a real ride: you are not paid or charged.',
  },
} as const;

/** El aviso al celular: el de una oferta real (sonido, canal, vigencia), con el texto de la prueba. */
export function avisoPrueba(idioma: string, servicio: string, id: string, segundos: number) {
  const real = avisoOfertaOperacion(idioma, servicio, 0, 'USD', Number.NaN, id, segundos);
  const t = idioma === 'en' ? TEXTO_PRUEBA.en : TEXTO_PRUEBA.es;
  return { ...real, titulo: t.titulo, cuerpo: t.cuerpo };
}

type Fila = {
  id: string;
  tanda: string;
  zona_id: string;
  servicio_id: string;
  conductor_id: string;
  creada_en: string;
  expira_en: string;
  repeticion: number;
  aviso_estado: string | null;
  version_app: string | null;
  canal_ofertas: number;
  vista_en: string | null;
  respuesta: 'aceptada' | 'rechazada' | null;
  respondida_en: string | null;
  segundos: number | null;
};

/** Los conductores de la ciudad con ese servicio activo (conectados o no) y por qué no se prueba a alguno. */
async function conductoresDeLaCiudad(db: D1Database, zonaId: string, servicio: string) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, r.conectado, r.pausado, r.ubicacion_en,
              (SELECT v.tipo FROM vehiculos v WHERE v.id = r.vehiculo_activo_id) AS vehiculo_tipo,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')) AS telefonos,
              (SELECT d.version FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor') ORDER BY d.visto_en DESC LIMIT 1) AS version_app,
              (SELECT MAX(d.visto_en) FROM dispositivos d WHERE d.usuario_id = u.id
                  AND (d.app IS NULL OR d.app = 'repartidor')) AS visto_en,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')
                  AND (',' || COALESCE(d.capacidades, '') || ',') LIKE '%,${CAPACIDAD_OFERTAS_BUCLE},%') AS con_canal,
              EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = u.id) AS ocupado,
              EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = u.id
                  AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
              OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = u.id AND f.estado = 'ofrecida') AS con_oferta_real
         FROM usuarios u
         JOIN repartidores r ON r.usuario_id = u.id
         JOIN preferencias_servicio p ON p.conductor_id = u.id AND p.servicio_id = ?2 AND p.activa = 1
        WHERE u.rol = 'repartidor' AND u.activo = 1 AND (r.zona_id = ?1 OR r.zona_base_id = ?1)
          AND (EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = u.id AND h.servicio_id = ?2
                         AND h.estado = 'aprobada' AND (h.vence_en IS NULL OR h.vence_en > datetime('now')))
               OR EXISTS (SELECT 1 FROM plazo_papeles pp WHERE pp.conductor_id = u.id
                         AND pp.estado = 'en_plazo' AND pp.vence_en > datetime('now')))
        ORDER BY u.nombre
        LIMIT ${TOPE_CONDUCTORES_PRUEBA}`,
    )
    .bind(zonaId, servicio)
    .all<{
      id: string;
      nombre: string;
      conectado: number | null;
      pausado: number | null;
      ubicacion_en: string | null;
      vehiculo_tipo: string | null;
      telefonos: number;
      version_app: string | null;
      visto_en: string | null;
      con_canal: number;
      ocupado: number;
      con_oferta_real: number;
    }>();
  return results ?? [];
}

/** La última prueba de cada conductor en las últimas 24 horas (la más reciente manda). */
async function ultimasPruebas(db: D1Database, zonaId: string, servicio: string) {
  const { results } = await db
    .prepare(
      `SELECT t.*, (t.expira_en > datetime('now')) AS abierta,
              (SELECT ar.estado FROM avisos_recibos ar WHERE ar.aviso_id = 'oferta:' || t.id || ':' || t.conductor_id || ':1'
                  ORDER BY CASE ar.estado WHEN 'entregado' THEN 0 WHEN 'enviado' THEN 1 ELSE 2 END LIMIT 1) AS recibo,
              (SELECT ar.error FROM avisos_recibos ar WHERE ar.aviso_id = 'oferta:' || t.id || ':' || t.conductor_id || ':1'
                  AND ar.estado = 'fallo' LIMIT 1) AS recibo_error
         FROM pruebas_timbre t
        WHERE t.zona_id = ?1 AND t.servicio_id = ?2 AND t.creada_en > datetime('now', ?3)
        ORDER BY t.creada_en DESC, t.id DESC
        LIMIT 5000`,
    )
    .bind(zonaId, servicio, `-${HORAS_ENTRE_PRUEBAS} hours`)
    .all<Fila & { abierta: number; recibo: string | null; recibo_error: string | null }>();
  const mas: Record<string, (typeof results)[number]> = {};
  const confirmaron = new Set<string>();
  for (const f of results ?? []) {
    if (f.respuesta) confirmaron.add(f.conductor_id);
    if (!mas[f.conductor_id]) mas[f.conductor_id] = f;
  }
  return { ultima: mas, confirmaron };
}

export type EstadoPrueba =
  | 'sin_probar'
  | 'verificado'
  | 'abierta'
  | 'vista'
  | 'aviso_llego'
  | 'sin_respuesta'
  | 'aviso_fallo'
  | 'sin_aviso'
  | 'ocupado';

export type FilaResultado = {
  conductorId: string;
  nombre: string;
  vehiculo: string | null;
  conectado: boolean;
  /** Minutos desde su última señal o última vez visto (null: nunca abrió la app). */
  haceMin: number | null;
  versionApp: string | null;
  /** ¿Su teléfono dijo tener el canal de ofertas (tono largo)? Lo único que el servidor sabe del sonido. */
  canalOfertas: boolean | null;
  estado: EstadoPrueba;
  /** Cuándo se le mandó la última prueba. */
  enviadaEn: string | null;
  /** Cuándo la app de Driver la trajo a la pantalla (la vio llegar). */
  vistaEn: string | null;
  /** Cuándo confirmó (Aceptar) y cuántos segundos tardó. */
  confirmadaEn: string | null;
  respuesta: 'aceptada' | 'rechazada' | null;
  segundos: number | null;
  /** Expo: 'entregado' | 'enviado' (esperando recibo) | 'fallo' | null. */
  recibo: string | null;
  reciboError: string;
  repeticion: number;
  /** La prueba sigue abierta (todavía puede tocar Aceptar). */
  abierta: boolean;
  /** Si hubo prueba confirmada en las últimas 24 horas (verificado hoy). */
  verificadoHoy: boolean;
};

const haceMin = (f: string | null) =>
  f ? Math.max(0, Math.round((Date.now() - Date.parse(`${f.replace(' ', 'T')}Z`)) / 60_000)) : null;

/** Lo que muestra la pantalla: cada conductor con el resultado de su prueba más reciente (24 h). */
export async function resultadoPruebaTimbre(db: D1Database, zonaId: string, servicio: string) {
  const [gente, { ultima, confirmaron }] = await Promise.all([
    conductoresDeLaCiudad(db, zonaId, servicio),
    ultimasPruebas(db, zonaId, servicio),
  ]);
  const filas: FilaResultado[] = gente.map((g) => {
    const p = ultima[g.id];
    const verificadoHoy = confirmaron.has(g.id);
    let estado: EstadoPrueba;
    if (!p) estado = g.ocupado || g.con_oferta_real ? 'ocupado' : 'sin_probar';
    else if (p.respuesta) estado = 'verificado';
    else if (verificadoHoy) estado = 'verificado';
    else if (p.aviso_estado === 'sin_telefono' || p.aviso_estado === 'no_enviado')
      estado = p.aviso_estado === 'sin_telefono' ? 'sin_aviso' : 'aviso_fallo';
    else if (p.recibo === 'fallo') estado = 'aviso_fallo';
    else if (p.abierta) estado = p.vista_en ? 'vista' : 'abierta';
    else if (p.vista_en) estado = 'vista';
    else if (p.recibo === 'entregado') estado = 'aviso_llego';
    else estado = 'sin_respuesta';
    const vistos = [g.ubicacion_en, g.visto_en].filter((x): x is string => !!x).sort();
    return {
      conductorId: g.id,
      nombre: g.nombre,
      vehiculo: g.vehiculo_tipo,
      conectado: Boolean(g.conectado),
      haceMin: haceMin(vistos.at(-1) ?? null),
      versionApp: g.version_app,
      canalOfertas: g.telefonos ? g.con_canal > 0 : null,
      estado: !g.telefonos && !p ? 'sin_aviso' : estado,
      enviadaEn: p?.creada_en ?? null,
      vistaEn: p?.vista_en ?? null,
      confirmadaEn: p?.respondida_en ?? null,
      respuesta: p?.respuesta ?? null,
      segundos: p?.segundos ?? null,
      recibo: p?.recibo ?? null,
      reciboError: p?.recibo_error ?? '',
      repeticion: p?.repeticion ?? 0,
      abierta: Boolean(p?.abierta) && !p?.respuesta,
      verificadoHoy,
    };
  });
  const cuenta = (e: EstadoPrueba) => filas.filter((f) => f.estado === e).length;
  const tanda = Object.values(ultima).sort((a, b) => b.creada_en.localeCompare(a.creada_en))[0];
  return {
    generadoEn: new Date().toISOString(),
    ultimaTanda: tanda?.tanda ?? null,
    ultimoEnvio: tanda?.creada_en ?? null,
    resumen: {
      total: filas.length,
      verificados: cuenta('verificado'),
      abiertas: cuenta('abierta') + cuenta('vista'),
      sinRespuesta: cuenta('sin_respuesta') + cuenta('aviso_llego'),
      sinAviso: cuenta('sin_aviso'),
      avisoFallo: cuenta('aviso_fallo'),
      ocupados: cuenta('ocupado'),
      sinProbar: cuenta('sin_probar'),
      faltan: filas.filter((f) => f.estado !== 'verificado' && f.estado !== 'ocupado').length,
    },
    conductores: filas,
  };
}

export type ModoPrueba = 'todos' | 'faltan';

export type EnvioPrueba = {
  tanda: string;
  enviadas: number;
  omitidos: {
    conductorId: string;
    motivo: 'ocupado' | 'prueba_reciente' | 'verificado' | 'abierta';
  }[];
};

/**
 * Manda la prueba. `todos`: a cada conductor de la ciudad que no tuvo una en 24 horas. `faltan`: a
 * quienes ya tuvieron una y no confirmaron (nunca a quien ya confirmó ese día ni a quien tiene una
 * abierta o recibió una hace menos de un minuto). En los dos, nunca a quien está en un viaje u oferta
 * real. Nunca lanza por un aviso que no sale: queda escrito en la prueba.
 */
export async function lanzarPruebaTimbre(
  env: Env,
  db: D1Database,
  a: { zonaId: string; servicio: ServicioPrueba; pais: string; modo: ModoPrueba; porId: string },
): Promise<EnvioPrueba> {
  const [gente, { ultima, confirmaron }, ajustes] = await Promise.all([
    conductoresDeLaCiudad(db, a.zonaId, a.servicio),
    ultimasPruebas(db, a.zonaId, a.servicio),
    leerSegundosOferta(db),
  ]);
  const segundos = segundosOfertaOperacion(a.servicio, a.pais, ajustes);
  const tanda = nuevoId();
  const omitidos: EnvioPrueba['omitidos'] = [];
  const elegidos: typeof gente = [];
  const ahora = Date.now();
  for (const g of gente) {
    const p = ultima[g.id];
    if (g.ocupado || g.con_oferta_real) {
      omitidos.push({ conductorId: g.id, motivo: 'ocupado' });
      continue;
    }
    if (confirmaron.has(g.id)) {
      omitidos.push({ conductorId: g.id, motivo: 'verificado' });
      continue;
    }
    if (a.modo === 'todos' && p) {
      omitidos.push({ conductorId: g.id, motivo: 'prueba_reciente' });
      continue;
    }
    if (a.modo === 'faltan' && !p) continue; // «Los que faltan» son los que ya la tuvieron y no respondieron.
    if (p && Date.parse(`${p.expira_en.replace(' ', 'T')}Z`) > ahora) {
      omitidos.push({ conductorId: g.id, motivo: 'abierta' });
      continue;
    }
    if (
      p &&
      ahora - Date.parse(`${p.creada_en.replace(' ', 'T')}Z`) <
        SEGUNDOS_MINIMOS_ENTRE_REPETICIONES * 1000
    ) {
      omitidos.push({ conductorId: g.id, motivo: 'prueba_reciente' });
      continue;
    }
    elegidos.push(g);
  }
  if (!elegidos.length) return { tanda, enviadas: 0, omitidos };
  const ids = elegidos.map(() => `${PREFIJO_PRUEBA}${nuevoId()}`);
  // Primero queda escrita (con su vencimiento), después sale el aviso: la app puede pedirla enseguida.
  await db.batch(
    elegidos.map((g, i) =>
      db
        .prepare(
          `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, creada_por,
                                       repeticion, version_app, canal_ofertas)
           VALUES (?1, ?2, ?3, ?4, ?5, datetime('now', ?6), ?7, ?8, ?9, ?10)`,
        )
        .bind(
          // eslint-disable-next-line security/detect-object-injection -- `i` es el índice del propio recorrido
          ids[i],
          tanda,
          a.zonaId,
          a.servicio,
          g.id,
          `+${segundos} seconds`,
          a.porId,
          a.modo === 'faltan' ? 1 : 0,
          g.version_app,
          g.con_canal > 0 ? 1 : 0,
        ),
    ),
  );
  for (const [i, g] of elegidos.entries()) {
    // eslint-disable-next-line security/detect-object-injection -- `i` es el índice del propio recorrido
    const id = ids[i]!;
    try {
      // EL mismo camino que una oferta real (operaciones.ts · avisarOferta): `notificar` con el aviso
      // de oferta, y el ticket de Expo guardado con la misma clave «oferta:<viaje>:<conductor>:<vuelta>».
      const r = await notificar(env, db, { id: g.id, app: 'repartidor' }, (idioma) =>
        avisoPrueba(idioma, a.servicio, id, segundos),
      );
      const estado =
        r.tickets.length || r.enviados ? 'enviado' : r.telefonos ? 'no_enviado' : 'sin_telefono';
      await db
        .prepare('UPDATE pruebas_timbre SET aviso_estado = ? WHERE id = ?')
        .bind(estado, id)
        .run();
      await guardarTickets(
        db,
        `oferta:${id}:${g.id}:1`,
        r.tickets.map((t) => ({ ...t, usuarioId: g.id })),
      );
    } catch (x) {
      console.error('prueba de timbre: aviso', x);
      await db
        .prepare("UPDATE pruebas_timbre SET aviso_estado = 'no_enviado' WHERE id = ?")
        .bind(id)
        .run()
        .catch(() => undefined);
    }
  }
  return { tanda, enviadas: elegidos.length, omitidos };
}

/** La sentencia que lee las pruebas abiertas de un conductor (viaja en el mismo lote que sus ofertas). */
export const sqlPruebasAbiertas = `SELECT t.id, t.servicio_id, t.expira_en, t.vista_en,
        CAST(ROUND((julianday(t.expira_en) - julianday('now')) * 86400) AS INTEGER) AS segundos_restantes,
        CAST(ROUND((julianday(t.expira_en) - julianday(t.creada_en)) * 86400) AS INTEGER) AS segundos_totales,
        d.lat AS yo_lat, d.lng AS yo_lng
   FROM pruebas_timbre t LEFT JOIN repartidores d ON d.usuario_id = t.conductor_id
  WHERE t.conductor_id = ? AND t.respuesta IS NULL AND t.expira_en > datetime('now')
  ORDER BY t.creada_en DESC LIMIT 1`;

type PruebaAbierta = {
  id: string;
  servicio_id: string;
  expira_en: string;
  vista_en: string | null;
  segundos_restantes: number | null;
  segundos_totales: number | null;
  yo_lat: number | null;
  yo_lng: number | null;
};

/**
 * La prueba abierta como la oferta de siempre (la misma forma de `GET /conductor/operaciones/ofertas`),
 * sin precio. La ubicación de recogida es la del propio conductor, para que Driver no muestre un punto
 * lejano ni un mapa vacío. Las apps ya instaladas la dibujan sin cambios.
 */
export function ofertaDePrueba(f: PruebaAbierta, idioma: 'es' | 'en') {
  const t = idioma === 'en' ? TEXTO_PRUEBA.en : TEXTO_PRUEBA.es;
  const aqui = { lat: Number(f.yo_lat ?? 0), lng: Number(f.yo_lng ?? 0) };
  return {
    operacionId: f.id,
    vehiculoId: '',
    servicioId: f.servicio_id,
    gananciaCentavos: 0,
    tarifaServicio: 0,
    comisionDivoox: 0,
    moneda: 'USD',
    expiraEn: f.expira_en,
    segundosRestantes: Math.max(0, Number(f.segundos_restantes ?? 0)),
    segundosTotales: Math.max(0, Number(f.segundos_totales ?? 0)) || undefined,
    origen: t.cuerpo,
    destino: t.destino,
    origenPunto: aqui,
    destinoPunto: aqui,
    recogidaM: 0,
    viajeM: null,
    viajeS: null,
    metodoPago: 'efectivo',
    pasajeros: 1,
    regaloDivoox: 0,
    saldoDivoox: 0,
    enMano: null,
    partes: null,
    categoria: 'estandar',
    ayudantes: 0,
    frio: null,
    multiplicadorPb: 10_000,
    precioZona: false,
    idaVuelta: false,
    paradas: [] as string[],
    programadoPara: null,
    deConfianza: false,
    clienteNombre: null,
    directo: false,
    viajeFijo: false,
    menor: null,
    paraOtro: null,
  };
}

/** Anota que la app la trajo a la pantalla (una sola vez, solo la primera vez que se trae). */
export async function marcarPruebaVista(db: D1Database, conductorId: string) {
  await db
    .prepare(
      "UPDATE pruebas_timbre SET vista_en = datetime('now') WHERE conductor_id = ? AND vista_en IS NULL AND respuesta IS NULL AND expira_en > datetime('now')",
    )
    .bind(conductorId)
    .run()
    .catch((e: unknown) => console.error('prueba de timbre: no se pudo marcar como vista', e));
}

export type RespuestaPrueba = 'aceptada' | 'rechazada';

/**
 * «Me llegó»: el conductor tocó Aceptar (o Rechazar: también la tuvo delante). Solo escribe en la
 * prueba. Devuelve false si esa prueba no es de este conductor o ya venció; un segundo toque (o un
 * reintento) de la misma respuesta responde que sí sin tocar nada.
 */
export async function responderPrueba(
  db: D1Database,
  id: string,
  conductorId: string,
  respuesta: RespuestaPrueba,
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE pruebas_timbre
          SET respuesta = ?3, respondida_en = datetime('now'),
              segundos = MAX(0, CAST(ROUND((julianday('now') - julianday(creada_en)) * 86400) AS INTEGER)),
              vista_en = COALESCE(vista_en, datetime('now'))
        WHERE id = ?1 AND conductor_id = ?2 AND respuesta IS NULL AND expira_en > datetime('now')`,
    )
    .bind(id, conductorId, respuesta)
    .run();
  if (Number(r.meta?.changes ?? 0) > 0) return true;
  const ya = await db
    .prepare('SELECT respuesta FROM pruebas_timbre WHERE id = ? AND conductor_id = ?')
    .bind(id, conductorId)
    .first<{ respuesta: string | null }>();
  return ya?.respuesta === respuesta;
}

/** Para el toque del aviso: ¿sigue abierta esa prueba? (misma respuesta que una oferta disponible). */
export async function pruebaDisponible(db: D1Database, id: string, conductorId: string) {
  const f = await db
    .prepare(
      "SELECT 1 AS ok FROM pruebas_timbre WHERE id = ? AND conductor_id = ? AND respuesta IS NULL AND expira_en > datetime('now')",
    )
    .bind(id, conductorId)
    .first();
  return Boolean(f);
}
