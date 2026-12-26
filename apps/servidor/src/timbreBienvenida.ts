import { CAPACIDAD_TIMBRE_BIENVENIDA } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import {
  PREFIJO_PRUEBA,
  SERVICIOS_PRUEBA,
  type ServicioPrueba,
  avisarUnaPrueba,
} from './pruebaTimbre';
import { leerSegundosOferta, segundosOfertaOperacion } from './tiempoOferta';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Richard: «la prueba de timbre es una buena idea, pero no para hacerla de forma masiva… cuando una
 * persona crea una cuenta… la aplicación tiene que estar preparada para hacer una prueba de timbre…
 * decirle: te vamos a mandar una oferta en unos 20 segundos, prepárate, y comienzas a contarle 1, 2, 3,
 * ¡pam! … tiene que estar registrada: de qué funcionó, qué no funcionó, le llegó… hay que hacerlo en
 * caliente».
 *
 * Una prueba de UN conductor, pedida por él mismo desde su app, con la cuenta ya aprobada y estando
 * CONECTADO. Reutiliza `pruebas_timbre` (la misma oferta de prueba, el mismo aviso, el mismo
 * «Aceptar = Me llegó») y deja su registro: si el aviso salió, si llegó, si la app la mostró, si la
 * aceptó y en cuántos segundos, con la versión de la app. Sin viaje, ni oferta real, ni cobro, ni
 * comisión, ni bono (los de C-PRUEBA-TIMBRE).
 *
 * Dos pasos, para que la cuenta regresiva sea de la app y el ¡pam! caiga a los 20 segundos:
 *  1. `iniciarTimbreBienvenida`: anota el intento («programada», invisible para la app) y devuelve la
 *     cuenta regresiva.
 *  2. `lanzarTimbreBienvenida`: al llegar a cero la app lo pide; el servidor manda el aviso y abre la
 *     oferta de prueba. Si la app se cierra a mitad de la cuenta, el intento queda «abandonada» y no
 *     cuenta como fallo.
 *
 * Lo que sale en las tarjetas de las apps y en la ficha del panel viene de `estadoTimbreBienvenida` y
 * `timbreDeConductor`: el mismo diagnóstico en los dos lados.
 */

export const SEGUNDOS_CUENTA_REGRESIVA = 20;
/** La app puede cerrar la cuenta unos segundos antes por su reloj; menos de esto es pedir de más. */
export const SEGUNDOS_MINIMOS_CUENTA = 14;
/** Un intento que no se lanzó en tanto tiempo se da por abandonado. */
export const MINUTOS_MAXIMOS_CUENTA = 3;
export const INTENTOS_POR_DIA = 8;
export const ESPERA_ENTRE_INTENTOS_S = 20;
/** Las pruebas de bienvenida llevan este prefijo en su `tanda` (así no se mezclan con las de la ciudad). */
export const PREFIJO_TANDA_BIENVENIDA = 'bv_';

/** Por qué no se puede hacer la prueba ahora. */
export type MotivoNo =
  | 'no_conductor'
  | 'cuenta_sin_aprobar'
  | 'desconectado'
  | 'ocupado'
  | 'sin_servicio'
  | 'sin_zona'
  | 'muchos_intentos'
  | 'muy_pronto';

/** Qué pasó con un intento (lo que la app y el panel traducen a palabras). */
export type Diagnostico =
  | 'ok'
  | 'esperando'
  | 'en_curso'
  | 'sin_aviso'
  | 'aviso_fallo'
  | 'aviso_llego_sin_oferta'
  | 'vista_sin_aceptar'
  | 'sin_senal'
  | 'abandonada';

export type FilaIntento = {
  id: string;
  tanda: string;
  servicio_id: string;
  creada_en: string;
  expira_en: string;
  aviso_estado: string | null;
  version_app: string | null;
  canal_ofertas: number;
  vista_en: string | null;
  respuesta: 'aceptada' | 'rechazada' | null;
  respondida_en: string | null;
  segundos: number | null;
  recibo: string | null;
  recibo_error: string | null;
  abierta: number;
  edad_s: number;
};

