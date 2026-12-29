import {
  SQL_CAMINO_PROTEGIDO,
  SQL_SEGUNDOS_ESPERA,
  SQL_RELOJ_LLEGADA,
  SQL_SEGUNDOS_AL_INICIO,
} from '../esperaProtegida';
import { agrupador } from '../agrupador';
import { type Celda, celdasEncendidas } from '../celdas';
import { baseDeLaCelda, celdaQueAtiende, visitaDe } from '../visitasConductor';
import { etapaDelViaje, rutaParaElMapa } from '../rutaMapaConductor';
import { limiteIntentos } from '../seguridad';
import { TEXTO_LIMITE_CREDITO, pagarDeudaAlGanar } from '../creditoConductor';
import {
  SEGUNDOS_OFERTA_COMIDA,
  type EstadoOferta,
  leerEstadoOfertaOperacion,
  leerEstadoOfertaPedido,
  textoNoDisponible,
} from '../ofertaNoDisponible';
import { revisarSaldoBajo } from '../saldoBajo';
import { guardarError } from '../errores';
import { anotarGpsFoto, guardarFoto } from '../fotoLimpia';
import { Hono } from 'hono';
import { resumenChatViaje } from './chatViaje';
import { z } from 'zod';
import type { Env } from '../env';
import { CUENTA_TUMBITE, escribirEnLibro } from '../internacional/libro';
import { acreditarCancelacion, despuesDelCargo, refCobroDeuda } from '../cancelacionCredito';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import {
  esIdPrueba,
  marcarPruebaVista,
  ofertaDePrueba,
  pruebaDisponible,
  responderPrueba,
  sqlPruebasAbiertas,
} from '../pruebaTimbre';
import {
  cobroEnManoDeViaje,
  comprobarCobroAlCerrar,
  fijarTasaViaje,
  tasaDeOperacion,
  tasaParaFijar,
} from './tasasReferencia';
import { ErrorDatos, leerCuerpo } from '../validar';
import { directoAceptado } from './viajeDirecto';
import { type MomentoMenor, avisarResponsableMenor } from './viajesFijos';
import { revisarSelfieCasco } from './ajustesViaje';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { avisarContactos, revisarHorasAlVolante } from './seguridadViaje';
import { nuevoId } from '../cripto';
import { notificar } from '../notificaciones';
import { abrirIncidencia } from '../internacional/bandeja';
import { type PasoPasajero, avisarPasoViaje } from '../avisosViaje';
import {
  calificarViaje,
  esquemaCalificacionViaje,
  leerParadas,
  registrarEmergencia,
} from './viajesPasajero';
import { leerEmergencia, ubicacionNuevaDePanico } from '../panicoUbicacionNueva';
import { ventanaEnCurso } from '../emergenciaEnCurso';
import { aunqueSeCorte, enSegundoPlano, sinFrenar } from '../panicoSalida';
import { emergenciaDeRepartidor } from './seguridadRepartidor';
import { elegirLugar } from '../ubicacionPanico';
import { responderPanico } from '../panicoCaso';
import { leerRespuestaPanico } from '../panicoRespuesta';
import {
  cobrarReservaViaje,
  devolverReservaViaje,
  devolverReservasSinViaje,
  horaDelEvento,
  reservaDeViaje,
  reservarComisionViaje,
  servicioFinancieroViaje,
} from '../finanzas/conductor';
import {
  ESPERA_NO_SE_PRESENTO_S,
  cargoEspera,
  cargoNoSePresentoJusto,
  esPagoACelular,
  esquemaTarifaViaje,
  recargoNocheDe,
  sinPlusCode,
  sinReferencia,
  METROS_LLEGUE_LEJOS,
} from '@tumbite/compartido';
import {
  type ResultadoAceptar,
  aceptarOperacion,
  cambiarEstadoViaje,
  liberarViaje,
  porQueNoSeTomo,
  primerNombre,
  puedeRecibirOferta,
  repartirOperaciones,
} from '../operaciones';
import { leerSegundosOferta } from '../tiempoOferta';
import { idiomaDeLaPeticion } from '../mensajesEn';
import {
  RADIO_DESTINO_VIAJE_M,
  RADIO_LLEGADA_M,
  RADIO_INICIO_SIN_CODIGO_M,
  huellaCodigo,
  llego,
  metrosEntre,
  radioConPrecision,
} from '@tumbite/compartido';
import { capturarCobroViaje, soltarCobroViaje } from '../viajesCobro';
import { revisarCobroAlTerminar } from '../cobroEnRevision';
import { cobroRetenido, tarjetaRetenida } from '../cobroRetenido';
import {
  type TasaFijada,
  aplicaReferencia,
  type MontoEnMano,
  montoEnMano,
  pagaEnMano,
  partesConMonto,
  partesEnMano,
  referenciaConTasa,
  tasaGuardada,
} from '@tumbite/compartido';

/** Un texto de la base o null (columnas que pueden venir vacías). */
const str = (x: unknown): string | null => (x == null ? null : String(x));
import { contarViajeParaPremios } from '../viajeParaPremios';
import {
  cerrarSaldoDeViaje,
  liberarSaldoViaje,
  saldoDeOperacion,
  soltarSaldoConductor,
  tomarSaldoConductor,
} from '../saldoCliente';
import { aparatoDe } from './regalosDivoox';
import {
  SQL_CUBRE_FUNDADOR,
  baseComisionConInvitada,
  cerrarFundador,
  cubiertoSinPagar,
  fundadorDeOperacion,
  tomarFundador,
} from '../fundador';
import { SQL_TARIFA_SERVICIO } from '../finanzas/quienPaga';
import {
  alerta,
  cerrarRegaloDeViaje,
  liberarRegalo,
  medirViajeReal,
  soltarRegaloConductor,
  tomarRegaloConductor,
} from '../regalosDivoox';
import {
  MINUTOS_CORREGIR_PAGO_MOVIL,
  SQL_A_TIEMPO,
  decidirPagoMovil,
} from '../internacional/pagoMovil';

/**
 * C-VIAJE-PASOS-REALES (28 oct 2026, encontrado con REA): sin estas reglas un conductor podía
 * marcar «Llegué» desde cualquier lugar, «No se presentó» al segundo de llegar y probar códigos
 * sin límite, y cobrar sin haber ido. Igual que Namma Yatri: radio de llegada con ubicación
 * reciente, espera gratis cumplida y tope de intentos del código.
 */
export const INTENTOS_PIN_MAXIMOS = 5;
/** Espera gratis si el viaje no trae tarifa (los viajes de antes de las cotizaciones). */
export const ESPERA_GRATIS_S_POR_DEFECTO = 300;
const MINUTOS_UBICACION_LLEGADA = 2;

/**
 * Fase 3 · Lo que el conductor hace con una operación de otro servicio (Moto, Carro…). Todas las
 * reglas viven en la base (operaciones.ts y schema.sql): aquí solo se traduce la respuesta.
 * Moto y Carro siguen APAGADOS: ninguna ruta pública crea operaciones, así que en producción
 * estas rutas responden con listas vacías y «no disponible».
 *
 * Cada acción lleva la cabecera «idempotency-key» (la misma si la app reintenta): un doble toque o
 * una respuesta perdida no repiten nada.
 */
import { cargoParadasDe, paradaSinCerrar, paradasDe } from './paradasViaje';
import {
  anotarPasoSinSenalEnHistorial,
  leerPasoSinSenal,
  ponerDuracionReal,
  ponerHoraReal,
  registrarPasoSinSenal,
  type PasoSinSenal,
} from '../viajeSinSenal';
import { ultimoCambioDestino } from './destinoViaje';
import { llamadaOcultaDisponible } from './llamadaViaje';
import { llamadaAppDelViaje } from './llamadaApp';
import { reciboAlTerminar } from './reciboViaje';
import { ultimoCambioRecogida } from './recogidaViaje';
import { contarUsoDestino, contarUsoRegreso } from '../modoDestino';
import { decidirAceptacion } from '../aceptacionVentana';
import { CODIGO_VIAJE_NO_ES_TUYO, viajePerdido, viajeReofrecido } from '../unViajeUnConductor';
import {
  avisarPasajeroTercero,
  llevaEfectivo,
  nombreAlAceptar,
  terceroOferta,
  terceroParaConductor,
  textoPagoMovilNoLlego,
} from '../viajeTercero';
import { acreditarPuntos } from '../puntos';
import { conciliarPuntosEspera } from '../esperaPuntos';
import { sectoresParaApp } from '../sectorPunto';
import {
  CODIGO_PIN_PARA_INICIAR,
  PIN_PARA_INICIAR,
  aceptoElPrecioDesdeAqui,
  cargoARevision,
  guardarInicioViaje,
  guardarLlegada,
  llegadaLejosSinPin,
  preguntarSiVaEnElViaje,
  METROS_PRECIO_DESDE_PUNTO_REAL,
  precioDesdePuntoReal,
} from './pinMataMapa';
import {
  vigente,
  gps,
  valida,
  comprobarEspera,
  sesionRecogida,
  pilotoEspera,
} from '../llegadaSegura';
import { NOTA_INICIO_TARDE, llegadaParaDriver, llegueEnLaRecogida } from '../inicioOlvidado';
import {
  abordajeConfirmado,
  codigoQueNoCoincide,
  exigirConfirmacionDelPasajero,
} from './pinConSalida';
import { CODIGO_CONFIRMAR_LEJOS, CONFIRMAR_LEJOS, PRIMERO_LLEGUE } from './viajeSinPin';
import { enUnidadDelPais } from '../viajeSinPinTextos';

export const viajes = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * La clave lleva también al conductor (28 oct 2026): dos conductores que mandaran la misma clave
 * para el mismo viaje chocaban en la base (500). El reintento del MISMO conductor sigue igual.
 */
function claveDe(c: Ctx, accion: string, operacionId: string): string {
  const k = c.req.header('idempotency-key') ?? '';
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(k))
    throw new ErrorDatos('Falta la clave de la solicitud. Actualiza la app.', undefined, 400);
  return `${accion}:${operacionId}:${c.get('usuario')?.id ?? ''}:${k}`;
}

/** La operación tiene que ser de este conductor (sin revelar si existe para otros). */
async function miOperacion(c: Ctx, id: string, conductorId: string) {
  const f = await base(c)
    .prepare(
      `SELECT o.id, o.estado_general, o.tipo_operacion, v.estado, v.pin_recogida, v.pin_requerido, v.intentos_pin,
              v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng,
              ${SQL_SEGUNDOS_ESPERA} AS espera_s,
              ${SQL_CAMINO_PROTEGIDO} AS camino_protegido_s,
              (SELECT unixepoch()-pr.ultimo_gps FROM proteccion_llegada pr WHERE pr.operacion_id=v.operacion_id
                 AND pr.conductor_id=o.conductor_id AND pr.asignado_en=v.asignado_en) AS edad_presencia_s,
              (SELECT q.tarifa_json FROM cotizaciones_viaje q WHERE q.operacion_id = o.id) AS tarifa_json,
              v.pasajero_nombre, v.rutina_id, v.metodo_pago, v.pago_movil_parte,
              (SELECT pm.estado FROM viajes_pago_movil pm WHERE pm.operacion_id = o.id) AS pago_movil_estado,
              (SELECT p.nombre FROM usuarios p WHERE p.id = o.cliente_id) AS cliente_nombre,
              (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais
         FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ? AND o.conductor_id = ?`,
    )
    .bind(id, conductorId)
    .first<{
      id: string;
      estado_general: string;
      tipo_operacion: string;
      estado: string;
      pin_recogida: string;
      pin_requerido: number;
      intentos_pin: number;
      origen_lat: number;
      origen_lng: number;
      destino_lat: number;
      destino_lng: number;
      espera_s: number | null;
      camino_protegido_s: number | null;
      edad_presencia_s: number | null;
      tarifa_json: string | null;
      pasajero_nombre: string | null;
      rutina_id: string | null;
      metodo_pago: string;
      pago_movil_parte: number | null;
      pago_movil_estado: string | null;
      pais: string | null;
      cliente_nombre: string | null;
    }>();
  // C-UN-VIAJE-UN-CONDUCTOR: «llegué», «inicié» o cualquier paso de quien ya no es el dueño se rechaza
  // con su código propio; la app pone la pantalla roja «Esta carrera ya no es tuya, no vayas».
  if (!f)
    throw new ErrorDatos(
      'Esta carrera ya no es tuya. No vayas a la recogida.',
      undefined,
      409,
      CODIGO_VIAJE_NO_ES_TUYO,
    );
  return f;
}

/** C-SIN-PLUS-CODE: una dirección guardada, para mostrar al conductor. */
const paraMostrar = (x: unknown) => sinPlusCode(String(x ?? '')) || String(x ?? '');

/**
 * C-TURNO-REPARTO: un viaje que este conductor libre puede recibir y que nadie tiene ofrecido. La usan
 * el sondeo de sus ofertas (moverDespachoSiToca) y la pregunta corta (C-PREGUNTA-CORTA), con el
 * conductor como parámetro o como columna de la consulta que la rodea: es la misma pregunta.
 */
export const viajePorMoverSql = (conductor: string, columnas: string) =>
  `SELECT ${columnas}
     FROM conductores_elegibles e JOIN operaciones o
       ON o.zona_id = e.zona_id AND o.servicio_id = e.servicio_id
    WHERE e.conductor_id = ${conductor} AND o.estado_general = 'buscando'
      AND o.cliente_id <> e.conductor_id -- C-REPARTO-SIN-QUIEN-PIDE: el suyo no lo puede recibir
      AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion x WHERE x.conductor_id = ${conductor})
      AND NOT EXISTS (SELECT 1 FROM ofertas_operacion a WHERE a.conductor_id = ${conductor} AND a.estado = 'ofrecida' AND a.expira_en > datetime('now'))
      AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida' AND f.expira_en > datetime('now'))
      AND ${puedeRecibirOferta('o.id', conductor)}
    LIMIT 1`;

/**
 * C-DESPACHO-LIVIANO (18 dic 2026) — todos los países · servidor. Las condiciones de `viajePorMoverSql`
 * que no necesitan la vista de conductores elegibles: el conductor sin ocupación ni oferta abierta, y en
 * su zona (la de la vista es `d.zona_id`, la del conductor) un viaje que busca sin oferta abierta. Si una
 * falla, aquella consulta no hallaría nada. Preparar la vista en D1 cuesta unos 2 ms y pasaba en cada
 * sondeo de ofertas de las Driver de antes de la pregunta corta, aunque no hubiera ningún viaje.
 */
export const HAY_VIAJE_POR_MOVER_SQL = `SELECT 1 AS hay FROM repartidores r
  WHERE r.usuario_id = ?1
    AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion x WHERE x.conductor_id = ?1)
    AND NOT EXISTS (SELECT 1 FROM ofertas_operacion a WHERE a.conductor_id = ?1 AND a.estado = 'ofrecida'
                      AND a.expira_en > datetime('now'))
    AND EXISTS (SELECT 1 FROM operaciones o WHERE o.zona_id = r.zona_id AND o.estado_general = 'buscando'
                  AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id
                                    AND f.estado = 'ofrecida' AND f.expira_en > datetime('now')))`;

async function moverDespachoSiToca(
  c: Ctx,
  conductorId: string,
  junta: D1Database,
): Promise<boolean> {
  const db = base(c);
  // C-TURNO-REPARTO: si hay un viaje que puede recibir, va primero en la vuelta, y la vuelta suma los
  // de su ciudad más cercanos a él (la cercanía se calcula en memoria: aquí basta uno, como antes).
  // C-MENOS-LLAMADAS: esta pregunta viaja junta con sus ofertas (`junta`); el despacho usa la base suelta.
  // C-DESPACHO-LIVIANO: primero lo que no prepara la vista (viaja junto con las ofertas); la vista, solo
  // si puede haber un viaje que mover.
  const puede = await junta
    .prepare(HAY_VIAJE_POR_MOVER_SQL)
    .bind(conductorId)
    .first<{ hay: number }>()
    .catch((e: unknown) => {
      console.error('viajes: ¿puede haber un viaje que mover?', e);
      return null;
    });
  if (!puede) return false;
  const hay = await db
    .prepare(
      viajePorMoverSql('?1', 'o.id, e.zona_id AS zona, e.servicio_id AS servicio, e.lat, e.lng'),
    )
    .bind(conductorId)
    .first<{
      id: string;
      zona: string;
      servicio: string;
      lat: number | null;
      lng: number | null;
    }>()
    .catch((e: unknown) => {
      console.error('viajes: ¿mover el despacho?', e);
      return null;
    });
  if (hay)
    await repartirOperaciones(c.env, db, undefined, {
      primero: [hay.id],
      cerca:
        hay.lat != null && hay.lng != null
          ? { zona: hay.zona, servicio: hay.servicio, lat: Number(hay.lat), lng: Number(hay.lng) }
          : null,
    }).catch((e: unknown) => console.error('viajes: despacho al sondear el conductor', e));
  return Boolean(hay);
}

/** El precio del viaje para el conductor: el de la cotización sin la tarifa de servicio de Divoox. */
export function precioDelViaje(desglose: string | null, total: number | null): number | null {
  try {
    const d = JSON.parse(desglose ?? '{}') as { precioViaje?: unknown };
    if (typeof d.precioViaje === 'number' && d.precioViaje > 0) return d.precioViaje;
  } catch {
    // Desglose dañado: se usa el total.
  }
  return total != null && total > 0 ? total : null;
}

/**
 * M3 (C-OFERTA-COMPLETA): lo que el conductor ve ANTES de aceptar, como en Uber Moto: cuánto gana,
 * qué tan lejos está la recogida, a dónde va el viaje, cuánto dura y cómo paga el pasajero.
 */
/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026): lo que el conductor recibió por las cancelaciones
 * y los «no se presentó» de sus pasajeros, de los últimos 30 días. Cada una se le acredita al instante
 * en su saldo para trabajar (lo pague o no el pasajero): «Te acreditamos 0,50 por la cancelación del…».
 */

