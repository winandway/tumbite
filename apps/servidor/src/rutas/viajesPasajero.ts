import { SQL_CAMINO_PROTEGIDO, SQL_SEGUNDOS_ESPERA } from '../esperaProtegida';
import { validarConsulta } from '../llegadaSegura';
import {
  SQL_DEUDAS_SIN_FECHA,
  SQL_TARIFAS_SIN_COMISION,
  SQL_VIAJES_COLGADOS,
} from '../saludViajesSql';
import { exigirDireccionPermitida } from '../geobloqueo';
import {
  LIMITES_REGLA_ESPERA,
  type PuntosEsperaDelViaje,
  type ReglaEsperaPuntos,
  entornoDeHost,
} from '@tumbite/compartido';
import {
  METROS_LLEGUE_LEJOS,
  SQL_ESPERA_DESDE,
  cargoARevision,
  llegadaLejosSinPin,
  ponerEnPunto,
  confirmarViajeParaPasajero,
  recogidaRealParaPasajero,
} from './pinMataMapa';
import { codigoParaPasajero } from './pinConSalida';
import { aplicarEspecial, baseDeEspeciales, vigenteEspecial } from '../tarifasEspeciales';
import { pasarEsperaAlAbrir } from '../lugarEspera';
import { frenarSinCelularConfirmado } from '../telefonoVuelta';
import { exigirPuntoEnElPais } from '../destinoEnElPais';
import { avisarPasoViaje } from '../avisosViaje';
import { MOTIVO_CLIENTE_PIDIO_OTRO, senalDelConductor } from '../unViajeUnConductor';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from '../mensajesEn';
import { leerLlegada, llegadaParaMostrar, rutaParaPasajero } from '../llegadaEstimada';
import {
  SQL_CASOS_PANICO,
  cerrarPanico,
  chatPanico,
  escribirPanico,
  casoDelToque,
  panicoReciente,
  responderPanico,
  subirPorAyuda,
  toqueConClave,
  sumarToque,
} from '../panicoCaso';
import {
  EN_CURSO,
  anotarEnCurso,
  enCursoDe,
  enCursoViaje,
  tomarCaso,
  ventanaEnCurso,
} from '../emergenciaEnCurso';
import { conRespaldo } from '../emergenciaColumnas';
import { avisarToqueSinCurso, esPrimerToqueSinCurso } from '../emergenciaSinCurso';
import { leerRespuestaPanico } from '../panicoRespuesta';
import { Hono } from 'hono';
import { resumenChatViaje } from './chatViaje';
import { UMBRALES_VIAJE_REAL } from '../viajeReal';
import { direccionDeRecogida } from './fotoPuerta';
import {
  esPagoACelular,
  metrosEntre as metrosEntrePuntos,
  pagaEnMano,
  esPagoDividido,
  partesConMonto,
  partesEnMano,
  rangoParteDividida,
} from '@tumbite/compartido';
import { z } from 'zod';
import {
  type CotizacionViaje,
  kmMaximoDe,
  SERVICIOS_VIAJE,
  type TarifaViaje,
  VIGENCIA_COTIZACION_S,
  cargoCancelacionJusto,
  cotizarViaje,
  conRecargoNoche,
  esHoraDeNoche,
  franjaDePrecio,
  esquemaCotizarViaje,
  direccionConReferencia,
  esquemaTarifaViaje,
  esquemaPaqueteEnvio,
  type PaqueteEnvio,
  type PedidoCotizacion,
  telefonoCanonico,
  TARIFA_CARGA_VENEZUELA,
  VALOR_MAXIMO_ENVIO_POR_DEFECTO,
  tarifaDeCategoria,
  categoriasOfrecidas,
  esServicioDeEnvio,
  tarifaDeCarga,
  vehiculosCargaOfrecidos,
  montoAyudantes,
  type VehiculoCarga,
  type CategoriaViaje,
  type PuntoViaje,
  numeroEmergencia,
  perfilPasajeros,
  tienePerfilPasajerosPropio,
  METODOS_PAGO_VIAJE,
  RADIO_CIUDAD_NUEVA_KM,
  monedaDeViajes,
  tarifaDeMercadoEn,
  distanciaKm,
  estimarRuta,
  faseDeViaje,
  rangoPrefijo,
  sinPlusCode,
  montoEnMano,
  referenciaConTasa,
  MONEDA_SALDO_DIVOOX,
  cuentaConSaldo,
} from '@tumbite/compartido';
import { leerEmergencia, ubicacionNuevaDePanico } from '../panicoUbicacionNueva';
import {
  aunqueSeCorte,
  avisosQueSalieron,
  idDelToque,
  correrConMarca,
  correrSinMarca,
  enSegundoPlano,
  sinFrenar,
  turnoParaTodos,
} from '../panicoSalida';
import {
  type UbicacionEnviada,
  anotarHora,
  elegirLugar,
  horaDeLectura,
  esSuya,
  ubicacionGuardada,
} from '../ubicacionPanico';
import { SQL_QUIEN_VA } from '../panicoQuienVa';
import { avisarEmergenciaViaje } from '../panicoAvisosCaso';
import { exigirOperacionEnSuEstado } from '../celdas';
import type { Env } from '../env';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { cambiarEstadoViaje, hayConductorQueRecibe, repartirOperaciones } from '../operaciones';
import { despuesDelCargo, exigirSinSuspension } from '../cancelacionCredito';
import {
  apartarSaldoViaje,
  cobrarDeudasConSaldo,
  liberarSaldoViaje,
  saldoDeCliente,
} from '../saldoCliente';
import { DIAS_VENCE_PRONTO, detalleSaldo } from '../saldoLotes';
import { bienvenidaPendiente, bienvenidaPorConfirmar } from '../saldoRegalos';
import {
  comisionConductor,
  devolverReservaViaje,
  devolverReservasSinViaje,
  devolverReservasViaje,
  exigirComisionEnMoneda,
  horaDelEvento,
} from '../finanzas/conductor';
import { zCodigoCiudad } from '../codigoCiudad';
import { prepararCiudad } from '../guardarCiudad';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { metodosPagoDeZona } from '../metodosPagoZona';
import { tasaDeOperacion, tasaParaFijar } from './tasasReferencia';
import { ErrorDatos, leerCuerpo } from '../validar';
import { esquemaParaOtro, llevaEfectivo, primerNombre, revisarParaOtro } from '../viajeTercero';
import { abrirCobroViaje, propinaViaje, soltarCobroViaje } from '../viajesCobro';
import { noAbordoParaMostrar } from '../noAbordo';
import { ESTADOS_ACTIVOS, crearViajeDeCotizacion, pinNuevo, programarViaje } from '../viajeCrear';
import { revisarDesvio } from './seguridadViaje';
import { enviarSms } from '../sms';
import { encenderServicioEnZona, estadoServicioEnZona, exigirPuedeEncender } from './servicios';
import { leerConfigPais, paisIncompleto } from '../internacional/paises';
import { zonaParaCuenta } from './zonas';
import { conPrecioNocheRuta, conPrecioZona, rutaPrecioPara } from '../precioZona';
import { REUSO_RUTA_MINUTOS, REUSO_RUTA_RADIO_M, rutaParaCotizar } from '../rutaPorCalles';
import { multiplicadorVigente } from '../viajesDinamica';
import { paradasDe } from './paradasViaje';
import { sectoresEnSegundoPlano } from '../sectorPunto';
import { SQL_TARIFA_SERVICIO, quienPagaViaje, tarifaServicioViaje } from '../finanzas/quienPaga';
import {
  apartarPuntosEspera,
  devolverPuntosEspera,
  esperaDelViaje,
  fijarReglaDelViaje,
  guardarPromoEspera,
  historialPuntosEspera,
  promosEsperaPuntos,
  puntosDeOperacion,
  puntosGanadosEn,
  saldoPuntosEspera,
  usoDePuntos,
} from '../esperaPuntos';
import type { DesgloseViaje } from '@tumbite/compartido';
import { accesoDe, filtroAlcance, servicioOperacionSql, tienePermiso } from '../accesoInterno';
import { conductorDeConfianzaParaPedir } from './viajesFijos';
import { TEXTO_DIRECTO, anotarViajeDirecto, conductorDirectoParaPedir } from './viajeDirecto';
import { aparatoDe } from './regalosDivoox';
import { apartarFundador, fundadorParaCliente } from '../fundador';
import { cortoEnvioDestinatario } from '../smsVenezuelaTextos';
import {
  COLUMNAS_REGALO_PASAJERO,
  type FilaRegaloPasajero,
  JOIN_REGALO_PASAJERO,
  alerta,
  apartarRegalo,
  conRegalo,
  liberarRegalo,
  regaloParaCliente,
  regaloPasajero,
} from '../regalosDivoox';
import { encenderRegalosDeFabrica } from '../regalosCiudadNueva';
import { marcasVerificadoSql } from '../marcasVerificado';
import { llamadaOcultaDisponible } from './llamadaViaje';
import { llamadaAppDelViaje } from './llamadaApp';
import { recogidaParaPasajero } from './recogidaViaje';
import { frenarDivooxVieja } from '../appVieja';

/**
 * Divoox Moto · Fase M1 (docs/PLAN-MOTO-PASAJEROS.md): la tarifa por ciudad que guarda el
 * superadmin y la cotización con PRECIO FIJO del pasajero (C-VIAJE-PRECIO-FIJO). La cotización se
 * guarda en el servidor y vence a los 5 minutos: al pedir (M2) solo viaja su id, así el precio no
 * se puede alterar desde la app. Moto existe solo en el sitio de pruebas (C-MOTO-SOLO-PRUEBAS):
 * en producción el servicio no está implementado y la cotización responde «no disponible».
 */
export const viajesPasajero = new Hono<{ Bindings: Env; Variables: Variables }>();

export type FilaTarifa = {
  id: string;
  servicio_id: string;
  zona_id: string;
  moneda: string;
  base: number;
  por_km: number;
  por_minuto: number;
  minimo: number;
  espera_gratis_s: number;
  por_minuto_espera: number;
  cancelacion_gratis_s: number;
  cargo_cancelacion: number;
  cargo_no_se_presento: number;
  tope_dinamico_pb: number;
  redondeo: number;
  cargo_fijo: number;
  factor_calle_pb: number;
  velocidad_kmh: number;
  xl_pb: number | null;
  comfort_pb: number | null;
  premium_pb: number | null;
  espera_parada_gratis_s: number | null;
  valor_maximo: number | null;
  carga_van_pb?: number | null;
  carga_350_pb?: number | null;
  carga_cerrado_pb?: number | null;
  carga_mudanza_pb?: number | null;
  carga_refrigerado_pb?: number | null;
  carga_refrigerado_minimo?: number | null;
  cargo_ayudante?: number | null;
  km_maximo?: number | null;
  umbral_precio_zona_pb?: number | null;
  recargo_noche_pb?: number | null;
  noche_desde_h?: number | null;
  noche_hasta_h?: number | null;
  de_prueba: number;
  activa: number;
  motivo: string;
  creada_por: string | null;
  creada_en: string;
  cerrada_en: string | null;
};

export function filaATarifa(f: FilaTarifa): TarifaViaje {
  return {
    base: f.base,
    porKm: f.por_km,
    porMinuto: f.por_minuto,
    minimo: f.minimo,
    esperaGratisS: f.espera_gratis_s,
    porMinutoEspera: f.por_minuto_espera,
    cancelacionGratisS: f.cancelacion_gratis_s,
    cargoCancelacion: f.cargo_cancelacion,
    cargoNoSePresento: f.cargo_no_se_presento,
    topeDinamicoPb: f.tope_dinamico_pb,
    redondeo: f.redondeo,
    cargoFijo: f.cargo_fijo,
    factorCallePb: f.factor_calle_pb,
    ...(f.xl_pb ? { xlPb: f.xl_pb } : {}),
    ...(f.comfort_pb ? { comfortPb: f.comfort_pb } : {}),
    ...(f.premium_pb ? { premiumPb: f.premium_pb } : {}),
    esperaParadaGratisS: f.espera_parada_gratis_s ?? 120,
    ...(f.valor_maximo != null ? { valorMaximo: f.valor_maximo } : {}),
    // C-CARGA: factores de cada vehículo y monto por ayudante (solo en la tarifa de Carga).
    ...(f.carga_van_pb ? { cargaVanPb: f.carga_van_pb } : {}),
    ...(f.carga_350_pb ? { carga350Pb: f.carga_350_pb } : {}),
    ...(f.carga_cerrado_pb ? { cargaCerradoPb: f.carga_cerrado_pb } : {}),
    ...(f.carga_mudanza_pb ? { cargaMudanzaPb: f.carga_mudanza_pb } : {}),
    // C-CARGA-REFRIGERADA: el camión refrigerado (sin factor, la ciudad no lo ofrece).
    ...(f.carga_refrigerado_pb ? { cargaRefrigeradoPb: f.carga_refrigerado_pb } : {}),
    ...(f.carga_refrigerado_minimo ? { cargaRefrigeradoMinimo: f.carga_refrigerado_minimo } : {}),
    ...(f.cargo_ayudante != null ? { cargoAyudante: f.cargo_ayudante } : {}),
    velocidadKmh: f.velocidad_kmh,
    ...(f.km_maximo != null ? { kmMaximo: f.km_maximo } : {}),
    ...(f.umbral_precio_zona_pb != null ? { umbralPrecioZonaPb: f.umbral_precio_zona_pb } : {}),
    // C-RECARGO-NOCHE: la tarifa nocturna de la ciudad (sin ella, sin recargo; sin horas, 21 a 6).
    ...(f.recargo_noche_pb ? { recargoNochePb: f.recargo_noche_pb } : {}),
    ...(f.noche_desde_h != null ? { nocheDesdeH: f.noche_desde_h } : {}),
    ...(f.noche_hasta_h != null ? { nocheHastaH: f.noche_hasta_h } : {}),
  };
}

function tarifaPublica(f: FilaTarifa) {
  return {
    id: f.id,
    servicio: f.servicio_id,
    zona: f.zona_id,
    moneda: f.moneda,
    ...filaATarifa(f),
    dePrueba: f.de_prueba === 1,
    activa: f.activa === 1,
    motivo: f.motivo,
    creadaPor: f.creada_por,
    creadaEn: f.creada_en,
    cerradaEn: f.cerrada_en,
  };
}

/** La tarifa activa de un servicio en una zona, o null. */
/** C-SIN-PLUS-CODE: una dirección guardada, para mostrar. */
const sinCodigo = (x: string) => sinPlusCode(x) || x;

export async function tarifaActiva(
  db: D1Database,
  servicio: string,
  zona: string,
): Promise<FilaTarifa | null> {
  return db
    .prepare('SELECT * FROM tarifas_viaje WHERE servicio_id = ? AND zona_id = ? AND activa = 1')
    .bind(servicio, zona)
    .first<FilaTarifa>();
}

/** Un viaje «típico» de Moto para estimar la comisión: 5 km por calle (aproximado, se dice así). */
export const KM_VIAJE_TIPICO = 5;

/**
 * C-SALDO-CARRERAS (13 nov 2026): la comisión de un viaje típico de Moto en la ciudad del conductor,
 * con la tarifa vigente y la política que rija. 0 si no hay tarifa o no rige el prepago. No escribe nada.
 */
export async function comisionTipicaMoto(
  db: D1Database,
  zona: { id: string; pais: string; moneda: string },
): Promise<number> {
  // C-CARRO-TARIFA-VE: en una ciudad solo de Carro, la comisión típica sale de la tarifa de Carro.
  const deMoto = await tarifaActiva(db, 'moto', zona.id);
  const fila = deMoto ?? (await tarifaActiva(db, 'carro', zona.id));
  if (!fila) return 0;
  const t = filaATarifa(fila);
  const total = cotizarViaje(t, {
    distanciaM: KM_VIAJE_TIPICO * 1000,
    duracionS: Math.round((KM_VIAJE_TIPICO / t.velocidadKmh) * 3600),
  }).total;
  const c = await comisionConductor(db, {
    servicio: deMoto ? 'ride' : 'car',
    pais: zona.pais,
    ciudad: zona.id,
    moneda: zona.moneda,
    valor: total,
  });
  return c?.monto ?? 0;
}

const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

// ---------------------------------------------------------------- superadmin

viajesPasajero.get('/admin/viajes/tarifas', async (c) => {
  exigir(c, 'admin');
  const q = z
    .object({ servicio: z.enum(SERVICIOS_VIAJE).optional(), zona: z.string().max(64).optional() })
    .parse(c.req.query());
  const { results } = await base(c)
    .prepare(
      `SELECT * FROM tarifas_viaje WHERE (? IS NULL OR servicio_id = ?) AND (? IS NULL OR zona_id = ?)
        ORDER BY servicio_id, zona_id, activa DESC, creada_en DESC LIMIT 200`,
    )
    .bind(q.servicio ?? null, q.servicio ?? null, q.zona ?? null, q.zona ?? null)
    .all<FilaTarifa>();
  // Con una ciudad concreta, también en qué moneda cobra (null = no existe): el formulario de abrir un
  // servicio decide con eso si enseña la tarifa que ya tiene, la de mercado o las casillas.
  const ciudad = q.zona
    ? await base(c)
        .prepare('SELECT moneda FROM zonas WHERE id = ?')
        .bind(q.zona)
        .first<{ moneda: string }>()
    : null;
  return c.json({ tarifas: results.map(tarifaPublica), ciudad });
});

/**
 * Nueva versión de la tarifa: cierra la activa (si hay) y abre esta, en un solo lote. Nunca se
 * edita una tarifa: así cada cotización vieja sigue apuntando a la tarifa con que se calculó.
 */
viajesPasajero.post('/admin/viajes/tarifas', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      servicio: z.enum(SERVICIOS_VIAJE),
      zona: z.string().trim().min(2).max(40),
      tarifa: esquemaTarifaViaje,
      dePrueba: z.boolean().default(true),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const nueva = await guardarTarifaViaje(base(c), admin.id, d);
  return c.json({ tarifa: nueva ? tarifaPublica(nueva) : null }, 201);
});

