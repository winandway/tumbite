import {
  esquema as esquemaLlegada,
  gps as gpsLlegada,
  sesionRecogida,
  valida as validaLlegada,
} from '../llegadaSegura';
import { observar } from '../seguimientoLlegada';
import {
  depurarRecorridosCerrados,
  firmaRecogida,
  type PruebaRecogida,
  relojParaSalto,
  lecturasNuevas,
  marcaDeRecorrido,
  MARCAS_RETIRADAS,
  MAX_PUNTOS_LOTE,
} from '../recorridoGps';
import { despacharRevisiones } from '../segundaRevision';
import { puedeSalir } from '../destinosDePruebas';
import { anotarVisita } from '../visitasConductor';
import { revisarCamisaAprobadas } from '../fotoCamisa';
import { conductoresConAppVieja, debeActualizarParaConectarse, mensajeAppVieja } from '../appVieja';
import { plataformaDeCabeceraApp } from '../versionApp';
import { PRESUPUESTO_RETOMA, retomarCasosDeCamila } from '../camila/retomarCasos';
import { comisionDelComercio } from '../comisionComercio';
import { repartirPorCiudadUnaVez } from '../ciudadDeSuGerente';
import { avisarPagoMovilSinConfirmar } from '../viajeTercero';
import { SEGUNDOS_OFERTA_COMIDA } from '../ofertaNoDisponible';
import { TAREA_SALDO_CLIENTES, TAREA_SALDO_LOTES } from '../saldoCliente';
import { TAREA_AVISO_VERSION } from './versionesApp';
import { completarAvisosPanico } from '../panicoAvisosCaso';
import { insistirPanicos } from '../panicoZona';
import { revisarSaldoBajo } from '../saldoBajo';
import { avisarPasoComida } from '../avisosComida';
import { whatsappPasoComida } from '../avisosWhatsappPasos';
import { ZONA_CONDUCTOR_SQL, ZONA_REAL_SQL } from '../cuentaPais';
import { CODIGO_EN_ESPERA_CIUDAD, MENSAJE_EN_ESPERA_CIUDAD } from '../lugarEspera';
import { LIMPIEZA_AVISOS_ENVIADOS } from '../avisosGuardados';
import {
  TAREA_CAMILA_LIMPIEZA,
  TAREA_CAMILA_RESUMEN_FALLOS,
  TAREA_CAMILA_SEMANAL,
} from '../camila/aprendizaje';
import { TAREA_GERENTES_SEMANAL } from '../gerentesZona';
import { TAREA_RECARGAS_AVISOS, TAREA_RECARGAS_VIGILAR } from '../recargasPagoMovil';
import { TAREA_SIN_RESPONDER } from '../sinResponder';
import { TAREA_FALTA_FONDO_CIUDAD } from '../cajaGerente';
import { TAREA_CORREOS_PERDIDOS, contarPerdidos, reenviarPerdidos } from '../correosPerdidos';
import { TAREA_COMPLETAR_DATOS_GERENTE } from '../gerenteContacto';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import { agrupador } from '../agrupador';
import { actualizarLlegadas, leerLlegada, listoMsDe, llegadaParaMostrar } from '../llegadaEstimada';
import { avisarAutorizacionesPorVencer } from '../autorizacionVencida';
import { flotasActivas } from './flota';
import { TAREA_VIAJES_PROGRAMADOS } from './viajesProgramados';
import { TAREA_VIAJES_FIJOS } from './viajesFijos';
import { TAREA_REGALOS, regaloDeOperacion, tomarRegaloConductor } from '../regalosDivoox';
import { aparatoDe } from './regalosDivoox';
import { TAREA_REFERIDOS } from '../programaReferidos';
import { anotarGpsFoto, guardarFoto } from '../fotoLimpia';
import {
  contarUsoDestino,
  apagarRegresoAlDesconectar,
  destinosActivos,
  revisarLlegadaDestino,
} from '../modoDestino';
import { premiarReferidoDelPedido } from '../referidos';
import { evaluarDestacado } from './repartidorGrandes';
import { correosEquipo } from '../avisosEquipo';
import { topesDeZona } from '../internacional/tarifas';
import { TAREAS_FLEX } from '../flex/automatizacion';
import { TAREAS_FLEX_COMPRADOR } from '../flexComprador/avisosEtapas';
import { TAREAS_FINANZAS } from '../finanzas/reloj';
import { TAREA_TASA_BCV, TAREA_VIGILA_TASA_BCV } from './tasasReferencia';
import {
  conciliarPedidoDirecto,
  esDirecto,
  puedeTomarDirecto,
  reservarAlAceptar,
} from '../internacional/cobroDirecto';
import {
  confirmarPagoLocalRestaurante,
  exigirPagoLocal,
  registrarPerdidaComida,
} from '../internacional/pagoLocal';
import {
  liberarSiNoEsSuyo,
  reservaVigente,
  sentenciasLiberarSiSoltado,
} from '../internacional/libro';
import { LOTE_RESERVAS_COLGADAS, repararReservasColgadas } from '../reservasColgadas';
import {
  ESCRITURAS_VIGILANTE_PAGO_COMIDA,
  alAceptarRestaurante,
  exigirPagoComidaConfirmado,
  pagosComidaDe,
  pedirPagoComida,
  vigilarPagosComida,
  vistaDePedido,
  vistaPagoComida,
} from '../internacional/pagoComida';
import { cuentaVigente } from '../internacional/cuentasCobro';
import {
  celularYaConfirmado,
  comprobarCodigo,
  mandarCodigo,
  puertaTelefono,
  codigosEnCola,
  respaldosPendientes,
  telefonoPorVerificar,
} from '../telefonoVuelta';
import { pagoPicoPara } from '../pagoPico';
import { sentenciasCobroAnuncio } from '../anuncios';
import { anotarPorTiempo, completarPorTiempo, leerPorTiempo } from '../ganarPorTiempo';
import { paisDeZona } from '../internacional/paises';
import { enManoDePedido, referenciaDePedido } from './tasasReferencia';
import { sinFotoConPin, verificarPinEntrega } from '../pin';
import { conciliarRetirosSiToca, procesarRetirosPendientes } from '../retiros';
import {
  desconectarSinUbicacion,
  EXIGIR_PERMISOS_AL_CONECTAR,
  MINUTOS_CONECTADO_SIN_UBICACION,
} from '../conectadosReales';
import { desconexionAjena, etiquetarDesconexion } from '../historialConexion';
import { anotarIntentoRechazado, conMotivo } from '../conexionIntentos';
import { desconectarSinRespuesta } from '../ofertasSinRespuesta';
import { revisarRecibosAvisos } from '../recibosAvisos';
import { avisoInstaladorViejo } from '../instaladorViejo';
import {
  type TareaReloj,
  anotarTareas,
  correrTareas,
  esPrimeraDeLaHora,
  esPrimeraDelDia,
  TIEMPO_FONDO_MS,
  TIEMPO_PERIODICAS_MS,
  leerMarcasPeriodicas,
  lePeriodicaToca,
  marcarPeriodica,
  perdioTurno,
  sembrarMarcasPeriodicas,
  relojEnPausa,
  tomarMinuto,
  turnoDe,
  turnoPrevioDe,
  yaEsSuMinuto,
  cadaMinutoLeToca,
} from '../reloj';
import { PRESUPUESTO_VUELTA_RELOJ, contarFilas, pasoDelTope } from '../presupuestoFilas';
import { volverPlatosAgotados } from './catalogo';
import { correrSombra, leerAjustes, reputacionVisible } from '../rewards/sombra';
import { acreditarPuntos, hitosConfig, ponerAlDiaPuntos } from '../puntos';
import { DIAS_FOTO_ENTREGA, correoDeEntrega } from '../avisos';
import { esConductorOcupado, repartirConElReloj } from '../operaciones';
import {
  CLAVE_REPARTO_TURNOS,
  type EnEspera,
  type Turno,
  elegirTurno,
  modoDeReparto,
} from '../turnoReparto';
import {
  SERVICIOS_AL_MOMENTO,
  encenderTodosAlConectar,
  habilitarConElVehiculo,
  estadoDelConductor,
  vehiculosApruebanSolos,
  versionDeApp,
} from './servicios';
import { MENSAJE_SIN_RESTAURANTES, hayRestaurantesDelConductor } from '../servicioSinOferta';
import { recalcularDinamica } from '../viajesDinamica';
import {
  accesoDe,
  anotarAccesoSensible,
  anotarAccesoSensibleUnaVez,
  exigirPedidoEnAlcance,
  tienePermiso,
} from '../accesoInterno';
import { exigirSegundoFactor } from '../segundoFactor';
import { Hono } from 'hono';
import { LOTE_PAUSAS_ROBOT, LOTE_VENCIDOS, vencerPedidos } from '../pedidosReemplazo';
import {
  PRESUPUESTO_DESTRABE,
  PRESUPUESTO_REPONER,
  destrabarPedidos,
  reponerPedidos,
} from '../destrabePedidos';
import { PRESUPUESTO_IDENTIDADES_PEDIDAS, enviarIdentidadesPedidas } from './verificacionConductor';
import { coberturaParaCuenta } from '../territorio';
import { z } from 'zod';
import { zNombreOpcional } from '@tumbite/compartido';
import { taparOfensivas } from '../filtroPalabras';
import {
  bloqueo,
  liberarDelFiltro,
  marcarPorFiltro,
  parejasBloqueadas,
  sqlMensajeVisible,
} from './moderacion';
import {
  type Muestra,
  OPCIONES_COCINA_OCUPADA,
  PRECISION_MAXIMA_M,
  PEDIDOS_PARA_PROMEDIO,
  RADIO_LLEGADA_M,
  RECHAZOS_PARA_ABRIR,
  celdasVecinas,
  llegadaConfiable,
  saltoImposible,
  debeOfrecer,
  distanciaKm,
  geohash,
  metrosEntre,
  minutosDeViaje,
  minutosParaListo,
  nivelDe,
  prepSugerida,
  paisDelCodigoZona,
  VERSION_TERMINOS,
  estimacionLlegada,
  rangoLlegada,
  segundosDesde,
  senalPerdida,
  acercaAlDestino,
  LECTURA_VIEJA_MS,
  edadLecturaMs,
  partesConMonto,
  partesEnMano,
  sinReferencia,
} from '@tumbite/compartido';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { asegurarCodigoRepartidor, papelesObligatorios } from './superadmin';
import { kycAprobado } from './kyc';
import { fotoVehiculoDe, graciaDe } from '../plazoPapeles';
import { correrRezagados } from '../rezagados';
import { fotoAlConectarEncendida, sqlFotoQueFrena } from '../fotoAlConectar';
import { rellenarDatosDocumento } from '../edadYDocumento';
import { compararCarasPendientes } from '../caraPendiente';
import { releerAtrasadas } from '../relecturaAtrasadas';
import { releerPlacas } from '../relecturaPlacas';
import { ponerAlDiaIdentidad, releerCedula, revisarPendientesConIa } from './verificacionConductor';
import { alSaberseLaCiudad, fijarZonaPorUbicacion } from '../ciudadConductor';
import { darRegaloConductorNuevo } from '../saldoConductores';
import { activadosSinWhatsapp, regalosAtrasados } from '../activacion';
import {
  regaloComercioVenezuela,
  regaloConductorVeAUnDolar,
  regaloConductorVenezuela,
} from '../regalosCiudadNueva';
import { bienvenidasPendientesConCiudad } from '../saldoRegalos';
import { regalosComercioAtrasados } from '../regaloComercio';
import { regalosTodasAtrasados } from '../regaloTodas';
import { recortarRegaloBienvenida } from '../promoCarreras';
import { correrReglasVence } from '../promoVenceZona';
import { barrerFundador } from '../fundador';
import { regalosCampanaAtrasados } from '../cuposCampana';
import { pasarEsperasPedidas } from '../esperaPedida';
import { activacionesPedidas } from '../zonaActivacion';
import { canarioBonoPendiente, canarioRegalos } from '../canarioRegalos';
import { avisarRegalosAl80 } from '../topeRegalosZona';
import { vencerRegaloConductor } from '../regaloConductorVence';
import { correrPlazoPapeles } from './verificacionConductor';
import {
  type MotivoSinComida,
  errorSinComida,
  filtrarPorCatalogo,
  frenoAlConectar,
  zonasDespachoCatalogo,
} from '../despachoCatalogo';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from '../mensajesEn';
import type { Env } from '../env';
import { entornoDe } from '../entorno';
import { nuevoId } from '../cripto';
import { guardarError } from '../errores';
import { avanzarPrueba, crearPedidoPrueba, esPedidoPrueba, pedidosPrueba } from '../pedidoPrueba';
import { DIAS_RESCATE_SESION, type Ctx, type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  AJUSTES_MOTOR_DE_FABRICA,
  esquemaAjustesMotor,
  exigirAlcanceTotalMotor,
  guardarAjustesMotor,
  leerAjustesMotor,
  motorDelConductor,
} from '../motorRastreo';
import {
  esquemaBitacoraCortes,
  guardarBitacoraCortes,
  PURGA_BITACORA_CORTES,
} from '../bitacoraCortes';
import { quitarPruebaConReales } from '../pruebaSinReales';
import { CODIGO_VIAJE_NO_ES_TUYO } from '../unViajeUnConductor';
import {
  CON_AJUSTE,
  CON_EVIDENCIAS,
  type FilaPedido,
  aPedido,
  aplicarAjuste,
  calcularSinPlato,
  type Propuesta,
} from './pedidos';
import { anotar, anotarEstado } from '../historial';
import { lineasDeTienda } from './tiendas';
import { AVISOS, notificar } from '../notificaciones';
import { crearStripe } from '../stripe';
import { anotarEvento, cancelarConReembolso, vigilarPedidos } from '../manager';
import { pasarEtapa, recargaDe, recargasDe, vistaRecarga } from '../agua';
import { anotarSenal, pausarSinSenal } from '../pausa';
import {
  esEntregaRepetida,
  estadoInicial,
  liquidar,
  liquidarPendientes,
  sentenciaLiquidacion,
} from '../liquidaciones';
import { enviarCorreo, enviarCorreosAplazados } from '../correo';
import { cuentasCorreoDia, LOTE_APLAZADOS } from '../correoCupo';
import { conciliarAyer, depurarFotos } from '../conciliacion';
import { reintentarArchivosPorBorrar } from '../archivosPorBorrar';
import { resolverTickets, camilaTicketsAtrasados, crearTicket } from './tickets';
import { PRESUPUESTO_TICKETS_CAMILA } from '../camila/ticketsCamila';
import { anotarRechazoConectar, origenDePeticion } from '../rastro';
import { cobrarViajesTerminados } from '../viajesCobro';
import { sincronizarPlantillasMeta } from '../whatsappFalta';
import { PRESUPUESTO_REPARACION_CIUDAD, repararCiudades } from '../reparacionCiudad';
import { vigilarViajeSinIniciar } from '../inicioOlvidado';
import { PRESUPUESTO_REPARACION_MIAMI, repararCiudadMiami } from '../reparacionCiudadMiami';
import {
  PRESUPUESTO_CIERRE_CASOS,
  PRESUPUESTO_TRAS_EQUIPO,
  cerrarCasosSinNoticias,
  cerrarTrasRespuestaDelEquipo,
} from '../camila/cierreCasos';
import {
  abrirPase,
  enviarSms,
  llamadaPosibleEntre,
  llamarConNumeroOculto,
  smsConfigurado,
  telefonoE164,
  twimlPuente,
} from '../sms';
import {
  type FaltaPapel,
  faltaPapel,
  faseDePedido,
  formatearMonto,
  montoEnMano,
  platosDelPedido,
  etiquetasValidas,
  nombreCorto,
  rendimientoRestaurante,
} from '@tumbite/compartido';

export const operacion = new Hono<{ Bindings: Env; Variables: Variables }>();

const SEGUNDOS_OFERTA = SEGUNDOS_OFERTA_COMIDA;
/** C-REOFERTA-UNICO: segundos después de terminar su oferta antes de volver a ofrecérsela. */
const RESPIRO_REOFERTA = 60;
/** Probabilidad de pedir la selfie de control en cada conexión (como la identidad continua de los grandes). */
const PROBABILIDAD_SELFIE = 0.2;
/** Días sin conectarse a partir de los cuales la foto de control es obligatoria al volver. */
const DIAS_PARA_VERIFICAR_AL_VOLVER = 14;
const punto = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
/** La ubicación con la precisión que reporta el celular (metros; sin ella, no cuenta para «llegó»). */
const puntoConPrecision = punto.extend({
  precision: z.number().min(0).max(100_000).nullable().optional(),
  /** Android marca la ubicación simulada («mock»); G2: nunca cuenta para llegar ni mueve la ficha. */
  simulada: z.boolean().optional(),
  /** C-LATIDO-UBICACION: hora de la lectura y del envío, los dos del reloj del celular (ms). */
  // C-KILOMETROS-UNICOS: identificador temporal exacto de Android, separado de la edad monotónica.
  instanteGps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  leidaEn: z.number().int().min(0).optional(),
  enviadaEn: z.number().int().min(0).optional(),
  /** Revisión 2: edad de la lectura medida con un solo reloj del celular (puede venir negativa). */
  edadMs: z.number().int().optional(),
});

/**
 * C-CLIENTE-AUSENTE: minutos que el repartidor espera en la puerta tras avisar que el cliente no
 * aparece (DoorDash 5, Uber Eats 8 [DOC]). Por configuración (`ESPERA_CLIENTE_AUSENTE_MIN`).
 */
export const ESPERA_AUSENTE_POR_DEFECTO_MIN = 5;
export function minutosEsperaAusente(env: Env): number {
  const n = Number(env.ESPERA_CLIENTE_AUSENTE_MIN ?? ESPERA_AUSENTE_POR_DEFECTO_MIN);
  return Number.isInteger(n) ? Math.min(15, Math.max(2, n)) : ESPERA_AUSENTE_POR_DEFECTO_MIN;
}

// ======================= Restaurante =======================

/** Para sumar a un SELECT con el pedido como «p»: los hitos del repartidor. */
const CON_HITOS = `(SELECT creado_en FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'llego_restaurante') AS h_llego_rest,
  (SELECT creado_en FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'llego_cliente') AS h_llego_cli,
  (SELECT creado_en FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'casi_llega') AS h_casi,
  (SELECT creado_en FROM avisos_pedido a WHERE a.pedido_id = p.id AND a.aviso = 'llega_5') AS h_llega5,
  (SELECT valor FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'espera_evitable') AS h_espera,
  (SELECT creado_en FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'verificado') AS h_verificado,
  (SELECT creado_en FROM hitos_pedido h WHERE h.pedido_id = p.id AND h.hito = 'no_aparece') AS h_no_aparece`;

/** Bono de la oferta abierta (centavos), si el pedido lo tiene. */
const CON_BONO = `COALESCE((SELECT centavos FROM bonos_pedido b WHERE b.pedido_id = p.id), 0) AS bono,
  (SELECT motivo FROM bonos_pedido b WHERE b.pedido_id = p.id) AS bono_motivo`;

/** «No puedo confirmar mi ubicación»: pedida (sin autorizar) o autorizada por soporte. */
const CON_EXCEPCION = `(SELECT CASE WHEN x.autorizado_en IS NULL THEN 'pedida' ELSE 'autorizada' END FROM excepciones_ubicacion x WHERE x.pedido_id = p.id) AS excepcion_ubicacion`;

/** Hora UTC de la base («YYYY-MM-DD HH:MM:SS») en milisegundos. */
function msDeBase(t: unknown): number | null {
  if (!t) return null;
  const ms = Date.parse(`${String(t).replace(' ', 'T')}Z`);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Lo que el restaurante ve del repartidor: quién es, en cuántos minutos llega, si ya llegó y desde
 * cuándo espera. La espera cuenta desde que llegó O desde la hora de listo, lo que sea más tarde:
 * si llegó antes de tiempo, esos minutos son del repartidor, no del restaurante (regla de DoorDash).
 */
function repartidorParaRestaurante(f: FilaPedido) {
  if (!f.repartidor_id) return null;
  const estado = String(f.estado);
  const rest =
    f.rest_lat != null && f.rest_lng != null
      ? { lat: Number(f.rest_lat), lng: Number(f.rest_lng) }
      : null;
  const donde =
    f.rep_lat != null && f.rep_lng != null
      ? { lat: Number(f.rep_lat), lng: Number(f.rep_lng) }
      : null;
  const llegoEn = (f.h_llego_rest as string | null) ?? null;
  const enRestaurante = estado === 'aceptado' || estado === 'listo';
  const minutosParaLlegar =
    enRestaurante && !llegoEn && rest && donde ? minutosDeViaje(distanciaKm(donde, rest)) : null;
  // La hora de listo que prometió el restaurante (aceptó + minutos); si tocó «Listo» antes, esa.
  const prometido = (msDeBase(f.aceptado_en) ?? 0) + Number(f.tiempo_prep_min ?? 20) * 60_000;
  const listoReal = msDeBase(f.listo_en);
  const listoPrevisto = listoReal != null ? Math.min(prometido, listoReal) : prometido;
  const llegoMs = msDeBase(llegoEn);
  const esperandoDesdeMs =
    llegoMs != null && enRestaurante ? Math.max(llegoMs, listoPrevisto) : null;
  return {
    nombre: String(f.repartidor_nombre ?? '').split(' ')[0],
    minutosParaLlegar,
    llego: llegoEn != null,
    llegoEn,
    // Desde cuándo cuenta la espera (puede ser en el futuro si llegó antes de la hora de listo).
    esperandoDesde: esperandoDesdeMs == null ? null : new Date(esperandoDesdeMs).toISOString(),
    esperaEvitableSeg: f.h_espera == null ? null : Number(f.h_espera),
    // Escaneó el código de la pantalla: la app ya comprobó que es el pedido correcto.
    verificado: f.h_verificado != null,
    // C-AUDITIVA-REPARTIDOR: escribirle por el chat en vez de llamarlo.
    dificultadAuditiva: Number(f.rep_auditiva ?? 0) === 1,
    salio: estado === 'en_camino' || estado === 'entregado',
  };
}

/** Quita al repartidor de un pedido sin entregar: vuelve a la fila de ofertas (a otros repartidores). */
export async function soltarPedido(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
  motivo = '',
): Promise<boolean> {
  // Fase 2 + C-RESERVA-VIAJE-DEVUELTA: la comisión apartada vuelve al prepago EN EL MISMO LOTE que lo
  // quita del pedido (solo si de verdad dejó de ser suyo). Un corte ya no la deja apartada.
  const reserva = await reservaVigente(db, pedidoId, repartidorId);
  const hechos = await db.batch([
    // Para su tasa de finalización (C-REPARTIDOR-GRANDES): aceptó y no entregó.
    db
      .prepare(
        'INSERT OR IGNORE INTO abandonos_repartidor (pedido_id, repartidor_id, motivo) VALUES (?, ?, ?)',
      )
      .bind(pedidoId, repartidorId, motivo),
    db
      .prepare(
        "UPDATE pedidos SET repartidor_id = NULL WHERE id = ? AND repartidor_id = ? AND estado IN ('aceptado','listo')",
      )
      .bind(pedidoId, repartidorId),
    db
      // C-REOFERTA-UNICO: el respiro para volver a ofrecérselo cuenta desde que lo soltó.
      .prepare(
        "UPDATE ofertas SET estado = 'rechazada', creada_en = datetime('now') WHERE pedido_id = ? AND repartidor_id = ?",
      )
      .bind(pedidoId, repartidorId),
    db
      .prepare(
        "DELETE FROM hitos_pedido WHERE pedido_id = ? AND hito IN ('llego_restaurante','verificado')",
      )
      .bind(pedidoId),
    db.prepare("DELETE FROM evidencias WHERE pedido_id = ? AND tipo = 'recogida'").bind(pedidoId),
    // C-FALLOS-CRITICOS 5: un pedido suelto ya no viaja agrupado con los del repartidor que lo dejó.
    db.prepare('DELETE FROM grupos_pedido WHERE pedido_id = ?').bind(pedidoId),
    // C-AVISOS-COMIDA: el «llega en 5 minutos» al restaurante vuelve a salir con el siguiente conductor.
    db
      .prepare("DELETE FROM avisos_pedido WHERE pedido_id = ? AND aviso = 'rest_llega_5'")
      .bind(pedidoId),
    ...sentenciasLiberarSiSoltado(
      db,
      { pedidoId, repartidorId, ...reserva },
      `soltado:${motivo}`.slice(0, 80),
    ),
  ]);
  // Si ya había pagado la comida en el local (solo lo permite soporte), esa compra queda como
  // pérdida pendiente de decisión y el siguiente repartidor registra su propio pago.
  if (await registrarPerdidaComida(db, pedidoId, `soltado: ${motivo}`.slice(0, 80)))
    await db.prepare('DELETE FROM pagos_local WHERE pedido_id = ?').bind(pedidoId).run();
  // C-AVISOS-COMIDA: si de verdad se le quitó (y no lo había soltado ya otra vuelta), para avisarle una vez.
  return Number(hechos[1]?.meta.changes ?? 0) > 0;
}

/** Un pedido confirmado por el restaurante (o verificado con código y fotografiado) sale en camino. */
async function salirEnCamino(env: Env, db: D1Database, id: string, actorId: string) {
  const antes = await db
    .prepare(
      `SELECT p.*, ${CON_HITOS}, r.lat AS rest_lat, r.lng AS rest_lng FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?`,
    )
    .bind(id)
    .first<FilaPedido>();
  const r = await db
    .prepare(
      "UPDATE pedidos SET estado = 'en_camino', recogido_en = datetime('now') WHERE id = ? AND estado = 'listo'",
    )
    .bind(id)
    .run();
  if (!r.meta.changes) {
    // C-FOTO-RECOGIDA-REPETIDA (13 nov 2026, simulador de compras): la foto o el código llegaron dos
    // veces a la vez y el otro ya lo hizo salir. Ya salió: no es un error ni se repite nada.
    const ya = await db
      .prepare("SELECT 1 FROM pedidos WHERE id = ? AND estado = 'en_camino'")
      .bind(id)
      .first();
    if (ya) return;
    throw new ErrorDatos('Este pedido ya cambió de estado. Actualiza la pantalla.', undefined, 409);
  }
  await anotar(db, id, 'en_camino', actorId);
  await db
    .prepare(
      "UPDATE evidencias SET confirmada_en = datetime('now') WHERE pedido_id = ? AND tipo = 'recogida'",
    )
    .bind(id)
    .run();
  const desde = antes ? repartidorParaRestaurante(antes)?.esperandoDesde : null;
  if (desde) {
    const seg = Math.max(0, Math.round((Date.now() - Date.parse(desde)) / 1000));
    await db
      .prepare(
        "INSERT OR REPLACE INTO hitos_pedido (pedido_id, hito, valor) VALUES (?, 'espera_evitable', ?)",
      )
      .bind(id, seg)
      .run();
  }
  const rep = await db
    .prepare(
      'SELECT u.nombre FROM pedidos p JOIN usuarios u ON u.id = p.repartidor_id WHERE p.id = ?',
    )
    .bind(id)
    .first<{ nombre: string }>();
  await avisarAlCliente(env, db, id, (i) => AVISOS.enCamino(i, rep?.nombre.split(' ')[0] ?? ''));
  // C-WHATSAPP-PEDIDOS: «va en camino» con la foto de la bolsa que tomó el repartidor.
  await whatsappPasoComida(env, db, id, 'en_camino');
  // Pedidos agrupados: los que ya estén listos salen en el mismo viaje.
  const { results: hermanos } = await db
    .prepare(
      `SELECT p.id FROM pedidos p JOIN grupos_pedido g ON g.pedido_id = p.id
       WHERE g.grupo_id = (SELECT grupo_id FROM grupos_pedido WHERE pedido_id = ?) AND p.id != ? AND p.estado = 'listo'`,
    )
    .bind(id, id)
    .all<{ id: string }>();
  for (const h of hermanos) {
    await db
      .prepare(
        "UPDATE pedidos SET estado = 'en_camino', recogido_en = datetime('now') WHERE id = ? AND estado = 'listo'",
      )
      .bind(h.id)
      .run();
    await anotar(db, h.id, 'en_camino', actorId);
    await avisarAlCliente(env, db, h.id, (i) =>
      AVISOS.enCamino(i, rep?.nombre.split(' ')[0] ?? ''),
    );
    await whatsappPasoComida(env, db, h.id, 'en_camino');
  }
}

/**
 * C-GPS-MUESTRA-FILTRADA (regla «cada escritura tiene presupuesto»): una lectura no se guarda entre
 * las recientes si la última guardada tiene menos de MUESTRA_MIN_S segundos y está a menos de
 * MOVIDO_MIN_M metros. Excepción: si la precisión cambia de lado (precisa ↔ imprecisa), se guarda,
 * porque cambia lo que decide la llegada confiable. El salto imposible se revisa antes, contra la
 * última guardada, así que no se pierde.
 */
export const MUESTRA_MIN_S = 10;

export function hayQueGuardarMuestra(anterior: Muestra | null, nueva: Muestra): boolean {
  if (!anterior) return true;
  if (nueva.en - anterior.en >= MUESTRA_MIN_S * 1000) return true;
  if (metrosEntre(anterior, nueva) >= MOVIDO_MIN_M) return true;
  const imprecisa = (m: Muestra) => (m.precisionM ?? 0) > PRECISION_MAXIMA_M;
  return imprecisa(anterior) !== imprecisa(nueva);
}

/**
 * Con cada ubicación del repartidor, el servidor marca los hitos de su pedido activo: llegó al
 * restaurante (200 m), «casi llega» (500 m de la casa, se avisa al cliente) y llegó a la puerta.
 * Lo marca la ubicación, no un botón: nadie puede decir «llegué» desde otro lado.
 */
/**
 * Guarda la lectura del GPS entre las recientes del repartidor y devuelve las últimas (2 minutos).
 * Una lectura con un salto imposible respecto a la anterior (más de 180 km/h) no se guarda: es un
 * GPS simulado o roto, y queda anotada en la bitácora de su pedido activo.
 */
/**
 * C-ESCRITURAS-GPS (3 dic 2026, Gerencia: el 2 dic la base escribió 19.320 filas, casi el doble del
 * tope; el 54 % era GPS de conductores SIN trabajo). Las muestras seguidas solo hacen falta mientras
 * lleva un pedido o un viaje (hitos de llegada, llegada confiable, hora de llegada). Desde el 9 dic,
 * sin trabajo no se guarda ninguna (C-GPS-LIBRE-SIN-MUESTRAS, abajo). La posición actual vive en la
 * ficha y sigue al día.
 */

export async function conTrabajoActivo(db: D1Database, repartidorId: string): Promise<boolean> {
  return (await trabajoDelConductor(db, repartidorId)).activo;
}

/**
 * La MISMA sentencia de siempre, con una columna más: `ocupado` dice si la base lo tiene ocupado con
 * algo (`conductor_ocupacion`: comida, viaje o una ruta de Flex). C-RASTREO-NATIVO: en una ruta de
 * Flex el conductor figura desconectado en su ficha y sigue trabajando; sin esto la respuesta de la
 * ubicación le diría «conectado: false» a alguien en plena ruta. `activo` no cambia: Flex sigue sin
 * contar para las muestras ni para el piso.
 */
async function trabajoDelConductor(
  db: D1Database,
  repartidorId: string,
  viajeId?: string,
  punto?: LecturaGps,
): Promise<{ activo: boolean; ocupado: boolean; recogida: boolean; repetida: boolean }> {
  // C-SALTO-TRAS-CORTE. Una entrega literal puede llegar mucho después,
  // cuando sus relojes ya no sirven para medir velocidad. La identidad
  // sigue siendo la misma. Buscar la huella exacta (incluidas las comillas)
  // en las marcas acotadas del viaje, sin leerlas todas hacia el servidor.
  const huella = viajeId && punto ? marcaDeRecorrido(viajeId, punto) : null;
  const duplicada = huella
    ? `WHEN estado_general='en_curso' AND id=?2 AND EXISTS (
            SELECT 1 FROM viajes v WHERE v.operacion_id=?2 AND v.estado='en_curso'
            AND (instr(v.recorrido_marcas,?3)>0 OR json_extract(v.recorrido_marcas,'$.hasta')>=?4)
          ) THEN 'repetida'`
    : '';
  const f = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM pedidos WHERE repartidor_id = ?1 AND estado IN ('aceptado','listo','en_camino')) AS pedido,
          (SELECT CASE WHEN estado_general='asignada' AND tipo_operacion='viaje_pasajero'
                       THEN 'recogida' ${duplicada} ELSE 'otro' END FROM operaciones
            WHERE conductor_id = ?1 AND estado_general IN ('asignada','en_curso') LIMIT 1) AS operacion,
          EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1) AS ocupado`,
    )
    .bind(repartidorId, ...(huella ? [viajeId, JSON.stringify(huella[1]), huella[0]] : []))
    .first<{ pedido: number; operacion: string | null; ocupado: number }>();
  const activo = Boolean(f?.pedido || f?.operacion);
  return {
    activo,
    ocupado: activo || Boolean(f?.ocupado),
    recogida: f?.operacion === 'recogida',
    repetida: f?.operacion === 'repetida',
  };
}

/**
 * C-GPS-LIBRE-SIN-MUESTRAS (9 dic 2026, escala; el 8 dic la base escribió 78.416 filas y 28.090 eran
 * altas y borrados de muestras de conductores SIN trabajo). Sin pedido ni viaje no se guarda ninguna
 * muestra: el salto imposible se compara con la ficha (su última posición y su hora), que ya está al
 * día. Las muestras siguen igual con trabajo activo (hitos, llegada, hora de llegada).
 */
export function anteriorDeLaFicha(ficha: {
  lat?: unknown;
  lng?: unknown;
  ubicacion_en?: unknown;
}): Muestra | null {
  if (ficha.lat == null || ficha.lng == null || !ficha.ubicacion_en) return null;
  const en = msDeBase(String(ficha.ubicacion_en));
  if (en == null || Date.now() - en > 2 * 60_000) return null;
  return { lat: Number(ficha.lat), lng: Number(ficha.lng), precisionM: null, en };
}

type RelojDeMuestra = NonNullable<ReturnType<typeof relojParaSalto>>;
type ReferenciaMuestra = { reloj: RelojDeMuestra; id: number };

async function guardarMuestra(
  db: D1Database,
  repartidorId: string,
  d: { lat: number; lng: number; precision?: number | null },
  ficha: { lat?: unknown; lng?: unknown; ubicacion_en?: unknown },
  trabajo: Awaited<ReturnType<typeof trabajoDelConductor>>,
  juntoConFicha = false,
  reloj?: RelojDeMuestra,
): Promise<{
  muestras: Muestra[];
  salto: boolean;
  libre?: boolean;
  ocupado: boolean;
  referencia?: ReferenciaMuestra;
}> {
  const nuevaYa: Muestra = {
    lat: d.lat,
    lng: d.lng,
    precisionM: d.precision ?? null,
    en: Date.now(),
  };
  if (!trabajo.activo) {
    const anterior = anteriorDeLaFicha(ficha);
    return {
      muestras: anterior ? [nuevaYa, anterior] : [nuevaYa],
      salto: saltoImposible(anterior, nuevaYa),
      libre: true,
      ocupado: trabajo.ocupado,
    };
  }
  // C-SALTO-TRAS-CORTE. La misma consulta, solo con la referencia del viaje
  // en curso si esta captura trae los dos relojes de Android. El resto de
  // conductores conserva la lectura habitual, sin consultar viajes.
  const conReloj = reloj
    ? `LEFT JOIN viajes v ON v.operacion_id=?2 AND v.estado='en_curso'
      AND EXISTS (SELECT 1 FROM operaciones o WHERE o.id=v.operacion_id AND o.conductor_id=?1
                   AND o.estado_general='en_curso')`
    : '';
  const campos = reloj
    ? ", unixepoch(v.iniciado_en)*1000 AS inicio, json_extract(v.recorrido_marcas,'$.relojSalto') AS reloj"
    : '';
  const { results } = await db
    .prepare(
      `SELECT m.id, m.lat, m.lng, m.precision_m, m.creado_en${campos}
        FROM ubicaciones_recientes m ${conReloj}
        WHERE m.usuario_id=?1 AND m.creado_en >= datetime('now','-2 minutes') ORDER BY m.id DESC LIMIT 5`,
    )
    .bind(repartidorId, ...(reloj ? [reloj.viaje] : []))
    .all<{
      id: number;
      lat: number;
      lng: number;
      precision_m: number | null;
      creado_en: string;
      inicio: number | null;
      reloj: string | null;
    }>();
  const previas = results.map<Muestra>((r) => ({
    lat: Number(r.lat),
    lng: Number(r.lng),
    precisionM: r.precision_m == null ? null : Number(r.precision_m),
    en: msDeBase(r.creado_en) ?? 0,
  }));
  const nueva: Muestra = {
    lat: d.lat,
    lng: d.lng,
    precisionM: d.precision ?? null,
    en: Date.now(),
  };
  // Solo cambia el reloj de la comparación. No alterar los tiempos que
  // deciden la frecuencia de escritura ni los hitos de llegada.
  const previa = results[0];
  const ms =
    previa && previa.lat === ficha.lat && previa.lng === ficha.lng
      ? reloj?.intervalo(previa.id, previa.inicio, previa.reloj)
      : null;
  const anterior = previas[0];
  if (
    saltoImposible(
      anterior ?? null,
      anterior && ms != null ? { ...nueva, en: anterior.en + ms } : nueva,
    )
  )
    return { muestras: previas, salto: true, ocupado: true };
  // C-GPS-MUESTRA-FILTRADA: casi en el mismo sitio y pocos segundos después no se escribe; la
  // lectura sí cuenta en memoria para los hitos de esta llamada. C-ESCRITURAS-GPS: sin pedido ni
  // viaje, una por minuto como mucho.
  const guardar = hayQueGuardarMuestra(previas[0] ?? null, nueva);
  // No insertar una segunda fila a los 10 s ni mover el reloj del punto original.
  if (trabajo.repetida) return { muestras: previas, salto: false, ocupado: true };
  if (juntoConFicha || !guardar)
    return { muestras: [nueva, ...previas], salto: false, ocupado: true };
  const [insertada] = await db.batch([
    db
      .prepare(
        'INSERT INTO ubicaciones_recientes (usuario_id, lat, lng, precision_m) VALUES (?, ?, ?, ?)',
      )
      .bind(repartidorId, d.lat, d.lng, d.precision ?? null),
    db
      .prepare(
        "DELETE FROM ubicaciones_recientes WHERE usuario_id = ? AND creado_en < datetime('now','-2 minutes')",
      )
      .bind(repartidorId),
  ]);
  const referencia = reloj && insertada ? { reloj, id: insertada.meta.last_row_id } : undefined;
  return { muestras: [nueva, ...previas], salto: false, ocupado: true, referencia };
}

async function registrarHitos(
  env: Env,
  db: D1Database,
  repartidorId: string,
  donde: { lat: number; lng: number },
  muestras: Muestra[] = [],
) {
  // Con pedidos agrupados lleva más de uno: los hitos se marcan para cada uno.
  const { results: activos } = await db
    .prepare(
      `SELECT p.id, p.estado, p.lat, p.lng, r.lat AS rest_lat, r.lng AS rest_lng,
        (SELECT modo FROM preferencias_entrega pe WHERE pe.pedido_id = p.id) AS entrega,
        (SELECT etapa FROM recargas_pedido rp WHERE rp.pedido_id = p.id) AS recarga
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      WHERE p.repartidor_id = ? AND p.estado IN ('aceptado','listo','en_camino') LIMIT 5`,
    )
    .bind(repartidorId)
    .all<{
      id: string;
      estado: string;
      lat: number | null;
      lng: number | null;
      rest_lat: number | null;
      rest_lng: number | null;
      entrega: string | null;
      recarga: string | null;
    }>();
  // C-AGUA-RECARGA: mientras va por los vacíos a la casa del cliente (o se los devuelve), pasar cerca
  // de la recargadora no es «llegó al comercio»: esas paradas se marcan con sus botones.
  for (const p of activos)
    if (p.recarga !== 'ir_cliente' && p.recarga !== 'sin_recarga')
      await hitosDeUno(env, db, p, donde, muestras);
}

async function hitosDeUno(
  env: Env,
  db: D1Database,
  p: {
    id: string;
    estado: string;
    lat: number | null;
    lng: number | null;
    rest_lat: number | null;
    rest_lng: number | null;
    entrega: string | null;
  },
  donde: { lat: number; lng: number },
  muestras: Muestra[],
) {
  const marcar = async (hito: string) => {
    const r = await db
      .prepare('INSERT OR IGNORE INTO hitos_pedido (pedido_id, hito) VALUES (?, ?)')
      .bind(p.id, hito)
      .run();
    return r.meta.changes > 0;
  };
  if (p.estado !== 'en_camino') {
    if (p.rest_lat == null || p.rest_lng == null) return;
    const aLocal = metrosEntre(donde, { lat: p.rest_lat, lng: p.rest_lng });
    // C-AVISOS-COMIDA: el restaurante sabe, con la app cerrada, que el conductor está a 5 minutos y
    // que llegó (antes solo sonaba con la app abierta). Una vez por pedido: la marca de siempre.
    if (aLocal <= RADIO_LLEGADA_M) {
      if (await marcar('llego_restaurante')) await avisarPasoComida(env, db, p.id, 'rest_llego');
    } else if (
      minutosDeViaje(aLocal / 1000) <= 5 &&
      (
        await db
          .prepare('INSERT OR IGNORE INTO avisos_pedido (pedido_id, aviso) VALUES (?, ?)')
          .bind(p.id, 'rest_llega_5')
          .run()
      ).meta.changes > 0
    )
      await avisarPasoComida(env, db, p.id, 'rest_llega_5');
    return;
  }
  if (p.lat == null || p.lng == null) return;
  const casa = { lat: p.lat, lng: p.lng };
  const m = metrosEntre(donde, casa);
  // «Llegó a la puerta» exige dos lecturas precisas y coherentes dentro del radio, no un punto suelto.
  // Avisos por tiempo, como los grandes: «llega en 5 minutos» y, en mano, «sal a recibir» a 2.
  const faltan = minutosDeViaje(m / 1000);
  const marcarAviso = async (aviso: string) => {
    const r = await db
      .prepare('INSERT OR IGNORE INTO avisos_pedido (pedido_id, aviso) VALUES (?, ?)')
      .bind(p.id, aviso)
      .run();
    return r.meta.changes > 0;
  };
  if (faltan <= 5 && (await marcarAviso('llega_5')))
    await avisarAlCliente(env, db, p.id, (i) => AVISOS.llega5(i));
  if (faltan <= 2 && p.entrega === 'mano' && (await marcarAviso('sal_a_recibir')))
    await avisarAlCliente(env, db, p.id, (i) => AVISOS.salARecibir(i));
  if (llegadaConfiable(muestras, casa).llego) {
    // En la puerta: push y, de respaldo, SMS (el push no garantiza sonido).
    if (await marcar('llego_cliente'))
      await avisarAlCliente(env, db, p.id, (i) => AVISOS.llego(i), 'llego');
  } else if (m <= 500) {
    if (await marcar('casi_llega'))
      await avisarAlCliente(env, db, p.id, (i) => AVISOS.casiLlega(i));
  }
}

async function miRestauranteId(c: Ctx): Promise<string> {
  const u = exigir(c, 'restaurante');
  const f = await base(c)
    .prepare(
      'SELECT id FROM restaurantes WHERE (dueno_id = ?1 OR id IN (SELECT restaurante_id FROM miembros_restaurante WHERE usuario_id = ?1))',
    )
    .bind(u.id)
    .first<{ id: string }>();
  if (!f) throw new ErrorDatos('Primero completa los datos de tu comercio.', undefined, 404);
  return f.id;
}

operacion.get('/restaurante/pedidos', async (c) => {
  const rid = await miRestauranteId(c);
  // C-PAUSA-SIN-SENAL: la app o el panel están escuchando. Una escritura cada 30 s como mucho.
  await anotarSenal(base(c), rid);
  const { results } = await base(c)
    .prepare(
      `SELECT p.*, ${CON_EVIDENCIAS}, ${CON_HITOS}, ${CON_AJUSTE}, ur.nombre AS repartidor_nombre, uc.nombre AS cliente_nombre, d.lat AS rep_lat, d.lng AS rep_lng, d.ubicacion_en AS rep_en, r.lat AS rest_lat, r.lng AS rest_lng,
        (SELECT a.auditiva FROM accesibilidad_repartidor a WHERE a.usuario_id = p.repartidor_id) AS rep_auditiva,
        (SELECT s.estado FROM solicitudes_cancelacion s WHERE s.pedido_id = p.id ORDER BY s.creado_en DESC LIMIT 1) AS cancelacion_estado
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      LEFT JOIN usuarios ur ON ur.id = p.repartidor_id LEFT JOIN usuarios uc ON uc.id = p.cliente_id
      LEFT JOIN repartidores d ON d.usuario_id = p.repartidor_id
      WHERE p.restaurante_id = ? AND (p.estado IN ('pagado','aceptado','listo','en_camino')
      OR (p.estado IN ('entregado','cancelado') AND p.creado_en > datetime('now','-1 day'))) ORDER BY p.creado_en DESC`,
    )
    .bind(rid)
    .all<FilaPedido>();
  // C-PEDIDO-PRUEBA: los de prueba van arriba, marcados; salen de su propia tabla.
  const prueba = await pedidosPrueba(base(c), rid);
  // C-COMIDA-PAGO-RESTAURANTE: el pago de la comida de cada pedido (una consulta para toda la lista).
  const pagos = await pagosComidaDe(
    base(c),
    results.map((f) => String(f.id)),
  );
  // C-AGUA-RECARGA: la etapa de cada recarga (una lectura para toda la lista; sin el código).
  const recargas = await recargasDe(
    base(c),
    results.map((f) => String(f.id)),
  );
  return c.json({
    pedidos: [
      ...prueba,
      ...results.map((f) => ({
        ...aPedido(f),
        recarga: ((r) => (r ? vistaRecarga(r, 'comercio') : null))(recargas.get(String(f.id))),
        pagoComida: ((pc) => (pc ? vistaPagoComida(pc, 'restaurante') : null))(
          pagos.get(String(f.id)),
        ),
        repartidor: repartidorParaRestaurante(f),
        // LAN-3y: para la comanda, solo el nombre y la inicial (como DoorDash y Uber Eats).
        clienteCorto: nombreCorto(f.cliente_nombre == null ? '' : String(f.cliente_nombre)),
        // C-CANCELAR-LISTO: si el restaurante ya pidió a soporte cancelarlo, y en qué quedó.
        cancelacion: (f as { cancelacion_estado?: string | null }).cancelacion_estado ?? null,
      })),
    ],
    ...(await cocinaDe(base(c), rid)),
  });
});

/** C-PEDIDO-PRUEBA: «Enviar un pedido de prueba» (panel y app del restaurante). */
operacion.post('/restaurante/pedido-prueba', async (c) => {
  const rid = await miRestauranteId(c);
  const u = exigir(c, 'restaurante');
  return c.json({ pedido: await crearPedidoPrueba(base(c), rid, u.id) });
});

operacion.post('/restaurante/pedidos/:id/terminar-prueba', async (c) => {
  const rid = await miRestauranteId(c);
  const id = c.req.param('id');
  if (!esPedidoPrueba(id))
    throw new ErrorDatos('Solo se terminan pedidos de prueba.', undefined, 409);
  await avanzarPrueba(base(c), rid, id, 'terminar');
  return c.json({ ok: true });
});

/**
 * El tiempo sugerido al aceptar (promedio real de los últimos pedidos, de aceptado a listo) y los
 * minutos de «cocina ocupada» que el restaurante tenga puestos.
 */
async function cocinaDe(db: D1Database, rid: string) {
  const { results } = await db
    .prepare(
      `SELECT (julianday(listo_en) - julianday(aceptado_en)) * 1440 AS minutos FROM pedidos
       WHERE restaurante_id = ? AND listo_en IS NOT NULL AND aceptado_en IS NOT NULL ORDER BY listo_en DESC LIMIT ?`,
    )
    .bind(rid, PEDIDOS_PARA_PROMEDIO)
    .all<{ minutos: number }>();
  const r = await db
    .prepare(
      'SELECT r.tiempo_prep_min, COALESCE((SELECT extra_min FROM cocina_ocupada c WHERE c.restaurante_id = r.id), 0) AS extra FROM restaurantes r WHERE r.id = ?',
    )
    .bind(rid)
    .first<{ tiempo_prep_min: number; extra: number }>();
  const extra = Number(r?.extra ?? 0);
  return {
    cocinaOcupada: extra,
    prepSugerida: prepSugerida(
      results.map((x) => Number(x.minutos)),
      Number(r?.tiempo_prep_min ?? 20),
      extra,
    ),
  };
}

/** «Cocina ocupada»: 0, 10 o 20 minutos extra sobre el tiempo sugerido de los pedidos nuevos. */
operacion.patch('/restaurante/cocina', async (c) => {
  const rid = await miRestauranteId(c);
  const { extraMin } = await leerCuerpo(
    c,
    z.object({
      extraMin: z
        .number()
        .int()
        .refine((n) => OPCIONES_COCINA_OCUPADA.includes(n as 0)),
    }),
  );
  const db = base(c);
  await db
    .prepare(
      "INSERT OR REPLACE INTO cocina_ocupada (restaurante_id, extra_min, desde) VALUES (?, ?, datetime('now'))",
    )
    .bind(rid, extraMin)
    .run();
  return c.json(await cocinaDe(db, rid));
});

async function cambiarEstado(
  db: D1Database,
  id: string,
  rid: string,
  desde: string[],
  a: string,
  extra = '',
  valores: unknown[] = [],
) {
  const r = await db
    .prepare(
      `UPDATE pedidos SET estado = ?${extra} WHERE id = ? AND restaurante_id = ? AND estado IN (${desde.map(() => '?').join(',')})`,
    )
    .bind(a, ...valores, id, rid, ...desde)
    .run();
  if (!r.meta.changes) {
    // C-RESTAURANTE-DOBLE-TOQUE (13 nov 2026, lo encontró el simulador de compras): el segundo
    // toque (o el reintento tras un corte) encuentra el pedido YA en el estado que pedía. No es un
    // error: responde igual que el primero y no anota ni avisa otra vez. Cualquier otro estado
    // sigue siendo 409.
    const ya = await db
      .prepare('SELECT 1 FROM pedidos WHERE id = ? AND restaurante_id = ? AND estado = ?')
      .bind(id, rid, a)
      .first();
    if (ya) return false;
    throw new ErrorDatos('Este pedido ya cambió de estado. Actualiza la pantalla.', undefined, 409);
  }
  await anotar(db, id, a, rid);
  return true;
}

/**
 * Mientras el cliente decide sobre un plato agotado, el restaurante no puede aceptar ni marcar
 * «listo»: después de «listo» el cliente ya no podría responder y el plato se cobraría
 * (C-LISTO-SIN-AJUSTE).
 */
async function sinAjustePendiente(db: D1Database, pedidoId: string) {
  const pendiente = await db
    .prepare("SELECT 1 FROM ajustes_pedido WHERE pedido_id = ? AND estado = 'pendiente'")
    .bind(pedidoId)
    .first();
  if (pendiente)
    throw new ErrorDatos(
      'Espera a que el cliente decida sobre el plato que falta.',
      undefined,
      409,
    );
}

/** Aceptar un pedido (panel, app y API de punto de venta usan esta misma pieza). */
export async function aceptarPedido(
  env: Env,
  db: D1Database,
  pedidoId: string,
  rid: string,
  minutos: number,
) {
  await sinAjustePendiente(db, pedidoId);
  const cambio = await cambiarEstado(
    db,
    pedidoId,
    rid,
    ['pagado'],
    'aceptado',
    ", aceptado_en = datetime('now'), tiempo_prep_min = ?",
    [minutos],
  );
  if (!cambio) return;
  await avisarAlCliente(env, db, pedidoId, (i, f) => AVISOS.pedidoAceptado(i, f.restaurante));
  // C-WHATSAPP-PEDIDOS: «el negocio aceptó tu pedido» también por WhatsApp.
  await whatsappPasoComida(env, db, pedidoId, 'aceptado');
  // C-COMIDA-PAGO-RESTAURANTE: en la recogida en el local no hay conductor que esperar: el cliente
  // ya puede pagarle la comida al restaurante.
  await alAceptarRestaurante(env, db, pedidoId);
}

/**
 * C-ACEPTAR-SOLO: si el restaurante tiene la aceptación automática, el pedido pagado se acepta
 * solo con el tiempo sugerido (como el «auto-confirm» de DoorDash). Un programado espera a que se
 * abra su ventana (45 minutos antes); un pedido con un plato agotado sin decidir, también espera.
 * Devuelve true si lo aceptó.
 */
export async function aceptarSiEsAutomatico(env: Env, db: D1Database, pedidoId: string) {
  const f = await db
    .prepare(
      `SELECT p.restaurante_id AS rid FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
        WHERE p.id = ? AND p.estado = 'pagado' AND r.aceptar_solo = 1
          AND (p.programado_para IS NULL OR datetime(p.programado_para, '-45 minutes') <= datetime('now'))
          AND NOT EXISTS (SELECT 1 FROM ajustes_pedido a WHERE a.pedido_id = p.id AND a.estado = 'pendiente')`,
    )
    .bind(pedidoId)
    .first<{ rid: string }>();
  if (!f) return false;
  const { prepSugerida } = await cocinaDe(db, f.rid);
  await aceptarPedido(env, db, pedidoId, f.rid, Math.min(120, Math.max(5, prepSugerida)));
  return true;
}

/** Marcar listo (panel, app y API de punto de venta). */
export async function marcarListo(env: Env, db: D1Database, pedidoId: string, rid: string) {
  await sinAjustePendiente(db, pedidoId);
  // C-AGUA-RECARGA: en una recarga, «Listo» es «Llenos»: solo cuando el repartidor ya dejó los vacíos.
  const recarga = await recargaDe(db, pedidoId);
  if (recarga && recarga.etapa !== 'en_recargadora' && recarga.etapa !== 'llenos')
    throw new ErrorDatos(
      'Todavía no tienes los botellones vacíos de este pedido. Márcalos llenos cuando el repartidor te los entregue.',
      undefined,
      409,
    );
  // C-COMIDA-PAGO-RESTAURANTE: con pago directo, la cocina arranca con «Me llegó», nunca antes.
  await exigirPagoComidaConfirmado(db, pedidoId);
  if (
    !(await cambiarEstado(db, pedidoId, rid, ['aceptado'], 'listo', ", listo_en = datetime('now')"))
  )
    return;
  if (recarga)
    await pasarEtapa(db, pedidoId, 'en_recargadora', 'llenos', ", llenos_en = datetime('now')");
  await avisarAlCliente(env, db, pedidoId, (i, f) =>
    recarga
      ? i === 'en'
        ? {
            titulo: 'Your water is ready',
            cuerpo: `${f.restaurante} filled your jugs. Your courier is bringing them back.`,
          }
        : {
            titulo: 'Tu agua está lista',
            cuerpo: `${f.restaurante} llenó tus botellones. Tu repartidor te los lleva.`,
          }
      : AVISOS.listo(i, f.restaurante),
  );
  await avisarAlRepartidor(env, db, pedidoId, (i, f) => AVISOS.repListo(i, f.restaurante));
}

operacion.post('/restaurante/pedidos/:id/aceptar', async (c) => {
  const rid = await miRestauranteId(c);
  const { minutos } = await leerCuerpo(c, z.object({ minutos: z.number().int().min(5).max(120) }));
  if (esPedidoPrueba(c.req.param('id'))) {
    await avanzarPrueba(base(c), rid, c.req.param('id'), 'aceptar', minutos);
    return c.json({ ok: true });
  }
  await aceptarPedido(c.env, base(c), c.req.param('id'), rid, minutos);
  return c.json({ ok: true });
});

operacion.post('/restaurante/pedidos/:id/listo', async (c) => {
  const rid = await miRestauranteId(c);
  if (esPedidoPrueba(c.req.param('id'))) {
    await avanzarPrueba(base(c), rid, c.req.param('id'), 'listo');
    return c.json({ ok: true });
  }
  await marcarListo(c.env, base(c), c.req.param('id'), rid);
  return c.json({ ok: true });
});

/**
 * Algo agotado: antes de que salga un repartidor, el restaurante marca el plato que no tiene.
 * Al cliente le llega el aviso y decide en su app: quitarlo (se le devuelve esa parte) o cancelar
 * todo. Si no responde en 5 minutos, se quita. Mientras tanto el Manager no cuenta la espera.
 */
operacion.post('/restaurante/pedidos/:id/falta', async (c) => {
  const rid = await miRestauranteId(c);
  const db = base(c);
  const id = c.req.param('id');
  const { platoId, propuestas: idsPropuestos } = await leerCuerpo(
    c,
    z.object({
      platoId: z.string().min(1),
      // C-TIENDAS-REEMPLAZOS: hasta tres reemplazos del propio catálogo, como el escaneo de Instacart.
      propuestas: z.array(z.string().min(1).max(64)).max(3).default([]),
    }),
  );
  const f = await db
    .prepare(
      `SELECT p.*, ${CON_AJUSTE}, r.nombre AS restaurante_nombre, r.tipo_comercio AS tipo_comercio FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.restaurante_id = ? AND p.estado IN ('pagado','aceptado') AND p.repartidor_id IS NULL`,
    )
    .bind(id, rid)
    .first<FilaPedido>();
  if (!f)
    throw new ErrorDatos(
      'Este pedido ya salió o ya cambió de estado: no se puede quitar un plato.',
      undefined,
      409,
    );
  // C-TIENDAS-FALTANTES: en una tienda pueden faltar varios productos (uno detrás de otro, como en
  // Instacart); en un restaurante, uno por pedido. Nunca dos a la vez sin resolver.
  const esTienda = String(f.tipo_comercio ?? 'restaurante') !== 'restaurante';
  if (f.aj_plato && (!esTienda || f.aj_estado === 'pendiente'))
    throw new ErrorDatos('Ya avisaste de un plato en este pedido.', undefined, 409);
  const linea = (
    JSON.parse(String(f.lineas_json)) as {
      platoId: string;
      nombreEs: string;
      nombreEn: string;
      sustitucion?: string;
      reemplazo?: { platoId: string };
    }[]
  ).find((l) => l.platoId === platoId);
  if (!linea) throw new ErrorDatos('Ese plato no está en este pedido.', 'platoId', 404);
  const { devolucion } = await calcularSinPlato(db, f, platoId);
  // Los reemplazos tienen que ser de esta tienda, disponibles y distintos del que falta.
  const propuestas: Propuesta[] = [];
  const noDisponible = () =>
    new ErrorDatos(
      'Ese reemplazo no está disponible en tu tienda. Elige otro producto.',
      'propuestas',
      409,
    );
  for (const pid of [...new Set(idsPropuestos)].filter((x) => x !== platoId)) {
    if (esTienda) {
      // Del catálogo de la tienda, con su precio rebajado y solo si hay hoy.
      const [l] = await lineasDeTienda(c, { id: rid, tipo_comercio: f.tipo_comercio }, [
        { platoId: pid, cantidad: 1 },
      ]).catch(() => {
        throw noDisponible();
      });
      if (!l) throw noDisponible();
      propuestas.push({
        platoId: l.platoId,
        nombreEs: l.nombreEs,
        nombreEn: l.nombreEn,
        precioCentavos: l.precioCentavos,
        imagen: l.imagen ? String(l.imagen) : null,
      });
      continue;
    }
    const pl = await db
      .prepare(
        'SELECT id, nombre_es, nombre_en, precio_centavos, imagen FROM platos WHERE id = ? AND restaurante_id = ? AND disponible = 1',
      )
      .bind(pid, rid)
      .first<{
        id: string;
        nombre_es: string;
        nombre_en: string;
        precio_centavos: number;
        imagen: string | null;
      }>();
    if (!pl) throw noDisponible();
    propuestas.push({
      platoId: pl.id,
      nombreEs: pl.nombre_es,
      nombreEn: pl.nombre_en,
      precioCentavos: Number(pl.precio_centavos),
      imagen: pl.imagen,
    });
  }
  // ETP-4 (C-TIENDAS-REEMPLAZO-ELEGIDO): el reemplazo que eligió el cliente va primero, si hoy
  // está; si tampoco está, se devuelve el dinero (no se cambia por otro que no eligió).
  let elegido = false;
  if (
    esTienda &&
    linea.sustitucion === 'especifico' &&
    linea.reemplazo &&
    linea.reemplazo.platoId !== platoId
  ) {
    const [l] = await lineasDeTienda(c, { id: rid, tipo_comercio: f.tipo_comercio }, [
      { platoId: linea.reemplazo.platoId, cantidad: 1 },
    ]).catch(() => [undefined]);
    if (l) {
      propuestas.unshift({
        platoId: l.platoId,
        nombreEs: l.nombreEs,
        nombreEn: l.nombreEn,
        precioCentavos: l.precioCentavos,
        imagen: l.imagen ? String(l.imagen) : null,
      });
      elegido = true;
    }
  }
  await db
    .prepare(
      `INSERT INTO ajustes_pedido (pedido_id, plato_id, nombre_es, nombre_en, devolucion, propuestas_json) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(pedido_id) DO UPDATE SET plato_id = excluded.plato_id, nombre_es = excluded.nombre_es,
         nombre_en = excluded.nombre_en, devolucion = excluded.devolucion, estado = 'pendiente',
         propuestas_json = excluded.propuestas_json, reemplazo_id = NULL,
         creado_en = datetime('now'), resuelto_en = NULL
       WHERE ajustes_pedido.estado = 'quitado'`,
    )
    .bind(id, platoId, linea.nombreEs, linea.nombreEn, devolucion, JSON.stringify(propuestas))
    .run();
  await anotarEvento(db, id, 'plato_agotado', linea.nombreEs);
  // C-TIENDAS-FALTANTES: el cliente ya dijo en el carrito qué hacer si falta. «Reembolsar» y «uno
  // parecido» (si la tienda lo marca, tampoco tenía uno parecido) se devuelven en el acto; solo
  // «avísame» espera su decisión, como un restaurante.
  // «Uno parecido» con un reemplazo propuesto: va el primero, como el «Best match» de Instacart.
  if (
    esTienda &&
    ((linea.sustitucion === 'similar' && propuestas[0]) ||
      (linea.sustitucion === 'especifico' && elegido))
  ) {
    const r = await aplicarAjuste(
      c.env,
      db,
      id,
      'reemplazar',
      exigir(c, 'restaurante').id,
      propuestas[0]!.platoId,
    );
    return c.json({ ok: true, devolucion: r.devolucion, resuelto: true, cancelado: r.cancelado });
  }
  if (esTienda && (linea.sustitucion ?? 'reembolsar') !== 'contactar') {
    const r = await aplicarAjuste(c.env, db, id, 'quitar', exigir(c, 'restaurante').id);
    return c.json({ ok: true, devolucion: r.devolucion, resuelto: true, cancelado: r.cancelado });
  }
  await avisarAlCliente(c.env, db, id, (i, ff) =>
    AVISOS.faltaPlato(
      i,
      i === 'en' ? linea.nombreEn || linea.nombreEs : linea.nombreEs,
      ff.restaurante,
    ),
  );
  return c.json({ ok: true, devolucion });
});

/** Ajustar el tiempo de preparación después de aceptar, mientras no haya salido un repartidor. */
operacion.patch('/restaurante/pedidos/:id/tiempo', async (c) => {
  const rid = await miRestauranteId(c);
  const { minutos } = await leerCuerpo(c, z.object({ minutos: z.number().int().min(5).max(120) }));
  const r = await base(c)
    .prepare(
      "UPDATE pedidos SET tiempo_prep_min = ? WHERE id = ? AND restaurante_id = ? AND estado = 'aceptado' AND repartidor_id IS NULL",
    )
    .bind(minutos, c.req.param('id'), rid)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos(
      'Ya hay un repartidor en camino: el tiempo no se puede cambiar. Avísale por la app si va a tardar.',
      undefined,
      409,
    );
  await anotarEvento(base(c), c.req.param('id'), 'tiempo_ajustado', `${minutos} min`);
  return c.json({ ok: true });
});

/** Rechazar un pedido pagado: se cancela y se le devuelve TODO el dinero al cliente. */
operacion.post('/restaurante/pedidos/:id/rechazar', async (c) => {
  const rid = await miRestauranteId(c);
  // C-PEDIDO-PRUEBA: rechazar uno de prueba no pasa por Stripe ni avisa a nadie.
  if (esPedidoPrueba(c.req.param('id'))) {
    await avanzarPrueba(base(c), rid, c.req.param('id'), 'rechazar');
    return c.json({ ok: true });
  }
  const ok = await cancelarConReembolso(c.env, base(c), c.req.param('id'), {
    desde: ['pagado', 'aceptado'],
    actorId: rid,
    restauranteId: rid,
  });
  if (!ok) throw new ErrorDatos('Este pedido ya no se puede rechazar.', undefined, 409);
  await anotarEvento(base(c), c.req.param('id'), 'rechazado_por_restaurante');
  // C-AVISOS-COMIDA: el cliente sabe que el restaurante no pudo y qué pasa con su dinero.
  await avisarPasoComida(c.env, base(c), c.req.param('id'), 'cancelado_restaurante');
  // El repartidor que ya iba hacia el local se entera en el momento (C-REPARTIDOR-GRANDES).
  await avisarAlRepartidor(c.env, base(c), c.req.param('id'), (i, f) =>
    AVISOS.repCancelado(i, f.restaurante),
  );
  return c.json({ ok: true });
});

/** Inicio y fin (en hora UTC de la base) del día de hoy en la zona horaria del restaurante. */
export function limitesDelDia(zonaHoraria: string, ahora = new Date()): [string, string] {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(ahora)
    .reduce<Record<string, string>>((m, p) => ({ ...m, [p.type]: p.value }), {});
  const localComoUtc = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour),
    Number(partes.minute),
  );
  const desfase = localComoUtc - Math.floor(ahora.getTime() / 60_000) * 60_000;
  const inicio =
    Date.UTC(Number(partes.year), Number(partes.month) - 1, Number(partes.day)) - desfase;
  const sql = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  return [sql(inicio), sql(inicio + 86_400_000)];
}

/** Resumen del día: pedidos, ventas, regalos, comisión y lo que le toca al restaurante. */
operacion.get('/restaurante/resumen', async (c) => {
  const rid = await miRestauranteId(c);
  const db = base(c);
  const z = await db
    .prepare(
      'SELECT z.zona_horaria, z.moneda FROM restaurantes r JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
    )
    .bind(rid)
    .first<{ zona_horaria: string; moneda: string | null }>();
  const [desde, hasta] = limitesDelDia(z?.zona_horaria ?? 'America/New_York');
  // C-MONEDA-RECORRIDO: solo los pedidos en la moneda del restaurante (nunca se suman monedas).
  const moneda = z?.moneda || 'USD';
  const f = await db
    .prepare(
      `SELECT COUNT(CASE WHEN estado = 'entregado' THEN 1 END) AS entregados,
      COUNT(CASE WHEN estado IN ('pagado','aceptado','listo','en_camino') THEN 1 END) AS en_curso,
      COUNT(CASE WHEN estado = 'cancelado' THEN 1 END) AS cancelados,
      COALESCE(SUM(CASE WHEN estado = 'entregado' THEN subtotal END), 0) AS ventas,
      COALESCE(SUM(CASE WHEN estado = 'entregado' THEN regalo END), 0) AS regalos,
      COALESCE(SUM(CASE WHEN estado = 'entregado' THEN comision END), 0) AS comision,
      COALESCE(SUM(CASE WHEN estado = 'entregado' THEN pago_restaurante END), 0) AS neto
      FROM pedidos WHERE restaurante_id = ? AND pagado_en >= ? AND pagado_en < ? AND moneda = ?`,
    )
    .bind(rid, desde, hasta, moneda)
    .first<Record<string, number>>();
  // Los últimos 30 días y el plan: con eso el panel compara lo que le queda con Divoox y con
  // otras apps (calculadora de «Beneficios», C-COMPARA-REST).
  const mes = await db
    .prepare(
      `SELECT COALESCE(SUM(p.subtotal), 0) AS ventas, COALESCE(SUM(p.regalo), 0) AS regalos,
      COUNT(p.id) AS pedidos, r.plan AS plan
      FROM restaurantes r LEFT JOIN pedidos p ON p.restaurante_id = r.id AND p.estado = 'entregado'
      AND p.pagado_en >= datetime('now','-30 days') AND p.moneda = ? WHERE r.id = ?`,
    )
    .bind(moneda, rid)
    .first<{ ventas: number; regalos: number; pedidos: number; plan: string }>();
  // C-COMISION-10-13: la comisión que rige hoy, su etapa y cuándo pasa al 13 % (los 3 puntos de más
  // van a publicidad). El panel lo explica con esas palabras.
  const comision = await comisionDelComercio(db, rid);
  return c.json({
    moneda,
    plan: mes?.plan ?? 'inicial',
    comision: { pb: comision.pb, etapa: comision.etapa, cambiaEn: comision.cambiaEn },
    mes: {
      ventas: Number(mes?.ventas ?? 0),
      regalos: Number(mes?.regalos ?? 0),
      pedidos: Number(mes?.pedidos ?? 0),
    },
    resumen: {
      entregados: Number(f?.entregados ?? 0),
      enCurso: Number(f?.en_curso ?? 0),
      cancelados: Number(f?.cancelados ?? 0),
      ventas: Number(f?.ventas ?? 0),
      regalos: Number(f?.regalos ?? 0),
      comision: Number(f?.comision ?? 0),
      neto: Number(f?.neto ?? 0),
    },
  });
});

/**
 * Tablero del restaurante: 7 y 30 días, platos más vendidos, tiempo real de cocina y su
 * calificación. Todo de sus propios pedidos. Candado C-TABLERO-REST.
 */
operacion.get('/restaurante/tablero', async (c) => {
  const rid = await miRestauranteId(c);
  const db = base(c);
  // C-MONEDA-RECORRIDO: las cifras en la moneda del restaurante, sin mezclar otras.
  const moneda =
    (
      await db
        .prepare(
          'SELECT z.moneda FROM restaurantes r JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
        )
        .bind(rid)
        .first<{ moneda: string | null }>()
    )?.moneda || 'USD';
  const periodo = async (dias: number) => {
    const f = await db
      .prepare(
        `SELECT COUNT(*) AS pedidos, COALESCE(SUM(subtotal), 0) AS ventas, COALESCE(SUM(pago_restaurante), 0) AS neto
         FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado' AND pagado_en >= datetime('now', ?) AND moneda = ?`,
      )
      .bind(rid, `-${dias} days`, moneda)
      .first<{ pedidos: number; ventas: number; neto: number }>();
    const pedidos = Number(f?.pedidos ?? 0);
    const ventas = Number(f?.ventas ?? 0);
    return {
      pedidos,
      ventas,
      neto: Number(f?.neto ?? 0),
      ticketPromedio: pedidos ? Math.round(ventas / pedidos) : 0,
    };
  };
  const { results: filas } = await db
    .prepare(
      "SELECT lineas_json FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado' AND pagado_en >= datetime('now','-30 days')",
    )
    .bind(rid)
    .all<{ lineas_json: string }>();
  const cuenta = new Map<string, { nombreEs: string; nombreEn: string; cantidad: number }>();
  for (const f of filas)
    for (const l of JSON.parse(f.lineas_json) as {
      platoId: string;
      nombreEs: string;
      nombreEn: string;
      cantidad: number;
    }[]) {
      const x = cuenta.get(l.platoId) ?? {
        nombreEs: l.nombreEs,
        nombreEn: l.nombreEn,
        cantidad: 0,
      };
      x.cantidad += l.cantidad;
      cuenta.set(l.platoId, x);
    }
  const tiempos = await db
    .prepare(
      `SELECT AVG((julianday(listo_en) - julianday(aceptado_en)) * 1440) AS cocina,
       AVG(tiempo_prep_min) AS prometido
       FROM pedidos WHERE restaurante_id = ? AND listo_en IS NOT NULL AND aceptado_en IS NOT NULL
       AND pagado_en >= datetime('now','-30 days')`,
    )
    .bind(rid)
    .first<{ cocina: number | null; prometido: number | null }>();
  const cal = await db
    .prepare(
      `SELECT AVG(c.estrellas_restaurante) AS promedio, COUNT(c.estrellas_restaurante) AS n
       FROM calificaciones c JOIN pedidos p ON p.id = c.pedido_id WHERE p.restaurante_id = ?`,
    )
    .bind(rid)
    .first<{ promedio: number | null; n: number }>();
  const ahora = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ? AND estado IN ('pagado','aceptado','listo')",
    )
    .bind(rid)
    .first<{ n: number }>();
  // C-RENDIMIENTO-REST: por hora y día (hora del restaurante), clientes nuevos y que repiten, cancelados.
  const zona =
    (
      await db
        .prepare(
          'SELECT z.zona_horaria FROM restaurantes r JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
        )
        .bind(rid)
        .first<{ zona_horaria: string | null }>()
    )?.zona_horaria || 'America/New_York';
  const { results: entregados } = await db
    .prepare(
      `SELECT pagado_en, subtotal, cliente_id FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado'
        AND pagado_en >= datetime('now','-30 days') AND moneda = ? LIMIT 5000`,
    )
    .bind(rid, moneda)
    .all<{ pagado_en: string; subtotal: number; cliente_id: string }>();
  const { results: previos } = await db
    .prepare(
      `SELECT DISTINCT cliente_id FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado'
        AND pagado_en < datetime('now','-30 days')`,
    )
    .bind(rid)
    .all<{ cliente_id: string }>();
  const rendimiento = rendimientoRestaurante(
    entregados.map((f) => ({
      pagadoEn: f.pagado_en,
      subtotal: Number(f.subtotal),
      clienteId: f.cliente_id,
    })),
    zona,
    new Set(previos.map((f) => f.cliente_id)),
  );
  const cancelados = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ? AND estado = 'cancelado'
        AND cancelado_en >= datetime('now','-30 days')`,
    )
    .bind(rid)
    .first<{ n: number }>();
  // C-PRECISION-PEDIDOS (29 oct 2026), como la «precisión de pedidos» de DoorDash Merchant: pedidos
  // del mes con una queja de plato faltante, equivocado o dañado, y lo devuelto a los clientes.
  const problemas = await db
    .prepare(
      `SELECT COUNT(DISTINCT t.pedido_id) AS n FROM tickets t JOIN pedidos p ON p.id = t.pedido_id
        WHERE p.restaurante_id = ? AND t.tipo = 'queja' AND t.creado_en >= datetime('now','-30 days')
          AND json_extract(t.datos_json, '$.motivo') IN ('articulo_faltante','pedido_incorrecto','frio_o_danado')`,
    )
    .bind(rid)
    .first<{ n: number }>();
  const devuelto = await db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(d.monto), 0) AS monto FROM devoluciones d JOIN pedidos p ON p.id = d.pedido_id
        WHERE p.restaurante_id = ? AND p.moneda = ? AND d.creado_en >= datetime('now','-30 days')`,
    )
    .bind(rid, moneda)
    .first<{ n: number; monto: number }>();
  const conProblemas = Number(problemas?.n ?? 0);
  return c.json({
    tablero: {
      moneda,
      zonaHoraria: zona,
      ...rendimiento,
      canceladosMes: Number(cancelados?.n ?? 0),
      pedidosConProblemasMes: conProblemas,
      precisionPct: entregados.length
        ? Math.round(
            ((entregados.length - Math.min(conProblemas, entregados.length)) / entregados.length) *
              1000,
          ) / 10
        : null,
      reembolsosMes: { cantidad: Number(devuelto?.n ?? 0), monto: Number(devuelto?.monto ?? 0) },
      semana: await periodo(7),
      mes: await periodo(30),
      topPlatos: [...cuenta.values()].sort((a, b) => b.cantidad - a.cantidad).slice(0, 5),
      minutosCocina: tiempos?.cocina == null ? null : Math.round(tiempos.cocina),
      minutosPrometidos: tiempos?.prometido == null ? null : Math.round(tiempos.prometido),
      calificacion: cal?.promedio == null ? null : Math.round(cal.promedio * 10) / 10,
      calificaciones: Number(cal?.n ?? 0),
      pedidosAhora: Number(ahora?.n ?? 0),
    },
  });
});

// ======================= Repartidor =======================

export async function miFicha(c: Ctx) {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  // C-MENOS-LLAMADAS: la ficha y el país de su zona, en una sola llamada. Las dos altas (la fila y el ID
  // de su país) solo corren si de verdad falta algo; antes corrían en cada pregunta sin escribir nada.
  const [filas, zonas] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT * FROM repartidores WHERE usuario_id = ?').bind(u.id),
    db
      .prepare(
        `SELECT z.pais FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
           JOIN zonas z ON z.id = ${ZONA_REAL_SQL} WHERE u.id = ?`,
      )
      .bind(u.id),
  ]);
  const ya = filas?.results[0];
  const pais = zonas?.results[0]?.pais;
  const codigo = ya?.codigo == null ? null : String(ya.codigo);
  if (
    ya &&
    (pais == null || (codigo && codigo.slice(0, 2).toUpperCase() === String(pais).toUpperCase()))
  )
    return { u, db, ficha: ya };
  await db.prepare(ALTA_REPARTIDOR).bind(u.id).run();
  // Cada repartidor tiene su ID de su país y ciudad reales (VE-ELV-000003) en cuanto se sabe su ciudad.
  await asegurarCodigoRepartidor(db, u.id);
  const f = await db
    .prepare('SELECT * FROM repartidores WHERE usuario_id = ?')
    .bind(u.id)
    .first<Record<string, unknown>>();
  return { u, db, ficha: f as Record<string, unknown> };
}

async function entregaActiva(db: D1Database, repartidorId: string) {
  return db
    .prepare(
      `SELECT p.*, ${CON_EVIDENCIAS}, ${CON_HITOS}, ${CON_EXCEPCION}, ${CON_BONO}, r.nombre AS restaurante_nombre, r.direccion AS restaurante_direccion, r.lat AS rest_lat, r.lng AS rest_lng, r.telefono AS restaurante_telefono, r.tipo_comercio AS restaurante_tipo
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.repartidor_id = ? AND p.estado IN ('aceptado','listo','en_camino')
      ORDER BY (SELECT MIN(o.rowid) FROM ofertas o WHERE o.pedido_id = p.id AND o.repartidor_id = p.repartidor_id), p.creado_en, p.id LIMIT 1`,
    )
    .bind(repartidorId)
    .first<FilaPedido>();
}

/** Los demás pedidos del mismo grupo que lleva este repartidor (agrupados), ya con sus datos. */
async function agrupadosDe(db: D1Database, repartidorId: string, activo: FilaPedido | null) {
  if (!activo?.grupo_id) return [];
  const { results } = await db
    .prepare(
      `SELECT p.*, ${CON_EVIDENCIAS}, ${CON_HITOS}, ${CON_EXCEPCION}, ${CON_BONO}, r.nombre AS restaurante_nombre, r.direccion AS restaurante_direccion, r.lat AS rest_lat, r.lng AS rest_lng, r.telefono AS restaurante_telefono, r.tipo_comercio AS restaurante_tipo
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id JOIN grupos_pedido g ON g.pedido_id = p.id
      WHERE p.repartidor_id = ? AND g.grupo_id = ? AND p.id != ? AND p.estado IN ('aceptado','listo','en_camino') ORDER BY p.creado_en`,
    )
    .bind(repartidorId, String(activo.grupo_id), String(activo.id))
    .all<FilaPedido>();
  return results.map(conDatosRestaurante);
}

/**
 * La versión de los términos que le falta aceptar (null si ya la aceptó). Igual para todas las cuentas:
 * la de revisión de las tiendas también los acepta (C-REVISOR-SIN-TRATO-ESPECIAL).
 */
async function terminosPorAceptar(db: D1Database, usuarioId: string): Promise<string | null> {
  const ya = await db
    .prepare('SELECT 1 FROM terminos_aceptados WHERE usuario_id = ? AND version = ?')
    .bind(usuarioId, VERSION_TERMINOS)
    .first();
  return ya ? null : VERSION_TERMINOS;
}

operacion.post('/repartidor/terminos', async (c) => {
  const { u, db } = await miFicha(c);
  const { version } = await leerCuerpo(c, z.object({ version: z.string().trim().min(1).max(20) }));
  if (version !== VERSION_TERMINOS)
    throw new ErrorDatos(
      'Esa no es la versión vigente de los términos. Vuelve a abrir la app.',
      undefined,
      409,
    );
  await db
    .prepare('INSERT OR IGNORE INTO terminos_aceptados (usuario_id, version) VALUES (?, ?)')
    .bind(u.id, version)
    .run();
  return c.json({ ok: true });
});

operacion.post('/repartidor/telefono/codigo', async (c) => {
  const { u, db } = await miFicha(c);
  const r = await mandarCodigo(
    c.env,
    db,
    u.id,
    u.idioma === 'en' ? 'en' : 'es',
    c.req.header('cf-connecting-ip') ?? null,
  );
  return c.json({ ok: true, ...r });
});

operacion.post('/repartidor/telefono/verificar', async (c) => {
  const { u, db } = await miFicha(c);
  const { codigo } = await leerCuerpo(
    c,
    z.object({
      codigo: z
        .string()
        .trim()
        .regex(/^\d{6}$/),
    }),
  );
  // C-CELULAR-REINTENTO: el reintento de una respuesta perdida es un sí, no «venció».
  if (await celularYaConfirmado(db, u.id)) return c.json({ ok: true, yaConfirmado: true });
  await comprobarCodigo(db, u.id, codigo);
  return c.json({ ok: true });
});

operacion.put('/repartidor/modo-pago', async (c) => {
  const { u, db } = await miFicha(c);
  const { modo } = await leerCuerpo(c, z.object({ modo: z.enum(['oferta', 'tiempo']) }));
  if (modo === 'tiempo' && (await leerPorTiempo(db)).centavosHora <= 0)
    throw new ErrorDatos('Ganar por tiempo todavía no está disponible en tu zona.', 'modo', 409);
  await db
    .prepare('UPDATE repartidores SET modo_pago = ? WHERE usuario_id = ?')
    .bind(modo, u.id)
    .run();
  return c.json({ modo });
});

/** C-CORREO-CUPO: quién gasta el cupo de correo del día (por tipo), lo aplazado y lo omitido. */
operacion.get('/admin/correo/cuentas', async (c) => {
  exigir(c, 'admin');
  const dia = c.req.query('dia');
  return c.json(
    await cuentasCorreoDia(base(c), dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : undefined),
  );
});

/**
 * C-CORREO-REENVIAR-PERDIDOS: cuántos correos indispensables se perdieron por el cupo y todavía sirven
 * (confirmaciones de cuentas sin confirmar y avisos de cuenta de cobro), y el botón que los reenvía una
 * vez cada uno. El reloj también los reenvía solo cuando el cupo del día se reinicia.
 */
operacion.get('/admin/correo/perdidos', async (c) => {
  exigir(c, 'admin');
  return c.json(await contarPerdidos(base(c)));
});

operacion.post('/admin/correo/perdidos/reenviar', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const r = await reenviarPerdidos(c.env, db);
  return c.json({ ...r, ...(await contarPerdidos(db)) });
});

operacion.get('/admin/ganar-por-tiempo', async (c) => {
  exigir(c, 'admin');
  return c.json(await leerPorTiempo(base(c)));
});

operacion.put('/admin/ganar-por-tiempo', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      centavosHora: z.number().int().min(0).max(10_000),
      centavosMilla: z.number().int().min(0).max(500),
    }),
  );
  await base(c)
    .prepare(
      "INSERT INTO config (clave, valor) VALUES ('ganar_por_tiempo', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
    )
    .bind(JSON.stringify(d))
    .run();
  return c.json(d);
});

operacion.get('/repartidor/estado', async (c) => {
  const { u, db: suelta, ficha } = await miFicha(c);
  // C-MENOS-LLAMADAS: lo que no depende de otra cosa se pide a la vez y sale en un solo lote
  // (`agrupador.ts`, solo lecturas). Los hitos van con la base suelta: guardan su memoria de un minuto.
  const db = agrupador(suelta);
  const [
    bloqueFlex,
    activo,
    selfiePendiente,
    terminos,
    lidera,
    porTiempo,
    reputacion,
    enOperacion,
    telefono,
    desconexion,
  ] = await Promise.all([
    bloqueFlexDe(db, u.id),
    entregaActiva(db, u.id),
    // C-SIN-FOTO-AL-CONECTAR: con la palanca apagada (lo normal) ninguna foto pendiente se muestra.
    fotoAlConectarEncendida(db, u.id).then((si) =>
      si
        ? db
            .prepare(
              `SELECT clave FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL${sqlFotoQueFrena(si)}`,
            )
            .bind(u.id)
            .first<{ clave: string }>()
        : null,
    ),
    terminosPorAceptar(db, u.id),
    db
      .prepare('SELECT 1 AS si FROM equipos WHERE lider_id = ? AND activo = 1 LIMIT 1')
      .bind(u.id)
      .first(),
    leerPorTiempo(db),
    reputacionVisible({ ...c.env, ENTORNO_RELOJ: entornoDe(c.req.url) }, db, u.id),
    db
      .prepare("SELECT tipo FROM conductor_ocupacion WHERE conductor_id = ? AND tipo = 'operacion'")
      .bind(u.id)
      .first<{ tipo: 'operacion' }>(),
    telefonoPorVerificar(c.env, db, u.id),
    Number(ficha.conectado) === 1 ? null : desconexionAjena(db, u.id),
  ]);
  // Días sin conectarse (desde su última ubicación), solo si son DIAS_PARA_VERIFICAR_AL_VOLVER o más.
  const ultima = ficha.ubicacion_en ? Date.parse(`${String(ficha.ubicacion_en)}Z`) : NaN;
  const dias = Number.isFinite(ultima) ? Math.floor((Date.now() - ultima) / 86_400_000) : 0;
  const pagoActivo = activo
    ? ((await pagosComidaDe(db, [String(activo.id)])).get(String(activo.id)) ?? null)
    : null;
  // C-PAGO-DIVIDIDO: sin lo que cubre el Saldo Divoox del cliente (Divoox se lo paga al conciliar).
  const enManoActivo = activo
    ? Math.max(
        0,
        Number(activo.total) -
          Number(activo.propina ?? 0) -
          Number(pagoActivo?.monto ?? 0) -
          Number(activo.saldo_divoox ?? 0),
      )
    : 0;
  const enManoCobroActivo =
    activo &&
    (activo.metodo_pago === 'efectivo' || activo.metodo_pago === 'transferencia_repartidor')
      ? await enManoDePedido(db, activo, enManoActivo)
      : null;
  return c.json({
    terminosPorAceptar: terminos,
    vuelveTrasDias:
      Number(ficha.conectado) !== 1 && dias >= DIAS_PARA_VERIFICAR_AL_VOLVER ? dias : null,
    selfieControlPendiente: Boolean(selfiePendiente),
    // C-TELEFONO-VUELTA: los últimos 4 del teléfono que hay que confirmar por SMS (o null).
    telefonoPorVerificar: telefono,
    // C-PRUEBA-DE-VIDA: ya mandó la de frente y falta la de giro (sobrevive a cerrar la app).
    selfieControlFalta: selfiePendiente ? (selfiePendiente.clave ? 'giro' : 'frente') : null,
    conectado: Number(ficha.conectado) === 1,
    // C-CONEXION-CON-PERMISOS: el interruptor de la puerta de permisos de Driver (Android).
    exigirPermisos: EXIGIR_PERMISOS_AL_CONECTAR,
    // C-SENAL-NO-DESCONECTA: si lo desconectó el sistema, el motivo real (Driver lo dice grande, con
    // el botón para volver). Conectado no se lee nada.
    desconexion,
    // C-MI-EQUIPO-A-LA-VISTA (2 dic 2026, Rubén y Elensi no encontraban su equipo): si es Gerente (lidera
    // un equipo activo), Driver le pone «Mi equipo» arriba en Cuenta y una tarjeta en Inicio. Solo lee.
    lideraEquipo: Boolean(lidera),
    // C-GANAR-POR-TIEMPO: si está encendido, el repartidor elige cómo cobrar.
    ganarPorTiempo: (() => {
      const t = porTiempo;
      return {
        activo: t.centavosHora > 0,
        centavosHora: t.centavosHora,
        centavosMilla: t.centavosMilla,
        modo:
          (ficha.modo_pago as string | null) === 'tiempo' && t.centavosHora > 0
            ? 'tiempo'
            : 'oferta',
      };
    })(),
    // C-UNIDAD-ELEGIDA: la zona dice el país (millas o kilómetros si el repartidor no eligió).
    zonaId: (ficha.zona_id as string | null) ?? null,
    pausado: Number(ficha.pausado ?? 0) === 1,
    tipo: ficha.tipo,
    puntos: Number(ficha.puntos),
    // C-PUNTOS-POR-COMISION: el nivel por puntos y el premio del siguiente hito (tabla de configuración).
    nivel: nivelDe(Number(ficha.puntos), await hitosConfig(suelta)),
    // C-REWARDS-PILOTO: el nivel de reputación, solo si Rewards está activo para este repartidor.
    reputacion: reputacion ?? undefined,
    // C-REVISOR-SIN-TRATO-ESPECIAL: sin entrega real, null para todos (ya no hay entrega de práctica).
    activo: activo
      ? {
          ...conDatosRestaurante(activo),
          esperaAusenteMin: minutosEsperaAusente(c.env),
          // C-CUPON-DIVOOX: parte del pedido la pagó Divoox con un regalo (el total ya lo descuenta):
          // la app dice «Divoox te paga Y» y se le acredita al conciliar.
          regaloDivoox: (await regaloDeOperacion(db, String(activo.id)))?.monto ?? 0,
          // C-COMIDA-VENEZUELA: lo que cobra en mano (sin propina), en bolívares de referencia.
          // C-COMIDA-PAGO-RESTAURANTE: con pago directo al restaurante, solo el envío.
          referenciaCobro:
            activo.moneda === 'USD' &&
            (activo.metodo_pago === 'efectivo' || activo.metodo_pago === 'transferencia_repartidor')
              ? await referenciaDePedido(db, activo, enManoActivo)
              : null,
          // C-BS-EN-MANO: lo mismo con «sinTasa» (la pantalla lo dice), igual al que ve el cliente.
          enManoCobro: enManoCobroActivo,
          // C-PAGO-DIVIDIDO: lo que cubre el saldo (Divoox te lo paga) y cada parte en mano, con lo que
          // ya confirmó del Pago Móvil (el efectivo se confirma con «cobré»).
          saldoDivoox: Number(activo.saldo_divoox ?? 0),
          // Dividido: si ya confirmó el Pago Móvil (después va el efectivo). Solo se lee si divide.
          pagoMovilEstado:
            activo.pago_movil_parte == null
              ? null
              : ((
                  await db
                    .prepare('SELECT estado FROM pedidos_pago_movil WHERE pedido_id = ?')
                    .bind(String(activo.id))
                    .first<{ estado: string }>()
                )?.estado ?? null),
          partesCobro: partesConMonto(
            enManoCobroActivo,
            partesEnMano({
              enMano: enManoActivo,
              metodo: String(activo.metodo_pago ?? 'tarjeta'),
              pagoMovilParte:
                activo.pago_movil_parte == null ? null : Number(activo.pago_movil_parte),
            }),
          ),
          // «Espera: el cliente está pagando» o «ya puedes ir al restaurante».
          pagoComida: pagoActivo ? vistaPagoComida(pagoActivo, 'conductor') : null,
          // C-AGUA-RECARGA: las paradas de la recarga (sin el código: lo dicta el cliente).
          recarga: await recargaDe(db, String(activo.id)).then((r) =>
            r ? vistaRecarga(r, 'repartidor') : null,
          ),
        }
      : null,
    agrupados: await agrupadosDe(db, u.id, activo),
    // C-OCUPADO-VISIBLE (BRF-1): si una ruta Flex o un viaje lo ocupa, no le llegan pedidos de
    // comida (C-FLEX-OCUPACION); la app lo dice en vez de «Buscando pedidos cerca de ti…».
    // C-FLEX-EXCLUSIVO: el bloque de Flex en curso; la app cambia entera al modo bloque.
    bloqueFlex,
    ocupadoEn: bloqueFlex ? 'ruta_flex' : (enOperacion?.tipo ?? null),
  });
});

export const MENSAJE_APP_PRUEBAS_VIEJA =
  'Esta app de pruebas es una versión vieja: guardamos la foto, pero la entrega se cierra deslizando. Instala la app de pruebas nueva desde la página de progreso.';

export const MENSAJE_EN_BLOQUE_FLEX =
  'Estás haciendo un bloque de Flex. Todo lo demás está desconectado hasta que termines el bloque.';

/** C-FLEX-EXCLUSIVO: el bloque de Flex que ocupa al conductor ahora mismo (o null). */
export async function bloqueFlexDe(db: D1Database, conductorId: string) {
  const r = await db
    .prepare(
      `SELECT r.id, r.nombre, r.estado, r.bloque_desde, r.bloque_hasta, e.nombre AS empresa
         FROM conductor_ocupacion c JOIN rutas_flex r ON r.id = c.ruta_id
         LEFT JOIN empresas e ON e.id = r.empresa_id
        WHERE c.conductor_id = ? AND c.tipo = 'ruta_flex'`,
    )
    .bind(conductorId)
    .first<{
      id: string;
      nombre: string;
      estado: string;
      bloque_desde: string | null;
      bloque_hasta: string | null;
      empresa: string | null;
    }>();
  return r
    ? {
        rutaId: r.id,
        nombre: r.nombre,
        estado: r.estado,
        empresa: r.empresa ?? '',
        bloqueDesde: r.bloque_desde,
        bloqueHasta: r.bloque_hasta,
      }
    : null;
}

const TEXTO_PAPEL = new Map<FaltaPapel, string>([
  [
    'licencia',
    'Para repartir en carro o moto, escribe tu licencia y su vencimiento en «Mis datos y vehículo».',
  ],
  [
    'licencia_vencida',
    'Tu licencia está vencida. Actualízala en «Mis datos y vehículo» para conectarte.',
  ],
  [
    'seguro',
    'Para repartir en carro o moto, escribe tu seguro y su vencimiento en «Mis datos y vehículo».',
  ],
  [
    'seguro_vencido',
    'Tu seguro está vencido. Actualízalo en «Mis datos y vehículo» para conectarte.',
  ],
]);

operacion.post('/repartidor/conectar', async (c) => {
  const { u, db, ficha } = await miFicha(c);
  const d = await leerCuerpo(
    c,
    z.object({
      conectado: z.boolean(),
      edadMs: z.number().int().nonnegative().optional(),
      lat: z.number().nullable().default(null),
      lng: z.number().nullable().default(null),
    }),
  );
  // C-CONECTAR-TODO: ¿venía desconectado? Solo una conexión NUEVA lo pone en todo (abajo).
  const veniaConectado = Number(ficha.conectado) === 1;
  // C-SERVICIOS-CONECTADOS: el encendido general (app vieja) conecta todos los servicios aprobados
  // si ninguno quedó encendido; si el repartidor ya eligió los suyos, se respetan.
  // Solo después de pasar todas las puertas: si una frena, no se escribe nada.
  // C-FOTO-CARA-A-LA-VISTA: un «no» al conectarse deja su hito (una vez por motivo y cuenta).
  const r = await conectarRepartidor(c, u, db, d).catch(async (e: unknown) => {
    if (!d.conectado) throw e;
    // C-CONEXION-INTENTOS: cada «no» queda con su motivo y su hora (el hito es solo la primera vez).
    await anotarIntentoRechazado(db, u.id, e, origenDePeticion(c.req));
    throw await anotarRechazoConectar(db, u.id, e, origenDePeticion(c.req));
  });
  // C-CONECTAR-TODO (Richard, 17 dic 2026): al conectarse, el conductor queda en TODOS los servicios
  // para los que está habilitado (lo que apagó a mano en la conexión anterior no cuenta). Es solo
  // servidor: sirve con las Driver ya instaladas. Si ya estaba conectado (un reintento de la app),
  // se respeta lo que apagó a mano; solo si no quedó ninguno encendido se enciende todo.
  if (d.conectado) await conectarEnTodo(c, db, u.id, !veniaConectado);
  // 0.5b-2: si lo llamamos a conectarse hace poco, cuenta como que respondió al aviso.
  if (d.conectado)
    await (
      await import('../llamadoConectarse')
    )
      .anotarConexionPorLlamado(db, u.id)
      .catch((e: unknown) => console.error('llamado: conexión por el aviso', String(e)));
  // C-REGALO-CONDUCTOR-TOPE-VENCE: pasó todas las puertas, así que puede trabajar. Si todavía no tiene
  // el regalo de arranque de su ciudad (porque el tope del día estaba lleno cuando lo aprobaron), se
  // le da ahora; y si el suyo ya venció sin usarse, se retira. Las dos son una vez en la vida.
  if (d.conectado) {
    await darRegaloConductorNuevo(db, u.id, c.env).catch((e: unknown) =>
      console.error('saldo: regalo de arranque al conectarse', e),
    );
    await vencerRegaloConductor(db, u.id).catch((e: unknown) =>
      console.error('saldo: vencimiento del regalo de arranque', e),
    );
  }
  // C-SERVICIO-SIN-OFERTA: si lo único que puede hacer es Comida y su zona no tiene restaurantes, se
  // le dice la verdad en la respuesta (Driver 0.1.69 muestra `avisoComida` al conectarse) y su panel
  // no lo muestra «esperando pedidos» de Comida.
  if (d.conectado && !(await hayRestaurantesDelConductor(db, u.id))) {
    const ofrece = (
      await estadoDelConductor(db, u.id, false, Number.MAX_SAFE_INTEGER)
    ).servicios.filter(
      (s) =>
        (SERVICIOS_AL_MOMENTO as readonly string[]).includes(s.servicioId) &&
        s.estadoServicio === 'disponible' &&
        s.puedeActivar,
    );
    if (ofrece.length && ofrece.every((s) => s.servicioId === 'comida'))
      return c.json(conAvisoInstalador({ ...r, avisoComida: MENSAJE_SIN_RESTAURANTES }));
  }
  return c.json(conAvisoInstalador(r));

  /**
   * C-INSTALADOR-VIEJO (paso 1): el instalador directo viejo pinta `avisoComida` al conectarse; ahí
   * va el pedido de actualizar desde Google Play (primero), sin frenar la conexión.
   */
  function conAvisoInstalador<T extends { avisoComida?: string }>(x: T): T {
    if (!d.conectado) return x;
    const aviso = avisoInstaladorViejo((n) => c.req.header(n));
    if (!aviso) return x;
    return { ...x, avisoComida: [aviso, x.avisoComida].filter(Boolean).join('\n\n') };
  }
});

/**
 * C-CONECTAR-TODO: la conexión nueva entra a todos los servicios activables de su zona. No frena la
 * conexión si falla (ya pasó todas las puertas): lo peor es que quede como antes, en los suyos.
 */
export async function conectarEnTodo(c: Ctx, db: D1Database, conductorId: string, nueva: boolean) {
  try {
    // Envíos no pide otra aprobación: con el vehículo aprobado y sus papeles en regla se habilita solo.
    if (nueva) await habilitarConElVehiculo(db, conductorId);
    await encenderTodosAlConectar(
      db,
      conductorId,
      versionDeApp(c.req.header('x-tumbite-app'), 'driver'),
      await hayRestaurantesDelConductor(db, conductorId),
      nueva,
    );
  } catch (e) {
    console.error('conectar todo: no se pudieron encender todos los servicios', conductorId, e);
  }
}

/**
 * El encendido general del repartidor con todas sus comprobaciones (Flex, KYC, papeles, términos,
 * teléfono, foto de control, cobertura). Lo usan el encendido general y el de cada servicio
 * (C-SERVICIOS-CONECTADOS), para que conectar un servicio pase por las mismas puertas.
 */
export async function conectarRepartidor(
  c: Ctx,
  u: { id: string; correo: string },
  db: D1Database,
  d: { conectado: boolean; lat: number | null; lng: number | null; edadMs?: number },
) {
  // La desconexión nunca aporta una muestra GPS. Compatibilidad con versiones sin edad.
  if (!d.conectado) d = { ...d, lat: null, lng: null };
  if (d.conectado && (d.edadMs ?? 0) > LECTURA_VIEJA_MS)
    throw new ErrorDatos('Actualiza tu ubicación para conectarte.', 'ubicacion', 409);
  // C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): una Driver por debajo de la mínima de Configuración no
  // se conecta (desconectarse sí, siempre). Lo que ya lleva en curso no se toca.
  // C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): solo en la puerta. Ya conectado o con trabajo, una
  // mínima de rutina no le responde 426 (reintentar o encender otro servicio); la crítica, sí.
  if (
    d.conectado &&
    (await debeActualizarParaConectarse(db, c.env, c.req.header('x-tumbite-app'), u.id))
  )
    throw new ErrorDatos(
      mensajeAppVieja(plataformaDeCabeceraApp(c.req.header('x-tumbite-app'))),
      'version',
      426,
      'actualizar_app',
    );
  // C-FLEX-EXCLUSIVO (Richard, 16 nov 2026): durante un bloque de Flex no se conecta nada más. La
  // base también lo rechaza (repartidores_no_conecta_en_bloque_flex); aquí se dice en palabras.
  if (d.conectado && (await bloqueFlexDe(db, u.id)))
    throw new ErrorDatos(MENSAJE_EN_BLOQUE_FLEX, 'bloque_flex', 409);
  // C-PLAZO-PAPELES (Richard, 19 nov 2026): la cuenta nueva de un país con plazo nace con él, y
  // dentro del plazo se conecta con lo mínimo que su país pide para empezar.
  // C-PAIS-DE-LA-CUENTA (21 nov 2026): primero su ciudad real (la de su ubicación, si todavía no
  // tenía), y con ella su ID y su plazo. Antes el plazo se decidía con Miami y no se abría.
  if (d.conectado && d.lat != null && d.lng != null)
    await fijarZonaPorUbicacion(db, u.id, d.lat, d.lng);
  if (d.conectado) await alSaberseLaCiudad(c.env, db, u.id);
  // C-REGISTRO-TODO-EL-PAIS (25 nov 2026): quien espera su ciudad (dijo dónde vive y ahí todavía no
  // hay zona) no se conecta: sin ciudad abierta no hay viajes. Se le dice eso, no un error raro.
  if (d.conectado) {
    const espera = await db
      .prepare(
        `SELECT 1 FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
          WHERE u.id = ? AND u.lugar_id IS NOT NULL AND ${ZONA_REAL_SQL} IS NULL`,
      )
      .bind(u.id)
      .first();
    if (espera)
      throw new ErrorDatos(MENSAJE_EN_ESPERA_CIUDAD, 'ciudad', 409, CODIGO_EN_ESPERA_CIUDAD);
  }
  const gracia = d.conectado ? await graciaDe(db, u.id) : null;
  if (
    gracia?.activa &&
    gracia.politica.paraEmpezar.includes('cara') &&
    !(await db
      .prepare('SELECT 1 FROM kyc WHERE usuario_id = ? AND selfie IS NOT NULL')
      .bind(u.id)
      .first())
  )
    throw new ErrorDatos(
      'Tómate la foto de tu cara antes de conectarte. Así te reconoce el pasajero.',
      'cara',
      403,
    );
  // C-CEDULA-PARA-EMPEZAR: la cuenta nueva (plazo desde la fecha de corte de su país) sube su
  // documento de identidad antes de conectarse. Basta subido: aprobarlo sigue su curso.
  if (
    gracia?.documentoExigido &&
    !(await db
      .prepare('SELECT 1 FROM kyc WHERE usuario_id = ? AND doc_frente IS NOT NULL')
      .bind(u.id)
      .first())
  )
    throw new ErrorDatos(
      'Sube la foto de tu documento de identidad antes de conectarte. Con ella confirmamos que eres tú.',
      'documento',
      403,
    );
  // C-FOTO-VEHICULO-PARA-EMPEZAR: sin la foto del frente de su vehículo (la que ve el cliente) no se
  // conecta, salvo quien ya trabajaba antes de la fecha de corte (a ese se le pide con aviso).
  if (gracia?.activa && gracia.politica.fotoVehiculoDesde) {
    const va = await db
      .prepare(
        'SELECT v.id, v.tipo FROM repartidores d JOIN vehiculos v ON v.id = d.vehiculo_activo_id WHERE d.usuario_id = ?',
      )
      .bind(u.id)
      .first<{ id: string; tipo: string }>();
    if ((await fotoVehiculoDe(db, u.id, gracia, va)).frena)
      throw new ErrorDatos(
        'Sube la foto de tu vehículo para empezar: es la que ve tu cliente.',
        'foto_vehiculo',
        403,
      );
  }
  // Dentro del plazo nadie «aprueba» al conductor, así que el regalo de arranque de su ciudad (si
  // está encendido y le queda presupuesto) se le da aquí, la primera vez que pasa esta puerta. Una
  // vez en la vida (índice único); sin saldo prepago no recibiría ningún viaje.
  if (gracia?.activa)
    await darRegaloConductorNuevo(db, u.id, c.env).catch((e: unknown) =>
      console.error('saldo: regalo de arranque en plazo', e),
    );
  const identidadEnPlazo = Boolean(gracia?.activa) && !gracia?.exigidos.has('identidad');
  // Con el KYC obligatorio encendido, sin verificación aprobada no se reciben pedidos.
  // C-CARA-PARA-TRABAJAR: donde su país pide la identidad «para empezar», se exige dentro del plazo
  // aunque el interruptor general de identidad esté apagado (la misma regla de la vista del reparto).
  const identidadParaEmpezar =
    Boolean(gracia?.activa) && Boolean(gracia?.exigidos.has('identidad'));
  if (
    d.conectado &&
    !identidadEnPlazo &&
    (c.env.KYC_OBLIGATORIO === '1' || identidadParaEmpezar) &&
    !(await kycAprobado(db, u.id))
  )
    throw new ErrorDatos(
      'Antes de conectarte, verifica tu identidad en «Mis datos y vehículo».',
      'kyc',
      403,
    );
  // G4b (como DoorDash): en carro o moto, licencia y seguro vigentes antes de conectarse.
  if (d.conectado && !gracia?.activa && (await papelesObligatorios(db))) {
    const p = await db
      .prepare(
        'SELECT vehiculo_tipo, licencia_numero, licencia_vence, seguro_poliza, seguro_vence FROM repartidor_datos WHERE usuario_id = ?',
      )
      .bind(u.id)
      .first<{
        vehiculo_tipo: string;
        licencia_numero: string | null;
        licencia_vence: string | null;
        seguro_poliza: string | null;
        seguro_vence: string | null;
      }>();
    const falta = faltaPapel({
      vehiculoTipo: p?.vehiculo_tipo,
      licenciaNumero: p?.licencia_numero,
      licenciaVence: p?.licencia_vence,
      seguroPoliza: p?.seguro_poliza,
      seguroVence: p?.seguro_vence,
    });
    if (falta)
      throw conMotivo(
        new ErrorDatos(TEXTO_PAPEL.get(falta) ?? '', 'papeles', 409),
        falta === 'licencia_vencida' || falta === 'seguro_vencido'
          ? 'documento_vencido'
          : 'documento_pendiente',
        falta,
      );
  }
  // C-DESPACHO-CATALOGO (NXT-6): en una zona con el despacho por catálogo encendido, se dice al
  // conectarse por qué no le llegarían pedidos de Comida (como DoorDash: sin activar, no se reparte).
  let sinComida: MotivoSinComida | null = null;
  if (d.conectado) {
    const z = await db
      .prepare(
        `SELECT ${ZONA_CONDUCTOR_SQL} AS zona_id FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
      )
      .bind(u.id)
      .first<{ zona_id: string }>();
    if (z) sinComida = await frenoAlConectar(db, u.id, z.zona_id);
  }
  // C-TERMINOS-ACTUALIZADOS (31 oct 2026, como DoorDash): si cambiaron, se aceptan antes.
  if (d.conectado && (await terminosPorAceptar(db, u.id)))
    throw new ErrorDatos(
      'Actualizamos los términos para conductores. Léelos y acéptalos para conectarte.',
      'terminos',
      409,
    );
  // C-TELEFONO-VUELTA (D8, como DoorDash): tras 14 días sin conectarse, el teléfono se confirma
  // por SMS. Solo donde el SMS sale. C-REVISOR-SIN-TRATO-ESPECIAL: también a la cuenta de revisión.
  // C-TELEFONO-AL-REGISTRARSE: la cuenta nueva tampoco se conecta sin confirmar su celular.
  if (d.conectado) {
    const puerta = await puertaTelefono(c.env, db, u.id);
    if (puerta?.obligatorio)
      throw new ErrorDatos(
        puerta.motivo === 'vuelta'
          ? 'Bienvenido de vuelta. Confirma tu teléfono con el código que te mandamos por SMS.'
          : 'Confirma tu celular con el código que te mandamos por SMS para conectarte.',
        'telefono',
        409,
      );
  }
  // Identidad continua: al conectarse, a algunos se les pide una selfie de control (al azar, no
  // más de una por semana). Mientras esté pendiente, no se conecta. Igual para todas las cuentas,
  // también la de revisión de las tiendas (C-REVISOR-SIN-TRATO-ESPECIAL, 11 dic 2026).
  // C-SIN-FOTO-AL-CONECTAR (15 dic 2026): con la palanca apagada (lo normal) nadie ve esta foto al
  // conectarse ni al aceptar una carrera; solo si se enciende para su país por un fraude.
  if (d.conectado && (await fotoAlConectarEncendida(db, u.id))) {
    const pendiente = await db
      .prepare('SELECT 1 FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL')
      .bind(u.id)
      .first();
    if (!pendiente) {
      const reciente = await db
        .prepare(
          "SELECT 1 FROM selfies_control WHERE usuario_id = ? AND pedida_en > datetime('now','-7 days')",
        )
        .bind(u.id)
        .first();
      // C-VUELTA-VERIFICA (31 oct 2026, como DoorDash al volver a la app): si lleva 14 días o más
      // sin conectarse, la foto de control va siempre, sin importar el azar ni la de la semana.
      const vuelve = await db
        .prepare(
          `SELECT 1 FROM repartidores WHERE usuario_id = ?1 AND ubicacion_en IS NOT NULL
           AND ubicacion_en < datetime('now','-${DIAS_PARA_VERIFICAR_AL_VOLVER} days')
           AND NOT EXISTS (SELECT 1 FROM selfies_control sc WHERE sc.usuario_id = ?1
             AND sc.tomada_en > datetime('now','-${DIAS_PARA_VERIFICAR_AL_VOLVER} days'))`,
        )
        .bind(u.id)
        .first();
      // «1» = siempre (pruebas, recorrido); «0» = nunca al azar (las demás pruebas); sin valor = al azar.
      const toca =
        c.env.SELFIE_CONTROL_SIEMPRE === '1' ||
        (c.env.SELFIE_CONTROL_SIEMPRE !== '0' && Math.random() < PROBABILIDAD_SELFIE);
      if (vuelve || (!reciente && toca))
        await db
          .prepare('INSERT INTO selfies_control (id, usuario_id) VALUES (?, ?)')
          .bind(nuevoId(), u.id)
          .run();
    }
    const debe = await db
      .prepare('SELECT 1 FROM selfies_control WHERE usuario_id = ? AND tomada_en IS NULL')
      .bind(u.id)
      .first();
    if (debe)
      throw new ErrorDatos(
        'Antes de conectarte, tómate la foto de control: es rápida y confirma que eres tú.',
        'selfie',
        409,
      );
  }
  // Ciudad y área de cobertura donde está ahora (C-TERRITORIO): define qué franquicia lo ve.
  // C-ZONA-REAL-Y-PRUEBAS: la cuenta de prueba se queda en la zona de pruebas que cubre el punto.
  const aqui = await coberturaParaCuenta(db, u.id, d.lat, d.lng);
  await db
    .prepare(
      // C-REGRESO-PASAJERO: la ciudad base se llena sola la primera vez, en la misma escritura: la
      // ciudad que eligió (su cuenta) o, si no eligió, la ciudad donde se conecta. Nunca la de por
      // defecto (Miami) de la fila.
      `UPDATE repartidores SET conectado = ?1, (lat,lng,zona_id,area_id,geohash,ubicacion_en) = (
          SELECT ?2,?3,COALESCE(?4,zona_id),COALESCE(?5,area_id),COALESCE(?6,geohash),datetime('now',?8)
          WHERE ?2 IS NOT NULL AND ?3 IS NOT NULL AND (ubicacion_en IS NULL OR ubicacion_en <= datetime('now',?8))
          UNION ALL SELECT lat,lng,zona_id,area_id,geohash,ubicacion_en LIMIT 1
         ),
         zona_base_id = COALESCE(zona_base_id, (SELECT u.zona_id FROM usuarios u WHERE u.id = ?7), ?4)
       WHERE usuario_id = ?7`,
    )
    .bind(
      d.conectado ? 1 : 0,
      d.lat,
      d.lng,
      aqui.estado === 'dentro' ? (aqui.zona?.id ?? null) : null,
      aqui.area?.id ?? null,
      d.lat != null && d.lng != null ? geohash(d.lat, d.lng) : null,
      u.id,
      `-${Math.floor((d.edadMs ?? 0) / 1000)} seconds`,
    )
    .run()
    .catch((e: unknown) => {
      // Si el bloque se tomó justo en medio, la base lo frena (C-FLEX-EXCLUSIVO).
      if (String((e as { message?: string })?.message ?? e).includes('conductor_en_bloque_flex'))
        throw new ErrorDatos(MENSAJE_EN_BLOQUE_FLEX, 'bloque_flex', 409);
      throw e;
    });
  // C-HISTORIAL-DESCONEXIONES: se desconectó él mismo (el botón de Driver o apagó su último servicio).
  if (!d.conectado) await etiquetarDesconexion(db, u.id, 'conductor', 'conductor').run();
  // C-DESPACHO-VISITANTE: conectado en una zona de OTRO estado, entra a su despacho sin mudarse (la
  // visita se anota en la central); al desconectarse o volver a su estado, se borra. Sin ubicación en la
  // petición, la visita que tenía se queda. Con las celdas apagadas no hace nada.
  if (!d.conectado || d.lat != null)
    await anotarVisita(c.env, u.id, {
      conectado: d.conectado,
      zonaId: aqui.estado === 'dentro' ? (aqui.zona?.id ?? null) : null,
      nueva: true,
    });
  // Al conectarse se sale de la pausa; y si está fuera de cobertura, se le dice (como «no puedes
  // conectarte en esta zona» de Dasher): queda conectado en su ciudad de siempre, sin ofertas aquí.
  if (d.conectado)
    await db.prepare('UPDATE repartidores SET pausado = 0 WHERE usuario_id = ?').bind(u.id).run();
  // C-REGRESO-PASAJERO: al desconectarse, el regreso se apaga (como el modo destino de Uber).
  else await apagarRegresoAlDesconectar(db, u.id);
  // C-REPARTIDOR-DESTACADO: al conectarse se revisa si sigue cumpliendo (no frena la conexión).
  if (d.conectado)
    await evaluarDestacado(db, u.id).catch((e: unknown) =>
      console.error('destacado: no se pudo revisar', e),
    );
  // NXT-6x: conectado para otros servicios, pero sin Comida: el porqué, para avisarle.
  return {
    conectado: d.conectado,
    cobertura: aqui.estado,
    // NXT-6y: con el texto en su idioma, para que la app se lo diga sin bloquearlo.
    ...(sinComida
      ? {
          sinComida,
          avisoComida: enIdiomaDePeticion(
            errorSinComida(sinComida).message,
            idiomaDeLaPeticion((n) => c.req.header(n)),
          ),
        }
      : {}),
  };
}

/**
 * C-POSICION-SIN-REESCRIBIR (regla «cada escritura tiene presupuesto»): la ficha del repartidor
 * solo se reescribe si se movió MOVIDO_MIN_M o si su última posición tiene más de
 * REFRESCO_POSICION_S. El navegador ignora el «cada 10 s / 30 m» del GPS y mandaba cada lectura;
 * cada UPDATE pesa cinco filas con sus índices. Todos los umbrales de «sin señal» son de minutos.
 */
export const MOVIDO_MIN_M = 25;
export const REFRESCO_POSICION_S = 60;
/**
 * C-LATIDO-LIBRE-90S (17 dic 2026, Gerencia: el 16 dic la base escribió 175.061 filas y 89.962 eran
 * `UPDATE repartidores`; 38.431 latidos de conductores LIBRES a 2 filas cada uno, la ficha más su
 * índice de conectados). Un conductor sin pedido ni viaje y quieto solo avisa que sigue vivo: el
 * latido pasa de 60 a 90 s. Siguen sirviendo con margen todos los umbrales de ubicación vigente
 * (2 min para ofrecer viajes, 5 para comida y para despertar al teléfono). Con trabajo activo no
 * cambia nada: 60 s o 25 m, como siempre.
 */
export const REFRESCO_LIBRE_S = 90;
/** C-GPS-TEMBLOR-SIN-ESCRIBIR: tope del umbral por precisión (Gerencia, 15 dic 2026). */
export const TEMBLOR_MAX_M = 100;

export function hayQueReescribirPosicion(
  ficha: { lat?: unknown; lng?: unknown; ubicacion_en?: unknown },
  d: { lat: number; lng: number; precision?: number | null },
  ahora = Date.now(),
  /**
   * C-GPS-TEMBLOR-SIN-ESCRIBIR (15 dic 2026): sin pedido ni viaje, un salto menor que la precisión que
   * reporta el celular es temblor del GPS, no movimiento. Con trabajo activo no se usa (todo igual).
   */
  libre = false,
): boolean {
  if (ficha.lat == null || ficha.lng == null || !ficha.ubicacion_en) return true;
  const en = Date.parse(`${String(ficha.ubicacion_en).replace(' ', 'T')}Z`);
  // Con trabajo activo el piso sigue en 60 s; el conductor libre y quieto late cada 90 s.
  const piso = libre ? REFRESCO_LIBRE_S : REFRESCO_POSICION_S;
  if (!Number.isFinite(en) || ahora - en >= piso * 1000) return true;
  // Nunca más de TEMBLOR_MAX_M: un celular que dice 2 km de precisión no congela en el mapa a quien se mueve.
  const umbral = libre
    ? Math.min(TEMBLOR_MAX_M, Math.max(MOVIDO_MIN_M, Number(d.precision) || 0))
    : MOVIDO_MIN_M;
  return metrosEntre({ lat: Number(ficha.lat), lng: Number(ficha.lng) }, d) >= umbral;
}

/**
 * C-RASTREO-NATIVO: cuántos segundos faltan para que el piso deje guardar otra posición de alguien
 * quieto (null si ya se puede o no se sabe). Se calcula con la ficha ya leída: no consulta nada.
 */
export function faltaParaGuardarS(
  ficha: { ubicacion_en?: unknown },
  ahora: number,
  libre: boolean,
): number | null {
  if (!ficha.ubicacion_en) return null;
  const en = Date.parse(`${String(ficha.ubicacion_en).replace(' ', 'T')}Z`);
  if (!Number.isFinite(en)) return null;
  const piso = libre ? REFRESCO_LIBRE_S : REFRESCO_POSICION_S;
  const falta = Math.ceil((piso * 1000 - (ahora - en)) / 1000);
  return falta > 0 ? falta : null;
}

/**
 * C-ESCRITURAS-GPS: la nueva lectura deja igual todo lo que tiene índice en la ficha (zona, área y
 * celda del mapa). `null` en zona o área significa «se queda la que tenía» (como el COALESCE).
 */
export function soloPosicion(
  ficha: { zona_id?: unknown; area_id?: unknown; geohash?: unknown },
  zona: string | null,
  area: string | null,
  celda: string,
): boolean {
  return (
    (zona == null || zona === ficha.zona_id) &&
    (area == null || area === ficha.area_id) &&
    celda === ficha.geohash
  );
}

/**
 * C-REGALO-VIAJE-REAL: los metros entre la posición guardada y la nueva, para sumarlos al recorrido
 * del viaje en curso. Un movimiento menor que el mínimo (el temblor del GPS con el vehículo quieto)
 * no cuenta; los saltos imposibles ya se descartaron antes.
 */
export function tramoRecorrido(
  ficha: { lat?: unknown; lng?: unknown },
  d: { lat: number; lng: number },
): number {
  if (ficha.lat == null || ficha.lng == null) return 0;
  const m = metrosEntre({ lat: Number(ficha.lat), lng: Number(ficha.lng) }, d);
  return m >= MOVIDO_MIN_M ? Math.round(m) : 0;
}

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026): la app manda el viaje con su ubicación. Si ese viaje ya no es
 * suyo (el pasajero canceló o pidió otro), se rechaza con el código `viaje_no_es_tuyo` y la app pone
 * la pantalla roja «Esta carrera ya no es tuya, no vayas». Sin el campo (apps viejas), como siempre.
 */
const conViaje = { viajeId: z.string().min(8).max(64).optional() };

async function exigirViajeSuyo(db: D1Database, conductorId: string, viajeId: string | undefined) {
  if (!viajeId) return;
  // C-UBICACION-VIAJE-TERMINADO (18 dic 2026): el viaje que el MISMO conductor terminó, o que él mismo
  // soltó, también es suyo para su ubicación. La que sale justo después de «terminar» o de «soltar» (la
  // de primer plano y la de fondo) todavía lleva su id; rechazarla sacaba, encima de «Viaje completado»,
  // la pantalla roja «Este viaje ya no es tuyo». Se recibe como una ubicación más. El cancelado por el
  // pasajero y el de otro conductor siguen rechazándose.
  const es = await db
    .prepare(
      `SELECT 1 FROM operaciones o WHERE o.id = ?1
          AND ((o.conductor_id = ?2 AND o.estado_general IN ('asignada', 'en_curso', 'terminada'))
            OR EXISTS (SELECT 1 FROM asignaciones_operacion a
                        WHERE a.operacion_id = o.id AND a.conductor_id = ?2
                          AND a.resultado IN ('completada', 'liberada_conductor')))`,
    )
    .bind(viajeId, conductorId)
    .first();
  if (!es)
    throw new ErrorDatos(
      'Esta carrera ya no es tuya. No vayas a la recogida.',
      undefined,
      409,
      CODIGO_VIAJE_NO_ES_TUYO,
    );
}

/** Puntos que la app guardó sin señal y manda juntos al volver (tope por envío). */
export { MAX_PUNTOS_LOTE };

operacion.post('/repartidor/ubicacion', async (c) => {
  const { u, db, ficha } = await miFicha(c);
  const d = await leerCuerpo(c, puntoConPrecision.extend(conViaje));
  await exigirViajeSuyo(db, u.id, d.viajeId);
  return c.json(await recibirUbicacion(c, u.id, db, ficha, d.viajeId, [d], false));
});

/**
 * C-RASTREO-NATIVO: la respuesta de la ubicación dice si el conductor sigue conectado, para que el
 * motor nativo de Driver se apague solo cuando el servidor lo desconectó (con la app muerta nadie más
 * se lo dice). «Conectado» aquí es conectado O con trabajo en curso (pedido, viaje o ruta de Flex: en
 * Flex la ficha dice desconectado y el conductor sigue en ruta). Sale de lo que la ruta ya lee: la
 * ficha y la sentencia de trabajo de siempre. `ocupado` null = esta llamada no llegó a mirarlo (lectura
 * vieja o simulada): entonces NO se sabe y el campo no va; nunca un «false» sin saberlo. Las apps de
 * hoy ignoran el campo. No reconecta a nadie ni cambia qué se guarda.
 */
export function decirConectado(
  ficha: Record<string, unknown>,
  ocupado: boolean | null,
): { conectado?: boolean } {
  if (Number(ficha.conectado) === 1 || ocupado === true) return { conectado: true };
  return ocupado === false ? { conectado: false } : {};
}

/**
 * C-RASTREO-NATIVO: ¿este conductor usa el motor nativo de rastreo? Driver lo pregunta una vez al
 * conectarse o al abrirse. Una consulta, cero escrituras. Apagado de fábrica (`motorRastreo.ts`).
 */
operacion.get('/repartidor/motor-rastreo', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json({ nativo: await motorDelConductor(base(c), u.id) });
});

/** El interruptor lo lee y lo cambia el equipo con alcance total; cada cambio queda en la auditoría. */
operacion.get('/admin/motor-rastreo', async (c) => {
  exigir(c, 'admin');
  return c.json({ ajustes: await leerAjustesMotor(base(c)), fabrica: AJUSTES_MOTOR_DE_FABRICA });
});

operacion.put('/admin/motor-rastreo', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotalMotor(accesoDe(c));
  const db = base(c);
  const d = await leerCuerpo(c, esquemaAjustesMotor);
  const antes = await leerAjustesMotor(db);
  await guardarAjustesMotor(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      yo.id,
      'motor_rastreo_ajustes',
      'config:motor_rastreo_nativo',
      JSON.stringify(antes),
      JSON.stringify(d),
    )
    .run();
  return c.json({ ajustes: d });
});

/**
 * C-BITACORA-CORTES: la historia de cortes de ubicación con su causa y las sesiones de conexión, tal
 * como las armó el teléfono. Idempotente y con tope por conductor y día. Sin ubicación.
 */
operacion.post('/repartidor/bitacora-cortes', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, esquemaBitacoraCortes);
  return c.json({ ok: true, ...(await guardarBitacoraCortes(base(c), u.id, d)) });
});

/**
 * C-UN-VIAJE-UN-CONDUCTOR: el lote de puntos que el celular guardó mientras no tenía internet (en
 * orden, el más nuevo al final). El más nuevo pasa por el camino de siempre (si ya es viejo, no cuenta
 * como señal: C-LATIDO-UBICACION); los anteriores suman al recorrido real del viaje en curso lo que la
 * línea recta no cuenta (C-REGALO-VIAJE-REAL). Nada cambia de dueño por llegar tarde.
 */
operacion.post('/repartidor/ubicaciones', async (c) => {
  const { u, db, ficha } = await miFicha(c);
  const d = await leerCuerpo(
    c,
    z.object({
      puntos: z.array(puntoConPrecision).min(1).max(MAX_PUNTOS_LOTE),
      ...conViaje,
    }),
  );
  await exigirViajeSuyo(db, u.id, d.viajeId);
  return c.json({
    ...(await recibirUbicacion(c, u.id, db, ficha, d.viajeId, d.puntos, true)),
    recibidos: d.puntos.length,
  });
});

/** Margen para el reloj del teléfono al cortar los puntos por la hora del inicio y del final. */
export const MARGEN_PUNTOS_VIAJE_MS = 30_000;

function dentroDelViaje(ms: number, inicio: number, fin: number) {
  return ms >= inicio - MARGEN_PUNTOS_VIAJE_MS && ms <= fin + MARGEN_PUNTOS_VIAJE_MS;
}

// El mismo filtro que decide los metros decide también qué punto puede iniciar el lote siguiente.
function medirCamino<T extends { lat: number; lng: number }>(
  desde: { lat: number; lng: number } | null,
  puntos: T[],
) {
  let previo = desde;
  let ultimaAceptada: T | undefined;
  let metros = 0;
  for (const p of puntos) {
    const m = previo ? metrosEntre(previo, p) : 0;
    if (m > 2000) continue;
    if (m >= MOVIDO_MIN_M) metros += m;
    previo = p;
    ultimaAceptada = p;
  }
  return { metros, ultimaAceptada };
}

/**
 * C-VIAJE-SIN-SENAL-COMPLETO: los metros del camino de un viaje ya terminado con los puntos que llegaron
 * tarde. Solo cuentan los tomados entre el inicio y el final reales (con un margen para el reloj); se
 * parte de la última posición que el servidor tenía del viaje, si es de antes del final. Mismas reglas
 * que el viaje en curso: el temblor del GPS no suma y un salto imposible (más de 2 km) se descarta.
 */
export function recorridoDelViajeTerminado(
  desde: { lat: number; lng: number } | null,
  puntos: { lat: number; lng: number; ms: number }[],
  inicioMs: number,
  finMs: number,
): number {
  const dentro = puntos.filter((p) => dentroDelViaje(p.ms, inicioMs, finMs));
  return Math.round(medirCamino(desde, dentro).metros);
}

/**
 * Lo que el camino por los puntos del lote recorre de más sobre la línea recta desde la posición
 * guardada hasta el último (esa recta ya la suma `tramoRecorrido`). Solo tramos de verdad: el temblor
 * del GPS no cuenta y un salto imposible (más de 2 km entre dos puntos seguidos) se descarta.
 */
export function recorridoDeMas(
  desde: { lat: number; lng: number },
  puntos: { lat: number; lng: number }[],
): number {
  const camino = medirCamino(desde, puntos).metros;
  const ultimo = puntos.at(-1);
  const recta = ultimo ? metrosEntre(desde, ultimo) : 0;
  return Math.max(0, Math.round(camino - (recta >= MOVIDO_MIN_M ? recta : 0)));
}

type LecturaGps = z.infer<typeof puntoConPrecision>;

type ViajeRecorrido = {
  operacion_id: string;
  estado: 'asignado' | 'conductor_llego' | 'en_curso' | 'terminado';
  iniciado_en: string | null;
  terminado_en: string | null;
  recorrido_marcas: string | null;
};

/**
 * C-KILOMETROS-UNICOS. Tanto el envío individual como el lote usan la misma escritura. Si dos
 * solicitudes leyeron las mismas marcas, solo una las puede sustituir junto con los metros. La
 * otra vuelve a leer ESE viaje y aplica únicamente lo pendiente, incluso si se cerró entretanto.
 */
async function guardarPosicionYRecorrido(
  db: D1Database,
  conductorId: string,
  ficha: Record<string, unknown>,
  viajeId: string | undefined,
  puntos: LecturaGps[],
  posicion: D1PreparedStatement | null,
  avisoDePaso: boolean,
  acreditarLlegada?: PruebaRecogida,
  referencia?: ReferenciaMuestra,
): Promise<boolean> {
  const ahora = Date.now();
  const buenos = puntos.filter((p) => !p.simulada);
  const ultimo = puntos.at(-1);
  const desde =
    ficha.lat == null || ficha.lng == null
      ? null
      : { lat: Number(ficha.lat), lng: Number(ficha.lng) };
  let id = viajeId ?? null;
  // Un aviso individual sin escritura solo conserva su huella, nunca completa tramos al cerrar.
  const soloHuella = avisoDePaso && !posicion;
  let guardado = false;
  for (let intento = 0; intento < 4 && buenos.length; intento++) {
    const v: ViajeRecorrido | null = await db
      .prepare(
        `SELECT v.operacion_id, v.estado, v.iniciado_en, v.terminado_en, v.recorrido_marcas
       FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
       WHERE v.operacion_id = COALESCE(?1, (SELECT id FROM operaciones
              WHERE conductor_id = ?2 AND estado_general = 'en_curso'))
         AND o.conductor_id = ?2 AND (
           (?3 AND v.estado IN ('asignado','conductor_llego') AND o.estado_general = 'asignada')
           OR (v.estado = 'en_curso' AND o.estado_general = 'en_curso')
           OR (v.estado = 'terminado' AND v.iniciado_en IS NOT NULL
             AND v.terminado_en > datetime('now', '-1 day')))`,
      )
      .bind(id, conductorId, Number(avisoDePaso || !!acreditarLlegada))
      .first<ViajeRecorrido>();
    if (acreditarLlegada && (v?.estado !== 'asignado' || v.recorrido_marcas === MARCAS_RETIRADAS))
      return guardado;
    if (!v || v.recorrido_marcas === MARCAS_RETIRADAS || (soloHuella && v.estado === 'terminado'))
      break;
    id = v.operacion_id;
    const fin = msDeBase(v.terminado_en);
    const inicio = msDeBase(v.iniciado_en);
    const admisibles =
      v.estado === 'terminado'
        ? buenos.filter((p) => {
            if (inicio == null || fin == null) return false;
            const { instanteGps, enviadaEn, edadMs } = p;
            if (instanteGps == null) return dentroDelViaje(ahora - edadLecturaMs(p), inicio, fin);
            // GPS nativo: la demora de red no desplaza la captura hacia otro viaje.
            // Contrastar los dos relojes y limitar el desfase. La base trunca a segundos.
            return (
              enviadaEn != null &&
              edadMs != null &&
              edadMs >= 0 &&
              instanteGps <= enviadaEn &&
              enviadaEn <= ahora + 5000 &&
              ahora - enviadaEn <= LECTURA_VIEJA_MS &&
              Math.abs(enviadaEn - edadMs - instanteGps) <= 1000 &&
              instanteGps >= inicio &&
              instanteGps < fin + 1000
            );
          })
        : buenos;
    const { ancla, origenCierre, avanceTardio, nuevas, registroCon } = lecturasNuevas(
      id,
      v.recorrido_marcas,
      admisibles,
    );
    // Repetir el cuerpo de un aviso antiguo tampoco puede mover la ficha al punto de salida.
    if (!nuevas.length && admisibles.length) return guardado;
    if (!nuevas.length) break;
    let metros = 0;
    let aceptada: LecturaGps | undefined;
    if (v.estado === 'terminado' && inicio != null && fin != null) {
      // Los puntos que entregó la cola después de «terminar» solo pertenecen a ese viaje.
      const desdeMs = msDeBase(ficha.ubicacion_en);
      const camino = medirCamino(
        ancla ??
          origenCierre ??
          (!avanceTardio && desdeMs != null && desdeMs <= fin ? desde : null),
        nuevas,
      );
      metros = Math.round(camino.metros);
      aceptada = camino.ultimaAceptada;
    } else if (v.estado === 'en_curso') {
      aceptada = posicion || guardado ? ultimo : undefined;
    }
    // Antes del inicio se recuerda la huella, sin sumar metros ni convertirla en origen.
    if (v.estado === 'en_curso' && desde) {
      const origen = ancla ?? desde;
      // Se mantiene la distinción entre la curva y la recta aceptada de la última posición.
      if (nuevas.length > 1) metros = recorridoDeMas(origen, nuevas);
      if ((posicion || guardado) && ultimo && nuevas.at(-1) === ultimo)
        metros += tramoRecorrido(origen, ultimo);
    }
    const reloj =
      v.estado === 'en_curso' && referencia && referencia.reloj.viaje === id
        ? referencia.reloj.registrar(referencia.id, inicio)
        : undefined;
    const registro = registroCon(aceptada, v.estado === 'terminado', acreditarLlegada, reloj);
    if (!metros && registro === v.recorrido_marcas) break;
    const sumar = db
      .prepare(
        `UPDATE viajes SET
         distancia_m_real = CASE WHEN ?1 > 0 THEN COALESCE(distancia_m_real, 0) + ?1 ELSE distancia_m_real END,
         recorrido_marcas = ?2
       WHERE operacion_id = ?3 AND estado = ?4 AND recorrido_marcas IS ?5
         AND iniciado_en IS ?6 AND terminado_en IS ?7
         AND (estado != 'terminado' OR terminado_en > datetime('now', '-1 day'))
         AND EXISTS (SELECT 1 FROM operaciones WHERE id = ?3 AND conductor_id = ?8)
         ${posicion ? 'AND changes() > 0' : ''}`,
      )
      .bind(
        metros,
        registro,
        id,
        v.estado,
        v.recorrido_marcas,
        v.iniciado_en,
        v.terminado_en,
        conductorId,
      );
    if (posicion) {
      const lote = [posicion, sumar];
      // C-LLEGUE-QUIETO. La precisión debe corresponder exactamente a la nueva ficha,
      // incluso con una muestra nativa de hace menos de diez segundos. Solo si la
      // escritura y la huella ganaron la carrera, en la misma transacción.
      if (acreditarLlegada)
        lote.push(
          db
            .prepare(
              `INSERT INTO ubicaciones_recientes(usuario_id,lat,lng,precision_m,creado_en)
            SELECT usuario_id,lat,lng,?1,ubicacion_en FROM repartidores
            WHERE usuario_id=?2 AND changes()>0`,
            )
            .bind(ultimo?.precision ?? null, conductorId),
          db
            .prepare(
              "DELETE FROM ubicaciones_recientes WHERE usuario_id=? AND creado_en < datetime('now','-2 minutes')",
            )
            .bind(conductorId),
        );
      const [escrita, sumada] = await db.batch(lote);
      guardado = (escrita?.meta?.changes ?? 0) > 0;
      if (acreditarLlegada && !guardado) return false;
      posicion = null;
      if (sumada?.meta?.changes) return guardado;
    } else if ((await sumar.run()).meta.changes) return guardado;
    // Nunca confirmar una suma que no pudimos contrastar. La cola puede volver a entregarla.
    if (intento === 3) throw new Error('No se pudo conciliar el recorrido del viaje');
  }
  return posicion ? (await posicion.run()).meta.changes > 0 : guardado;
}

async function recibirUbicacion(
  c: Ctx,
  uid: string,
  db: D1Database,
  ficha: Record<string, unknown>,
  viajeId: string | undefined,
  puntos: LecturaGps[],
  esLote: boolean,
) {
  const ultimo = puntos.at(-1)!;
  // Un punto nativo lleva instanteGps. Las apps anteriores podían mandar leidaEn sin edad.
  const avisoDePaso =
    !esLote &&
    !!viajeId &&
    ultimo.instanteGps == null &&
    ultimo.leidaEn != null &&
    ultimo.enviadaEn != null &&
    ultimo.edadMs != null &&
    ultimo.edadMs >= 0 &&
    ultimo.leidaEn === ultimo.enviadaEn - ultimo.edadMs;
  let contabilizado = false;
  const guardar = async (
    posicion: D1PreparedStatement,
    libre: boolean,
    acreditarLlegada?: PruebaRecogida,
    referencia?: ReferenciaMuestra,
  ) => {
    contabilizado = true;
    // El GPS ya comprobó que no hay trabajo. Evitar otra lectura por cada latido libre.
    if (libre && !viajeId) return (await posicion.run()).meta.changes > 0;
    return guardarPosicionYRecorrido(
      db,
      uid,
      ficha,
      viajeId,
      puntos,
      posicion,
      avisoDePaso,
      acreditarLlegada,
      referencia,
    );
  };
  const trabajo = ultimo.simulada ? null : await trabajoDelConductor(db, uid, viajeId, ultimo);
  const respuesta = await recibirPosicion(
    c,
    uid,
    db,
    ficha,
    ultimo,
    guardar,
    viajeId,
    esLote,
    avisoDePaso,
    trabajo,
  );
  // Una cola antigua puede aportar recorrido sin renovar la señal del conductor.
  // El GPS de un botón puede coincidir con la ficha o haber vencido durante el envío.
  // Recordar su huella sin acreditar presencia impide una vuelta falsa después del inicio.
  const recordar = avisoDePaso && !('salto' in respuesta || 'simulada' in respuesta);
  // Sin viaje ni trabajo confirmado, tampoco hay recorrido que buscar si el
  // lote quieto no movió la ficha. Mantener la consulta si había trabajo o id.
  if (!contabilizado && ((esLote && (viajeId || trabajo?.activo !== false)) || recordar))
    await guardarPosicionYRecorrido(db, uid, ficha, viajeId, puntos, null, avisoDePaso);
  return respuesta;
}

// Un envío repetido literalmente conserva la edad declarada. Durante la recogida protegida
// también importa el tiempo en tránsito. No se cambia el reloj del resto de los servicios.
async function edadParaLlegada(
  db: D1Database,
  uid: string,
  d: LecturaGps,
  viajeId: string | undefined,
  esLote: boolean,
  avisoDePaso: boolean,
  enRecogida: boolean,
  c: Ctx,
) {
  const edad = edadLecturaMs(d);
  const ahora = Date.now();
  // La identidad GPS nunca reemplaza ni reduce la edad medida por Android. Un reenvío
  // literal conserva la edad inicial aunque lleve tiempo en tránsito.
  if (
    d.instanteGps != null &&
    (d.edadMs == null ||
      d.enviadaEn == null ||
      d.edadMs < 0 ||
      d.edadMs > LECTURA_VIEJA_MS ||
      d.enviadaEn - d.instanteGps > LECTURA_VIEJA_MS ||
      ahora - d.instanteGps > LECTURA_VIEJA_MS)
  )
    return null;
  const estimada = d.enviadaEn != null && d.edadMs != null ? d.enviadaEn - d.edadMs : d.leidaEn;
  const captura =
    d.instanteGps != null && estimada != null ? Math.min(estimada, d.instanteGps) : estimada;
  if (!enRecogida) return { edad };
  const activa = await db
    .prepare(
      `SELECT o.id, v.estado, v.origen_lat, v.origen_lng, p.regla, v.recorrido_marcas, unixepoch(v.asignado_en) asignacion,
       COALESCE(CASE WHEN l.lejos=1 AND l.en_punto_en IS NULL THEN l.actualizado_en END, v.llego_en) llegada
       FROM operaciones o JOIN viajes v ON v.operacion_id=o.id
       LEFT JOIN llegadas_viaje l ON l.operacion_id=o.id
       LEFT JOIN proteccion_llegada p ON p.operacion_id=o.id AND p.conductor_id=o.conductor_id AND p.asignado_en=v.asignado_en
       WHERE o.conductor_id=? AND o.estado_general='asignada' AND o.tipo_operacion='viaje_pasajero'
         AND v.estado IN ('asignado','conductor_llego') LIMIT 1`,
    )
    .bind(uid)
    .first<{
      id: string;
      estado: string;
      origen_lat: number;
      origen_lng: number;
      regla: string | null;
      recorrido_marcas: string | null;
      asignacion: number;
      llegada: string | null;
    }>();
  if (!activa) return { edad };
  if (!activa.regla) return { edad };
  const regla = esquemaLlegada.parse(JSON.parse(activa.regla));
  if (!regla.activa) return { edad };
  const sesion = sesionRecogida(c);
  // El segundo truncado de viajes.llego_en no distingue un reenvío del
  // mismo segundo. Mientras esté pendiente, usar el instante del gesto.
  const llegada = msDeBase(activa.llegada);
  // Un celular adelantado puede fechar su punto después del gesto aunque su
  // propia edad demuestre que se tomó antes. Usar siempre el menor instante.
  const comprobada = captura == null ? null : Math.min(captura, ahora - edad);
  if (
    captura == null ||
    comprobada == null ||
    viajeId !== activa.id ||
    !sesion ||
    (esLote && d.leidaEn != null && d.edadMs != null) ||
    (activa.estado === 'conductor_llego' && llegada != null && comprobada < llegada) ||
    comprobada < activa.asignacion * 1000 ||
    captura > ahora + 5000 ||
    (d.edadMs ?? 0) < 0 ||
    ahora - comprobada > regla.edad * 1000
  )
    return null;
  const efectiva = ahora - comprobada;
  const instante = d.instanteGps ?? captura;
  const marca: PruebaRecogida = {
    firma: firmaRecogida(activa.id, uid, activa.asignacion, sesion),
    instante,
    efectiva: ahora - efectiva,
  };
  const marcas = activa.recorrido_marcas
    ? (JSON.parse(activa.recorrido_marcas) as { recogida?: PruebaRecogida; antesDelGesto?: number })
    : null;
  if (
    (marcas?.recogida && instante <= marcas.recogida.instante) ||
    (marcas?.antesDelGesto != null &&
      instante <= marcas.antesDelGesto &&
      activa.estado === 'conductor_llego')
  )
    return { edad: efectiva, repetida: true };
  // Un botón ya visto puede volver también en lote. Cortar antes de observar()
  // impide que esa repetición confirme ahora una espera que quedó pendiente.
  if (
    activa.recorrido_marcas &&
    (activa.recorrido_marcas === MARCAS_RETIRADAS ||
      !lecturasNuevas(activa.id, activa.recorrido_marcas, [d]).nuevas.length)
  )
    return { edad: efectiva, repetida: true };
  // Un aviso del botón, mientras el viaje aún está asignado, puede aportar
  // la prueba que falta. Nunca se concede esta vía a un latido ni a un lote.
  // C-ESPERA-ACREDITADA. Conservar la captura absoluta después de Llegué.
  // Si la base tarda, restar la edad inicial a una hora posterior rejuvenece el latido.
  if (activa.estado !== 'asignado') return { edad: efectiva, capturaMs: comprobada };
  const contexto = {
    id: activa.id,
    asignacion: activa.asignacion,
    registro: activa.recorrido_marcas,
    vigencia: regla.edad,
  };
  if (!avisoDePaso || d.precision == null)
    return {
      edad: efectiva,
      marca,
      contexto,
      adelanto: !avisoDePaso && captura >= ahora && instante > (marcas?.antesDelGesto ?? 0),
    };
  // Comparar la decisión completa, incluida la precisión. Si la ficha vigente ya
  // da el mismo resultado no hay razón para adelantar el siguiente latido.
  const previa = await gpsLlegada(db, uid, activa.id, sesion);
  const origen = { lat: activa.origen_lat, lng: activa.origen_lng };
  const antes =
    previa != null &&
    validaLlegada(regla, metrosEntre(previa, origen), previa.precision_m, previa.edad);
  const ahoraCerca = validaLlegada(regla, metrosEntre(d, origen), d.precision, efectiva / 1000);
  const prueba = antes !== ahoraCerca || (ahoraCerca && (previa?.edad ?? 0) >= regla.edad - 1);
  return { edad: efectiva, prueba, marca, contexto };
}

async function recibirPosicion(
  c: Ctx,
  uid: string,
  db: D1Database,
  ficha: Record<string, unknown>,
  d: LecturaGps,
  guardar: (
    posicion: D1PreparedStatement,
    libre: boolean,
    acreditarLlegada?: PruebaRecogida,
    referencia?: ReferenciaMuestra,
  ) => Promise<boolean>,
  viajeId: string | undefined,
  esLote: boolean,
  avisoDePaso: boolean,
  trabajo: Awaited<ReturnType<typeof trabajoDelConductor>> | null,
) {
  const u = { id: uid };
  // G2: una ubicación que el propio celular marca como simulada no se guarda ni cuenta; queda
  // anotada en el pedido activo para que soporte la vea.
  if (d.simulada || !trabajo) {
    const activo = await db
      .prepare(
        "SELECT id FROM pedidos WHERE repartidor_id = ? AND estado IN ('aceptado','listo','en_camino') LIMIT 1",
      )
      .bind(u.id)
      .first<{ id: string }>();
    if (activo)
      await anotarEvento(db, activo.id, 'gps_simulado', `${d.lat.toFixed(4)},${d.lng.toFixed(4)}`);
    return { ok: true, simulada: true, guardado: false, ...decirConectado(ficha, null) };
  }
  // C-LATIDO-UBICACION: una lectura vieja (el celular reenvía la última que tenía) no es señal
  // nueva. No se guarda ni refresca «última señal»: el cliente ve «señal perdida».
  const lectura = await edadParaLlegada(
    db,
    uid,
    d,
    viajeId,
    esLote,
    avisoDePaso,
    trabajo.recogida,
    c,
  );
  if (lectura == null || lectura.edad > LECTURA_VIEJA_MS)
    return { ok: true, lecturaVieja: true, guardado: false, ...decirConectado(ficha, null) };
  if (lectura.repetida) return { ok: true, guardado: false, ...decirConectado(ficha, null) };
  const { edad, prueba, marca, contexto } = lectura;
  const capturaMs = lectura.capturaMs ?? marca?.efectiva;
  const capturaS = capturaMs == null ? null : Math.floor(capturaMs / 1000);
  const segundos = Math.floor(edad / 1000);
  const desfase = `-${segundos} seconds`;
  // No retroceder la ficha al vaciar una cola anterior a la última señal.
  if (
    segundos > 0 &&
    (capturaS ?? Math.floor(Date.now() / 1000) - segundos) <
      (msDeBase(ficha.ubicacion_en) ?? 0) / 1000
  ) {
    // Repetición del mismo punto: confirmar sin renovar la señal.
    return ficha.lat === d.lat && ficha.lng === d.lng
      ? { ok: true, guardado: false, ...decirConectado(ficha, null) }
      : { ok: true, lecturaVieja: true, guardado: false, ...decirConectado(ficha, null) };
  }
  // C-LLEGUE-QUIETO. Solo adelantar el refresco si la prueba del botón
  // cambia la decisión de esta recogida. El resto conserva el piso habitual.
  const ordinaria = hayQueReescribirPosicion(ficha, d, Date.now(), !trabajo.activo);
  const renovar = prueba || ordinaria;
  const sesion =
    viajeId && d.instanteGps && trabajo.activo && !trabajo.recogida ? sesionRecogida(c) : undefined;
  const relojSalto =
    viajeId && sesion ? relojParaSalto(d, Date.now(), viajeId, uid, sesion) : undefined;
  const { muestras, salto, libre, ocupado, referencia } = await guardarMuestra(
    db,
    u.id,
    d,
    ficha,
    trabajo,
    !!marca && renovar,
    relojSalto,
  );
  const conectado = decirConectado(ficha, ocupado);
  if (salto) {
    // No se mueve la ficha ni cuenta para los hitos; queda anotado en el pedido activo.
    const activo = await db
      .prepare(
        "SELECT id FROM pedidos WHERE repartidor_id = ? AND estado IN ('aceptado','listo','en_camino') LIMIT 1",
      )
      .bind(u.id)
      .first<{ id: string }>();
    if (activo)
      await anotarEvento(db, activo.id, 'gps_salto', `${d.lat.toFixed(4)},${d.lng.toFixed(4)}`);
    return { ok: true, salto: true, guardado: false, ...conectado };
  }
  // El lote aún puede contener tramos no vistos. Los procesa recibirUbicacion
  // sin renovar la ficha, disparar hitos ni publicar otra vez el último punto.
  if (trabajo.repetida) return { ok: true, guardado: false, ...conectado };
  // C-RASTREO-NATIVO: la respuesta dice si la posición quedó GUARDADA (un 200 no lo decía y el motor
  // de Driver lo suponía mal). Sale de lo que la ruta ya hace: el resultado de su propia escritura.
  const ahora = Date.now();
  let guardado = false;
  // Solo si el reloj del teléfono adelanta una lectura quieta más allá de
  // la recepción. Aunque se repita literalmente con la misma edad, jamás
  // puede reaparecer como posterior al gesto. Un único instante, sin posición.
  if (!renovar && lectura.adelanto && marca && contexto)
    await db
      .prepare(
        `UPDATE viajes SET recorrido_marcas=json_set(
        COALESCE(recorrido_marcas,'{"hasta":null,"vistas":[]}'),'$.antesDelGesto',?1)
      WHERE operacion_id=?2 AND estado='asignado' AND unixepoch(asignado_en)=?3
        AND recorrido_marcas IS NOT ?4 AND COALESCE(json_extract(recorrido_marcas,'$.antesDelGesto'),0) < ?1
        AND EXISTS (SELECT 1 FROM operaciones WHERE id=?2 AND conductor_id=?5 AND estado_general='asignada')`,
      )
      .bind(marca.instante, contexto.id, contexto.asignacion, MARCAS_RETIRADAS, u.id)
      .run();
  if (renovar) {
    const aqui = await coberturaParaCuenta(db, u.id, d.lat, d.lng);
    const zona = aqui.estado === 'dentro' ? (aqui.zona?.id ?? null) : null;
    const area = aqui.area?.id ?? null;
    const celda = geohash(d.lat, d.lng);
    // C-ESCRITURAS-GPS. Solo volver a escribir los índices al cambiar de zona, área o celda.
    const ligera = soloPosicion(ficha, zona, area, celda);
    const lugar = ligera
      ? ''
      : 'zona_id = COALESCE(?, zona_id), area_id = COALESCE(?, area_id), geohash = ?, ';
    const parametros = ligera ? [d.lat, d.lng, u.id] : [d.lat, d.lng, zona, area, celda, u.id];
    const reloj = ligera ? '?4' : '?7';
    // En recogida conservar la captura real al cruzar la frontera de un segundo,
    // incluso en la escritura ordinaria. No rejuvenecer la posición al reintentar.
    const hora = capturaS != null ? `datetime(${reloj},'unixepoch')` : `datetime('now', ${reloj})`;
    // La misma asignación y las mismas marcas deben seguir vigentes al escribir.
    const condicion = contexto
      ? ` AND ubicacion_en IS ? AND unixepoch()-${reloj} BETWEEN 0 AND ?
      AND EXISTS (SELECT 1 FROM operaciones o JOIN viajes v ON v.operacion_id=o.id
        WHERE o.id=? AND o.conductor_id=repartidores.usuario_id AND o.estado_general='asignada'
          AND v.estado='asignado' AND unixepoch(v.asignado_en)=? AND v.recorrido_marcas IS ?)`
      : '';
    const vinculo = contexto
      ? [ficha.ubicacion_en, contexto.vigencia, contexto.id, contexto.asignacion, contexto.registro]
      : [];
    guardado = await guardar(
      db
        .prepare(
          `UPDATE repartidores SET lat = ?, lng = ?, ${lugar}ubicacion_en = ${hora}
      WHERE usuario_id = ${ligera ? '?3' : '?6'} AND (ubicacion_en IS NULL OR ubicacion_en <= ${hora})${condicion}`,
        )
        .bind(...parametros, capturaS ?? desfase, ...vinculo),
      libre === true,
      marca,
      referencia,
    );
    // C-DESPACHO-VISITANTE: si cruzó a una zona de otro estado (o volvió al suyo), la visita se pone al
    // día; la misma zona no escribe nada (memoria por instancia).
    if (zona && Number(ficha.conectado) === 1)
      await anotarVisita(c.env, u.id, { conectado: true, zonaId: zona, nueva: false });
  }
  await registrarHitos(c.env, db, u.id, d, muestras).catch((e: unknown) =>
    console.error('hitos', e),
  );
  if (!libre)
    await observar(db, u.id, d, capturaS ?? Math.floor((ahora - edad) / 1000), viajeId).catch(
      (e: unknown) => console.error('seguimiento de llegada', e),
    );
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: marcó «Llegué» y va rodando sin iniciar el viaje.
  if (!libre)
    await vigilarViajeSinIniciar(c.env, db, u.id, d, muestras).catch((e: unknown) =>
      console.error('viaje sin iniciar', e),
    );
  // C-MODO-DESTINO: al llegar a su destino, el modo se apaga solo.
  await revisarLlegadaDestino(db, u.id, d);
  // C-HORA-LLEGADA: la hora de llegada de sus pedidos o viaje en marcha, si toca (como mucho cada
  // 90 s por pedido). Después de responder: el repartidor no espera a Google.
  const llegada = actualizarLlegadas(c.env, db, u.id, { lat: d.lat, lng: d.lng }).catch(
    (e: unknown) => console.error('llegada: no se pudo actualizar', e),
  );
  if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(llegada);
  else await llegada;
  if (guardado) return { ok: true, guardado: true, ...conectado };
  const faltaS = faltaParaGuardarS(ficha, ahora, libre === true);
  return { ok: true, guardado: false, ...(faltaS ? { faltaS } : {}), ...conectado };
}

/**
 * Reparto: cada pedido listo para buscar repartidor se ofrece primero al más CERCANO al restaurante.
 * Si dos están igual de cerca (menos de medio km de diferencia), gana el de nivel más alto.
 * Rechazar o dejar vencer la oferta (60 s) solo la pasa al siguiente: no castiga.
 */
/** `en_turno`: C-TURNOS-REPARTIDOR, está dentro de un turno reservado (tiene prioridad). */
type Libre = {
  id: string;
  lat: number;
  lng: number;
  puntos: number;
  en_turno?: number;
  /** C-REPARTIDOR-DESTACADO */
  destacado?: number;
  /** C-REWARDS-PRIORIDAD: nivel de reputación, solo de los participantes del piloto. */
  nivel_rep?: string | null;
};

const RANGO_NIVEL = new Map([
  ['diamante', 3],
  ['oro', 2],
  ['plata', 1],
]);

/**
 * El orden de las ofertas: a igual tramo de distancia, primero quien está en su turno; después,
 * con la prioridad de Rewards encendida, el de mejor nivel de reputación (C-REWARDS-PRIORIDAD,
 * como Platinum de DoorDash); después el destacado y los puntos; al final, el más cerca.
 */
export function compararLibres(
  a: Libre & { km: number },
  b: Libre & { km: number },
  prioridadNivel: boolean,
): number {
  const rango = (d: Libre) => (prioridadNivel ? (RANGO_NIVEL.get(d.nivel_rep ?? '') ?? 0) : 0);
  return (
    Math.floor(a.km * 2) - Math.floor(b.km * 2) ||
    Number(b.en_turno ?? 0) - Number(a.en_turno ?? 0) ||
    rango(b) - rango(a) ||
    Number(b.destacado ?? 0) - Number(a.destacado ?? 0) ||
    nivelDe(b.puntos).indice - nivelDe(a.puntos).indice ||
    a.km - b.km
  );
}

/** Repartidores libres de una zona (y, si se piden, solo de esas celdas del mapa). */
async function conSaldoParaDirecto<T extends { id: string }>(
  db: D1Database,
  pedidoId: string,
  candidatos: T[],
): Promise<T[]> {
  const fuera: T[] = [];
  for (const d of candidatos) if ((await puedeTomarDirecto(db, pedidoId, d.id)).ok) fuera.push(d);
  return fuera;
}

async function libresEn(
  db: D1Database,
  zonaId: string,
  celdas: string[] | null,
  /** C-FLOTA-PROPIA: solo los repartidores propios de este restaurante (sin mirar zona ni celda). */
  flotaDe?: string,
): Promise<Libre[]> {
  const filtroCeldas =
    celdas && !flotaDe ? `AND d.geohash IN (${celdas.map(() => '?').join(',')})` : '';
  const donde = flotaDe
    ? `d.usuario_id IN (SELECT usuario_id FROM flota_restaurante WHERE restaurante_id = ? AND estado = 'activo')`
    : 'd.zona_id = ?';
  const { results } = await db
    .prepare(
      `SELECT d.usuario_id AS id, d.lat, d.lng, d.puntos, d.destacado,
        CASE WHEN EXISTS (SELECT 1 FROM piloto_participantes pp WHERE pp.usuario_id = d.usuario_id)
          THEN (SELECT rd.nivel_con_gracia FROM reputacion_diaria rd WHERE rd.repartidor_id = d.usuario_id
                ORDER BY rd.fecha DESC LIMIT 1) END AS nivel_rep,
        EXISTS (SELECT 1 FROM turnos_repartidor t WHERE t.repartidor_id = d.usuario_id AND t.estado IN ('programado','activo')
          AND t.inicio <= datetime('now') AND t.fin > datetime('now')) AS en_turno
      FROM repartidores d
      WHERE ${donde} AND d.conectado = 1 AND d.pausado = 0 ${filtroCeldas} AND d.lat IS NOT NULL
      -- C-CONECTADO-REAL: solo quien mandó ubicación en los últimos minutos (antes 10: fantasmas).
      AND d.ubicacion_en > datetime('now','-${MINUTOS_CONECTADO_SIN_UBICACION} minutes')
      AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = d.usuario_id AND p.estado IN ('aceptado','listo','en_camino'))
      AND NOT EXISTS (SELECT 1 FROM ofertas o WHERE o.repartidor_id = d.usuario_id AND o.estado = 'ofrecida')
      AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id)
      AND NOT EXISTS (SELECT 1 FROM ofertas_operacion x WHERE x.conductor_id = d.usuario_id AND x.estado = 'ofrecida')
      AND NOT EXISTS (SELECT 1 FROM preferencias_servicio ps WHERE ps.conductor_id = d.usuario_id AND ps.servicio_id = 'comida' AND ps.activa = 0)`,
    )
    .bind(flotaDe ?? zonaId, ...(flotaDe ? [] : (celdas ?? [])))
    .all<Libre>();
  return results;
}

/** Desvío máximo entre dos entregas para agruparlas (≈ 5 minutos de ciudad). */
const KM_DESVIO_AGRUPAR = 2;

/**
 * Repartidores ocupados que pueden llevar este pedido junto con el que ya tienen: mismo
 * restaurante, el suyo todavía sin recoger, sin oferta abierta, y las dos entregas cerca.
 */
async function agrupablesPara(db: D1Database, pedidoId: string): Promise<Libre[]> {
  const { results } = await db
    .prepare(
      `SELECT d.usuario_id AS id, d.lat, d.lng, d.puntos, q.lat AS q_lat, q.lng AS q_lng, p.lat AS p_lat, p.lng AS p_lng
       FROM pedidos p JOIN pedidos q ON q.restaurante_id = p.restaurante_id AND q.id != p.id
       JOIN repartidores d ON d.usuario_id = q.repartidor_id
       WHERE p.id = ? AND q.estado IN ('aceptado','listo') AND q.repartidor_id IS NOT NULL
       AND d.conectado = 1 AND d.lat IS NOT NULL
       -- C-AGUA-RECARGA: una recarga ocupa al repartidor como UNA operación (nunca se agrupa).
       AND NOT EXISTS (SELECT 1 FROM recargas_pedido rp WHERE rp.pedido_id IN (p.id, q.id))
       AND NOT EXISTS (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = q.id)
       AND NOT EXISTS (SELECT 1 FROM grupos_pedido g WHERE g.pedido_id = q.id)
       AND NOT EXISTS (SELECT 1 FROM ofertas o WHERE o.repartidor_id = d.usuario_id AND o.estado = 'ofrecida')
       AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id AND c.tipo <> 'comida')
       AND NOT EXISTS (SELECT 1 FROM ofertas_operacion x WHERE x.conductor_id = d.usuario_id AND x.estado = 'ofrecida')
       AND NOT EXISTS (SELECT 1 FROM preferencias_servicio ps WHERE ps.conductor_id = d.usuario_id AND ps.servicio_id = 'comida' AND ps.activa = 0)
       LIMIT 10`,
    )
    .bind(pedidoId)
    .all<
      Libre & {
        q_lat: number | null;
        q_lng: number | null;
        p_lat: number | null;
        p_lng: number | null;
      }
    >();
  return results.filter(
    (r) =>
      r.q_lat != null &&
      r.q_lng != null &&
      r.p_lat != null &&
      r.p_lng != null &&
      distanciaKm({ lat: r.q_lat, lng: r.q_lng }, { lat: r.p_lat, lng: r.p_lng }) <=
        KM_DESVIO_AGRUPAR,
  );
}

/**
 * Un pedido que busca repartidor: aceptado o listo, sin repartidor, sin recogida en el local, ya en su
 * hora (C-PEDIDO-PROGRAMADO: uno para más tarde se ofrece desde 45 minutos antes de su franja) y sin
 * una oferta abierta.
 */
const PEDIDO_SIN_REPARTIDOR = `p.estado IN ('aceptado','listo') AND p.repartidor_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = p.id)
      AND (p.programado_para IS NULL OR p.programado_para <= datetime('now', '+45 minutes'))
      AND NOT EXISTS (SELECT 1 FROM ofertas o WHERE o.pedido_id = p.id AND o.estado = 'ofrecida')`;

/**
 * C-MENOS-LLAMADAS y C-PREGUNTA-CORTA: «¿hay algo que vencer o repartir?». Son las dos condiciones con
 * las que repartirOfertas actúa (una oferta vencida o un pedido sin repartidor); sin ninguna, no haría
 * nada. La usan el atajo de las ofertas de comida y la pregunta corta: si cambia cuándo reparte, cambia
 * aquí, en un solo lugar.
 */
export const SQL_HAY_COMIDA_POR_REPARTIR = `(EXISTS (SELECT 1 FROM ofertas WHERE estado = 'ofrecida' AND creada_en < datetime('now', '-${SEGUNDOS_OFERTA} seconds'))
             OR EXISTS (SELECT 1 FROM pedidos p WHERE ${PEDIDO_SIN_REPARTIDOR}))`;

/**
 * C-TURNO-REPARTO: qué pedidos mira esta vuelta (los más cercanos al repartidor libre que pregunta, por
 * turnos entre ciudades y una ventana que avanza sola). Dentro de cada ciudad, por orden de pago.
 */
export async function pedidosDeLaVuelta(db: D1Database, turno: Turno = {}): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.zona_id AS zona, p.pagado_en AS desde, r.lat, r.lng,
              (SELECT valor FROM config WHERE clave = ?) AS turnos
         FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
        WHERE ${PEDIDO_SIN_REPARTIDOR}`,
    )
    .bind(CLAVE_REPARTO_TURNOS)
    .all<EnEspera & { turnos: string | null }>();
  return elegirTurno(results, { ...turno, modo: modoDeReparto(results[0]?.turnos) });
}

export async function repartirOfertas(
  db: D1Database,
  env?: Env,
  /** C-TURNO-REPARTO: el repartidor libre que pregunta (los pedidos cerca de él van primero). */
  turno: Turno = {},
): Promise<void> {
  const { results: vencieron } = await db
    .prepare(
      `UPDATE ofertas SET estado = 'vencida' WHERE estado = 'ofrecida' AND creada_en < datetime('now', ?) RETURNING repartidor_id`,
    )
    .bind(`-${SEGUNDOS_OFERTA} seconds`)
    .all<{ repartidor_id: string }>();
  // C-OFERTAS-SIN-RESPUESTA: la misma regla con los pedidos de comida.
  if (vencieron.length)
    await desconectarSinRespuesta(
      env,
      db,
      vencieron.map((v) => v.repartidor_id),
    ).catch((e: unknown) => console.error('sin respuesta: desconectar (comida)', String(e)));
  // C-TURNO-REPARTO: solo los que le tocan a esta vuelta, en su orden.
  const tocan = await pedidosDeLaVuelta(db, turno);
  const { results: pendientes } = await db
    .prepare(
      `SELECT p.id, p.zona_id, p.pago_repartidor, p.moneda, p.estado, p.aceptado_en, p.tiempo_prep_min, r.lat, r.lng, r.geohash,
        EXISTS (SELECT 1 FROM pagos_comida pc WHERE pc.pedido_id = p.id) AS pago_directo,
        p.lat AS e_lat, p.lng AS e_lng, p.restaurante_id, r.flota_modo, r.flota_respaldo, r.dueno_id, p.flota_aviso_en, p.cliente_id,
        CAST((julianday(p.programado_para) - julianday('now')) * 1440 AS INTEGER) AS min_franja,
        EXISTS (SELECT 1 FROM recargas_pedido rp WHERE rp.pedido_id = p.id) AS recarga
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      WHERE ${PEDIDO_SIN_REPARTIDOR} AND p.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(tocan))
    .all<{
      id: string;
      zona_id: string;
      pago_repartidor: number | null;
      moneda: string | null;
      estado: string;
      aceptado_en: string | null;
      tiempo_prep_min: number | null;
      lat: number | null;
      lng: number | null;
      geohash: string | null;
      e_lat: number | null;
      e_lng: number | null;
      min_franja: number | null;
      restaurante_id: string;
      flota_modo: string | null;
      flota_respaldo: number | null;
      dueno_id: string;
      flota_aviso_en: string | null;
      cliente_id: string;
      pago_directo: number;
      recarga: number;
    }>();
  if (!pendientes.length) return;
  pendientes.sort((a, b) => tocan.indexOf(a.id) - tocan.indexOf(b.id));
  // C-MODERACION: el pedido de un cliente nunca se le ofrece a un repartidor que él bloqueó (ni a
  // uno que lo bloqueó a él). Una consulta por vuelta.
  const bloqueadas = await parejasBloqueadas(
    db,
    pendientes.map((p) => p.cliente_id),
  );
  // C-FLOTA-PROPIA: quién reparte solo para su restaurante.
  const flotas = await flotasActivas(db);
  // C-MODO-DESTINO: quien tiene el modo encendido solo recibe entregas que lo acercan a su destino.
  const destinos = await destinosActivos(db);
  const prioridadNivel = (await leerAjustes(db)).prioridadDespacho;
  // C-ACTUALIZAR-COMO-LOS-GRANDES: solo por debajo de la mínima CRÍTICA no le llega nada nuevo.
  const appVieja = await conductoresConAppVieja(db, env ?? {});
  const ocupados = new Set<string>(appVieja);
  const zonasCatalogo = await zonasDespachoCatalogo(db);
  const memoCatalogo = new Map<string, boolean>();
  pedidos: for (const p of pendientes) {
    // C-REOFERTA-UNICO: quien ya la vio (rechazó, la dejó vencer o la soltó) no la recibe otra
    // vez mientras haya otro a quien ofrecerla; si no hay nadie más, vuelve a ser candidato pasado
    // el respiro (con un solo repartidor el pedido no se queda «Buscando repartidor…» para siempre).
    const { results: yaVistos } = await db
      .prepare(
        "SELECT repartidor_id, creada_en > datetime('now', ?) AS reciente FROM ofertas WHERE pedido_id = ?",
      )
      .bind(`-${SEGUNDOS_OFERTA + RESPIRO_REOFERTA} seconds`, p.id)
      .all<{ repartidor_id: string; reciente: number }>();
    const vistos = new Set(yaVistos.map((v) => v.repartidor_id));
    const recientes = new Set(
      yaVistos.filter((v) => Number(v.reciente) === 1).map((v) => v.repartidor_id),
    );
    let excluir = vistos;
    // Despacho con reloj: solo a quien llegaría cuando la comida esté lista (ni antes a esperar).
    // C-PEDIDO-PROGRAMADO: la comida debe estar lista 15 minutos antes de la franja, no antes.
    // C-COMIDA-PAGO-RESTAURANTE: con pago directo, el conductor se asegura ANTES de que el cliente
    // pague y la cocina no arranca sin ese pago: la oferta sale de inmediato.
    // C-AGUA-RECARGA: la recarga empieza en la casa del cliente (no hay nada que esperar): sale ya.
    const esRecarga = Number(p.recarga) === 1;
    const faltan =
      Number(p.pago_directo) === 1 || esRecarga
        ? 0
        : Math.max(
            minutosParaListo(p.estado, p.aceptado_en, p.tiempo_prep_min),
            p.min_franja == null ? 0 : p.min_franja - 15,
          );
    const noVa = bloqueadas.get(p.cliente_id);
    const ordenar = (libres: Libre[]) =>
      libres
        // C-CUENTA-UNICA-AUTOVIAJE: nadie recibe la oferta de su propio pedido (la base lo frena también).
        .filter(
          (d) =>
            !excluir.has(d.id) && !ocupados.has(d.id) && !noVa?.has(d.id) && d.id !== p.cliente_id,
        )
        .map((d) => {
          // C-AGUA-RECARGA: la primera parada de la recarga es la casa del cliente: se mide hasta allá.
          const ref =
            esRecarga && p.e_lat != null && p.e_lng != null
              ? { lat: Number(p.e_lat), lng: Number(p.e_lng) }
              : p.lat != null && p.lng != null
                ? { lat: p.lat, lng: p.lng }
                : null;
          return { ...d, km: ref ? distanciaKm({ lat: d.lat, lng: d.lng }, ref) : 0 };
        })
        .filter((d) => d.km <= 15 && debeOfrecer(faltan, d.km))
        // C-FLOTA-PROPIA: un repartidor propio solo recibe los pedidos de su restaurante.
        .filter((d) => (flotas.get(d.id) ?? p.restaurante_id) === p.restaurante_id)
        .filter((d) => {
          const destino = destinos.get(d.id);
          if (!destino) return true;
          return (
            p.e_lat != null &&
            p.e_lng != null &&
            acercaAlDestino(d, { lat: Number(p.e_lat), lng: Number(p.e_lng) }, destino)
          );
        })
        // C-TURNOS-REPARTIDOR, C-REWARDS-PRIORIDAD y C-REPARTIDOR-DESTACADO, en ese orden.
        .sort((a, b) => compararLibres(a, b, prioridadNivel));
    // Camino rápido: solo la celda del restaurante y sus 8 vecinas (índice zona + celda).
    // Si ahí no hay nadie libre, se busca en toda la zona. Nunca se cruza de zona.
    let candidatos: (Libre & { km: number })[] = [];
    for (const ronda of recientes.size < vistos.size ? [vistos, recientes] : [vistos]) {
      excluir = ronda;
      // C-FLOTA-PROPIA: primero (o solo) a los repartidores del restaurante. No se mira la
      // habilitación del catálogo (son del restaurante), pero sí el saldo del cobro directo, igual
      // que al aceptar: nunca se ofrece un pedido que después no se va a poder aceptar. El reparto
      // del dinero con flota propia lo decide Richard; hasta entonces vale la regla de siempre.
      const propia = p.flota_modo === 'propia';
      if (propia)
        candidatos = await conSaldoParaDirecto(
          db,
          p.id,
          ordenar(await libresEn(db, p.zona_id, null, p.restaurante_id)),
        );
      if (candidatos.length) {
        // Ya hay a quién ofrecerlo dentro de su flota.
      } else if (propia && Number(p.flota_respaldo) !== 1) {
        // Sin respaldo, nunca cae solo a la red: se le avisa al restaurante, una sola vez por pedido.
        if (!p.flota_aviso_en) {
          const r = await db
            .prepare(
              "UPDATE pedidos SET flota_aviso_en = datetime('now') WHERE id = ? AND flota_aviso_en IS NULL",
            )
            .bind(p.id)
            .run();
          if (env && r.meta.changes > 0)
            // C-AVISOS-IDIOMA: antes salía solo en español.
            await notificar(env, db, { id: p.dueno_id, app: 'restaurante' }, (i) => ({
              ...AVISOS.flotaSinRepartidor(i, p.id.slice(0, 4).toUpperCase()),
              datos: { tipo: 'flota_sin_repartidor', pedidoId: p.id },
            })).catch((e: unknown) => console.error('flota: no se pudo avisar al restaurante', e));
        }
        continue pedidos;
      } else if (!zonasCatalogo.has(String(p.zona_id))) {
        // Fase 2 · cobro directo: solo a quien tiene saldo para la comisión y no pasó el tope de
        // efectivo, revisado EN CADA ETAPA antes de ampliar (C-DESPACHO-SALDO-ETAPAS, ETP-1): un libre
        // sin saldo en la celda del restaurante no tapa a uno con saldo en el resto de la zona.
        candidatos = p.geohash
          ? await conSaldoParaDirecto(
              db,
              p.id,
              ordenar(await libresEn(db, p.zona_id, celdasVecinas(p.geohash))),
            )
          : [];
        if (!candidatos.length)
          candidatos = await conSaldoParaDirecto(
            db,
            p.id,
            ordenar(await libresEn(db, p.zona_id, null)),
          );
        // Agrupar: un repartidor que todavía no recogió otro pedido de este MISMO restaurante y cuya
        // entrega queda cerca de esta (desvío menor a 5 minutos) se lo lleva en el mismo viaje.
        if (!candidatos.length && !esRecarga) candidatos = ordenar(await agrupablesPara(db, p.id));
      } else {
        // C-DESPACHO-CATALOGO (NXT-6, NXT-6x): con el interruptor de la zona encendido, solo quien
        // está activado para Comida según el catálogo, revisado EN CADA ETAPA antes de decidir si se
        // amplía la búsqueda (un no habilitado en la celda no tapa a un habilitado en la zona), junto
        // con el saldo del cobro directo; para en cuanto junta los que hacen falta.
        const cuantos = vistos.size >= RECHAZOS_PARA_ABRIR ? 20 : 1;
        const saldo = async (d: { id: string }) => (await puedeTomarDirecto(db, p.id, d.id)).ok;
        candidatos = p.geohash
          ? await filtrarPorCatalogo(
              db,
              ordenar(await libresEn(db, p.zona_id, celdasVecinas(p.geohash))),
              cuantos,
              memoCatalogo,
              saldo,
            )
          : [];
        if (!candidatos.length)
          candidatos = await filtrarPorCatalogo(
            db,
            ordenar(await libresEn(db, p.zona_id, null)),
            cuantos,
            memoCatalogo,
            saldo,
          );
        if (!candidatos.length && !esRecarga)
          candidatos = await filtrarPorCatalogo(
            db,
            ordenar(await agrupablesPara(db, p.id)),
            cuantos,
            memoCatalogo,
          );
      }
      // C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: una cuenta de prueba en zona de prueba nunca recibe un pedido real.
      candidatos = await quitarPruebaConReales(db, String(p.zona_id), p.cliente_id, candidatos);
      if (candidatos.length) break;
    }
    if (!candidatos.length) continue;
    // C-PAGO-PICO: en una celda con demanda alta, la primera oferta lleva el pago pico (si está
    // encendido y queda presupuesto hoy). Se guarda como bono del pedido y se cobra al entregar.
    const ya = await db
      .prepare('SELECT centavos FROM bonos_pedido WHERE pedido_id = ?')
      .bind(p.id)
      .first<{ centavos: number }>();
    let bono = Number(ya?.centavos ?? 0);
    if (!ya) {
      const pico = await pagoPicoPara(db, String(p.zona_id), p.lat, p.lng);
      if (pico) {
        await db
          .prepare(
            "INSERT OR IGNORE INTO bonos_pedido (pedido_id, centavos, motivo) VALUES (?, ?, 'hora_pico')",
          )
          .bind(p.id, pico)
          .run();
        await anotarEvento(db, p.id, 'pago_pico', `pago pico ${pico}`);
        bono = pico;
      }
    }
    // Oferta abierta: a los 3 rechazos (o vencimientos) se ofrece a todos a la vez con un bono
    // que paga Divoox. Todos los que ya la vieron son rechazos o vencimientos (no hay ofrecida).
    // Si ya llevaba pago pico, el bono de la oferta abierta se le suma.
    let abierta = false;
    if (vistos.size >= RECHAZOS_PARA_ABRIR) {
      // C-TOPES-PAIS: el bono del país de la zona (EE. UU.: el de siempre).
      const extra = (await topesDeZona(db, String(p.zona_id))).topes?.bonoOfertaAbierta ?? 0;
      abierta = extra > 0;
      const r = await db
        .prepare(
          `INSERT INTO bonos_pedido (pedido_id, centavos, motivo) VALUES (?1, ?2, 'oferta_abierta')
           ON CONFLICT(pedido_id) DO UPDATE SET centavos = centavos + ?2, motivo = 'oferta_abierta'
           WHERE motivo <> 'oferta_abierta'`,
        )
        .bind(p.id, extra)
        .run();
      if (r.meta.changes)
        await anotarEvento(db, p.id, 'oferta_abierta', `${vistos.size} rechazos, bono ${extra}`);
      bono = Number(
        (
          await db
            .prepare('SELECT centavos FROM bonos_pedido WHERE pedido_id = ?')
            .bind(p.id)
            .first<{ centavos: number }>()
        )?.centavos ?? 0,
      );
    }
    const elegidos = abierta ? candidatos.slice(0, 20) : candidatos.slice(0, 1);
    for (const elegido of elegidos) {
      ocupados.add(elegido.id);
      // C-TIEMPOS-OPERACION: la distancia al restaurante va en el MISMO INSERT (cero filas de más):
      // de ahí sale la ida prevista del repartidor en la ficha del superadmin.
      await db
        .prepare(
          "INSERT OR REPLACE INTO ofertas (pedido_id, repartidor_id, estado, km) VALUES (?, ?, 'ofrecida', ?)",
        )
        .bind(p.id, elegido.id, Number.isFinite(elegido.km) ? elegido.km : null)
        .run();
      if (env) {
        const km =
          p.lat != null && p.lng != null
            ? distanciaKm(
                { lat: elegido.lat, lng: elegido.lng },
                { lat: Number(p.lat), lng: Number(p.lng) },
              )
            : 0;
        await notificar(env, db, { id: elegido.id, app: 'repartidor' }, (i) =>
          AVISOS.ofertaNueva(
            i,
            formatearMonto(Number(p.pago_repartidor ?? 0) + bono, String(p.moneda ?? 'USD'), i),
            km.toFixed(1),
            String(p.id),
            SEGUNDOS_OFERTA,
          ),
        );
      }
    }
  }
}

/** Aviso al celular del cliente de un pedido, en su idioma. Nunca frena la operación. */
export async function avisarAlCliente(
  env: Env,
  db: D1Database,
  pedidoId: string,
  aviso: (idioma: string, f: { restaurante: string }) => { titulo: string; cuerpo: string },
  /** Con un tipo, el mismo aviso también va por SMS de respaldo (si Twilio está configurado). */
  smsTipo: string | null = null,
) {
  const f = await db
    .prepare(
      'SELECT p.cliente_id, u.idioma, u.telefono, r.nombre AS restaurante FROM pedidos p JOIN usuarios u ON u.id = p.cliente_id JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?',
    )
    .bind(pedidoId)
    .first<{ cliente_id: string; idioma: string; telefono: string | null; restaurante: string }>();
  if (!f) return;
  const texto = aviso(f.idioma, { restaurante: f.restaurante });
  await notificar(env, db, { id: f.cliente_id, app: 'cliente' }, (i) => ({
    ...aviso(i, { restaurante: f.restaurante }),
    datos: { pedidoId },
  }));
  if (smsTipo)
    await enviarSms(env, db, {
      usuarioId: f.cliente_id,
      pedidoId,
      tipo: smsTipo,
      telefono: f.telefono,
      texto: `Divoox: ${texto.titulo}. ${texto.cuerpo}`,
    }).catch((e: unknown) => console.error('sms respaldo', e));
}

/** Aviso al celular del repartidor asignado a un pedido, en su idioma. Nunca frena la operación. */
export async function avisarAlRepartidor(
  env: Env,
  db: D1Database,
  pedidoId: string,
  aviso: (idioma: string, f: { restaurante: string }) => { titulo: string; cuerpo: string },
) {
  const f = await db
    .prepare(
      'SELECT p.repartidor_id, u.idioma, r.nombre AS restaurante FROM pedidos p JOIN usuarios u ON u.id = p.repartidor_id JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.repartidor_id IS NOT NULL',
    )
    .bind(pedidoId)
    .first<{ repartidor_id: string; idioma: string; restaurante: string }>();
  if (!f) return;
  await notificar(env, db, { id: f.repartidor_id, app: 'repartidor' }, (i) => ({
    ...aviso(i, { restaurante: f.restaurante }),
    datos: { pedidoId },
  })).catch((e: unknown) => console.error('aviso al repartidor', e));
}

function conDatosRestaurante(f: FilaPedido) {
  return {
    ...aPedido(f),
    restaurante: {
      nombre: String(f.restaurante_nombre ?? ''),
      direccion: String(f.restaurante_direccion ?? ''),
      telefono: String(f.restaurante_telefono ?? ''),
      lat: f.rest_lat == null ? null : Number(f.rest_lat),
      lng: f.rest_lng == null ? null : Number(f.rest_lng),
      // C-AGUA-RECARGA: Driver dice «Agua» o «Tienda» en vez de «Comida» si no es un restaurante.
      tipo: String(f.restaurante_tipo ?? 'restaurante'),
    },
    // El bono de la oferta abierta se suma a lo que gana (lo paga Divoox al entregar).
    pagoRepartidor: Number(f.pago_repartidor) + Number(f.bono ?? 0),
    bono: Number(f.bono ?? 0),
    // C-PAGO-PICO: «hora_pico» u «oferta_abierta», para que la app diga por qué lleva bono.
    bonoMotivo: (f.bono_motivo as string | null) ?? null,
    distanciaKm: f.distancia_km == null ? null : Number(f.distancia_km),
    // C-DISTANCIA-POR-PAIS: el país del pedido decide millas o kilómetros en la app.
    pais: paisDelCodigoZona(f.zona_id as string | null),
    // Lo que la app del repartidor necesita saber de sus propios pasos.
    verificado: f.h_verificado != null,
    llegoRestaurante: f.h_llego_rest != null,
    llegoCliente: f.h_llego_cli != null,
    // C-DESLIZAR-ENTREGA: la foto de la puerta ya está en el servidor (falta deslizar para cerrar).
    fotoEntregaLista: f.ev_entrega_foto != null,
    noApareceEn: (f.h_no_aparece as string | null) ?? null,
    excepcionUbicacion: (f.excepcion_ubicacion as 'pedida' | 'autorizada' | null) ?? null,
    // Para que el repartidor sepa cuánto falta en cocina (0 = ya está listo).
    minutosParaListo: minutosParaListo(
      String(f.estado),
      (f.aceptado_en as string | null) ?? null,
      f.tiempo_prep_min == null ? null : Number(f.tiempo_prep_min),
    ),
  };
}

operacion.get('/repartidor/ofertas', async (c) => {
  const { u, db, ficha } = await miFicha(c);
  const misOfertas = db
    .prepare(
      `SELECT p.*, ${CON_BONO}, r.nombre AS restaurante_nombre, r.direccion AS restaurante_direccion, r.lat AS rest_lat, r.lng AS rest_lng, r.telefono AS restaurante_telefono, r.tipo_comercio AS restaurante_tipo, o.creada_en AS oferta_en
      FROM ofertas o JOIN pedidos p ON p.id = o.pedido_id JOIN restaurantes r ON r.id = p.restaurante_id
      WHERE o.repartidor_id = ? AND o.estado = 'ofrecida' AND p.repartidor_id IS NULL`,
    )
    .bind(u.id);
  // C-MENOS-LLAMADAS: en un solo viaje a la base, «¿hay algo que vencer o repartir?» y sus ofertas. El
  // reparto corre solo si hay algo (SQL_HAY_COMIDA_POR_REPARTIR); sin nada, no haría nada. Si repartió,
  // se vuelve a leer.
  const [trabajo, mias] = await db.batch([
    db.prepare(`SELECT ${SQL_HAY_COMIDA_POR_REPARTIR} AS hay`),
    misOfertas,
  ]);
  let results = (mias?.results ?? []) as FilaPedido[];
  if (Number((trabajo?.results[0] as { hay?: number } | undefined)?.hay) === 1) {
    // C-TURNO-REPARTO: si está libre y conectado, los pedidos de su ciudad más cercanos a él van primero.
    await repartirOfertas(db, c.env, {
      cerca:
        Number(ficha.conectado) === 1 && ficha.zona_id && ficha.lat != null && ficha.lng != null
          ? { zona: String(ficha.zona_id), lat: Number(ficha.lat), lng: Number(ficha.lng) }
          : null,
    });
    results = (await misOfertas.all<FilaPedido>()).results;
  }
  // Como en DoorDash y Uber: la oferta trae el viaje completo (hasta el local y hasta la casa),
  // los minutos estimados y cuántos artículos lleva, para decidir en 45 segundos con todo a la vista.
  const yo =
    ficha.lat != null && ficha.lng != null
      ? { lat: Number(ficha.lat), lng: Number(ficha.lng) }
      : null;
  // C-PRECIO-PROTAGONISTA y C-BS-EN-MANO: si el cliente paga en mano, cuánto cobra (sin propina), en
  // dólares y, donde aplica, en bolívares con la tasa del pedido; el mismo número del pedido activo.
  // Solo lee (nada se escribe por mirar la oferta). Con tarjeta no hay nada en mano (null). En otra
  // moneda (pesos de Colombia, por ejemplo) va el monto en su moneda, sin bolívares ni aviso de tasa.
  // C-COMIDA-PAGO-RESTAURANTE: con pago directo al restaurante, en mano va solo el envío y el
  // conductor no adelanta nada en el local.
  const pagosOferta = await pagosComidaDe(
    db,
    results.map((f) => String(f.id)),
  );
  const cobros = await Promise.all(
    results.map(async (f) => {
      if (!esDirecto(String(f.metodo_pago ?? 'tarjeta'))) return null;
      const centavos = Math.max(
        0,
        Number(f.total) -
          Number(f.propina ?? 0) -
          Number(pagosOferta.get(String(f.id))?.monto ?? 0) -
          // C-PAGO-DIVIDIDO: lo que cubre el Saldo Divoox no se cobra en mano.
          Number(f.saldo_divoox ?? 0),
      );
      return (
        (await enManoDePedido(db, f, centavos)) ??
        montoEnMano(centavos, String(f.moneda ?? 'USD'), null, null)
      );
    }),
  );
  return c.json({
    ofertas: [
      ...results.map((f, i) => {
        const base = conDatosRestaurante(f);
        const rest =
          base.restaurante.lat != null && base.restaurante.lng != null
            ? { lat: base.restaurante.lat, lng: base.restaurante.lng }
            : null;
        const alLocal = yo && rest ? Math.round(distanciaKm(yo, rest) * 10) / 10 : null;
        const total =
          alLocal != null && base.distanciaKm != null
            ? Math.round((alLocal + base.distanciaKm) * 10) / 10
            : null;
        const viajeAlLocal = alLocal != null ? minutosDeViaje(alLocal) : 0;
        // Si la comida tarda más que el viaje al local, esa espera también cuenta.
        const espera = Math.max(0, (base.minutosParaListo ?? 0) - viajeAlLocal);
        const articulos = base.lineas.reduce((n, l) => n + Number(l.cantidad ?? 1), 0);
        return {
          ...base,
          // C-REFERENCIA-PRIVADA: la referencia, las indicaciones, las alergias y los datos de quien
          // recibe un regalo son para quien acepta. Los demás solo ven a dónde va.
          direccion: sinReferencia(base.direccion),
          notas: '',
          alergias: '',
          paraOtro: null,
          distanciaAlLocalKm: alLocal,
          distanciaTotalKm: total,
          minutosEstimados: total != null ? minutosDeViaje(total) + espera : null,
          articulos,
          ofertaEn: String(f.oferta_en),
          segundos: SEGUNDOS_OFERTA,
          // Cobro en mano (como DiDi y Rappi en efectivo): lo que el repartidor adelanta en el local
          // con su dinero, para que decida ANTES de aceptar.
          adelantoLocal:
            esDirecto(String(f.metodo_pago ?? 'tarjeta')) && !pagosOferta.has(String(f.id))
              ? Number(f.pago_restaurante)
              : 0,
          enManoCobro: cobros.at(i) ?? null,
          // C-PAGO-DIVIDIDO: la oferta dice cuánto por Pago Móvil y cuánto en efectivo.
          partesCobro: partesEnMano({
            enMano: cobros.at(i)?.monto ?? 0,
            metodo: String(f.metodo_pago ?? 'tarjeta'),
            pagoMovilParte: f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
          }),
          pagoComida: ((pc) => (pc ? vistaPagoComida(pc, 'conductor') : null))(
            pagosOferta.get(String(f.id)),
          ),
        };
      }),
    ],
  });
});

/**
 * Fase 3 · La sentencia con la que un repartidor toma un pedido de Comida. Atómica: solo entra si
 * el pedido sigue sin repartidor, si el repartidor sigue con los pedidos que se vieron al decidir
 * (0, o 1 cuando se agrupa) y si no está en una operación de otro servicio. La base además lo
 * cuenta en conductor_ocupacion (y aborta si choca). Candado C-EXCLUSIVIDAD.
 */
export function tomarPedidoComida(
  db: D1Database,
  pedidoId: string,
  repartidorId: string,
  pedidosQueTiene: number,
) {
  return db
    .prepare(
      `UPDATE pedidos SET repartidor_id = ?1 WHERE id = ?2 AND repartidor_id IS NULL AND estado IN ('aceptado','listo')
        AND (SELECT COUNT(*) FROM pedidos q WHERE q.repartidor_id = ?1 AND q.estado IN ('aceptado','listo','en_camino')) = ?3
        AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = ?1 AND c.tipo <> 'comida')`,
    )
    .bind(repartidorId, pedidoId, pedidosQueTiene)
    .run();
}

operacion.post('/repartidor/ofertas/:id/aceptar', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  // C-ACEPTAR-DOBLE-TOQUE: si el pedido ya es suyo (segundo toque o reintento), responde ok antes
  // de mirar la oferta, que ya quedó «aceptada».
  const pedido = await db
    .prepare('SELECT repartidor_id, estado FROM pedidos WHERE id = ?')
    .bind(id)
    .first<{ repartidor_id: string | null; estado: string }>();
  if (pedido?.repartidor_id === u.id && ['aceptado', 'listo', 'en_camino'].includes(pedido.estado))
    return c.json({ ok: true });
  const oferta = await db
    .prepare(
      "SELECT 1 FROM ofertas WHERE pedido_id = ? AND repartidor_id = ? AND estado = 'ofrecida'",
    )
    .bind(id, u.id)
    .first();
  if (!oferta) throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
  // C-RESERVA-POR-VUELTA: si otro ya lo tomó (o dejó de estar para recoger), se le dice sin tocar su
  // saldo ni sus ganancias.
  if (pedido?.repartidor_id && pedido.repartidor_id !== u.id)
    throw new ErrorDatos('Otro repartidor ya tomó este pedido.', undefined, 409);
  if (!['aceptado', 'listo'].includes(String(pedido?.estado)))
    throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
  // Fase 2 · cobro directo: sin saldo para la comisión (o pasado el tope de efectivo) no se acepta.
  const directo = await puedeTomarDirecto(db, id, u.id);
  if (!directo.ok)
    throw new ErrorDatos(
      directo.motivo === 'saldo'
        ? 'Te falta saldo para la comisión de este pedido. Recarga y vuelve a intentar.'
        : 'Llegaste al tope de efectivo del día. Concilia o recarga para seguir con pedidos en efectivo.',
      undefined,
      409,
    );
  const activa = await entregaActiva(db, u.id);
  let grupo: string | null = null;
  if (activa) {
    // Solo se agrupa con un pedido del mismo restaurante que todavía no recogió.
    const nuevo = await db
      .prepare('SELECT restaurante_id FROM pedidos WHERE id = ?')
      .bind(id)
      .first<{ restaurante_id: string }>();
    const puede =
      nuevo?.restaurante_id === String(activa.restaurante_id) &&
      ['aceptado', 'listo'].includes(String(activa.estado)) &&
      !activa.grupo_id;
    if (!puede)
      throw new ErrorDatos('Termina tu entrega actual antes de aceptar otra.', undefined, 409);
    grupo = nuevoId();
  }
  // C-RESERVA-POR-VUELTA: la comisión se aparta en el libro ANTES de tomar el pedido (como en los
  // viajes): un pedido que ya es suyo siempre tiene su comisión apartada. Si no alcanza, 409 y nada
  // cambió; si no se lo queda, vuelve a su saldo (y si la petición se corta, la devuelve el reloj).
  const apartado = await reservarAlAceptar(db, id, u.id);
  // Atómico: si dos tocan a la vez, solo uno se lo lleva. Fase 3: en la MISMA sentencia se
  // exige que el repartidor siga como lo vimos arriba (sin pedido, o con el único que se agrupa)
  // y la base (conductor_ocupacion) aborta si está en una operación de otro servicio.
  let r: D1Result;
  try {
    r = await tomarPedidoComida(db, id, u.id, activa ? 1 : 0);
  } catch (e) {
    if (apartado) await liberarSiNoEsSuyo(db, id, u.id, 'no_tomado');
    if (esConductorOcupado(e))
      throw new ErrorDatos('Termina tu entrega actual antes de aceptar otra.', undefined, 409);
    throw e;
  }
  if (!r.meta.changes) {
    const tomado = await db
      .prepare('SELECT repartidor_id, estado FROM pedidos WHERE id = ?')
      .bind(id)
      .first<{ repartidor_id: string | null; estado: string }>();
    if (tomado?.repartidor_id === u.id) return c.json({ ok: true }); // doble toque: ya es tuyo
    if (apartado) await liberarSiNoEsSuyo(db, id, u.id, 'no_tomado');
    if (tomado && !tomado.repartidor_id && ['aceptado', 'listo'].includes(tomado.estado))
      throw new ErrorDatos('Termina tu entrega actual antes de aceptar otra.', undefined, 409);
    if (tomado && !tomado.repartidor_id)
      throw new ErrorDatos('Esta oferta ya no está disponible.', undefined, 409);
    throw new ErrorDatos('Otro repartidor ya tomó este pedido.', undefined, 409);
  }
  // C-CUPON-DIVOOX: un pedido con regalo de Divoox no lo toma quien lo pidió (su cuenta, teléfono o
  // aparato) ni quien llegó al tope del día; el pedido vuelve a la fila (y su comisión, a su saldo).
  try {
    await tomarRegaloConductor(db, id, u.id, await aparatoDe(c));
  } catch (e) {
    // C-AVISOS-COMIDA: sin aviso — el conductor lo ve en la respuesta de su propio «aceptar».
    await soltarPedido(db, id, u.id, 'regalo de Divoox: no puede tomarlo');
    throw e;
  }
  await contarUsoDestino(db, u.id).catch((error: unknown) =>
    console.error('modo destino: fallo al contar pedido', id, error),
  );
  // C-SALDO-BAJO: si con esta comisión le queda poco saldo, se le avisa una vez.
  if (apartado)
    await revisarSaldoBajo(c.env, db, {
      quien: 'conductor',
      cuentaId: u.id,
      usuarioId: u.id,
      pais: apartado.pais,
      moneda: apartado.moneda,
      porOperacion: apartado.monto,
    });
  // C-COMIDA-PAGO-RESTAURANTE: con el conductor asegurado, el cliente ya puede pagarle la comida al
  // restaurante. Si esto se corta, el vigilante del reloj lo pide en la vuelta siguiente.
  await pedirPagoComida(c.env, db, id).catch(async (e: unknown) => {
    console.error('pago de la comida: pedir el pago', id, e);
    await guardarError(db, 'POST', `pago-comida:pedir:${id}`, e, u.id).catch(() => undefined);
  });
  if (grupo && activa) {
    await db.batch([
      db
        .prepare('INSERT OR REPLACE INTO grupos_pedido (pedido_id, grupo_id) VALUES (?, ?)')
        .bind(String(activa.id), grupo),
      db
        .prepare('INSERT OR REPLACE INTO grupos_pedido (pedido_id, grupo_id) VALUES (?, ?)')
        .bind(id, grupo),
    ]);
    await anotarEvento(db, id, 'agrupado', `con #${String(activa.id).slice(0, 6).toUpperCase()}`);
  }
  // C-GANAR-POR-TIEMPO: si eligió «por tiempo», desde aquí corre su hora activa.
  await anotarPorTiempo(db, id, u.id);
  await db.batch([
    db
      // C-TIEMPOS-OPERACION: cuándo la aceptó, en la MISMA escritura de siempre.
      .prepare(
        "UPDATE ofertas SET estado = 'aceptada', respondida_en = datetime('now') WHERE pedido_id = ? AND repartidor_id = ?",
      )
      .bind(id, u.id),
    // En la oferta abierta la vieron varios: a los demás se les quita.
    db
      .prepare(
        "UPDATE ofertas SET estado = 'vencida' WHERE pedido_id = ? AND estado = 'ofrecida' AND repartidor_id != ?",
      )
      .bind(id, u.id),
  ]);
  const v = await db
    .prepare('SELECT vehiculo_tipo, color, placa FROM repartidor_datos WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ vehiculo_tipo: string; color: string; placa: string }>();
  const vehiculo = [
    v?.color,
    v?.vehiculo_tipo?.replace('_', ' '),
    v?.placa ? `· ${v.placa.slice(-4)}` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  await avisarAlCliente(c.env, db, id, (i) =>
    AVISOS.repartidorAsignado(i, u.nombre.split(' ')[0] ?? '', vehiculo),
  );
  return c.json({ ok: true });
});

operacion.post('/repartidor/ofertas/:id/rechazar', async (c) => {
  const { u, db } = await miFicha(c);
  await db
    .prepare(
      "UPDATE ofertas SET estado = 'rechazada' WHERE pedido_id = ? AND repartidor_id = ? AND estado = 'ofrecida'",
    )
    .bind(c.req.param('id'), u.id)
    .run();
  return c.json({ ok: true });
});

/** La foto que manda el celular y dónde estaba al tomarla (en la dirección: ?lat=…&lng=…). */
export async function leerFoto(c: Ctx) {
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0)
    throw new ErrorDatos('Falta la foto. Tómala y vuelve a intentar.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  const lat = Number(c.req.query('lat'));
  const lng = Number(c.req.query('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    throw new ErrorDatos(
      'Necesitamos tu ubicación para confirmar que estás en el lugar. Revisa que el GPS esté encendido.',
      undefined,
      422,
    );
  return { bytes, tipo, donde: { lat, lng }, bucket: c.env.BUCKET };
}

async function guardarEvidencia(
  db: D1Database,
  foto: Awaited<ReturnType<typeof leerFoto>>,
  pedidoId: string,
  tipo: 'recogida' | 'entrega',
  distanciaM: number | null,
  confirmada: boolean,
  modo: string | null = null,
  nota = '',
) {
  const clave = `evidencias/${pedidoId}/${tipo}-${nuevoId()}`;
  // C-FOTOS-SIN-METADATOS: la foto se guarda limpia; el GPS que traía queda aparte como prueba.
  const { gps } = await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo, {
    cacheControl: 'private, no-store',
  });
  if (gps) await anotarGpsFoto(db, clave, gps);
  await db
    .prepare(
      `INSERT OR REPLACE INTO evidencias (pedido_id, tipo, clave, lat, lng, distancia_m, modo, nota, creada_en, confirmada_en)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ${confirmada ? "datetime('now')" : 'NULL'})`,
    )
    .bind(pedidoId, tipo, clave, foto.donde.lat, foto.donde.lng, distanciaM, modo, nota)
    .run();
}

export const lejos = (metros: number | null) => metros != null && metros > RADIO_LLEGADA_M;
const comoPunto = (lat: unknown, lng: unknown) =>
  lat == null || lng == null ? null : { lat: Number(lat), lng: Number(lng) };

/**
 * Recoger: el repartidor, en el restaurante, toma la foto del pedido cerrado. El pedido NO sale
 * todavía: el restaurante ve la foto en su pantalla y confirma que se lo entregó a esa persona.
 * Así nadie se lleva una bolsa sin dejar rastro. Se puede repetir la foto antes de que confirmen.
 */
operacion.post('/repartidor/pedidos/:id/foto-recogida', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      "SELECT r.lat, r.lng FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.repartidor_id = ? AND p.estado = 'listo'",
    )
    .bind(id, u.id)
    .first<{ lat: number | null; lng: number | null }>();
  if (!p) {
    // C-FOTO-RECOGIDA-REPETIDA: la app reintenta la foto (corte de red, doble toque) y el pedido
    // ya salió con este repartidor: responde como la primera vez, sin escribir nada.
    const salio = await db
      .prepare("SELECT 1 FROM pedidos WHERE id = ? AND repartidor_id = ? AND estado = 'en_camino'")
      .bind(id, u.id)
      .first();
    if (salio)
      return c.json({ ok: true, salio: true, url: `/datos/pedidos/${id}/evidencia/recogida` });
    throw new ErrorDatos('El restaurante todavía no marcó el pedido como listo.', undefined, 409);
  }
  // Cobro directo: sin el pago de la comida registrado (monto, ticket, método), no sale.
  await exigirPagoLocal(db, id);
  const foto = await leerFoto(c);
  const rest = comoPunto(p.lat, p.lng);
  const metros = rest ? metrosEntre(foto.donde, rest) : null;
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no estás en el restaurante. Acércate y vuelve a tomar la foto.',
      undefined,
      409,
    );
  await guardarEvidencia(db, foto, id, 'recogida', metros, false);
  // La foto en el restaurante prueba que llegó (por si el GPS no alcanzó a marcarlo antes).
  const llego = await db
    .prepare("INSERT OR IGNORE INTO hitos_pedido (pedido_id, hito) VALUES (?, 'llego_restaurante')")
    .bind(id)
    .run();
  // C-AVISOS-COMIDA: si el GPS no lo había marcado, el restaurante se entera ahora (una vez).
  if (llego.meta.changes > 0) await avisarPasoComida(c.env, db, id, 'rest_llego');
  await anotarEvento(db, id, 'foto_recogida');
  const verificado = await db
    .prepare("SELECT 1 FROM hitos_pedido WHERE pedido_id = ? AND hito = 'verificado'")
    .bind(id)
    .first();
  if (verificado) await salirEnCamino(c.env, db, id, u.id);
  return c.json({ ok: true, salio: !!verificado, url: `/datos/pedidos/${id}/evidencia/recogida` });
});

/**
 * C-COBRO-DIRECTO-LOCAL: foto del ticket del restaurante (opcional), después de registrar el pago en el
 * local. Queda en el almacén privado; la ven el repartidor, el restaurante, el cliente y soporte.
 */
operacion.post('/repartidor/pedidos/:id/foto-ticket', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      "SELECT 1 FROM pagos_local l JOIN pedidos p ON p.id = l.pedido_id WHERE l.pedido_id = ? AND l.repartidor_id = ? AND p.estado IN ('aceptado','listo','en_camino')",
    )
    .bind(id, u.id)
    .first();
  if (!r)
    throw new ErrorDatos(
      'Primero registra lo que pagaste al restaurante y el importe del ticket.',
      undefined,
      409,
    );
  const foto = await leerFoto(c);
  const clave = `evidencias/${id}/ticket-${nuevoId()}`;
  await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo, {
    cacheControl: 'private, no-store',
  });
  const anterior = await db
    .prepare('SELECT ticket_clave FROM pagos_local WHERE pedido_id = ?')
    .bind(id)
    .first<{ ticket_clave: string | null }>();
  await db
    .prepare('UPDATE pagos_local SET ticket_clave = ? WHERE pedido_id = ?')
    .bind(clave, id)
    .run();
  // Si repitió la foto, la anterior no queda huérfana en el almacén.
  if (anterior?.ticket_clave) await foto.bucket.delete(anterior.ticket_clave);
  await anotarEvento(db, id, 'foto_ticket');
  return c.json({ ok: true, url: `/datos/pedidos/${id}/evidencia/ticket` });
});

/** El restaurante confirma que le entregó el pedido a ese repartidor: ahora sí sale en camino. */
operacion.post('/restaurante/pedidos/:id/confirmar-recogida', async (c) => {
  const rid = await miRestauranteId(c);
  const db = base(c);
  const id = c.req.param('id');
  const ev = await db
    .prepare(
      "SELECT 1 FROM evidencias e JOIN pedidos p ON p.id = e.pedido_id WHERE e.pedido_id = ? AND e.tipo = 'recogida' AND p.restaurante_id = ? AND p.estado = 'listo'",
    )
    .bind(id, rid)
    .first();
  if (!ev)
    throw new ErrorDatos(
      'El repartidor todavía no tomó la foto del pedido. Pídele que la tome en su app.',
      undefined,
      409,
    );
  await exigirPagoLocal(db, id);
  await salirEnCamino(c.env, db, id, rid);
  // Cobro directo: al confirmar la entrega, el restaurante confirma también que le pagaron.
  await confirmarPagoLocalRestaurante(db, id, rid);
  return c.json({ ok: true });
});

/**
 * El repartidor escanea el código QR de la pantalla del restaurante (o escribe los 4 caracteres
 * del número): la app comprueba que es el pedido correcto. Con el código verificado, la foto de
 * la bolsa hace salir el pedido sin que el restaurante tenga que tocar nada.
 */
operacion.post('/repartidor/pedidos/:id/verificar', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const { codigo } = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(1).max(80) }));
  const p = await db
    .prepare(
      "SELECT id, estado FROM pedidos WHERE id = ? AND repartidor_id = ? AND estado IN ('listo','aceptado','en_camino')",
    )
    .bind(id, u.id)
    .first<{ id: string; estado: string }>();
  if (!p) throw new ErrorDatos('Este pedido no está contigo.', undefined, 409);
  const limpio = codigo.replace(/^tumbite:pedido:/i, '').trim();
  const correcto = limpio === p.id || limpio.toUpperCase() === p.id.slice(0, 4).toUpperCase();
  if (!correcto)
    throw new ErrorDatos(
      'Ese código no es de este pedido. Escanea el de la pantalla del restaurante.',
      'codigo',
      409,
    );
  // C-QR-UNA-VEZ: la cámara puede leer el código dos veces; si ya salió con él, es ok y no escribe.
  if (p.estado === 'en_camino') return c.json({ ok: true, correcto: true, salio: true });
  await db
    .prepare("INSERT OR IGNORE INTO hitos_pedido (pedido_id, hito) VALUES (?, 'verificado')")
    .bind(id)
    .run();
  // Si la foto de la bolsa ya estaba tomada, con el código verificado el pedido sale ya.
  const conFoto = await db
    .prepare("SELECT 1 FROM evidencias WHERE pedido_id = ? AND tipo = 'recogida'")
    .bind(id)
    .first();
  if (conFoto) await salirEnCamino(c.env, db, id, u.id);
  return c.json({ ok: true, correcto: true, salio: !!conFoto });
});

/**
 * Entregado: solo en la puerta (a menos de 200 m de la dirección) y con la foto de la entrega.
 * Se acredita a cada billetera, una sola vez (el libro no permite repetir pedido + concepto).
 */
/**
 * «No puedo confirmar mi ubicación»: el GPS no da en la puerta (edificio, túnel, celular viejo). El
 * repartidor explica por qué, soporte lo autoriza desde el panel y queda quién y cuándo. Solo con
 * la autorización se puede entregar sin la comprobación del GPS.
 */
operacion.post('/repartidor/pedidos/:id/no-puedo-confirmar', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const d = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(5).max(300) }));
  const p = await db
    .prepare(
      "SELECT r.nombre AS restaurante FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.repartidor_id = ? AND p.estado = 'en_camino'",
    )
    .bind(id, u.id)
    .first<{ restaurante: string }>();
  if (!p) throw new ErrorDatos('Este pedido no está en camino contigo.', undefined, 409);
  await db
    .prepare(
      'INSERT INTO excepciones_ubicacion (pedido_id, motivo) VALUES (?, ?) ON CONFLICT(pedido_id) DO UPDATE SET motivo = excluded.motivo',
    )
    .bind(id, d.motivo)
    .run();
  await anotarEvento(db, id, 'ubicacion_sin_confirmar', d.motivo);
  const corto = id.slice(0, 6).toUpperCase();
  for (const para of await correosEquipo(c.env, 'pedidos'))
    await enviarCorreo(c.env, {
      de: 'avisos',
      para,
      asunto: `Pedido #${corto}: el repartidor no puede confirmar su ubicación`,
      texto: `El repartidor del pedido #${corto} de ${p.restaurante} pide entregar sin la comprobación del GPS. Motivo: «${d.motivo}». Revísalo en el panel (Pedidos → #${corto}) y autoriza si corresponde.`,
    }).catch((e: unknown) => console.error('excepción ubicación: correo', e));
  return c.json({ ok: true, estado: 'pedida' });
});

/**
 * C-DESLIZAR-ENTREGA (15 nov 2026, como DoorDash Dasher y Uber Driver): la foto de la puerta se
 * sube sola y queda como evidencia de la entrega, SIN cerrar el pedido. El cierre es el
 * deslizador «Desliza para completar la entrega» (POST …/entregado con modo «puerta»), que exige
 * esta foto y la llegada confirmada por el GPS. Si la vuelve a tomar, reemplaza la anterior.
 */
operacion.post('/repartidor/pedidos/:id/foto-entrega', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      "SELECT p.*, (SELECT clave FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega') AS clave_vieja FROM pedidos p WHERE p.id = ? AND p.repartidor_id = ? AND p.estado = 'en_camino'",
    )
    .bind(id, u.id)
    .first<Record<string, unknown>>();
  if (!p) throw new ErrorDatos('Este pedido no está en camino contigo.', undefined, 409);
  if (lineasConEdad(p))
    throw new ErrorDatos(
      'Este pedido tiene productos para mayores de 21: entrégalo en mano y revisa el documento.',
      'edad',
      409,
    );
  await sinFotoConPin(db, id);
  const foto = await leerFoto(c);
  const casa = comoPunto(p.lat, p.lng);
  const metros = casa ? metrosEntre(foto.donde, casa) : null;
  await guardarEvidencia(db, foto, id, 'entrega', metros, false, 'puerta', '');
  // La foto anterior (si la volvió a tomar) no se queda huérfana en el almacén.
  const vieja = String(p.clave_vieja ?? '');
  if (vieja)
    await foto.bucket
      .delete(vieja)
      .catch((e: unknown) => console.error('foto de entrega vieja: no se borró', e));
  return c.json({ ok: true, url: `/datos/pedidos/${id}/evidencia/entrega`, metros });
});

operacion.post('/repartidor/pedidos/:id/entregado', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      `SELECT p.*, ${CON_HITOS}, ${CON_EXCEPCION}, ${CON_BONO}, r.dueno_id, (SELECT modo FROM preferencias_entrega pe WHERE pe.pedido_id = p.id) AS entrega FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ? AND p.repartidor_id = ? AND p.estado = 'en_camino'`,
    )
    .bind(id, u.id)
    .first<Record<string, unknown>>();
  if (!p) {
    // C-ENTREGA-REINTENTO (28 oct 2026, visto en el recorrido del sitio de pruebas): si la
    // respuesta se perdió y la app reintenta, el pedido ya está entregado por ESTE repartidor:
    // se responde igual que la primera vez, no con un error que lo hace dudar en la puerta.
    const ya = await db
      .prepare("SELECT 1 FROM pedidos WHERE id = ? AND repartidor_id = ? AND estado = 'entregado'")
      .bind(id, u.id)
      .first();
    if (ya) {
      // C-COBRO-SEGUNDO-PLANO: el reintento también empuja el cobro si quedó pendiente (liquidar
      // reclama la liquidación: si ya se cobró o alguien la está cobrando, no hace nada).
      await liquidar(c.env, db, id).catch((e: unknown) =>
        console.error('entrega repetida: el cobro queda para el reloj', id, e),
      );
      return c.json({ ok: true, yaEntregado: true, url: `/datos/pedidos/${id}/evidencia/entrega` });
    }
    throw new ErrorDatos('Este pedido no está en camino contigo.', undefined, 409);
  }
  // Mayoría de edad: si algún plato lo exige, solo en mano y con el documento revisado.
  const requiereEdad = lineasConEdad(p);
  // En la puerta: con foto. En mano: sin foto (el cliente lo recibió). En lugar seguro: foto y nota,
  // después de avisar que el cliente no aparece y esperar 5 minutos.
  // C-FOTO-ENTREGA-IPHONE: en el iPhone la foto sale de la cámara sin tipo y llega como
  // «application/octet-stream». Todo lo que no es JSON es la foto; leerFoto revisa sus bytes.
  const esFoto = !(c.req.header('content-type') ?? '').toLowerCase().includes('json');
  const modoPedido = String(c.req.query('modo') ?? '');
  // C-CLIENTE-AUSENTE: «el cliente no apareció» se cierra con una foto del lugar como constancia;
  // la comida no se deja (con PIN, con edad o en efectivo nunca se deja sin entregar).
  const ausente = esFoto && modoPedido === 'ausente';
  if (requiereEdad && esFoto && !ausente)
    throw new ErrorDatos(
      'Este pedido tiene productos para mayores de 21: entrégalo en mano y revisa el documento.',
      'edad',
      409,
    );
  let donde: { lat: number; lng: number };
  let modo: 'puerta' | 'mano' | 'seguro' | 'ausente';
  let nota = String(c.req.query('nota') ?? '')
    .trim()
    .slice(0, 300);
  let foto: Awaited<ReturnType<typeof leerFoto>> | null = null;
  if (esFoto) {
    // C-PIN-SIN-FOTO: la foto no salta el PIN; la de «no apareció» no entrega nada.
    if (!ausente) await sinFotoConPin(db, id);
    foto = await leerFoto(c);
    // C-DESLIZAR-SIEMPRE (16 nov 2026, pedido 407F de Richard): en el sitio de pruebas la foto de la
    // puerta sola ya no cierra (solo lo hacía una app de pruebas vieja, sin el deslizador). Se guarda
    // como la foto de la entrega, sin confirmar, y se pide instalar la app nueva. En producción el
    // camino viejo sigue hasta que todas las versiones de tienda traigan el deslizador.
    if (!modoPedido && entornoDe(c.req.url) === 'pruebas') {
      const casaVieja = comoPunto(p.lat, p.lng);
      const vieja = await db
        .prepare("SELECT clave FROM evidencias WHERE pedido_id = ? AND tipo = 'entrega'")
        .bind(id)
        .first<{ clave: string }>();
      await guardarEvidencia(
        db,
        foto,
        id,
        'entrega',
        casaVieja ? metrosEntre(foto.donde, casaVieja) : null,
        false,
        'puerta',
        '',
      );
      if (vieja?.clave)
        await foto.bucket
          .delete(vieja.clave)
          .catch((e: unknown) => console.error('foto de entrega vieja: no se borró', e));
      throw new ErrorDatos(MENSAJE_APP_PRUEBAS_VIEJA, 'version', 409);
    }
    donde = foto.donde;
    modo = ausente ? 'ausente' : modoPedido === 'seguro' ? 'seguro' : 'puerta';
  } else {
    const d = await leerCuerpo(
      c,
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        /** «mano»: lo recibió el cliente. «puerta»: el deslizador, con la foto ya subida (C-DESLIZAR-ENTREGA). */
        modo: z.enum(['mano', 'puerta']),
        nota: z.string().trim().max(300).default(''),
        pin: z.string().trim().optional(),
        /** El repartidor revisó el documento y la persona es mayor de 21 (solo si el pedido lo exige). */
        mayorEdad: z.boolean().optional(),
        /** Qué documento vio y sus últimos 4 dígitos, y quién recibió: la «firma» de una entrega con edad (punto 24). */
        documento: z.enum(['licencia', 'pasaporte', 'otro']).optional(),
        documentoUltimos4: z
          .string()
          .regex(/^\d{4}$/)
          .optional(),
        // C-CASILLA-CON-SU-TIPO: quien recibe es una persona (letras, sin @ ni números).
        nombreRecibe: zNombreOpcional().optional(),
      }),
    );
    if (requiereEdad && d.mayorEdad !== true)
      throw new ErrorDatos(
        'Revisa el documento de quien recibe y confirma que es mayor de 21 antes de entregar.',
        'edad',
        409,
      );
    if (requiereEdad && (!d.documento || !d.documentoUltimos4 || !d.nombreRecibe))
      throw new ErrorDatos(
        'Escribe el tipo de documento, sus últimos cuatro dígitos y el nombre de quien recibe.',
        'edad',
        409,
      );
    if (d.modo === 'puerta') {
      // C-DESLIZAR-ENTREGA (como DoorDash y Uber): primero la foto en la puerta, después deslizar.
      if (requiereEdad)
        throw new ErrorDatos(
          'Este pedido tiene productos para mayores de 21: entrégalo en mano y revisa el documento.',
          'edad',
          409,
        );
      await sinFotoConPin(db, id);
      const ya = await db
        .prepare(
          "SELECT 1 FROM evidencias WHERE pedido_id = ? AND tipo = 'entrega' AND clave <> ''",
        )
        .bind(id)
        .first();
      if (!ya)
        throw new ErrorDatos('Primero toma la foto de la entrega en la puerta.', 'foto', 409);
    }
    donde = { lat: d.lat, lng: d.lng };
    modo = d.modo;
    nota = requiereEdad
      ? `${d.nota ? `${d.nota} · ` : ''}ID ${d.documento} ••${d.documentoUltimos4} · recibió ${d.nombreRecibe}`
      : d.nota;
    // Si el cliente pidió PIN, quien recibe se lo da al repartidor; sin PIN correcto no se entrega.
    await verificarPinEntrega(
      db,
      id,
      d.pin,
      'El PIN no es correcto. Pídeselo a quien recibe el pedido: está en su app.',
    );
  }
  const casa = comoPunto(p.lat, p.lng);
  const metros = casa ? metrosEntre(donde, casa) : null;
  if (lejos(metros))
    throw new ErrorDatos(
      'Todavía no llegas a la dirección de entrega. El botón se activa cuando estés en la puerta.',
      undefined,
      409,
    );
  // GPS serio: la llegada la confirman dos lecturas precisas (hito «llegó»), o soporte autorizó la
  // excepción «No puedo confirmar mi ubicación». Un punto suelto no alcanza.
  if (p.h_llego_cli == null && p.excepcion_ubicacion !== 'autorizada')
    throw new ErrorDatos(
      'Todavía no confirmamos tu ubicación en la puerta. Espera unos segundos con el GPS encendido o pide la excepción a soporte.',
      'gps',
      409,
    );
  // C-COBRO-DIRECTO: un pedido que se cobra en mano no se deja en un lugar seguro sin cobrar (como
  // los pedidos en efectivo de DoorDash). Si el cliente no aparece, el camino es «No pagó».
  if (modo === 'seguro' && esDirecto(String(p.metodo_pago ?? 'tarjeta')))
    throw new ErrorDatos(
      'Este pedido se cobra en mano: no se puede dejar sin entregarlo. Si el cliente no aparece, toca «El cliente no pagó».',
      undefined,
      409,
    );
  if (modo === 'ausente' && esDirecto(String(p.metodo_pago ?? 'tarjeta')))
    throw new ErrorDatos(
      'Este pedido se cobra en mano: si el cliente no aparece, toca «El cliente no pagó».',
      undefined,
      409,
    );
  if (modo === 'seguro' || modo === 'ausente') {
    const aviso = msDeBase(p.h_no_aparece);
    const espera = minutosEsperaAusente(c.env);
    if (aviso == null || Date.now() - aviso < espera * 60_000)
      throw new ErrorDatos(
        `Primero avisa que el cliente no aparece y espera ${espera} minutos.`,
        undefined,
        409,
      );
    if (modo === 'seguro' && !nota)
      throw new ErrorDatos('Escribe dónde dejaste el pedido.', 'nota', 422);
  }
  if (foto) await guardarEvidencia(db, foto, id, 'entrega', metros, true, modo, nota);
  else if (modo === 'puerta')
    await db
      .prepare(
        "UPDATE evidencias SET modo = 'puerta', nota = ?, distancia_m = ?, confirmada_en = datetime('now') WHERE pedido_id = ? AND tipo = 'entrega' AND clave <> ''",
      )
      .bind(nota, metros, id)
      .run();
  else
    await db
      .prepare(
        "INSERT OR REPLACE INTO evidencias (pedido_id, tipo, clave, lat, lng, distancia_m, modo, nota, confirmada_en) VALUES (?, 'entrega', '', ?, ?, ?, ?, ?, datetime('now'))",
      )
      .bind(id, donde.lat, donde.lng, metros, modo, nota)
      .run();
  // C-COBRO-AL-ENTREGAR: primero se REGISTRA la entrega (con su liquidación y los abonos, en un
  // lote), después se cobra. Si Stripe falla, la entrega ya quedó y el reloj termina el cobro.
  const pi = String(p.stripe_pago ?? '');
  const inicial = await estadoInicial(db, id, pi);
  // C-GANAR-POR-TIEMPO: en modo «por tiempo», lo que falte para la hora activa garantizada se
  // suma al bono del pedido (mismo camino que el pago pico; la conciliación ya lo cuenta).
  const porTiempo = await completarPorTiempo(
    db,
    id,
    u.id,
    Number(p.envio) + Number(p.complemento),
    Number(p.bono ?? 0),
    Number(p.distancia_km ?? 0),
  );
  // Lo que gana el repartidor: envío + complemento + el bono (oferta abierta, hora pico, por tiempo).
  const entrega = Number(p.envio) + Number(p.complemento) + Number(p.bono ?? 0) + porTiempo;
  try {
    await db.batch([
      sentenciaLiquidacion(db, id, pi, Number(p.total), inicial),
      db
        // Sin condición de estado A PROPÓSITO: si soporte canceló el pedido entre la lectura y este
        // lote, el disparador de transiciones rechaza cancelado → entregado y el lote ENTERO se
        // deshace (ni liquidación, ni abonos, ni puntos). Con «AND estado = 'en_camino'» el UPDATE
        // no cambiaba nada y el resto del lote abonaba igual.
        .prepare(
          "UPDATE pedidos SET estado = 'entregado', entregado_en = datetime('now') WHERE id = ?",
        )
        .bind(id),
      anotarEstado(db, id, 'entregado', u.id),
      // Fase 2 · cobro directo: el dinero nunca pasó por Divoox (el cliente le pagó al repartidor y
      // él al restaurante en el local): no se acreditan bolsillos; la conciliación lo deja en el libro.
      ...(esDirecto(String(p.metodo_pago ?? 'tarjeta'))
        ? []
        : [
            db
              .prepare(
                "INSERT OR IGNORE INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, 'venta')",
              )
              .bind(nuevoId(), p.dueno_id, id, Number(p.pago_restaurante)),
            db
              .prepare(
                "INSERT OR IGNORE INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, 'entrega')",
              )
              .bind(nuevoId(), u.id, id, entrega),
            db
              .prepare(
                "INSERT OR IGNORE INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, 'propina')",
              )
              .bind(nuevoId(), u.id, id, Number(p.propina)),
          ]),
      // C-ANUNCIOS: si el pedido llegó desde un anuncio, se le cobra al restaurante al entregar.
      ...sentenciasCobroAnuncio(db, id, String(p.dueno_id), nuevoId()),
    ]);
  } catch (e) {
    if (esEntregaRepetida(e)) throw new ErrorDatos('Este pedido ya se entregó.', undefined, 409);
    if (String(e).includes('transicion_de_pedido_no_permitida'))
      throw new ErrorDatos('Este pedido ya cambió de estado.', undefined, 409);
    throw e;
  }
  // C-COBRO-SEGUNDO-PLANO: el cobro va primero, enseguida del lote (lo demás no lo hace esperar).
  await liquidar(c.env, db, id).catch((e: unknown) =>
    console.error('entrega: el cobro queda para el reloj', id, e),
  );
  // C-PUNTOS-POR-COMISION: la comisión que se acaba de cobrar con su saldo se vuelve puntos.
  await acreditarPuntos(db, u.id).catch((e: unknown) =>
    console.error('puntos: al entregar (los pone la vuelta del reloj)', id, e),
  );
  // C-REFERIDOS: si era el primer pedido de un amigo invitado, quien lo invitó recibe su crédito.
  await premiarReferidoDelPedido(db, id).catch((e: unknown) =>
    console.error('referidos: crédito de quien invitó', id, e),
  );
  if (modo === 'ausente') await cerrarComoAusente(c.env, db, id, u, nota);
  else {
    await avisarAlCliente(c.env, db, c.req.param('id'), (i) => AVISOS.entregado(i));
    await whatsappPasoComida(c.env, db, c.req.param('id'), 'entregado');
    // C-CORREO-ENTREGA: el correo con la foto; si falla, la entrega ya quedó (queda en el canario).
    await correoDeEntrega(c.env, db, id).catch((e: unknown) =>
      console.error('correo de entrega', id, e),
    );
  }
  // Fase 2 · cobro directo: si el cobro ya estaba confirmado, la conciliación cierra aquí.
  await conciliarPedidoDirecto(db, id).catch((e: unknown) =>
    console.error('conciliación directa', e),
  );
  return c.json({ ok: true, url: `/datos/pedidos/${id}/evidencia/entrega` });
});

// ======================= Reloj externo =======================

/**
 * YaDominios Cloud no tiene tareas programadas: un reloj de afuera (GitHub Actions, cada 5 min)
 * llama aquí con el secreto. Hoy: vencer ofertas viejas y repartir las pendientes aunque ningún
 * repartidor haya abierto la app. Sin secreto configurado, la ruta no existe para nadie.
 */
operacion.post('/reloj', async (c) => {
  if (!(await traeSecretoReloj(c.req.header('x-reloj-secreto'), c.env.RELOJ_SECRETO)))
    throw new ErrorDatos('No encontrado.', undefined, 404);
  if (relojEnPausa(c.req.url)) return c.json({ ok: true, pausado: true });
  // C-ESTADO-MEDIDO: el reloj de producción (desde fuera) trae lo que vieron sus sondas de la web.
  const sondas = c.req.header('x-sondas');
  if (sondas) (await import('../estadoPublico')).recibirSondas(sondas);
  // C-CAMILA-AUDIO-SIN-ESPERA: aparte de las tareas, sin demorarlas.
  await (await import('../camila/percepcion/enCurso')).audiosConElReloj(c);
  // Comparte el candado por minuto con el reloj nuevo (/datos/interno/reloj): si los dos llegan
  // en el mismo minuto, las tareas corren una sola vez (C-RELOJ-UNA-VEZ).
  return c.json(
    await correrRelojUnaVez(
      // Rewards (modo sombra) necesita saber en qué sitio corre el reloj: solo actúa en pruebas.
      { ...c.env, ENTORNO_RELOJ: entornoDe(c.req.url) } as Env,
      base(c),
      new Date().toISOString().slice(0, 16),
      'github',
    ),
  );
});

/**
 * La limpieza diaria corre en la primera vuelta del día desde las 04:00 UTC (LECT-3: antes solo en
 * la ventana exacta «AAAA-MM-DDT04:00», que con GitHub solo casi nunca caía).
 */
export const esVueltaDeLimpieza = (ventana: string, anterior?: string) =>
  esPrimeraDelDia(ventana, anterior ?? `${ventana.slice(0, 10)}T03:59`);

/** LECT-3: la fila de detalle de una vuelta (solo si falló, si escribió algo o es el latido). */
async function anotarVuelta(db: D1Database, clave: string, tarea: string, resultado: string) {
  await db
    .prepare(
      `INSERT INTO tareas_programadas (clave, tarea, terminada_en, resultado) VALUES (?, ?, datetime('now'), ?)
       ON CONFLICT(clave) DO UPDATE SET terminada_en = excluded.terminada_en, resultado = excluded.resultado`,
    )
    .bind(clave, tarea, resultado.slice(0, 2000))
    .run();
}

/**
 * Corre las tareas del reloj UNA vez por minuto, venga de donde venga (reloj actual de GitHub o
 * Worker externo). LECT-3 (13 nov 2026): el minuto se toma en UNA fila fija de `config` con una
 * sola sentencia atómica (`tomarMinuto`): el segundo que llega en el mismo minuto no corre nada.
 * Una vuelta ociosa escribe solo esa fila; la de `tareas_programadas` queda si falló, si sus
 * tareas escribieron algo, y una vez por hora (el latido).
 */
export async function correrRelojUnaVez(
  env: Env,
  db: D1Database,
  ventana: string,
  origen: 'github' | 'externo',
  /** Solo para las pruebas: otra lista de tareas y otro nombre (la salud solo mira «reloj»). */
  prueba?: { tareas: readonly TareaReloj[]; tarea: string; horaPico?: boolean },
) {
  const tarea = prueba?.tarea ?? 'reloj';
  const clave = `${tarea}:${ventana}`;
  // C-RELOJ-UNA-VEZ: una escritura atómica por minuto en una sola fila. El segundo que llega en
  // ese minuto (GitHub o Cloudflare, o un reintento en otro aislado) no corre nada.
  const marcadas = await tomarMinuto(db, tarea, ventana, origen);
  if (!marcadas) return { ok: true as const, yaHecho: true as const, ventana };
  // La vuelta anterior: la más nueva de las marcadas que sea más vieja que esta.
  const anterior = marcadas.find((v) => v.ventana < ventana)?.ventana;
  // La primera vuelta de la hora deja el latido en tareas_programadas y hace la limpieza diaria.
  const deLaHora = esPrimeraDeLaHora(ventana, anterior);
  // C-RELOJ-HORARIAS: las de cada minuto siempre; después, con tiempo contado, las periódicas
  // que no corrieron en su turno (hora o media hora). Lo que no cabe queda para la vuelta siguiente.
  const inicio = Date.now();
  const lista = prueba?.tareas ?? TAREAS_RELOJ;
  // Las vueltas de prueba solo espacian si la prueba lo pide (sus horas son de antes de la regla).
  const espaciar = !prueba || prueba.horaPico === true;
  const marcas = await leerMarcasPeriodicas(db, tarea);
  const todasPeriodicas = lista.filter((t): t is TareaReloj & { cada: 'hora' | 'media_hora' } =>
    Boolean(t.cada),
  );
  // C-RELOJ-SIEMBRA: la que no tiene marca nace con el turno anterior (una escritura, solo si falta
  // alguna): le sigue tocando correr ahora y el canario no la da por atrasada mientras espera.
  const faltan = Object.fromEntries([
    ...todasPeriodicas
      .filter((t) => marcas[t.nombre] === undefined)
      .map((t) => [t.nombre, turnoPrevioDe(t.cada, ventana)]),
    // C-RELOJ-FONDO: el fondo también lleva marca (la hora en que corrió), para que el canario vea
    // si se queda sin turno hora tras hora.
    ...lista
      .filter((t) => !t.cada && t.fondo && marcas[t.nombre] === undefined)
      .map((t) => [t.nombre, turnoPrevioDe('hora', ventana)]),
  ]);
  await sembrarMarcasPeriodicas(db, tarea, faltan);
  // C-RELOJ-MEDIA-PRIMERO: de las que les toca, primero las de media hora (su turno dura la mitad)
  // y, dentro de cada grupo, la que lleva más tiempo sin correr. Así una pasada lenta no deja para
  // después de la media hora a las del final de la lista.
  // C-RELOJ-TURNO-PERDIDO: la que perdió su turno anterior entero no espera otra vez su minuto: se
  // recupera en esta vuelta. Una sola por vuelta (la de media hora y más atrasada primero), para no
  // juntar las pesadas que C-RELOJ-ESCALONADO separó; las demás, en las vueltas siguientes.
  const recupera = todasPeriodicas
    .filter((t) => !yaEsSuMinuto(t, ventana) && perdioTurno(marcas[t.nombre], t.cada, ventana))
    .sort(
      (a, b) =>
        Number(b.cada === 'media_hora') - Number(a.cada === 'media_hora') ||
        ((marcas[a.nombre] ?? '') < (marcas[b.nombre] ?? '') ? -1 : 1),
    )[0];
  const periodicas = todasPeriodicas
    // C-RELOJ-ESCALONADO: cada pesada en su minuto, no todas en la primera vuelta de la hora.
    .filter(
      (t) =>
        t === recupera ||
        (lePeriodicaToca(marcas[t.nombre], turnoDe(t.cada, ventana)) && yaEsSuMinuto(t, ventana)),
    )
    .map((t, i) => ({ t, i, marca: marcas[t.nombre] ?? faltan[t.nombre] ?? '' }))
    .sort(
      (a, b) =>
        Number(b.t.cada === 'media_hora') - Number(a.t.cada === 'media_hora') ||
        (a.marca < b.marca ? -1 : a.marca > b.marca ? 1 : a.i - b.i),
    )
    .map((x) => x.t);
  // C-RELOJ-FONDO: el trabajo de fondo (lento y sin apuro) va al final y solo si ninguna periódica
  // se quedó sin turno en esta vuelta; antes, la relectura de fotos corría cada minuto ANTES de las
  // periódicas, se comía el tiempo de la vuelta y dejó 18 horarias sin correr (13 dic 2026).
  let quedoPeriodica = false;
  const tareas: TareaReloj[] = [
    // C-RELOJ-HORA-PICO: en hora pico, las que no son de dinero ni despacho, cada cinco minutos.
    ...lista.filter((t) => !t.cada && !t.fondo && (!espaciar || cadaMinutoLeToca(t, ventana))),
    ...periodicas.map((t) => {
      // La recuperada anota el turno que perdió: el de ahora lo corre después, en su minuto.
      const turno = t === recupera ? turnoPrevioDe(t.cada, ventana) : turnoDe(t.cada, ventana);
      return {
        ...t,
        correr: async (e: Env, d: D1Database) => {
          if (Date.now() - inicio > TIEMPO_PERIODICAS_MS) {
            quedoPeriodica = true;
            return { aplazada: true };
          }
          await marcarPeriodica(db, tarea, t.nombre, turno);
          return t.correr(e, d);
        },
      };
    }),
    ...lista
      .filter((t) => !t.cada && t.fondo)
      .map((t) => ({
        ...t,
        correr: async (e: Env, d: D1Database) => {
          // C-RELOJ-FONDO-TURNO (13 dic 2026): mientras no tuvo su turno en esta hora, puede empezar
          // con el mismo margen que las periódicas (12 s); ya hecho el de la hora, solo si sobra
          // tiempo (8 s). Antes siempre eran 8 s: con vueltas de más de 8 s se aplazaba hora tras hora.
          const hora = turnoDe('hora', ventana);
          // C-ESTADO-MEDICION-10-MIN: el que decide solo si le toca tiene siempre el margen de 12 s.
          const limite =
            marcas[t.nombre] === hora && !t.turnoPropio ? TIEMPO_FONDO_MS : TIEMPO_PERIODICAS_MS;
          if (quedoPeriodica || Date.now() - inicio > limite) return { aplazada: true };
          // Una escritura por hora como mucho: la primera vez que corre en esa hora.
          if (marcas[t.nombre] !== hora) await marcarPeriodica(db, tarea, t.nombre, hora);
          return t.correr(e, d);
        },
      })),
  ];
  let resultado: Awaited<ReturnType<typeof correrReloj>>;
  try {
    // C-RELOJ-AISLADO: cada tarea con su propio manejo de errores; esto ya no lanza por una tarea.
    resultado = await correrReloj(env, db, tareas);
    await anotarTareas(db, clave, resultado.vuelta);
  } catch (e) {
    console.error('reloj', origen, e);
    await anotarVuelta(db, clave, tarea, `origen:${origen} error`);
    throw e;
  }
  if (resultado.vuelta.fallidas.length || resultado.resumen.filas.escritas > 0 || deLaHora)
    await anotarVuelta(
      db,
      clave,
      tarea,
      `origen:${origen} ${resultado.vuelta.estado} ${JSON.stringify(resultado.resumen)}`,
    );
  // Las vueltas de diagnóstico (otra tarea: «reloj-diag», «reloj-f2») no hacen la limpieza.
  if (tarea !== 'reloj')
    return {
      ok: true as const,
      ...resultado.resumen,
      fallidas: resultado.vuelta.fallidas,
      ventana,
    };
  // Los sellos de las peticiones firmadas (anti-repetición de 10 minutos): una vez por hora basta.
  if (deLaHora)
    await db
      .prepare("DELETE FROM peticiones_internas WHERE recibida_en < datetime('now', '-10 minutes')")
      .run();
  // C-RELOJ-SOLO-FALLAS: la limpieza grande corre UNA vez al día (la primera vuelta desde las
  // 04:00 UTC), no en cada minuto. Cada borrado va por índice: reloj_tareas solo guarda fallas y su
  // índice parcial es de creado_en con ok = 0; las filas buenas que quedaron de antes, por tandas.
  if (esPrimeraDelDia(ventana, anterior)) {
    await db.batch([
      db.prepare("DELETE FROM tareas_programadas WHERE empezada_en < datetime('now', '-7 days')"),
      db.prepare(
        "DELETE FROM reloj_tareas WHERE ok = 0 AND creado_en < datetime('now', '-7 days')",
      ),
      db.prepare(
        'DELETE FROM reloj_tareas WHERE rowid IN (SELECT rowid FROM reloj_tareas WHERE ok = 1 LIMIT 50000)',
      ),
      db.prepare("DELETE FROM lotes_ubicacion WHERE recibido_en < datetime('now', '-7 days')"),
      // C-AVISOS-GUARDADOS: la campana guarda 30 días (por el id, sin recorrer la tabla).
      db.prepare(LIMPIEZA_AVISOS_ENVIADOS),
      // C-BITACORA-CORTES: la historia de cortes y de conexiones guarda noventa días; cada pasada
      // mira y borra, como mucho, un tope de filas por tabla.
      ...PURGA_BITACORA_CORTES.map((sql) => db.prepare(sql)),
    ]);
  }
  return { ok: true as const, ...resultado.resumen, fallidas: resultado.vuelta.fallidas, ventana };
}

/**
 * Las sesiones vencidas que se borran en una vuelta (C-RELOJ-CON-HOLGURA). El orden por rowid es el que ya
 * salía al recorrer la tabla: con el índice se borran las mismas quinientas. El «+» es para que ordene lo
 * encontrado; sin él, la base vuelve a recorrer la tabla entera en ese orden.
 */
export const SESIONES_VENCIDAS_SQL =
  "DELETE FROM sesiones WHERE rowid IN (SELECT rowid FROM sesiones WHERE expira_en < datetime('now', ?) ORDER BY +rowid LIMIT 500)";

/**
 * Las tareas del reloj, en orden. Las llaman el reloj de GitHub (/datos/reloj) y el externo de
 * Cloudflare (/datos/interno/reloj), siempre a través de correrRelojUnaVez. Cada una es repetible
 * y corre aunque la anterior falle (C-RELOJ-AISLADO). Crítica = toca pedidos o dinero.
 */
export const TAREAS_RELOJ: readonly TareaReloj[] = [
  { nombre: 'ofertas', critica: true, correr: (env, db) => repartirOfertas(db, env) },
  // Fase 3: operaciones de otros servicios (en producción no hay ninguna: no hace nada). Crítica:
  // ofrece viajes y devuelve a «buscando» los de un conductor sin señal. Sin catch propio: si falla,
  // lo atrapa correrTareas, queda en reloj_tareas y la salud lo ve.
  { nombre: 'operaciones', critica: true, correr: repartirConElReloj },
  // C-VIAJE-TERCERO: a quien pidió un viaje para otra persona con pago móvil, si a los cinco minutos
  // de tener conductor el pago sigue sin confirmar, se le avisa UNA vez (el viaje no arranca sin pago).
  // Lee solo los viajes así en marcha; escribe una marca y un aviso por cada uno que avisa.
  {
    nombre: 'pago_movil_tercero',
    critica: false,
    escriturasEsperadas: 100,
    correr: async (env, db) => {
      await avisarPagoMovilSinConfirmar(env, db);
    },
  },
  // C-PLAZO-PAPELES: recordatorios y vencimientos del plazo de papeles. Corre en la vuelta de cada
  // hora y solo trabaja una vez al día; escribe una fila por conductor al que hoy le toca aviso.
  // C-REGALO-ARRANQUE-SIN-SALDO: el regalo de arranque a quien ya cumple y quedó atrás (la reparación
  // de lo que no se entregó desde que cada ciudad lo encendió). Hasta 25 por hora; escribe solo lo que
  // entrega (la carga, su línea del libro y el aviso).
  // C-WHATSAPP-PLANTILLAS-SYNC: el estado de nuestras plantillas de WhatsApp se lee de Meta cada hora
  // (el aviso de Meta no siempre llega). Una lectura a Meta; escribe una fila solo si algo cambió.
  // C-GERENTE-DEL-ESTADO: la ciudad nueva de un estado con Gerente de todo el estado nace con él. Sin
  // marcas del equipo, una lectura y nada más.
  // C-FLOTA-REGIMEN: el recordatorio del miércoles y el corte del jueves de las flotas. Cada hora; con
  // el interruptor «Cobro semanal de las flotas» apagado (de fábrica) lee una fila de config y nada más.
  // Encendido escribe una fila por conductor con deuda y semana (índice único) y su aviso.
  {
    nombre: 'flota_semana',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 1000,
    correr: async (env, db) => {
      const { relojFlota } = await import('../flotaRegimen');
      return relojFlota(env, db);
    },
  },
  // C-COMERCIO-CONTACTOS (21 dic 2026, Richard): el recordatorio amable al comercio que todavía no
  // confirmó su celular o su correo (WhatsApp con el enlace y correo con el suyo). Una lectura por
  // índice; escribe solo cuando hay a quién recordar (como mucho 10 comercios por hora, uno al día cada
  // uno y tres en total).
  {
    nombre: 'comercio_contactos',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      const { recordarContactosComercios } = await import('../comercioContactos');
      await recordarContactosComercios(env, db);
    },
  },
  // C-COMERCIO-SIN-CARTA (25 dic 2026, Richard): al comercio aprobado que todavía no cargó nada que
  // vender se le recuerda que suba sus primeros platos (app, correo y WhatsApp). Una lectura por
  // vuelta; escribe solo cuando hay a quién recordar (10 por hora, uno cada 48 horas, cuatro en total).
  {
    nombre: 'comercio_sin_carta',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      const { recordarComerciosSinCarta } = await import('../comercioSinCarta');
      await recordarComerciosSinCarta(env, db);
    },
  },
  {
    nombre: 'gerente_del_estado',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 30,
    correr: async (_env, db) => {
      const { asignarCiudadesPorEstado } = await import('../gerenteDelEstado');
      await asignarCiudadesPorEstado(db);
    },
  },
  {
    nombre: 'plantillas_whatsapp',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 12,
    correr: async (env, db) => {
      const r = await sincronizarPlantillasMeta(env, db);
      if (r.error === 'sin_credenciales') return;
      if (r.error) throw new Error(r.error);
      await activadosSinWhatsapp(env, db);
    },
  },
  // C-CUENTAS-TRABADAS: el canario de cada hora. Guarda quién puede trabajar y no trabaja de verdad
  // (con el motivo y desde cuándo), cierra lo resuelto y avisa de lo nuevo: una alerta por conductor
  // y día. Escribe solo lo que cambió.
  {
    nombre: 'camila_seguimiento_driver',
    critica: false,
    fondo: true,
    turnoPropio: true,
    escriturasEsperadas: 48,
    correr: async (env, db) => {
      // El minuto 20 conserva la detección completa. El resto solo atiende la fila existente.
      const minuto = new Date().getUTCMinutes();
      if (![5, 35, 50].includes(minuto)) return;
      const { seguirTrabadas } = await import('../trabadasAuto');
      return seguirTrabadas(env, db);
    },
  },
  {
    nombre: 'cuentas_trabadas',
    critica: false,
    cada: 'hora',
    minuto: 20, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 500,
    correr: async (env, db) => {
      const { revisarCuentasTrabadas } = await import('../cuentasTrabadas');
      const lista = await revisarCuentasTrabadas(env, db);
      // C-TRABADAS-AUTO: con la lista al día, el seguimiento automático de cada caso (cierra lo
      // destrabado, avisa por el WhatsApp oficial y pasa a una persona lo que sigue igual).
      const { seguirTrabadas } = await import('../trabadasAuto');
      return { ...lista, seguimiento: await seguirTrabadas(env, db) };
    },
  },
  // C-SIN-CIUDAD-NO-EXISTE: le da su ciudad, UNA vez por base y de a 25 por hora, a cada cuenta que
  // quedó sin ella y cuya ciudad ya se sabe (su lugar, su restaurante, su dueño o su otra cuenta).
  {
    nombre: 'reparacion_ciudad',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: PRESUPUESTO_REPARACION_CIUDAD,
    correr: async (env, db) => {
      await repararCiudades(env, db, { produccion: env.SITIO_DE_PRUEBAS !== 'si' });
    },
  },
  // C-NUNCA-MIAMI-POR-DEFECTO: los conductores que quedaron en Miami con su cuenta en otra ciudad.
  // Una sola vez por base; un tramo de conductores por vuelta.
  {
    nombre: 'reparacion_ciudad_miami',
    critica: false,
    escriturasEsperadas: PRESUPUESTO_REPARACION_MIAMI,
    correr: async (env, db) => {
      await repararCiudadMiami(env, db);
    },
  },
  // C-PEDIR-NO-QUITA-VERDE: lo pedido de nuevo cuyo plazo venció sin reemplazo pasa a pausar al
  // conductor (bloqueo que se levanta solo al subirlo), con su aviso. De a 25 por hora.
  // C-VEHICULO-APRUEBA-SOLO: el vehículo con la cédula, el frente y la placa aprobados (y los papeles
  // que pida su plazo) se aprueba solo, sin que nadie toque «Aprobar». De a 25 por hora.
  {
    nombre: 'vehiculos_aprueban_solos',
    critica: false,
    cada: 'hora',
    // 25 vehículos (LOTE_APRUEBA_SOLO), unas 8 escrituras cada uno. Va escrito: el import es circular.
    escriturasEsperadas: 25 * 8,
    correr: (env, db) => vehiculosApruebanSolos(env, db),
  },
  // C-PLAZO-HABILITA-SOLO: quien ya tiene todo aprobado y le falta solo la habilitación (nadie tocó
  // «Habilitar» porque su plazo lo dejaba trabajar) la recibe antes de que su plazo venza. Primero los
  // vencidos y los que vencen antes, de a 25 conductores por hora. Sin nadie que cumpla, solo lee.
  {
    nombre: 'plazo_habilita_solo',
    critica: false,
    cada: 'hora',
    minuto: 50, // C-RELOJ-ESCALONADO
    // 25 conductores, hasta 5 servicios cada uno: su fila y su línea del historial. Va escrito: el
    // import es dinámico para no cargarlo en cada vuelta.
    escriturasEsperadas: 25 * 5 * 4,
    correr: async (_env, db) => {
      // Sin plazos no hay candidatos. Evita construir la vista completa de servicios en esa vuelta.
      if (!(await db.prepare('SELECT 1 FROM plazo_papeles LIMIT 1').first())) return 0;
      const { habilitarPendientesDelPlazo } = await import('../plazoPapelesHabilita');
      return habilitarPendientesDelPlazo(db);
    },
  },
  // C-COMERCIOS-REVISOR: los comercios en revisión que quedaron atrás (de a 25 por hora, unas 6
  // escrituras cada uno). Va escrito: el import es dinámico para no cargarlo en cada vuelta.
  {
    nombre: 'comercios_revisor',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 25 * 6,
    correr: async (env, db) => {
      const { revisarComerciosPendientes } = await import('../revisorComercios');
      await revisarComerciosPendientes(env, db);
    },
  },
  // C-RESERVA-VIAJE-DEVUELTA: la comisión que quedó apartada en un viaje o pedido que ya no es del
  // conductor (una petición cortada entre cambiar el estado y devolver) vuelve sola a los 10 minutos.
  // Solo lo apartado desde que este arreglo corre en producción; lo anterior espera a Richard.
  {
    nombre: 'reservas_colgadas',
    critica: true,
    cada: 'media_hora',
    escriturasEsperadas: LOTE_RESERVAS_COLGADAS * 4,
    correr: (_env, db) => repararReservasColgadas(db),
  },
  // C-PEDIDO-SE-SUBE: una sola vez por pedido, a quien se le pidió algo antes de que su app le enseñara
  // dónde subirlo se le quita la pausa, se le da el plazo completo y se le avisa. Va antes de vencer.
  {
    nombre: 'destrabe_pedidos',
    critica: false,
    cada: 'hora',
    escriturasEsperadas:
      PRESUPUESTO_DESTRABE + PRESUPUESTO_IDENTIDADES_PEDIDAS + PRESUPUESTO_REPONER,
    correr: async (env, db) => {
      const r = await destrabarPedidos(env, db);
      // Y la identidad rechazada cuya foto pedida ya llegó va a revisión sola.
      const enviadas = await enviarIdentidadesPedidas(env, db);
      // C-REPETIR-CON-PEDIDO: la foto por repetir que se quedó sin pedido abierto.
      const repuestos = await reponerPedidos(db);
      return r.pausas * 4 + r.plazos * 3 + r.avisos * 3 + enviadas * 10 + repuestos * 2;
    },
  },
  {
    nombre: 'pedidos_reemplazo_vencidos',
    critica: false,
    cada: 'hora',
    // C-ROBOT-NO-PAUSA: más las pausas del robot que levanta (una escritura cada una).
    escriturasEsperadas: LOTE_VENCIDOS * 2 + LOTE_PAUSAS_ROBOT,
    correr: (env, db) => vencerPedidos(env, db),
  },
  // C-CAMILA-CIERRE-ROBOT: el caso sin noticias de la persona recibe su aviso a los 4 días y se cierra
  // a los 5 (con 24 h de gracia desde el aviso). De a 25 casos por hora.
  {
    nombre: 'cierre_casos_camila',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: PRESUPUESTO_CIERRE_CASOS,
    correr: (env, db) => cerrarCasosSinNoticias(env, db),
  },
  // C-CAMILA-CIERRE-TRAS-EQUIPO: el caso que el equipo contestó y lleva un día sin noticias se cierra.
  {
    nombre: 'cierre_casos_tras_equipo',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: PRESUPUESTO_TRAS_EQUIPO,
    correr: (_env, db) => cerrarTrasRespuestaDelEquipo(db),
  },
  // C-CORREO-CUPO: los correos aplazados por el cupo salen cuando el día va por debajo de la mitad.
  {
    nombre: 'correos_aplazados',
    critica: false,
    cada: 'hora',
    // Por correo: sacarlo de la fila, contarlo (dos filas) y su historial; más la limpieza.
    escriturasEsperadas: LOTE_APLAZADOS * 4 + 4,
    correr: async (env, db) => {
      await enviarCorreosAplazados(env, db);
    },
  },
  // C-CAMILA-TICKETS: los tickets abiertos que nadie contestó (de los últimos 30 días) pasan por
  // Camila: lo frecuente lo responde con el enlace de su app, lo demás queda al equipo con prioridad.
  // De a 20 por media hora (dos escrituras cada uno y un correo si responde).
  {
    nombre: 'camila_tickets_atrasados',
    critica: false,
    cada: 'media_hora',
    minuto: 7, // C-RELOJ-MEDIA-HORA-ESCALONADA
    escriturasEsperadas: PRESUPUESTO_TICKETS_CAMILA,
    correr: async (env, db) => {
      await camilaTicketsAtrasados(env, db);
    },
  },
  // C-CAMILA-RETOMA: los casos que Camila pasó al equipo solo porque no podía contestar se miran UNA
  // vez con lo que sabe hoy; si los contesta, se cierran (de a 10 por hora, WhatsApp dentro de 24 h).
  {
    nombre: 'camila_retoma_casos',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: PRESUPUESTO_RETOMA + 30,
    correr: async (env, db) => {
      await retomarCasosDeCamila(env, db);
      await despacharRevisiones(env, db);
    },
  },
  // C-BIENVENIDA-LLEGA: la bienvenida de Saldo Divoox pendiente de quien ya tiene ciudad (de a 25).
  {
    nombre: 'bienvenidas_pendientes',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 125,
    correr: async (env, db) => {
      await bienvenidasPendientesConCiudad(env, db);
    },
  },
  // C-REGALO-VIEJO-VENCE: el regalo de bienvenida sin usar no pasa de su fecha de fin.
  {
    nombre: 'regalo_viejo_vence',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 400,
    correr: async (_env, db) => {
      await recortarRegaloBienvenida(db);
    },
  },
  // C-PROMO-VENCE-ZONA: el saldo de promoción de una zona vence en la fecha de su regla (corte, avisos
  // al celular a sus horas y, pasado el fin, el regalo del conductor). Sin reglas vigentes, una lectura.
  {
    nombre: 'promo_vence_zona',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 1_500,
    correr: async (env, db) => {
      await correrReglasVence(env, db);
    },
  },
  // C-PROMO-CONDUCTOR-FUNDADOR: la carrera invitada de un viaje que ya no se hará vuelve al cliente.
  {
    nombre: 'fundador_barrido',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 50,
    correr: async (_env, db) => {
      await barrerFundador(db);
    },
  },
  // C-REGALO-TODAS: con la regla encendida, los 5 USD a las cuentas reales que faltan (de a 25).
  {
    nombre: 'regalo_todas',
    critica: false,
    escriturasEsperadas: 75,
    correr: async (env, db) => {
      await regalosTodasAtrasados(env, db);
    },
  },
  // C-CUPOS-REGALO-ZONA: los cupos de campaña encendidos, a quienes ya califican (de a 25 por cupo).
  {
    nombre: 'regalos_campana',
    critica: false,
    escriturasEsperadas: 300,
    correr: async (env, db) => {
      await regalosCampanaAtrasados(env, db);
    },
  },
  // C-ZONA-VALENCIA: la activación de una zona con su Gerente que pidió un guion (config
  // «zona_activar:<zona>»). Sin pedidos, una lectura por el índice de la llave.
  {
    nombre: 'zonas_activar',
    critica: false,
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      await activacionesPedidas(env, db);
    },
  },
  // C-PANICO-SIN-COPIA: Valencia y Maracay reciben conductores, sin número de pánico copiado (una vez).
  // C-AVISOS-ZONA-LOCALES: desde cuándo está abierto cada aviso de una zona (escribe solo si cambió).
  {
    nombre: 'avisos_zona',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 40,
    correr: async (_env, db) => {
      const { sincronizarAvisosZona } = await import('../avisosZona');
      await sincronizarAvisosZona(db);
    },
  },
  // Hecha, una lectura por la llave.
  {
    nombre: 'valencia_maracay_al_dia',
    critica: false,
    escriturasEsperadas: 20,
    correr: async (_env, db) => {
      const { repararValenciaMaracay, borrarCopiasDePanico } =
        await import('../reparacionValenciaMaracay');
      await repararValenciaMaracay(db);
      // C-PANICO-SIN-COPIA: las copias que quedaron en otras zonas, una sola vez.
      await borrarCopiasDePanico(db);
    },
  },
  // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: el paso de los que esperan su ciudad que pidió un guion de
  // apertura (config «espera_pedida:<zona>»), por tandas.
  {
    nombre: 'esperas_pedidas',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 400,
    correr: async (env, db) => {
      await pasarEsperasPedidas(env, db, env.SITIO_DE_PRUEBAS !== 'si');
    },
  },
  // C-REGALO-COMERCIO-NUEVO: el regalo del negocio aprobado que quedó atrás, y su vencimiento.
  {
    nombre: 'regalos_comercio',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 150,
    correr: async (env, db) => {
      // C-REGALO-COMERCIO-VENEZUELA: primero la ciudad sin su regla; después el negocio que espera.
      await regaloComercioVenezuela(env, db);
      await regalosComercioAtrasados(env, db);
    },
  },
  // C-REGALOS-TOPE-ZONA: el programa de regalo que gastó el 80 % de su presupuesto avisa en la campana.
  {
    nombre: 'regalos_al_80',
    critica: false,
    cada: 'hora',
    minuto: 30, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 20,
    correr: async (_env, db) => {
      await avisarRegalosAl80(db);
    },
  },
  // C-CANARIO-REGALOS: el robot diario que comprueba que los 5 $ llegan (la primera vuelta del día).
  {
    nombre: 'canario_regalos',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 200,
    correr: async (_env, db) => {
      await canarioRegalos(db);
    },
  },
  // C-BONO-CONDUCTOR-CANARIO: conductores reales aprobados y listos con el bono pendiente (más de 1 h).
  {
    nombre: 'canario_bono_conductor',
    critica: false,
    cada: 'hora',
    minuto: 40, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      await canarioBonoPendiente(db, env);
    },
  },
  // C-CAMIONES-CLASIFICADOS: «¿Llegó tu camión?» y la carga que venció sin contratar. Un aviso por caso,
  // una sola vez. Sin nada que avisar, dos lecturas por índice y ninguna escritura.
  {
    nombre: 'camiones',
    critica: false,
    cada: 'hora',
    minuto: 25, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 200,
    correr: async (env, db) => {
      await (await import('../camiones/pasada')).pasadaCamiones(env, db);
    },
  },
  // C-ROBOT-IDENTIDAD: el robot aprueba lo que está en verde (apagado: solo lee su interruptor).
  {
    nombre: 'robot_identidad',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 400,
    correr: async (env, db) => {
      await (await import('../robotIdentidad')).correrRobotIdentidad(env, db);
    },
  },
  // C-KYC-AUTO: la licencia y el seguro avisan antes de vencer (30 y 7 días) y quien empezó y no envió
  // nada recibe su recordatorio (día 1 y día 3). Sin nada que avisar, solo leen. Cada aviso de
  // vencimiento son dos escrituras (su marca y el aviso guardado), 50 por vuelta; cada recordatorio,
  // una fila por canal y su hilo de soporte, 15 por vuelta.
  {
    nombre: 'kyc_vencimientos',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 150,
    correr: async (env, db) => {
      await (await import('../kycAvisos')).avisarVencimientos(env, db);
    },
  },
  {
    nombre: 'kyc_recordatorios',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 90,
    correr: async (env, db) => {
      await (await import('../kycAvisos')).recordarSinEnviar(env, db);
    },
  },
  {
    nombre: 'regalos_atrasados',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 100,
    correr: async (env, db) => {
      // C-REGALO-VENEZUELA: primero la ciudad nueva sin su regalo; después quien lo está esperando.
      await regaloConductorVenezuela(env, db);
      // C-REGALO-CONDUCTOR-VE-UN-DOLAR: la ciudad que regalaba más de 1 US$ baja a 1 US$ (una vez).
      await regaloConductorVeAUnDolar(db);
      // C-SALDO-SIGUE-AL-CONDUCTOR: el saldo que quedó en otro país pasa al de su ciudad de hoy.
      await (await import('../saldoSigueAlConductor')).traerSaldoAlPaisActual(db);
      await regalosAtrasados(env, db);
    },
  },
  {
    nombre: 'plazo_papeles',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 150,
    correr: (env, db) => correrPlazoPapeles(env, db),
  },
  // C-REZAGADOS + C-VIGILANTE-REGISTROS: Camila le recuerda su paso a quien se quedó a medio registro
  // y lo que le toca al equipo va a su campana. Cada media hora; con todas las zonas apagadas o en vista
  // previa solo lee los ajustes. Escribe una fila por canal de cada recordatorio que sale (como mucho el
  // tope diario, 200, por dos canales, más su hilo de soporte) y una por aviso al equipo (30 + 30).
  {
    nombre: 'rezagados',
    critica: false,
    cada: 'media_hora',
    minuto: 13, // C-RELOJ-MEDIA-HORA-ESCALONADA
    escriturasEsperadas: 960,
    correr: (env, db) => correrRezagados(env, db),
  },
  // C-FECHA-GUARDADA (relleno): lo leído de las cédulas ya guardado pasa a la cuenta de cada conductor
  // sin llamar a la IA (40 por vuelta), la edad se pone al día con la fecha, y solo a quien nunca se le
  // leyó la fecha se le vuelve a leer su cédula: 3 por vuelta, con su permiso y el presupuesto diario de
  // la IA. Al día, solo lee: cero escrituras.
  {
    nombre: 'datos_documento',
    critica: false,
    escriturasEsperadas: 260,
    correr: (env, db) => rellenarDatosDocumento(db, (c) => releerCedula(env, db, c)),
  },
  // C-LECTURA-SIN-CASILLA: las fotos de verificación que quedaron sin lectura por la casilla se leen
  // ahora, un conductor por vuelta (60 por hora como mucho), con el tope de gasto del día. Al terminar
  // se apaga sola: una lectura por vuelta y cero escrituras.
  {
    nombre: 'relectura_atrasadas',
    critica: false,
    // C-RELOJ-FONDO: lee hasta 8 fotos con la IA (varios segundos); va al final de la vuelta.
    fondo: true,
    escriturasEsperadas: 40,
    correr: (env, db) => releerAtrasadas(env, db, revisarPendientesConIa),
  },
  // C-LECTOR-PAPELES: las fotos de la placa y los títulos ya subidos cuya placa leída no es la escrita
  // se vuelven a leer una vez con el lector nuevo (2 por vuelta, con el tope de gasto del día). Al
  // terminar se apaga sola: una lectura por vuelta y cero escrituras.
  {
    nombre: 'relectura_placas',
    critica: false,
    // C-RELOJ-FONDO: hasta seis llamadas a la IA (varios segundos); va al final de la vuelta.
    fondo: true,
    escriturasEsperadas: 10,
    correr: (env, db) => releerPlacas(env, db),
  },
  // C-CARA-PENDIENTE: la comparación de la cara que quedó sin hacer (sin permiso en su momento, tope
  // del día o fallo del lector) se rehace sola, un conductor por vuelta, y la aprobación automática
  // mira a esa persona. Sin nadie pendiente: una lectura y cero escrituras.
  {
    nombre: 'cara_pendiente',
    critica: false,
    // C-RELOJ-FONDO: una llamada a la IA con dos fotos (varios segundos); va al final de la vuelta.
    fondo: true,
    escriturasEsperadas: 40,
    correr: (env, db) => compararCarasPendientes(env, db, ponerAlDiaIdentidad),
  },
  // C-FOTO-CON-CAMISA: las fotos de perfil ya aprobadas se leen una vez para ver si salieron sin
  // camisa (de a 25 por hora, con el tope de gasto del día); a quien sí, se le pide cambiarla, amable y
  // sin quitarle el trabajo. Con todo leído: una lectura y cero escrituras.
  {
    nombre: 'camisa_aprobadas',
    cada: 'hora',
    critica: false,
    fondo: true,
    escriturasEsperadas: 50,
    correr: (env, db) => revisarCamisaAprobadas(env, db),
  },
  // C-CARRO-DINAMICA: el multiplicador de cada ciudad con tarifa dinámica encendida. Escribe como
  // mucho una fila por ciudad y solo cuando cambia (o cada 5 minutos mientras dura un recargo).
  // C-WHATSAPP-ENTREGA: los códigos por WhatsApp sin «delivered» a los 30 segundos salen por SMS.
  // Lee la tabla chica de códigos; escribe solo cuando hay un respaldo que mandar.
  { nombre: 'codigos_respaldo', critica: false, correr: (env, db) => respaldosPendientes(env, db) },
  // C-CODIGOS-COLA: el código de las cuentas nuevas que se registraron con el tope del día lleno.
  // Lee por índice; escribe solo cuando hay a quién mandar y cupo.
  { nombre: 'codigos_cola', critica: false, correr: (env, db) => codigosEnCola(env, db) },
  // C-CODIGO-LLEGA: la tanda lenta del enlace «confirma tu celular». Sin tanda corriendo, una lectura;
  // con tanda, como mucho `porMinuto` mensajes (de fábrica 5) y una fila por cada uno.
  {
    nombre: 'verificar_celular',
    critica: false,
    escriturasEsperadas: 40,
    correr: async (env, db) => {
      await (await import('../verificarCelularEnlace')).vueltaTandaVerificar(env, db);
    },
  },
  { nombre: 'dinamica', critica: false, correr: (_env, db) => recalcularDinamica(db) },
  // C-MEDIDOR-BASES (fase cero F0-4): lo que pesa cada base, cada minuto, y el aviso al equipo al 70 %
  // de un tope. Un lote por base, todo por índice; escribe solo cuando una cifra de la hora sube (una
  // fila por base y por hora). No es de fondo: tiene que medir justo cuando la base está ocupada.
  {
    nombre: 'medidor_bases',
    critica: false,
    escriturasEsperadas: 20,
    correr: async (env, db) => (await import('../medidorBases')).vueltaMedidor(env, db),
  },
  // C-MEDIDOR-BASES: las cuentas de cada base, una vez por hora y de fondo (contarlas lee la tabla
  // entera). A las 03 UTC borra además la historia de más de 90 días (24 filas por base).
  {
    nombre: 'medidor_cuentas',
    critica: false,
    cada: 'hora',
    minuto: 10, // C-RELOJ-ESCALONADO
    fondo: true,
    escriturasEsperadas: 250,
    correr: async (env, db) => (await import('../medidorBases')).cuentasMedidor(env, db),
  },
  // C-PAGINA-ESTADO: la página pública de estado. Cierra el mantenimiento de una publicación cuando ya
  // corre la versión nueva, y abre o calma el incidente automático ante una ráfaga de errores. Sin nada
  // abierto y sin ráfagas: dos lecturas y cero escrituras.
  {
    nombre: 'estado_publico',
    critica: false,
    // C-RELOJ-FONDO: sin apuro; corre después de las urgentes y nunca les come el turno.
    fondo: true,
    // C-ESTADO-MEDICION-10-MIN (16 dic 2026): mide cada 10 minutos. Antes, como fondo, tenía un solo
    // turno por hora en un minuto suelto y la página quedó 75 minutos en gris («sin datos»).
    turnoPropio: true,
    // C-ESTADO-MEDIDO: + 1 la medición (una fila por día, reescrita); C-ESTADO-AVISA-EQUIPO: + 1 la
    // campana y los SMS, solo cuando el estado cambia.
    escriturasEsperadas: 10,
    correr: async (env, db) => {
      const { estadoPublicoToca, medicionLeToca, vueltaEstadoPublico } =
        await import('../estadoPublico');
      // C-PAGINA-ESTADO-MINUTOS: los minutos 20, 30 y 40 son de las tareas de C-BASE-SATURADA.
      if (!estadoPublicoToca()) return { saltada: 'minuto_reservado' };
      // Una sola fila (la del día): si la última medición tiene menos de 10 minutos, no hace nada más.
      if (!(await medicionLeToca(db))) return { saltada: 'medida_reciente' };
      // C-ESTADO-AVISA-EQUIPO: con el entorno, avisa al equipo al entrar en amarillo o rojo.
      return vueltaEstadoPublico(db, Date.now(), undefined, env);
    },
  },
  // C-AVISOS-GENERALES: los avisos a conductores que salen (programados y por tandas de 300, con sus
  // reintentos) y las novedades de cada tren como borrador. Sin avisos vivos: dos lecturas y cero
  // escrituras; con un aviso saliendo, una fila por conductor atendido.
  {
    nombre: 'avisos_generales',
    critica: false,
    escriturasEsperadas: 700,
    correr: async (env, db) => {
      const { procesarAvisosGenerales, sembrarNovedades } = await import('../avisosGenerales');
      await sembrarNovedades(db);
      await procesarAvisosGenerales(env, db);
    },
  },
  // C-RECIBOS-AVISOS: los recibos de entrega de los avisos de campaña. Lee por índice; escribe solo
  // cuando hay tickets de más de 15 minutos sin revisar (una fila por ticket, hasta 1000).
  {
    nombre: 'recibos_avisos',
    critica: false,
    escriturasEsperadas: 1100,
    correr: (env, db) => revisarRecibosAvisos(env, db),
  },
  // C-CONECTADO-REAL y C-AVISO-ANTES-DE-DESCONECTAR: a los 10 minutos sin ubicación, «¿Sigues
  // conectado?»; 10 minutos después sin respuesta, desconectado. Una lectura; escribe solo a quien
  // avisa o desconecta (hasta 100 por vuelta, con su fila de historial y su aviso).
  {
    nombre: 'desconectar_sin_ubicacion',
    critica: false,
    escriturasEsperadas: 600,
    correr: (env, db) => desconectarSinUbicacion(env, db),
  },
  // C-DESPERTAR-SIN-SENAL: a los 5 minutos sin ubicación de un conductor en línea (y cada 15 hasta las
  // dos horas), un aviso silencioso que despierta a Driver para que vuelva a levantar el rastreo. Una
  // lectura por el índice parcial de los conectados; no escribe nada.
  {
    nombre: 'despertar_sin_senal',
    critica: false,
    escriturasEsperadas: 0,
    correr: async (env, db) => {
      const { despertarSinSenal } = await import('../despertarSinSenal');
      await despertarSinSenal(env, db);
    },
  },
  // 0.5b-2: el llamado a conectarse en las ciudades en rojo. Solo lee mientras ninguna esté en rojo;
  // escribe una fila por llamado (con topes por persona, por horario y por vuelta).
  // 0.5b-3: los bonos por meta de quien la cumplió entran solos a su saldo. Una lectura por meta
  // vigente; escribe solo el premio y su asiento en el libro.
  {
    nombre: 'metas_bono',
    critica: true,
    escriturasEsperadas: 200,
    correr: async (env, db) => {
      const { pagarMetas } = await import('../metasBono');
      await pagarMetas(env, db);
    },
  },
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: los premios de un cobro aprobado que no se contaron porque el
  // servidor se cayó. Una lectura por índice; sin nada que reparar no escribe.
  {
    nombre: 'premios_cobro_aprobado',
    critica: false,
    cada: 'hora',
    minuto: 35, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 400, // PRESUPUESTO_PREMIOS_APROBADOS
    correr: async (env, db) => {
      const { repararPremiosAprobados } = await import('../viajeParaPremios');
      await repararPremiosAprobados(env, db);
    },
  },
  {
    nombre: 'llamado_conectarse',
    critica: false,
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      const { vueltaLlamadoConectarse } = await import('../llamadoConectarse');
      await vueltaLlamadoConectarse(env, db);
    },
  },
  // C-AGENTE-OFERTA: el agente de oferta. Si un viaje lleva 45 segundos buscando sin conductores
  // conectados cerca (o 90 con ofertas sin respuesta), llama a conectarse a los desconectados de ese
  // servicio y ciudad, en escalera (app, después WhatsApp o SMS a pocos). Mirar no escribe; escribe una
  // fila por persona avisada y una por aviso al Gerente.
  {
    nombre: 'agente_oferta',
    critica: false,
    escriturasEsperadas: 60,
    correr: async (env, db) => {
      const { vueltaAgenteOferta } = await import('../agenteOferta');
      await vueltaAgenteOferta(env, db);
    },
  },
  // C-AGENTE-OFERTA: el resumen diario por ciudad de las horas en que falta oferta (una vez por día).
  {
    nombre: 'agente_oferta_resumen',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 20,
    correr: async (env, db) => {
      const { resumenDiarioOferta } = await import('../agenteOferta');
      await resumenDiarioOferta(env, db);
    },
  },
  // C-SIN-CONDUCTORES-CERCA: «Avísame cuando haya uno» del pasajero. Mirar no escribe (índice parcial
  // de las peticiones vigentes); escribe una marca por pasajero avisado, una sola vez.
  {
    nombre: 'avisame_conductor',
    critica: false,
    escriturasEsperadas: 50,
    correr: async (env, db) => {
      const { vueltaAvisame } = await import('../sinConductoresCerca');
      await vueltaAvisame(env, db);
    },
  },
  { nombre: 'manager', critica: true, correr: (env, db) => vigilarPedidos(env, db) },
  // C-PANICO-INSISTE: el pánico sin abrir ni atender se repite a los 2, 4 y 6 minutos. Mirar no
  // escribe; como mucho tres marcas por pánico en toda su vida.
  {
    nombre: 'panico',
    critica: false,
    escriturasEsperadas: 120,
    correr: async (env, db) => {
      // C-EMERGENCIA-SIN-FRENO: primero, los avisos que no constan de una emergencia reciente. Sin ninguna
      // no escribe; si falla, la repetición sale igual.
      await completarAvisosPanico(env, db).catch((e: unknown) =>
        console.error('pánico: completar los avisos', e),
      );
      await insistirPanicos(env, db);
    },
  },
  // C-COMIDA-PAGO-RESTAURANTE: los tiempos del pago directo al restaurante (sin conductor, pago
  // vencido, restaurante que no responde). Mirar no escribe; como mucho 50 pagos por vuelta.
  {
    nombre: 'pagos_comida',
    critica: true,
    escriturasEsperadas: ESCRITURAS_VIGILANTE_PAGO_COMIDA,
    correr: (env, db) => vigilarPagosComida(env, db),
  },
  // Divoox Rewards · Fase 2: reputación en MODO SOMBRA (solo en pruebas; en producción no hace nada).
  { nombre: 'rewards_sombra', critica: false, correr: (env, db) => correrSombra(env, db) },
  // C-PUNTOS-POR-COMISION: cada media hora, las comisiones que todavía no sumaron puntos (lo normal es
  // que sumen al terminar la carrera; esto pone al día a los de antes y lo que se haya escapado).
  // De a 25 conductores: una fila de puntos por comisión nueva, su ficha y su auditoría.
  {
    nombre: 'puntos',
    critica: false,
    cada: 'media_hora',
    minuto: 19, // C-RELOJ-MEDIA-HORA-ESCALONADA
    escriturasEsperadas: 25 * 4,
    correr: (_env, db) => ponerAlDiaPuntos(db),
  },
  // C-AGOTADO-HOY: los platos agotados «por hoy» vuelven a la medianoche del restaurante.
  { nombre: 'platos_vuelven', critica: false, correr: (_env, db) => volverPlatosAgotados(db) },
  // C-COBRO-AL-ENTREGAR: termina los cobros de entregas que Stripe no pudo capturar en el momento.
  { nombre: 'liquidaciones', critica: true, correr: (env, db) => liquidarPendientes(env, db) },
  // C-COBRO-SEGUNDO-PLANO: el viaje con tarjeta terminado cuyo cobro quedó abierto se cobra aquí.
  { nombre: 'cobros_viaje', critica: true, correr: (env, db) => cobrarViajesTerminados(env, db) },
  // C-AUTORIZACION-VENCIDA: avisa al equipo de dinero, UNA vez por pedido, cuando un pedido abierto
  // lleva 96 horas con la tarjeta autorizada sin capturar (antes de que Stripe la suelte). Como
  // mucho 25 filas de bitácora por vuelta; una vuelta sin pedidos nuevos no escribe nada.
  {
    nombre: 'autorizaciones_por_vencer',
    critica: false,
    cada: 'hora',
    // 25 filas de aviso y, si algún correo no sale, UNA línea del registro de errores (2 escrituras).
    escriturasEsperadas: 27,
    correr: (env, db) => avisarAutorizacionesPorVencer(env, db),
  },
  {
    nombre: 'sin_repartidor',
    critica: false,
    correr: async (_env, db) =>
      (
        await db
          .prepare(
            "SELECT count(*) AS n FROM pedidos WHERE estado IN ('aceptado','listo') AND repartidor_id IS NULL",
          )
          .first<{ n: number }>()
      )?.n ?? 0,
  },
  // Dinero vigilado: la conciliación de ayer (una vez al día).
  {
    nombre: 'conciliacion',
    critica: true,
    correr: async (env, db) => {
      const r = await conciliarAyer(env, db);
      return r ? { dia: r.dia, cuadra: r.cuadra } : null;
    },
  },
  // C-GERENTE-POR-CIUDAD: una sola vez, pasa a su Gerente a quienes ya estaban en la ciudad. Después
  // de hecho solo lee su marca.
  {
    nombre: 'reparto_por_ciudad',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 2000,
    correr: (_env, db) => repartirPorCiudadUnaVez(db),
  },
  // Fase 0: retiros dudosos o atascados se reintentan (misma clave) y una vez al día se concilian.
  {
    nombre: 'retiros',
    critica: true,
    correr: (env, db) => {
      const stripe = crearStripe(env.STRIPE_SECRET_KEY);
      return stripe ? procesarRetirosPendientes(db, stripe) : Promise.resolve(null);
    },
  },
  {
    nombre: 'conciliacion_retiros',
    critica: true,
    correr: async (env, db) => {
      const stripe = crearStripe(env.STRIPE_SECRET_KEY);
      const r = stripe ? await conciliarRetirosSiToca(db, stripe) : null;
      return r ? { cuadra: r.cuadra } : null;
    },
  },
  // C-CONCILIACION-ATOMICA: si la conciliación de un pedido en mano no corrió (se cortó la petición
  // de la entrega o del «Cobré»), el reloj la retoma. Es idempotente.
  {
    nombre: 'conciliacion_directa',
    critica: true,
    correr: async (_env, db) => {
      const { results } = await db
        .prepare(
          `SELECT id FROM pedidos WHERE metodo_pago != 'tarjeta' AND estado = 'entregado' AND conciliacion_estado = 'pendiente'
            AND cobro_estado IN ('confirmado', 'parcial', 'no_pagado') LIMIT 50`,
        )
        .all<{ id: string }>();
      let n = 0;
      for (const r of results) if (await conciliarPedidoDirecto(db, r.id)) n++;
      return n;
    },
  },
  // Sesiones vencidas: no sirven para entrar (se valida el vencimiento), pero se borran para que la
  // tabla no crezca sin fin.
  // LECT-3: una vez por hora, y como mucho 500 filas borradas por vuelta. C-RELOJ-CON-HOLGURA: las
  // encuentra por su índice de vencimiento.
  {
    nombre: 'sesiones_vencidas',
    critica: false,
    cada: 'hora',
    escriturasEsperadas: 500,
    correr: async (_env, db) => {
      const r = await db
        .prepare(
          // C-SESION-SE-RENUEVA y C-SESION-SOBREVIVE-ACTUALIZACION: se guardan un día más de lo que
          // se rescatan (las vencidas hace menos de DIAS_RESCATE_SESION días todavía abren).
          SESIONES_VENCIDAS_SQL,
        )
        .bind(`-${DIAS_RESCATE_SESION + 1} days`)
        .run();
      // C-SESION-OTRO-TELEFONO: el motivo de una sesión cerrada se guarda 30 días.
      const m = await db
        .prepare(
          "DELETE FROM sesiones_cerradas WHERE rowid IN (SELECT rowid FROM sesiones_cerradas WHERE cerrada_en < datetime('now', '-30 days') LIMIT 500)",
        )
        .run();
      return Number(r.meta.changes ?? 0) + Number(m.meta.changes ?? 0);
    },
  },
  // Retención de fotos (30 días). Puede esperar: no es crítica.
  // Pausa sin señal (C-PAUSA-SIN-SENAL): solo avisa. La pausa misma se calcula al leer, así que
  // si esta tarea falla, los clientes igual no pueden pedir a una tienda sin señal.
  { nombre: 'pausa_sin_senal', critica: false, correr: (env, db) => pausarSinSenal(env, db) },
  // LECT-3: la retención de fotos (evidencias y tickets de 30 días) una vez por hora: recorre
  // `evidencias` hasta encontrar las viejas. Como mucho 200 evidencias y 200 tickets por vuelta.
  {
    nombre: 'fotos',
    critica: false,
    cada: 'hora',
    // 200 evidencias + 200 tickets + hasta 200 filas viejas del registro de lo que vio el equipo, y
    // C-BORRADO-RECARGAS: hasta 50 carpetas de cuentas borradas que no se pudieron borrar.
    // C-KILOMETROS-UNICOS: hasta 500 referencias vencidas, también cuando no hay almacén.
    escriturasEsperadas: 1150,
    correr: async (env, db) => {
      const retiradas = await depurarRecorridosCerrados(db);
      if (!env.BUCKET) return retiradas;
      const reintento = await reintentarArchivosPorBorrar(db, env.BUCKET);
      if (reintento.revisadas && reintento.borradas < reintento.revisadas)
        console.error('reloj: quedan carpetas de cuentas borradas por borrar', reintento);
      return retiradas + (await depurarFotos(db, env.BUCKET));
    },
  },
  // C-TASA-BCV-AUTO (Venezuela): la tasa oficial del día, a las 14:00 UTC (y a las 20:00 si no
  // hubo lectura). Una fila al día (dos si la portada trae la del lunes y falta la de hoy:
  // C-TASA-MODOS); el resto de las vueltas no lee ni escribe nada.
  { ...TAREA_TASA_BCV, escriturasEsperadas: 2 },
  // C-TASA-FECHA-VALOR: Camila vigila la tasa a las 8:00 y a las 17:00 de Caracas; solo escribe la
  // marca del turno (una fila) cuando avisa a Gerencia.
  { ...TAREA_VIGILA_TASA_BCV, escriturasEsperadas: 1 },
  // C-VIAJE-PROGRAMADO (todos los países): los viajes reservados empiezan a buscar conductor unos
  // minutos antes de su hora. Lee solo el índice de pendientes; sin ninguna que venza, no escribe.
  TAREA_VIAJES_PROGRAMADOS,
  // C-VIAJES-FIJOS (todos los países): cada salida de un viaje fijo nace 24 horas antes y el conductor
  // de confianza recibe su aviso 30 minutos antes. Lee solo los índices parciales de lo que vence.
  TAREA_VIAJES_FIJOS,
  // C-CUPON-DIVOOX: libera los regalos de lo que no se hizo y cierra los que se cortaron.
  TAREA_REGALOS,
  // C-SALDO-CLIENTE: devuelve el Saldo Divoox de los viajes que no se hicieron y cierra los cortados.
  TAREA_SALDO_CLIENTES,
  // C-SALDO-LOTES (cada hora): lo vencido y los avisos de vencimiento.
  TAREA_SALDO_LOTES,
  // C-REFERIDOS-EQUIPOS: los premios de referidos que ya se ganaron y los vencidos.
  TAREA_REFERIDOS,
  // C-CAMILA-APRENDE: los lunes arma la lista semanal de lo que Camila no supo (una vez por semana).
  TAREA_CAMILA_SEMANAL,
  // C-GERENTE-ZONA: deja «por pagar» la semana pasada de cada Gerente de Zona (una vez por semana).
  TAREA_GERENTES_SEMANAL,
  // C-RECARGA-PAGO-MOVIL: recuerda a los 30 minutos y sube a Gerencia a la hora (en horario).
  TAREA_RECARGAS_VIGILAR,
  // C-RECARGA-PAGO-MOVIL (cada hora): sin saldo o sin pago móvil, el aviso del día al responsable.
  TAREA_RECARGAS_AVISOS,
  TAREA_COMPLETAR_DATOS_GERENTE,
  // C-CAMILA: una vez al día borra los contadores de códigos de días anteriores y los códigos vencidos.
  TAREA_CAMILA_LIMPIEZA,
  // C-SIN-RESPONDER-ESCALA: lo que nadie responde, al Gerente de Zona a la hora y a Gerencia a las 4 h.
  TAREA_SIN_RESPONDER,
  // C-FALTA-FONDO-CIUDAD (Venezuela, cada hora): retiros esperando que el fondo en bolívares de su
  // Gerente no cubre, al equipo (campana y «Para revisar»), una vez al día por ciudad.
  TAREA_FALTA_FONDO_CIUDAD,
  // C-CORREO-REENVIAR-PERDIDOS: los indispensables que el cupo tiró, cuando el cupo ya se reinició.
  TAREA_CORREOS_PERDIDOS,
  // C-CAMILA-FALLOS: el resumen diario de fallos reportados, por correo al equipo.
  TAREA_CAMILA_RESUMEN_FALLOS,
  // Divoox Flex · Fase 3: ofertas vencidas, avisos por vencer, integraciones y limpieza (mismo reloj).
  ...TAREAS_FLEX,
  // C-FLEX-COMPRADOR: el aviso al comprador en cada etapa de antes de la ruta (China, aduana…).
  ...TAREAS_FLEX_COMPRADOR,
  // C-AVISO-ACTUALIZAR: un aviso al celular por versión nueva en la tienda, a quien va atrás.
  TAREA_AVISO_VERSION,
  // Flex · Fase 4: conciliación y recuperación de las billeteras, recarga automática y alertas.
  ...TAREAS_FINANZAS,
  {
    nombre: 'camila_inteligencia',
    critica: false,
    fondo: true,
    turnoPropio: true,
    escriturasEsperadas: 48,
    correr: async (_env, db) => {
      const { procesar } = await import('../camila/inteligencia');
      await procesar(db, () => resolverTickets(_env, db));
    },
  },
  // C-CASOS-SOPORTE: da su código a las gerencias nuevas y avisa al equipo, una sola vez, de cada
  // caso de soporte que lleva 24 horas sin moverse (de a 25 por hora; escribe solo lo que avisa).
  {
    nombre: 'casos_soporte',
    critica: false,
    cada: 'hora',
    minuto: 45, // C-RELOJ-ESCALONADO
    escriturasEsperadas: 85,
    correr: async (env, db) => {
      const { pasadaDeCasos } = await import('../casosSoporte/alarma');
      await pasadaDeCasos(env, db);
    },
  },
  // C-CAMILA-AUDITOR: mira si lo que se le contestó a la gente sirvió. Lee los mensajes nuevos y los
  // asuntos vivos, por tandas, y escribe solo lo que cambió (nada, si nada cambió).
  {
    nombre: 'auditor_camila',
    critica: false,
    cada: 'hora',
    minuto: 36, // C-RELOJ-ESCALONADO
    // Igual que PRESUPUESTO_AUDITOR de auditor/vuelta.ts (su prueba mide una vuelta llena).
    escriturasEsperadas: 1500,
    correr: async (_env, db) => {
      const { vueltaAuditor } = await import('../auditor/vuelta');
      const r = await vueltaAuditor(db);
      // Corrió con mensajes por leer y no dio ninguno por leído: que se vea, nunca en silencio.
      if (!r.apagado && !r.avanzo)
        throw new Error('auditor de Camila: hay mensajes por leer y no avanza');
      // Lo demás ya quedó guardado: solo falta que se vea en el estado de la tarea.
      if (r.errores) throw new Error(`auditor de Camila: ${r.errores} sin medir por un error`);
    },
  },
  // C-CAMILA-PROBLEMAS: los problemas repetidos de los casos y tickets cerrados, por tandas.
  {
    nombre: 'camila_problemas',
    critica: false,
    fondo: true,
    turnoPropio: true,
    // Igual que PRESUPUESTO_PROBLEMAS de camila/problemas.ts (su prueba mide una pasada entera).
    escriturasEsperadas: 74,
    correr: async (env, db) => {
      const { TAREA_CAMILA_PROBLEMAS } = await import('../camila/problemas');
      await TAREA_CAMILA_PROBLEMAS.correr(env, db);
    },
  },
  // C-COPIA-A-SU-HORA (F0-9): la copia de la base, a las 08:00 UTC en punto y por partes. Va la
  // última: es de fondo y cada vuelta copia unos segundos y unas filas (lo demás, en la siguiente).
  // Sin copia que seguir ni por empezar, una lectura y cero escrituras.
  {
    nombre: 'copia_base',
    critica: false,
    fondo: true,
    turnoPropio: true,
    // El turno, el avance de cada paso y soltar el turno.
    escriturasEsperadas: 40,
    correr: async (env, db) => {
      const { anotarErrorCopia, copiaDelReloj } = await import('../copiaBase');
      try {
        return await copiaDelReloj(env, db);
      } catch (e) {
        // En la base (no en la memoria de esta instancia): la salud lo ve igual desde cualquiera, y
        // el siguiente paso que sale bien lo borra.
        await anotarErrorCopia(db, e).catch((x: unknown) =>
          console.error('copia_base: no se pudo anotar el fallo', x),
        );
        throw e;
      }
    },
  },
];

export async function correrReloj(
  env: Env,
  db: D1Database,
  tareas: readonly TareaReloj[] = TAREAS_RELOJ,
) {
  // C-PRESUPUESTO-FILAS: las tareas usan la base envuelta que cuenta filas; si la vuelta pasa
  // del tope, las que faltan no corren y la vuelta queda con «presupuesto» fallida.
  const contada = contarFilas(db);
  // C-RELOJ-PESADAS (14 dic 2026): las filas que leyó cada tarea, para nombrar la que se come la
  // vuelta (el 14 dic una vuelta leyó 311.598 filas y no había forma de saber cuál).
  const leidasDe = new Map<string, number>();
  const medidas = tareas.map((t) => ({
    ...t,
    correr: async (e: Env, d: D1Database) => {
      const antes = contada.cuenta.leidas;
      try {
        return await t.correr(e, d);
      } finally {
        leidasDe.set(t.nombre, contada.cuenta.leidas - antes);
      }
    },
  }));
  const vuelta = await correrTareas(env, contada.db, medidas, Date.now, () =>
    pasoDelTope(contada.cuenta, PRESUPUESTO_VUELTA_RELOJ),
  );
  const de = (n: string) => vuelta.tareas.find((t) => t.nombre === n);
  const resumen = {
    // Va PRIMERO: la fila de tareas_programadas se corta a 2.000 caracteres y esto tiene que quedar.
    pesadas: pesadasDeLaVuelta(vuelta.tareas, leidasDe),
    // C-RELOJ-OCIOSO-SIN-ESCRITURAS: lo que leyeron y escribieron las tareas en esta vuelta. Queda
    // en tareas_programadas.resultado (la misma fila que ya se actualiza: no cuesta una escritura).
    // C-RELOJ-FILAS-PRIMERO: va antes de la lista de tareas, que pasa de los 2.000 caracteres y la
    // cortaba (16 dic 2026: desde las 16:00 UTC el dato se perdía y no se podía medir la vuelta).
    filas: { leidas: contada.cuenta.leidas, escritas: contada.cuenta.escritas },
    manager: de('manager')?.datos ?? null,
    sinRepartidor: (de('sin_repartidor')?.datos as number | undefined) ?? 0,
    conciliacion: de('conciliacion')?.datos ?? null,
    fotosBorradas: (de('fotos')?.datos as number | undefined) ?? 0,
    retiros: de('retiros')?.datos ?? null,
    conciliacionRetiros: de('conciliacion_retiros')?.datos ?? null,
    operaciones: de('operaciones')?.datos ?? null,
    tareas: Object.fromEntries(vuelta.tareas.map((t) => [t.nombre, t.ok ? 'ok' : 'error'])),
    cuando: new Date().toISOString(),
  };
  return { vuelta, resumen };
}

/**
 * C-RELOJ-PESADAS: las tareas de la vuelta que tardaron 2 s o más, o leyeron 10.000 filas o más,
 * con [milisegundos, filas leídas]. Así el latido y las vueltas que escriben dicen cuál pesa.
 */
export const PESADA_MS = 2_000;
export const PESADA_FILAS = 10_000;
export function pesadasDeLaVuelta(
  tareas: readonly { nombre: string; ms: number }[],
  leidasDe: ReadonlyMap<string, number>,
): Record<string, [number, number]> {
  return Object.fromEntries(
    tareas
      .map((t): [string, [number, number]] => [
        t.nombre,
        [Math.round(t.ms), leidasDe.get(t.nombre) ?? 0],
      ])
      .filter(([, [ms, filas]]) => ms >= PESADA_MS || filas >= PESADA_FILAS)
      .sort((a, b) => b[1][0] - a[1][0]),
  );
}

/**
 * ¿La petición trae el secreto del reloj? En tiempo constante; sin secreto configurado, nunca. Lo usan
 * /datos/reloj y el detalle interno de /datos/salud (C-SALUD-CAUSA-CON-SECRETO).
 */
export async function traeSecretoReloj(
  dado: string | undefined,
  secreto: string | undefined,
): Promise<boolean> {
  if (!secreto || !dado || dado.length !== secreto.length) return false;
  return igualesSeguro(dado, secreto);
}

async function igualesSeguro(a: string, b: string): Promise<boolean> {
  const h = async (x: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [ha, hb] = await Promise.all([h(a), h(b)]);
  return ha.every((v, i) => v === hb.at(i));
}

// ======================= Cliente: seguimiento =======================

/** El cliente cancela mientras el restaurante no haya aceptado; el dinero vuelve completo. */
operacion.post('/pedidos/:id/cancelar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const id = c.req.param('id');
  const ok = await cancelarConReembolso(c.env, db, id, {
    desde: ['pago_pendiente', 'pagado'],
    actorId: u.id,
    clienteId: u.id,
  });
  if (!ok)
    throw new ErrorDatos(
      'El restaurante ya está preparando tu pedido y no se puede cancelar. Si hay un problema, repórtalo y te ayudamos.',
      undefined,
      409,
    );
  await anotarEvento(db, id, 'cancelado_por_cliente');
  // C-AVISOS-COMIDA: el restaurante deja de prepararlo (antes no se enteraba con la app cerrada).
  await avisarPasoComida(c.env, db, id, 'cancelado_cliente');
  return c.json({ ok: true });
});

operacion.get('/pedidos/:id/seguimiento', async (c) => {
  const u = exigir(c);
  // El Manager también mira aquí: la app pregunta cada pocos segundos, más puntual que el reloj.
  await vigilarPedidos(c.env, base(c), c.req.param('id')).catch((e: unknown) =>
    console.error('manager: seguimiento', e),
  );
  // C-COMIDA-PAGO-RESTAURANTE: y los tiempos del pago directo de ESTE pedido (más puntual que el reloj).
  await vigilarPagosComida(c.env, base(c), c.req.param('id')).catch((e: unknown) =>
    console.error('pago de la comida: seguimiento', e),
  );
  const f = await base(c)
    .prepare(
      `SELECT p.*, ${CON_EVIDENCIAS}, ${CON_HITOS}, ${CON_AJUSTE}, r.nombre AS restaurante_nombre, r.dueno_id, r.lat AS rest_lat, r.lng AS rest_lng, ur.nombre AS repartidor_nombre, d.lat AS rep_lat, d.lng AS rep_lng, d.ubicacion_en AS rep_en,
        (SELECT 1 FROM kyc k WHERE k.usuario_id = p.repartidor_id AND k.estado = 'aprobado' AND k.selfie_miniatura IS NOT NULL) AS rep_foto,
        (SELECT a.auditiva FROM accesibilidad_repartidor a WHERE a.usuario_id = p.repartidor_id) AS rep_auditiva
      FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
      LEFT JOIN usuarios ur ON ur.id = p.repartidor_id LEFT JOIN repartidores d ON d.usuario_id = p.repartidor_id WHERE p.id = ?`,
    )
    .bind(c.req.param('id'))
    .first<FilaPedido>();
  if (!f || (f.cliente_id !== u.id && u.rol !== 'admin'))
    throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  const enRuta = f.estado === 'en_camino';
  // Por qué se canceló, para decírselo claro al cliente (lo anota el Manager en la bitácora).
  const motivo =
    f.estado === 'cancelado'
      ? await base(c)
          .prepare(
            "SELECT evento FROM bitacora_pedidos WHERE pedido_id = ? AND evento IN ('cancelado_por_cliente','rechazado_por_restaurante','cancelado_sin_respuesta','cancelado_sin_conductor','cancelado_pago_vencido','cancelado_restaurante_no_confirmo','cancelado_sin_cuenta_restaurante') ORDER BY id DESC LIMIT 1",
          )
          .bind(c.req.param('id'))
          .first<{ evento: string }>()
      : null;
  const motivoCancelacion =
    // C-COBRO-EN-MANO: el repartidor marcó «El cliente no pagó»: ni hubo pago ni devolución.
    f.estado === 'cancelado' && f.cobro_estado === 'no_pagado'
      ? 'no_pago'
      : motivo?.evento === 'cancelado_por_cliente'
        ? 'cliente'
        : motivo?.evento === 'rechazado_por_restaurante'
          ? 'restaurante'
          : motivo?.evento === 'cancelado_sin_respuesta'
            ? 'sin_respuesta'
            : // C-COMIDA-PAGO-RESTAURANTE: los tiempos del pago directo al restaurante.
              motivo?.evento === 'cancelado_sin_conductor'
              ? 'sin_conductor'
              : motivo?.evento === 'cancelado_pago_vencido'
                ? 'pago_vencido'
                : motivo?.evento === 'cancelado_restaurante_no_confirmo'
                  ? 'restaurante_no_confirmo'
                  : motivo?.evento === 'cancelado_sin_cuenta_restaurante'
                    ? 'restaurante_sin_cuenta'
                    : null;
  const { results: historial } = await base(c)
    .prepare(
      'SELECT estado, creado_en AS fecha FROM historial_estados WHERE pedido_id = ? ORDER BY id',
    )
    .bind(c.req.param('id'))
    .all<{ estado: string; fecha: string }>();
  // Tiempo estimado: lo que falta de cocina + el viaje a 25 km/h de ciudad (mínimo 5 min).
  const repLat = enRuta && f.rep_lat != null ? Number(f.rep_lat) : null;
  const repLng = enRuta && f.rep_lng != null ? Number(f.rep_lng) : null;
  const casa = f.lat != null && f.lng != null ? { lat: Number(f.lat), lng: Number(f.lng) } : null;
  const rest =
    f.rest_lat != null && f.rest_lng != null
      ? { lat: Number(f.rest_lat), lng: Number(f.rest_lng) }
      : null;
  // C-SEGUIMIENTO-HONESTO: la misma cuenta que el enlace compartido (pieza compartida).
  const { minutosEstimados, llegaAMasTardar } = estimacionLlegada({
    estado: String(f.estado),
    tiempoPrepMin: f.tiempo_prep_min == null ? null : Number(f.tiempo_prep_min),
    aceptadoMs: msDeBase(f.aceptado_en),
    restaurante: rest,
    casa,
    repartidor: repLat != null && repLng != null ? { lat: repLat, lng: repLng } : null,
  });
  const llegadaRango = rangoLlegada(Date.now(), minutosEstimados, llegaAMasTardar);
  const haceSegundos = enRuta ? segundosDesde(f.rep_en as string | null) : null;
  // C-HORA-LLEGADA: la hora de llegada que calculó el servidor con tráfico (la MISMA fila que ve el
  // equipo). Solo con el pedido en marcha y con repartidor; leer no calcula (una lectura por llave).
  const faseLlegada = faseDePedido({
    estado: String(f.estado),
    conRepartidor: f.repartidor_id != null,
    llegoAlRestaurante: f.h_llego_rest != null,
  });
  const llegadaEnVivo = faseLlegada
    ? llegadaParaMostrar(
        await leerLlegada(base(c), `pedido:${String(f.id)}`),
        faseLlegada,
        Date.now(),
        listoMsDe(f),
      )
    : null;
  return c.json({
    pedido: {
      ...aPedido(f),
      historial,
      motivoCancelacion,
      // C-COMIDA-PAGO-RESTAURANTE: a dónde y cuánto pagarle al restaurante, la tasa y el vencimiento.
      pagoComida: await vistaDePedido(
        base(c),
        String(f.id),
        f.cliente_id === u.id ? 'cliente' : 'admin',
      ),
      restaurante: rest,
      minutosEstimados,
      llegaAMasTardar,
      llegadaRango,
      llegadaEnVivo,
      // C-AGUA-RECARGA: las tres paradas de la recarga y el código que el cliente dicta en la puerta.
      recarga: await recargaDe(base(c), String(f.id)).then((r) =>
        r ? vistaRecarga(r, f.cliente_id === u.id ? 'cliente' : 'equipo') : null,
      ),
      // Solo el cliente ve su PIN: se lo da a quien reciba el pedido.
      pin:
        f.cliente_id === u.id
          ? ((
              await base(c)
                .prepare('SELECT pin FROM pines_entrega WHERE pedido_id = ?')
                .bind(c.req.param('id'))
                .first<{ pin: string }>()
            )?.pin ?? null)
          : null,
      // La reseña que dejó (con la respuesta del restaurante, si la hubo).
      resena:
        f.cliente_id === u.id
          ? await base(c)
              .prepare(
                'SELECT estrellas_restaurante, comentario, respuesta, respondida_en FROM calificaciones WHERE pedido_id = ?',
              )
              .bind(c.req.param('id'))
              .first<{
                estrellas_restaurante: number;
                comentario: string;
                respuesta: string | null;
                respondida_en: string | null;
              }>()
              .then((x) =>
                x
                  ? {
                      estrellas: Number(x.estrellas_restaurante),
                      comentario: x.comentario,
                      respuesta: x.respuesta,
                      respondidaEn: x.respondida_en,
                    }
                  : null,
              )
          : null,
      // Cobro directo por transferencia: el cliente ve a quién y a dónde transferir (nombre del
      // beneficiario y cuenta vigente), nada más. Solo el cliente del pedido y solo con repartidor.
      cuentaCobro:
        f.cliente_id === u.id &&
        f.repartidor_id &&
        String(f.metodo_pago ?? '') === 'transferencia_repartidor'
          ? await cuentaVigente(
              base(c),
              String(f.repartidor_id),
              ...(await paisDeZona(base(c), String(f.zona_id ?? 'US-FL-MIAMI')).then(
                (z) => [z.pais, z.moneda] as const,
              )),
            ).then((cu) =>
              cu
                ? {
                    tipo: cu.tipo,
                    banco: cu.banco,
                    titular: cu.titular,
                    identificador: cu.identificador,
                    verificacion: cu.verificacion,
                  }
                : null,
            )
          : null,
      repartidor: f.repartidor_id
        ? {
            // Solo el nombre de pila: la privacidad del repartidor también cuenta.
            nombre: String(f.repartidor_nombre ?? '').split(' ')[0],
            lat: repLat,
            lng: repLng,
            actualizado: enRuta ? ((f.rep_en as string | null) ?? null) : null,
            haceSegundos,
            senalPerdida: senalPerdida(haceSegundos),
            llegaEn5: f.h_llega5 != null,
            casiLlega: f.h_casi != null,
            llego: f.h_llego_cli != null,
            // C-FOTO-VERIFICADA: la foto aprobada contra su documento (como el perfil de Uber).
            foto: f.rep_foto ? `/datos/pedidos/${String(f.id)}/repartidor/foto` : null,
            // C-AUDITIVA-REPARTIDOR: el cliente le escribe por el chat en vez de llamarlo.
            dificultadAuditiva: Number(f.rep_auditiva ?? 0) === 1,
          }
        : null,
    },
  });
});

/**
 * Llamada con número oculto: el repartidor o el cliente de un pedido en marcha toca «Llamar»;
 * Twilio lo llama a él primero y, al contestar, marca al otro. Los dos ven el número de Divoox.
 */
operacion.post('/pedidos/:id/llamar', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      `SELECT p.cliente_id, p.repartidor_id, uc.telefono AS tel_cliente, ur.telefono AS tel_repartidor
       FROM pedidos p JOIN usuarios uc ON uc.id = p.cliente_id LEFT JOIN usuarios ur ON ur.id = p.repartidor_id
       WHERE p.id = ? AND p.estado IN ('aceptado','listo','en_camino')`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      repartidor_id: string | null;
      tel_cliente: string | null;
      tel_repartidor: string | null;
    }>();
  if (!p || (u.id !== p.cliente_id && u.id !== p.repartidor_id))
    throw new ErrorDatos('Este pedido no está en marcha contigo.', undefined, 409);
  if (!smsConfigurado(c.env))
    throw new ErrorDatos(
      'Las llamadas todavía no están activas. Escríbele por el chat del pedido.',
      undefined,
      409,
    );
  if (!p.repartidor_id) throw new ErrorDatos('Todavía no hay repartidor asignado.', undefined, 409);
  const soyCliente = u.id === p.cliente_id;
  const yo = telefonoE164(soyCliente ? p.tel_cliente : p.tel_repartidor);
  const otro = telefonoE164(soyCliente ? p.tel_repartidor : p.tel_cliente);
  if (!yo)
    throw new ErrorDatos(
      'Agrega tu número de celular en tu cuenta para poder llamar.',
      undefined,
      409,
    );
  if (!otro)
    throw new ErrorDatos(
      'La otra persona no tiene celular registrado. Escríbele por el chat del pedido.',
      undefined,
      409,
    );
  // C-LLAMADA-SOLO-DONDE-HAY-VOZ: fuera de los destinos de la voz de Divoox, al chat (nunca internacional).
  if (!llamadaPosibleEntre(c.env, yo, otro))
    throw new ErrorDatos(
      'La llamada no está disponible en este pedido. Escríbele por el chat del pedido.',
      undefined,
      409,
    );
  const llamadaId = nuevoId();
  try {
    await llamarConNumeroOculto(c.env, yo, otro);
  } catch (e) {
    console.error('llamada', e);
    await db
      .prepare("INSERT INTO llamadas (id, pedido_id, de_usuario, estado) VALUES (?, ?, ?, 'error')")
      .bind(llamadaId, id, u.id)
      .run();
    throw new ErrorDatos(
      'No pudimos conectar la llamada. Intenta otra vez o escribe por el chat.',
      undefined,
      503,
    );
  }
  await db
    .prepare(
      "INSERT INTO llamadas (id, pedido_id, de_usuario, estado) VALUES (?, ?, ?, 'llamando')",
    )
    .bind(llamadaId, id, u.id)
    .run();
  await anotarEvento(
    db,
    id,
    'llamada',
    soyCliente ? 'cliente → repartidor' : 'repartidor → cliente',
  );
  return c.json({ ok: true, estado: 'llamando' });
});

/** ¿Alguna línea del pedido exige mayoría de edad? (queda congelado en lineas_json al pedir). */
function lineasConEdad(f: Record<string, unknown>): boolean {
  try {
    const lineas = JSON.parse(String(f.lineas_json ?? '[]')) as { requiereEdad?: boolean }[];
    return lineas.some((l) => l.requiereEdad === true);
  } catch {
    return false;
  }
}

/**
 * Recogida en el local: el cliente llega y el restaurante marca la entrega (con el PIN del cliente
 * si lo pidió). Se cobra la tarjeta en ese momento, como en una entrega normal.
 */
operacion.post('/restaurante/pedidos/:id/entregado-local', async (c) => {
  const rid = await miRestauranteId(c);
  const db = base(c);
  const id = c.req.param('id');
  const { pin } = await leerCuerpo(c, z.object({ pin: z.string().trim().optional() }));
  const p = await db
    .prepare(
      `SELECT p.*, r.dueno_id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
       WHERE p.id = ? AND p.restaurante_id = ? AND p.estado = 'listo' AND EXISTS (SELECT 1 FROM recogidas rc WHERE rc.pedido_id = p.id)`,
    )
    .bind(id, rid)
    .first<Record<string, unknown>>();
  if (!p)
    throw new ErrorDatos('Este pedido no es una recogida lista para entregar.', undefined, 409);
  await verificarPinEntrega(
    db,
    id,
    pin,
    'El PIN no es correcto. Pídeselo al cliente: está en su app.',
  );
  if (lineasConEdad(p)) {
    // Mayoría de edad: el restaurante confirma que revisó el documento.
    const { mayorEdad } = await c.req
      .json<{ mayorEdad?: boolean }>()
      .catch(() => ({ mayorEdad: false }));
    if (mayorEdad !== true)
      throw new ErrorDatos(
        'Revisa el documento de quien recibe y confirma que es mayor de 21 antes de entregar.',
        'edad',
        409,
      );
  }
  // C-COBRO-AL-ENTREGAR: primero se registra la entrega, después se cobra (ver la entrega normal).
  const pi = String(p.stripe_pago ?? '');
  const inicial = await estadoInicial(db, id, pi);
  const dueno = String(p.dueno_id);
  try {
    await db.batch([
      sentenciaLiquidacion(db, id, pi, Number(p.total), inicial),
      db
        .prepare(
          "UPDATE pedidos SET estado = 'entregado', entregado_en = datetime('now') WHERE id = ? AND estado = 'listo'",
        )
        .bind(id),
      anotarEstado(db, id, 'entregado', dueno),
      db
        .prepare(
          "INSERT OR IGNORE INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, 'venta')",
        )
        .bind(nuevoId(), dueno, id, Number(p.pago_restaurante)),
      ...sentenciasCobroAnuncio(db, id, dueno, nuevoId()),
      db
        .prepare(
          "INSERT OR IGNORE INTO evidencias (pedido_id, tipo, clave, modo, confirmada_en) VALUES (?, 'entrega', '', 'local', datetime('now'))",
        )
        .bind(id),
    ]);
  } catch (e) {
    if (esEntregaRepetida(e)) throw new ErrorDatos('Este pedido ya se entregó.', undefined, 409);
    throw e;
  }
  // C-COBRO-SEGUNDO-PLANO: el cobro va primero, enseguida del lote (lo demás no lo hace esperar).
  await liquidar(c.env, db, id).catch((e: unknown) =>
    console.error('recogida: el cobro queda para el reloj', id, e),
  );
  // C-REFERIDOS: si era el primer pedido de un amigo invitado, quien lo invitó recibe su crédito.
  await premiarReferidoDelPedido(db, id).catch((e: unknown) =>
    console.error('referidos: crédito de quien invitó', id, e),
  );
  await avisarAlCliente(c.env, db, id, (i) => AVISOS.entregado(i));
  await whatsappPasoComida(c.env, db, id, 'entregado');
  return c.json({ ok: true });
});

/** El puente de Twilio: con el pase válido, marca al otro número con el de Divoox como remitente. */
// F9: la llamada pide GET, pero se acepta también POST (el método por defecto de Twilio).
operacion.on(['GET', 'POST'], '/twilio/puente', async (c) => {
  const a = await abrirPase(c.env, c.req.query('t') ?? '');
  // C-PRUEBAS-SOLO-AUTORIZADOS: en el sitio de pruebas el puente no marca a quien no está autorizado.
  if (!a || !c.env.TWILIO_FROM || !(await puedeSalir(c.env, 'numero', a)))
    throw new ErrorDatos('No encontrado.', undefined, 404);
  return c.body(twimlPuente(a, c.env.TWILIO_FROM), 200, { 'content-type': 'text/xml' });
});

/**
 * C-CLIENTE-AUSENTE: el pedido se cerró como «cliente no apareció». El dinero siguió el camino de
 * una entrega (el cliente paga, sin reembolso automático; el repartidor y el restaurante cobran lo
 * suyo, como en DoorDash y Uber Eats). Aquí: la bitácora, el aviso al cliente y el caso
 * para soporte (si el cliente reclama, soporte decide con la foto y la hora de cada paso).
 */
async function cerrarComoAusente(
  env: Env,
  db: D1Database,
  id: string,
  rep: { id: string; nombre: string; correo: string; idioma?: string },
  nota: string,
) {
  // La constancia es la evidencia (modo «ausente», con foto); el evento queda en la bitácora.
  await anotarEvento(db, id, 'cliente_ausente', nota);
  await avisarAlCliente(env, db, id, (i) => AVISOS.clienteAusente(i), 'cliente_ausente');
  const codigo = id.slice(0, 4).toUpperCase();
  await crearTicket(env, db, {
    tipo: 'soporte',
    nombre: `${rep.nombre} (repartidor)`,
    correo: rep.correo,
    idioma: rep.idioma === 'en' ? 'en' : 'es',
    asunto: `Cliente no apareció · pedido ${codigo}`,
    mensaje: [
      `El repartidor cerró el pedido ${codigo} como «cliente no apareció» después de avisar y esperar en la puerta.`,
      'Hay foto del lugar como constancia. El cliente pagó y el repartidor y el restaurante cobraron lo suyo.',
      nota ? `Nota del repartidor: ${nota}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    usuarioId: rep.id,
    pedidoId: id,
  }).catch((e: unknown) => console.error('cliente ausente: caso de soporte', id, e));
}

/** El cliente no aparece: el repartidor avisa desde la puerta; pasada la espera puede dejarlo en lugar seguro o, con PIN, cerrar como «cliente no apareció». */
operacion.post('/repartidor/pedidos/:id/no-aparece', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const p = await db
    .prepare(
      `SELECT p.id, ${CON_HITOS} FROM pedidos p WHERE p.id = ? AND p.repartidor_id = ? AND p.estado = 'en_camino'`,
    )
    .bind(id, u.id)
    .first<FilaPedido>();
  if (!p) throw new ErrorDatos('Este pedido no está en camino contigo.', undefined, 409);
  if (!p.h_llego_cli)
    throw new ErrorDatos('Todavía no estás en la puerta del cliente.', undefined, 409);
  const r = await db
    .prepare("INSERT OR IGNORE INTO hitos_pedido (pedido_id, hito) VALUES (?, 'no_aparece')")
    .bind(id)
    .run();
  if (r.meta.changes) {
    await anotarEvento(db, id, 'cliente_no_aparece');
    await avisarAlCliente(c.env, db, id, (i) => AVISOS.noAparece(i), 'no_aparece');
  }
  const desde = (
    await db
      .prepare("SELECT creado_en FROM hitos_pedido WHERE pedido_id = ? AND hito = 'no_aparece'")
      .bind(id)
      .first<{ creado_en: string }>()
  )?.creado_en;
  const minutos = minutosEsperaAusente(c.env);
  const hasta = (msDeBase(desde) ?? Date.now()) + minutos * 60_000;
  return c.json({ ok: true, esperaHasta: new Date(hasta).toISOString(), minutos });
});

/** El repartidor no puede seguir (antes de recoger): el pedido vuelve a buscar repartidor, sin castigo. */
operacion.post('/repartidor/pedidos/:id/soltar', async (c) => {
  const { u, db } = await miFicha(c);
  const id = c.req.param('id');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(1).max(200) }));
  const estado = await db
    .prepare('SELECT estado FROM pedidos WHERE id = ? AND repartidor_id = ?')
    .bind(id, u.id)
    .first<{ estado: string }>();
  if (!estado) throw new ErrorDatos('Este pedido no está contigo.', undefined, 409);
  if (estado.estado === 'en_camino')
    throw new ErrorDatos(
      'Ya recogiste el pedido: ahora hay que entregarlo. Si tienes un problema, repórtalo.',
      undefined,
      409,
    );
  if (await db.prepare('SELECT 1 FROM pagos_local WHERE pedido_id = ?').bind(id).first())
    throw new ErrorDatos(
      'Ya pagaste la comida de este pedido: entrégalo, o escribe a soporte si no puedes seguir.',
      undefined,
      409,
    );
  // C-AVISOS-COMIDA: sin aviso — lo soltó el mismo conductor.
  await soltarPedido(db, id, u.id, motivo);
  await anotarEvento(db, id, 'repartidor_solto', motivo);
  return c.json({ ok: true });
});

/** C-PERMISOS-FINOS: el equipo ve una foto de evidencia con su permiso, en su zona, y queda anotado. */
async function permitirFotoAlEquipo(
  c: Ctx,
  pedidoId: string,
  tipo: 'recogida' | 'entrega' | 'ticket',
) {
  const acceso = accesoDe(c);
  if (!tienePermiso(c, 'pedidos.fotos'))
    throw new ErrorDatos(
      'Tu acceso del equipo no incluye esto. Pídeselo a quien gestiona el equipo.',
      'permiso',
      403,
    );
  if (acceso) await exigirSegundoFactor(c, acceso);
  const db = base(c);
  await exigirPedidoEnAlcance(c, db, pedidoId);
  await anotarAccesoSensible(
    db,
    c.get('usuario')?.id ?? '',
    `pedido:${pedidoId}`,
    `foto_${tipo}`,
    'pedidos.fotos',
  );
}

/** Chat del pedido entre el cliente y el repartidor (y nuestro equipo lee si hay reclamo). */
async function pedidoDelChat(db: D1Database, id: string, u: { id: string; rol: string }) {
  const p = await db
    .prepare('SELECT id, estado, cliente_id, repartidor_id FROM pedidos WHERE id = ?')
    .bind(id)
    .first<{ id: string; estado: string; cliente_id: string; repartidor_id: string | null }>();
  const puede = p && (u.rol === 'admin' || p.cliente_id === u.id || p.repartidor_id === u.id);
  if (!p || !puede) throw new ErrorDatos('Ese pedido no existe.', undefined, 404);
  return p;
}

operacion.get('/pedidos/:id/mensajes', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const p = await pedidoDelChat(db, c.req.param('id'), u);
  const desde = Number(c.req.query('desde') ?? 0);
  // C-PERMISOS-FINOS: el equipo lee el chat con `pedidos.chat`, en su zona, y SIEMPRE queda en el
  // registro de lo que se vio: una fila por persona y pedido cada 30 minutos, sin depender de
  // `desde` (antes, `desde=0.5` se lo saltaba) y sin escribir en cada refresco.
  if (u.rol === 'admin') {
    if (!tienePermiso(c, 'pedidos.chat'))
      throw new ErrorDatos(
        'Tu acceso del equipo no incluye esto. Pídeselo a quien gestiona el equipo.',
        'permiso',
        403,
      );
    await exigirPedidoEnAlcance(c, db, p.id);
    await anotarAccesoSensibleUnaVez(db, u.id, `pedido:${p.id}`, 'chat_pedido', 'pedidos.chat');
  }
  // C-MODERACION: quien bloqueó a la otra persona deja de ver sus mensajes, y lo que el equipo
  // ocultó no lo ve nadie del pedido (el equipo sí, para revisar).
  const visibles = u.rol === 'admin' ? '' : sqlMensajeVisible('mensaje_pedido');
  const consulta = db.prepare(
    `SELECT m.id, m.de_usuario_id AS de, u.nombre, m.texto, m.creado_en AS en, m.foto_clave FROM mensajes_pedido m JOIN usuarios u ON u.id = m.de_usuario_id WHERE m.pedido_id = ? AND m.id > ? AND (m.texto <> '' OR m.foto_clave IS NOT NULL)${visibles} ORDER BY m.id LIMIT 200`,
  );
  const otro = u.id === p.cliente_id ? p.repartidor_id : p.cliente_id;
  const [{ results }, bloqueaste] = await Promise.all([
    (u.rol === 'admin' ? consulta.bind(p.id, desde) : consulta.bind(p.id, desde, u.id)).all<{
      id: number;
      de: string;
      nombre: string;
      texto: string;
      en: string;
      foto_clave: string | null;
    }>(),
    otro && u.rol !== 'admin' ? bloqueo(db, u.id, otro) : Promise.resolve(false),
  ]);
  return c.json({
    abierto: ['aceptado', 'listo', 'en_camino'].includes(p.estado) && !!p.repartidor_id,
    bloqueaste,
    mensajes: results.map(({ foto_clave, ...m }) => ({
      ...m,
      nombre: m.nombre.split(' ')[0],
      mio: m.de === u.id,
      ...(foto_clave ? { foto: true } : {}),
    })),
  });
});

/**
 * C-CHAT-FOTOS (como Instacart): una foto en el chat del pedido, para mostrar un reemplazo o dónde
 * dejar el pedido. Privada (chat/<pedido>/…): solo la ven los del pedido y soporte.
 */
operacion.post('/pedidos/:id/mensajes/foto', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const p = await pedidoDelChat(db, c.req.param('id'), u);
  if (!['aceptado', 'listo', 'en_camino'].includes(p.estado) || !p.repartidor_id)
    throw new ErrorDatos('Este pedido ya no está activo: el chat se cerró.', undefined, 409);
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
  const clave = `chat/${p.id}/${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  const nuevo = await db
    .prepare(
      "INSERT INTO mensajes_pedido (pedido_id, de_usuario_id, texto, foto_clave) VALUES (?, ?, '', ?)",
    )
    .bind(p.id, u.id, clave)
    .run();
  const para = u.id === p.cliente_id ? p.repartidor_id : p.cliente_id;
  if (!(await bloqueo(db, para, u.id)))
    await notificar(
      c.env,
      db,
      { id: para, app: para === p.repartidor_id ? 'repartidor' : 'cliente' },
      (i) => ({
        ...AVISOS.mensaje(i, u.nombre.split(' ')[0] ?? '', i === 'en' ? 'Photo' : 'Foto'),
        datos: { pedidoId: p.id },
      }),
    );
  // C-FOTO-ENTREGA-IPHONE: con su dirección, para que ninguna versión de la app diga «no se pudo».
  return c.json(
    { ok: true, url: `/datos/pedidos/${p.id}/mensajes/${String(nuevo.meta.last_row_id)}/foto` },
    201,
  );
});

operacion.get('/pedidos/:id/mensajes/:mid/foto', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const p = await pedidoDelChat(db, c.req.param('id'), u).catch(() => null);
  if (!p || !c.env.BUCKET) return c.text('No encontrado', 404);
  // C-MODERACION: la foto de alguien que bloqueó, o la que el equipo ocultó, tampoco se abre por
  // su dirección (el equipo sí la ve, para revisar el reporte).
  const f = await (
    u.rol === 'admin'
      ? db
          .prepare('SELECT foto_clave FROM mensajes_pedido m WHERE m.id = ? AND m.pedido_id = ?')
          .bind(Number(c.req.param('mid')), p.id)
      : db
          .prepare(
            `SELECT foto_clave FROM mensajes_pedido m WHERE m.id = ? AND m.pedido_id = ?${sqlMensajeVisible('mensaje_pedido')}`,
          )
          .bind(Number(c.req.param('mid')), p.id, u.id)
  ).first<{ foto_clave: string | null }>();
  if (!f?.foto_clave) return c.text('No encontrado', 404);
  const obj = await c.env.BUCKET.get(f.foto_clave);
  if (!obj) return c.text('No encontrado', 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers });
});

operacion.post('/pedidos/:id/mensajes', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const p = await pedidoDelChat(db, c.req.param('id'), u);
  if (!['aceptado', 'listo', 'en_camino'].includes(p.estado) || !p.repartidor_id)
    throw new ErrorDatos('Este pedido ya no está activo: el chat se cerró.', undefined, 409);
  const { texto: escrito } = await leerCuerpo(
    c,
    z.object({ texto: z.string().trim().min(1).max(500) }),
  );
  // C-MODERACION: las palabras ofensivas se tapan y el mensaje queda en la bandeja del equipo.
  const { texto, tapado } = taparOfensivas(escrito);
  const nuevo = await db
    .prepare('INSERT INTO mensajes_pedido (pedido_id, de_usuario_id, texto) VALUES (?, ?, ?)')
    .bind(p.id, u.id, texto)
    .run();
  if (tapado)
    await marcarPorFiltro(db, {
      tipo: 'mensaje_pedido',
      ref: String(nuevo.meta.last_row_id),
      objeto: 'pedido',
      objetoId: p.id,
      autorId: u.id,
      texto: escrito,
    });
  const para = u.id === p.cliente_id ? p.repartidor_id : p.cliente_id;
  // Si la otra persona lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!(await bloqueo(db, para, u.id)))
    await notificar(
      c.env,
      db,
      { id: para, app: para === p.repartidor_id ? 'repartidor' : 'cliente' },
      (i) => ({
        ...AVISOS.mensaje(i, u.nombre.split(' ')[0] ?? '', texto),
        datos: { pedidoId: p.id },
      }),
    );
  return c.json({ ok: true, ...(tapado ? { tapado: true } : {}) });
});

/** La foto de la recogida, de la entrega o del ticket: el cliente, el restaurante (dueño y su equipo), el repartidor y soporte. */
/**
 * C-CORREO-ENTREGA: la foto de una entrega por su enlace propio (el del correo), sin sesión. Vence
 * a los 7 días; un enlace inventado o vencido da «no encontrado».
 */
operacion.get('/entregas/foto/:token', async (c) => {
  const token = c.req.param('token');
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token) || !c.env.BUCKET) return c.text('No encontrado', 404);
  const f = await base(c)
    .prepare(
      `SELECT e.clave FROM fotos_entrega_publicas t JOIN evidencias e ON e.pedido_id = t.pedido_id AND e.tipo = 'entrega'
        WHERE t.token = ? AND t.creado_en > datetime('now', ?) AND e.clave <> ''`,
    )
    .bind(token, `-${DIAS_FOTO_ENTREGA} days`)
    .first<{ clave: string }>();
  if (!f) return c.text('No encontrado', 404);
  const obj = await c.env.BUCKET.get(f.clave);
  if (!obj) return c.text('No encontrado', 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, max-age=3600');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(obj.body, { headers });
});

operacion.get('/pedidos/:id/evidencia/:tipo', async (c) => {
  const u = exigir(c);
  const tipo = c.req.param('tipo');
  if (tipo !== 'recogida' && tipo !== 'entrega' && tipo !== 'ticket')
    return c.text('No encontrado', 404);
  // C-PERMISOS-FINOS (MON-5): el equipo ve una foto solo con `pedidos.fotos` (y su segundo factor si
  // está encendido), dentro de su zona, y cada vista deja una fila en `accesos_sensibles` (sin la
  // foto). Cliente, repartidor y restaurante siguen como siempre. La foto de la puerta de la casa no
  // pasa por aquí: el equipo no la ve nunca (C-FOTO-PUERTA).
  if (u.rol === 'admin') await permitirFotoAlEquipo(c, c.req.param('id'), tipo);
  const f = await base(c)
    .prepare(
      tipo === 'ticket'
        ? 'SELECT l.ticket_clave AS clave, p.cliente_id, p.repartidor_id, r.dueno_id, (SELECT 1 FROM miembros_restaurante mr WHERE mr.restaurante_id = r.id AND mr.usuario_id = ?) AS miembro FROM pagos_local l JOIN pedidos p ON p.id = l.pedido_id JOIN restaurantes r ON r.id = p.restaurante_id WHERE l.pedido_id = ? AND l.ticket_clave IS NOT NULL'
        : 'SELECT e.clave, p.cliente_id, p.repartidor_id, r.dueno_id, (SELECT 1 FROM miembros_restaurante mr WHERE mr.restaurante_id = r.id AND mr.usuario_id = ?) AS miembro FROM evidencias e JOIN pedidos p ON p.id = e.pedido_id JOIN restaurantes r ON r.id = p.restaurante_id WHERE e.pedido_id = ? AND e.tipo = ?',
    )
    .bind(...(tipo === 'ticket' ? [u.id, c.req.param('id')] : [u.id, c.req.param('id'), tipo]))
    .first<{
      clave: string;
      cliente_id: string;
      repartidor_id: string | null;
      dueno_id: string;
      miembro: number | null;
    }>();
  // También el equipo del restaurante (manager o staff), que opera los pedidos igual que el dueño.
  const puede =
    f &&
    (u.rol === 'admin' ||
      [f.cliente_id, f.repartidor_id, f.dueno_id].includes(u.id) ||
      (u.rol === 'restaurante' && f.miembro === 1));
  if (!f || !puede || !c.env.BUCKET) return c.text('No encontrado', 404);
  const obj = await c.env.BUCKET.get(f.clave);
  if (!obj) return c.text('No encontrado', 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers });
});

operacion.post('/pedidos/:id/calificar', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(
    c,
    z.object({
      estrellasRestaurante: z.number().int().min(1).max(5),
      estrellasRepartidor: z.number().int().min(1).max(5).nullable().default(null),
      culpaRestaurante: z.boolean().default(false),
      comentario: z.string().trim().max(500).default(''),
      // C-GUSTO-PLATOS: pulgar arriba o abajo por cada plato del pedido (opcional).
      platos: z
        .array(z.object({ platoId: z.string().min(1).max(80), gusta: z.boolean() }))
        .max(50)
        .default([]),
      // C-ELOGIOS-MOTIVOS: elogios (5 estrellas) o motivos (3 o menos) ya escritos, por código.
      etiquetasRestaurante: z.array(z.string().min(1).max(40)).max(12).default([]),
      etiquetasRepartidor: z.array(z.string().min(1).max(40)).max(12).default([]),
    }),
  );
  const db = base(c);
  const p = await db
    .prepare(
      "SELECT restaurante_id, repartidor_id, lineas_json FROM pedidos WHERE id = ? AND cliente_id = ? AND estado = 'entregado'",
    )
    .bind(c.req.param('id'), u.id)
    .first<{ restaurante_id: string; repartidor_id: string | null; lineas_json: string }>();
  if (!p) throw new ErrorDatos('Solo se califican pedidos entregados.', undefined, 409);
  // C-MODERACION: una reseña con palabras ofensivas se guarda tapada y NO se publica hasta que el
  // equipo la revise (las estrellas sí cuentan). El texto original queda en la bandeja.
  const { texto: comentario, tapado } = taparOfensivas(d.comentario);
  await db
    .prepare(
      // Actualizar sin borrar la fila: la respuesta del restaurante y la fecha original se conservan.
      `INSERT INTO calificaciones (pedido_id, estrellas_restaurante, estrellas_repartidor, culpa_restaurante, comentario) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(pedido_id) DO UPDATE SET estrellas_restaurante = excluded.estrellas_restaurante, estrellas_repartidor = excluded.estrellas_repartidor,
       culpa_restaurante = excluded.culpa_restaurante, comentario = excluded.comentario`,
    )
    .bind(
      c.req.param('id'),
      d.estrellasRestaurante,
      d.estrellasRepartidor,
      d.culpaRestaurante ? 1 : 0,
      comentario,
    )
    .run();
  if (!tapado) await liberarDelFiltro(db, 'resena', c.req.param('id'));
  if (tapado) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO contenido_oculto (tipo, ref, motivo) VALUES ('resena', ?, 'filtro')",
      )
      .bind(c.req.param('id'))
      .run();
    await marcarPorFiltro(db, {
      tipo: 'resena',
      ref: c.req.param('id'),
      objeto: 'pedido',
      objetoId: c.req.param('id'),
      autorId: u.id,
      texto: d.comentario,
    });
  }
  // Solo cuentan los platos que estaban en este pedido; calificar otra vez reemplaza los votos.
  const delPedido = platosDelPedido(String(p.lineas_json ?? '[]'));
  const votos = d.platos.filter((x) => delPedido.has(x.platoId));
  if (d.platos.length)
    await db.batch([
      db.prepare('DELETE FROM calificaciones_platos WHERE pedido_id = ?').bind(c.req.param('id')),
      ...votos.map((v) =>
        db
          .prepare(
            'INSERT INTO calificaciones_platos (pedido_id, plato_id, restaurante_id, gusta) VALUES (?, ?, ?, ?)',
          )
          .bind(c.req.param('id'), v.platoId, p.restaurante_id, v.gusta ? 1 : 0),
      ),
    ]);
  // C-ELOGIOS-MOTIVOS: solo las del tipo que tocan las estrellas; calificar otra vez las reemplaza.
  const etiquetas = [
    ...etiquetasValidas('restaurante', d.estrellasRestaurante, d.etiquetasRestaurante).map((x) => ({
      ...x,
      para: 'restaurante',
    })),
    ...(p.repartidor_id
      ? etiquetasValidas('repartidor', d.estrellasRepartidor, d.etiquetasRepartidor).map((x) => ({
          ...x,
          para: 'repartidor',
        }))
      : []),
  ];
  await db.batch([
    db.prepare('DELETE FROM calificaciones_etiquetas WHERE pedido_id = ?').bind(c.req.param('id')),
    ...etiquetas.map((x) =>
      db
        .prepare(
          'INSERT INTO calificaciones_etiquetas (pedido_id, para, tipo, etiqueta, repartidor_id, restaurante_id) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          c.req.param('id'),
          x.para,
          x.tipo,
          x.etiqueta,
          p.repartidor_id ?? null,
          p.restaurante_id,
        ),
    ),
  ]);
  return c.json({ ok: true });
});