viajes.get('/conductor/cancelaciones', async (c) => {
  const u = exigir(c, 'repartidor');
  const { results } = await base(c)
    .prepare(
      `SELECT d.id, d.motivo, d.monto, d.moneda, d.creado_en,
              EXISTS (SELECT 1 FROM libro l WHERE l.referencia = 'cancelacion-credito:' || d.id) AS acreditada
         FROM deudas_pasajero d
        WHERE d.conductor_id = ? AND d.creado_en >= datetime('now', '-30 days')
        ORDER BY d.creado_en DESC LIMIT 50`,
    )
    .bind(u.id)
    .all<{
      id: string;
      motivo: 'cancelacion' | 'no_se_presento';
      monto: number;
      moneda: string;
      creado_en: string;
      acreditada: number;
    }>();
  const acreditadas = results.filter((r) => Number(r.acreditada) === 1);
  return c.json({
    acreditado: acreditadas.reduce((t, r) => t + r.monto, 0),
    moneda: results[0]?.moneda ?? 'USD',
    cancelaciones: acreditadas.map((r) => ({
      id: r.id,
      motivo: r.motivo,
      monto: r.monto,
      moneda: r.moneda,
      creadaEn: r.creado_en,
    })),
  });
});

/**
 * C-OFERTA-NO-DISPONIBLE (8 dic 2026, todos los países): al tocar el aviso de una oferta, Driver
 * pregunta si sigue. Si no, dice «Este viaje ya no está disponible» y por qué, en vez de abrir una
 * pantalla vacía. Una lectura; nada se escribe.
 */
viajes.get('/conductor/ofertas/:id/estado', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id').slice(0, 80);
  const comida = c.req.query('tipo') === 'oferta_pedido';
  // C-PRUEBA-TIMBRE: la prueba de timbre abierta se muestra como una oferta disponible.
  if (!comida && esIdPrueba(id) && (await pruebaDisponible(base(c), id, u.id)))
    return c.json({ disponible: true, tuya: false });
  let leido: EstadoOferta & { segundos?: number; celda?: Celda | null } = comida
    ? await leerEstadoOfertaPedido(base(c), u.id, id)
    : await leerEstadoOfertaOperacion(base(c), u.id, id);
  // C-DESPACHO-VISITANTE: la oferta de un viaje del estado donde está de visita vive en la base de allí.
  if (!comida && !leido.disponible && celdasEncendidas(c.env).size) {
    const visita = await visitaDe(c.env, u.id);
    const otra =
      visita && visita.casa === celdaQueAtiende(c.env)
        ? baseDeLaCelda(c.env, visita.lugar)
        : undefined;
    const aqui = otra
      ? await base(c)
          .prepare('SELECT 1 FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?')
          .bind(id, u.id)
          .first()
      : null;
    if (visita && otra && !aqui) {
      const alla = await leerEstadoOfertaOperacion(otra, u.id, id);
      leido = alla.disponible ? { ...alla, celda: visita.lugar } : alla;
    }
  }
  // C-OFERTA-30-SEGUNDOS: lo que duró ESTA oferta solo sirve para el texto; la respuesta no cambia.
  const { segundos: duro, ...estado } = leido;
  if (estado.disponible) return c.json(estado);
  const texto = textoNoDisponible(
    estado.motivo,
    idiomaDeLaPeticion((n) => c.req.header(n)),
    {
      // C-OFERTA-SEGUNDOS-PANEL: lo que duró ESTA oferta; si no se sabe, el general de Configuración.
      segundos: comida
        ? SEGUNDOS_OFERTA_COMIDA
        : (duro ?? (await leerSegundosOferta(base(c))).general),
      comida,
    },
  );
  return c.json({ ...estado, ...texto });
});

viajes.get('/conductor/operaciones/ofertas', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-REOFERTA-VENCIDA: sin reloj (o entre vuelta y vuelta), el sondeo del conductor también mueve
  // el despacho, pero solo si es ELEGIBLE para un viaje buscando de su ciudad, sin oferta abierta, que puede
  // recibir (no lo rechazó). Una lectura con LIMIT 1; sin eso, nada más (cero escrituras de más).
  // C-MENOS-LLAMADAS: esa pregunta y sus ofertas viajan juntas a la base (`agrupador.ts`).
  const junta = agrupador(base(c));
  const misOfertas = (db: D1Database) =>
    db
      .prepare(
        `SELECT f.operacion_id, f.vehiculo_id, f.ganancia_centavos, f.expira_en, o.servicio_id, f.vista_en,
              CAST(ROUND((julianday(f.expira_en) - julianday('now')) * 86400) AS INTEGER) AS segundos_restantes,
              CAST(ROUND((julianday(f.expira_en) - julianday(f.creada_en)) * 86400) AS INTEGER) AS segundos_totales,
              v.origen_direccion, v.destino_direccion, v.origen_lat, v.origen_lng, v.destino_lat,
              v.destino_lng, v.pasajeros, v.metodo_pago, v.programado_para, q.distancia_m, q.duracion_s, q.moneda,
              v.categoria, v.ayudantes, q.multiplicador_pb, q.paradas_json, v.conductor_preferido_id, v.menor_nombre,
              -- C-CARGA-REFRIGERADA: la temperatura y la mercancía, para decidir antes de aceptar.
              (SELECT e.frio_rango FROM envios_persona e WHERE e.operacion_id = o.id) AS frio_rango,
              (SELECT e.frio_mercancia FROM envios_persona e WHERE e.operacion_id = o.id) AS frio_mercancia,
              v.rutina_id, d.lat AS yo_lat, d.lng AS yo_lng, q.total, v.ref_tasa, v.ref_fecha,
              json_extract(q.desglose_json, '$.precioZona') AS precio_zona,
              json_extract(q.desglose_json, '$.idaVuelta') AS ida_vuelta,
              CASE WHEN v.conductor_preferido_id = f.conductor_id
                   THEN (SELECT c.nombre FROM usuarios c WHERE c.id = o.cliente_id) END AS cliente_nombre,
              EXISTS (SELECT 1 FROM viajes_directos vd WHERE vd.operacion_id = o.id AND vd.conductor_id = f.conductor_id) AS directo,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio,
              (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais,
              (SELECT rg.monto FROM usos_cupon_divoox rg WHERE rg.operacion_id = o.id AND rg.estado <> 'liberado') AS regalo_monto,
              COALESCE(v.saldo_divoox, 0) AS saldo_divoox, v.pago_movil_parte, v.pasajero_nombre,
              -- C-SECTOR-EN-OFERTA: la ciudad y el sector de cada punto, guardados al nacer el viaje.
              v.sectores_json, o.zona_id
         FROM ofertas_operacion f JOIN operaciones o ON o.id = f.operacion_id
         JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN repartidores d ON d.usuario_id = f.conductor_id
        WHERE f.conductor_id = ? AND f.estado = 'ofrecida' AND f.expira_en > datetime('now')
          AND o.estado_general = 'buscando'`,
      )
      .bind(u.id)
      .all<Record<string, unknown>>();
  // En el mismo viaje a la base: «¿hay algo que mover?» y mis ofertas. Solo si movió, se vuelven a leer.
  // C-PRUEBA-TIMBRE: la prueba abierta viaja en el MISMO lote (cero viajes de más a la base).
  const [movio, leidas, prueba] = await Promise.all([
    moverDespachoSiToca(c, u.id, junta),
    misOfertas(junta),
    junta
      .prepare(sqlPruebasAbiertas)
      .bind(u.id)
      .first<Parameters<typeof ofertaDePrueba>[0]>()
      .catch(() => null),
  ]);
  const { results: deAqui } = movio ? await misOfertas(base(c)) : leidas;
  // C-DESPACHO-VISITANTE: conectado en otro estado sin mudarse, también ve las ofertas de allí (nacen en
  // la base del lugar). Cada oferta dice su celda para que la entrada lleve el «aceptar» a esa base. Con
  // las celdas apagadas no lee nada más.
  const conCelda = celdasEncendidas(c.env).size > 0;
  const aqui = celdaQueAtiende(c.env);
  const filas: { f: Record<string, unknown>; db: D1Database; celda: Celda | null }[] = deAqui.map(
    (f) => ({ f, db: base(c), celda: aqui }),
  );
  const visita = conCelda ? await visitaDe(c.env, u.id) : null;
  const baseVisita =
    visita && visita.casa === aqui && visita.lugar !== aqui
      ? baseDeLaCelda(c.env, visita.lugar)
      : undefined;
  if (visita && baseVisita) {
    const { results: deVisita } = await misOfertas(baseVisita);
    if (deVisita.length) {
      // Su posición vive aquí, en su base (allá no tiene ficha): con ella se dice cuánto le falta.
      const yo = await base(c)
        .prepare('SELECT lat, lng FROM repartidores WHERE usuario_id = ?')
        .bind(u.id)
        .first<{ lat: number | null; lng: number | null }>();
      for (const f of deVisita)
        filas.push({
          f: { ...f, yo_lat: yo?.lat ?? null, yo_lng: yo?.lng ?? null },
          db: baseVisita,
          celda: visita.lugar,
        });
      if (deVisita.some((f) => f.vista_en == null))
        await baseVisita
          .prepare(
            "UPDATE ofertas_operacion SET vista_en = datetime('now') WHERE conductor_id = ? AND estado = 'ofrecida' AND vista_en IS NULL",
          )
          .bind(u.id)
          .run()
          .catch((e: unknown) =>
            console.error('ofertas: no se pudo marcar como vista (visita)', e),
          );
    }
  }
  const results = filas.map((x) => x.f);
  // C-PRUEBA-TIMBRE: una oferta REAL siempre manda: la prueba solo sale si no hay ninguna.
  if (!results.length && prueba) {
    await marcarPruebaVista(base(c), u.id);
    return c.json({
      ofertas: [
        ofertaDePrueba(
          prueba,
          idiomaDeLaPeticion((n) => c.req.header(n)),
        ),
      ],
    });
  }
  // C-OFERTA-ENTREGA (15 dic 2026, Guayana; todos los países): la oferta que la app trae para mostrar
  // queda «vista» una sola vez (una escritura por oferta, solo la primera vez que se trae).
  if (deAqui.some((f) => f.vista_en == null))
    await base(c)
      .prepare(
        "UPDATE ofertas_operacion SET vista_en = datetime('now') WHERE conductor_id = ? AND estado = 'ofrecida' AND vista_en IS NULL",
      )
      .bind(u.id)
      .run()
      .catch((e: unknown) => console.error('ofertas: no se pudo marcar como vista', e));
  // C-BS-EN-MANO: la tasa fijada de cada viaje ofrecido; la del día se lee UNA vez por país y por
  // petición, solo para los que todavía no tienen la suya.
  const delDia = new Map<string, Promise<TasaFijada | null>>();
  const tasas = await Promise.all(
    results.map((f) => {
      const guardada = tasaGuardada(
        str(f.pais),
        f.ref_tasa == null ? null : Number(f.ref_tasa),
        str(f.ref_fecha),
      );
      if (guardada || !aplicaReferencia(str(f.pais), str(f.moneda))) return guardada;
      const pais = String(f.pais);
      if (!delDia.has(pais)) delDia.set(pais, tasaParaFijar(base(c), pais, str(f.moneda)));
      return delDia.get(pais) ?? null;
    }),
  );
  // C-SECTOR-EN-OFERTA: lo guardado con el viaje; sin guardar, lo que sale sin Google (en memoria).
  const sectores = await Promise.all(
    results.map((f, i) =>
      sectoresParaApp(
        filas.at(i)?.db ?? base(c),
        f,
        leerParadas(f.paradas_json == null ? null : String(f.paradas_json)),
      ),
    ),
  );
  // El idioma de la app; si no lo manda, el de su cuenta.
  const idiomaOferta = c.req.header('x-idioma')
    ? idiomaDeLaPeticion((n) => c.req.header(n))
    : u.idioma;
  return c.json({
    ofertas: results.map((f, i) => {
      const origen = { lat: Number(f.origen_lat), lng: Number(f.origen_lng) };
      const yo =
        f.yo_lat != null && f.yo_lng != null
          ? { lat: Number(f.yo_lat), lng: Number(f.yo_lng) }
          : null;
      return {
        operacionId: String(f.operacion_id),
        // C-DESPACHO-VISITANTE: la base donde vive la oferta (null = la central). Solo con celdas.
        ...(conCelda ? { celda: filas.at(i)?.celda ?? null } : {}),
        vehiculoId: String(f.vehiculo_id),
        servicioId: String(f.servicio_id),
        gananciaCentavos: Number(f.ganancia_centavos),
        // C-QUIEN-PAGA-VIAJES: «Cobra X · Y son tuyos · Z son de Divoox». La tarifa de servicio
        // que pagó el pasajero (ya va en lo que cobra) y la comisión entera de Divoox (sale del saldo).
        tarifaServicio: Number(f.tarifa_servicio ?? 0),
        comisionDivoox:
          f.total == null ? 0 : Math.max(0, Number(f.total) - Number(f.ganancia_centavos)),
        moneda: f.moneda == null ? null : String(f.moneda),
        expiraEn: String(f.expira_en),
        // C-OFERTA-TIEMPO-REAL: lo que le queda, contado por el servidor (no por el reloj del teléfono).
        segundosRestantes: Math.max(0, Number(f.segundos_restantes ?? 0)),
        // C-OFERTA-SEGUNDOS-PANEL: lo que dura la oferta entera (Configuración), para la barra.
        segundosTotales: Math.max(0, Number(f.segundos_totales ?? 0)) || undefined,
        // C-SIN-PLUS-CODE: también lo guardado antes del arreglo.
        // C-REFERENCIA-PRIVADA: la referencia de la persona se ve al aceptar, no en la oferta.
        origen: sinReferencia(paraMostrar(f.origen_direccion)),
        destino: sinReferencia(paraMostrar(f.destino_direccion)),
        origenPunto: origen,
        destinoPunto: { lat: Number(f.destino_lat), lng: Number(f.destino_lng) },
        // C-SECTOR-EN-OFERTA: «Recoger: San Félix · El Tubo» (campos nuevos; las apps viejas no los leen).
        ...sectores.at(i),
        recogidaM: yo ? metrosEntre(yo, origen) : null,
        viajeM: f.distancia_m == null ? null : Number(f.distancia_m),
        viajeS: f.duracion_s == null ? null : Number(f.duracion_s),
        metodoPago: String(f.metodo_pago ?? 'efectivo'),
        pasajeros: Number(f.pasajeros),
        // C-CUPON-DIVOOX: parte del viaje la paga Divoox (el conductor cobra en mano solo el resto).
        regaloDivoox: f.regalo_monto == null ? 0 : Number(f.regalo_monto),
        // C-SALDO-CLIENTE: lo que el pasajero paga con su Saldo Divoox (Divoox se lo paga al conductor).
        saldoDivoox: Number(f.saldo_divoox ?? 0),
        // C-BS-EN-MANO: lo que cobra en mano, en dólares y en bolívares con la tasa fijada del viaje.
        enMano:
          f.total == null || f.metodo_pago === 'tarjeta'
            ? null
            : montoEnMano(
                pagaEnMano(
                  Number(f.total),
                  { monto: f.regalo_monto == null ? 0 : Number(f.regalo_monto) },
                  Number(f.saldo_divoox ?? 0),
                ),
                String(f.moneda ?? 'USD'),
                str(f.pais),
                tasas.at(i) ?? null,
              ),
        // C-PAGO-DIVIDIDO: cuánto le llega por Pago Móvil y cuánto en efectivo (la oferta lo dice).
        partes:
          f.total == null
            ? null
            : partesEnMano({
                enMano: pagaEnMano(
                  Number(f.total),
                  { monto: f.regalo_monto == null ? 0 : Number(f.regalo_monto) },
                  Number(f.saldo_divoox ?? 0),
                ),
                metodo: String(f.metodo_pago ?? 'efectivo'),
                pagoMovilParte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
              }),
        // C-CARRO-CATEGORIAS, C-CARRO-DINAMICA y C-VIAJE-PARADAS: la oferta dice la categoría del
        // viaje, si lleva tarifa dinámica (ya incluida en lo que gana) y por dónde para.
        categoria: String(f.categoria ?? 'estandar'),
        // C-CARGA: en Carga, la categoría es el vehículo pedido; y cuántos ayudantes lleva.
        ayudantes: Number(f.ayudantes ?? 0),
        // C-CARGA-REFRIGERADA: la carga en frío dice su temperatura y qué es (null si no es en frío).
        frio:
          f.frio_rango != null && f.frio_mercancia != null
            ? { rango: String(f.frio_rango), mercancia: String(f.frio_mercancia) }
            : null,
        multiplicadorPb: Number(f.multiplicador_pb ?? 10_000),
        // C-PRECIO-ZONA: el viaje va con el precio fijo de la zona (ya es lo que gana) y si es de ida
        // y vuelta (la vuelta es la parada y termina donde empezó).
        precioZona: f.precio_zona != null,
        idaVuelta: f.ida_vuelta != null,
        paradas: leerParadas(f.paradas_json == null ? null : String(f.paradas_json)).map(
          (p) => p.direccion,
        ),
        // C-VIAJE-PROGRAMADO: la oferta dice que es una reserva y para cuándo (UTC, ISO).
        programadoPara:
          f.programado_para == null
            ? null
            : new Date(`${String(f.programado_para).replace(' ', 'T')}Z`).toISOString(),
        // C-CONDUCTOR-CONFIANZA y C-VIAJES-FIJOS: la oferta dice que es de un cliente que lo eligió de
        // confianza (solo para él, por un minuto), si es un viaje fijo y si lleva a un menor.
        deConfianza: f.conductor_preferido_id === u.id,
        // C-CLIENTE-FIJO-ROTULO: solo en la exclusiva, el primer nombre de su cliente fijo.
        // C-REFERENCIA-PRIVADA: si viaja un menor u otra persona, ese nombre también espera.
        clienteNombre:
          f.conductor_preferido_id === u.id && f.menor_nombre == null && f.pasajero_nombre == null
            ? primerNombre(str(f.cliente_nombre)) || null
            : null,
        // C-VIAJE-DIRECTO: el pasajero que tiene al lado lo pidió con su código (rótulo propio).
        directo: f.directo === 1,
        viajeFijo: f.rutina_id != null,
        // C-REFERENCIA-PRIVADA: avisa que viaja un menor, sin su nombre hasta aceptar.
        menor: f.menor_nombre == null ? null : nombreAlAceptar(idiomaOferta),
        // C-VIAJE-TERCERO: «viaje para otra persona · Pagado / Cobrar en efectivo», sin nombres.
        paraOtro: terceroOferta(
          terceroParaConductor({
            pasajero_nombre: str(f.pasajero_nombre),
            metodo_pago: String(f.metodo_pago ?? 'efectivo'),
            pago_movil_parte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
          }),
          idiomaOferta,
        ),
      };
    }),
  });
});