/** Una versión nueva de la tarifa de un servicio en una ciudad (la usan el panel y «abrir ciudad»). */
export async function guardarTarifaViaje(
  db: D1Database,
  adminId: string,
  d: {
    servicio: (typeof SERVICIOS_VIAJE)[number];
    zona: string;
    tarifa: TarifaViaje;
    dePrueba: boolean;
    motivo: string;
  },
): Promise<FilaTarifa | null> {
  const zona = await db
    .prepare('SELECT id, pais, moneda FROM zonas WHERE id = ?')
    .bind(d.zona)
    .first<{ id: string; pais: string; moneda: string }>();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  // C-COMISION-MONEDA: una tarifa en una moneda sin política de comisión no se activa.
  await exigirComisionEnMoneda(db, d.servicio, zona);
  const antes = await tarifaActiva(db, d.servicio, zona.id);
  const id = nuevoId();
  const t = d.tarifa;
  await db.batch([
    db
      .prepare(
        "UPDATE tarifas_viaje SET activa = 0, cerrada_en = datetime('now') WHERE servicio_id = ? AND zona_id = ? AND activa = 1",
      )
      .bind(d.servicio, zona.id),
    db
      .prepare(
        `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
           espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion,
           cargo_no_se_presento, tope_dinamico_pb, redondeo, cargo_fijo, factor_calle_pb, velocidad_kmh,
           de_prueba, motivo, creada_por, xl_pb, valor_maximo, comfort_pb, premium_pb, espera_parada_gratis_s,
           km_maximo, umbral_precio_zona_pb, recargo_noche_pb, noche_desde_h, noche_hasta_h,
           carga_van_pb, carga_350_pb, carga_cerrado_pb, carga_mudanza_pb, cargo_ayudante,
           carga_refrigerado_pb, carga_refrigerado_minimo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.servicio,
        zona.id,
        zona.moneda,
        t.base,
        t.porKm,
        t.porMinuto,
        t.minimo,
        t.esperaGratisS,
        t.porMinutoEspera,
        t.cancelacionGratisS,
        t.cargoCancelacion,
        t.cargoNoSePresento,
        t.topeDinamicoPb,
        t.redondeo,
        t.cargoFijo,
        t.factorCallePb,
        t.velocidadKmh,
        d.dePrueba ? 1 : 0,
        d.motivo,
        adminId,
        t.xlPb ?? null,
        t.valorMaximo ?? null,
        t.comfortPb ?? null,
        t.premiumPb ?? null,
        t.esperaParadaGratisS,
        t.kmMaximo ?? null,
        t.umbralPrecioZonaPb ?? null,
        t.recargoNochePb ?? null,
        t.nocheDesdeH ?? null,
        t.nocheHastaH ?? null,
        t.cargaVanPb ?? null,
        t.carga350Pb ?? null,
        t.cargaCerradoPb ?? null,
        t.cargaMudanzaPb ?? null,
        t.cargoAyudante ?? null,
        t.cargaRefrigeradoPb ?? null,
        t.cargaRefrigeradoMinimo ?? null,
      ),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        adminId,
        'viaje.tarifa',
        `tarifa:${d.servicio}:${zona.id}`,
        JSON.stringify(antes ?? null),
        JSON.stringify({ id, ...t, dePrueba: d.dePrueba, motivo: d.motivo }),
      ),
  ]);
  return db.prepare('SELECT * FROM tarifas_viaje WHERE id = ?').bind(id).first<FilaTarifa>();
}

/**
 * C-MOTO-VENEZUELA: abrir un servicio de viajes en una ciudad es UN paso del panel (no código): crea
 * o pone al día la ciudad, le pone la tarifa (la de mercado del país si no se escribe otra) y
 * enciende el servicio en esa ciudad. Comida queda «próximamente» en una ciudad nueva cuyo país
 * todavía no tiene tarifas de comida. En producción manda la compuerta del país (C-MOTO-POR-PAIS).
 */
viajesPasajero.post('/admin/viajes/ciudades', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      servicio: z.enum(SERVICIOS_VIAJE),
      zona: z.object({
        id: zCodigoCiudad,
        // C-ZONA-GUARDAR-SIN-PISAR: obligatorios solo en una ciudad nueva (los exige `prepararCiudad`).
        nombre: z.string().trim().min(2).max(60).optional(),
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
        radioKm: z.number().min(1).max(100).optional(),
        zonaHoraria: z.string().trim().min(3).max(60).optional(),
        moneda: z.string().trim().length(3).toUpperCase().optional(),
      }),
      tarifa: esquemaTarifaViaje.optional(),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const pais = d.zona.id.slice(0, 2);
  // C-PAIS-SIN-PERFIL-NO-ABRE-VIAJES (24 dic 2026): un país sin perfil propio usaría las reglas de
  // Estados Unidos (placa por estado, tarjeta, antecedentes con proveedor). Primero su perfil.
  if (!tienePerfilPasajerosPropio(pais))
    throw new ErrorDatos(
      'Este país todavía no tiene su perfil de viajes. Hay que crearlo antes de abrir una ciudad.',
      'zona',
      422,
    );
  // C-ZONA-GUARDAR-SIN-PISAR: una ciudad que ya existe conserva su moneda, y lo que no llega escrito.
  const ciudad = await prepararCiudad(
    db,
    { ...d.zona, pais, activa: true },
    { radioKm: RADIO_CIUDAD_NUEVA_KM.viajes, moneda: monedaDeViajes(pais) },
  );
  const { moneda } = ciudad;
  // C-TABULADOR-VIGIA: volver a abrir una ciudad que ya tiene su tarifa (la del tabulador de El Vigía,
  // con su tarifa nocturna, o la que puso el equipo) NO la cambia por la de mercado: solo una tarifa
  // escrita a propósito la reemplaza. Antes, un segundo «abrir» (o el guion del sitio de pruebas
  // cuando una cotización fallaba) borraba el 0,46 $/km y el +30 % de noche.
  const yaTenia = d.tarifa ? null : await tarifaActiva(db, d.servicio, d.zona.id);
  // C-CARRO-TARIFA-VE: Moto y Carro en Venezuela traen la tarifa de mercado si no se escribe otra. Va en
  // la moneda del país: a una ciudad que cobra en otra no se le pone (3 soles no son 3 dólares).
  const tarifa = d.tarifa ?? tarifaDeMercadoEn(pais, d.servicio, moneda);
  if (!tarifa && !yaTenia)
    throw new ErrorDatos('Escribe la tarifa del servicio para esta ciudad.', 'tarifa', 422);
  // Antes de tocar nada: la compuerta del servicio y la comisión en la moneda de la ciudad.
  await exigirPuedeEncender(c, d.servicio, pais);
  await exigirComisionEnMoneda(db, d.servicio, { pais, moneda });
  // C-PANICO-ANTES-DE-ACTIVAR retirado (15 dic 2026, orden de Richard): abrir el servicio en una
  // ciudad sin responsable de pánico ya no se frena (C-SIN-AVISO-PANICO-SIN-RESPONSABLE).
  await ciudad.escribir();
  // C-CIUDAD-NACE-CON-REGALOS: la ciudad nueva nace con los tres regalos de bienvenida.
  if (!ciudad.existia) await encenderRegalosDeFabrica(c.env, db, d.zona.id, admin.id);
  if (!ciudad.existia && paisIncompleto(pais, await leerConfigPais(db, pais)))
    await db
      .prepare(
        `UPDATE servicios_zona SET estado = 'proximamente', motivo = 'ciudad abierta solo para viajes', actualizado_por = ?,
           actualizado_en = datetime('now') WHERE servicio_id = 'comida' AND zona_id = ?`,
      )
      .bind(admin.id, d.zona.id)
      .run();
  const fila =
    yaTenia ??
    (tarifa
      ? await guardarTarifaViaje(db, admin.id, {
          servicio: d.servicio,
          zona: d.zona.id,
          tarifa,
          dePrueba: true,
          motivo: d.motivo,
        })
      : null);
  const estado = await encenderServicioEnZona(c, admin.id, d.servicio, d.zona.id, d.motivo);
  // C-REGISTRO-TODO-EL-PAIS: los que esperan en esta ciudad pasan solos (nunca frena la apertura).
  await pasarEsperaAlAbrir(
    c.env,
    db,
    d.zona.id,
    entornoDeHost(new URL(c.req.url).host) === 'produccion',
  );
  return c.json(
    {
      zona: { id: d.zona.id, pais, moneda },
      tarifa: fila ? tarifaPublica(fila) : null,
      estado,
    },
    201,
  );
});

// ---------------------------------------------------------------- pasajero

/**
 * C-RUTA-POR-CALLES (revisión del 13 nov 2026): la última cotización del mismo pasajero, servicio y
 * categoría para el mismo trayecto (unos 50 m) en los últimos minutos. Lee por el índice del cliente.
 */
async function cotizacionAnteriorMismoTrayecto(
  db: D1Database,
  clienteId: string,
  servicio: string,
  categoria: string,
  origen: { lat: number; lng: number },
  destino: { lat: number; lng: number },
  paradas: readonly { lat: number; lng: number }[] = [],
  ayudantes = 0,
): Promise<{ total: number } | null> {
  const { results } = await db
    .prepare(
      `SELECT origen_lat, origen_lng, destino_lat, destino_lng, total, servicio_id, categoria, paradas_json, ayudantes
         FROM cotizaciones_viaje WHERE cliente_id = ? AND creado_en >= datetime('now', ?)
        ORDER BY creado_en DESC, rowid DESC LIMIT 10`,
    )
    .bind(clienteId, `-${REUSO_RUTA_MINUTOS} minutes`)
    .all<{
      origen_lat: number;
      origen_lng: number;
      destino_lat: number;
      destino_lng: number;
      total: number;
      servicio_id: string;
      categoria: string | null;
      paradas_json: string | null;
      ayudantes: number | null;
    }>();
  const cerca = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
    distanciaKm(a, b) * 1000 <= REUSO_RUTA_RADIO_M;
  const f = results.find(
    (x) =>
      x.servicio_id === servicio &&
      (x.categoria ?? 'estandar') === categoria &&
      cerca({ lat: x.origen_lat, lng: x.origen_lng }, origen) &&
      cerca({ lat: x.destino_lat, lng: x.destino_lng }, destino) &&
      mismasParadas(leerParadas(x.paradas_json), paradas) &&
      // C-CARGA: sumar o quitar ayudantes es una elección de la persona, no un cambio de precio.
      (x.ayudantes ?? 0) === ayudantes,
  );
  return f ? { total: f.total } : null;
}

/** C-VIAJE-PARADAS: las paradas guardadas en una cotización (lista vacía si no hay o está dañada). */
export function leerParadas(json: string | null | undefined): PuntoViaje[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v)
      ? v.flatMap((p) => {
          const o = p as Partial<PuntoViaje> | null;
          return o && typeof o.lat === 'number' && typeof o.lng === 'number'
            ? [{ lat: o.lat, lng: o.lng, direccion: String(o.direccion ?? '') }]
            : [];
        })
      : [];
  } catch {
    console.error('viajes: paradas dañadas en la cotización');
    return [];
  }
}

function mismasParadas(
  a: readonly { lat: number; lng: number }[],
  b: readonly { lat: number; lng: number }[],
): boolean {
  return (
    a.length === b.length &&
    a.every((p, i) => {
      const q = b.at(i);
      return q != null && distanciaKm(p, q) * 1000 <= REUSO_RUTA_RADIO_M;
    })
  );
}

const SIN_CATEGORIA: Record<Exclude<CategoriaViaje, 'estandar'>, string> = {
  xl: 'Camioneta todavía no está disponible en tu ciudad.',
  comfort: 'Carro Comfort todavía no está disponible en tu ciudad.',
  premium: 'Carro Premium todavía no está disponible en tu ciudad.',
};

/**
 * C-VIAJE-PARADAS: las paradas de un viaje son válidas si el servicio las admite (Moto y Carro; un
 * envío va de un punto a otro), no pasan del máximo del país y quedan en el MISMO país del viaje
 * (C-DESTINO-EN-EL-PAIS: pueden salir de la ciudad).
 */
export async function exigirParadasValidas(
  env: Env,
  db: D1Database,
  servicio: string,
  zona: { id: string; pais: string },
  paradas: readonly PuntoViaje[],
): Promise<void> {
  if (!paradas.length) return;
  if (esServicioDeEnvio(servicio))
    throw new ErrorDatos('Un envío va de un punto a otro, sin paradas.', 'paradas', 422);
  const maximo = perfilPasajeros(zona.pais).carro.paradasMaximas;
  if (paradas.length > maximo)
    throw new ErrorDatos(
      maximo === 1
        ? 'Un viaje puede llevar una parada como máximo.'
        : `Un viaje puede llevar hasta ${maximo} paradas.`,
      'paradas',
      422,
    );
  for (const p of paradas) await exigirPuntoEnElPais(env, db, zona, p, 'paradas');
}

viajesPasajero.post('/viajes/cotizar', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(c, esquemaCotizarViaje);
  // C-CUPON-DIVOOX: con el aparato de la app, la cotización dice el regalo que se aplicaría.
  const aparato = await aparatoDe(c);
  const cotizacion = await cotizarParaCliente(c.env, base(c), u.id, d, aparato);
  // C-PRECIO-SIN-PRUEBA-EN-PRODUCCION (13 dic 2026): la tarifa de una ciudad abierta nace marcada
  // «de prueba» y la app la rotulaba «Precio de prueba (sitio de pruebas)» a clientes reales. En
  // producción el precio que se cobra es el de verdad: nunca se presenta como de prueba.
  const produccion = entornoDeHost(new URL(c.req.url).host) === 'produccion';
  return c.json(
    { cotizacion: { ...cotizacion, dePrueba: cotizacion.dePrueba && !produccion } },
    201,
  );
});

/**
 * La cotización de un viaje para un cliente: precio fijo por 5 minutos. La usan la app (arriba) y el
 * reloj al hacer nacer cada salida de un viaje fijo (C-VIAJES-FIJOS), con las MISMAS reglas.
 */
export async function cotizarParaCliente(
  env: Env,
  db: D1Database,
  clienteId: string,
  d: PedidoCotizacion,
  /** C-CUPON-DIVOOX: la huella del aparato (sin ella no se calcula regalo: viajes fijos del reloj). */
  aparato: string | null = null,
) {
  // C-ZONA-REAL-Y-PRUEBAS: una cuenta de prueba cotiza en la zona de pruebas que cubre el punto.
  const zona = await zonaParaCuenta(db, clienteId, d.origen.lat, d.origen.lng);
  if (!zona) throw new ErrorDatos('Todavía no llegamos a esa dirección.', 'origen', 409);
  // C-VIAJE-EN-SU-ESTADO: el viaje vive en el estado donde empieza.
  await exigirOperacionEnSuEstado(env, zona.id);
  // C-DESTINO-EN-EL-PAIS: la recogida en una ciudad abierta; el destino, en el mismo país.
  if ((await estadoServicioEnZona(db, d.servicio, zona.id, clienteId)) !== 'disponible')
    throw new ErrorDatos('Este servicio todavía no está disponible en tu ciudad.', 'servicio', 409);
  await exigirPuntoEnElPais(env, db, zona, d.destino, 'destino');
  const fila = await tarifaActiva(db, d.servicio, zona.id);
  if (!fila)
    throw new ErrorDatos('Este servicio todavía no tiene precio en tu ciudad.', 'servicio', 409);
  // C-TARIFA-MADRUGADA: la madrugada de la ciudad viaja dentro de la tarifa (y de su copia en la cotización).
  const normal = { ...filaATarifa(fila), ...(await madrugadaDeCiudad(db, zona.id, d.servicio)) };
  // C-CARGA: Carga es un envío con vehículo (pick-up por defecto) y ayudantes.
  const esCarga = d.servicio === 'carga';
  // C-MOTOCARGA: Motocarga también es un envío (con su propia tarifa, sin vehículo que elegir).
  const esEnvio = esServicioDeEnvio(d.servicio);
  const vehiculo: VehiculoCarga | null = esCarga ? (d.vehiculo ?? 'pickup') : null;
  const ayudantesN = esCarga ? d.ayudantes : 0;
  // C-CARRO-XL y C-CARRO-CATEGORIAS: cada categoría cotiza con su factor; sin factor en la ciudad,
  // esa categoría no existe. Solo Carro tiene categorías. C-CARGA: cada vehículo, con el suyo.
  const tarifa =
    d.servicio === 'carro'
      ? tarifaDeCategoria(normal, d.categoria)
      : vehiculo
        ? tarifaDeCarga(normal, vehiculo)
        : normal;
  if (d.categoria !== 'estandar' && (!tarifa || d.servicio !== 'carro'))
    throw new ErrorDatos(SIN_CATEGORIA[d.categoria], 'categoria', 409);
  if (!tarifa && vehiculo)
    throw new ErrorDatos('Ese vehículo todavía no está disponible en tu ciudad.', 'vehiculo', 409);
  if (!tarifa) throw new ErrorDatos(SIN_CATEGORIA.xl, 'categoria', 409);
  // C-CARGA: el vehículo pedido se guarda en la categoría del viaje (así lo filtra el reparto).
  const categoriaGuardada: string = vehiculo ?? d.categoria;
  // C-PRECIO-ZONA: la etiqueta de ruta (precio fijo de la zona) en la que caen la recogida y el
  // destino. Solo viajes sin paradas: con paradas el trayecto ya no es el acostumbrado.
  const rutaZona =
    d.paradas.length || esCarga
      ? null
      : await rutaPrecioPara(db, d.servicio, zona, fila.moneda, d.origen, d.destino);
  const idaVuelta = d.idaVuelta === true;
  if (idaVuelta && (esEnvio || d.categoria !== 'estandar' || rutaZona?.precio_ida_vuelta == null))
    throw new ErrorDatos('Este trayecto no tiene precio de ida y vuelta.', 'idaVuelta', 422);
  // C-PRECIO-ZONA: ida y vuelta = la vuelta como una parada en el destino y el viaje termina donde
  // empezó. Usa el ciclo de paradas de siempre (C-VIAJE-PARADAS): espera en la parada y la ruta
  // completa para el conductor.
  const paradas: PuntoViaje[] = idaVuelta ? [d.destino] : d.paradas;
  const destino: PuntoViaje = idaVuelta ? d.origen : d.destino;
  // C-GEOBLOQUEO-SANCIONES: ni la recogida, ni el destino, ni una parada en un lugar bloqueado.
  exigirDireccionPermitida(d.origen, 'origen');
  exigirDireccionPermitida(d.destino, 'destino');
  for (const p of paradas) exigirDireccionPermitida(p, 'paradas');
  // C-VIAJE-PARADAS: paradas intermedias (máximo del país, todas en el mismo país).
  await exigirParadasValidas(env, db, d.servicio, zona, paradas);
  // C-RUTA-POR-CALLES: distancia y tiempo reales por calles (Google Routes, sin tráfico); si no se
  // puede, la fórmula de siempre, sin error para el pasajero. Solo para el precio.
  const ruta = await rutaParaCotizar(env, db, clienteId, tarifa, d.origen, destino, paradas);
  if (ruta.distanciaM < 200)
    throw new ErrorDatos('El destino está demasiado cerca del punto de recogida.', 'destino', 422);
  if (ruta.distanciaM > kmMaximoDe(d.servicio, tarifa) * 1000)
    throw new ErrorDatos('El destino está demasiado lejos para este servicio.', 'destino', 422);
  // C-CARRO-DINAMICA: el multiplicador de la ciudad en este momento (10 000 = precio normal), nunca
  // por encima del tope de la tarifa ni del tope del país. Queda fijo para este viaje.
  const cuando = d.programadoPara ? new Date(d.programadoPara) : new Date();
  const especial = await vigenteEspecial(baseDeEspeciales(env, db), zona.id, cuando, d.servicio);
  const multiplicadorPb = especial
    ? 10000
    : await multiplicadorVigente(db, d.servicio, zona, tarifa.topeDinamicoPb);
  // C-QUIEN-PAGA-VIAJES: quién paga la comisión en esta ciudad. Solo se le suma la tarifa de
  // servicio al pasajero si su app la muestra en una línea aparte; si no, como siempre (conductor).
  // Solo viajes de personas (Moto y Carro): los envíos siguen como siempre.
  const quienPaga =
    d.tarifaServicio && !esEnvio
      ? await quienPagaViaje(db, zona.pais, zona.id, d.servicio)
      : 'conductor';
  // C-ESPERA-PUNTOS: los puntos de espera pagan el «Servicio Divoox» (nunca el precio del viaje). Solo
  // con una app que lo muestra, en viajes de personas para ahora, y solo si la persona tiene puntos.
  const saldoPuntos =
    d.puntosEspera && !esEnvio && !d.programadoPara && quienPaga !== 'conductor'
      ? await saldoPuntosEspera(db, clienteId)
      : { puntos: 0, valor: 0 };
  const conTarifa = async (dg: DesgloseViaje): Promise<DesgloseViaje> => {
    const t = await tarifaServicioViaje(db, {
      servicioId: d.servicio,
      pais: zona.pais,
      ciudad: zona.id,
      moneda: fila.moneda,
      precio: dg.total,
      quienPaga,
    });
    const puntos = usoDePuntos(saldoPuntos, t.tarifaServicio, fila.moneda);
    const tarifa = t.tarifaServicio - (puntos?.monto ?? 0);
    return {
      ...dg,
      precioViaje: dg.total,
      tarifaServicio: tarifa,
      quienPaga,
      total: dg.total + tarifa,
      ...(puntos ? { puntosEspera: puntos } : {}),
    };
  };
  // C-PRECIO-ZONA: el precio del viaje es el MENOR entre el de la zona y el calculado (si la
  // diferencia pasa del umbral de la tarifa). Solo la categoría estándar: Comfort, Premium y XL
  // siguen calculadas. La tarifa de servicio, la comisión y el regalo salen de este precio.
  // C-RECARGO-NOCHE: la hora con que se decide la tarifa nocturna (la reservada, si es programado).

  const precioDe = (
    t: TarifaViaje,
    categoria: CategoriaViaje,
    r: { distanciaM: number; duracionS: number } = ruta,
    vuelta = idaVuelta,
  ): DesgloseViaje => {
    const calculado = cotizarViaje(t, r, multiplicadorPb);
    const precio =
      !rutaZona || categoria !== 'estandar'
        ? null
        : vuelta
          ? rutaZona.precio_ida_vuelta
          : rutaZona.precio;
    const deDia =
      precio == null || !rutaZona
        ? calculado
        : conPrecioZona(calculado, precio, normal.umbralPrecioZonaPb, {
            id: rutaZona.id,
            idaVuelta: vuelta,
            // C-TABULADOR-SECTORES: la ciudad cobra el tabulador exacto (Ciudad Guayana y Upata).
            exacto: rutaZona.exacto === true,
            // C-CARRERA-MINIMA: el precio fijo nunca baja del mínimo de la tarifa de la ciudad.
            minimo: t.minimo,
          });
    // C-RECARGO-NOCHE: primero el más bajo de los dos de día, después el recargo de la noche. Así de
    // noche el precio nunca pasa el de la zona por (1 + recargo).
    // C-LISTA-PRECIOS: la ruta con su precio de noche cobra ese precio de noche.
    // C-TARIFA-MADRUGADA: en la madrugada, el precio de madrugada de la ruta o el recargo de madrugada.
    const rutaFranjas = categoria === 'estandar' ? rutaZona : null;
    const conMadrugada =
      t.recargoMadrugadaPb != null ||
      (rutaFranjas?.precio_madrugada != null && deDia.precioZonaId === rutaFranjas.id);
    const franja = franjaDePrecio(cuando, zona.zonaHoraria, t, conMadrugada);
    const conNoche = especial
      ? aplicarEspecial(deDia, especial)
      : {
          ...conPrecioNocheRuta(
            deDia,
            conRecargoNoche(deDia, t, cuando, zona.zonaHoraria),
            rutaFranjas,
            franja,
            vuelta,
            esHoraDeNoche(cuando, zona.zonaHoraria, t.nocheDesdeH, t.nocheHastaH),
          ),
          ...(conMadrugada ? { franjaPrecio: franja } : {}),
          ...(conMadrugada && t.recargoMadrugadaPb == null ? { conMadrugada: 1 } : {}),
        };
    // C-CARGA: los ayudantes suman su monto fijo (sin recargo dinámico ni nocturno).
    if (!esCarga) return conNoche;
    const ayudantes = montoAyudantes(normal, ayudantesN);
    return {
      ...conNoche,
      vehiculoCarga: categoria,
      ayudantesN,
      ayudantes,
      total: conNoche.total + ayudantes,
    };
  };
  const desglose: DesgloseViaje = {
    ...(await conTarifa(precioDe(tarifa, categoriaGuardada as CategoriaViaje))),
    // C-RECARGO-NOCHE: la hora reservada que declaró la app (para comprobarla al pedir).
    ...(d.programadoPara ? { horaPrecio: d.programadoPara } : {}),
  };
  // C-PRECIO-ZONA: si la ruta tiene precio de ida y vuelta, se ofrece (la vuelta estimada como el
  // doble del trayecto, sin otra consulta de rutas). Al elegirla, la app vuelve a cotizar con
  // `idaVuelta` y ese es el precio fijo.
  const vueltaDg =
    !idaVuelta && rutaZona?.precio_ida_vuelta != null && !esEnvio && d.categoria === 'estandar'
      ? precioDe(
          tarifa,
          'estandar',
          { distanciaM: ruta.distanciaM * 2, duracionS: ruta.duracionS * 2 },
          true,
        )
      : null;
  const ofertaIdaVuelta =
    vueltaDg?.precioZona != null ? { total: (await conTarifa(vueltaDg)).total } : null;
  // C-CARRO-CATEGORIAS: el precio de cada categoría que ofrece la ciudad para este mismo trayecto,
  // calculado aquí mismo (sin guardar nada): la app las muestra para elegir (con su tarifa).
  const opciones =
    d.servicio === 'carro'
      ? (
          await Promise.all(
            categoriasOfrecidas(normal).map(async (categoria) => {
              const t = tarifaDeCategoria(normal, categoria);
              if (!t) return null;
              const dg = await conTarifa(precioDe(t, categoria));
              return {
                categoria,
                total: dg.total,
                ...(dg.tarifaServicio ? { tarifaServicio: dg.tarifaServicio } : {}),
              };
            }),
          )
        ).filter((o) => o != null)
      : [];
  // C-CARGA: el precio de cada vehículo que ofrece la ciudad para este trayecto (con los mismos
  // ayudantes), sin guardar nada: la app los muestra para elegir.
  const opcionesCarga = esCarga
    ? (
        await Promise.all(
          vehiculosCargaOfrecidos(normal).map(async (v) => {
            const t = tarifaDeCarga(normal, v);
            if (!t) return null;
            return {
              vehiculo: v,
              total: (await conTarifa(precioDe(t, v as CategoriaViaje))).total,
            };
          }),
        )
      ).filter((o) => o != null)
    : [];
  // C-RUTA-POR-CALLES: si el pasajero ya veía un precio para este mismo trayecto y cambió, se dice.
  const anterior = await cotizacionAnteriorMismoTrayecto(
    db,
    clienteId,
    d.servicio,
    categoriaGuardada,
    d.origen,
    destino,
    paradas,
    ayudantesN,
  );
  // C-FOTO-RECOGIDA: si la recogida cae en una dirección guardada del pasajero (solo viajes de
  // personas), queda anotada con la cotización: el conductor asignado verá la foto de esa entrada.
  const recogida = esEnvio
    ? { direccionId: null, conFotos: false }
    : await direccionDeRecogida(db, clienteId, d.origen);
  const id = nuevoId();
  const venceEn = sqlFecha(new Date(Date.now() + VIGENCIA_COTIZACION_S * 1000));
  // C-BS-EN-MANO: la tasa del día queda FIJADA con la cotización (y pasa al viaje al pedirlo).
  const tasaLocal = await tasaParaFijar(db, zona.pais, fila.moneda);
  await db
    .prepare(
      `INSERT INTO cotizaciones_viaje (id, cliente_id, servicio_id, zona_id, tarifa_id,
         origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion,
         distancia_m, duracion_s, multiplicador_pb, desglose_json, tarifa_json, total, moneda, vence_en, categoria,
         fuente_distancia, paradas_json, ref_tasa, ref_fecha, origen_direccion_id, ayudantes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      clienteId,
      d.servicio,
      zona.id,
      fila.id,
      d.origen.lat,
      d.origen.lng,
      // C-PUNTO-EXACTO: el conductor ve el punto de encuentro con su referencia.
      direccionConReferencia(d.origen.direccion, d.origen.referencia),
      destino.lat,
      destino.lng,
      direccionConReferencia(destino.direccion, destino.referencia),
      ruta.distanciaM,
      ruta.duracionS,
      multiplicadorPb,
      JSON.stringify(desglose),
      JSON.stringify(tarifa),
      desglose.total,
      fila.moneda,
      venceEn,
      categoriaGuardada,
      ruta.fuente,
      JSON.stringify(paradas),
      tasaLocal?.tasa ?? null,
      tasaLocal?.fecha ?? null,
      recogida.direccionId,
      ayudantesN,
    )
    .run();
  const cotizacion: CotizacionViaje = {
    id,
    // C-FOTO-RECOGIDA: la app invita a agregar la foto si sale de una dirección guardada sin fotos.
    recogida: {
      guardada: recogida.direccionId != null,
      conFotos: recogida.conFotos,
      direccionId: recogida.direccionId,
    },
    servicio: d.servicio,
    categoria: d.categoria,
    paradas,
    ...(vehiculo ? { vehiculoCarga: vehiculo, ayudantes: ayudantesN } : {}),
    paradasMaximas: esEnvio ? 0 : perfilPasajeros(zona.pais).carro.paradasMaximas,
    multiplicadorPb,
    zona: { id: zona.id, nombre: zona.nombre },
    moneda: fila.moneda,
    distanciaM: ruta.distanciaM,
    duracionS: ruta.duracionS,
    fuenteDistancia: ruta.fuente,
    desglose,
    total: desglose.total,
    // C-QUIEN-PAGA-VIAJES: la tarifa de servicio va aparte (ya sumada en el total) y a la vista.
    tarifaServicio: desglose.tarifaServicio ?? 0,
    quienPaga,
    venceEn,
    dePrueba: fila.de_prueba === 1,
    // C-METODOS-PAGO-POR-ZONA: las del país menos las que la ciudad tiene apagadas.
    metodosPago: await metodosPagoDeZona(db, zona),
    // C-PRECIO-ZONA: el precio fijo de la zona (con el lugar de la ruta) y la ida y vuelta.
    precioZona: desglose.precioZona != null,
    ...(desglose.precioZona != null && rutaZona ? { lugarZona: rutaZona.hasta_nombre } : {}),
    idaVuelta,
    ofertaIdaVuelta,
    // C-ESPERA-PUNTOS: lo que pagan los puntos en este viaje y lo que queda guardado.
    puntosEspera: d.puntosEspera
      ? {
          saldo: saldoPuntos.puntos,
          // Lo que valen: cada punto ganado guarda su valor (C-ESPERA-PUNTOS-PROMO).
          valor: saldoPuntos.valor,
          usados: desglose.puntosEspera ?? null,
          quedan: saldoPuntos.puntos - (desglose.puntosEspera?.puntos ?? 0),
          quedanMonto: saldoPuntos.valor - (desglose.puntosEspera?.monto ?? 0),
        }
      : null,
    // C-RECARGO-NOCHE: la app dice «Tarifa nocturna (+30 %)» en una línea clara antes de pedir.
    // C-TARIFA-MADRUGADA: `madrugada` dice que el recargo es el de la madrugada (la app de hoy sigue
    // diciendo «Tarifa nocturna»; la nueva puede decir «Tarifa de madrugada»).
    recargoNoche: desglose.recargoNoche
      ? {
          pb: desglose.recargoNochePb ?? 0,
          monto: desglose.recargoNoche,
          ...(desglose.franjaPrecio === 'madrugada' ? { madrugada: true } : {}),
        }
      : null,
    precioCambio: anterior != null && anterior.total !== desglose.total,
    ...(anterior != null && anterior.total !== desglose.total
      ? { totalAnterior: anterior.total }
      : {}),
  };
  // C-BS-REFERENCIA: el equivalente en bolívares, solo informativo (null sin tasa vigente).
  const referencia = referenciaConTasa(desglose.total, tasaLocal);
  // C-CUPON-DIVOOX: el regalo que pagaría Divoox si el viaje se paga en mano (se aparta al pedir).
  // C-PROMO-CONDUCTOR-FUNDADOR: la primera carrera de un cliente nuevo la invita el conductor (hasta
  // 2 US$); va en el lugar del regalo y le gana a cualquier cupón (Divoox no pone dinero).
  // Solo se sirve con un Conductor Fundador libre cerca; si no, `espera` y la invitación no se pierde.
  const primera = await fundadorParaCliente(db, {
    clienteId,
    zonaId: zona.id,
    servicio: d.servicio,
    moneda: fila.moneda,
    total: desglose.total,
    origen: d.origen,
  });
  const invitada = primera.regalo;
  const regalo =
    invitada ??
    (aparato
      ? await regaloParaCliente(db, {
          clienteId,
          servicio: d.servicio,
          zonaId: zona.id,
          moneda: fila.moneda,
          base: desglose.total,
          aparato,
        })
      : null);
  // C-BS-EN-MANO: lo que pagaría en mano (el precio menos el regalo), en dólares y en bolívares con
  // la tasa fijada; la tasa va aparte para las categorías y la subida de tarifa (la app la usa).
  const enMano = montoEnMano(pagaEnMano(desglose.total, regalo), fila.moneda, zona.pais, tasaLocal);
  // C-SALDO-CLIENTE: el Saldo Divoox disponible, solo donde el país lo tiene encendido y el viaje es
  // en su moneda (dólares). La pantalla «Método de pago» hace la cuenta en vivo con `cuentaConSaldo`.
  const perfil = perfilPasajeros(zona.pais);
  const conSaldo = perfil.saldoDivoox && fila.moneda === MONEDA_SALDO_DIVOOX;
  // C-SALDO-BIENVENIDA: quien confirmó su celular sin ciudad recibe aquí la bienvenida de la ciudad de
  // ESTE viaje (la calcula el servidor), si la tiene encendida. Una lectura por llave si no hay nada.
  if (conSaldo) await bienvenidaPendiente(env, db, { clienteId, zonaId: zona.id, aparato });
  // C-SALDO-LOTES: lo disponible, cuánto es regalo y cuánto prepago, y el regalo que vence pronto.
  const detalle = conSaldo ? await detalleSaldo(db, clienteId) : null;
  // C-PAGO-CLARO: el regalo que espera a que confirme su celular (se le ofrece en «Método de pago»).
  const porConfirmar = conSaldo ? await bienvenidaPorConfirmar(db, clienteId, zona.id) : null;
  const pronto = Date.now() + DIAS_VENCE_PRONTO * 86_400_000;
  const saldoDivoox = detalle
    ? {
        disponible: detalle.disponible,
        moneda: MONEDA_SALDO_DIVOOX,
        regalo: detalle.regalo,
        prepago: detalle.prepago,
        vencePronto:
          detalle.proximoVence &&
          Date.parse(`${detalle.proximoVence.venceEn.replace(' ', 'T')}Z`) <= pronto
            ? detalle.proximoVence
            : null,
        bienvenidaPorConfirmar: porConfirmar,
      }
    : null;
  // C-PAGO-MOVIL-DISPONIBLE: Pago Móvil solo si en la zona hay un conductor conectado y habilitado
  // para este servicio con su Pago Móvil cargado (una lectura con LIMIT 1). Si no, la opción sale
  // apagada y la app dice por qué (C-PAGO-CLARO), nunca una ventana de error.
  const disponibles = Object.fromEntries(
    await Promise.all(
      (await metodosPagoDeZona(db, zona)).map(async (m) => [
        m,
        m === 'pago_movil'
          ? await hayConductorQueRecibe(db, {
              servicioId: d.servicio,
              zonaId: zona.id,
              pais: zona.pais,
              metodo: m,
            })
          : true,
      ]),
    ),
  ) as CotizacionViaje['disponibles'];
  // C-SIN-CONDUCTORES-CERCA: antes de pedir, si hay un conductor de este servicio conectado cerca
  // (el mismo radio y la misma frescura que el despacho) y, si no, si del otro (Moto ↔ Carro) sí hay.
  const conductoresCerca =
    d.servicio === 'moto' || d.servicio === 'carro'
      ? await (
          await import('../sinConductoresCerca')
        ).disponibilidadCerca(db, {
          servicioId: d.servicio,
          zonaId: zona.id,
          lat: d.origen.lat,
          lng: d.origen.lng,
          // C-RADIO-OFERTA-PRECIO: el tope de ESTE viaje (sale de su largo), el mismo del despacho.
          pais: zona.pais,
          kmViaje: ruta.distanciaM / 1000,
          clienteId,
        })
      : null;
  return {
    ...cotizacion,
    conductoresCerca,
    referencia,
    opciones,
    opcionesCarga,
    regalo,
    // C-PROMO-CONDUCTOR-FUNDADOR: tiene su primera carrera invitada pero ahora no hay quien la sirva.
    primeraCarreraEspera: primera.espera,
    tasaLocal,
    enMano,
    saldoDivoox,
    disponibles,
  };
}

// ---------------------------------------------------------------- M2: pedir, ver y cancelar

/**
 * C-RECARGO-NOCHE: la cotización que declaró su hora (`horaPrecio`, app nueva) solo vale para un viaje
 * en la misma franja (noche o día) que esa hora. Sin hora declarada no se comprueba nada: vale el precio
 * mostrado (las apps de la tienda no la mandan y nunca quedan sin salida). Solo en ciudades con recargo.
 */
export function exigirNocheDeLaReserva(
  cot: { tarifa_json: string | null; desglose_json: string | null },
  programadoPara: string | null,
  zonaHoraria: string | null | undefined,
  ahora: Date = new Date(),
): void {
  const t = tarifaDeCopia(cot.tarifa_json);
  // C-TARIFA-MADRUGADA: con madrugada (de la ciudad o de la ruta) se compara la franja: día, noche o
  // madrugada. Sin ella, como siempre: noche o día.
  const conMadrugada = t?.recargoMadrugadaPb != null || conMadrugadaEn(cot.desglose_json);
  if (!t || (!t.recargoNochePb && !conMadrugada)) return;
  const declarada = horaDeclarada(cot.desglose_json);
  if (!declarada) return;
  const zona = zonaHoraria ?? 'UTC';
  const noche = (x: Date) => franjaDePrecio(x, zona, t, conMadrugada);
  if (noche(new Date(declarada)) !== noche(programadoPara ? new Date(programadoPara) : ahora))
    throw new ErrorDatos(
      'El precio cambia a esa hora por la tarifa nocturna. Revisa el precio antes de reservar.',
      'cotizacionId',
      409,
    );
}

/** C-TARIFA-MADRUGADA: ¿la cotización cobró con el precio de madrugada de una ruta? */
function conMadrugadaEn(json: string | null): boolean {
  try {
    return (JSON.parse(json ?? '{}') as DesgloseViaje).conMadrugada === 1;
  } catch (e) {
    console.error('viajes: desglose dañado en la cotización', e);
    return false;
  }
}

/**
 * C-TARIFA-MADRUGADA: la madrugada de la ciudad y el servicio (una fila o ninguna): sus horas y su
 * recargo, en la forma de la tarifa. Sin fila, nada (la madrugada es noche, como siempre).
 */
export async function madrugadaDeCiudad(
  db: D1Database,
  zonaId: string,
  servicio: string,
): Promise<Pick<TarifaViaje, 'recargoMadrugadaPb' | 'madrugadaDesdeH' | 'madrugadaHastaH'>> {
  const f = await db
    .prepare(
      'SELECT recargo_pb, desde_h, hasta_h FROM tarifas_madrugada WHERE zona_id = ? AND servicio_id = ?',
    )
    .bind(zonaId, servicio)
    .first<{ recargo_pb: number | null; desde_h: number; hasta_h: number }>();
  if (!f) return {};
  return {
    ...(f.recargo_pb != null ? { recargoMadrugadaPb: f.recargo_pb } : {}),
    madrugadaDesdeH: f.desde_h,
    madrugadaHastaH: f.hasta_h,
  };
}

/** C-RECARGO-NOCHE: la hora reservada que declaró la cotización (null si no la declaró). */
function horaDeclarada(json: string | null): string | null {
  try {
    const h = (JSON.parse(json ?? '{}') as DesgloseViaje).horaPrecio;
    return typeof h === 'string' && !Number.isNaN(Date.parse(h)) ? h : null;
  } catch (e) {
    console.error('viajes: desglose dañado en la cotización', e);
    return null;
  }
}

function claveDe(c: Ctx, accion: string, id: string): string {
  const k = c.req.header('idempotency-key') ?? '';
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(k))
    throw new ErrorDatos('Falta la clave de la solicitud. Actualiza la app.', undefined, 400);
  return `${accion}:${id}:${k}`;
}

/**
 * Pedir el viaje con una cotización vigente. La cotización es de un solo uso: el mismo pedido
 * repetido (doble toque, respuesta perdida) devuelve el mismo viaje. Todo en un solo lote: la
 * cotización se marca usada, nacen la operación y el viaje, o no pasa nada.
 * M2: efectivo (el conductor cobra en mano). La tarjeta llega con el dinero (M7).
 */
/** C-ESPERA-PUNTOS: lo que pagan los puntos según la cotización guardada (o null). */
function puntosDeLaCotizacion(desglose: string | null): PuntosEsperaDelViaje | null {
  try {
    const p = (JSON.parse(desglose ?? '{}') as { puntosEspera?: PuntosEsperaDelViaje })
      .puntosEspera;
    return p && p.puntos > 0 && p.monto > 0 ? p : null;
  } catch {
    return null;
  }
}

viajesPasajero.post('/viajes', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  // C-VERSION-SOLA: una Divoox por debajo de la mínima no pide nada nuevo (lo ya empezado sigue).
  await frenarDivooxVieja(db, c.env, c.req.header('x-tumbite-app'), u.id);
  await frenarSinCelularConfirmado(c.env, db, u.id);
  const d = await leerCuerpo(
    c,
    z.object({
      cotizacionId: z.string().min(8).max(64),
      // C-VIAJE-TARJETA: con tarjeta se autoriza al pedir y se cobra al terminar.
      // C-PAGO-MOVIL-VIAJE: el pago móvil solo donde el perfil del país lo tiene (Venezuela).
      metodoPago: z.enum([...METODOS_PAGO_VIAJE, 'saldo']).default('efectivo'),
      // C-ENVIOS: qué se envía y quién lo recibe (solo en Envíos).
      paquete: esquemaPaqueteEnvio.optional(),
      // C-VIAJE-PROGRAMADO: la hora reservada (desde 30 minutos hasta 7 días).
      programadoPara: z.iso.datetime().optional(),
      // C-CONDUCTOR-CONFIANZA: a cuál de sus conductores de confianza se le ofrece primero
      // (sin el campo: el más cercano que está conectado; «ninguno»: a cualquiera).
      confianza: z.string().min(7).max(64).optional(),
      // C-VIAJE-DIRECTO: el código del conductor con quien ya está (la fila de taxis): el viaje va
      // solo a él por un minuto; si no lo toma, pasa a los demás.
      directo: z.string().trim().min(1).max(20).optional(),
      // C-CUPON-DIVOOX: el regalo que la persona vio en la cotización (si ya no está, se le avisa).
      regalo: z.string().trim().max(30).optional(),
      // C-SALDO-CLIENTE: usar el Saldo Divoox (primero el regalo, después el saldo hasta donde
      // alcance; el resto con `metodoPago`). Si el saldo cubre todo, el viaje queda «saldo».
      usarSaldo: z.boolean().default(false),
      // C-PAGO-DIVIDIDO: con Pago Móvil, cuánto del resto va por Pago Móvil (centavos); lo que falte
      // se paga en efectivo. Sin el campo, todo el resto va por el método elegido, como siempre.
      pagoMovilParte: z.number().int().positive().max(100_000_000).optional(),
      // C-VIAJE-TERCERO: el viaje es para otra persona que no tiene la app (paga quien pide).
      paraOtro: esquemaParaOtro.optional(),
    }),
  );
  // C-CANCELACION-JUSTA: lo que debe se paga solo con su saldo (si no alcanza, se suma a este viaje);
  // solo frena la suspensión por strikes, si el equipo la encendió.
  await cobrarDeudasConSaldo(db, u.id);
  await exigirSinSuspension(db, u.id);
  const cot = await db
    .prepare(
      `SELECT id, servicio_id, zona_id, usada_en, operacion_id, total, moneda, tarifa_json, desglose_json, origen_lat, origen_lng, categoria, vence_en > datetime('now') AS vigente
         FROM cotizaciones_viaje WHERE id = ? AND cliente_id = ?`,
    )
    .bind(d.cotizacionId, u.id)
    .first<{
      id: string;
      servicio_id: string;
      zona_id: string;
      usada_en: string | null;
      operacion_id: string | null;
      total: number;
      moneda: string;
      tarifa_json: string | null;
      desglose_json: string | null;
      origen_lat: number;
      origen_lng: number;
      categoria: string | null;
      vigente: number;
    }>();
  if (!cot) throw new ErrorDatos('Esa cotización no existe.', 'cotizacionId', 404);
  if (cot.usada_en && cot.operacion_id) return c.json({ viaje: { id: cot.operacion_id } });
  await exigirOperacionEnSuEstado(c.env, cot.zona_id);
  if (!cot.vigente)
    throw new ErrorDatos('El precio venció. Vuelve a cotizar el viaje.', 'cotizacionId', 409);
  const paisViaje = await db
    .prepare('SELECT pais, zona_horaria FROM zonas WHERE id = ?')
    .bind(cot.zona_id)
    .first<{ pais: string; zona_horaria: string | null }>();
  // C-RECARGO-NOCHE: si la cotización declaró su hora (app nueva) y la franja de ESA hora no es la del
  // viaje que se pide, hay que volver a cotizar. Sin hora declarada (app de antes, o un viaje para
  // ahora cotizado a las 20:59 y pedido a las 21:05), vale el precio que la persona vio.
  const vigente = await vigenteEspecial(
    baseDeEspeciales(c.env, db),
    cot.zona_id,
    d.programadoPara ? new Date(d.programadoPara) : new Date(),
    cot.servicio_id,
  );
  const guardada = (JSON.parse(cot.desglose_json ?? '{}') as DesgloseViaje).especial;
  if (guardada?.id !== vigente?.id)
    throw new ErrorDatos(
      'Cambió la tarifa especial. Vuelve a cotizar el viaje.',
      'cotizacionId',
      409,
    );
  if (!vigente) exigirNocheDeLaReserva(cot, d.programadoPara ?? null, paisViaje?.zona_horaria);
  const perfilViaje = perfilPasajeros(paisViaje?.pais);
  const conSaldo = d.usarSaldo || d.metodoPago === 'saldo';
  if (conSaldo && !perfilViaje.saldoDivoox)
    throw new ErrorDatos('El Saldo Divoox todavía no se usa en tu ciudad.', 'metodoPago', 422);
  if (conSaldo && d.programadoPara)
    throw new ErrorDatos(
      'El Saldo Divoox se usa en los viajes de ahora. Para reservar, elige cómo pagas en mano.',
      'metodoPago',
      422,
    );
  // C-METODOS-PAGO-POR-ZONA: tampoco se acepta una forma de pago que la ciudad tiene apagada.
  const metodosAqui = await metodosPagoDeZona(db, { id: cot.zona_id, pais: paisViaje?.pais });
  if (d.metodoPago !== 'saldo' && !metodosAqui.includes(d.metodoPago))
    throw new ErrorDatos('Ese método de pago no está disponible en tu ciudad.', 'metodoPago', 422);
  if (conSaldo && cot.moneda !== MONEDA_SALDO_DIVOOX)
    throw new ErrorDatos('El Saldo Divoox se usa en viajes en dólares.', 'metodoPago', 422);
  // C-PAGO-MOVIL-DISPONIBLE: si mientras elegía ya no queda ningún conductor con Pago Móvil, se dice
  // en palabras y la app vuelve a la selección (lo elegido no se pierde). Con todo pagado con saldo no
  // se paga nada en mano: no importa.
  if (
    d.metodoPago === 'pago_movil' &&
    !(await hayConductorQueRecibe(db, {
      servicioId: cot.servicio_id,
      zonaId: cot.zona_id,
      pais: paisViaje?.pais ?? '',
      metodo: 'pago_movil',
    }))
  )
    throw new ErrorDatos(
      'Pago Móvil ya no está disponible para este viaje: ahora no hay conductores cerca que lo reciban. Elige otra forma de pago.',
      'metodoPago',
      409,
    );
  if (
    (await estadoServicioEnZona(db, cot.servicio_id, cot.zona_id, c.get('usuario')?.id ?? null)) !==
    'disponible'
  )
    throw new ErrorDatos('Este servicio todavía no está disponible en tu ciudad.', 'servicio', 409);
  // C-ENVIOS: el paquete es obligatorio en Envíos, con su valor dentro del tope de la ciudad.
  // C-CARGA: Carga es un envío (la carga y quién la recibe).
  const esEnvio = esServicioDeEnvio(cot.servicio_id);
  const tipo = esEnvio ? 'envio_paquete' : 'viaje_pasajero';
  if (esEnvio) {
    if (!d.paquete) throw new ErrorDatos('Cuéntanos qué envías y quién lo recibe.', 'paquete', 422);
    // Una tarifa de Carga sin tope no cae en el de un paquete (100): un sofá ya lo pasa.
    const tope =
      tarifaDeCopia(cot.tarifa_json)?.valorMaximo ??
      (cot.servicio_id === 'carga' || cot.servicio_id === 'motocarga'
        ? TARIFA_CARGA_VENEZUELA.valorMaximo
        : VALOR_MAXIMO_ENVIO_POR_DEFECTO);
    if (d.paquete.valorDeclarado > tope)
      throw new ErrorDatos(
        'El valor de lo que envías pasa el máximo permitido en tu ciudad.',
        'valorDeclarado',
        422,
      );
    if (!telefonoCanonico(d.paquete.destinatario.telefono))
      throw new ErrorDatos('El celular de quien recibe no parece válido.', 'telefono', 422);
    // C-CARGA-REFRIGERADA: la carga en frío dice a qué temperatura va y qué es; en lo demás no se guarda.
    if (cot.servicio_id === 'carga' && cot.categoria === 'camion_refrigerado') {
      if (!d.paquete.frio)
        throw new ErrorDatos('Elige la temperatura y qué tipo de mercancía llevas.', 'frio', 422);
    } else if (d.paquete.frio) d.paquete = { ...d.paquete, frio: undefined };
  }
  // C-VIAJE-TERCERO: los datos de la persona y la forma de pago (efectivo solo con quien pide en el
  // punto de recogida). Se revisa antes de apartar nada.
  const tercero = d.paraOtro
    ? revisarParaOtro(d.paraOtro, {
        pais: paisViaje?.pais,
        origen: { lat: cot.origen_lat, lng: cot.origen_lng },
        metodoPago: d.metodoPago,
        pagoMovilParte: d.pagoMovilParte,
        esEnvio,
      })
    : null;
  // C-ESPERA-PUNTOS: los puntos pagan viajes para ahora; un precio con puntos no se reserva.
  if (d.programadoPara && puntosDeLaCotizacion(cot.desglose_json))
    throw new ErrorDatos(
      'Tus puntos se usan en los viajes de ahora. Vuelve a ver el precio para reservar.',
      'programadoPara',
      409,
    );
  if (tercero && d.programadoPara)
    throw new ErrorDatos(
      'El viaje para otra persona se pide para ahora. Para reservar, pídelo cuando falte poco.',
      'programadoPara',
      422,
    );
  const op = nuevoId();
  // C-CUPON-DIVOOX: el regalo se aparta ANTES de crear el viaje, contra el presupuesto, en un solo
  // paso. Si la persona lo vio y ya no está (otro lo gastó, se apagó), no se pide a ciegas.
  // C-SALDO-CLIENTE: con todo pagado con saldo el regalo también vale (va primero, en su línea).
  const metodoDelRegalo = d.metodoPago === 'saldo' ? 'efectivo' : d.metodoPago;
  // C-PROMO-CONDUCTOR-FUNDADOR: primero la carrera invitada (solo pago en mano); si no aplica, el
  // regalo de Divoox de siempre.
  const invitada = conRegalo(metodoDelRegalo)
    ? await apartarFundador(db, {
        clienteId: u.id,
        zonaId: cot.zona_id,
        servicio: cot.servicio_id,
        moneda: cot.moneda,
        total: Number(cot.total),
        origen: { lat: cot.origen_lat, lng: cot.origen_lng },
        operacionId: op,
      })
    : null;
  const regalo = invitada
    ? invitada
    : conRegalo(metodoDelRegalo)
      ? await apartarRegalo(db, {
          clienteId: u.id,
          servicio: cot.servicio_id,
          zonaId: cot.zona_id,
          moneda: cot.moneda,
          base: Number(cot.total),
          aparato: await aparatoDe(c),
          operacionId: op,
          pais: paisViaje?.pais ?? 'US',
        })
      : null;
  if (d.regalo && conRegalo(metodoDelRegalo) && !regalo)
    throw new ErrorDatos(
      'Tu regalo de Divoox ya no está disponible. Revisa el precio antes de pedir.',
      'regalo',
      409,
    );
  // C-SALDO-CLIENTE: el saldo se APARTA ahora (sale del saldo en la misma sentencia que comprueba que
  // alcanza), después del regalo. Si no alcanza para todo, el resto se paga con lo elegido abajo.
  let saldoUsado = 0;
  let metodoPago: string = d.metodoPago;
  if (conSaldo) {
    const cuenta = cuentaConSaldo({
      total: Number(cot.total),
      regalo,
      saldoDisponible: await saldoDeCliente(db, u.id),
      usarSaldo: true,
    });
    const falla = async (mensaje: string, estado: 409 | 422 = 422) => {
      if (regalo) await liberarRegalo(db, op, 'saldo_no_alcanza');
      throw new ErrorDatos(mensaje, 'metodoPago', estado);
    };
    // M2: si el regalo ya cubre todo, no hay resto: «saldo» no es «no alcanza» (el regalo se queda).
    if (cuenta.resto > 0 && d.metodoPago === 'saldo')
      await falla(
        // C-METODOS-PAGO-POR-ZONA: no se nombra una forma de pago que la ciudad tiene apagada.
        metodosAqui.includes('pago_movil') && metodosAqui.includes('efectivo')
          ? 'Tu Saldo Divoox no alcanza para todo el viaje. Elige cómo pagas el resto: Pago Móvil o Efectivo.'
          : 'Tu Saldo Divoox no alcanza para todo el viaje. Elige cómo pagas el resto.',
      );
    if (cuenta.saldoUsado > 0) {
      const apartado = await apartarSaldoViaje(db, {
        operacionId: op,
        clienteId: u.id,
        monto: cuenta.saldoUsado,
        pais: paisViaje?.pais ?? 'VE',
        aparato: await aparatoDe(c),
      });
      if (!apartado)
        await falla(
          'Tu Saldo Divoox cambió mientras pedías. Revisa cómo pagas y vuelve a pedir.',
          409,
        );
      saldoUsado = cuenta.saldoUsado;
    }
    if (cuenta.cubreTodo) metodoPago = 'saldo';
    // Sin nada que pagar ni con saldo (el regalo lo cubrió), el viaje va como en mano con cero.
    else if (d.metodoPago === 'saldo') metodoPago = 'efectivo';
  }
  const deshacerSaldo = async (motivo: string) => {
    if (saldoUsado > 0) await liberarSaldoViaje(db, op, motivo);
  };
  // C-PAGO-DIVIDIDO: el resto (después del regalo y del saldo) repartido entre Pago Móvil y efectivo.
  // Se valida con el resto REAL de este momento; si no sirve, se devuelve lo apartado y se dice por qué.
  let pagoMovilParte: number | null = null;
  if (d.pagoMovilParte != null) {
    const resto = pagaEnMano(Number(cot.total), regalo, saldoUsado);
    const rango = rangoParteDividida(resto);
    const mensaje =
      // C-METODOS-PAGO-POR-ZONA: dividir deja una parte en efectivo; sin efectivo en la ciudad, no hay.
      !metodosAqui.includes('efectivo')
        ? 'En tu ciudad no se puede dividir el pago. Paga todo por Pago Móvil.'
        : d.metodoPago !== 'pago_movil'
          ? 'Para dividir el pago, elige Pago Móvil y escribe cuánto mandas por Pago Móvil; el resto va en efectivo.'
          : !rango
            ? 'Lo que queda por pagar es muy poco para dividirlo. Elige Pago Móvil o Efectivo.'
            : d.pagoMovilParte < rango.min || d.pagoMovilParte > rango.max
              ? `Por Pago Móvil puedes mandar entre ${(rango.min / 100).toFixed(2)} y ${(rango.max / 100).toFixed(2)} ${cot.moneda}; el resto va en efectivo.`
              : null;
    if (mensaje) {
      await deshacerSaldo('pago_dividido_invalido');
      if (regalo) await liberarRegalo(db, op, 'pago_dividido_invalido');
      throw new ErrorDatos(mensaje, 'pagoMovilParte', 422);
    }
    pagoMovilParte = d.pagoMovilParte;
  }
  // C-VIAJE-DIRECTO: con el código del conductor, el viaje es para él (con sus candados); si algo no
  // cuadra, se dice por qué y no se pide a ciegas (lo apartado vuelve).
  let directoId: string | null = null;
  if (d.directo) {
    try {
      if (d.programadoPara)
        throw new ErrorDatos(TEXTO_DIRECTO.programado, 'directo', 422, 'directo_programado');
      directoId = await conductorDirectoParaPedir(db, u.id, cot, d.directo);
    } catch (e) {
      if (regalo) await liberarRegalo(db, op, 'directo_no_valido');
      await deshacerSaldo('directo_no_valido');
      throw e;
    }
  }
  const conductorPreferidoId =
    directoId ??
    (await conductorDeConfianzaParaPedir(
      db,
      u.id,
      {
        servicioId: cot.servicio_id,
        zonaId: cot.zona_id,
        lat: cot.origen_lat,
        lng: cot.origen_lng,
      },
      d.programadoPara && !d.confianza ? 'auto-programado' : d.confianza,
    ));
  // C-VIAJE-PROGRAMADO: con hora reservada, la cotización queda apartada (precio fijo) y el viaje
  // nace a la hora de buscar conductor (el reloj); hasta entonces se cancela gratis.
  if (d.programadoPara) {
    const programado = await programarViaje(c.env, db, u, {
      op,
      cotizacionId: cot.id,
      servicioId: cot.servicio_id,
      zonaId: cot.zona_id,
      // Con saldo no se reserva (se frena arriba): aquí nunca llega «saldo».
      metodoPago: d.metodoPago === 'saldo' ? 'efectivo' : d.metodoPago,
      pagoMovilParte,
      paquete: d.paquete ?? null,
      programadoPara: new Date(d.programadoPara),
      conductorPreferidoId,
    }).catch(async (e: unknown) => {
      if (regalo) await liberarRegalo(db, op, 'no_programado');
      throw e;
    });
    return c.json(programado, 201);
  }
  // C-ESPERA-PUNTOS: los puntos que pagan el servicio se apartan ahora, en la misma sentencia que
  // comprueba que alcanzan. Si ya no alcanzan (otro pedido los usó), se devuelve lo apartado y se dice.
  const usoPuntos = puntosDeLaCotizacion(cot.desglose_json);
  if (
    usoPuntos &&
    !(await apartarPuntosEspera(db, { clienteId: u.id, operacionId: op, uso: usoPuntos }))
  ) {
    if (regalo) await liberarRegalo(db, op, 'puntos_no_alcanzan');
    await deshacerSaldo('puntos_no_alcanzan');
    throw new ErrorDatos(
      'Tus puntos cambiaron mientras pedías. Revisa el precio y vuelve a pedir.',
      'cotizacionId',
      409,
    );
  }
  const inicial = metodoPago === 'tarjeta' ? 'pago_pendiente' : 'buscando';
  const pinEntrega = pinNuevo();
  const creado = await crearViajeDeCotizacion(db, {
    op,
    cotizacionId: cot.id,
    clienteId: u.id,
    tipo,
    estado: inicial,
    metodoPago,
    paquete: esEnvio ? (d.paquete ?? null) : null,
    pinEntrega,
    exigirSinActivo: true,
    conductorPreferidoId,
    // C-SALDO-CLIENTE: lo que cubre el saldo nace con el viaje, en el mismo lote.
    saldoDivoox: saldoUsado,
    pagoMovilParte,
    paraOtro: tercero,
  });
  // C-ESPERA-PUNTOS-PROMO: el viaje guarda la regla de su ciudad con que nació (un cambio de la
  // promoción vale solo para las esperas nuevas).
  if (creado && !esEnvio) await fijarReglaDelViaje(db, op, cot.zona_id);
  // C-SECTOR-EN-OFERTA: la ciudad y el sector de cada punto, una vez, después de responder.
  if (creado) await sectoresEnSegundoPlano(c.env, db, op);
  // C-VIAJE-DIRECTO: queda anotado antes de repartir (el despacho lo reconoce y los topes cuentan).
  if (creado && directoId)
    await anotarViajeDirecto(db, { operacionId: op, clienteId: u.id, conductorId: directoId });
  if (!creado) {
    if (regalo) await liberarRegalo(db, op, 'no_creado');
    await deshacerSaldo('no_creado');
    if (usoPuntos) await devolverPuntosEspera(db, op, 'El viaje no llegó a pedirse');
    const otra = await db
      .prepare('SELECT operacion_id FROM cotizaciones_viaje WHERE id = ? AND usada_en IS NOT NULL')
      .bind(cot.id)
      .first<{ operacion_id: string }>();
    if (otra) return c.json({ viaje: { id: otra.operacion_id } });
    // C-UN-VIAJE-UN-CONDUCTOR: nunca un pedido repetido. Con una carrera activa, se rechaza y se
    // devuelve esa carrera (con su conductor y su placa) para que la app la muestre: «Ya tienes una
    // carrera en camino con …» y «Ver mi carrera».
    const activa = await carreraActiva(db, u.id, tipo);
    const mensaje = esEnvio ? 'Ya tienes un envío en curso.' : 'Ya tienes un viaje en curso.';
    if (!activa) throw new ErrorDatos(mensaje, undefined, 409);
    return c.json(
      {
        error: enIdiomaDePeticion(
          mensaje,
          idiomaDeLaPeticion((n) => c.req.header(n)),
        ),
        codigo: CODIGO_CARRERA_ACTIVA,
        viaje: activa,
      },
      409,
    );
  }
  if (esEnvio && d.paquete)
    await avisarDestinatario(c.env, db, sitioDe(c), op, d.paquete, pinEntrega, u.nombre).catch(
      (e: unknown) => console.error('envios: aviso a quien recibe', e),
    );
  // C-VIAJE-TARJETA: con tarjeta, primero la autorización; se busca conductor cuando Stripe avisa.
  if (metodoPago === 'tarjeta') {
    const pago = await abrirCobroViaje(c.env, db, u, op, Number(cot.total), cot.moneda);
    return c.json({ viaje: { id: op }, pago }, 201);
  }
  // Se busca conductor de una vez, sin esperar la vuelta del reloj (M3 afina el despacho).
  // C-TURNO-REPARTO: el viaje que se acaba de pedir va primero.
  await repartirOperaciones(c.env, db, undefined, { primero: [op] }).catch((e: unknown) =>
    console.error('viajes: despacho al pedir', e),
  );
  return c.json({ viaje: { id: op } }, 201);
});

/**
 * C-ENVIOS: lo que el que envía ve de su paquete. El PIN de entrega también lo ve él, para pasárselo a
 * quien recibe si el mensaje no le llegó.
 */
async function paqueteDe(db: D1Database, operacionId: string) {
  const p = await db
    .prepare(
      'SELECT descripcion, valor_declarado, destinatario_nombre, pin_entrega, recogido_en, entregado_en, tamano, foto_entrega, frio_rango, frio_mercancia FROM envios_persona WHERE operacion_id = ?',
    )
    .bind(operacionId)
    .first<{
      descripcion: string;
      valor_declarado: number;
      destinatario_nombre: string;
      pin_entrega: string;
      recogido_en: string | null;
      entregado_en: string | null;
      tamano: string | null;
      foto_entrega: string | null;
      frio_rango: string | null;
      frio_mercancia: string | null;
    }>();
  return p
    ? {
        descripcion: p.descripcion,
        valorDeclarado: p.valor_declarado,
        destinatario: p.destinatario_nombre,
        pinEntrega: p.entregado_en ? null : p.pin_entrega,
        recogido: Boolean(p.recogido_en),
        entregado: Boolean(p.entregado_en),
        // C-ENVIO-PIN-SIN-VENCER: la fecha y la hora (UTC) en que se entregó con el PIN.
        entregadoEn: p.entregado_en ? `${p.entregado_en.replace(' ', 'T')}Z` : null,
        tamano: p.tamano ?? 'pequeno',
        fotoEntrega: Boolean(p.foto_entrega),
        // C-CARGA-REFRIGERADA: la temperatura y la mercancía de la carga en frío.
        ...(p.frio_rango && p.frio_mercancia
          ? { frio: { rango: p.frio_rango, mercancia: p.frio_mercancia } }
          : {}),
      }
    : null;
}

/** Quien recibe: un mensaje con el enlace para seguir el envío en vivo y su PIN de entrega. */
export const sitioDe = (c: Ctx) =>
  (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');

/**
 * C-ENVIO-TEXTOS (14 nov 2026): el mensaje a quien recibe va en el idioma de quien envía; fuera de
 * EE. UU. siempre en español (el país de la zona manda).
 */
export function idiomaDelEnvio(idiomaRemitente: string | null, pais: string | null): 'es' | 'en' {
  if (pais && pais !== 'US') return 'es';
  return idiomaRemitente === 'en' ? 'en' : 'es';
}

export function textoSmsDestinatario(
  idioma: 'es' | 'en',
  nombre: string,
  enlace: string,
  pin: string,
): string {
  return idioma === 'en'
    ? `Divoox: ${nombre} sent you a package. Follow it live: ${enlace} — Your delivery PIN: ${pin}. Share it only with your driver at delivery. Not home? Send it on WhatsApp to whoever will receive it for you.`
    : `Divoox: ${nombre} te envió un paquete. Síguelo en vivo: ${enlace} — Tu PIN de entrega: ${pin}. Dáselo solo a tu conductor al recibirlo. ¿No estás? Pásalo por WhatsApp a quien lo reciba por ti.`;
}

export async function avisarDestinatario(
  env: Env,
  db: D1Database,
  sitio: string,
  operacionId: string,
  paquete: PaqueteEnvio,
  pin: string,
  remitente: string,
) {
  const codigo = nuevoToken();
  const cliente = await db
    .prepare(
      `SELECT o.cliente_id, u.idioma, z.pais FROM operaciones o JOIN usuarios u ON u.id = o.cliente_id
         LEFT JOIN zonas z ON z.id = o.zona_id WHERE o.id = ?`,
    )
    .bind(operacionId)
    .first<{ cliente_id: string; idioma: string | null; pais: string | null }>();
  if (!cliente) return;
  await db
    .prepare('INSERT INTO viajes_compartidos (huella, operacion_id, creado_por) VALUES (?, ?, ?)')
    .bind(await sha256(codigo), operacionId, cliente.cliente_id)
    .run();
  const nombre = remitente.split(' ')[0] ?? '';
  const idioma = idiomaDelEnvio(cliente.idioma, cliente.pais);
  await enviarSms(env, db, {
    usuarioId: cliente.cliente_id,
    pedidoId: null,
    tipo: 'envio_destinatario',
    telefono: telefonoCanonico(paquete.destinatario.telefono),
    textoCorto: cortoEnvioDestinatario(
      idioma,
      nombre,
      `${sitio}${idioma === 'es' ? '/es' : ''}/ride/${codigo}`,
      pin,
    ),
    texto: textoSmsDestinatario(
      idioma,
      nombre,
      `${sitio}${idioma === 'es' ? '/es' : ''}/ride/${codigo}`,
      pin,
    ),
  });
}

type FilaViajeCliente = FilaRegaloPasajero & {
  recogida_guardada?: number | null;
  /** C-UN-VIAJE-UN-CONDUCTOR: minutos desde la última ubicación del conductor (señal débil). */
  min_sin_ubicacion?: number | null;
  conductor_ubicacion_en?: string | null;
  /** C-VIAJE-TERCERO: la persona que viaja, si el viaje es para otra persona. */
  pasajero_nombre?: string | null;
  pasajero_telefono?: string | null;
  ref_tasa: number | null;
  ref_fecha: string | null;
  ref_monto: number | null;
  total_final_centavos: number | null;
  id: string;
  servicio_id: string;
  estado: string;
  pin_recogida: string;
  pin_requerido: number;
  metodo_pago: string;
  origen_direccion: string;
  destino_direccion: string;
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
  segundos_asignado: number | null;
  camino_protegido_s?: number | null;
  segundos_esperando: number | null;
  sin_prueba?: number;
  /** C-LLEGUE-LEJOS-HONESTO: «Llegué» tocado lejos del punto (1), a qué distancia y desde cuándo corre la espera. */
  llegada_lejos?: number | null;
  llegada_distancia_m?: number | null;
  llegada_en_punto_en?: string | null;
  total: number | null;
  moneda: string | null;
  tarifa_json: string | null;
  conductor_nombre: string | null;
  conductor_lat: number | null;
  conductor_lng: number | null;
  marca: string | null;
  modelo: string | null;
  color: string | null;
  placa: string | null;
  pm_banco: string | null;
  pm_titular: string | null;
  pm_identificador: string | null;
  /** C-PAGO-A-CELULAR: la billetera del conductor (un viaje con Plin lo recibe también un Yape). */
  pm_tipo: string | null;
  pm_estado: string | null;
  pais: string | null;
  categoria: string | null;
  ayudantes?: number | null;
  multiplicador_pb: number | null;
  /** C-PRECIO-ZONA: el precio de la zona del viaje (NULL = precio calculado). */
  precio_zona?: number | null;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox (ya sumada en `total`). */
  tarifa_servicio: number | null;
  vehiculo_tipo: string | null;
  plazas: number | null;
  conductor_foto: number | null;
  /** C-SALDO-CLIENTE: lo que cubre el Saldo Divoox en este viaje y lo que volvió si no se hizo. */
  saldo_divoox: number | null;
  saldo_devuelto: number | null;
  /** C-CANCELACION-JUSTA: km del conductor a la recogida al aceptar, si su GPS es reciente y sus cobradas de hoy. */
  km_oferta?: number | null;
  conductor_gps_fresco?: number | null;
  cobradas_hoy?: number | null;
};

/**
 * El viaje del cliente, al día. C-LLEGUE-LEJOS-HONESTO: si el conductor tocó «Llegué» lejos y su GPS
 * (de hace menos de 2 minutos) ya lo pone a 300 m o menos del punto, desde ese momento corre la espera
 * (una sola escritura por viaje, la primera vez que el pasajero mira).
 */
async function viajeDelCliente(
  db: D1Database,
  clienteId: string,
  id: string | null,
  tipo: 'viaje_pasajero' | 'envio_paquete' = 'viaje_pasajero',
) {
  const f = await consultaViajeDelCliente(db, clienteId, id, tipo);
  if (
    f &&
    f.estado === 'conductor_llego' &&
    Number(f.llegada_lejos ?? 0) === 1 &&
    f.llegada_en_punto_en == null &&
    Number(f.conductor_gps_fresco ?? 0) === 1 &&
    f.conductor_lat != null &&
    f.conductor_lng != null &&
    metrosEntrePuntos(
      { lat: f.conductor_lat, lng: f.conductor_lng },
      { lat: f.origen_lat, lng: f.origen_lng },
    ) <= METROS_LLEGUE_LEJOS &&
    (await validarConsulta(db, f.id))
  ) {
    if (await ponerEnPunto(db, f.id).catch(() => false))
      return consultaViajeDelCliente(db, clienteId, id, tipo);
  }
  return f;
}

async function consultaViajeDelCliente(
  db: D1Database,
  clienteId: string,
  id: string | null,
  tipo: 'viaje_pasajero' | 'envio_paquete' = 'viaje_pasajero',
) {
  return db
    .prepare(
      `SELECT o.id, o.servicio_id, v.estado, v.pin_recogida, v.pin_requerido, v.metodo_pago, v.origen_direccion,
              v.destino_direccion, v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng,
              CAST((julianday('now') - julianday(v.asignado_en)) * 86400 AS INTEGER) AS segundos_asignado,
              ${SQL_CAMINO_PROTEGIDO} AS camino_protegido_s,
              ${SQL_SEGUNDOS_ESPERA} AS segundos_esperando,
              ((${SQL_ESPERA_DESDE}) IS NULL AND EXISTS(SELECT 1 FROM proteccion_llegada pr WHERE pr.operacion_id=o.id AND pr.conductor_id=o.conductor_id AND pr.asignado_en=v.asignado_en)) AS sin_prueba,
              (SELECT l.lejos FROM llegadas_viaje l WHERE l.operacion_id = o.id) AS llegada_lejos,
              (SELECT l.distancia_m FROM llegadas_viaje l WHERE l.operacion_id = o.id) AS llegada_distancia_m,
              (SELECT l.en_punto_en FROM llegadas_viaje l WHERE l.operacion_id = o.id) AS llegada_en_punto_en,
              q.total, q.moneda, q.tarifa_json, q.multiplicador_pb,
              json_extract(q.desglose_json, '$.precioZona') AS precio_zona,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio,
              u.nombre AS conductor_nombre, d.lat AS conductor_lat, d.lng AS conductor_lng,
              h.marca, h.modelo, h.color, h.placa, h.tipo AS vehiculo_tipo, h.plazas, v.categoria, v.ayudantes,
              -- C-CARRO-VIAJE-PASAJERO: la foto es la selfie verificada (como Uber), solo si está aprobada.
              (SELECT 1 FROM kyc ky WHERE ky.usuario_id = o.conductor_id AND ky.estado = 'aprobado'
                 AND ky.selfie_miniatura IS NOT NULL) AS conductor_foto,
              k.banco AS pm_banco, k.titular AS pm_titular, k.identificador AS pm_identificador, k.tipo AS pm_tipo,
              pm.estado AS pm_estado, (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais,
              v.ref_tasa, v.ref_fecha, v.ref_monto, v.total_final_centavos,
              v.origen_direccion_id IS NOT NULL AS recogida_guardada,
              COALESCE(v.saldo_divoox, 0) AS saldo_divoox, v.pago_movil_parte,
              v.pasajero_nombre, v.pasajero_telefono,
              (SELECT us.apartado FROM usos_saldo_divoox us WHERE us.operacion_id = o.id AND us.estado = 'liberado') AS saldo_devuelto,
              (SELECT oo.km FROM ofertas_operacion oo WHERE oo.operacion_id = o.id AND oo.conductor_id = o.conductor_id) AS km_oferta,
              d.ubicacion_en >= datetime('now', '-2 minutes') AS conductor_gps_fresco,
              (julianday('now') - julianday(d.ubicacion_en)) * 1440 AS min_sin_ubicacion,
              d.ubicacion_en AS conductor_ubicacion_en,
              (SELECT COUNT(*) FROM deudas_pasajero dp WHERE dp.conductor_id = o.conductor_id
                 AND dp.creado_en >= date('now')) AS cobradas_hoy,
              ${COLUMNAS_REGALO_PASAJERO}
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         ${JOIN_REGALO_PASAJERO}
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN usuarios u ON u.id = o.conductor_id
         LEFT JOIN repartidores d ON d.usuario_id = o.conductor_id
         LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
         -- C-PAGO-MOVIL-VIAJE: los datos de pago móvil del conductor (solo si el viaje se paga así).
         LEFT JOIN cuentas_cobro k ON v.metodo_pago IN ('pago_movil', 'yape', 'plin') AND k.id = (
           SELECT c2.id FROM cuentas_cobro c2 JOIN zonas z2 ON z2.id = o.zona_id
            WHERE c2.usuario_id = o.conductor_id AND c2.pais = z2.pais
              AND (c2.tipo = v.metodo_pago OR (v.metodo_pago IN ('yape', 'plin') AND c2.tipo IN ('yape', 'plin')))
              AND c2.activa = 1 ORDER BY c2.creado_en DESC LIMIT 1)
         LEFT JOIN viajes_pago_movil pm ON pm.operacion_id = o.id
        WHERE o.cliente_id = ?1
          AND (?2 IS NULL AND o.tipo_operacion = ?3 AND o.estado_general IN ${ESTADOS_ACTIVOS} OR o.id = ?2)
        ORDER BY o.creado_en DESC LIMIT 1`,
    )
    .bind(clienteId, id, tipo)
    .first<FilaViajeCliente>();
}

function tarifaDeCopia(json: string | null) {
  try {
    return esquemaTarifaViaje.parse(JSON.parse(json ?? '{}'));
  } catch {
    return null;
  }
}

/**
 * C-CARRO-VIAJE-PASAJERO: minutos que faltan, como la hora estimada de Uber, sin consultar a Google en
 * cada refresco: distancia en línea recta desde la posición del conductor hasta la recogida (si viene
 * en camino) o hasta el destino (en curso), por el factor de calle y la velocidad de la tarifa copiada
 * en la cotización. Aproximado; la app lo dice como «unos N min».
 */
function minutosEstimados(f: FilaViajeCliente, t: ReturnType<typeof tarifaDeCopia>) {
  if (!t || f.conductor_lat == null || f.conductor_lng == null) return null;
  const hacia =
    f.estado === 'asignado'
      ? { lat: f.origen_lat, lng: f.origen_lng }
      : f.estado === 'en_curso'
        ? { lat: f.destino_lat, lng: f.destino_lng }
        : null;
  if (!hacia) return null;
  const r = estimarRuta(t, { lat: f.conductor_lat, lng: f.conductor_lng }, hacia);
  return Math.max(1, Math.round(r.duracionS / 60));
}

/**
 * C-HORA-LLEGADA: la hora de llegada que calculó el servidor con tráfico (la misma fila que ve el
 * equipo): con el conductor en camino, la de la recogida; en el viaje, la del destino. Solo con el
 * viaje en marcha; leer no calcula (una lectura por llave).
 */
async function llegadaDelViaje(db: D1Database, id: string, estado: string) {
  const fase = faseDeViaje(estado);
  if (!fase) return { llegadaEnVivo: null, rutaMarca: null };
  const fila = await leerLlegada(db, `viaje:${id}`);
  return {
    llegadaEnVivo: llegadaParaMostrar(fila, fase),
    // C-MAPA-DEL-PASAJERO: solo la marca; la línea se pide aparte cuando la marca cambia.
    rutaMarca: rutaParaPasajero(fila, fase)?.marca ?? null,
  };
}

/**
 * C-CANCELACION-JUSTA: lo que pagaría el pasajero si cancela ahora (gratis a tiempo o sin avance; si
 * no, lo que el conductor ya se acercó por la tarifa por km, con mínimo y tope).
 */
function segundosParaCancelar(f: FilaViajeCliente) {
  return f.camino_protegido_s == null
    ? f.segundos_asignado
    : f.camino_protegido_s + (f.segundos_esperando ?? 0);
}
export function cancelacionDe(f: FilaViajeCliente) {
  const t = tarifaDeCopia(f.tarifa_json);
  if (!t) return null;
  if (f.sin_prueba && f.estado === 'conductor_llego')
    return { cargo: 0, km: 0, motivo: 'sin_avance' as const };
  const kmAhora =
    Number(f.conductor_gps_fresco) === 1 && f.conductor_lat != null && f.conductor_lng != null
      ? distanciaKm(
          { lat: f.conductor_lat, lng: f.conductor_lng },
          { lat: f.origen_lat, lng: f.origen_lng },
        )
      : null;
  return cargoCancelacionJusto(t, {
    estado: f.estado,
    segundosDesdeAsignacion: segundosParaCancelar(f),
    kmAlAceptar: f.km_oferta ?? null,
    kmAhora,
    cobradasHoy: Number(f.cobradas_hoy ?? 0),
    // C-CANCELACION-TIEMPO-Y-DISTANCIA: el tope es el precio del viaje (sin la tarifa de servicio).
    precioViaje: f.total == null ? null : Math.max(0, f.total - Number(f.tarifa_servicio ?? 0)),
  });
}

function viajePublico(f: FilaViajeCliente) {
  const t = tarifaDeCopia(f.tarifa_json);
  const justo = cancelacionDe(f);
  const cargo = justo ? justo.cargo : null;
  const conConductor = ['asignado', 'conductor_llego', 'en_curso'].includes(f.estado);
  // C-LLEGUE-LEJOS-HONESTO: el conductor tocó «Llegué» pero el mapa lo pone lejos y nadie lo confirmó.
  // Hasta entonces no se dice «llegó», no corre la espera y no se muestra «se está cobrando».
  const llegadaSinConfirmar =
    f.estado === 'conductor_llego' &&
    Number(f.llegada_lejos ?? 0) === 1 &&
    f.llegada_en_punto_en == null;
  const gpsFresco =
    Number(f.conductor_gps_fresco ?? 0) === 1 && f.conductor_lat != null && f.conductor_lng != null;
  const hacia =
    f.estado === 'en_curso'
      ? { lat: f.destino_lat, lng: f.destino_lng }
      : { lat: f.origen_lat, lng: f.origen_lng };
  /** Metros en línea recta del conductor al punto al que va (null sin ubicación reciente). */
  const distanciaConductorM = gpsFresco
    ? Math.round(
        metrosEntrePuntos({ lat: Number(f.conductor_lat), lng: Number(f.conductor_lng) }, hacia),
      )
    : null;
  return {
    id: f.id,
    // C-DISTANCIA-POR-PAIS: decide millas o kilómetros en la app.
    pais: f.pais,
    servicio: f.servicio_id,
    categoria: f.categoria ?? 'estandar',
    // C-CARGA: cuántos ayudantes van (solo en Carga).
    ayudantes: Number(f.ayudantes ?? 0),
    // C-FOTO-RECOGIDA: false = salió de un punto suelto (al terminar, la app ofrece guardarlo).
    recogidaGuardada: Number(f.recogida_guardada ?? 0) === 1,
    // C-CARRO-DINAMICA: el multiplicador con que se cotizó este viaje (10 000 = precio normal).
    multiplicadorPb: Number(f.multiplicador_pb ?? 10_000),
    // C-PRECIO-ZONA: con precio de la zona no se cambian las paradas (la app no ofrece hacerlo).
    precioZona: f.precio_zona != null,
    estado: f.estado,
    // El código solo lo ve el pasajero, y solo hasta que empieza el viaje. C-VIAJE-SIN-PIN (21 dic
    // 2026): solo si el viaje lo lleva (el de un menor; los demás nacen sin él desde el 26 dic). Sin
    // código, no se muestra ninguno: el conductor empieza con su botón.
    pin:
      f.pin_requerido && ['buscando', 'asignado', 'conductor_llego'].includes(f.estado)
        ? f.pin_recogida
        : null,
    pinRequerido: Boolean(f.pin_requerido),
    // C-LLEGUE-LEJOS: con el conductor en el punto, la cuenta regresiva de la espera gratis (como
    // Uber y DiDi): cuánto lleva esperando, cuánto es gratis y cuánto cuesta cada minuto de más.
    espera:
      f.estado === 'conductor_llego' && t && !llegadaSinConfirmar && f.segundos_esperando != null
        ? {
            segundos: Math.max(0, Number(f.segundos_esperando ?? 0)),
            gratisS: t.esperaGratisS,
            porMinuto: t.porMinutoEspera,
          }
        : null,
    // C-LLEGUE-LEJOS-HONESTO: «Tu conductor dice que llegó · está a N m». `metros` es la distancia de
    // ahora si su ubicación es reciente (`enVivo`), o la de cuando tocó «Llegué». El pasajero puede
    // confirmar «Ya lo veo» (`/viajes/:id/confirmar-llegada`) y entonces corre la espera.
    llegadaLejos: llegadaSinConfirmar
      ? {
          metros:
            distanciaConductorM ??
            (f.llegada_distancia_m == null ? null : Number(f.llegada_distancia_m)),
          enVivo: distanciaConductorM != null,
        }
      : null,
    metodoPago: f.metodo_pago,
    // C-VIAJE-TERCERO: para quién es el viaje (el celular no se devuelve: solo si lo tiene).
    paraOtro: f.pasajero_nombre
      ? { nombre: f.pasajero_nombre, conCelular: Boolean(f.pasajero_telefono) }
      : null,
    // C-SIN-PLUS-CODE: también los viajes guardados antes del arreglo.
    origen: { direccion: sinCodigo(f.origen_direccion), lat: f.origen_lat, lng: f.origen_lng },
    destino: { direccion: sinCodigo(f.destino_direccion), lat: f.destino_lat, lng: f.destino_lng },
    total: f.total,
    // C-QUIEN-PAGA-VIAJES: la «Tarifa de servicio de Divoox», en su línea aparte (ya va en el total).
    tarifaServicio: Number(f.tarifa_servicio ?? 0),
    moneda: f.moneda,
    // C-CUPON-DIVOOX: lo que paga Divoox y lo que el pasajero paga en mano.
    // C-PRECIO-CON-REGALO: con su nombre, y también el de un viaje cancelado (volvió a su cuenta).
    regalo: regaloPasajero(f),
    // C-SALDO-CLIENTE: lo que paga con su Saldo Divoox; si el viaje no se hizo, lo que le volvió.
    saldoDivoox: Number(f.saldo_divoox ?? 0),
    saldoDevuelto: f.saldo_devuelto == null ? null : Number(f.saldo_devuelto),
    conductor:
      conConductor && f.conductor_nombre
        ? {
            nombre: f.conductor_nombre.split(' ')[0] ?? '',
            ubicacion:
              f.conductor_lat != null && f.conductor_lng != null
                ? { lat: f.conductor_lat, lng: f.conductor_lng }
                : null,
            vehiculo: {
              tipo: f.vehiculo_tipo,
              marca: f.marca,
              modelo: f.modelo,
              color: f.color,
              placa: f.placa,
              plazas: f.plazas,
            },
            llegadaMin: minutosEstimados(f, t),
            // C-VOZ-DEL-CLIENTE: a cuántos metros está del punto al que va (recogida o destino).
            distanciaM: f.estado === 'conductor_llego' ? null : distanciaConductorM,
            foto: f.conductor_foto === 1,
            // C-UN-VIAJE-UN-CONDUCTOR: «señal débil» después de 2 minutos sin ubicación, con los
            // minutos y la hora del último punto (el mapa lo deja donde se vio por última vez).
            senal: senalDelConductor(f.estado, f.min_sin_ubicacion),
            ubicacionEn: f.conductor_ubicacion_en ?? null,
          }
        : null,
    // C-UN-VIAJE-UN-CONDUCTOR: antes de empezar, el pasajero puede pedir otro conductor (el viaje
    // vuelve a buscar sin cargo y este conductor ya no lo recibe).
    puedePedirOtro: ['asignado', 'conductor_llego'].includes(f.estado),
    // C-PAGO-MOVIL-VIAJE: a quién se le paga y si el conductor ya confirmó que le llegó.
    pagoMovil: esPagoACelular(f.metodo_pago)
      ? {
          datos:
            (conConductor || f.estado === 'terminado') && f.pm_identificador
              ? {
                  tipo: f.pm_tipo,
                  banco: f.pm_banco,
                  titular: f.pm_titular,
                  identificador: f.pm_identificador,
                }
              : null,
          confirmado: f.pm_estado,
        }
      : null,
    cancelacion:
      cargo === null
        ? null
        : {
            cargo,
            // C-CANCELACION-JUSTA: por qué (gratis a tiempo, sin avance o lo recorrido) y cuánto recorrió.
            motivo: justo?.motivo ?? null,
            km: justo?.km ?? 0,
            gratisPorS:
              t && cargo === 0 && f.segundos_asignado != null
                ? Math.max(0, t.cancelacionGratisS - (segundosParaCancelar(f) ?? 0))
                : null,
          },
  };
}

/**
 * C-BS-EN-MANO (Venezuela): el precio del viaje y lo que el pasajero paga EN MANO al conductor (el
 * precio menos el regalo), en dólares y en bolívares con la tasa FIJADA del viaje. Terminado, el monto
 * en bolívares es el guardado al cerrar: el mismo que vio el conductor.
 */
async function enDosMonedas(
  db: D1Database,
  f: {
    pais: string | null;
    moneda: string | null;
    total: number | null;
    estado: string;
    metodo_pago: string;
    ref_tasa: number | null;
    ref_fecha: string | null;
    ref_monto: number | null;
    total_final_centavos: number | null;
    regalo_monto: number | null;
    regalo_estado: string | null;
    saldo_divoox?: number | null;
    pago_movil_parte?: number | null;
  },
) {
  const tasa = await tasaDeOperacion(db, f.pais, f.moneda, {
    tasa: f.ref_tasa,
    fecha: f.ref_fecha,
  });
  const referencia = f.total == null ? null : referenciaConTasa(f.total, tasa);
  if (f.metodo_pago === 'tarjeta' || f.total == null || !f.moneda)
    return { referencia, enMano: null };
  const total =
    f.estado === 'terminado' && f.total_final_centavos != null ? f.total_final_centavos : f.total;
  const regalo = f.regalo_estado === 'liberado' ? 0 : Number(f.regalo_monto ?? 0);
  // C-SALDO-CLIENTE: la misma cuenta de siempre (pagaEnMano): total − regalo − Saldo Divoox.
  const enMano = montoEnMano(
    pagaEnMano(total, { monto: regalo }, Number(f.saldo_divoox ?? 0)),
    f.moneda,
    f.pais,
    tasa,
  );
  if (f.estado === 'terminado' && f.ref_monto != null && enMano.local)
    enMano.local = { ...enMano.local, monto: f.ref_monto };
  // C-PAGO-DIVIDIDO: lo que va por Pago Móvil y lo que va en efectivo (la misma pieza que Driver).
  const partes = partesEnMano({
    enMano: enMano.monto,
    metodo: f.metodo_pago,
    pagoMovilParte: f.pago_movil_parte ?? null,
  });
  return {
    referencia,
    enMano,
    partes: partesConMonto(enMano, partes),
    dividido: esPagoDividido(partes),
  };
}

/** C-SIN-CONDUCTORES-CERCA: solo mientras busca (sin lectura en los demás estados). */
async function sinConductoresTodavia(db: D1Database, id: string, estado: string) {
  if (estado !== 'buscando') return false;
  return (await import('../sinConductoresCerca')).sinOfertaTodavia(db, id);
}

const esquemaAvisame = z.object({
  servicio: z.enum(['moto', 'carro']),
  origen: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});

/**
 * C-SIN-CONDUCTORES-CERCA: «Avísame cuando haya uno». Guarda la petición (una por servicio; caduca a
 * las 2 horas) y el reloj le avisa UNA vez por la app cuando aparece un conductor de ese servicio cerca.
 */
viajesPasajero.post('/viajes/avisame', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(c, esquemaAvisame);
  const db = base(c);
  const zona = await zonaParaCuenta(db, u.id, d.origen.lat, d.origen.lng);
  if (!zona) throw new ErrorDatos('Todavía no llegamos a esa dirección.', 'origen', 409);
  const { guardarAvisame } = await import('../sinConductoresCerca');
  const r = await guardarAvisame(db, {
    clienteId: u.id,
    servicioId: d.servicio,
    zonaId: zona.id,
    lat: d.origen.lat,
    lng: d.origen.lng,
  });
  return c.json({ ok: true, venceEn: r.venceEn }, 201);
});

/**
 * C-ESPERA-PUNTOS: lo que la app muestra de los puntos de espera de un viaje. Mientras busca, si gana
 * puntos y cuántos segundos lleva (contados por el servidor); al terminar, cuántos ganó (con el libro
 * al día). Siempre, lo que pagaron los puntos en este viaje. Null en los demás estados.
 */
async function esperaPuntosDelViaje(
  db: D1Database,
  clienteId: string,
  id: string,
  estado: string,
): Promise<{
  aplica: boolean;
  segundos: number;
  ganados: number;
  usados: number;
  regla: ReglaEsperaPuntos;
} | null> {
  const buscando = estado === 'buscando' || estado === 'pago_pendiente';
  if (!buscando && estado !== 'terminado') return null;
  const e = await esperaDelViaje(db, id);
  if (!e) return null;
  if (estado === 'terminado' && e.aplica) await saldoPuntosEspera(db, clienteId);
  return {
    aplica: e.aplica,
    segundos: buscando ? e.segundos : 0,
    ganados: estado === 'terminado' ? await puntosGanadosEn(db, id) : 0,
    usados: await puntosDeOperacion(db, id),
    // La regla con que nació el viaje: la app arma sus textos con ella, nunca con números fijos.
    regla: e.regla,
  };
}

/** C-ESPERA-PUNTOS: los puntos de la persona y sus últimos movimientos. */
viajesPasajero.get('/puntos-espera', async (c) => {
  const u = exigir(c, 'cliente');
  return c.json(await historialPuntosEspera(base(c), u.id, 30));
});

/** C-ESPERA-PUNTOS: los puntos de espera de un cliente y su historial (panel). */
viajesPasajero.get('/admin/clientes/:id/puntos-espera', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const f = await db
    .prepare("SELECT id FROM usuarios WHERE id = ? AND rol = 'cliente'")
    .bind(id)
    .first();
  if (!f) throw new ErrorDatos('No encontramos a ese cliente.', undefined, 404);
  return c.json(await historialPuntosEspera(db, id, 100));
});