const SQL_INTENTOS = `SELECT t.id, t.tanda, t.servicio_id, t.creada_en, t.expira_en, t.aviso_estado, t.version_app,
        t.canal_ofertas, t.vista_en, t.respuesta, t.respondida_en, t.segundos,
        (t.expira_en > datetime('now')) AS abierta,
        CAST(ROUND((julianday('now') - julianday(t.creada_en)) * 86400) AS INTEGER) AS edad_s,
        (SELECT ar.estado FROM avisos_recibos ar WHERE ar.aviso_id = 'oferta:' || t.id || ':' || t.conductor_id || ':1'
            ORDER BY CASE ar.estado WHEN 'entregado' THEN 0 WHEN 'enviado' THEN 1 ELSE 2 END LIMIT 1) AS recibo,
        (SELECT ar.error FROM avisos_recibos ar WHERE ar.aviso_id = 'oferta:' || t.id || ':' || t.conductor_id || ':1'
            AND ar.estado = 'fallo' LIMIT 1) AS recibo_error
   FROM pruebas_timbre t
  WHERE t.conductor_id = ?1 AND t.creada_en > datetime('now', ?2)
  ORDER BY t.creada_en DESC, t.id DESC LIMIT 20`;

/** El diagnóstico de un intento: una sola función para la app, la ficha y las pruebas. */
export function diagnosticoDe(f: FilaIntento): Diagnostico {
  if (f.respuesta) return 'ok';
  if (f.aviso_estado === 'programada')
    return f.edad_s <= MINUTOS_MAXIMOS_CUENTA * 60 ? 'esperando' : 'abandonada';
  // C-CARRERA-DE-PRUEBA: una oferta de verdad la tapó («interrumpida»); no dice nada de su celular.
  if (f.aviso_estado === 'abandonada' || f.aviso_estado === 'interrumpida') return 'abandonada';
  if (f.abierta && f.aviso_estado !== 'sin_telefono' && f.aviso_estado !== 'no_enviado')
    return 'en_curso';
  if (f.aviso_estado === 'sin_telefono') return 'sin_aviso';
  if (f.aviso_estado === 'no_enviado' || f.recibo === 'fallo') return 'aviso_fallo';
  if (f.vista_en) return 'vista_sin_aceptar';
  if (f.recibo === 'entregado') return 'aviso_llego_sin_oferta';
  return 'sin_senal';
}

/** Lo que la persona debe revisar según lo que falló (las apps lo traducen a su idioma). */
export function queRevisar(
  d: Diagnostico,
): ('notificaciones' | 'sonido' | 'bateria' | 'internet')[] {
  switch (d) {
    case 'sin_aviso':
    case 'aviso_fallo':
      return ['notificaciones', 'internet'];
    case 'aviso_llego_sin_oferta':
      return ['sonido', 'bateria', 'internet'];
    case 'sin_senal':
      return ['notificaciones', 'bateria', 'internet'];
    case 'vista_sin_aceptar':
      return ['sonido'];
    default:
      return [];
  }
}

export type IntentoVisible = {
  id: string;
  diagnostico: Diagnostico;
  servicio: string;
  creadaEn: string;
  /** La oferta de prueba sigue abierta: puede tocar Aceptar. */
  abierta: boolean;
  vistaEn: string | null;
  confirmadaEn: string | null;
  segundos: number | null;
  versionApp: string | null;
  canalOfertas: boolean;
  recibo: string | null;
  reciboError: string;
  revisar: ReturnType<typeof queRevisar>;
};