/**
 * C-RUTA-AL-PASAJERO (17 dic 2026, todos los países): la línea por las calles de la etapa en que va el
 * conductor (hasta la recogida, la parada que toca o el destino), para dibujarla en su mapa de Google
 * apenas acepta. Solo del viaje que es suyo. Nunca falla: sin línea, `puntos: null` y la app deja la
 * línea recta. Ver `rutaMapaConductor.ts` (sin tráfico, tope propio por día, sin guardar nada).
 */
viajes.get(
  '/conductor/operaciones/:id/ruta-mapa',
  // Memoria del aislado, cero escrituras: 12 consultas cada 10 minutos por conductor.
  limiteIntentos(12, 600_000, (c) => c.get('usuario')?.id ?? 'sin-sesion'),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const lat = Number(c.req.query('lat'));
    const lng = Number(c.req.query('lng'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
      throw new ErrorDatos('Falta tu ubicación.', undefined, 422);
    const f = await base(c)
      .prepare(
        `SELECT v.estado, v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE o.id = ? AND o.conductor_id = ? AND o.estado_general IN ('asignada', 'en_curso')`,
      )
      .bind(c.req.param('id'), u.id)
      .first<{
        estado: string;
        origen_lat: number;
        origen_lng: number;
        destino_lat: number;
        destino_lng: number;
      }>();
    if (!f) throw new ErrorDatos('Ese viaje ya no es tuyo.', undefined, 404);
    const paradas = f.estado === 'en_curso' ? await paradasDe(base(c), c.req.param('id')) : [];
    const { etapa, hacia } = etapaDelViaje(
      {
        estado: f.estado,
        origen: { lat: Number(f.origen_lat), lng: Number(f.origen_lng) },
        destino: { lat: Number(f.destino_lat), lng: Number(f.destino_lng) },
      },
      paradas,
    );
    const r = await rutaParaElMapa(c.env, base(c), { lat, lng }, hacia, etapa);
    if (!r.puntos) console.warn(`rutas-mapa: sin línea (${r.motivo})`);
    c.header('Cache-Control', 'private, no-store');
    return c.json({
      etapa: r.etapa,
      puntos: r.puntos,
      distanciaM: r.distanciaM,
      duracionS: r.duracionS,
    });
  },
);

/**
 * El viaje en curso del conductor, con lo que necesita la pantalla (M4): a quién recoge, cuánto
 * cobra en mano, desde cuándo espera y cuánto dura la espera gratis de SU tarifa.
 */
viajes.get('/conductor/operaciones/actual', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-MENOS-LLAMADAS: el viaje en curso y el que dejó de ser suyo, en la misma llamada.
  const junta = agrupador(base(c));
  const perdidoDe = viajePerdido(junta, u.id);
  // Si hay viaje en curso nadie la espera: un error suyo no puede quedar suelto.
  perdidoDe.catch(() => undefined);
  const f = await junta
    .prepare(
      `SELECT o.id, o.servicio_id, o.version, v.estado, v.origen_direccion, v.destino_direccion,
              v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng, v.pasajeros, v.metodo_pago,
              v.intentos_pin, v.pin_requerido, COALESCE(${SQL_RELOJ_LLEGADA},v.llego_en) AS llego_en, v.categoria, v.ayudantes, q.multiplicador_pb,
              json_extract(q.tarifa_json, '$.esperaParadaGratisS') AS espera_parada_gratis_s,
              ${SQL_SEGUNDOS_ESPERA} AS segundos_esperando,
              q.total, q.moneda, json_extract(q.tarifa_json, '$.esperaGratisS') AS espera_gratis_s,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio,
              (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais,
              p.nombre AS pasajero, p.idioma AS pasajero_idioma,
              e.descripcion AS paquete_descripcion, e.destinatario_nombre AS paquete_destinatario, e.a_nombre_de AS paquete_a_nombre_de,
              e.foto_recogida IS NOT NULL AS paquete_foto, e.foto_entrega IS NOT NULL AS paquete_foto_entrega,
              e.tamano AS paquete_tamano, e.frio_rango, e.frio_mercancia, v.menor_nombre, v.rutina_id IS NOT NULL AS viaje_fijo,
              v.ref_tasa, v.ref_fecha,
              -- C-PRECIO-ZONA: con precio de la zona no se saltan paradas (la app esconde el botón).
              json_extract(q.desglose_json, '$.precioZona') IS NOT NULL AS precio_zona,
              (SELECT rg.monto FROM usos_cupon_divoox rg WHERE rg.operacion_id = o.id AND rg.estado <> 'liberado') AS regalo_monto,
              COALESCE(v.saldo_divoox, 0) AS saldo_divoox_viaje, v.pago_movil_parte,
              ${SQL_CUBRE_FUNDADOR} AS invitada,
              v.pasajero_nombre AS tercero_nombre, v.efectivo_cobrado_en IS NOT NULL AS efectivo_cobrado,
              (SELECT pm.estado FROM viajes_pago_movil pm WHERE pm.operacion_id = o.id) AS pago_movil_estado,
              -- C-SECTOR-EN-OFERTA: la ciudad y el sector de cada punto.
              v.sectores_json, o.zona_id
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN envios_persona e ON e.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN usuarios p ON p.id = o.cliente_id
        WHERE o.conductor_id = ? AND o.estado_general IN ('asignada', 'en_curso')`,
    )
    .bind(u.id)
    .first<Record<string, unknown>>();
  // C-UN-VIAJE-UN-CONDUCTOR: sin viaje en curso, si en las últimas horas uno dejó de ser suyo sin que
  // él lo soltara (el pasajero canceló o pidió otro), la app pone la pantalla roja (una vez).
  if (!f) return c.json({ operacion: null, perdido: await perdidoDe });
  // C-VIAJE-TERCERO: a quién recoge (la persona) y quién pidió y paga (a quien llama si hace falta).
  const paraOtro = terceroParaConductor({
    pasajero_nombre: str(f.tercero_nombre),
    metodo_pago: String(f.metodo_pago ?? 'efectivo'),
    pago_movil_parte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
  });
  const quienPide = String(f.pasajero ?? '').split(' ')[0] ?? '';
  // C-CUPON-DIVOOX: «Cobra X · Divoox te paga Y».
  const regaloDivoox = f.regalo_monto == null ? 0 : Number(f.regalo_monto);
  // C-SALDO-CLIENTE: «Cobras en mano X · Divoox te paga Y» también con el Saldo Divoox del pasajero.
  const saldoDivoox = Number(f.saldo_divoox_viaje ?? 0);
  // C-PROMO-CONDUCTOR-FUNDADOR: la primera carrera de un cliente nuevo la invita él (hasta el tope):
  // cobra en mano solo lo que pasa de ahí.
  const invitada = Number(f.invitada ?? 0);
  const cobrarEnMano =
    f.total == null
      ? null
      : pagaEnMano(Number(f.total), { monto: regaloDivoox + invitada }, saldoDivoox);
  // C-BS-EN-MANO: la tasa FIJADA del viaje (la misma que ve el pasajero), no la de este momento.
  const tasa = await tasaDeOperacion(base(c), str(f.pais), str(f.moneda), {
    tasa: f.ref_tasa == null ? null : Number(f.ref_tasa),
    fecha: str(f.ref_fecha),
  });

  // C-VIAJE-SIN-SENAL: la huella del código del pasajero (y del PIN de entrega de un envío), para
  // que la app lo compruebe sin conexión. Nunca viaja el código; el servidor lo vuelve a comparar.
  const codigos = await base(c)
    .prepare(
      `SELECT v.pin_recogida, e.pin_entrega FROM viajes v
         LEFT JOIN envios_persona e ON e.operacion_id = v.operacion_id WHERE v.operacion_id = ?`,
    )
    .bind(String(f.id))
    .first<{ pin_recogida: string | null; pin_entrega: string | null }>();
  const antesDeIniciar = f.estado === 'asignado' || f.estado === 'conductor_llego';
  const paradas = await paradasDe(base(c), String(f.id));
  // C-SECTOR-EN-OFERTA: lo mismo que en la oferta, para la pantalla del viaje.
  const sectores = await sectoresParaApp(base(c), f, paradas);

  return c.json({
    operacion: {
      ...f,
      codigo_huella:
        antesDeIniciar && codigos?.pin_recogida
          ? huellaCodigo(String(f.id), codigos.pin_recogida)
          : null,
      entrega_huella: codigos?.pin_entrega
        ? huellaCodigo(String(f.id), codigos.pin_entrega, 'entrega')
        : null,
      origen_direccion: paraMostrar(f.origen_direccion),
      destino_direccion: paraMostrar(f.destino_direccion),
      regalo_divoox: regaloDivoox,
      saldo_divoox: saldoDivoox,
      // C-PROMO-CONDUCTOR-FUNDADOR: lo que invita él en esta carrera (0 si no es invitada). Solo se
      // sabe después de aceptar: la oferta llega sin marca.
      invitada_fundador: invitada,
      cobrar_en_mano: cobrarEnMano,
      // C-QUIEN-PAGA-VIAJES: la tarifa de servicio que pagó el pasajero (va en lo que cobra) y la
      // comisión entera de Divoox apartada de su saldo (la tarifa más su parte, si la hay).
      tarifa_servicio: Number(f.tarifa_servicio ?? 0),
      comision_divoox: (await reservaDeViaje(base(c), String(f.id), u.id)).monto,
      // C-BS-REFERENCIA: lo que cobra en mano, con su equivalente en bolívares (informativo).
      referencia: cobrarEnMano == null ? null : referenciaConTasa(cobrarEnMano, tasa),
      // C-BS-EN-MANO: lo mismo con «sinTasa» (la pantalla lo dice) y el total en las dos monedas.
      en_mano:
        cobrarEnMano == null
          ? null
          : montoEnMano(cobrarEnMano, String(f.moneda ?? 'USD'), str(f.pais), tasa),
      // C-PAGO-DIVIDIDO: lo que cobra por Pago Móvil y lo que cobra en efectivo, cada uno en dólares
      // y en bolívares, y lo que ya confirmó de cada parte.
      partes:
        cobrarEnMano == null
          ? null
          : partesConMonto(
              montoEnMano(cobrarEnMano, String(f.moneda ?? 'USD'), str(f.pais), tasa),
              partesEnMano({
                enMano: cobrarEnMano,
                metodo: String(f.metodo_pago ?? 'efectivo'),
                pagoMovilParte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
              }),
            ),
      efectivo_confirmado: await efectivoConfirmado(base(c), String(f.id)),
      total_local: f.total == null ? null : referenciaConTasa(Number(f.total), tasa),
      pasajero: paraOtro ? paraOtro.nombre : quienPide,
      tercero_nombre: undefined,
      // C-VOZ-BIENVENIDA: el idioma de la app del pasajero (o de quien pidió el viaje para otro), para
      // que la voz de Driver lo salude en su idioma. Solo «es» o «en»; ningún otro dato.
      voz_idioma: f.pasajero_idioma === 'en' ? 'en' : f.pasajero_idioma === 'es' ? 'es' : null,
      paraOtro,
      // C-VIAJE-TERCERO: quien pidió el viaje (el que paga y a quien se llama), y si ya cobró el
      // efectivo o le llegó el pago móvil (sin eso, «Empezar viaje» no se enciende).
      pide_nombre: paraOtro ? quienPide : null,
      efectivo_cobrado: Number(f.efectivo_cobrado ?? 0) === 1,
      pago_movil_estado: str(f.pago_movil_estado),
      // C-VIAJE-PARADAS: las paradas del viaje, en orden, con su estado y su espera.
      paradas,
      // C-SECTOR-EN-OFERTA: «Recoger: San Félix · El Tubo» en la pantalla del viaje.
      sectores_json: undefined,
      origen_sector: sectores.origenSector,
      destino_sector: sectores.destinoSector,
      paradas_sector: sectores.paradasSector,
      // C-CAMBIAR-DESTINO: el último cambio de destino del pasajero (la franja del aviso).
      destino_cambiado: await ultimoCambioDestino(base(c), String(f.id)),
      // C-MOVER-RECOGIDA: el último cambio de recogida del pasajero (la franja) y si hay «Llamar».
      recogida_cambiada: await ultimoCambioRecogida(base(c), String(f.id)),
      llamada_oculta: llamadaOcultaDisponible(c.env, str(f.pais), String(f.estado)),
      // C-LLAMADA-APP: «Llamar por la app» y la llamada del pasajero que está sonando.
      llamada_app: await llamadaAppDelViaje(c.env, base(c), {
        operacionId: String(f.id),
        pais: str(f.pais),
        estado: String(f.estado),
        yo: u.id,
      }),
      espera_parada_gratis_s:
        f.espera_parada_gratis_s == null ? 120 : Number(f.espera_parada_gratis_s),
      espera_gratis_s:
        f.espera_gratis_s == null ? ESPERA_GRATIS_S_POR_DEFECTO : Number(f.espera_gratis_s),
      intentos_pin_quedan: Math.max(0, INTENTOS_PIN_MAXIMOS - Number(f.intentos_pin ?? 0)),
      // C-INICIO-IMPOSIBLE-DE-OLVIDAR: dónde marcó «Llegué» (la pantalla «Viaje sin iniciar» y el
      // recordatorio miden desde ahí).
      llegada:
        f.estado === 'conductor_llego' ? await llegadaParaDriver(base(c), String(f.id)) : null,
      // C-PIN-CON-SALIDA: el pasajero confirmó «Ya estoy con mi conductor»: empieza sin código.
      // C-VIAJE-TERCERO (26 dic 2026): un viaje para otra persona ya no lleva código, pero las Driver
      // anteriores lo piden siempre y nadie podría dárselo. Con esto no lo piden. Va desde que acepta:
      // una Driver vieja que marca «Llegué» sin señal se queda con lo último que leyó. La Driver nueva
      // no lo mira en un viaje sin código.
      abordaje_confirmado:
        (paraOtro != null && !Number(f.pin_requerido)) ||
        (await abordajeConfirmado(base(c), String(f.id), u.id)),
      // C-CHAT-VIAJE-LLEGA: lo que el conductor no ha visto del chat y el último mensaje.
      ...(await resumenChatViaje(base(c), String(f.id), u.id)),
    },
  });
});

/** El viaje no es para este conductor: el mismo aviso antes de intentarlo o después. */
function avisarNoSeTomo(resultado: 'ocupado' | 'otro_conductor' | 'no_disponible'): never {
  if (resultado === 'ocupado')
    throw new ErrorDatos('Termina tu entrega actual antes de aceptar otra.', undefined, 409);
  if (resultado === 'otro_conductor')
    throw new ErrorDatos('Otro conductor ya tomó este viaje.', undefined, 409);
  throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
}