/**
 * C-ESPERA-PUNTOS-PROMO (13 dic 2026, Richard por Gerencia): la promoción de espera con puntos por país
 * y por ciudad. El panel la lee y la cambia; cada cambio queda en el historial (quién, cuándo, antes →
 * después) y vale solo para las esperas nuevas.
 */
viajesPasajero.get('/admin/espera-puntos/promo', async (c) => {
  exigir(c, 'admin');
  return c.json(await promosEsperaPuntos(base(c)));
});

/** Un número entero dentro de los límites del panel, con un mensaje fijo (traducible) por campo. */
const entre = (l: { min: number; max: number }, error: string) =>
  z.number({ error }).int({ error }).min(l.min, { error }).max(l.max, { error });

viajesPasajero.put('/admin/espera-puntos/promo', async (c) => {
  const u = exigir(c, 'admin');
  const L = LIMITES_REGLA_ESPERA;
  const d = await leerCuerpo(
    c,
    z.object({
      pais: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/, { error: 'Elige el país.' }),
      /** Vacío o ausente: todo el país. */
      ciudad: z.string().trim().max(60).optional(),
      /** null: la ciudad sigue la regla del país (o el país vuelve a la de fábrica). */
      regla: z
        .object({
          activa: z.boolean(),
          minutosSinPuntos: entre(L.minutosSinPuntos, 'Los minutos sin puntos van de 0 a 30.'),
          puntosPorMinuto: entre(L.puntosPorMinuto, 'Los puntos por minuto van de 1 a 10.'),
          puntosUnidad: entre(L.puntosUnidad, 'Los puntos de la equivalencia van de 1 a 1000.'),
          centavosUnidad: entre(L.centavosUnidad, 'El valor de los puntos va de 0,01 a 100 USD.'),
          tope: entre(L.tope, 'El tope por viaje va de 1 a 100 puntos.'),
        })
        .nullable(),
    }),
  );
  const db = base(c);
  const ciudad = d.ciudad ?? '';
  if (ciudad) {
    const z0 = await db
      .prepare('SELECT 1 FROM zonas WHERE id = ? AND pais = ?')
      .bind(ciudad, d.pais)
      .first();
    if (!z0) throw new ErrorDatos('Esa ciudad no es de ese país.', 'ciudad', 422);
  }
  await guardarPromoEspera(db, { pais: d.pais, ciudad, regla: d.regla, actorId: u.id });
  return c.json(await promosEsperaPuntos(db));
});