const visible = (f: FilaIntento): IntentoVisible => {
  const d = diagnosticoDe(f);
  return {
    id: f.id,
    diagnostico: d,
    servicio: f.servicio_id,
    creadaEn: f.creada_en,
    abierta: Boolean(f.abierta) && !f.respuesta,
    vistaEn: f.vista_en,
    confirmadaEn: f.respondida_en,
    segundos: f.segundos,
    versionApp: f.version_app,
    canalOfertas: f.canal_ofertas > 0,
    recibo: f.recibo,
    reciboError: f.recibo_error ?? '',
    revisar: queRevisar(d),
  };
};

async function intentosDe(db: D1Database, conductorId: string, desde = '-30 days') {
  const { results } = await db.prepare(SQL_INTENTOS).bind(conductorId, desde).all<FilaIntento>();
  return results ?? [];
}

type Contexto = {
  rol: string;
  activo: number;
  conectado: number | null;
  activada: string | null;
  zona: string | null;
  pais: string | null;
  ocupado: number;
  con_oferta_real: number;
  servicios: string | null;
  vehiculo_tipo: string | null;
  version_app: string | null;
  con_canal: number;
  soporta: number;
};

async function contextoDe(db: D1Database, id: string): Promise<Contexto | null> {
  return db
    .prepare(
      `SELECT u.rol, u.activo, r.conectado, r.activacion_avisada_en AS activada,
              COALESCE(r.zona_id, r.zona_base_id) AS zona,
              (SELECT z.pais FROM zonas z WHERE z.id = COALESCE(r.zona_id, r.zona_base_id)) AS pais,
              EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = u.id) AS ocupado,
              (EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = u.id
                          AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
               OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = u.id AND f.estado = 'ofrecida')) AS con_oferta_real,
              (SELECT group_concat(p.servicio_id) FROM preferencias_servicio p
                WHERE p.conductor_id = u.id AND p.activa = 1) AS servicios,
              (SELECT v.tipo FROM vehiculos v WHERE v.id = r.vehiculo_activo_id) AS vehiculo_tipo,
              (SELECT d.version FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor') ORDER BY d.visto_en DESC LIMIT 1) AS version_app,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')
                  AND (',' || COALESCE(d.capacidades, '') || ',') LIKE '%,ofertas-bucle,%') AS con_canal,
              (SELECT COUNT(*) FROM dispositivos d WHERE d.usuario_id = u.id AND d.activo = 1
                  AND (d.app IS NULL OR d.app = 'repartidor')
                  AND (',' || COALESCE(d.capacidades, '') || ',') LIKE '%,${CAPACIDAD_TIMBRE_BIENVENIDA},%') AS soporta
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id = ?`,
    )
    .bind(id)
    .first<Contexto>();
}