viajes.post('/conductor/operaciones/:id/aceptar', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  // C-PRUEBA-TIMBRE: tocar Aceptar en una prueba solo cuenta «Me llegó»: ni viaje, ni cobro, ni bono.
  if (esIdPrueba(id)) {
    if (await responderPrueba(base(c), id, u.id, 'aceptada'))
      return c.json({ ok: true, prueba: true });
    throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
  }
  const clave = claveDe(c, 'aceptar', id);
  const oferta = await base(c)
    .prepare(
      `SELECT vehiculo_id, (estado = 'ofrecida' AND expira_en > datetime('now')) AS vigente
         FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?`,
    )
    .bind(id, u.id)
    .first<{ vehiculo_id: string; vigente: number }>();
  if (!oferta) throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
  // C-RESERVA-POR-VUELTA: con la oferta ya cerrada solo sigue quien tiene el viaje (un reintento). A
  // los demás se les dice por qué sin tocar nada: ni el regalo, ni el saldo, ni la comisión.
  if (!oferta.vigente) {
    const cerrada = await porQueNoSeTomo(base(c), id, u.id);
    if (cerrada.resultado !== 'ya_es_tuya' && cerrada.resultado !== 'tomada')
      avisarNoSeTomo(cerrada.resultado);
  }
  // C-VIAJE-SEGURIDAD-2: con 12 horas al volante en 24, primero descansa.
  await revisarHorasAlVolante(base(c), u.id);
  // C-MOTO-CIUDAD: donde la ciudad lo pide, la selfie con el casco puesto de las últimas 12 horas.
  await revisarSelfieCasco(base(c), u.id, id);
  // C-ESPERA-ACREDITADA: leer antes de cualquier reserva. El reintento solo
  // recupera el resultado de la primera aceptación, aunque cambiara el piloto.
  const esperaGps = oferta.vigente
    ? await pilotoEspera(base(c), u.id, c.req.header('x-tumbite-app'))
    : undefined;
  // C-CUPON-DIVOOX: un viaje con regalo no lo toma quien lo pidió (su cuenta, teléfono o aparato) ni
  // quien ya llegó al tope de viajes con regalo del día.
  await tomarRegaloConductor(base(c), id, u.id, await aparatoDe(c));
  // C-SALDO-CLIENTE: tampoco un viaje pagado con el Saldo Divoox de su propia cuenta o teléfono.
  // Si algo de aquí hasta aceptar lo frena (su propio saldo, su tope o su prepago que no alcanza para
  // la comisión), el regalo y el saldo que quedaron a su nombre se sueltan: no le cuentan para su tope
  // del día y el viaje queda libre para el siguiente conductor (C-VIGIA-SALDO-CIRCUITO).
  const soltarLoTomado = async () => {
    await soltarRegaloConductor(base(c), id, u.id);
    await soltarSaldoConductor(base(c), id, u.id);
  };
  try {
    await tomarSaldoConductor(base(c), id, u.id, await aparatoDe(c));
    // C-PROMO-CONDUCTOR-FUNDADOR: una carrera invitada solo la toma un conductor apuntado y por debajo
    // de su tope del día (lo comprueba la misma sentencia que la marca).
    await tomarFundador(base(c), id, u.id);
  } catch (e) {
    await soltarLoTomado();
    throw e;
  }
  // M7 (C-VIAJE-COMISION): si en ese mercado rige el prepago, la comisión prevista se aparta ANTES
  // de aceptar; si el saldo no alcanza, no se acepta.
  const info = await base(c)
    .prepare(
      `SELECT o.servicio_id, o.zona_id, z.pais, q.total, q.moneda,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio FROM operaciones o
         JOIN zonas z ON z.id = o.zona_id
         JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      servicio_id: string;
      zona_id: string;
      pais: string;
      total: number | null;
      moneda: string | null;
      tarifa_servicio: number;
    }>();
  let comision: Parameters<typeof reservarComisionViaje>[1] | null = null;
  if (info?.total != null && info.moneda) {
    comision = {
      // C-CARGA-COMISION-UNA-REGLA: la misma regla que la oferta (Carga cobra como Carro).
      servicio: servicioFinancieroViaje(info.servicio_id),
      pais: info.pais,
      ciudad: info.zona_id,
      moneda: info.moneda,
      operacionId: id,
      conductorId: u.id,
      // C-QUIEN-PAGA-VIAJES: la comisión entera, sobre el precio del viaje (sin la tarifa de
      // servicio que el pasajero le paga en mano y que el saldo entrega a Divoox).
      // C-PROMO-CONDUCTOR-FUNDADOR: sin comisión sobre la parte invitada.
      valor: baseComisionConInvitada(
        info.total - Number(info.tarifa_servicio ?? 0),
        await fundadorDeOperacion(base(c), id),
      ),
    };
    const reserva = await reservarComisionViaje(base(c), comision);
    if (reserva.monto <= 0) comision = null; // Aquí no rige comisión: nada que comprobar después.
    if (!reserva.ok) {
      await soltarLoTomado();
      throw new ErrorDatos(
        // C-CREDITO-CONDUCTOR: con crédito en su ciudad, el «no» es porque llegó al límite.
        reserva.credito > 0
          ? TEXTO_LIMITE_CREDITO.viaje
          : 'Tu saldo prepago no alcanza para la comisión de este viaje. Recarga para aceptarlo.',
        undefined,
        409,
      );
    }
    // C-SALDO-BAJO: si con esta comisión le queda poco saldo, se le avisa una vez.
    await revisarSaldoBajo(c.env, base(c), {
      quien: 'conductor',
      cuentaId: u.id,
      usuarioId: u.id,
      pais: info.pais,
      moneda: info.moneda,
      porOperacion: reserva.monto,
    });
  }
  // C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026): si dos aceptan casi a la vez, gana el que está a menos
  // minutos de la recogida, luego el de menos carreras hoy, luego el azar (ventana corta; sin
  // competencia no espera). La sentencia atómica de abajo sigue siendo la que entrega el viaje.
  const duelo = await decidirAceptacion(base(c), { operacionId: id, conductorId: u.id });
  const r: ResultadoAceptar =
    duelo === 'pierde'
      ? { resultado: 'otro_conductor' }
      : await aceptarOperacion(base(c), {
          operacionId: id,
          conductorId: u.id,
          vehiculoId: oferta.vehiculo_id,
          esperaGps,
          clave,
        });
  if (r.resultado === 'tomada' || r.resultado === 'ya_es_tuya') {
    if (r.resultado === 'tomada')
      await contarUsoDestino(base(c), u.id).catch((error: unknown) =>
        console.error('modo destino: fallo al contar viaje', id, error),
      );
    // C-RESERVA-POR-VUELTA: con el viaje ya suyo, su comisión tiene que estar apartada (otra petición
    // suya pudo devolverla mientras tanto). Si no alcanza, el viaje sigue y queda para el equipo:
    // al terminarlo sin nada cobrado, la pieza «viajes» de la salud se pone en rojo
    // (C-RESERVA-SIN-VENTANA lo prueba).
    if (comision && !(await reservaDeViaje(base(c), id, u.id)).apartada) {
      const otra = await reservarComisionViaje(base(c), comision);
      if (!otra.ok)
        await guardarError(
          base(c),
          'POST',
          '/viajes · comision-al-aceptar',
          new Error(`El viaje ${id} quedó sin la comisión apartada (${otra.monto})`),
          u.id,
        ).catch((x: unknown) => console.error('viajes: comisión sin apartar', id, x));
    }
    // C-VIAJES-FIJOS: el responsable del menor sabe quién va por él.
    if (r.resultado === 'tomada') await avisarResponsableMenor(c.env, base(c), id, 'aceptado');
    // C-VIAJE-DIRECTO: el conductor que el pasajero eligió por su código queda de confianza.
    if (r.resultado === 'tomada')
      await directoAceptado(base(c), id, u.id).catch((e: unknown) =>
        console.error('viaje directo: confianza al aceptar', id, e),
      );
    // C-AVISOS-VIAJE: el pasajero sabe que su conductor va por él (nombre, vehículo y placa).
    if (r.resultado === 'tomada') await avisarPasoViaje(c.env, base(c), id, 'aceptado');
    // C-VIAJE-TERCERO: la persona que viaja recibe la placa, su código y el seguimiento (una vez).
    if (r.resultado === 'tomada')
      await avisarPasajeroTercero(
        c.env,
        base(c),
        (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, ''),
        id,
      );
    // C-BS-EN-MANO: un viaje cotizado sin tasa la fija al tener conductor (los dos ven la misma).
    if (r.resultado === 'tomada') await fijarTasaViaje(base(c), id);
    // C-REGRESO-PASAJERO: si iba de regreso, el uso del día se cuenta ahora (al aceptar).
    // Un fallo del contador nunca tumba la aceptación: queda en el registro de errores.
    if (r.resultado === 'tomada')
      await contarUsoRegreso(base(c), u.id).catch((e: unknown) =>
        guardarError(base(c), 'POST', '/viajes · contar-uso-regreso', e, u.id).catch((x: unknown) =>
          console.error('regreso: no se pudo guardar el error del contador', x),
        ),
      );
    return c.json({ ok: true, operacionId: r.operacionId, version: r.version });
  }
  // No se lo quedó: lo apartado vuelve al prepago.
  await devolverReservaViaje(base(c), id, u.id, 'no_aceptado');
  await soltarRegaloConductor(base(c), id, u.id);
  await soltarSaldoConductor(base(c), id, u.id);
  return avisarNoSeTomo(r.resultado);
});

viajes.post('/conductor/operaciones/:id/rechazar', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-PRUEBA-TIMBRE: rechazar una prueba también es «la tuve delante»; no mueve el despacho ni cuenta en su contra.
  if (esIdPrueba(c.req.param('id'))) {
    await responderPrueba(base(c), c.req.param('id'), u.id, 'rechazada');
    return c.json({ ok: true, prueba: true });
  }
  await base(c)
    .prepare(
      "UPDATE ofertas_operacion SET estado = 'rechazada', respondida_en = datetime('now') WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
    )
    .bind(c.req.param('id'), u.id)
    .run();
  // M3: si lo rechaza, el viaje pasa al siguiente conductor de una vez (no espera al reloj).
  await repartirOperaciones(c.env, base(c), undefined, { primero: [c.req.param('id')] }).catch(
    (e: unknown) => console.error('viajes: despacho al rechazar', e),
  );
  return c.json({ ok: true });
});

/**
 * «No se presentó»: la comisión apartada vuelve al conductor, el regalo al cupón y el Saldo Divoox
 * entero al pasajero (C-SALDO-CLIENTE: el cargo, si lo hay, va como deuda como hoy). Idempotente.
 */
async function devolverApartadosNoShow(db: D1Database, id: string, conductorId: string) {
  await devolverReservaViaje(db, id, conductorId, 'no_se_presento');
  await liberarRegalo(db, id, 'no_se_presento');
  await liberarSaldoViaje(db, id, 'no_se_presento');
}

viajes.post('/conductor/operaciones/:id/liberar', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  const clave = claveDe(c, 'liberar', id);
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().max(200).default('') }));
  const ok = await liberarViaje(base(c), { operacionId: id, conductorId: u.id, motivo, clave });
  if (ok) {
    // C-RESERVA-VIAJE-DEVUELTA: lo apartado vuelve ANTES del aviso (un aviso lento o fallido ya no
    // deja la comisión apartada en un viaje que no es suyo).
    await devolverReservaViaje(base(c), id, u.id, 'soltado');
    await soltarRegaloConductor(base(c), id, u.id);
    await soltarSaldoConductor(base(c), id, u.id);
    // C-AVISOS-VIAJE: «Tu conductor canceló, buscamos otro».
    await avisarPasoViaje(c.env, base(c), id, 'liberado');
  }
  if (!ok) {
    // Reintento de una liberación que ya se hizo: la misma respuesta.
    const hora = await horaDelEvento(base(c), clave);
    if (hora) {
      // C-RESERVA-VIAJE-DEVUELTA: si el primer intento se cortó antes de devolver, se termina aquí
      // (solo reservas de antes de soltarlo; la del conductor que lo tomó después no se toca).
      await devolverReservasSinViaje(base(c), id, 'soltado', hora);
      await soltarRegaloConductor(base(c), id, u.id);
      await soltarSaldoConductor(base(c), id, u.id);
      return c.json({ ok: true });
    }
    throw new ErrorDatos('Este viaje ya no se puede soltar.', undefined, 409);
  }
  await repartirOperaciones(c.env, base(c), undefined, { primero: [id] }).catch((e: unknown) =>
    console.error('viajes: despacho al soltar', e),
  );
  return c.json({ ok: true });
});

const MOMENTO_MENOR = new Map<string, MomentoMenor>([
  ['llegue', 'llego'],
  ['iniciar', 'recogido'],
  ['terminar', 'dejado'],
  ['no-se-presento', 'no_se_presento'],
]);

/** C-AVISOS-VIAJE: el aviso al pasajero de cada paso del conductor (candado en avisosViaje.test.ts). */
const AVISO_DEL_PASO = new Map<string, PasoPasajero>([
  ['llegue', 'llego'],
  ['iniciar', 'en_curso'],
  ['terminar', 'terminado'],
  ['no-se-presento', 'no_show'],
]);

/** Cómo terminó el viaje respecto del destino (C-VIAJE-DESTINO-TOLERANTE). */
export type MotivoFinFuera = 'pasajero_bajo_antes' | 'ubicacion_vieja' | 'app_sin_confirmacion';
export type FinViaje = {
  lat: number | null;
  lng: number | null;
  distanciaM: number | null;
  fuera: MotivoFinFuera | null;
};

/**
 * C-VIAJE-DESTINO-TOLERANTE: decide cómo se termina. Dentro del radio (100 m más la precisión, tope
 * 300 m) termina normal. Sin lectura reciente termina igual y queda marcado: una ubicación vieja no
 * prueba que no llegó. Fuera del radio, la app nueva manda «preguntar» y recibe la pregunta; con
 * «confirmado» termina marcado. La app vieja (sin el campo) nunca queda trabada: termina marcado.
 */
export function decidirFinViaje(
  yo: { lat: number; lng: number; precision_m: number | null } | null | undefined,
  destino: { lat: number; lng: number },
  fueraDestino: unknown,
): FinViaje {
  if (!yo) return { lat: null, lng: null, distanciaM: null, fuera: 'ubicacion_vieja' };
  const distanciaM = metrosEntre(yo, destino);
  const base = { lat: yo.lat, lng: yo.lng, distanciaM };
  if (distanciaM <= radioConPrecision(RADIO_DESTINO_VIAJE_M, yo.precision_m))
    return { ...base, fuera: null };
  if (fueraDestino === 'confirmado') return { ...base, fuera: 'pasajero_bajo_antes' };
  if (fueraDestino === 'preguntar')
    throw new ErrorDatos('¿El pasajero se bajó antes del destino?', 'confirmar_fuera_destino', 409);
  return { ...base, fuera: 'app_sin_confirmacion' };
}

/** Cómo empezó el viaje respecto de la recogida (C-INICIO-FUERA-DEL-PUNTO). */
export type InicioViaje = { distanciaM: number | null; fuera: 'con_codigo' | 'sin_codigo' | null };

export const LEJOS_PARA_INICIAR =
  'Estás lejos del punto de recogida. Vuelve a donde te espera tu pasajero para iniciar el viaje.';

/**
 * C-INICIO-FUERA-DEL-PUNTO (8 dic 2026, viaje de Kriss Keiner en Guayana): «Llegué» ya probó que el
 * conductor estuvo en la recogida. Si el pasajero sale a buscarlo (una universidad o un conjunto que
 * no deja entrar), el viaje no puede quedar trabado. Dentro del radio empieza normal. Fuera: con el
 * código del pasajero (que solo tiene él) empieza a cualquier distancia; sin código, hasta 1 km o sin
 * una lectura reciente (una lectura vieja no prueba nada). En los dos casos queda marcado para
 * revisión. Solo un viaje sin código a más de 1 km recibe 409, con un mensaje que dice qué hacer.
 */
export function decidirInicioViaje(
  yo: { lat: number; lng: number; precision_m: number | null } | null | undefined,
  origen: { lat: number; lng: number },
  conCodigo: boolean,
  /** C-PIN-MATA-MAPA: en un viaje de pasajeros CON código, el 409 le dice que pida el PIN. */
  pinPosible = false,
  /**
   * C-VIAJE-SIN-PIN: en un viaje de pasajeros sin código, si el conductor confirmó en Driver que el
   * pasajero va con él («Ya tengo al pasajero»). Lejos de 1 km, eso reemplaza al código: sin la
   * confirmación, el 409 se la pide. `null`: no es un viaje de pasajeros sin código.
   */
  conPasajero: boolean | null = null,
  /** C-DISTANCIA-POR-PAIS: la distancia del mensaje, en la unidad del país del viaje. */
  pais: string | null = null,
): InicioViaje {
  const distanciaM = yo ? metrosEntre(yo, origen) : null;
  if (yo && distanciaM != null && distanciaM <= radioConPrecision(RADIO_LLEGADA_M, yo.precision_m))
    return { distanciaM, fuera: null };
  if (conCodigo) return { distanciaM, fuera: 'con_codigo' };
  if (distanciaM == null || distanciaM <= RADIO_INICIO_SIN_CODIGO_M)
    return { distanciaM, fuera: 'sin_codigo' };
  if (pinPosible) throw new ErrorDatos(PIN_PARA_INICIAR, 'pin', 409, CODIGO_PIN_PARA_INICIAR);
  if (conPasajero === true) return { distanciaM, fuera: 'sin_codigo' };
  if (conPasajero === false)
    throw new ErrorDatos(
      enUnidadDelPais(CONFIRMAR_LEJOS, pais),
      'conPasajero',
      409,
      CODIGO_CONFIRMAR_LEJOS,
    );
  throw new ErrorDatos(LEJOS_PARA_INICIAR, undefined, 409);
}

const DETALLE_FIN_FUERA = new Map<MotivoFinFuera, string>([
  ['pasajero_bajo_antes', 'El conductor confirmó que el pasajero se bajó antes del destino'],
  ['ubicacion_vieja', 'Terminado sin una ubicación reciente del conductor'],
  ['app_sin_confirmacion', 'Terminado lejos del destino desde una app sin la pregunta'],
]);

/** Guarda el punto real de fin y, si fue fuera del destino, lo deja para revisión. */
/**
 * C-VIAJE-SIN-SENAL: pone la hora real del paso (cuando el conductor deslizó, no cuando llegó la
 * señal) y lo deja guardado y en las alertas del equipo. Guardar la alerta nunca frena el paso.
 */
async function asentarPasoSinSenal(
  db: D1Database,
  op: {
    id: string;
    origen_lat: number | null;
    origen_lng: number | null;
    destino_lat: number | null;
    destino_lng: number | null;
  },
  conductorId: string,
  nombre: string,
  sinSenal: PasoSinSenal,
  saltaLlegue: boolean,
  clave: string,
  corteEsperaS?: number,
) {
  if (saltaLlegue) await ponerHoraReal(db, op.id, 'llegue', sinSenal.demoraS);
  await ponerHoraReal(
    db,
    op.id,
    nombre,
    sinSenal.demoraS,
    corteEsperaS == null ? undefined : { conductorId, corteEsperaS },
  );
  // C-VIAJE-SIN-SENAL-COMPLETO: el historial del paso lleva el punto y la hora en que tocó.
  await anotarPasoSinSenalEnHistorial(db, op.id, clave, sinSenal).catch((e: unknown) =>
    console.error('viajes: historial del paso sin conexión', op.id, nombre, e),
  );
  const punto =
    nombre === 'terminar'
      ? { lat: op.destino_lat, lng: op.destino_lng }
      : { lat: op.origen_lat, lng: op.origen_lng };
  await registrarPasoSinSenal(db, {
    operacionId: op.id,
    conductorId,
    paso: nombre,
    sinSenal,
    distanciaM:
      sinSenal.lectura && punto.lat != null && punto.lng != null
        ? metrosEntre(sinSenal.lectura, { lat: punto.lat, lng: punto.lng })
        : null,
  }).catch((e: unknown) => console.error('viajes: paso sin conexión', op.id, nombre, e));
}

async function guardarFinViaje(db: D1Database, id: string, conductorId: string, f: FinViaje) {
  await db
    .prepare(
      'UPDATE viajes SET fin_lat = ?, fin_lng = ?, fin_distancia_destino_m = ?, fin_fuera_destino = ? WHERE operacion_id = ?',
    )
    .bind(f.lat, f.lng, f.distanciaM, f.fuera, id)
    .run();
  if (!f.fuera) return;
  await alerta(db, {
    tipo: 'fin_fuera_destino',
    operacionId: id,
    conductorId,
    detalle: `${DETALLE_FIN_FUERA.get(f.fuera) ?? f.fuera}${
      f.distanciaM != null ? ` (a ${f.distanciaM} m del destino)` : ''
    }.`,
  });
}

async function responderReintento(
  c: Ctx,
  db: D1Database,
  op: { id: string; estado: string },
  conductorId: string,
  nombre: string,
  hacia: string,
) {
  const { id } = op;
  if (op.estado !== hacia)
    throw new ErrorDatos('Este paso ya no corresponde. Actualiza la pantalla.', undefined, 409);
  // Reintento. C-BS-EN-MANO: si «terminar» se cortó antes de responder, aquí se rellena lo
  // cobrado en mano y se devuelve lo mismo que en el cierre.
  if (nombre === 'terminar') {
    await terminarRepetido(c.env, db, id, conductorId, c.req.url); // C-COBRO-SEGUNDO-PLANO y recibo
    const cobro = await cobroEnManoDeViaje(db, id);
    // La revisión pudo decidirse durante las consultas del cierre.
    await comprobarCobroAlCerrar(db, id);
    return c.json({
      ok: true,
      estado: op.estado,
      ...(cobro
        ? {
            cobrarEnMano: cobro.cobrarEnMano,
            enMano: cobro.enMano,
            referencia: cobro.enMano?.local ?? null,
          }
        : {}),
    });
  }
  // C-RESERVA-VIAJE-DEVUELTA: «no se presentó» repetido termina las devoluciones que el primer
  // intento pudo dejar a medias (idempotentes: nada vuelve dos veces).
  if (nombre === 'no-se-presento') await devolverApartadosNoShow(db, id, conductorId);
  return c.json({ ok: true, estado: op.estado });
}

const PASOS = new Map([
  ['llegue', { desde: 'asignado', hacia: 'conductor_llego' }],
  ['iniciar', { desde: 'conductor_llego', hacia: 'en_curso' }],
  ['terminar', { desde: 'en_curso', hacia: 'terminado' }],
  ['no-se-presento', { desde: 'conductor_llego', hacia: 'no_show' }],
]);

viajes.post(
  '/conductor/operaciones/:id/:paso{llegue|iniciar|terminar|no-se-presento}',
  async (c) => {
    const recibidoMs = Date.now();
    const u = exigir(c, 'repartidor');
    const id = c.req.param('id');
    const nombre = c.req.param('paso');
    const paso = PASOS.get(nombre);
    if (!paso)
      throw new ErrorDatos('Este paso ya no corresponde. Actualiza la pantalla.', undefined, 404);
    const clave = claveDe(c, nombre, id);
    const op = await miOperacion(c, id, u.id);
    const db = base(c);
    // C-VIAJE-DESTINO (5 dic 2026, orden de Richard): la carrera se cumple de verdad. Al llegar y al
    // empezar tiene que estar en el punto de recogida; al terminar, a 100 m o menos del destino. Antes
    // `terminar` no miraba dónde estaba: cualquiera aceptaba y terminaba en el mismo punto de recogida
    // sin haber ido a ninguna parte (el viaje de prueba con código 7304 lo hizo en 14 segundos).
    // C-VIAJE-DESTINO-TOLERANTE (6 dic 2026, decisión de Gerencia): el radio suma la precisión que
    // informa la app (tope 300 m); una lectura de más de 2 minutos no prueba que no llegó; y fuera
    // del radio «Terminar» no da error: pregunta si el pasajero se bajó antes, termina igual (el
    // precio no cambia) y deja el viaje marcado para revisión.
    // C-VIAJE-SIN-SENAL (12 dic 2026): un paso que la app guardó sin conexión se valida con la
    // lectura del GPS de ESE momento (viene en el cuerpo, con su hora y su precisión), no con dónde
    // está el conductor cuando por fin vuelve la señal. Nunca lo obliga a regresar al punto.
    const cuerpoPaso: unknown = await c.req.json().catch(() => ({}));
    const diferido = leerPasoSinSenal(cuerpoPaso);
    const reglaDiferida =
      diferido && op.tipo_operacion === 'viaje_pasajero' ? await vigente(db, id) : null;
    const sinSenal = reglaDiferida?.activa ? leerPasoSinSenal(cuerpoPaso, undefined, 60) : diferido;
    // Antes de 60 s el gesto no altera los relojes del viaje. Su demora solo
    // puede reducir la espera comprobada. Nunca aporta una posición ni da tiempo.
    const aviso =
      op.camino_protegido_s != null && (nombre === 'iniciar' || nombre === 'no-se-presento')
        ? leerPasoSinSenal(cuerpoPaso, 0, 60)
        : null;
    const demora = aviso?.demoraS ?? sinSenal?.demoraS ?? 0;
    const pruebaAlGesto =
      !aviso || !demora || (aviso.calidad === 'ok' && (op.edad_presencia_s ?? -1) >= demora);
    const esperaAlGesto = pruebaAlGesto ? Math.max(0, (op.espera_s ?? 0) - demora) : 0;
    let gpsAlLlegar: number | null = null;
    const ubicacionServidor = () =>
      db
        .prepare(
          `SELECT r.lat, r.lng,
                  (SELECT x.precision_m FROM ubicaciones_recientes x WHERE x.usuario_id = r.usuario_id
                    ORDER BY x.id DESC LIMIT 1) AS precision_m
             FROM repartidores r
            WHERE r.usuario_id = ? AND r.lat IS NOT NULL AND r.ubicacion_en > datetime('now', ?)`,
        )
        .bind(u.id, `-${MINUTOS_UBICACION_LLEGADA} minutes`)
        .first<{ lat: number; lng: number; precision_m: number | null }>();
    const ubicacionFresca = async () => (sinSenal ? sinSenal.lectura : await ubicacionServidor());
    /** Sin conexión y sin lectura que pruebe que estuvo en el punto: pasa, pero queda en revisión. */
    let sinPruebaDelPunto = false;
    // C-NO-SHOW-EN-EL-PUNTO (7 dic 2026, viaje 7F6C43 de Guayana): «no se presentó» también exige
    // estar en el punto de recogida, como Uber; antes se marcaba a 1,4 km y al pasajero se le cobraba.
    // Driver 232/233 necesita la hora del gesto para poder soltar el viaje. Solo SQL_ESPERA_DESDE
    // acredita tiempo de espera. El gesto distante se registra como solicitud pendiente.
    let llegadaLejos: { distanciaM: number | null } | null = null;
    if (
      nombre === 'llegue' &&
      op.estado === paso.desde &&
      op.tipo_operacion === 'viaje_pasajero' &&
      op.origen_lat != null
    ) {
      const regla = reglaDiferida ?? (await vigente(db, id));
      const lectura = regla.activa ? await gps(db, u.id, id, sesionRecogida(c)) : null;
      const yo = regla.activa ? lectura : await ubicacionFresca();
      const distanciaM = yo ? metrosEntre(yo, { lat: op.origen_lat, lng: op.origen_lng }) : null;
      // Un paso diferido conserva su orden, pero no acredita espera retroactiva.
      const pendiente =
        regla.activa &&
        (Boolean(leerPasoSinSenal(cuerpoPaso, 0)) ||
          !lectura ||
          !valida(regla, distanciaM, lectura.precision_m, lectura.edad));
      const lejos = await guardarLlegada(db, id, {
        pendiente,
        gestoMs: regla.activa ? recibidoMs : undefined,
        conductor: u.id,
        lat: yo?.lat ?? null,
        lng: yo?.lng ?? null,
        distanciaM,
        precisionM: yo?.precision_m ?? null,
      });
      if (lejos) llegadaLejos = { distanciaM };
      // El reloj arranca al llegar, la vigencia empieza en la captura anterior.
      if (!lejos && lectura) gpsAlLlegar = lectura.instante;
    } else if ((nombre === 'llegue' || nombre === 'no-se-presento') && op.estado === paso.desde) {
      const yo = await ubicacionFresca();
      const radio = radioConPrecision(RADIO_LLEGADA_M, yo?.precision_m);
      const enElPunto = llego(yo ?? null, { lat: op.origen_lat, lng: op.origen_lng }, radio);
      // C-VIAJE-SIN-SENAL: guardado sin conexión, no se le exige volver; queda marcado.
      // «No se presentó» lejos del punto tampoco se rechaza (12 dic 2026, viaje AFD709 de Guayana:
      // el conductor quedó dos horas sin poder cerrar, a 10 km): el viaje se cierra y él queda
      // libre, pero el cargo al pasajero NO sale solo; queda en revisión (C-NO-SHOW-EN-EL-PUNTO).
      if (!enElPunto && (sinSenal || nombre === 'no-se-presento')) sinPruebaDelPunto = true;
      else if (!enElPunto)
        throw new ErrorDatos(
          'Todavía no estás en el punto de recogida. Acércate y vuelve a intentarlo.',
          undefined,
          409,
          // C-PIN-MATA-MAPA: Driver ofrece «¿Ya estás con el pasajero? Pídele su PIN».
          nombre === 'llegue' && op.tipo_operacion === 'viaje_pasajero' && op.pin_requerido
            ? CODIGO_PIN_PARA_INICIAR
            : undefined,
        );
    }
    // C-LLEGUE-LEJOS-HONESTO: con «Llegué» lejos, el aviso al pasajero dice a cuántos metros está.
    const avisoLejos =
      nombre === 'llegue' && llegadaLejos
        ? {
            lejos: {
              metros: llegadaLejos.distanciaM == null ? null : Math.round(llegadaLejos.distanciaM),
            },
          }
        : {};
    // C-PIN-MATA-MAPA (8 dic 2026, orden de Richard): el PIN del pasajero se comprueba ANTES de
    // mirar el mapa. Con el PIN correcto el viaje empieza a cualquier distancia del punto, también
    // sin haber marcado «Llegué» (un campus o una residencia que no deja entrar al conductor). En las
    // ciudades sin código el PIN es opcional y sirve igual cuando el conductor está lejos.
    const esPasajero = op.tipo_operacion === 'viaje_pasajero';
    // C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): el código solo existe en los viajes que lo
    // llevan (de un menor, o los que ya lo tenían al publicarse el cambio del 26 dic). Sin código,
    // el conductor marca «Llegué» y luego «Ya tengo al pasajero · Iniciar viaje»; un código que mande
    // una app vieja no se mira ni cuenta.
    const conCodigo = Number(op.pin_requerido) === 1;
    const saltaLlegue = nombre === 'iniciar' && esPasajero && conCodigo && op.estado === 'asignado';
    if (nombre === 'iniciar' && esPasajero && !conCodigo && op.estado === 'asignado')
      throw new ErrorDatos(PRIMERO_LLEGUE, undefined, 409);
    if (
      esPasajero &&
      op.estado === 'conductor_llego' &&
      (nombre === 'no-se-presento' || (nombre === 'iniciar' && !conCodigo && !sinSenal))
    ) {
      await comprobarEspera(
        db,
        id,
        u.id,
        { lat: op.origen_lat, lng: op.origen_lng },
        esperaAlGesto,
        nombre === 'no-se-presento',
      );
    }
    let pinBueno = false;
    // C-PIN-CON-SALIDA: el pasajero confirmó en su app que va con este conductor. Vale como el
    // código correcto (y más): el viaje empieza sin escribirlo, aunque los intentos estén agotados.
    const abordaje =
      nombre === 'iniciar' && esPasajero && conCodigo
        ? await abordajeConfirmado(db, id, u.id)
        : false;
    if (abordaje && (op.estado === paso.desde || saltaLlegue)) pinBueno = true;
    else if (nombre === 'iniciar' && conCodigo && (op.estado === paso.desde || saltaLlegue)) {
      const cuerpo = (await c.req.json().catch(() => ({}))) as { pin?: unknown };
      const pinMandado =
        typeof cuerpo?.pin === 'string' && /^\d{4}$/.test(cuerpo.pin) ? cuerpo.pin : null;
      if (!pinMandado && saltaLlegue)
        throw new ErrorDatos(PIN_PARA_INICIAR, 'pin', 409, CODIGO_PIN_PARA_INICIAR);
      if (!pinMandado) await leerCuerpo(c, z.object({ pin: z.string().regex(/^\d{4}$/) }));
      if (pinMandado) {
        // C-PIN-CON-SALIDA (20 dic 2026): un código errado nunca deja sin salida. Queda anotado,
        // el pasajero recibe su código, al quinto error se renueva, y la confirmación del pasajero
        // («Ya estoy con mi conductor») siempre destraba.
        if (op.intentos_pin >= INTENTOS_PIN_MAXIMOS)
          throw await exigirConfirmacionDelPasajero(c.env, db, id);
        if (pinMandado !== op.pin_recogida)
          throw await codigoQueNoCoincide(
            c.env,
            db,
            {
              id,
              pin_recogida: op.pin_recogida,
              intentos_pin: op.intentos_pin,
              codigoFijo: Boolean(op.pasajero_nombre) || op.rutina_id != null,
            },
            u.id,
            pinMandado,
          );
        pinBueno = true;
      }
    }
    // C-INICIO-FUERA-DEL-PUNTO: «Iniciar» lejos de la recogida se acepta con el PIN del pasajero
    // o, sin PIN, hasta 1 km; queda marcado para revisión.
    let inicioViaje: InicioViaje | null = null;
    let yoAlIniciar: { lat: number; lng: number; precision_m: number | null } | null = null;
    let notaPrecio: string | null = null;
    /** C-INICIO-IMPOSIBLE-DE-OLVIDAR: el pasajero tiene que contestar «¿Ya vas en el viaje?». */
    let pedirConfirmacion = false;
    /** C-VIAJE-SIN-PIN: el conductor confirmó en Driver «Ya tengo al pasajero» lejos del punto. */
    let lejosConfirmado = false;
    /** C-VIAJE-SIN-PIN: el inicio viene de una Driver sin la pregunta (no mandó `conPasajero`). */
    let appSinPregunta = false;
    if (nombre === 'iniciar' && (op.estado === paso.desde || saltaLlegue)) {
      yoAlIniciar = (await ubicacionFresca()) ?? null;
      // C-VIAJE-SIN-PIN: «Ya tengo al pasajero» (Driver lo manda tras preguntar, lejos del punto).
      // C-VIAJE-SIN-SENAL: un inicio guardado sin conexión no vuelve con una pregunta: el conductor
      // ya deslizó «Ya tengo al pasajero»; queda la alerta para revisión.
      // Compatibilidad (21 dic 2026): Driver 0.1.160 y anteriores no conocen la pregunta y no mandan
      // `conPasajero`; las nuevas siempre lo mandan (false en el primer intento). Sin el campo, el
      // deslizar «Iniciar» de esa app cuenta como su confirmación: nunca queda trabada lejos del
      // punto, y el inicio queda marcado para revisión igual.
      const respuesta = esPasajero && !conCodigo ? await c.req.json().catch(() => ({})) : null;
      const pregunta = (respuesta as { conPasajero?: unknown } | null)?.conPasajero;
      appSinPregunta = esPasajero && !conCodigo && !sinSenal && pregunta === undefined;
      const conPasajero =
        esPasajero && !conCodigo ? Boolean(sinSenal) || pregunta === true || appSinPregunta : null;
      if (op.origen_lat != null)
        inicioViaje = decidirInicioViaje(
          yoAlIniciar,
          { lat: op.origen_lat, lng: op.origen_lng },
          pinBueno,
          esPasajero && conCodigo,
          conPasajero,
          op.pais,
        );
      lejosConfirmado =
        conPasajero === true &&
        inicioViaje?.distanciaM != null &&
        inicioViaje.distanciaM > RADIO_INICIO_SIN_CODIGO_M;
      // C-PIN-MATA-MAPA y C-VIAJE-SIN-PIN: a más de 1 km se cobra desde el punto real; el pasajero
      // lo acepta antes en su app (también sin código: es su sí a que va con ese conductor).
      // C-INICIO-IMPOSIBLE-DE-OLVIDAR: salvo que «Llegué» se marcara en la recogida. Entonces salió
      // de ahí y se le olvidó iniciar: el precio acordado no baja por eso.
      if (
        esPasajero &&
        (pinBueno || !conCodigo) &&
        yoAlIniciar &&
        inicioViaje?.distanciaM != null &&
        inicioViaje.distanciaM > METROS_PRECIO_DESDE_PUNTO_REAL
      )
        notaPrecio = (await llegueEnLaRecogida(db, id))
          ? NOTA_INICIO_TARDE
          : await precioDesdePuntoReal(c.env, db, id, yoAlIniciar, inicioViaje.distanciaM);
      // C-INICIO-IMPOSIBLE-DE-OLVIDAR (devolución del revisor): sin código, a más de 1 km y con el precio
      // que ya tenía, solo el conductor dice que el pasajero va. El viaje empieza igual y se le pregunta
      // al pasajero; sin su sí, el cobro va a revisión. Se guarda ANTES de empezar: si no se puede
      // guardar, el inicio falla y se reintenta (nunca un viaje lejano sin su pregunta).
      pedirConfirmacion =
        esPasajero &&
        !pinBueno &&
        yoAlIniciar != null &&
        inicioViaje?.distanciaM != null &&
        inicioViaje.distanciaM > METROS_PRECIO_DESDE_PUNTO_REAL &&
        !(await aceptoElPrecioDesdeAqui(db, id, yoAlIniciar));
      if (pedirConfirmacion)
        await guardarInicioViaje(db, id, {
          lat: yoAlIniciar?.lat ?? null,
          lng: yoAlIniciar?.lng ?? null,
          distanciaM: inicioViaje?.distanciaM ?? null,
          conPin: false,
          pedirConfirmacion: true,
        });
      // «Llegué» no traba el inicio con PIN: el paso se marca por dentro (la base guarda la hora).
      // C-AVISOS-VIAJE: sin aviso — el pasajero está con el conductor y en el mismo paso recibe
      // «Tu viaje empezó» (avisarPasoViaje de «iniciar», más abajo).
      if (saltaLlegue) {
        const llegado = await cambiarEstadoViaje(db, {
          operacionId: id,
          desde: 'asignado',
          hacia: 'conductor_llego',
          actor: 'conductor',
          actorId: u.id,
          clave: `${clave}:pin`,
          motivo: 'inicio con el PIN del pasajero',
        });
        if (!llegado)
          throw new ErrorDatos(
            'Este paso ya no corresponde. Actualiza la pantalla.',
            undefined,
            409,
          );
        op.estado = 'conductor_llego';
      }
    }
    let finViaje: FinViaje | null = null;
    if (
      nombre === 'terminar' &&
      op.estado === paso.desde &&
      op.tipo_operacion === 'viaje_pasajero' &&
      op.destino_lat != null &&
      op.destino_lng != null
    ) {
      const cuerpo = (await c.req.json().catch(() => ({}))) as { fueraDestino?: unknown };
      finViaje = decidirFinViaje(
        await ubicacionFresca(),
        { lat: op.destino_lat, lng: op.destino_lng },
        // C-VIAJE-SIN-SENAL: un final guardado sin conexión no vuelve con una pregunta.
        sinSenal && cuerpo?.fueraDestino === 'preguntar' ? undefined : cuerpo?.fueraDestino,
      );
    }
    if (nombre === 'no-se-presento' && op.estado === paso.desde) {
      let espera = ESPERA_GRATIS_S_POR_DEFECTO;
      try {
        const t = JSON.parse(op.tarifa_json ?? '{}') as { esperaGratisS?: unknown };
        if (typeof t.esperaGratisS === 'number') espera = t.esperaGratisS;
      } catch {
        console.error('viajes: copia de tarifa dañada en la cotización', id);
      }
      // C-CANCELACION-JUSTA: «no se presentó» después de 5 minutos de espera como mínimo.
      espera = Math.max(espera, ESPERA_NO_SE_PRESENTO_S);
      // C-VIAJE-SIN-SENAL: cuenta la espera que llevaba cuando deslizó, no la de cuando llegó el envío.
      if (esperaAlGesto < espera)
        throw new ErrorDatos(
          'Espera a tu pasajero hasta que termine el tiempo de espera gratis.',
          undefined,
          409,
        );
    }
    // El reintento de un viaje que ya empezó (con código) sigue pidiendo el PIN bien escrito.
    if (nombre === 'iniciar' && op.pin_requerido && op.estado !== paso.desde && !abordaje)
      await leerCuerpo(c, z.object({ pin: z.string().regex(/^\d{4}$/) }));
    // C-VIAJE-TERCERO: en un viaje para otra persona, la persona sube con el viaje ya pagado. Con
    // pago móvil, el conductor confirma ANTES que le llegó; con efectivo, que se lo cobró a quien
    // pidió (que está en el punto). Sin eso, el viaje no arranca.
    if (nombre === 'iniciar' && op.estado === paso.desde && op.pasajero_nombre) {
      const pila = primerNombre(op.pasajero_nombre);
      // C-VIAJE-SIN-SENAL: sin conexión no pudo confirmar el pago móvil; el viaje no se le devuelve.
      if (!sinSenal && esPagoACelular(op.metodo_pago) && op.pago_movil_estado !== 'recibido')
        throw new ErrorDatos(
          `Antes de que ${pila} suba, confirma que te llegó el pago móvil.`,
          'pagoMovil',
          409,
        );
      if (llevaEfectivo(op.metodo_pago, op.pago_movil_parte)) {
        const { efectivoCobrado } = await leerCuerpo(
          c,
          z.object({ efectivoCobrado: z.boolean().optional() }),
        );
        const pide = primerNombre(op.cliente_nombre);
        if (!efectivoCobrado)
          throw new ErrorDatos(
            pide
              ? `Antes de empezar, cobra el viaje en efectivo a ${pide} y toca «Cobré en efectivo».`
              : 'Antes de empezar, cobra el viaje en efectivo y toca «Cobré en efectivo».',
            'efectivoCobrado',
            409,
          );
        await db
          .prepare(
            "UPDATE viajes SET efectivo_cobrado_en = datetime('now') WHERE operacion_id = ? AND efectivo_cobrado_en IS NULL",
          )
          .bind(id)
          .run();
      }
    }
    // C-RESERVA-POR-VUELTA: «terminar» repetido cierra primero la cuenta del viaje (comisión apartada y
    // total), por si el primer intento se cortó antes de cerrarla. Cerrada ya, no repite nada.
    if (op.estado === paso.hacia && nombre === 'terminar') {
      await comprobarCobroAlCerrar(db, id);
      await cerrarCuentaViaje(c, id, u.id);
    }
    // C-VIAJE-PARADAS: con una parada por hacer (o detenido en una) el viaje no se termina.
    if (nombre === 'terminar' && op.estado === paso.desde && (await paradaSinCerrar(db, id)))
      throw new ErrorDatos(
        'Te falta una parada. Si tu pasajero ya no va a parar, toca «Saltar parada».',
        undefined,
        409,
      );
    // C-ENVIOS: sin la foto del paquete no sale; sin el PIN de quien recibe no se entrega.
    if (op.estado === paso.desde && (nombre === 'iniciar' || nombre === 'terminar'))
      await revisarPaquete(c, db, id, nombre, Boolean(sinSenal));
    const ok = await cambiarEstadoViaje(db, {
      operacionId: id,
      desde: paso.desde,
      hacia: paso.hacia,
      actor: 'conductor',
      actorId: u.id,
      clave,
      ...(nombre === 'terminar' ? { sinParadasPendientes: true } : {}),
      ...(nombre === 'iniciar' && aviso && demora && !sinSenal
        ? { topeEsperaProtegidaS: esperaAlGesto }
        : {}),
    });
    if (!ok) return responderReintento(c, db, op, u.id, nombre, paso.hacia);
    // C-VIAJE-SIN-SENAL: la hora real del paso antes de que nadie haga cuentas con ella.
    if (nombre === 'llegue' && esPasajero && gpsAlLlegar != null)
      await db
        .prepare(
          `UPDATE proteccion_llegada SET ultimo_gps=? WHERE operacion_id=? AND conductor_id=? AND ultimo_gps IS NULL
            AND asignado_en=(SELECT asignado_en FROM viajes WHERE operacion_id=proteccion_llegada.operacion_id)`,
        )
        .bind(gpsAlLlegar, id, u.id)
        .run();
    if (sinSenal) {
      // El tiempo de la escritura no es espera. Partir de la recepción en el servidor
      // y la demora ya comprobada del paso, sin cambiar los demás relojes.
      const corte =
        nombre === 'iniciar' && op.camino_protegido_s != null
          ? Math.floor(recibidoMs / 1000) - sinSenal.demoraS
          : undefined;
      await asentarPasoSinSenal(db, op, u.id, nombre, sinSenal, saltaLlegue, clave, corte);
    }
    // C-BS-EN-MANO: el viaje sin tasa la fija en el primer paso que la encuentre; al iniciar, uno
    // cotizado hace más de 48 horas (programado) la refija. Conductor y pasajero ven la misma.
    if (nombre !== 'terminar') await fijarTasaViaje(db, id, nombre === 'iniciar');
    // C-VIAJES-FIJOS: cada paso del viaje de un menor le llega a su responsable (nunca frena).
    const momento = MOMENTO_MENOR.get(nombre);
    if (momento) await avisarResponsableMenor(c.env, db, id, momento);
    // C-AVISOS-VIAJE: el pasajero recibe el paso (una vez: solo cuando el viaje de verdad cambió).
    const avisoPaso = AVISO_DEL_PASO.get(nombre);
    if (avisoPaso) await avisarPasoViaje(c.env, db, id, avisoPaso, avisoLejos);
    // C-VIAJE-SIN-SENAL-COMPLETO: la duración real sale de las horas reales (con o sin internet).
    if (nombre === 'terminar')
      await ponerDuracionReal(db, id).catch((e: unknown) =>
        console.error('viajes: duración real del viaje', id, e),
      );
    // C-VIAJE-SEGURIDAD-2: al empezar, los contactos de confianza reciben el viaje (nunca frena).
    if (nombre === 'iniciar')
      await avisarContactos(c, id).catch((e: unknown) =>
        console.error('viajes: aviso a contactos de confianza', e),
      );
    // C-PIN-MATA-MAPA: dónde empezó de verdad y a qué distancia del punto (para revisión).
    if (pedirConfirmacion)
      await preguntarSiVaEnElViaje(c.env, db, id).catch((e: unknown) =>
        console.error('viajes: «¿Ya vas en el viaje?»', id, e),
      );
    else if (nombre === 'iniciar' && inicioViaje)
      await guardarInicioViaje(db, id, {
        lat: yoAlIniciar?.lat ?? null,
        lng: yoAlIniciar?.lng ?? null,
        distanciaM: inicioViaje.distanciaM,
        conPin: pinBueno,
      }).catch((e: unknown) => console.error('viajes: inicio real del viaje', id, e));
    if (nombre === 'iniciar' && inicioViaje?.fuera)
      await alerta(db, {
        // Quien llegó a la recogida y olvidó iniciar no es una alerta de fraude (no toca su crédito).
        tipo: notaPrecio === NOTA_INICIO_TARDE ? 'inicio_tarde' : 'inicio_fuera_recogida',
        operacionId: id,
        conductorId: u.id,
        detalle: `Viaje iniciado lejos de la recogida ${
          inicioViaje.fuera === 'con_codigo' ? 'con el código del pasajero' : 'sin código'
        }${lejosConfirmado ? (appSinPregunta ? ' (Driver sin la pregunta: deslizó «Iniciar»)' : ' (el conductor confirmó «Ya tengo al pasajero»)') : ''}${inicioViaje.distanciaM != null ? ` (a ${inicioViaje.distanciaM} m)` : ' (sin ubicación reciente)'}${
          saltaLlegue ? ', sin marcar «Llegué»' : ''
        }${notaPrecio ? `; ${notaPrecio}` : ''}.`,
      }).catch((e: unknown) =>
        console.error('viajes: alerta de inicio fuera de la recogida', id, e),
      );
    if (nombre === 'llegue' && llegadaLejos)
      await alerta(db, {
        tipo: 'llegue_fuera_recogida',
        operacionId: id,
        conductorId: u.id,
        detalle: `«Llegué» marcado lejos de la recogida${
          llegadaLejos.distanciaM != null
            ? ` (a ${Math.round(llegadaLejos.distanciaM)} m)`
            : ' (sin ubicación reciente)'
        }. El cobro por espera o cancelación queda en revisión${conCodigo ? ' si el viaje no empieza con el código' : ''}.`,
      }).catch((e: unknown) => console.error('viajes: alerta de «Llegué» lejos', id, e));
    if (nombre === 'terminar' && finViaje) await guardarFinViaje(db, id, u.id, finViaje);
    if (nombre === 'terminar') {
      const totalFinal = await cerrarCuentaViaje(c, id, u.id);
      // C-VIAJE-TARJETA: con tarjeta, se cobra al terminar (nunca más de lo autorizado).
      // C-COBRO-SEGUNDO-PLANO: si Stripe falla, el viaje se termina igual (regalo y cierre incluidos)
      // y la tarea «cobros_viaje» del reloj lo cobra después.
      if (totalFinal != null)
        await capturarCobroViaje(c.env, db, id, u.id, totalFinal).catch((e: unknown) =>
          console.error('viajes: el cobro al terminar queda para el reloj', id, e),
        );
      // C-CUPON-DIVOOX: lo que cubre el regalo se cierra y se le acredita al conductor; él cobra en
      // mano solo el resto.
      // C-REGALO-VIAJE-REAL: solo se acredita si el viaje fue real; si no, queda en revisión (el
      // pasajero paga igual solo su parte y el viaje se termina).
      const cierre =
        totalFinal != null
          ? await cerrarRegaloDeViaje(db, {
              operacionId: id,
              conductorId: u.id,
              maximo: totalFinal,
              alTerminar: true,
            })
          : { monto: 0, enRevision: false };
      const regaloDivoox = cierre.monto;
      // C-PROMO-CONDUCTOR-FUNDADOR: la carrera invitada cubre lo que costó hasta su tope (lo que sobra
      // desaparece; Divoox no le paga nada a nadie). Los puntos del conductor, solo con viaje real.
      // C-DEUDA-TARJETA-NO-DESCUENTA: la invitación cubre la carrera, nunca una cancelación anterior
      // del pasajero (esa la paga él en mano; si no, la pondría el conductor que invita).
      const invitada =
        totalFinal != null
          ? ((
              await cerrarFundador(db, id, {
                totalFinal: totalFinal - (await deudaAnteriorDe(db, id)),
                real: !(
                  await medirViajeReal(db, { operacionId: id, conductorId: u.id, alTerminar: true })
                )?.motivos.length,
              }).catch((e: unknown) => {
                console.error('fundador: cierre de la carrera invitada', id, e);
                return null;
              })
            )?.cubre ?? 0)
          : 0;
      // C-SALDO-CLIENTE: después del regalo, lo que cubre el Saldo Divoox del pasajero (hasta lo
      // apartado; si el total bajó, lo que sobra vuelve a su saldo). Mismas protecciones del regalo.
      const saldo =
        totalFinal != null
          ? await cerrarSaldoDeViaje(db, {
              operacionId: id,
              conductorId: u.id,
              maximo: Math.max(0, totalFinal - regaloDivoox - invitada),
              alTerminar: true,
            })
          : { monto: 0, enRevision: false };
      const saldoDivoox = saldo.monto;
      // C-INICIO-IMPOSIBLE-DE-OLVIDAR: con tarjeta, lo que espera es su pago: se le dice.
      const cobroRevision = await cobroRetenido(db, id);
      const tarjetaRevision = cobroRevision && (await tarjetaRetenida(db, id));
      const cobrarEnMano =
        totalFinal == null
          ? null
          : pagaEnMano(totalFinal, { monto: regaloDivoox + invitada }, saldoDivoox);
      if (tarjetaRevision)
        await notificar(c.env, db, { id: u.id, app: 'repartidor' }, (i) =>
          i === 'es'
            ? {
                titulo: 'Divoox está revisando el pago de este viaje',
                cuerpo:
                  'Falta comprobar que tu pasajero iba contigo. Nuestro equipo lo revisa y te avisamos; no tienes que hacer nada.',
              }
            : {
                titulo: 'Divoox is reviewing this trip’s payment',
                cuerpo:
                  'We still need to confirm your rider was with you. Our team is reviewing it and will let you know; there’s nothing you need to do.',
              },
        ).catch((e: unknown) => console.error('viajes: aviso del cobro en revisión', e));
      else if (cierre.enRevision || saldo.enRevision)
        await notificar(c.env, db, { id: u.id, app: 'repartidor' }, (i) =>
          !cierre.enRevision
            ? i === 'es'
              ? {
                  titulo: 'Divoox está revisando el pago de este viaje',
                  cuerpo:
                    'El pasajero pagó con su Saldo Divoox y no pudimos comprobar el recorrido. Nuestro equipo lo revisa y te avisamos; no tienes que hacer nada.',
                }
              : {
                  titulo: 'Divoox is reviewing this trip’s payment',
                  cuerpo:
                    'The rider paid with their Divoox Balance and we couldn’t confirm the route. Our team is reviewing it and will let you know; there’s nothing you need to do.',
                }
            : i === 'es'
              ? {
                  titulo: 'Divoox está revisando este regalo',
                  cuerpo:
                    'No pudimos comprobar el recorrido de este viaje. Nuestro equipo lo revisa y te avisamos; no tienes que hacer nada.',
                }
              : {
                  titulo: 'Divoox is reviewing this gift',
                  cuerpo:
                    'We couldn’t confirm the route of this trip. Our team is reviewing it and will let you know; there’s nothing you need to do.',
                },
        ).catch((e: unknown) => console.error('viajes: aviso del regalo en revisión', e));
      // Referidos, regalo por viajes, promo de carreras y quien trajo al cliente. Con el cobro en revisión
      // no cuenta nada: se cuenta al aprobarlo. Nunca frena el cierre.
      await contarViajeParaPremios(c.env, db, { operacionId: id, conductorId: u.id });
      // C-BS-REFERENCIA y C-BS-EN-MANO: en la pantalla de cobro, lo cobrado en mano en bolívares con
      // la tasa del viaje (si no se fijó al cotizar, se fija ahora); queda guardado con él. Con
      // tarjeta no hay nada en mano: ni bolívares ni monto guardado.
      // C-CREDITO-CONDUCTOR: si debe a Divoox, lo que ganó en la app paga primero la deuda.
      await pagarDeudaAlGanar(db, u.id);
      const enMano = (await cobroEnManoDeViaje(db, id))?.enMano ?? null;
      // C-RECIBO-SOLO-SI-LO-PIDE: el recibo sale por correo solo si el país lo exige o el pasajero lo
      // dejó recordado. Va aquí, con las cuentas ya cerradas (total final, regalo, saldo y lo cobrado
      // en bolívares son los definitivos), y en segundo plano: nunca frena el cierre del viaje.
      const envioRecibo = reciboAlTerminar(
        c.env,
        db,
        (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, ''),
        id,
      ).catch((e: unknown) => console.error('viajes: recibo por correo', id, e));
      try {
        c.executionCtx.waitUntil(envioRecibo);
      } catch {
        // En pruebas y entornos sin ExecutionContext se espera la misma promesa.
        await envioRecibo;
      }
      // C-AJUSTE-CON-NOMBRE: cuánto de ese total era una cancelación anterior del pasajero (es de
      // Divoox). El conductor lo ve desglosado al terminar, antes de verlo en su billetera.
      const anterior = { s: await deudaAnteriorDe(db, id) };
      const partes =
        cobrarEnMano == null ? null : await partesDeViaje(db, id, cobrarEnMano, enMano);
      // También el primer cierre puede coincidir con una decisión de Soporte.
      // Es la última lectura antes de responder, sin interrumpir el cierre contable.
      await comprobarCobroAlCerrar(db, id);
      return c.json({
        ok: true,
        estado: paso.hacia,
        totalFinal,
        deudaAnterior: Number(anterior?.s ?? 0),
        regaloDivoox,
        regaloEnRevision: cierre.enRevision || saldo.enRevision || tarjetaRevision,
        cobroEnRevision: cobroRevision,
        // C-SALDO-CLIENTE: lo que se revisa es el pago con Saldo Divoox (Driver lo dice así).
        saldoEnRevision: saldo.enRevision || tarjetaRevision,
        saldoDivoox,
        // C-PROMO-CONDUCTOR-FUNDADOR: lo que invitó él en esta carrera (0 si no lo era).
        invitadaFundador: invitada,
        cobrarEnMano,
        referencia: enMano?.local ?? null,
        enMano,
        // C-PAGO-DIVIDIDO: la pantalla de cobro dice cuánto por Pago Móvil y cuánto en efectivo.
        partes,
      });
    }
    if (nombre === 'no-se-presento') await devolverApartadosNoShow(db, id, u.id);
    // M2: el pasajero que no se presentó debe el cargo de la tarifa copiada; en efectivo queda como
    // deuda para su próximo viaje (una sola por viaje).
    // C-VIAJE-TARJETA: con tarjeta, el cargo se cobra de la autorización en vez de quedar como deuda.
    const tarjeta = await db
      .prepare("SELECT 1 AS t FROM cobros_viaje WHERE operacion_id = ? AND estado = 'autorizado'")
      .bind(id)
      .first<{ t: number }>();
    // C-LLEGUE-LEJOS: si «Llegué» se tocó lejos y el viaje no empezó con el PIN, el cargo no sale
    // solo: se calcula igual, queda en revisión del equipo y la tarjeta se suelta sin cobrar.
    // C-VIAJE-SIN-SENAL: igual si «no se presentó» llegó guardado sin una lectura en el punto.
    let enRevision = nombre === 'no-se-presento' ? await llegadaLejosSinPin(db, id) : undefined;
    if (nombre === 'no-se-presento' && !enRevision && sinPruebaDelPunto) {
      await db
        .prepare('INSERT OR IGNORE INTO llegadas_viaje (operacion_id, lejos) VALUES (?, 1)')
        .bind(id)
        .run();
      enRevision = { distanciaM: null };
    }
    // C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026, viaje de Jhonatan en Guayana): si el viaje ya tuvo otro
    // conductor que lo soltó, el cargo de «no se presentó» NO sale solo. El primer conductor pudo
    // llevarse al pasajero o esperarlo en la misma puerta, y el segundo llega a un punto vacío: el
    // pasajero no debe pagar por eso sin que una persona lo mire. El viaje se cierra y el conductor
    // queda libre; el cargo queda en la bandeja de revisión del equipo.
    // C-CREDITO-SOLO-GRAVES: se mira SIEMPRE, también si el cargo ya iba a revisión por «Llegué» lejos
    // o sin prueba del punto: el viaje reofrecido es la señal grave y no se esconde tras un aviso.
    const reofrecido = nombre === 'no-se-presento' && (await viajeReofrecido(db, id));
    if (reofrecido && !enRevision) {
      await db
        .prepare('INSERT OR IGNORE INTO llegadas_viaje (operacion_id, lejos) VALUES (?, 1)')
        .bind(id)
        .run();
      enRevision = { distanciaM: null };
    }
    if (nombre === 'no-se-presento' && enRevision) {
      const q = await db
        .prepare(
          `SELECT json_extract(q.tarifa_json, '$.cargoNoSePresento') AS cargo, q.moneda FROM viajes v
             JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
        )
        .bind(id)
        .first<{ cargo: number | null; moneda: string | null }>();
      const monto = Math.max(0, Number(q?.cargo ?? 0));
      if (tarjeta) await soltarCobroViaje(c.env, db, id, 0);
      if (monto > 0 && q?.moneda) {
        await cargoARevision(db, id, { motivo: 'no_se_presento', monto, moneda: q.moneda });
        await alerta(db, {
          // C-CREDITO-SOLO-GRAVES: el viaje reofrecido lleva su propio tipo (es la señal grave) y el
          // cargo sin prueba del punto, el suyo (aviso); la lista compartida dice cuál apaga el crédito.
          tipo: reofrecido
            ? 'cargo_reofrecido'
            : sinPruebaDelPunto
              ? 'cargo_sin_prueba'
              : 'cargo_en_revision',
          operacionId: id,
          conductorId: u.id,
          detalle: `«No se presentó» ${
            reofrecido
              ? 'en un viaje que antes tuvo otro conductor (lo soltó y se le ofreció a este)'
              : sinPruebaDelPunto
                ? 'marcado sin prueba de estar en el punto de recogida'
                : 'con «Llegué» marcado lejos'
          }${
            enRevision.distanciaM != null ? ` (a ${enRevision.distanciaM} m)` : ''
          }: el cargo de ${monto} ${q.moneda} (centavos) no se cobró solo; queda en revisión.`,
        }).catch((e: unknown) => console.error('viajes: alerta de cargo en revisión', id, e));
      }
      return c.json({ ok: true, estado: paso.hacia, cargoEnRevision: true });
    }
    if (nombre === 'no-se-presento' && tarjeta) {
      const q = await db
        .prepare(
          `SELECT json_extract(q.tarifa_json, '$.cargoNoSePresento') AS cargo FROM viajes v
             JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
        )
        .bind(id)
        .first<{ cargo: number | null }>();
      await soltarCobroViaje(c.env, db, id, Number(q?.cargo ?? 0));
    } else if (nombre === 'no-se-presento') {
      // C-CANCELACION-JUSTA: lo recorrido hasta llegar (con su mínimo y tope), a favor del conductor.
      const q = await db
        .prepare(
          `SELECT o.cliente_id, q.tarifa_json, q.moneda,
                  (SELECT oo.km FROM ofertas_operacion oo WHERE oo.operacion_id = o.id AND oo.conductor_id = o.conductor_id) AS km,
                  (SELECT COUNT(*) FROM deudas_pasajero dp WHERE dp.conductor_id = o.conductor_id
                     AND dp.creado_en >= date('now')) AS cobradas_hoy,
                  (SELECT CAST((julianday('now') - julianday(v.asignado_en)) * 86400 AS INTEGER)
                     FROM viajes v WHERE v.operacion_id = o.id) AS segundos_asignado,
                  q.total, q.desglose_json
             FROM operaciones o JOIN cotizaciones_viaje q ON q.operacion_id = o.id WHERE o.id = ?`,
        )
        .bind(id)
        .first<{
          cliente_id: string;
          tarifa_json: string;
          moneda: string;
          km: number | null;
          cobradas_hoy: number;
          segundos_asignado: number | null;
          total: number | null;
          desglose_json: string | null;
        }>();
      let monto = 0;
      try {
        const t = esquemaTarifaViaje.parse(JSON.parse(q?.tarifa_json ?? '{}'));
        monto = cargoNoSePresentoJusto(t, {
          kmAlAceptar: q?.km ?? null,
          cobradasHoy: Number(q?.cobradas_hoy ?? 0),
          // C-CANCELACION-TIEMPO-Y-DISTANCIA: el camino, la espera y el precio del viaje como tope.
          segundosDesdeAsignacion:
            op.camino_protegido_s == null
              ? (q?.segundos_asignado ?? null)
              : op.camino_protegido_s + esperaAlGesto,
          precioViaje: precioDelViaje(q?.desglose_json ?? null, q?.total ?? null),
        });
      } catch {
        console.error('viajes: copia de tarifa dañada en «no se presentó»', id);
      }
      if (q && monto > 0) {
        await db
          .prepare(
            `INSERT OR IGNORE INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda, conductor_id)
             SELECT ?, o.cliente_id, o.id, 'no_se_presento', ?, ?, o.conductor_id FROM operaciones o WHERE o.id = ?`,
          )
          .bind(nuevoId(), monto, q.moneda, id)
          .run();
        const deuda = await db
          .prepare(
            "SELECT id FROM deudas_pasajero WHERE operacion_id = ? AND motivo = 'no_se_presento'",
          )
          .bind(id)
          .first<{ id: string }>();
        if (deuda) await despuesDelCargo(c.env, db, q.cliente_id, deuda.id);
      }
    }
    return c.json({ ok: true, estado: paso.hacia });
  },
);

/**
 * C-PAGO-MOVIL-VIAJE (13 nov 2026, Venezuela): el conductor confirma si le llegó el pago móvil del
 * pasajero, como la transferencia verificada a mano de Comida. Si no le llegó, queda un caso en la
 * bandeja de dinero para soporte. Es una confirmación MANUAL (nunca «verificado por el banco»). La
 * comisión sale igual del prepago al terminar, como en efectivo.
 */
/** Minutos para corregir un «no me llegó» puesto por error (C-PAGO-MOVIL-CORREGIR, pieza común). */
export { MINUTOS_CORREGIR_PAGO_MOVIL };

viajes.post('/conductor/operaciones/:id/pago-movil', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  const d = await leerCuerpo(
    c,
    z.object({
      recibido: z.boolean(),
      referencia: z.string().trim().max(40).default(''),
    }),
  );
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT v.estado, v.metodo_pago, v.pago_movil_parte, v.pasajero_nombre, o.cliente_id, q.total, q.moneda, z.pais FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id JOIN zonas z ON z.id = o.zona_id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.id = ? AND o.conductor_id = ?`,
    )
    .bind(id, u.id)
    .first<{
      estado: string;
      metodo_pago: string;
      pago_movil_parte: number | null;
      pasajero_nombre: string | null;
      cliente_id: string;
      total: number | null;
      moneda: string | null;
      pais: string;
    }>();
  if (!f) throw new ErrorDatos('Este viaje no es tuyo.', undefined, 404);
  if (!esPagoACelular(f.metodo_pago))
    throw new ErrorDatos('Este viaje no se paga por pago móvil.', undefined, 409);
  // C-VIAJE-TERCERO: en un viaje para otra persona el pago llega ANTES de que suba (quien pide paga
  // apenas hay conductor), así que se confirma desde que lo aceptó.
  const desde = f.pasajero_nombre
    ? ['asignado', 'conductor_llego', 'en_curso', 'terminado']
    : ['en_curso', 'terminado'];
  if (!desde.includes(f.estado))
    throw new ErrorDatos('Confirma el pago cuando el pasajero ya esté a bordo.', undefined, 409);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO viajes_pago_movil (operacion_id, conductor_id, estado, referencia, monto, moneda)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    // C-CUPON-DIVOOX: el pago móvil esperado es lo que paga el pasajero (sin lo que cubre el regalo).
    .bind(
      id,
      u.id,
      d.recibido ? 'recibido' : 'no_recibido',
      d.referencia,
      // C-PAGO-DIVIDIDO: dividido, solo la parte de Pago Móvil (el resto es efectivo).
      f.total == null
        ? null
        : partesEnMano({
            enMano: pagaEnMano(
              f.total,
              { monto: await cubiertoSinPagar(db, id) },
              await saldoDeOperacion(db, id),
            ),
            metodo: f.metodo_pago,
            pagoMovilParte: f.pago_movil_parte,
          }).pagoMovil,
      f.moneda,
    )
    .run();
  if (!r.meta.changes) {
    const ya = await db
      .prepare(
        `SELECT estado, corregido_en, ${SQL_A_TIEMPO} FROM viajes_pago_movil WHERE operacion_id = ?`,
      )
      .bind(id)
      .first<{ estado: string; corregido_en: string | null; a_tiempo: number }>();
    // C-PAGO-MOVIL-CORREGIR (pieza común con la comida, `decidirPagoMovil`): lo mismo otra vez no
    // es un error; «no me llegó» por error se corrige a «sí me llegó» UNA vez y a tiempo, y el caso
    // de soporte se cierra con nota. Después de eso, o en el otro sentido, lo cambia solo soporte.
    const decision = decidirPagoMovil(ya, d.recibido);
    if (decision === 'igual') return c.json({ estado: ya?.estado ?? null });
    if (decision === 'rechazar')
      throw new ErrorDatos(
        'Ya confirmaste este pago. Si hay que cambiarlo, escribe a soporte desde Ayuda.',
        undefined,
        409,
      );
    const nota = ` Nota: el conductor corrigió a «sí me llegó»${d.referencia ? ` (referencia ${d.referencia})` : ''}; el caso se cerró solo.`;
    const [cambio] = await db.batch([
      db
        .prepare(
          `UPDATE viajes_pago_movil SET estado = 'recibido', corregido_en = datetime('now'),
             referencia = CASE WHEN ? != '' THEN ? ELSE referencia END
           WHERE operacion_id = ? AND estado = 'no_recibido' AND corregido_en IS NULL`,
        )
        .bind(d.referencia, d.referencia, id),
      db
        .prepare(
          `UPDATE incidencias_dinero SET estado = 'resuelta', resuelta_en = datetime('now'), detalle = detalle || ?
           WHERE referencia = ? AND estado = 'abierta' AND changes() > 0`,
        )
        .bind(nota, `pago-movil-viaje:${id}`),
    ]);
    if (!cambio?.meta.changes)
      throw new ErrorDatos('El pago cambió. Actualiza la pantalla.', undefined, 409);
    return c.json({ estado: 'recibido', corregido: true });
  }
  // C-VIAJE-TERCERO: si no le llegó antes de recoger, quien pidió lo sabe y lo vuelve a mandar.
  if (!d.recibido && f.pasajero_nombre && ['asignado', 'conductor_llego'].includes(f.estado)) {
    const pila = primerNombre(f.pasajero_nombre);
    await notificar(c.env, db, { id: f.cliente_id, app: 'cliente' }, (i) => ({
      ...textoPagoMovilNoLlego(i, pila),
      datos: { tipo: 'viaje', viajeId: id, paso: 'pago_movil_no_llego' },
    })).catch((e: unknown) => console.error('viajes: aviso de pago móvil que no llegó', id, e));
  }
  if (!d.recibido)
    await abrirIncidencia(db, {
      tipo: 'pago_movil_viaje',
      referencia: `pago-movil-viaje:${id}`,
      cuentaId: u.id,
      pais: f.pais,
      moneda: f.moneda,
      esperado: f.total,
      recibido: 0,
      detalle: `El conductor dice que no le llegó el pago móvil del viaje ${id}.${d.referencia ? ` Referencia: ${d.referencia}.` : ''}`,
    });
  return c.json({ estado: d.recibido ? 'recibido' : 'no_recibido' });
});