viajesPasajero.get('/viajes/actual', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  // C-ENVIOS: ?servicio=envios devuelve el envío en curso (uno de cada tipo a la vez).
  // C-CARGA: ?servicio=carga también (Carga va por el circuito de envíos).
  const tipo = esServicioDeEnvio(c.req.query('servicio')) ? 'envio_paquete' : 'viaje_pasajero';
  let f = await viajeDelCliente(db, u.id, null, tipo);
  // M3: el sitio no tiene reloj propio (el de afuera pasa cada 5 minutos). Mientras el pasajero
  // espera, su consulta mueve el despacho si la oferta anterior venció o fue rechazada.
  if (f?.estado === 'buscando') {
    const abierta = await db
      .prepare(
        "SELECT 1 FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida' AND expira_en > datetime('now')",
      )
      .bind(f.id)
      .first();
    if (!abierta) {
      // C-TURNO-REPARTO: el viaje del pasajero que está mirando va primero.
      await repartirOperaciones(c.env, db, undefined, { primero: [f.id] }).catch((e: unknown) =>
        console.error('viajes: despacho al consultar', e),
      );
      f = await viajeDelCliente(db, u.id, null, tipo);
    }
  }
  const deuda = await db
    .prepare(
      "SELECT COALESCE(SUM(monto), 0) AS monto, MAX(moneda) AS moneda FROM deudas_pasajero WHERE cliente_id = ? AND estado = 'pendiente'",
    )
    .bind(u.id)
    .first<{ monto: number; moneda: string | null }>();
  const viaje = f
    ? {
        ...viajePublico(f),
        // C-VIAJE-PARADAS: las paradas del viaje y cuántas admite su ciudad.
        paradas: await paradasDe(db, f.id),
        paradasMaximas: perfilPasajeros(f.pais).carro.paradasMaximas,
        ...(await enDosMonedas(db, f)),
        ...(await llegadaDelViaje(db, f.id, f.estado)),
        // C-CHAT-VIAJE-LLEGA: lo que el pasajero no ha visto del chat y el último mensaje.
        ...(await resumenChatViaje(db, f.id, u.id)),
        // C-SIN-CONDUCTORES-CERCA: a los 60 segundos sin que nadie reciba la oferta, se le dice.
        sinConductoresCerca: await sinConductoresTodavia(db, f.id, f.estado),
        // C-MOVER-RECOGIDA: si puede mover la recogida (y su círculo) y si hay «Llamar».
        recogida: await recogidaParaPasajero(db, f.id),
        llamadaOculta: llamadaOcultaDisponible(c.env, f.pais, f.estado),
        // C-LLAMADA-APP: «Llamar por la app» y la llamada del conductor que está sonando.
        llamadaApp: await llamadaAppDelViaje(c.env, db, {
          operacionId: f.id,
          pais: f.pais,
          estado: f.estado,
          yo: u.id,
        }),
        // C-PIN-MATA-MAPA: el precio desde el punto real, si espera su respuesta.
        recogidaReal: await recogidaRealParaPasajero(db, f.id),
        confirmarViaje: await confirmarViajeParaPasajero(db, f.id),
        // C-PIN-CON-SALIDA: cuántas veces no coincidió el código y si ya confirmó «Ya estoy con mi
        // conductor» (la app ofrece ese botón cuando el código falla).
        ...(await codigoParaPasajero(db, f.id, f.estado)),
        // C-VIAJE-SIN-PIN: si ya avisó «No estoy en el vehículo» (la app deja de ofrecerlo).
        noAbordo: await noAbordoParaMostrar(db, f.id),
        // C-ESPERA-PUNTOS: los segundos buscando (del servidor) y los puntos de este viaje.
        esperaPuntos: await esperaPuntosDelViaje(db, u.id, f.id, f.estado),
      }
    : null;
  return c.json({
    viaje,
    paquete: viaje ? await paqueteDe(db, viaje.id) : null,
    // C-VIAJE-SEGURIDAD-2 (RideCheck): si el conductor se salió de la ruta, la app pregunta.
    alerta: viaje
      ? await revisarDesvio(db, {
          id: viaje.id,
          estado: viaje.estado,
          origen: viaje.origen,
          destino: viaje.destino,
          paradas: viaje.paradas,
          conductor: viaje.conductor?.ubicacion ?? null,
        })
      : null,
    deudaPendiente: deuda?.monto ? { monto: deuda.monto, moneda: deuda.moneda } : null,
  });
});