/** ¿Algún teléfono activo de este conductor trae la tarjeta de la prueba? (lo dice con su capacidad). */
export async function tieneTarjetaDeTimbre(db: D1Database, conductorId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM dispositivos d WHERE d.usuario_id = ? AND d.activo = 1
          AND (d.app IS NULL OR d.app = 'repartidor')
          AND (',' || COALESCE(d.capacidades, '') || ',') LIKE '%,${CAPACIDAD_TIMBRE_BIENVENIDA},%' LIMIT 1`,
    )
    .bind(conductorId)
    .first();
  return Boolean(f);
}

/** El servicio con el que se prueba: el del vehículo activo si es Moto o Carro; si no, el primero activo. */
export function servicioDe(
  c: Pick<Contexto, 'servicios' | 'vehiculo_tipo'>,
): ServicioPrueba | null {
  const activos = (c.servicios ?? '').split(',');
  const delVehiculo =
    c.vehiculo_tipo === 'carro' ? 'carro' : c.vehiculo_tipo === 'moto' ? 'moto' : null;
  if (delVehiculo && activos.includes(delVehiculo)) return delVehiculo;
  return SERVICIOS_PRUEBA.find((s) => activos.includes(s)) ?? null;
}

export type EstadoTimbreBienvenida = {
  /** ¿Se puede hacer la prueba ahora mismo? */
  puede: boolean;
  motivoNo: MotivoNo | null;
  /** Ya confirmó alguna vez («Me llegó»): la fecha y los segundos del último éxito. */
  verificado: { en: string; segundos: number | null } | null;
  /** La tarjeta de bienvenida: puede, y todavía no confirmó nunca. */
  mostrarTarjeta: boolean;
  segundosCuenta: number;
  /** El último intento (si es de hace menos de 10 minutos): para seguir la prueba en curso. */
  intento: IntentoVisible | null;
};

/** Lo que la app necesita para su tarjeta y su pantalla de Ajustes. Mirar no escribe nada. */
export async function estadoTimbreBienvenida(
  db: D1Database,
  conductorId: string,
): Promise<EstadoTimbreBienvenida> {
  const [c, filas] = await Promise.all([contextoDe(db, conductorId), intentosDe(db, conductorId)]);
  const motivo = motivoNo(c, filas);
  const ok = filas.find((f) => f.respuesta);
  const ultimo = filas[0];
  const reciente = ultimo && ultimo.edad_s <= 10 * 60 ? visible(ultimo) : null;
  const verificado = ok ? { en: ok.respondida_en ?? ok.creada_en, segundos: ok.segundos } : null;
  return {
    puede: motivo === null,
    motivoNo: motivo,
    verificado,
    mostrarTarjeta: motivo === null && !verificado,
    segundosCuenta: SEGUNDOS_CUENTA_REGRESIVA,
    intento: reciente && reciente.diagnostico !== 'abandonada' ? reciente : null,
  };
}

function motivoNo(c: Contexto | null, filas: FilaIntento[]): MotivoNo | null {
  if (!c || c.rol !== 'repartidor' || !c.activo) return 'no_conductor';
  if (!c.activada) return 'cuenta_sin_aprobar';
  if (!c.conectado) return 'desconectado';
  if (c.ocupado || c.con_oferta_real) return 'ocupado';
  if (!servicioDe(c)) return 'sin_servicio';
  if (!c.zona) return 'sin_zona';
  const hoy = filas.filter((f) => f.edad_s <= 24 * 3600 && f.aviso_estado !== 'abandonada');
  if (hoy.length >= INTENTOS_POR_DIA) return 'muchos_intentos';
  const ultima = filas[0];
  if (
    ultima &&
    ultima.aviso_estado !== 'programada' &&
    ultima.edad_s < ESPERA_ENTRE_INTENTOS_S &&
    !ultima.respuesta
  )
    return 'muy_pronto';
  return null;
}

export type ResultadoIniciar =
  | { ok: true; id: string; segundos: number; servicio: ServicioPrueba }
  | { ok: false; motivo: MotivoNo };

/** Paso 1: anota el intento y arranca la cuenta regresiva. Los intentos sin lanzar de antes se abandonan. */
export async function iniciarTimbreBienvenida(
  db: D1Database,
  conductorId: string,
): Promise<ResultadoIniciar> {
  const [c, filas] = await Promise.all([contextoDe(db, conductorId), intentosDe(db, conductorId)]);
  // Un intento «programada» que ya no se va a lanzar (cuenta cerrada, app cerrada) no estorba al siguiente.
  const pendientes = filas.filter((f) => f.aviso_estado === 'programada');
  const libres = filas.filter((f) => f.aviso_estado !== 'programada');
  const motivo = motivoNo(c, libres);
  if (motivo || !c) return { ok: false, motivo: motivo ?? 'no_conductor' };
  const servicio = servicioDe(c);
  if (!servicio || !c.zona) return { ok: false, motivo: 'sin_servicio' };
  if (pendientes.length)
    await db
      .prepare(
        `UPDATE pruebas_timbre SET aviso_estado = 'abandonada'
          WHERE conductor_id = ? AND aviso_estado = 'programada'`,
      )
      .bind(conductorId)
      .run();
  const id = `${PREFIJO_PRUEBA}${nuevoId()}`;
  await db
    .prepare(
      `INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, creada_por,
                                   repeticion, version_app, canal_ofertas, aviso_estado)
       VALUES (?1, ?2, ?3, ?4, ?5, datetime('now', '-1 seconds'), ?5, ?6, ?7, ?8, 'programada')`,
    )
    .bind(
      id,
      `${PREFIJO_TANDA_BIENVENIDA}${nuevoId()}`,
      c.zona,
      servicio,
      conductorId,
      libres.filter((f) => f.edad_s <= 24 * 3600).length,
      c.version_app,
      c.con_canal > 0 ? 1 : 0,
    )
    .run();
  return { ok: true, id, segundos: SEGUNDOS_CUENTA_REGRESIVA, servicio };
}

export type ResultadoLanzar =
  | { ok: true; id: string; segundos: number; yaEnviada: boolean }
  | { ok: false; error: 'no_existe' | 'todavia' | 'vencida' | MotivoNo; faltan?: number };

/** Paso 2: a los cero segundos la app lo pide; sale el aviso y se abre la oferta de prueba. */
export async function lanzarTimbreBienvenida(
  env: Env,
  db: D1Database,
  conductorId: string,
  id: string,
): Promise<ResultadoLanzar> {
  const f = await db
    .prepare(
      `SELECT servicio_id, aviso_estado, zona_id,
              CAST(ROUND((julianday('now') - julianday(creada_en)) * 86400) AS INTEGER) AS edad_s
         FROM pruebas_timbre WHERE id = ? AND conductor_id = ? AND tanda LIKE '${PREFIJO_TANDA_BIENVENIDA}%'`,
    )
    .bind(id, conductorId)
    .first<{
      servicio_id: ServicioPrueba;
      aviso_estado: string | null;
      zona_id: string;
      edad_s: number;
    }>();
  if (!f) return { ok: false, error: 'no_existe' };
  const ajustes = await leerSegundosOferta(db);
  // Un segundo toque (o un reintento de la red) del mismo intento responde que ya salió, sin mandar otro.
  if (f.aviso_estado !== 'programada')
    return { ok: true, id, segundos: 0, yaEnviada: f.aviso_estado !== 'abandonada' };
  if (f.edad_s < SEGUNDOS_MINIMOS_CUENTA)
    return { ok: false, error: 'todavia', faltan: SEGUNDOS_MINIMOS_CUENTA - f.edad_s };
  if (f.edad_s > MINUTOS_MAXIMOS_CUENTA * 60) {
    await db
      .prepare(
        "UPDATE pruebas_timbre SET aviso_estado = 'abandonada' WHERE id = ? AND aviso_estado = 'programada'",
      )
      .bind(id)
      .run();
    return { ok: false, error: 'vencida' };
  }
  // Conectado y libre en el momento del ¡pam!: si se desconectó o le entró un viaje, no se le toca.
  const c = await contextoDe(db, conductorId);
  const filas = await intentosDe(db, conductorId);
  const motivo = motivoNo(
    c,
    filas.filter((x) => x.aviso_estado !== 'programada'),
  );
  if (motivo && motivo !== 'muy_pronto') return { ok: false, error: motivo };
  const pais = c?.pais ?? 'US';
  const segundos = segundosOfertaOperacion(f.servicio_id, pais, ajustes);
  // Se RECLAMA con un solo UPDATE (dos toques a la vez no mandan dos avisos); desde aquí cuentan los
  // segundos de «Aceptar» y la oferta se vuelve visible para la app.
  const r = await db
    .prepare(
      `UPDATE pruebas_timbre SET aviso_estado = 'enviando', creada_en = datetime('now'),
              expira_en = datetime('now', ?3)
        WHERE id = ?1 AND conductor_id = ?2 AND aviso_estado = 'programada'`,
    )
    .bind(id, conductorId, `+${segundos} seconds`)
    .run();
  if (!Number(r.meta?.changes ?? 0)) return { ok: true, id, segundos, yaEnviada: true };
  const escrituras = await avisarUnaPrueba(
    env,
    db,
    { id, conductor_id: conductorId },
    f.servicio_id,
    segundos,
  );
  await db.batch(escrituras).catch((x: unknown) => console.error('timbre de bienvenida: lote', x));
  return { ok: true, id, segundos, yaEnviada: false };
}

export type TimbreDeConductor = {
  estado: 'verificado' | 'fallo' | 'sin_probar' | 'en_curso';
  /** La fecha del último intento resuelto (el éxito, o el último fallo). */
  en: string | null;
  segundos: number | null;
  versionApp: string | null;
  diagnostico: Diagnostico | null;
  intentos: number;
  /** ¿Fue del propio conductor (bienvenida), de la ciudad, del equipo o automática (C-CARRERA-DE-PRUEBA)? */
  origen: 'bienvenida' | 'ciudad' | 'equipo' | 'automatica' | null;
  canalOfertas: boolean | null;
};

/**
 * La línea de la ficha del panel: «Timbre: probado ✓ / falló / sin probar», con su fecha. Cuenta las
 * dos fuentes (la prueba de bienvenida y la de la ciudad): lo que importa es si alguna vez le llegó.
 */
export async function timbreDeConductor(
  db: D1Database,
  conductorId: string,
): Promise<TimbreDeConductor> {
  const filas = (await intentosDe(db, conductorId, '-180 days')).filter(
    (f) => !['programada', 'abandonada', 'interrumpida'].includes(f.aviso_estado ?? ''),
  );
  const vacio: TimbreDeConductor = {
    estado: 'sin_probar',
    en: null,
    segundos: null,
    versionApp: null,
    diagnostico: null,
    intentos: 0,
    origen: null,
    canalOfertas: null,
  };
  const ultimo = filas[0];
  if (!ultimo) return vacio;
  const origen = (f: FilaIntento) => {
    if (f.tanda.startsWith(PREFIJO_TANDA_BIENVENIDA)) return 'bienvenida';
    if (f.tanda.startsWith('eq_')) return 'equipo';
    return f.tanda.startsWith('au_') ? 'automatica' : 'ciudad';
  };
  const ok = filas.find((f) => f.respuesta);
  // Si hubo un éxito y después un fallo, lo que vale es lo más reciente: quien llegó a confirmar una vez
  // y después falló sigue «probado» hasta que falle otra vez con una prueba que ya cerró.
  const base = {
    intentos: filas.length,
    canalOfertas: ultimo.canal_ofertas > 0,
  };
  if (ok && (ultimo === ok || diagnosticoDe(ultimo) === 'en_curso'))
    return {
      ...base,
      estado: 'verificado',
      en: ok.respondida_en ?? ok.creada_en,
      segundos: ok.segundos,
      versionApp: ok.version_app,
      diagnostico: 'ok',
      origen: origen(ok),
    };
  const d = diagnosticoDe(ultimo);
  if (d === 'en_curso')
    return {
      ...base,
      estado: 'en_curso',
      en: ultimo.creada_en,
      segundos: null,
      versionApp: ultimo.version_app,
      diagnostico: d,
      origen: origen(ultimo),
    };
  if (ok)
    return {
      ...base,
      estado: 'verificado',
      en: ok.respondida_en ?? ok.creada_en,
      segundos: ok.segundos,
      versionApp: ok.version_app,
      diagnostico: 'ok',
      origen: origen(ok),
    };
  return {
    ...base,
    estado: 'fallo',
    en: ultimo.creada_en,
    segundos: null,
    versionApp: ultimo.version_app,
    diagnostico: d,
    origen: origen(ultimo),
  };
}