/**
 * C-PAGO-DIVIDIDO (30 nov 2026): lo que el conductor cobra en mano, repartido como lo eligió el
 * pasajero, cada parte en dólares y en bolívares con la tasa fijada del viaje.
 */
async function partesDeViaje(
  db: D1Database,
  id: string,
  cobrarEnMano: number,
  enMano: MontoEnMano | null,
) {
  const v = await db
    .prepare('SELECT metodo_pago, pago_movil_parte FROM viajes WHERE operacion_id = ?')
    .bind(id)
    .first<{ metodo_pago: string; pago_movil_parte: number | null }>();
  return partesConMonto(
    enMano,
    partesEnMano({
      enMano: cobrarEnMano,
      metodo: v?.metodo_pago ?? 'efectivo',
      pagoMovilParte: v?.pago_movil_parte ?? null,
    }),
  );
}

/** C-PAGO-DIVIDIDO: lo que el conductor ya confirmó de la parte en efectivo (null = todavía nada). */
async function efectivoConfirmado(db: D1Database, id: string) {
  const f = await db
    .prepare('SELECT estado FROM viajes_efectivo WHERE operacion_id = ?')
    .bind(id)
    .first<{ estado: string }>();
  return f?.estado ?? null;
}

/**
 * C-PAGO-DIVIDIDO: el conductor confirma la parte en EFECTIVO de un viaje dividido, como confirma el
 * Pago Móvil. «No me pagó» abre un caso del equipo (lo que esperaba y que recibió 0); su pago y la
 * comisión no se tocan mientras el equipo lo revisa, y no se le cobra nada al pasajero sin revisar.
 * Una sola vez por viaje (lo mismo otra vez no es error; cambiarlo, solo soporte).
 */