viajesPasajero.get('/viajes/:id', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const f = await viajeDelCliente(db, u.id, c.req.param('id'));
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  // C-VIAJE-PARADAS: las paradas del viaje, en orden, con su estado.
  const paradas = await paradasDe(db, f.id);
  const viaje = {
    ...viajePublico(f),
    paradas,
    paradasMaximas: perfilPasajeros(f.pais).carro.paradasMaximas,
    ...(await enDosMonedas(db, f)),
    ...(await llegadaDelViaje(db, f.id, f.estado)),
    // C-CHAT-VIAJE-LLEGA: también aquí (la pantalla del viaje abierta desde un aviso usa esta ficha).
    ...(await resumenChatViaje(db, f.id, u.id)),
    // C-SIN-CONDUCTORES-CERCA: también aquí.
    sinConductoresCerca: await sinConductoresTodavia(db, f.id, f.estado),
    recogida: await recogidaParaPasajero(db, f.id),
    llamadaOculta: llamadaOcultaDisponible(c.env, f.pais, f.estado),
    llamadaApp: await llamadaAppDelViaje(c.env, db, {
      operacionId: f.id,
      pais: f.pais,
      estado: f.estado,
      yo: u.id,
    }),
    // C-PIN-MATA-MAPA: también aquí.
    recogidaReal: await recogidaRealParaPasajero(db, f.id),
    confirmarViaje: await confirmarViajeParaPasajero(db, f.id),
    // C-PIN-CON-SALIDA: también aquí.
    ...(await codigoParaPasajero(db, f.id, f.estado)),
    // C-VIAJE-SIN-PIN: también aquí.
    noAbordo: await noAbordoParaMostrar(db, f.id),
    // C-ESPERA-PUNTOS: también aquí.
    esperaPuntos: await esperaPuntosDelViaje(db, u.id, f.id, f.estado),
  };
  return c.json({
    viaje,
    paquete: await paqueteDe(db, viaje.id),
    alerta: await revisarDesvio(db, {
      id: viaje.id,
      estado: viaje.estado,
      origen: viaje.origen,
      destino: viaje.destino,
      paradas,
      conductor: viaje.conductor?.ubicacion ?? null,
    }),
  });
});