viajes.post('/conductor/operaciones/:id/efectivo', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  const d = await leerCuerpo(c, z.object({ recibido: z.boolean() }));
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT v.estado, v.metodo_pago, v.pago_movil_parte, COALESCE(v.total_final_centavos, q.total) AS total,
              q.moneda, z.pais FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id JOIN zonas z ON z.id = o.zona_id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.id = ? AND o.conductor_id = ?`,
    )
    .bind(id, u.id)
    .first<{
      estado: string;
      metodo_pago: string;
      pago_movil_parte: number | null;
      total: number | null;
      moneda: string | null;
      pais: string;
    }>();
  if (!f) throw new ErrorDatos('Este viaje no es tuyo.', undefined, 404);
  if (!['en_curso', 'terminado'].includes(f.estado))
    throw new ErrorDatos(
      'Confirma el efectivo cuando el pasajero ya esté a bordo.',
      undefined,
      409,
    );
  const esperado =
    f.total == null
      ? 0
      : partesEnMano({
          enMano: pagaEnMano(
            f.total,
            { monto: await cubiertoSinPagar(db, id) },
            await saldoDeOperacion(db, id),
          ),
          metodo: f.metodo_pago,
          pagoMovilParte: f.pago_movil_parte,
        }).efectivo;
  if (esperado <= 0)
    throw new ErrorDatos('Este viaje no tiene nada que cobrar en efectivo.', undefined, 409);
  const estado = d.recibido ? 'recibido' : 'no_recibido';
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO viajes_efectivo (operacion_id, conductor_id, estado, monto, moneda)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, u.id, estado, esperado, f.moneda)
    .run();
  if (!r.meta.changes) {
    const ya = await efectivoConfirmado(db, id);
    if (ya === estado) return c.json({ estado });
    throw new ErrorDatos(
      'Ya confirmaste este efectivo. Si hay que cambiarlo, escribe a soporte desde Ayuda.',
      undefined,
      409,
    );
  }
  if (!d.recibido)
    await abrirIncidencia(db, {
      tipo: 'efectivo_viaje',
      referencia: `efectivo-viaje:${id}`,
      cuentaId: u.id,
      pais: f.pais,
      moneda: f.moneda,
      esperado,
      recibido: 0,
      detalle: `El conductor dice que no recibió la parte en efectivo del viaje ${id}.`,
    });
  return c.json({ estado });
});

/** M6: el conductor también tiene botón de emergencia durante su viaje. */
viajes.post('/conductor/operaciones/:id/emergencia', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  // C-EMERGENCIA-SIN-FRENO: quien lleva el viaje, o lo llevó hasta hace media hora, abre el caso en él. Los
  // demás (o si no se pudo comprobar) entran como emergencia suelta, sin ligarla al viaje. Nunca un 409.
  const loLleva = await sinFrenar('quién lleva el viaje', async () =>
    base(c)
      .prepare(
        `SELECT 1 AS si FROM asignaciones_operacion
          WHERE operacion_id = ? AND conductor_id = ? AND (fin IS NULL OR fin >= datetime('now', ?)) LIMIT 1`,
      )
      .bind(id, u.id, await ventanaEnCurso(base(c)))
      .first<{ si: number }>(),
  );
  if (!loLleva) {
    // Sin número de caso: las rutas de «¿Estás bien?» van con el viaje, y este caso no es de él.
    const { numero } = await aunqueSeCorte(c, emergenciaDeRepartidor(c, u.id));
    return c.json({ numero });
  }
  const d = await leerEmergencia(c);
  return c.json(
    await registrarEmergencia(c, {
      operacionId: id,
      actorId: u.id,
      rol: 'conductor',
      ubicacion: d,
      llamadaAbierta: d.llamadaAbierta,
    }),
  );
});

/** C-EMERGENCIA-UBICACION-CON-HORA: la lectura fresca que llega después, para la MISMA alerta. */
viajes.post('/conductor/operaciones/:id/emergencia/:panico/ubicacion', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerEmergencia(c);
  return c.json(
    await ubicacionNuevaDePanico(c, {
      tipo: 'viaje',
      id: c.req.param('panico'),
      actorId: u.id,
      operacionId: c.req.param('id'),
      lugar: elegirLugar(d, null, 'conductor'),
    }),
  );
});

/** C-PANICO-PREGUNTA: el conductor también contesta «¿Estás bien?» (o el reloj de 2 minutos). */
viajes.post('/conductor/operaciones/:id/emergencia/:panico/respuesta', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  // Quien abrió el caso lo contesta aunque el viaje ya no sea suyo; los demás, como siempre.
  const suCaso = await base(c)
    .prepare(
      'SELECT 1 AS si FROM emergencias_viaje WHERE id = ? AND operacion_id = ? AND actor_id = ?',
    )
    .bind(c.req.param('panico'), id, u.id)
    .first();
  if (!suCaso) await miOperacion(c, id, u.id);
  const d = await leerRespuestaPanico(c);
  return c.json(
    await aunqueSeCorte(
      c,
      responderPanico(
        c.env,
        base(c),
        id,
        c.req.param('panico'),
        d.respuesta,
        (t) => enSegundoPlano(c, t),
        d.tocadoEn,
      ),
    ),
  );
});

/**
 * M7: la cuenta final de un viaje terminado. Precio fijo + espera pasada la gratis (de la tarifa
 * copiada) + lo que el pasajero debía de viajes anteriores (se cobra ahora y queda saldado), y la
 * comisión apartada pasa a Divoox. Todo idempotente: repetir «terminar» no cobra dos veces.
 */
/**
 * C-COBRO-SEGUNDO-PLANO: si el primer «terminar» se cortó antes de cobrar la tarjeta, el reintento
 * la cobra (solo si la autorización sigue abierta; la clave de Stripe impide cobrar dos veces).
 */
/**
 * «Terminar» repetido: termina el cobro que el primer intento pudo dejar a medias y, después, el
 * recibo. C-RECIBO-SOLO-SI-LO-PIDE: si el primer «terminar» se cortó antes del recibo, sale ahora
 * (la marca de un solo envío impide mandarlo dos veces). Vive aparte para no alejar el aviso del paso
 * de su cambio de estado (C-AVISOS-VIAJE lo busca cerca).
 */
async function terminarRepetido(
  env: Env,
  db: D1Database,
  id: string,
  conductorId: string,
  url: string,
) {
  await cobrarTerminarRepetido(env, db, id, conductorId);
  await reciboAlTerminar(
    env,
    db,
    (env.SITIO_URL ?? new URL(url).origin).replace(/\/$/, ''),
    id,
  ).catch((e: unknown) => console.error('viajes: recibo por correo (reintento)', id, e));
}

async function cobrarTerminarRepetido(env: Env, db: D1Database, id: string, conductorId: string) {
  const fin = await db
    .prepare('SELECT total_final_centavos AS t FROM viajes WHERE operacion_id = ?')
    .bind(id)
    .first<{ t: number | null }>();
  if (fin?.t != null && fin.t > 0)
    await capturarCobroViaje(env, db, id, conductorId, Number(fin.t)).catch((e: unknown) =>
      console.error('viajes: el cobro del reintento queda para el reloj', id, e),
    );
}

/**
 * Una cancelación anterior del pasajero se cobra dentro de un viaje solo si el conductor recibe ese
 * dinero en la mano y a la vista.
 * - C-DEUDA-TARJETA-NO-DESCUENTA: con tarjeta no. La autorización es por el precio cotizado y la
 *   captura nunca la pasa.
 * - C-DEUDA-SOLO-SI-LA-RECIBE: con pago a celular (Pago Móvil, Yape, Plin) tampoco. El conductor
 *   confirma el precio del viaje con el pasajero a bordo, y la deuda se sumaba después, al terminar:
 *   se le descontaba aunque hubiera confirmado un monto sin ella o reportado que no le llegó.
 * - Con el viaje pagado entero con Saldo Divoox («saldo») tampoco: el conductor no cobra el viaje en
 *   la mano (como mucho, la espera de más) y no tiene cómo confirmar ni reportar un pago. Esa deuda
 *   se cobra del saldo del pasajero.
 */
const deudaSeCobraEnMano = (metodoPago: string | null | undefined) =>
  metodoPago !== 'tarjeta' && metodoPago !== 'saldo' && !esPagoACelular(metodoPago);

/** Cuánto del total de un viaje es una cancelación anterior del pasajero (es de Divoox). */
async function deudaAnteriorDe(db: D1Database, operacionId: string) {
  const f = await db
    .prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM deudas_pasajero WHERE cobrada_en = ?')
    .bind(operacionId)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

async function cerrarCuentaViaje(c: Ctx, operacionId: string, conductorId: string) {
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT o.cliente_id, v.total_final_centavos, v.metodo_pago, q.total, q.moneda, q.tarifa_json,
              json_extract(q.desglose_json, '$.recargoNochePb') AS recargo_noche_pb,
              EXISTS (SELECT 1 FROM inicios_viaje i WHERE i.operacion_id = o.id AND i.con_pin = 0
                       AND i.distancia_recogida_m > ${METROS_LLEGUE_LEJOS}) AS inicio_lejos,
              ${SQL_SEGUNDOS_AL_INICIO} AS espera_s
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE o.id = ?`,
    )
    .bind(operacionId)
    .first<{
      cliente_id: string;
      total_final_centavos: number | null;
      metodo_pago: string | null;
      total: number | null;
      moneda: string | null;
      tarifa_json: string | null;
      recargo_noche_pb: number | null;
      inicio_lejos: number;
      espera_s: number | null;
    }>();
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: si el cobro va a revisión, la comisión sigue apartada y no se junta
  // con lo que el pasajero debía de antes (eso se cobra en su próximo viaje).
  const retenido = await revisarCobroAlTerminar(db, { operacionId, conductorId });
  if (!retenido) await cobrarReservaViaje(db, operacionId, conductorId);
  // C-PUNTOS-POR-COMISION: la comisión del viaje, pagada con su saldo, se vuelve puntos.
  await acreditarPuntos(db, conductorId).catch((e: unknown) =>
    console.error('puntos: al terminar el viaje (los pone la vuelta del reloj)', operacionId, e),
  );
  // C-ESPERA-PUNTOS: los puntos por la espera del pasajero (solo ahora: el viaje terminó). Si esto
  // falla, se ponen solos la próxima vez que su app pregunte (el libro se concilia al leer).
  if (f?.cliente_id)
    await conciliarPuntosEspera(db, f.cliente_id).catch((e: unknown) =>
      console.error('espera-puntos: al terminar el viaje (se ponen al leer)', operacionId, e),
    );
  if (!f || f.total == null) return null;
  if (f.total_final_centavos != null) return f.total_final_centavos;
  let espera = 0;
  try {
    const tarifa = esquemaTarifaViaje.parse(JSON.parse(f.tarifa_json ?? '{}'));
    // C-LLEGUE-LEJOS: con «Llegué» marcado lejos y un viaje que empezó sin el PIN, la espera de la
    // recogida no se cobra (no hay prueba de que el conductor esperara en el punto).
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: si inició lejos de la recogida, el tiempo desde «Llegué» lo pasó
    // rodando, no esperando: cobra el precio acordado, sin espera.
    const esperaRecogida =
      Number(f.inicio_lejos ?? 0) === 1 || (await llegadaLejosSinPin(db, operacionId))
        ? 0
        : cargoEspera(tarifa, f.espera_s ?? 0);
    // C-VIAJE-PARADAS: la espera de más en cada parada se cobra igual que la de la recogida.
    espera = esperaRecogida + (await cargoParadasDe(db, operacionId, tarifa));
    // C-RECARGO-NOCHE: un viaje de noche cobra la espera con el mismo recargo que el viaje.
    espera += recargoNocheDe(espera, {
      recargoNochePb: Number(f.recargo_noche_pb ?? 0),
      redondeo: tarifa.redondeo,
    });
  } catch {
    console.error('viajes: copia de tarifa dañada al cerrar', operacionId);
  }
  // C-DEUDA-TARJETA-NO-DESCUENTA: la deuda anterior del pasajero solo se suma a un viaje donde el
  // conductor la recibe en mano. Con tarjeta se captura lo autorizado (el precio cotizado) y nada más:
  // sumarla la marcaba cobrada y se la descontaba al conductor sin que nadie la hubiera pagado.
  await db.batch([
    db
      .prepare(
        `UPDATE deudas_pasajero SET estado = 'cobrada', resuelta_en = datetime('now'), cobrada_en = ?1
          WHERE cliente_id = ?2 AND estado = 'pendiente' AND moneda = ?3 AND operacion_id != ?1
            AND ?4 = 1`,
      )
      // Ni en un viaje cuyo cobro quedó en revisión (C-COBRO-EN-REVISION), ni donde el conductor no
      // recibe la deuda en la mano.
      .bind(
        operacionId,
        f.cliente_id,
        f.moneda,
        !retenido && deudaSeCobraEnMano(f.metodo_pago) ? 1 : 0,
      ),
    db
      .prepare(
        `UPDATE viajes SET total_final_centavos = ? + ? +
           (SELECT COALESCE(SUM(monto), 0) FROM deudas_pasajero WHERE cobrada_en = ?)
          WHERE operacion_id = ? AND total_final_centavos IS NULL`,
      )
      .bind(f.total, espera, operacionId, operacionId),
    // El cobro en revisión lleva el total de verdad (con la espera de las paradas).
    db
      .prepare(
        `UPDATE cobros_viaje_revision SET monto = (SELECT total_final_centavos FROM viajes WHERE operacion_id = ?1)
          WHERE operacion_id = ?1 AND estado = 'pendiente'`,
      )
      .bind(operacionId),
  ]);
  await pasarDeudasAlAfectado(c.env, db, operacionId, conductorId);
  const fin = await db
    .prepare('SELECT total_final_centavos FROM viajes WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ total_final_centavos: number | null }>();
  return fin?.total_final_centavos ?? null;
}