/**
 * C-MAPA-DEL-PASAJERO (26 dic 2026, Richard tras su prueba en Novi; todos los países): la línea por
 * las calles del tramo en marcha (el conductor viniendo a la recogida, o llevándote al destino), para
 * el mapa del pasajero. Es la misma línea que el servidor ya guardó al calcular la llegada: una
 * lectura por llave primaria, cero consultas a Google, cero escrituras. Solo el pasajero de ESE viaje
 * y solo mientras está en marcha. Sin línea: `puntos: null` y la app no pinta ninguna recta.
 */
viajesPasajero.get('/viajes/:id/ruta-mapa', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT v.estado FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.id = ? AND o.cliente_id = ?`,
    )
    .bind(c.req.param('id'), u.id)
    .first<{ estado: string }>();
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const fase = faseDeViaje(f.estado);
  const r = fase
    ? rutaParaPasajero(await leerLlegada(db, `viaje:${c.req.param('id')}`), fase)
    : null;
  c.header('Cache-Control', 'private, no-store');
  return c.json({ etapa: r?.etapa ?? null, puntos: r?.puntos ?? null, marca: r?.marca ?? null });
});

/**
 * C-CARRO-VIAJE-PASAJERO: la foto del conductor (su selfie verificada) para el pasajero de ESE viaje,
 * solo mientras el conductor viene o lo lleva. Privada y sin caché compartida.
 */
viajesPasajero.get('/viajes/:id/conductor/foto', async (c) => {
  const u = exigir(c, 'cliente');
  const f = await base(c)
    .prepare(
      `SELECT ky.selfie_miniatura FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN kyc ky ON ky.usuario_id = o.conductor_id AND ky.estado = 'aprobado'
        WHERE o.id = ? AND o.cliente_id = ? AND v.estado IN ('asignado', 'conductor_llego', 'en_curso')`,
    )
    .bind(c.req.param('id'), u.id)
    .first<{ selfie_miniatura: string | null }>();
  // C-FOTO-CONDUCTOR-MINIATURA: solo la miniatura (200 px, WebP) que se guardó al aprobar; la
  // selfie original es evidencia de identidad y nunca sale hacia el pasajero.
  const obj =
    f?.selfie_miniatura && c.env.BUCKET ? await c.env.BUCKET.get(f.selfie_miniatura) : null;
  if (!obj) throw new ErrorDatos('No hay foto para mostrar.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

/**
 * El pasajero cancela. Gratis mientras se busca conductor y en la ventana desde la asignación;
 * después, el cargo de la tarifa copiada en la cotización. En efectivo, el cargo queda como deuda
 * para su próximo viaje (no se cobra en el momento).
 */
/**
 * C-REGALO-VIAJE-REAL: durante un viaje con regalo de Divoox, la app del pasajero manda dónde está
 * (como mucho una lectura cada 45 segundos). El servidor solo anota si estaba junto al conductor o
 * lejos de él: no guarda el punto. Sin regalo, sin viaje en curso o con una lectura imprecisa no
 * escribe nada. Nunca frena el viaje ni le muestra nada al pasajero.
 */
/** Una lectura del pasajero con peor precisión que esta (metros) no dice nada. */
const PRECISION_PASAJERO_M = 200;

viajesPasajero.post('/viajes/:id/mi-ubicacion', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(
    c,
    z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      precision: z.number().min(0).max(100_000).nullable().optional(),
    }),
  );
  if ((d.precision ?? 0) > PRECISION_PASAJERO_M) return c.json({ ok: true });
  const db = base(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      `SELECT r.lat, r.lng FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN repartidores r ON r.usuario_id = o.conductor_id
        WHERE o.id = ?1 AND o.cliente_id = ?2 AND v.estado = 'en_curso' AND r.lat IS NOT NULL
          -- C-VIAJE-TERCERO: quien pidió para otra persona no va en el carro; su teléfono no cuenta.
          AND v.pasajero_nombre IS NULL
          AND r.ubicacion_en > datetime('now', '-2 minutes')
          AND (v.pasajero_ubicacion_en IS NULL OR v.pasajero_ubicacion_en < datetime('now', '-45 seconds'))
          AND (EXISTS (SELECT 1 FROM usos_cupon_divoox x WHERE x.operacion_id = o.id AND x.estado = 'apartado')
               -- C-SALDO-CLIENTE: el viaje pagado con saldo se mide igual que el del regalo.
               OR EXISTS (SELECT 1 FROM usos_saldo_divoox s WHERE s.operacion_id = o.id AND s.estado = 'apartado'))`,
    )
    .bind(id, u.id)
    .first<{ lat: number; lng: number }>();
  if (!r) return c.json({ ok: true });
  const cerca =
    metrosEntrePuntos({ lat: Number(r.lat), lng: Number(r.lng) }, d) <=
    UMBRALES_VIAJE_REAL.radioPasajeroM;
  await db
    .prepare(
      `UPDATE viajes SET pasajero_cerca = pasajero_cerca + ?1, pasajero_lejos = pasajero_lejos + ?2,
              pasajero_ubicacion_en = datetime('now')
        WHERE operacion_id = ?3 AND estado = 'en_curso'
          AND (pasajero_ubicacion_en IS NULL OR pasajero_ubicacion_en < datetime('now', '-45 seconds'))`,
    )
    .bind(cerca ? 1 : 0, cerca ? 0 : 1, id)
    .run();
  return c.json({ ok: true });
});

/**
 * Lo apartado de un viaje cancelado vuelve a su dueño: la comisión al conductor (C-RESERVA-VIAJE-
 * DEVUELTA), el regalo al cupón (C-CUPON-DIVOOX) y el Saldo Divoox al pasajero (C-SALDO-CLIENTE).
 * Todo idempotente: el reintento lo vuelve a llamar sin devolver dos veces.
 */
async function devolverApartadosViaje(db: D1Database, id: string, motivo: string) {
  await devolverReservasViaje(db, id, motivo);
  await liberarRegalo(db, id, motivo);
  await liberarSaldoViaje(db, id, motivo);
}

viajesPasajero.post('/viajes/:id/cancelar', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const clave = claveDe(c, 'cancelar-cliente', id);
  const f = await viajeDelCliente(db, u.id, id);
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (f.estado === 'cancelado') {
    // C-RESERVA-VIAJE-DEVUELTA: el reintento termina lo que el primer intento dejó a medias (si se
    // cortó entre cancelar y devolver, la comisión del conductor se quedaba apartada). Idempotente.
    await devolverApartadosViaje(db, id, 'cancelado_por_pasajero');
    return c.json({ ok: true, cargo: 0 });
  }
  // C-CANCELACION-JUSTA: el cargo se calcula con el recorrido del conductor (su GPS) en el servidor.
  const cargo =
    cancelacionDe(f)?.cargo ?? (['pago_pendiente', 'buscando'].includes(f.estado) ? 0 : null);
  if (cargo === null)
    throw new ErrorDatos(
      'El viaje ya empezó: ya no se puede cancelar desde la app.',
      undefined,
      409,
    );
  // C-LLEGUE-LEJOS: si el conductor marcó «Llegué» lejos del punto y el viaje no empezó con el PIN,
  // el cargo no se cobra solo: queda en revisión del equipo (el pasajero no paga nada ahora).
  const revision =
    f.estado === 'conductor_llego' && cargo > 0 ? await llegadaLejosSinPin(db, id) : undefined;
  const ok = await cambiarEstadoViaje(db, {
    operacionId: id,
    desde: f.estado,
    hacia: 'cancelado',
    actor: 'cliente',
    actorId: u.id,
    clave,
    motivo: 'cancelado_por_pasajero',
  });
  if (!ok) throw new ErrorDatos('El viaje cambió. Actualiza la pantalla.', undefined, 409);
  // C-AVISOS-VIAJE: si ya tenía conductor, él sabe que quedó libre (con la app cerrada también).
  // Mientras buscaba, la oferta se retira sola en su pantalla: no se le manda nada más.
  // C-CANCELACION-TIEMPO-Y-DISTANCIA: el aviso sale DESPUÉS de acreditarle el cargo, con el monto.
  const teniaConductor = f.estado === 'asignado' || f.estado === 'conductor_llego';
  const avisarConductor = (pago: number) =>
    teniaConductor
      ? avisarPasoViaje(c.env, db, id, 'cancelado_pasajero', {
          pago: pago > 0 && f.moneda ? { monto: pago, moneda: f.moneda } : null,
        })
      : Promise.resolve();
  await devolverApartadosViaje(db, id, 'cancelado_por_pasajero');
  if (revision) {
    if (f.moneda) {
      await cargoARevision(db, id, { motivo: 'cancelacion', monto: cargo, moneda: f.moneda });
      await alerta(db, {
        tipo: 'cargo_en_revision',
        operacionId: id,
        clienteId: u.id,
        detalle: `Cancelado por el pasajero con «Llegué» marcado lejos${
          revision.distanciaM != null ? ` (a ${revision.distanciaM} m)` : ''
        }: el cargo de ${cargo} ${f.moneda} (centavos) no se cobró solo; queda en revisión.`,
      }).catch((e: unknown) => console.error('viajes: alerta de cargo en revisión', id, e));
    }
    if (f.metodo_pago === 'tarjeta') await soltarCobroViaje(c.env, db, id, 0);
    await avisarConductor(0);
    return c.json({ ok: true, cargo: 0, cargoEnRevision: true });
  }
  // C-VIAJE-TARJETA: con tarjeta, el cargo se cobra de la autorización (o se anula si no hay cargo).
  if (f.metodo_pago === 'tarjeta') {
    const cobrado = await soltarCobroViaje(c.env, db, id, cargo);
    await avisarConductor(0);
    return c.json({ ok: true, cargo: cobrado });
  }
  if (!(cargo > 0 && f.moneda)) {
    await avisarConductor(0);
    return c.json({ ok: true, cargo });
  }
  const deudaId = nuevoId();
  await db
    .prepare(
      `INSERT OR IGNORE INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda, conductor_id)
       VALUES (?, ?, ?, 'cancelacion', ?, ?, (SELECT conductor_id FROM operaciones WHERE id = ?))`,
    )
    .bind(deudaId, u.id, id, cargo, f.moneda, id)
    .run();
  const despues = await despuesDelCargo(c.env, db, u.id, deudaId, !teniaConductor);
  await avisarConductor(teniaConductor ? cargo : 0);
  return c.json({ ok: true, cargo, ...despues });
});

/** C-UN-VIAJE-UN-CONDUCTOR: código estable de «ya tienes una carrera activa» (no se crea otra). */
export const CODIGO_CARRERA_ACTIVA = 'carrera_activa';

/** La carrera activa del pasajero, con lo que reconoce en la calle: nombre de pila y placa. */
async function carreraActiva(
  db: D1Database,
  clienteId: string,
  tipo: 'viaje_pasajero' | 'envio_paquete',
) {
  const f = await db
    .prepare(
      `SELECT o.id, o.servicio_id, v.estado, u.nombre, h.placa, h.marca, h.modelo
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN usuarios u ON u.id = o.conductor_id
         LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
        WHERE o.cliente_id = ? AND o.tipo_operacion = ? AND o.estado_general IN ${ESTADOS_ACTIVOS}
        ORDER BY o.creado_en DESC LIMIT 1`,
    )
    .bind(clienteId, tipo)
    .first<{
      id: string;
      servicio_id: string;
      estado: string;
      nombre: string | null;
      placa: string | null;
      marca: string | null;
      modelo: string | null;
    }>();
  if (!f) return null;
  return {
    id: f.id,
    servicio: f.servicio_id,
    estado: f.estado,
    conductor: f.nombre
      ? {
          nombre: f.nombre.trim().split(/\s+/)[0] ?? '',
          placa: f.placa ?? '',
          vehiculo: [f.marca, f.modelo].filter(Boolean).join(' '),
        }
      : null,
  };
}

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026): «Buscar otro conductor». Antes de empezar, el pasajero puede
 * soltar a su conductor (por ejemplo, si lleva minutos sin señal). Es la única forma, aparte de que
 * el conductor lo suelte o el pasajero cancele, de que un viaje aceptado cambie de conductor. Sin
 * cargo. El viaje vuelve a buscar, este conductor ya no lo recibe (su oferta queda rechazada) y al
 * instante ve «Esta carrera ya no es tuya, no vayas» (aviso por la app y WhatsApp de respaldo).
 */
viajesPasajero.post('/viajes/:id/otro-conductor', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const clave = claveDe(c, 'otro-conductor', id);
  const f = await viajeDelCliente(db, u.id, id);
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  // Reintento de la misma solicitud: la misma respuesta.
  const hecho = await db
    .prepare('SELECT 1 FROM eventos_operacion WHERE idempotencia = ?')
    .bind(clave)
    .first();
  if (hecho) {
    // C-RESERVA-VIAJE-DEVUELTA: si el primer intento se cortó antes de devolver, el conductor que
    // soltó recupera lo apartado (solo reservas de antes del cambio: el conductor nuevo no se toca).
    await devolverReservasSinViaje(
      db,
      id,
      MOTIVO_CLIENTE_PIDIO_OTRO,
      await horaDelEvento(db, clave),
    );
    return c.json({ ok: true });
  }
  if (f.estado !== 'asignado' && f.estado !== 'conductor_llego')
    throw new ErrorDatos(
      f.estado === 'en_curso'
        ? 'El viaje ya empezó: ya no se puede cambiar de conductor.'
        : 'Este viaje ya no tiene conductor asignado. Actualiza la pantalla.',
      undefined,
      409,
    );
  const conductor = await db
    .prepare('SELECT conductor_id FROM operaciones WHERE id = ?')
    .bind(id)
    .first<{ conductor_id: string | null }>();
  const ok = await cambiarEstadoViaje(db, {
    operacionId: id,
    desde: f.estado,
    hacia: 'buscando',
    actor: 'cliente',
    actorId: u.id,
    clave,
    motivo: MOTIVO_CLIENTE_PIDIO_OTRO,
  });
  if (!ok) throw new ErrorDatos('El viaje cambió. Actualiza la pantalla.', undefined, 409);
  if (conductor?.conductor_id) {
    // M7: lo que había apartado vuelve a su prepago (el viaje no lo hizo). C-RESERVA-VIAJE-DEVUELTA:
    // ANTES del aviso, para que un aviso lento o fallido no deje la comisión apartada.
    await devolverReservaViaje(db, id, conductor.conductor_id, MOTIVO_CLIENTE_PIDIO_OTRO);
    // C-AVISOS-VIAJE: el conductor sabe al instante que ya no es suya (pantalla roja en su app).
    await avisarPasoViaje(c.env, db, id, 'otro_conductor_pedido', {
      conductorId: conductor.conductor_id,
    });
  }
  await repartirOperaciones(c.env, db, undefined, { primero: [id] }).catch((e: unknown) =>
    console.error('viajes: despacho al pedir otro conductor', e),
  );
  return c.json({ ok: true });
});

/** C-VIAJE-PROPINA: propina después del viaje, con la tarjeta guardada (como Uber y Comida). */
viajesPasajero.post('/viajes/:id/propina', async (c) => {
  const u = exigir(c, 'cliente');
  const { centavos } = await leerCuerpo(
    c,
    z.object({ centavos: z.number().int().min(100).max(10_000) }),
  );
  return c.json({
    ok: true,
    propina: await propinaViaje(c.env, base(c), u.id, c.req.param('id'), centavos),
  });
});

// ---------------------------------------------------------------- M6: seguridad del viaje

/**
 * Botón de emergencia (pasajero o conductor): queda guardado con la ubicación, le llega al equipo
 * por correo y la app llama al número de emergencias del país que devuelve esta respuesta.
 * Nunca falla por el correo: lo importante es que quede registrado y que la app llame.
 */
type EmergenciaDeViaje = {
  operacionId: string;
  actorId: string;
  rol: 'pasajero' | 'conductor';
  ubicacion: UbicacionEnviada;
  /** C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: la app nueva ya abrió la llamada al número del país. */
  llamadaAbierta?: boolean | null;
  /** «Necesito ayuda» en «¿Todo bien?»: si ya tiene un caso abierto, lo sube a rojo y avisa. */
  pideAyuda?: boolean;
  /** C-VIAJE-TERCERO: quién tocó el botón si no es el dueño de la cuenta («Rosa, viaje para otra persona»). */
  quien?: string;
};
export const registrarEmergencia = (c: Ctx, p: EmergenciaDeViaje) =>
  aunqueSeCorte(c, emergenciaDeViaje(c, p));

async function emergenciaDeViaje(
  c: Ctx,
  p: EmergenciaDeViaje,
): Promise<{ numero: string; panicoId?: string; toques: number }> {
  const db = base(c);
  // C-MISMO-TOQUE: los intentos de UN toque traen la misma clave. Sin ella (las apps de antes), rara o si no
  // se pudo leer, cada envío es un toque, como siempre.
  const enviada = await sinFrenar('la clave del toque', () =>
    idDelToque(c, `${p.actorId}:${p.operacionId}`),
  );
  // C-EMERGENCIA-SIN-FRENO: ninguna de estas lecturas frena el caso. Sin zona, va al equipo; si no se
  // sabe si ya había uno, es un caso nuevo.
  const [guardada, f, reciente, enCurso, delToque] = await Promise.all([
    ubicacionGuardada(db, p.rol === 'conductor' ? p.actorId : p.operacionId, p.rol),
    sinFrenar('la persona y la zona', () =>
      db
        .prepare(
          `SELECT z.pais, o.zona_id, ${SQL_QUIEN_VA}
             FROM (SELECT ?1 AS actor_id, ?2 AS operacion_id, ?3 AS rol) e
             JOIN operaciones o ON o.id = e.operacion_id JOIN zonas z ON z.id = o.zona_id
             JOIN usuarios u ON u.id = e.actor_id LEFT JOIN viajes v ON v.operacion_id = o.id`,
        )
        .bind(p.actorId, p.operacionId, p.rol)
        .first<{
          pais: string;
          zona_id: string;
          nombre: string;
          telefono: string | null;
          referencia: string;
        }>(),
    ),
    sinFrenar('el caso anterior', () => panicoReciente(db, p.operacionId, p.actorId, p.pideAyuda)),
    // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: ¿el viaje (u otro suyo) está en curso o terminó hace poco? De eso
    // dependen la sirena, la franja roja y los SMS.
    enCursoViaje(db, p.operacionId),
    enviada ? sinFrenar('el mismo toque', () => casoDelToque(db, enviada)) : null,
  ]);
  // Una clave de hace rato no calla a nadie: es un toque nuevo, como los que llegan sin ella.
  const clave = delToque?.vencido ? null : enviada;
  // Si buscarlo falló pero el caso de los últimos 5 minutos es el que abrió este toque, también es el mismo.
  // Con «Necesito ayuda» ese caso puede ser más viejo: ahí cuenta como otro toque.
  const mismo = delToque
    ? delToque.vencido
      ? null
      : delToque
    : clave && reciente?.id === clave && !p.pideAyuda
      ? { ...reciente, atendida_en: null, pide: false }
      : null;
  const ya = mismo ?? reciente;
  // C-EMERGENCIA-UBICACION-CON-HORA: la de mejor hora, siempre con su antigüedad; si el pasajero no
  // mandó la suya, la del conductor del viaje, dicha como tal. Si buscarla falla, el aviso sale igual.
  const lugar = elegirLugar(p.ubicacion, guardada, p.rol);
  const numero = numeroEmergencia(f?.pais);
  const llamada = p.llamadaAbierta === true;
  const panico = {
    usuarioId: p.actorId,
    zonaId: f?.zona_id,
    rol: p.rol,
    nombre: f?.nombre ?? p.quien ?? '',
    telefono: f?.telefono,
    lugar,
    referencia: f?.referencia ?? `Viaje ${p.operacionId}`,
    llamadaAbierta: llamada ? numero : null,
    smsEquipoHecho: true,
    pideAyuda: p.pideAyuda,
  };
  // C-PANICO-PREGUNTA: dos toques de la misma persona en el mismo viaje en 5 minutos son UN caso («tocó 2 veces»): se suma
  // el toque y no se repiten los SMS ni los correos (el pánico de Alfredo García salió dos veces).
  if (ya) {
    const antes = await sinFrenar('lo anotado del caso', () =>
      enCursoDe(db, 'emergencias_viaje', ya.id),
    );
    // C-AYUDA-DESPUES-DE-RESPONDER: había dicho que estaba bien y vuelve a tocar el botón: es pedir ayuda.
    // Un reintento no es tocar otra vez: vale lo que fue ese toque.
    const dijoBien = mismo
      ? mismo.pide && !p.pideAyuda
      : ya.respuesta === 'bien' || Number(ya.bien_despues) === 1;
    const sumado = mismo
      ? false
      : ((await sinFrenar('el segundo toque', () =>
          sumarToque(
            db,
            ya.id,
            clave ? { clave, actorId: p.actorId, pide: Boolean(p.pideAyuda) || dijoBien } : null,
          ),
        )) ?? true);
    const respuesta = { numero, panicoId: ya.id, toques: Number(ya.toques) + (sumado ? 1 : 0) };
    // El equipo ya cerró ese caso: el reintento no lo abre ni avisa otra vez.
    if (mismo?.atendida_en) return respuesta;
    await sinFrenar('lo que había en curso', () =>
      anotarEnCurso(db, 'emergencias_viaje', ya.id, enCurso, llamada),
    );
    if (sumado)
      await sinFrenar('la ubicación del segundo toque', () =>
        ubicacionNuevaDePanico(c, {
          tipo: 'viaje',
          id: ya.id,
          actorId: p.actorId,
          operacionId: p.operacionId,
          lugar,
        }),
      );
    if (mismo && !mismo.pide && !p.pideAyuda) {
      // Después de ese toque dijo «Fue sin querer»: el reintento que llega tarde no avisa.
      if (mismo.respuesta === 'bien') return respuesta;
      // Era su primer toque sin nada en curso: sigue callado y el reloj hace lo suyo. Si el primer intento
      // murió antes de anotarlo, tampoco salió su SMS: sale ahora.
      if (
        mismo.id === clave &&
        mismo.respuesta == null &&
        (await esPrimerToqueSinCurso(db, 'emergencias_viaje', p.actorId, mismo.id, enCurso))
      ) {
        if (antes == null) await enSegundoPlano(c, avisarToqueSinCurso(c.env, db, panico, llamada));
        return respuesta;
      }
    }
    // «Necesito ayuda» va aparte de las marcas de lo que ya salió, que no la callan, y avisa por todos los
    // canales. Repetida por un reintento, solo si la primera no llegó a pedirla.
    const pide = mismo
      ? mismo.pide || (p.pideAyuda === true && mismo.respuesta == null)
      : p.pideAyuda || dijoBien;
    if (pide) await enSegundoPlano(c, responderPanico(c.env, db, p.operacionId, ya.id, 'ayuda'));
    // C-EMERGENCIA-SIN-FRENO: si el primer toque murió antes de avisar, este completa lo que falta.
    const caso = { id: ya.id, actorId: p.actorId };
    // C-TOQUE-SIN-CURSO-SUBE: el que nació sin nada en curso no había mandado ninguno; ahora salen todos,
    // una sola vez. Con «Necesito ayuda» y nada en curso ya los manda todos ella.
    const sinAvisos = antes === EN_CURSO.no && ya.respuesta !== 'ayuda';
    const salieron =
      dijoBien || (p.pideAyuda && sinAvisos && enCurso === EN_CURSO.no)
        ? null
        : !sinAvisos
          ? await avisosQueSalieron(db, caso)
          : p.pideAyuda
            ? new Set<string>()
            : await turnoParaTodos(db, caso, 'emergencias_viaje');
    if (salieron)
      await enSegundoPlano(
        c,
        avisarEmergenciaViaje(
          c.env,
          db,
          { ...panico, panicoId: ya.id },
          p.operacionId,
          // «Necesito ayuda» ya manda estos dos por su lado.
          correrConMarca(
            db,
            caso,
            p.pideAyuda && pide ? new Set([...salieron, 'equipo_sms', 'zona_celular']) : salieron,
          ),
        ),
      );
    return respuesta;
  }
  let panicoId = clave ?? nuevoId();
  // C-TOQUE-SIN-CURSO-SUBE: solo se calla el PRIMER toque sin nada en curso, y nunca «Necesito ayuda».
  let calla =
    !p.pideAyuda &&
    (await esPrimerToqueSinCurso(db, 'emergencias_viaje', p.actorId, panicoId, enCurso));
  const guardar = () =>
    sinFrenar('NO SE GUARDÓ el caso del viaje; los avisos salen igual', () =>
      db
        .prepare(
          'INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, lat, lng) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
        )
        // La del conductor NUNCA se guarda como la del pasajero.
        .bind(
          panicoId,
          p.operacionId,
          p.actorId,
          p.rol,
          esSuya(lugar) ? lugar.lat : null,
          esSuya(lugar) ? lugar.lng : null,
        )
        .run(),
    );
  let guardado = await guardar();
  // Ya hay un caso con esa clave: o lo guardó otro intento mientras este miraba, o es de hace rato y no se
  // pudo leer antes. Si no consta que es reciente, es un caso nuevo y avisa.
  if (clave && guardado?.meta.changes === 0) {
    const otra = await sinFrenar('el mismo toque', () =>
      toqueConClave(db, 'emergencias_viaje', clave),
    );
    if (!otra || otra.vencido) {
      panicoId = nuevoId();
      calla = false;
      guardado = await guardar();
    }
  }
  if (guardado)
    await sinFrenar('lo que había en curso', () =>
      anotarEnCurso(db, 'emergencias_viaje', panicoId, enCurso, llamada),
    );
  // Ya dijo que necesita ayuda: el caso nace en rojo, sin esperar los 2 minutos ni preguntarle otra vez.
  if (guardado && p.pideAyuda)
    await sinFrenar('«Necesito ayuda» en el caso', () => subirPorAyuda(db, panicoId));
  const caso = guardado ? { panicoId } : {};
  // Otro intento del mismo toque lo guardó mientras este miraba: solo completa lo que no conste.
  const repetido = guardado?.meta.changes === 0;
  const suyo = { id: panicoId, actorId: p.actorId };
  const salieron = repetido && !calla ? await avisosQueSalieron(db, suyo) : new Set<string>();
  if (repetido && (calla || !salieron)) return { numero, ...caso, toques: 1 };
  await enSegundoPlano(
    c,
    // Sin nada en curso: un SMS que lo dice (o ninguno, con la app nueva) y a la lista «por atender». Sin
    // caso guardado no hay lista donde verlo: ese sale completo.
    calla && guardado
      ? avisarToqueSinCurso(c.env, db, panico, llamada)
      : avisarEmergenciaViaje(
          c.env,
          db,
          { ...panico, ...caso },
          p.operacionId,
          guardado ? correrConMarca(db, suyo, salieron ?? undefined) : correrSinMarca,
        ),
  );
  if (guardado && !repetido && esSuya(lugar))
    await anotarHora(db, 'emergencias_viaje', panicoId, horaDeLectura(lugar.edadS));
  return { numero, ...caso, toques: 1 };
}

viajesPasajero.post('/viajes/:id/emergencia', async (c) => {
  const u = exigir(c, 'cliente');
  const id = c.req.param('id');
  if (!(await viajeDelCliente(base(c), u.id, id)))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const d = await leerEmergencia(c);
  return c.json(
    await registrarEmergencia(c, {
      operacionId: id,
      actorId: u.id,
      rol: 'pasajero',
      ubicacion: d,
      llamadaAbierta: d.llamadaAbierta,
    }),
  );
});

/** C-EMERGENCIA-UBICACION-CON-HORA: la lectura fresca que llega después, para la MISMA alerta. */
viajesPasajero.post('/viajes/:id/emergencia/:panico/ubicacion', async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerEmergencia(c);
  return c.json(
    await ubicacionNuevaDePanico(c, {
      tipo: 'viaje',
      id: c.req.param('panico'),
      actorId: u.id,
      operacionId: c.req.param('id'),
      lugar: elegirLugar(d, null, 'pasajero'),
    }),
  );
});

/** C-PANICO-PREGUNTA: la respuesta a «¿Estás bien?» (o el reloj de 2 minutos sin respuesta). */
viajesPasajero.post('/viajes/:id/emergencia/:panico/respuesta', async (c) => {
  const u = exigir(c, 'cliente');
  const id = c.req.param('id');
  if (!(await viajeDelCliente(base(c), u.id, id)))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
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
 * Compartir el viaje (Grab «Share My Ride», DiDi): un enlace largo y secreto que muestra el viaje
 * en vivo a quien lo reciba, sin cuenta. Se guarda solo su huella y deja de servir al terminar.
 */
viajesPasajero.post('/viajes/:id/compartir', async (c) => {
  const u = exigir(c, 'cliente');
  const id = c.req.param('id');
  const f = await viajeDelCliente(base(c), u.id, id);
  if (!f) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (['terminado', 'cancelado', 'sin_conductor', 'no_show'].includes(f.estado))
    throw new ErrorDatos('Este viaje ya terminó.', undefined, 409);
  const codigo = nuevoToken();
  await base(c)
    .prepare('INSERT INTO viajes_compartidos (huella, operacion_id, creado_por) VALUES (?, ?, ?)')
    .bind(await sha256(codigo), id, u.id)
    .run();
  const sitio = (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');
  return c.json({ url: `${sitio}/ride/${codigo}` }, 201);
});

/** Lo que ve quien recibió el enlace: solo mientras el viaje no termine. */
viajesPasajero.get('/publico/viaje/:codigo', async (c) => {
  const codigo = c.req.param('codigo');
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo))
    throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const f = await base(c)
    .prepare(
      `SELECT o.id, v.estado, v.origen_direccion, v.destino_direccion, v.destino_lat, v.destino_lng,
              v.origen_lat, v.origen_lng,
              o.servicio_id, u.nombre AS conductor, d.lat, d.lng, d.ubicacion_en, h.marca, h.modelo, h.color, h.placa,
              (SELECT z.pais FROM zonas z WHERE z.id = o.zona_id) AS pais,
              s.motivo, v.pasajero_nombre, v.pin_recogida, v.pin_requerido, v.metodo_pago, v.pago_movil_parte,
              (SELECT c2.nombre FROM usuarios c2 WHERE c2.id = o.cliente_id) AS quien_pide,
              (SELECT 1 FROM kyc ky WHERE ky.usuario_id = o.conductor_id AND ky.estado = 'aprobado'
                 AND ky.selfie_miniatura IS NOT NULL) AS conductor_foto
         FROM viajes_compartidos s JOIN operaciones o ON o.id = s.operacion_id
         JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN usuarios u ON u.id = o.conductor_id
         LEFT JOIN repartidores d ON d.usuario_id = o.conductor_id
         LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
        WHERE s.huella = ?`,
    )
    .bind(await sha256(codigo))
    .first<Record<string, unknown>>();
  if (!f) throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const estado = String(f.estado);
  // C-ENVIO-TEXTOS: la página dice si es un viaje de Moto, de Carro o un paquete.
  const servicio = String(f.servicio_id ?? 'moto');
  if (['terminado', 'cancelado', 'sin_conductor', 'no_show'].includes(estado))
    return c.json({ viaje: { estado, servicio, pais: f.pais ?? null, terminado: true } });
  return c.json({
    viaje: {
      estado,
      servicio,
      // El número de emergencias que marca la página depende del país del viaje.
      pais: f.pais ?? null,
      terminado: false,
      origen: sinCodigo(String(f.origen_direccion)),
      // C-VIAJE-PARADAS: quien acompaña el viaje ve por dónde para (solo la dirección y si ya se hizo).
      paradas: (await paradasDe(base(c), String(f.id))).map((p) => ({
        direccion: p.direccion,
        hecha: p.estado === 'visitada',
      })),
      destino: sinCodigo(String(f.destino_direccion)),
      conductor: f.conductor ? String(f.conductor).split(' ')[0] : null,
      vehiculo: f.conductor
        ? { marca: f.marca, modelo: f.modelo, color: f.color, placa: f.placa }
        : null,
      ubicacion: f.lat != null && f.lng != null ? { lat: Number(f.lat), lng: Number(f.lng) } : null,
      ubicacionEn: f.ubicacion_en ?? null,
      // C-MAPA-EN-EL-ENLACE: lo que la página necesita para pintar el mapa. La línea por las calles se
      // pide aparte, solo cuando esta marca cambia.
      destinoPunto:
        f.destino_lat != null && f.destino_lng != null
          ? { lat: Number(f.destino_lat), lng: Number(f.destino_lng) }
          : null,
      origenPunto:
        f.origen_lat != null && f.origen_lng != null
          ? { lat: Number(f.origen_lat), lng: Number(f.origen_lng) }
          : null,
      rutaMarca: (await llegadaDelViaje(base(c), String(f.id), estado)).rutaMarca,
      // C-VIAJE-TERCERO: el enlace que le llegó a la persona dice que es para ella, quién lo pidió, su
      // código (hasta que sube), si ya está pagado, la foto del conductor y el botón de seguridad.
      paraTi:
        f.motivo === 'tercero' && f.pasajero_nombre
          ? {
              nombre: primerNombre(String(f.pasajero_nombre)),
              pidio: primerNombre(String(f.quien_pide ?? '')),
              // Desde el 26 dic 2026 nace sin código: null, y la página no lo muestra.
              pin:
                Number(f.pin_requerido) === 1 && ['asignado', 'conductor_llego'].includes(estado)
                  ? String(f.pin_recogida)
                  : null,
              pagado: !llevaEfectivo(
                String(f.metodo_pago),
                f.pago_movil_parte == null ? null : Number(f.pago_movil_parte),
              ),
              conductorFoto: Boolean(f.conductor) && Number(f.conductor_foto) === 1,
            }
          : null,
    },
  });
});

/**
 * C-MAPA-EN-EL-ENLACE (26 dic 2026, Richard) — todos los países. La línea por las calles del tramo en
 * marcha, para quien tiene el enlace. Es la misma que ya se guardó para la hora de llegada: no llama
 * a Google ni escribe nada. Con el viaje terminado, o con un enlace que no existe, no entrega nada.
 */
viajesPasajero.get('/publico/viaje/:codigo/ruta-mapa', async (c) => {
  const codigo = c.req.param('codigo');
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo))
    throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT o.id, v.estado FROM viajes_compartidos s JOIN operaciones o ON o.id = s.operacion_id
         JOIN viajes v ON v.operacion_id = o.id WHERE s.huella = ?`,
    )
    .bind(await sha256(codigo))
    .first<{ id: string; estado: string }>();
  if (!f) throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const fase = faseDeViaje(f.estado);
  const r = fase ? rutaParaPasajero(await leerLlegada(db, `viaje:${f.id}`), fase) : null;
  c.header('Cache-Control', 'private, no-store');
  return c.json({ etapa: r?.etapa ?? null, puntos: r?.puntos ?? null, marca: r?.marca ?? null });
});

/**
 * C-VIAJE-TERCERO: el enlace de la persona (solo ese), si el viaje sigue en marcha. Su botón de
 * emergencia sirve también mientras se busca otro conductor y hasta media hora después de cerrarse.
 */
async function enlaceDeTercero(c: Ctx, paraEmergencia = false) {
  const codigo = c.req.param('codigo') ?? '';
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo))
    throw new ErrorDatos('Este enlace no existe.', undefined, 404);
  const f = await base(c)
    .prepare(
      `SELECT o.id, o.cliente_id, o.conductor_id, v.estado, v.pasajero_nombre,
              v.estado = 'buscando' OR v.terminado_en >= datetime('now', ?2) AS reciente
         FROM viajes_compartidos s JOIN operaciones o ON o.id = s.operacion_id
         JOIN viajes v ON v.operacion_id = o.id
        WHERE s.huella = ?1 AND s.motivo = 'tercero' AND v.pasajero_nombre IS NOT NULL`,
    )
    .bind(await sha256(codigo), paraEmergencia ? await ventanaEnCurso(base(c)) : null)
    .first<{
      id: string;
      cliente_id: string;
      conductor_id: string | null;
      estado: string;
      pasajero_nombre: string;
      reciente: number | null;
    }>();
  const activo = f && ['asignado', 'conductor_llego', 'en_curso'].includes(f.estado);
  if (!f || !(activo || (paraEmergencia && f.reciente)))
    throw new ErrorDatos('Este enlace ya no está activo.', undefined, 404);
  return f;
}