/**
 * C-CARGO-AL-AFECTADO (30 oct 2026) con el ajuste de C-CANCELACION-JUSTA (2 dic 2026, Richard): el
 * conductor afectado ya recibió el cargo al cancelar, en su saldo para trabajar (si una deuda vieja no
 * lo tenía, se le acredita ahora). Lo que el cliente paga en el viaje siguiente es de Divoox: quien lo
 * cobra (en efectivo lo tiene en la mano; con tarjeta va en su total) lo devuelve de sus ganancias. Una
 * vez por deuda.
 */
async function pasarDeudasAlAfectado(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
  cobradorId: string,
) {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.monto, (SELECT z.pais FROM operaciones o JOIN zonas z ON z.id = o.zona_id WHERE o.id = ?1) AS pais,
              d.moneda FROM deudas_pasajero d WHERE d.cobrada_en = ?1`,
    )
    .bind(operacionId)
    .all<{ id: string; monto: number; pais: string | null; moneda: string }>();
  for (const d of results) {
    await acreditarCancelacion(env, db, d.id);
    const ref = await refCobroDeuda(db, d.id, operacionId);
    await db.batch([
      db
        .prepare(
          `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
           SELECT ?, ?, ?, 'ajuste', ? WHERE NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?)`,
        )
        .bind(nuevoId(), cobradorId, -d.monto, ref, ref),
      escribirEnLibro(
        db,
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'comisiones', ?, ?, ?, 'cancelacion_recuperada', ?
            WHERE NOT EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      ).bind(
        crypto.randomUUID(),
        CUENTA_TUMBITE,
        d.pais ?? 'VE',
        d.moneda,
        d.monto,
        `${ref}:recuperada`,
        `${ref}:recuperada`,
      ),
    ]);
  }
}

/**
 * C-ENVIOS (30 oct 2026), como Uber Courier: al salir, la foto del paquete ya tomada; al entregar, el
 * PIN de quien recibe (cinco intentos). Si la operación no es un envío, no hace nada.
 */
async function revisarPaquete(
  c: Ctx,
  db: D1Database,
  id: string,
  paso: string,
  /** C-VIAJE-SIN-SENAL: la recogida guardada sin conexión no se devuelve por la foto (queda marcada). */
  sinSenal = false,
) {
  const p = await db
    .prepare(
      'SELECT pin_entrega, intentos_pin, foto_recogida FROM envios_persona WHERE operacion_id = ?',
    )
    .bind(id)
    .first<{ pin_entrega: string; intentos_pin: number; foto_recogida: string | null }>();
  if (!p) return;
  if (paso === 'iniciar') {
    if (!p.foto_recogida && !sinSenal)
      throw new ErrorDatos('Toma la foto del paquete antes de salir.', 'foto_paquete', 409);
    await db
      .prepare("UPDATE envios_persona SET recogido_en = datetime('now') WHERE operacion_id = ?")
      .bind(id)
      .run();
    return;
  }
  const { pinEntrega } = await leerCuerpo(
    c,
    z.object({ pinEntrega: z.string().regex(/^\d{4}$/, { error: 'Escribe el PIN de entrega.' }) }),
  );
  if (p.intentos_pin >= INTENTOS_PIN_MAXIMOS)
    throw new ErrorDatos(
      'Demasiados intentos con el PIN. Llama a soporte desde la app.',
      'pinEntrega',
      429,
    );
  if (pinEntrega !== p.pin_entrega) {
    await db
      .prepare('UPDATE envios_persona SET intentos_pin = intentos_pin + 1 WHERE operacion_id = ?')
      .bind(id)
      .run();
    throw new ErrorDatos('El PIN no coincide. Pídeselo a quien recibe.', 'pinEntrega', 409);
  }
  await db
    .prepare("UPDATE envios_persona SET entregado_en = datetime('now') WHERE operacion_id = ?")
    .bind(id)
    .run();
}

/**
 * C-ENVIOS: la foto del paquete al recogerlo (privada; la ven quien envía y el equipo).
 * C-ENVIO-FOTO-ENTREGA (14 nov 2026): con `?momento=entrega`, la foto OPCIONAL al entregar, además
 * del PIN (como la foto de entrega de DoorDash y Uber), solo con el paquete a bordo.
 */
viajes.post('/conductor/operaciones/:id/foto-paquete', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  const entrega = c.req.query('momento') === 'entrega';
  const db = base(c);
  const es = await db
    .prepare(
      `SELECT v.estado FROM envios_persona p JOIN operaciones o ON o.id = p.operacion_id
         JOIN viajes v ON v.operacion_id = o.id WHERE p.operacion_id = ? AND o.conductor_id = ?`,
    )
    .bind(id, u.id)
    .first<{ estado: string }>();
  // C-UN-VIAJE-UN-CONDUCTOR: la foto de un envío que ya no es suyo se rechaza con su código.
  if (!es)
    throw new ErrorDatos(
      'Este envío ya no es tuyo. No vayas a la recogida.',
      undefined,
      409,
      CODIGO_VIAJE_NO_ES_TUYO,
    );
  if (entrega && es.estado !== 'en_curso')
    throw new ErrorDatos('La foto de entrega se toma con el paquete a bordo.', undefined, 409);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const clave = `envios/${id}/${entrega ? 'entrega' : 'recogida'}-${nuevoId()}`;
  // C-FOTOS-SIN-METADATOS (SIG-6x): la foto se guarda limpia; el GPS que traía queda aparte como
  // prueba de dónde se recogió el paquete, igual que las evidencias de los pedidos.
  const { gps } = await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
    cacheControl: 'private, no-store',
  });
  if (gps) await anotarGpsFoto(db, clave, gps);
  await db
    .prepare(
      entrega
        ? 'UPDATE envios_persona SET foto_entrega = ? WHERE operacion_id = ?'
        : 'UPDATE envios_persona SET foto_recogida = ? WHERE operacion_id = ?',
    )
    .bind(clave, id)
    .run();
  // C-FOTO-ENTREGA-IPHONE: la referencia de la foto guardada; las apps viejas la exigían.
  return c.json({ ok: true, url: clave }, 201);
});

/** M8: el conductor califica al pasajero al terminar. */
viajes.post('/conductor/operaciones/:id/calificar', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  const f = await base(c)
    .prepare('SELECT 1 FROM operaciones WHERE id = ? AND conductor_id = ?')
    .bind(id, u.id)
    .first();
  if (!f) throw new ErrorDatos('Este viaje ya no está asignado a ti.', undefined, 404);
  const d = await leerCuerpo(c, esquemaCalificacionViaje);
  await calificarViaje(base(c), { operacionId: id, de: 'conductor', autorId: u.id, ...d });
  return c.json({ ok: true });
});