/** C-VIAJE-TERCERO: la foto del conductor (la miniatura verificada) para la persona, sin app. */
viajesPasajero.get('/publico/viaje/:codigo/foto', async (c) => {
  const v = await enlaceDeTercero(c);
  const f = v.conductor_id
    ? await base(c)
        .prepare("SELECT selfie_miniatura FROM kyc WHERE usuario_id = ? AND estado = 'aprobado'")
        .bind(v.conductor_id)
        .first<{ selfie_miniatura: string | null }>()
    : null;
  const obj =
    f?.selfie_miniatura && c.env.BUCKET ? await c.env.BUCKET.get(f.selfie_miniatura) : null;
  if (!obj) throw new ErrorDatos('No hay foto para mostrar.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

/**
 * C-VIAJE-TERCERO: el botón de seguridad del enlace de la persona. Llega al equipo como el de la app
 * (con la ubicación del carro y, si la dio, la suya) y queda a nombre de quien pidió el viaje.
 */
viajesPasajero.post('/publico/viaje/:codigo/emergencia', async (c) => {
  const v = await enlaceDeTercero(c, true);
  const d = await leerEmergencia(c);
  return c.json(
    await registrarEmergencia(c, {
      operacionId: v.id,
      actorId: v.cliente_id,
      rol: 'pasajero',
      quien: `${primerNombre(v.pasajero_nombre)} (viaje para otra persona)`,
      // Esta página pide la posición con `maximumAge` de un minuto: esa es su edad máxima.
      ubicacion: { ...d, edadS: d.edadS ?? 60 },
      llamadaAbierta: d.llamadaAbierta,
    }),
  );
});

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: la lectura fresca que llega después desde el enlace, para el MISMO
 * caso (como `/viajes/:id/emergencia/:panico/ubicacion` de la app): no suma otro toque. Solo el caso de
 * ese viaje, mientras siga abierto, y con el límite por minuto de toda la página.
 */
viajesPasajero.post('/publico/viaje/:codigo/emergencia/:panico/ubicacion', async (c) => {
  const v = await enlaceDeTercero(c, true);
  const d = await leerEmergencia(c);
  return c.json(
    await ubicacionNuevaDePanico(c, {
      tipo: 'viaje',
      id: c.req.param('panico'),
      actorId: v.cliente_id,
      operacionId: v.id,
      lugar: elegirLugar({ ...d, edadS: d.edadS ?? 60 }, null, 'pasajero'),
    }),
  );
});

/** C-PANICO-PREGUNTA: la persona del enlace también contesta «¿Estás bien?». */
viajesPasajero.post('/publico/viaje/:codigo/emergencia/:panico/respuesta', async (c) => {
  const v = await enlaceDeTercero(c, true);
  const d = await leerRespuestaPanico(c);
  return c.json(
    await aunqueSeCorte(
      c,
      responderPanico(
        c.env,
        base(c),
        v.id,
        c.req.param('panico'),
        d.respuesta,
        (t) => enSegundoPlano(c, t),
        d.tocadoEn,
      ),
    ),
  );
});

/**
 * Pieza «viajes» de /datos/salud (M7, conciliación): ningún viaje cerrado hace más de 10 minutos
 * puede seguir con comisión apartada (se cobró o se devolvió), y ninguna deuda puede quedar
 * «cobrada» sin el viaje que la cobró. Si algo queda colgado, se ve en rojo.
 * C-RESERVA-POR-VUELTA: también si lo apartado volvió al saldo de quien SÍ terminó el viaje (ahí la
 * suma da cero y no se notaba). Solo los del último día: el aviso no se queda encendido para siempre.
 */
export async function saludViajes(db: D1Database): Promise<'ok' | 'error'> {
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM (${SQL_VIAJES_COLGADOS})) AS colgadas,
              (SELECT COUNT(*) FROM (${SQL_DEUDAS_SIN_FECHA})) AS huerfanas,
              (SELECT COUNT(*) FROM (${SQL_TARIFAS_SIN_COMISION})) AS sin_comision`,
    )
    .first<{ colgadas: number; huerfanas: number; sin_comision: number }>();
  return Number(f?.colgadas) === 0 && Number(f?.huerfanas) === 0 && Number(f?.sin_comision) === 0
    ? 'ok'
    : 'error';
}

// ---------------------------------------------------------------- M8: calificación

export const esquemaCalificacionViaje = z.object({
  estrellas: z.number().int().min(1).max(5),
  comentario: z.string().trim().max(500).default(''),
});

/** Guarda la calificación de un lado (una sola: repetir responde igual sin cambiarla). */
export async function calificarViaje(
  db: D1Database,
  p: {
    operacionId: string;
    de: 'pasajero' | 'conductor';
    autorId: string;
    estrellas: number;
    comentario: string;
  },
) {
  const v = await db
    .prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
    .bind(p.operacionId)
    .first<{ estado: string }>();
  if (v?.estado !== 'terminado')
    throw new ErrorDatos('Solo se califica un viaje terminado.', undefined, 409);
  await db
    .prepare(
      'INSERT OR IGNORE INTO calificaciones_viaje (operacion_id, de, autor_id, estrellas, comentario) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(p.operacionId, p.de, p.autorId, p.estrellas, p.comentario)
    .run();
}

viajesPasajero.post('/viajes/:id/calificar', async (c) => {
  const u = exigir(c, 'cliente');
  const id = c.req.param('id');
  if (!(await viajeDelCliente(base(c), u.id, id)))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const d = await leerCuerpo(c, esquemaCalificacionViaje);
  await calificarViaje(base(c), { operacionId: id, de: 'pasajero', autorId: u.id, ...d });
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- M9: panel del superadmin

/** Lo que el superadmin vigila de Moto: emergencias abiertas, viajes recientes y tarifas activas. */
/** C-FILTROS-GUARDADOS: los estados de un viaje para el selector Vivos · Cerrados · Todos. */
export const ESTADOS_OPERACION = {
  vivos: ['pago_pendiente', 'buscando', 'asignada', 'en_curso'],
  cerrados: ['terminada', 'cancelada', 'sin_conductor'],
} as const;

viajesPasajero.get('/admin/viajes', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // C-FILTROS-GUARDADOS (15 nov 2026): ciudad, estado y código del viaje. Cada tipo de operación
  // va por su índice (tipo_operacion, creado_en) hacia atrás y se juntan en orden; los filtros de
  // ciudad y estado no eligen índice (`+`), así la consulta para en cuanto junta 50.
  const zona = (c.req.query('zona') ?? '').slice(0, 60);
  const e = c.req.query('estado') ?? 'todos';
  const estados =
    e === 'vivos' ? ESTADOS_OPERACION.vivos : e === 'cerrados' ? ESTADOS_OPERACION.cerrados : null;
  const codigo = (c.req.query('q') ?? '').trim().replace(/^#/, '').toLowerCase();
  const porCodigo = /^[0-9a-z_-]{3,100}$/.test(codigo) ? rangoPrefijo(codigo) : null;
  const filtros: string[] = [];
  const valores: unknown[] = [];
  // C-PERMISOS-FINOS: solo los viajes de la zona de trabajo y servicios de quien mira.
  const alc = filtroAlcance(accesoDe(c), {
    zona: '+o.zona_id',
    servicio: servicioOperacionSql('o.servicio_id'),
  });
  if (alc.sql) {
    filtros.push(alc.sql.replace(/^ AND /, ''));
    valores.push(...alc.valores);
  }
  if (porCodigo) {
    filtros.push('o.id >= ? AND o.id < ?');
    valores.push(...porCodigo);
  } else {
    if (zona) {
      filtros.push('+o.zona_id = ?');
      valores.push(zona);
    }
    if (estados) {
      filtros.push(`+o.estado_general IN (${estados.map(() => '?').join(', ')})`);
      valores.push(...estados);
    }
  }
  const unaParte = (tipo: string) =>
    db
      .prepare(
        `SELECT o.id, o.servicio_id, o.zona_id, o.creado_en, o.estado_general, v.estado, v.origen_direccion,
                v.destino_direccion, v.metodo_pago, v.total_final_centavos, q.total, q.moneda,
                p.nombre AS pasajero, d.nombre AS conductor, z.nombre AS ciudad,
                COALESCE(v.saldo_divoox, 0) AS saldo_divoox, v.pago_movil_parte,
                (SELECT rg.monto FROM usos_cupon_divoox rg WHERE rg.operacion_id = o.id AND rg.estado <> 'liberado') AS regalo_monto,
                -- C-PROMO-CONDUCTOR-FUNDADOR: lo que invitó el conductor (el panel lo ve aparte).
                (SELECT fv.cubre FROM fundador_viajes fv WHERE fv.operacion_id = o.id AND fv.estado <> 'liberado') AS invitada
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
           LEFT JOIN usuarios p ON p.id = o.cliente_id
           LEFT JOIN usuarios d ON d.id = o.conductor_id
           LEFT JOIN zonas z ON z.id = o.zona_id
          WHERE ${porCodigo ? '+o.tipo_operacion' : 'o.tipo_operacion'} = ?${filtros.length ? ` AND ${filtros.join(' AND ')}` : ''}
          ORDER BY ${porCodigo ? '+o.creado_en' : 'o.creado_en'} DESC LIMIT 50`,
      )
      .bind(tipo, ...valores)
      .all<Record<string, unknown>>();
  const vivo = new Set<string>(ESTADOS_OPERACION.vivos);
  // C-MONITOREO-SERVICIOS: la pantalla de emergencias y tarifas pide `lista=0` (la lista de viajes
  // vive en «Pedidos en curso», paginada por clave); así no se leen viajes que nadie mira.
  const conLista = c.req.query('lista') !== '0';
  const vacia = Promise.resolve({ results: [] as Record<string, unknown>[] });
  const [emergencias, pasajeros, paquetes, tarifas] = await Promise.all([
    conRespaldo(
      'los casos abiertos',
      // C-PANICO-PREGUNTA: cada emergencia como un caso (su respuesta, los toques, si subió a rojo,
      // el conductor en vivo y el recorrido del viaje para el mapa), en la misma lectura de antes.
      // C-CELULAR-VERIFICADO: telefonoVerificado y correoConfirmado (1/0) en la misma lectura.
      SQL_CASOS_PANICO.replace(
        'u.nombre, u.correo, u.telefono,',
        `u.nombre, u.correo, u.telefono, ${marcasVerificadoSql('u', 'telefonoVerificado', 'correoConfirmado')},`,
      ) +
        `${alc.sql ? ` AND e.operacion_id IN (SELECT o.id FROM operaciones o WHERE 1 = 1${alc.sql})` : ''}
          ORDER BY e.creado_en DESC LIMIT 50`,
      (sql) =>
        db
          .prepare(sql)
          .bind(...alc.valores)
          .all<Record<string, unknown>>(),
    ),
    conLista ? unaParte('viaje_pasajero') : vacia,
    conLista ? unaParte('envio_paquete') : vacia,
    db
      .prepare(
        `SELECT t.*, z.nombre AS zona_nombre FROM tarifas_viaje t JOIN zonas z ON z.id = t.zona_id
          WHERE t.activa = 1 ORDER BY t.servicio_id, z.nombre`,
      )
      .all<FilaTarifa & { zona_nombre: string }>(),
  ]);
  // Los vivos primero; dentro de cada parte, el más reciente primero.
  const viajes = [...pasajeros.results, ...paquetes.results]
    .sort(
      (a, b) =>
        Number(vivo.has(String(b.estado_general))) - Number(vivo.has(String(a.estado_general))) ||
        String(b.creado_en).localeCompare(String(a.creado_en)),
    )
    .slice(0, 50)
    // C-SALDO-CLIENTE: lo que cubrió el Saldo Divoox y lo que se paga en mano, con la misma cuenta de
    // las apps (pagaEnMano); con tarjeta no hay nada en mano.
    .map((f) => {
      const total = f.total_final_centavos ?? f.total;
      return {
        ...f,
        saldoDivoox: Number(f.saldo_divoox ?? 0),
        regaloDivoox: Number(f.regalo_monto ?? 0),
        invitadaFundador: Number(f.invitada ?? 0),
        enMano:
          total == null || f.metodo_pago === 'tarjeta'
            ? null
            : pagaEnMano(
                Number(total),
                { monto: Number(f.regalo_monto ?? 0) + Number(f.invitada ?? 0) },
                Number(f.saldo_divoox ?? 0),
              ),
      };
    });
  // C-PERMISOS-FINOS: el punto donde estaba quien pidió ayuda es la «ubicación en vivo» del viaje
  // para el equipo: solo con `viajes.ubicacion_en_vivo` (la tiene la plantilla «Emergencias»).
  const conUbicacion = tienePermiso(c, 'viajes.ubicacion_en_vivo');
  return c.json({
    emergencias: conUbicacion
      ? emergencias.results
      : emergencias.results.map((e) => ({
          ...e,
          lat: null,
          lng: null,
          ubicacion_en: null,
          conductor_lat: null,
          conductor_lng: null,
        })),
    viajes,
    tarifas: tarifas.results.map((f) => ({ ...tarifaPublica(f), zonaNombre: f.zona_nombre })),
  });
});

/**
 * C-PANICO-PREGUNTA: el cierre con opciones (en vez de la casilla vacía). Un panel viejo que solo
 * manda la nota cierra como «Otro», con su nota.
 */
export const cuerpoCierrePanico = z.object({
  cierre: z.string().max(30).optional(),
  nota: z.string().trim().max(500).optional(),
});

viajesPasajero.post('/admin/viajes/emergencias/:id/atender', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, cuerpoCierrePanico);
  await cerrarPanico(base(c), c.req.param('id'), admin.id, d.cierre ?? 'otro', d.nota);
  return c.json({ ok: true });
});

/** C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: «Tomar el caso» calla la sirena para todos; no lo cierra. */
viajesPasajero.post('/admin/viajes/emergencias/:id/tomar', async (c) => {
  const admin = exigir(c, 'admin');
  await tomarCaso(base(c), 'emergencias_viaje', c.req.param('id'), admin.id);
  return c.json({ ok: true });
});

/** C-PANICO-PREGUNTA: el chat del caso (la conversación oficial de quien tocó el botón). */
viajesPasajero.get('/admin/viajes/emergencias/:id/chat', async (c) => {
  exigir(c, 'admin');
  return c.json(await chatPanico(base(c), c.req.param('id')));
});

export const cuerpoMensajePanico = z.object({
  texto: z.string().trim().min(1, { error: 'Escribe el mensaje.' }).max(1000),
});

viajesPasajero.post('/admin/viajes/emergencias/:id/chat', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, cuerpoMensajePanico);
  return c.json(
    await escribirPanico(c.env, base(c), c.req.param('id'), d.texto, admin.id, 'panico'),
  );
});
