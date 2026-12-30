import { RUTA_MARCO_MAPA } from '@tumbite/compartido/src/marcoMapa';
import { vigenciaPortada } from './vigenciaPortada';
import { bonoClientesPublico } from './promocionesPanel';
import { CUENTA_EN_OTRA_BASE, MENSAJE_CUENTA_EN_OTRA_BASE } from './dineroDeLaCuenta';
import { CODIGO_BASE_OCUPADA, MENSAJE_BASE_OCUPADA, esBaseOcupada } from './baseOcupada';
import { bienvenidasAbiertas } from './bienvenidaZona';
import { creditoConductor } from './rutas/creditoConductor';
import { saludEspera } from './lugarEspera';
import { lugarCuenta } from './rutas/lugarCuenta';
import { ciudadesCatalogoRutas } from './rutas/ciudadesCatalogo';
import { saludTabuladorVigia } from './semillaTabuladorVigia';
import { disparadoresPresentes } from './canarioLecturas';
import { presupuestoVueltaPruebas, saludVueltasPruebas } from './vueltaPruebas';
import { CARPETA_PAGINAS, DOMINIO_PRINCIPAL, esDominioViejo, redireccionDominio } from './dominio';
import { armarTrozos, RUTA_TROZOS, tieneTrozos } from './trozosPagina';
import { rewardsSombra } from './rewards/rutas';
import { puntosAdmin } from './rutas/puntos';
import { guardarError, guardarResumenSaturaciones, saludErrores } from './errores';
import { contarSaturacion, escudoLecturas, reintentarEnSegundos } from './escudoBase';
import { saludBandeja } from './internacional/bandeja';
import { finanzasAdmin } from './finanzas/rutasAdmin';
import { comidaQuienPaga } from './finanzas/comidaQuienPaga';
import { controlDual } from './finanzas/controlDual';
import { flexRecargasLocalesAdmin } from './flex/recargasLocales';
import { flexAltaAdmin } from './flex/altaEmpresa';
import { saludBilleteras } from './finanzas/reloj';
import { estadoFiltroPruebas } from './destinosDePruebas';
import {
  blindarStripeEnPruebas,
  entornoDe,
  marcarSitioDePruebas,
  problemasDeEntorno,
} from './entorno';
import { saludRetiros } from './retiros';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { origenDeDivision, VIDEOS_PUBLICADOS, videosVigentes } from '@tumbite/compartido';
import {
  CORREOS_SOPORTE,
  LINEAS_CON_JEFE_ACTIVAS,
  MARCA,
  destinoEnDivision,
  direccionNueva,
  direccionRetirada,
  enlaceCortoDocs,
  enIdiomaDireccion,
  panelNuevo,
} from '@tumbite/compartido';
import {
  asociacionAndroid,
  asociacionApple,
  cargaDeEnlace,
  esRutaRestringida,
  redireccionPanelGerente,
} from '@tumbite/compartido';
import { conAbrirEnApp } from './abrirEnApp';
import { conMedicion, rutasMedicionMeta } from './medicionMeta';
import { type Env, revisarEnv } from './env';
import { usarStripeLocal } from './stripe';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';
import {
  cabecerasSeguridad,
  frenoLlaveVencida,
  limiteFotosComercio,
  limiteIntentos,
  limiteIntentosPorCuenta,
  limiteIntentosPersistente,
  RUTAS_CON_ENLACE_SECRETO,
  PAGINAS_CON_CODIGO_EN_LA_CONSULTA,
} from './seguridad';
import { type Ctx, SESION_TERMINADA, type Variables, cargarSesion } from './sesion';
import { olvidarConductor } from './memoriaCorta';
import { esDeAdentro, responderArranque } from './arranqueConductor';
import { ErrorDatos } from './validar';
import {
  asegurarEsquema,
  columnasFaltantes,
  entornoDeServicios,
  ultimoErrorEsquema,
} from './esquema';
import { cuentas } from './rutas/cuentas';
import { repararCuentasDePaisUnaVez } from './reparacionPais';
import { catalogo } from './rutas/catalogo';
import { dinero } from './rutas/dinero';
import { pedidos } from './rutas/pedidos';
import { TAREAS_RELOJ, operacion, traeSecretoReloj } from './rutas/operacion';
import { regalos } from './rutas/regalos';
import { altaEquipo } from './rutas/altaEquipo';
import { ciudadPiloto } from './rutas/ciudadPiloto';
import { zonas } from './rutas/zonas';
import { espera } from './rutas/espera';
import { flota } from './rutas/flota';
import { cancelaciones } from './rutas/cancelaciones';
import { ciudadesWeb } from './rutas/ciudadesWeb';
import { equipo, permisosInternos } from './rutas/equipo';
import { piloto } from './rutas/piloto';
import { cuentaPrueba } from './rutas/cuentaPrueba';
import { informes } from './rutas/informes';
import { tableroPanel } from './rutas/tableroPanel';
import { enVivo } from './rutas/enVivo';
import { operacionCiudad } from './rutas/operacionCiudad';
import { pruebaTimbreRutas } from './rutas/pruebaTimbre';
import { timbreBienvenidaRutas } from './rutas/timbreBienvenida';
import { cuentasTrabadasRutas } from './rutas/cuentasTrabadas';
import { reservasColgadasRutas } from './rutas/reservasColgadas';
import { saludReservasColgadas } from './reservasColgadas';
import { causasDeSalud } from './saludCausas';
import { rutasCampana } from './campana';
import { turnos } from './rutas/turnos';
import { grupos } from './rutas/grupos';
import { pedidoCompartido } from './rutas/pedidoCompartido';
import { seguridadRepartidor } from './rutas/seguridadRepartidor';
import { emergenciasConductor } from './rutas/emergenciasConductor';
import { apiPos } from './rutas/apiPos';
import { gerente } from './rutas/gerente';
import { tickets } from './rutas/tickets';
import { erroresApp } from './rutas/erroresApp';
import { tiemposOfertaRutas } from './rutas/tiemposOferta';
import { referidos } from './referidos';
import { lineas } from './rutas/lineas';
import { gerentesZona } from './rutas/gerentesZona';
import { postulacionesGerente } from './rutas/postulacionesGerente';
import { franquicias } from './rutas/franquicias';
import { superadmin } from './rutas/superadmin';
import { equipoInterno } from './rutas/equipoInterno';
import { segundoFactor } from './segundoFactor';
import { buscadorInterno } from './rutas/buscadorInterno';
import { fichaViajeRutas } from './rutas/fichaViaje';
import { rastreoVivoRutas } from './rutas/rastreoVivo';
import { preferenciasInternas } from './rutas/preferenciasInternas';
import { vozViaje } from './rutas/vozViaje';
import { kyc } from './rutas/kyc';
import { cambioFoto } from './rutas/cambioFoto';
import { CAPTURA_INTERNA, fotos, media } from './rutas/fotos';
import { diagnostico } from './rutas/diagnostico';
import { ciudadPruebas } from './rutas/ciudadPruebas';
import { fijarAppCiudad } from './ciudadJuego';
import { olvidarCatalogos, saludServicios, saludTarifas, servicios } from './rutas/servicios';
import { olvidarLecturasComunes } from './agrupador';
import { preguntaCortaRutas, responderPreguntaCorta } from './preguntaCorta';
import { smsRespaldoRutas } from './smsRespaldoViaje';
import { avisameServicio } from './rutas/avisameServicio';
import { ambulancias } from './rutas/ambulancias';
import { camiones } from './camiones/rutas';
import { docsBusquedas } from './rutas/docsBusquedas';
import { conductorPapeles } from './rutas/conductorPapeles';
import { corregirNombreRutas } from './rutas/corregirNombre';
import { activacion } from './rutas/activacion';
import { negocioKyc } from './rutas/negocioKyc';
import { perfilTienda } from './rutas/perfilTienda';
import { socios } from './rutas/socios';
import { catalogoFoto } from './rutas/catalogoFoto';
import { verificacionConductor } from './rutas/verificacionConductor';
import { detalleVerificacionIa, saludVerificacionIa } from './verificacionIa';
import { serviciosConectados } from './rutas/serviciosConectados';
import { tasasReferencia } from './rutas/tasasReferencia';
import { buscar } from './rutas/buscar';
import { demanda } from './rutas/demanda';
import { avisos } from './rutas/avisos';
import { marketing } from './rutas/marketing';
import { avisosGenerales as rutasAvisosGenerales } from './rutas/avisosGenerales';
import { saludAvisosGenerales } from './avisosGenerales';
import { contratos } from './rutas/contratos';
import {
  estadoPublicoRutas,
  responderEstadoPublico,
  responderResumenEstado,
} from './rutas/estadoPublico';
import { conEstadoInicial, esPaginaEstado } from './estadoPublico';
import { repartidorGrandes } from './rutas/repartidorGrandes';
import { perfilConductor } from './rutas/perfilConductor';
import { interno, saludTiempoReal } from './rutas/interno';
import { mudanza } from './rutas/mudanza';
import {
  edadInstanciaMs,
  relojEnPausa,
  saludReloj,
  saludRelojHorarias,
  tareasHorariasAtrasadas,
} from './reloj';
import { alertarCanario } from './canario';
import { saludCapacidad } from './medidorBases';
import { contadorDesconexiones } from './historialConexion';
import { anotarCorteDeVersion } from './conexionIntentos';
import { contadorRecargas } from './recargasPagoMovil';
import { versionMinimaApp } from './versionApp';
import { compuertaInstaladorViejo } from './instaladorViejo';
import { saludDisputas } from './disputas';
import { internacional } from './rutas/internacional';
import { favoritos } from './rutas/favoritos';
import { flex } from './flex';
import { flexComprador } from './flexComprador';
import { cupones } from './rutas/cupones';
import { regalosDivoox } from './rutas/regalosDivoox';
import { cuponesComida } from './rutas/cuponesComida';
import { saldoConductores } from './rutas/saldoConductores';
import { saldoFiado } from './rutas/saldoFiado';
import { regaloTodas } from './rutas/regaloTodas';
import { cuposCampanaRutas } from './rutas/cuposCampana';
import { robotIdentidadRutas } from './rutas/robotIdentidad';
import { fotoAlConectarRutas } from './rutas/fotoAlConectar';
import { saldoClientes } from './rutas/saldoClientes';
import { fundador } from './rutas/fundador';
import { programaReferidos } from './rutas/programaReferidos';
import { socioFlota } from './rutas/socioFlota';
import { agentes } from './rutas/agentes';
import { permisosGerenteRutas } from './rutas/permisosGerente';
import { panicoGerente } from './rutas/panicoGerente';
import { ponerAppPuente, puenteKycZona } from './rutas/puenteKycZona';
import { retirosPagoMovil } from './rutas/retirosPagoMovil';
import { saludRetirosPagoMovil } from './retirosPagoMovilSalud';
import { saludAgentes } from './agentes';
import { saludRegalos } from './regalosDivoox';
import { detalleSaldoClientes, saludSaldoClientes } from './saldoCliente';
import { camila } from './rutas/camila';
import { camilaFallos } from './rutas/camilaFallos';
import { auditorRutas } from './rutas/auditor';
import { casosSoporte } from './rutas/casosSoporte';
import { saludCamila } from './camila/salud';
import { saludEsperaPuntos } from './esperaPuntos';
import { oneRutas, usarRaizOne } from './one/rutas';
import { saludOne } from './one/gasto';
import { saludCorreoEntrante } from './camila/correoEntrante';
import { direcciones } from './rutas/direcciones';
import { fotoPuerta } from './rutas/fotoPuerta';
import { videosAyuda } from './rutas/videosAyuda';
import { restauranteMas } from './rutas/restauranteMas';
import { anuncios } from './rutas/anuncios';
import { banners } from './rutas/banners';
import { tutoriales } from './rutas/tutoriales';
import { saludBanners } from './banners';
import { promociones } from './rutas/promociones';
import { modoDestino } from './modoDestino';
import { plus } from './plus';
import { tarjetasRegalo } from './tarjetasRegalo';
import { stripeAvisos } from './rutas/stripeAvisos';
import { saludConnect } from './connectPaises';
import { saludLibro } from './internacional/libro';
import { viajes } from './rutas/viajes';
import { saludViajes, viajesPasajero } from './rutas/viajesPasajero';
import { preciosZona } from './precioZona';
import { cancelacionesAdmin } from './rutas/cancelacionesAdmin';
import { tarifasEspeciales } from './tarifasEspeciales';
import { tabuladorZona } from './tabuladorZona';
import { listaPrecios } from './listaPrecios';
import { tabuladorSectores } from './tabuladorSectores';
import { gerenteContacto } from './gerenteContacto';
import { grupoZona } from './grupoZona';
import { metodosPagoZona } from './metodosPagoZona';
import { encuestasPrecios } from './encuestasPrecios';
import { lugaresPropios } from './lugaresPropios';
import { medicionesLugares } from './medicionesLugares';
import { viajesProgramados } from './rutas/viajesProgramados';
import { viajesFijos } from './rutas/viajesFijos';
import { viajeDirecto } from './rutas/viajeDirecto';
import { chatViaje } from './rutas/chatViaje';
import { moderacion } from './rutas/moderacion';
import { ayudaInterna } from './rutas/ayudaInterna';
import { paradasViaje } from './rutas/paradasViaje';
import { destinoViaje } from './rutas/destinoViaje';
import { llamadaViaje } from './rutas/llamadaViaje';
import { agenteOfertaRutas } from './rutas/agenteOferta';
import { llamadaApp } from './rutas/llamadaApp';
import { recogidaViaje } from './rutas/recogidaViaje';
import { pinConSalida } from './rutas/pinConSalida';
import { viajeSinPin } from './rutas/viajeSinPin';
import { pinMataMapa } from './rutas/pinMataMapa';
import { dinamicaViaje } from './rutas/dinamicaViaje';
import { comidaCiudad } from './rutas/comidaCiudad';
import { pruebasComidaVe } from './rutas/pruebasComidaVe';
import { saludComidaPaises } from './internacional/tarifas';
import { saludComisionComercios } from './saludComisionComercios';
import { saludPagoComida } from './internacional/pagoComida';
import { pagoComidaRutas } from './rutas/pagoComida';
import { reciboViaje } from './rutas/reciboViaje';
import { viajesHistorial } from './rutas/viajesHistorial';
import { seguridadViaje } from './rutas/seguridadViaje';
import { ajustesViaje } from './rutas/ajustesViaje';
import { versionesApp } from './rutas/versionesApp';
import { anunciosInternosRutas } from './rutas/anunciosInternos';
import { pausaEstadosRutas } from './rutas/pausaEstados';
import { ofertaSegundosRutas } from './rutas/ofertaSegundos';
import { emergenciaEnCursoMinRutas } from './rutas/emergenciaEnCursoMin';
import { ofertaRadioRutas } from './rutas/ofertaRadio';
import { cercaRutas } from './rutas/cerca';
import { lugares } from './rutas/lugares';
import { agua } from './rutas/agua';
import { tiendas } from './rutas/tiendas';
import { tiendasPeso } from './rutas/tiendasPeso';
import { saludExclusividad } from './operaciones';
import { olvidarQuienesPuedenTrabajar } from './puedeTrabajar';
import {
  PIEZAS_DE_OPERACION,
  esperanAlConductor,
  saludAprobadosNoElegibles,
} from './aprobadosNoElegibles';
import { saludPanicoDestino } from './panicoZona';
import {
  DOMINIO_CORREO,
  correoConfigurado,
  dominioCorreo,
  errorCorreoVigente,
  saludCorreo,
} from './correo';
import { detalleAviso, ultimoErrorAviso, ultimoErrorGuardarAviso } from './notificaciones';
import { FALLOS_HORA_ROJO, fallosAvisos24h } from './avisosFallos';
// C-AVISOS-WEB (13 nov 2026): avisos de las apps instaladas desde el navegador.
import { rutasAvisosWeb, saludAvisosWeb } from './avisosWeb';
// C-TASA-BCV-AUTO (14 nov 2026): canario de la tasa oficial automática de Venezuela.
import { saludTasaBcv } from './rutas/tasasReferencia';
import { smsConfigurado, ultimoErrorSms } from './sms';
import { saludSmsMasivo } from './smsMasivo';
import { saludCodigo, saludCupoCodigos } from './telefonoVuelta';
import { saludPagoWhatsapp } from './whatsapp';
import { whatsappAviso } from './rutas/whatsappAviso';
import { bolivarConnectAviso } from './rutas/bolivarConnectAviso';
import { saludWhatsappFalta } from './whatsappFalta';
import { saludWhatsappEntrante } from './whatsappEntrante';
import { whatsappFaltaRutas } from './rutas/whatsappFalta';
import { avisosWhatsappRutas } from './rutas/avisosWhatsapp';
import { rastroRutas } from './rutas/rastro';
import { comunicacionesRutas } from './rutas/comunicaciones';
import { gastosRutas } from './rutas/gastos';
import { campanaRutas } from './rutas/campana';
import { clientesNuevosRutas } from './rutas/clientesNuevos';
import { medidorRutas } from './rutas/medidor';
import { verificarCelularAdmin } from './rutas/verificarCelularAdmin';
import { historialDineroRutas } from './rutas/historialDinero';
import { rezagadosRutas } from './rutas/rezagados';
import { saludDinero } from './conciliacion';
import { excepcionesConciliacion } from './rutas/excepcionesConciliacion';
import { respaldo } from './respaldo';
import {
  type CopiaHecha,
  almacenDeCopias,
  estadoCopia,
  falloRecienteDeCopia,
  ultimaCopiaCompleta,
} from './copiaBase';
import { saludDeCeldas } from './saludCeldas';
import { VERSION_SERVIDOR } from './version';
import { saludTransiciones } from './esquemaPedidos';
import { saludCobros } from './liquidaciones';
import { saludAutorizaciones } from './autorizacionVencida';
import { saludRutas } from './rutaPorCalles';
import { saludLlegada } from './llegadaEstimada';
import { saludTrazo } from './rutaMapaConductor';
import { type SaludBuscador, detalleBuscador, saludBuscador } from './cuotaBuscador';

import { candadoVistaPrevia, esCargaDeVistaPrevia } from './vistaPrevia';
import { consultaSinLugarBloqueado, geobloqueo, geobloqueoRutas } from './geobloqueo';

export const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// C-VISTA-PREVIA-RAMA: una vista previa por rama solo atiende con SU base aparte (nunca producción
// ni el sitio de pruebas compartido). Va primero: antes de cualquier lectura o escritura.
// C-SEMAFORO-TAREA-NUEVA: la edad de la instancia cuenta desde su primera petición (dentro de una
// petición la hora es real; al cargar el código, no).
app.use('*', async (_c, next) => {
  edadInstanciaMs();
  await next();
});
app.use('*', candadoVistaPrevia);

// C-DOMINIO-DIVOOX: las páginas viven en divoox.com; la API sigue respondiendo en los dos.
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  const destino = redireccionDominio(url, c.req.method);
  if (destino) return c.redirect(destino, 301);
  // C-DOMINIO-DIVISIONES: el panel de Flex es un sitio aparte; si flex.divoox.com llega a este sitio,
  // cada página va a la misma dirección en divoox.com (302).
  const enDivision = destinoEnDivision(url, c.req.method);
  if (enDivision) return c.redirect(enDivision, 302);
  await next();
  // C-TUMBITE-REDIRIGE: lo que sigue respondiendo en tumbite.com (la API, los avisos, la
  // verificación) no entra en Google: solo divoox.com se indexa.
  if (esDominioViejo(url.hostname)) {
    try {
      c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    } catch {
      // Respuesta con cabeceras fijas (un 101 o una copia inmutable): se rehace con la marca.
      c.res = new Response(c.res.body, c.res);
      c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
  }
});
app.use('*', cabecerasSeguridad);
// C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe): desde Cuba, Irán, Corea del Norte, Siria, Crimea,
// Donetsk y Luhansk, Divoox no se usa ni se paga: la web responde «no disponible en tu región» y la API
// 451. Va antes de todo lo demás (registro, entrar, pedidos, viajes, pagos). Ver geobloqueo.ts.
app.use('*', geobloqueo);
// C-LUGARES-SANCIONADOS (27 dic 2026): ningún punto ni dirección de esos lugares entra por la consulta.
app.use('/datos/*', consultaSinLugarBloqueado);
// C-AVISOS-WEB: el trabajo que no hace falta para responder (los avisos web) va con waitUntil.
app.use('/datos/*', async (c, next) => {
  let ctx: { waitUntil: (p: Promise<unknown>) => void } | null;
  try {
    ctx = c.executionCtx;
  } catch {
    ctx = null; // en las pruebas no hay contexto de ejecución
  }
  if (!ctx) return next();
  const ejecucion = ctx;
  c.env = { ...c.env, ESPERAR_DESPUES: (p) => ejecucion.waitUntil(p) };
  // C-COBRO-SEGUNDO-PLANO (26 nov 2026): si el cliente se va (recarga la pantalla, pierde la señal),
  // Cloudflare cancela la petición y solo deja seguir lo que está bajo waitUntil. Una entrega, un viaje
  // o una cancelación que ya empezó a mover dinero (captura, reembolso, transferencia) no puede
  // quedar a medias por eso: la petición entera se registra con waitUntil y termina igual.
  const trabajo = next();
  ejecucion.waitUntil(trabajo.catch(() => undefined));
  await trabajo;
  // C-ESCUDO-BASE: las saturaciones contadas en memoria salen en UNA fila por minuto, con la base fría.
  if (c.env.DB) ejecucion.waitUntil(guardarResumenSaturaciones(c.env.DB).catch(() => undefined));
});
// C-PRESUPUESTO-VUELTA-PRUEBAS: las pruebas automáticas contra el sitio de pruebas tienen tope
// de filas por vuelta y por día; en producción no hace nada.
app.use('/datos/*', presupuestoVueltaPruebas);
// C-PENDIENTES-SOLO-NUEVOS: después de cualquier decisión del equipo (aprobar, rechazar, cargar), la
// lista de «ya pueden trabajar» se recalcula en la próxima mirada, sin esperar sus 20 s de memoria.
// C-PREGUNTA-CORTA: igual con la lista de servicios que se muestra (un minuto de memoria).
app.use('/datos/admin/*', async (c, next) => {
  await next();
  if (c.req.method !== 'GET') {
    olvidarQuienesPuedenTrabajar();
    olvidarCatalogos();
    olvidarLecturasComunes();
  }
});
// C-PRUEBAS-SIN-INDEXAR: nada del sitio de pruebas sale en los buscadores (duplicaría divoox.com).
app.use('*', async (c, next) => {
  await next();
  if (entornoDe(c.req.url) === 'pruebas') c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
});
// C-ENTORNOS-SEPARADOS: el sitio de pruebas nunca usa una llave real de Stripe.
app.use('*', async (c, next) => {
  const host = new URL(c.req.url).host;
  blindarStripeEnPruebas(host, c.env);
  // C-GUIONES-SIN-CODIGO-REAL: las cuentas del recorrido no reciben códigos de verdad en pruebas.
  marcarSitioDePruebas(host, c.env);
  await next();
});
// Stripe simulado solo en la computadora del programador (ver stripe.ts). En producción no existe.
app.use('*', async (c, next) => {
  usarStripeLocal((c.env as unknown as Record<string, unknown>).STRIPE_API_URL);
  await next();
});
// Una sola dirección oficial: www.tumbite.com manda a tumbite.com (Google no ve dos copias).
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname.startsWith('www.')) {
    url.hostname = url.hostname.slice(4);
    return c.redirect(url.toString(), 301);
  }
  await next();
});
// El inglés es el idioma principal y todas las direcciones van en inglés (regla de Richard,
// 13 oct 2026). Lo viejo que ya circuló sigue funcionando con 301, con sus parámetros:
// «/privacidad» (que era la página en español) → «/es/privacy»; «/en/terminos» → «/terms».
// Candado C-INGLES-PRINCIPAL.
app.use('*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
  const url = new URL(c.req.url);
  const ruta = url.pathname;
  // El panel también va en inglés: «/panel/pedidos» → «/panel/orders».
  const panel = panelNuevo(ruta);
  if (panel) return c.redirect(`${panel}${url.search}`, 301);
  // Las pantallas de la app web del cliente también pasaron a inglés.
  const partesApp = ruta.split('/');
  const pantallaNueva = new Map([
    ['pedido', 'order'],
    ['restaurante', 'restaurant'],
    ['carrito', 'cart'],
    ['cuenta', 'account'],
  ]).get(partesApp[2] ?? '');
  if (partesApp[1] === 'app' && pantallaNueva) {
    const resto = partesApp.slice(3).join('/');
    return c.redirect(`/app/${pantallaNueva}${resto ? `/${resto}` : ''}${url.search}`, 301);
  }
  // C-UN-SOLO-NOMBRE: el panel del Gerente de Zona dejó /agent: /agent → /manager, /es/agent → /es/gerente.
  const panelGerente = redireccionPanelGerente(ruta);
  if (panelGerente) return c.redirect(`${panelGerente}${url.search}`, 301);
  // La app web del repartidor se llama /driver (antes /repartidor).
  if (ruta === '/repartidor' || ruta.startsWith('/repartidor/'))
    return c.redirect(`/driver${ruta.slice(11)}${url.search}`, 301);
  // C-ENLACE-MI-EQUIPO: el enlace en español a «Mi equipo» del Gerente de Zona es el mismo de Driver.
  if (ruta === '/es/driver/equipo' || ruta === '/es/driver/team')
    return c.redirect(`${ruta.slice(3)}${url.search}`, 301);
  // C-REZAGADOS: la dirección corta de los SMS de registro (cada letra cuenta dentro de los 160).
  if (ruta === '/go') return c.redirect('/driver', 302);
  if (/^\/(datos|media|panel|app|driver|restaurant|t)(\/|$)/.test(ruta)) return next();
  // C-GUIA-GERENTE: el enlace corto del manual del Gerente de Zona (divoox.com/docs/gerente-de-zona).
  const corto = enlaceCortoDocs(ruta);
  if (corto) return c.redirect(`${corto}${url.search}`, 302);
  // C-SIN-FRANQUICIAS: lo público de franquicias se retiró; va a Gerente de Zona en su mismo idioma.
  {
    const es = ruta === '/es' || ruta.startsWith('/es/');
    const en = ruta === '/en' || ruta.startsWith('/en/');
    // Conserva los enlaces antiguos sin volver a ofrecer una promoción vencida.
    const pieza = /^(?:\/(?:es|en))?\/docs\/marketing\/([a-z0-9-]+)\/?$/.exec(ruta);
    if (
      pieza &&
      VIDEOS_PUBLICADOS.some((v) => v.id === pieza[1]) &&
      !videosVigentes().some((v) => v.id === pieza[1])
    )
      return c.redirect((es ? '/es' : '') + '/docs/marketing' + url.search, 302);
    const sector = /^(?:\/(?:es|en))?\/(merchants|drivers)\/?$/.exec(ruta);
    if (sector)
      return c.redirect(
        `${es ? '/es' : '/'}${url.search}#${sector[1] === 'drivers' ? 'drivers' : 'restaurants'}`,
        301,
      );
    // C-SEO-COBERTURA: solo alias históricos comprobados, nunca una redirección global de 404.
    const base = es || en ? ruta.slice(3) || '/' : ruta;
    const alias = base.replace(/\/+$/, '');
    const retirada =
      (alias === '/index.php' && '/') ||
      (alias === '/docs/restaurants/presentations' && '/docs/courses/presentations') ||
      (!LINEAS_CON_JEFE_ACTIVAS &&
        /^\/docs\/drivers\/(register-your-line|your-line)$/.test(alias) &&
        '/register-line') ||
      direccionRetirada(base);
    if (retirada)
      return c.redirect(enIdiomaDireccion(retirada, es ? 'es' : 'en') + url.search, 301);
  }
  let destino: string | null = null;
  if (ruta === '/en' || ruta.startsWith('/en/')) {
    const resto = ruta.slice(3) || '/';
    destino = direccionNueva(resto) ?? resto;
  } else {
    const espanol = ruta === '/es' || ruta.startsWith('/es/');
    const base = espanol ? ruta.slice(3) || '/' : ruta;
    const nueva = direccionNueva(base);
    if (nueva) destino = enIdiomaDireccion(nueva, 'es');
  }
  if (!destino) return next();
  return c.redirect(`${destino}${url.search}`, 301);
});
// Las apps nativas no mandan «Origin». Esto solo abre la puerta a la vista web de las apps en la
// computadora del programador. Nunca se abre a sitios ajenos.
// C-DOMINIO-DIVISIONES (22 dic 2026): y al sitio aparte del panel de empresas de Divoox Flex
// (flex.divoox.com), solo si su variable FLEX_SITIO_URL está puesta y es un subdominio conocido.
app.use(
  '/datos/*',
  cors({
    origin: (origen, c) => {
      if (/^http:\/\/localhost:(8081|8082|8083)$/.test(origen)) return origen;
      const flex = origenDeDivision((c.env as Env | undefined)?.FLEX_SITIO_URL);
      return flex && origen === flex ? origen : null;
    },
    allowHeaders: [
      'content-type',
      'authorization',
      'cf-turnstile-response',
      'x-idioma',
      'idempotency-key',
      'x-divoox-celda',
    ],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  }),
);
/** Páginas privadas por enlace (tickets, viaje compartido, entrega): ningún buscador las guarda. */
// C-AYUDA-INTERNA: el panel (y la ayuda del equipo que vive en el superadmin) tampoco se indexa.
// C-AGENTE-DIVOOX: el panel del agente tampoco se indexa.
export const RUTAS_PRIVADAS = [
  // C-ENLACE-SECRETO-NO-SALE: ticket, viaje compartido, recibo de viaje (C-RECIBO-VIAJE), entrega y
  // contrato (C-CONTRATO-FIRMA). La lista vive en seguridad.ts.
  ...RUTAS_CON_ENLACE_SECRETO,
  ...PAGINAS_CON_CODIGO_EN_LA_CONSULTA,
  RUTA_MARCO_MAPA, // C-MAPA-EN-MARCO: el marco del mapa no es una página para buscadores
  '/carga/', // C-CAMIONES-AVISO-DICE-DONDE: la carga (y la lista) del camionero, con su cuenta
  '/cargas',
  '/panel',
  '/agent',
  '/manager',
  '/gerente',
];
const limiteGeneral = limiteIntentos(120, 60_000);
// Los avisos de Stripe llegan de sus servidores y ya vienen firmados: no se frenan por IP.
app.use('/datos/*', (c, next) =>
  c.req.path === '/datos/stripe/aviso' ||
  c.req.path === '/datos/whatsapp/aviso' ||
  // C-BASE-CARGA: las rutas que corre el arranque de Driver por dentro (la de afuera ya pasó el freno).
  esDeAdentro(c.req.raw) ||
  // C-BASE-CARGA: la prueba de carga (miles de teléfonos desde una computadora), solo en una vista
  // previa y con su secreto. Los teléfonos reales tienen cada uno su IP.
  esCargaDeVistaPrevia(c.req.url, c.req.header('x-carga-sondeo'), c.env.RELOJ_SECRETO)
    ? next()
    : limiteGeneral(c, next),
);
// C-PAGINA-ESTADO: lo que lee la página pública de estado. Antes del esquema, la sesión y las compuertas
// de versión: sin sesión, con caché de 45 s y nunca escribe (si la base está ocupada, igual responde).
app.get('/datos/estado-publico', (c) => responderEstadoPublico(c));
// C-ESTADO-PIE-EN-VIVO: el punto del pie de todas las páginas públicas (misma caché, unos bytes).
app.get('/datos/estado-publico/resumen', (c) => responderResumenEstado(c));
app.use('/datos/cuentas/entrar', limiteIntentosPersistente(10, 60_000));
app.use('/datos/cuentas/registro', limiteIntentosPersistente(10, 60_000));
app.use('/datos/cuentas/recuperar', limiteIntentosPersistente(5, 60_000));
// C-RECUPERAR-WHATSAPP: pedir el código y escribirlo también llevan su límite por red.
app.use('/datos/cuentas/recuperar/codigo', limiteIntentosPersistente(5, 60_000));
app.use('/datos/cuentas/recuperar/verificar', limiteIntentosPersistente(10, 60_000));
// C-ENTRAR-CON-CELULAR: pedir el código para entrar y escribirlo, con el mismo límite por red.
app.use('/datos/cuentas/entrar/codigo', limiteIntentosPersistente(5, 60_000));
app.use('/datos/cuentas/entrar/verificar', limiteIntentosPersistente(10, 60_000));
// C-INTENTOS-ACCESO: el aviso de un fallo que pasó en el teléfono (en memoria: el límite no escribe).
app.use('/datos/cuentas/intento', limiteIntentos(10, 60_000));
app.use('/datos/cuentas/confirmar/reenviar', limiteIntentos(3, 60_000));
app.use('/datos/cuentas/restablecer', limiteIntentosPersistente(10, 60_000));
// C-TELEFONO-TOPES: el código por SMS cuesta dinero; además de los topes por cuenta, número y red del
// día, una ráfaga desde la misma red se frena aquí. Probar el código también tiene su límite.
app.use('/datos/cuentas/telefono/codigo', limiteIntentos(5, 60_000));
app.use('/datos/repartidor/telefono/codigo', limiteIntentos(5, 60_000));
app.use('/datos/cuentas/telefono/verificar', limiteIntentos(10, 60_000));
// C-CODIGO-LLEGA: «Verificar por WhatsApp» (además del tope de códigos por cuenta al día).
app.use('/datos/cuentas/telefono/whatsapp', limiteIntentos(5, 60_000));
app.use('/datos/repartidor/telefono/verificar', limiteIntentos(10, 60_000));
app.use('/datos/equipo-interno/invitacion/*', limiteIntentosPersistente(10, 60_000));
app.use('/datos/mi-restaurante/fotos', limiteFotosComercio);
app.use('/datos/viajes/cotizar', limiteIntentos(30, 60_000));
// C-CERCA-ANTES-DE-PEDIR: la app pregunta cada 25 s; de sobra para una persona y corto para quien
// quiera barrer una ciudad. En memoria: el límite no escribe en la base.
app.use('/datos/viajes/cerca', limiteIntentosPorCuenta(30, 300, 60_000));
// C-VIAJE-PARADAS: mirar o cambiar las paradas pide una ruta cada vez (como cotizar).
app.use('/datos/viajes/:id/paradas', limiteIntentos(30, 60_000));
// C-CAMBIAR-DESTINO: mirar o cambiar el destino también pide una ruta cada vez.
app.use('/datos/viajes/:id/destino', limiteIntentos(30, 60_000));
app.use('/datos/publico/viaje/*', limiteIntentos(60, 60_000));
// Cada búsqueda de Google cuesta: tope por persona (red).
app.use('/datos/lugares/*', limiteIntentos(40, 60_000));
// C-TIENDAS-CODIGO: Open Food Facts pide no abusar de su servicio gratuito.
app.use('/datos/mi-restaurante/productos/codigo/*', limiteIntentos(30, 60_000));
// C-OCHO-ICONOS-SIEMPRE: «Avísame cuando llegue» (en memoria: el límite no escribe en la base).
app.use('/datos/servicios/avisame', limiteIntentos(10, 60_000));
// C-BUSCADOR-SIN-RESULTADO: anotar una búsqueda de Docs sin resultado, pocas por minuto y por red.
app.use('/datos/docs/busqueda-sin-resultado', limiteIntentos(10, 60_000));
// C-COMIDA-PAGO-RESTAURANTE: la referencia del pago, la cuenta de cobro y la recarga del restaurante.
app.use('/datos/pedidos/:id/pago-comida', limiteIntentos(20, 60_000));
app.use('/datos/restaurante/cuenta-cobro', limiteIntentos(20, 60_000));
app.use('/datos/restaurante/saldo/recargas', limiteIntentos(20, 60_000));
// C-CONEXION-INTENTOS: si una de las dos compuertas de versión corta a quien quiso conectarse, queda anotado.
app.use('/datos/*', anotarCorteDeVersion);
// F16: una app vieja recibe 426 «actualiza» en toda la API (lo público y la web no se tocan).
app.use('/datos/*', (c, next) =>
  ['/datos/publico', '/datos/version', '/datos/salud', '/datos/whatsapp/aviso'].includes(c.req.path)
    ? next()
    : versionMinimaApp(c, next),
);
// C-INSTALADOR-VIEJO: el instalador directo viejo de Driver deja de trabajar el 10 dic (producción).
const instaladorViejo = compuertaInstaladorViejo();
app.use('/datos/*', (c, next) =>
  ['/datos/publico', '/datos/version', '/datos/salud', '/datos/whatsapp/aviso'].includes(c.req.path)
    ? next()
    : instaladorViejo(c, next),
);
// C-ESCUDO-BASE (plan V4, etapa 0): lo que Driver lee y no cambia en segundos sale de la memoria por
// identidad sin tocar la base; con la base saturada, lo secundario espera (503 con Retry-After). Va antes
// del esquema y de la sesión: una copia válida no hace ninguna llamada a D1.
app.use(
  '/datos/*',
  escudoLecturas((c) => (c.env as Env).CELDA),
);
app.use('/datos/*', async (c, next) => {
  if (c.env.DB)
    await asegurarEsquema(
      c.env.DB,
      entornoDeServicios(entornoDe(c.req.url), c.env.SERVICIOS_PRUEBA_LOCAL),
      c.env.CELDA,
    );
  // C-REPARACION-PAIS: una sola vez por base (lee una fila de config por servidor después de eso).
  if (c.env.DB) await repararCuentasDePaisUnaVez(c.env, c.env.DB);
  await next();
});
// C-PREGUNTA-CORTA (F0-6): «¿hay algo nuevo para mí?» lee la sesión en su mismo lote, así toda la
// pregunta es una sola llamada a la base. Va antes de cargar la sesión (la lee ella, con las mismas
// reglas); el esquema y las compuertas de versión ya pasaron.
app.get('/datos/pregunta-corta', (c) => responderPreguntaCorta(c));
app.use('/datos/*', cargarSesion);
// C-DRIVER-MEMORIA-POR-CONDUCTOR: cualquier escritura de una persona olvida lo suyo de la memoria corta
// (el panel de servicios del conductor), así lo que acaba de hacer se ve en el acto.
app.use('/datos/*', async (c, next) => {
  await next();
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return;
  // La ubicación llega cada pocos segundos y no cambia el panel: si lo olvidara, no ahorraría nada.
  if (/^\/datos\/repartidor\/ubicacion(es)?$/.test(new URL(c.req.url).pathname)) return;
  const u = c.get('usuario');
  if (u) olvidarConductor(u.id);
});
// C-SESION-TERMINADA: las llaves vencidas no martillan las rutas del conductor (versión vieja de Driver).
const frenoConductor = frenoLlaveVencida();
app.use('/datos/repartidor/*', frenoConductor);
app.use('/datos/conductor/*', frenoConductor);
// C-ROLES-INTERNOS: el perfil del equipo frena lo que no le toca y queda anotado quién cambió qué.
app.use('/datos/admin/*', permisosInternos);
// C-BASE-CARGA: lo que Driver pide al abrir, en una sola petición y en lotes (arranqueConductor.ts).
// C-ESCUDO-BASE: también con el nombre del plan V4 (`/datos/driver/arranque`); las dos son la misma.
const arranqueDriver = (c: Ctx) => {
  let ctx: ExecutionContext | undefined;
  try {
    ctx = c.executionCtx as ExecutionContext;
  } catch {
    ctx = undefined; // en las pruebas no hay contexto de ejecución
  }
  return responderArranque(c, async (req, env) => app.fetch(req, env, ctx));
};
app.get('/datos/conductor/arranque', arranqueDriver);
app.use('/datos/driver/*', frenoConductor);
app.get('/datos/driver/arranque', arranqueDriver);

/**
 * Las tareas que mira la pieza `relojHorarias`. C-RELOJ-FONDO: el trabajo de fondo cuenta como de cada
 * hora: en rojo si pasa más de una hora sin tener turno (no se queda sin correr en silencio).
 */
const tareasHorarias = () =>
  TAREAS_RELOJ.flatMap((t) =>
    t.cada
      ? [{ nombre: t.nombre, cada: t.cada }]
      : t.fondo
        ? [{ nombre: t.nombre, cada: 'hora' as const }]
        : [],
  );

/**
 * Canario de salud. Cada pieza dice ok / error / pendiente. Nada falla en silencio:
 * si una pieza se cae, aquí se ve.
 */
app.get('/datos/salud', async (c) => {
  const piezas: Record<
    string,
    'ok' | 'error' | 'pendiente' | 'atrasado' | 'estimada' | 'tope' | 'espera'
  > = {};

  if (!c.env.DB) {
    piezas.base = 'pendiente';
  } else {
    try {
      await c.env.DB.prepare('SELECT 1').first();
      piezas.base = 'ok';
    } catch (e) {
      console.error('salud: la base no responde', e);
      piezas.base = 'error';
    }
  }

  piezas.almacen = c.env.BUCKET ? 'ok' : 'pendiente';
  const entorno = problemasDeEntorno(new URL(c.req.url).host, c.env);
  if (entorno.length) console.error('salud: entorno', entorno.join(' · '));
  piezas.entorno = entorno.length ? 'error' : 'ok';
  if (c.env.DB) piezas.esquema = ultimoErrorEsquema || columnasFaltantes.length ? 'error' : 'ok';

  // C-PRUEBAS-SOLO-AUTORIZADOS: null fuera del sitio de pruebas (sin leer nada).
  const filtroPruebas = await estadoFiltroPruebas(c.env);
  const env = revisarEnv(c.env as unknown as Record<string, unknown>);
  piezas.variables = env.ok ? 'ok' : 'error';
  piezas.stripe = c.env.STRIPE_SECRET_KEY ? 'ok' : 'pendiente';
  piezas.webhookStripe = c.env.STRIPE_WEBHOOK_SECRET ? 'ok' : 'pendiente';
  piezas.webhookStripeConectadas = c.env.STRIPE_WEBHOOK_SECRET_CONECTADAS ? 'ok' : 'pendiente';
  // Escudo anti-robots: con la secreta sin la pública, la web y las apps no podrían entrar (F5).
  piezas.turnstile = !c.env.TURNSTILE_SECRET_KEY
    ? 'pendiente'
    : c.env.TURNSTILE_SITE_KEY
      ? 'ok'
      : 'error';
  // C-CORREO-HONESTO (19 nov 2026): los fallos del correo se leen de la base (todas las instancias),
  // no solo de la memoria de la instancia que contesta. El cupo alto del día también pone rojo.
  const correo = c.env.DB
    ? await saludCorreo(c.env.DB).catch((e: unknown) => {
        console.error('salud: correo', e);
        return null;
      })
    : null;
  const correoMal =
    errorCorreoVigente() || correo?.estado === 'error' || (Boolean(c.env.DB) && !correo);
  piezas.correo = !correoConfigurado(c.env) ? 'pendiente' : correoMal ? 'error' : 'ok';
  // C-CORREO-REBOTES-CANARIO: la tasa de rebote de 24 h (amarilla desde el 10 %, roja desde el 25 %,
  // con un mínimo de 20 enlaces). Sale de la misma lectura de arriba.
  if (correo) piezas.correoRebotes = correo.rebotes;
  // C-AVISOS-CONTADOS (13 dic 2026): los fallos de avisos quedan contados en la base (sobreviven al
  // reinicio). Roja desde FALLOS_HORA_ROJO fallos en la hora; uno suelto no la pone roja. Sin base,
  // como antes: el último fallo en la memoria de la instancia.
  const avisos24h = c.env.DB
    ? await fallosAvisos24h(c.env.DB).catch((e: unknown) => {
        console.error('salud: avisos', e);
        return null;
      })
    : null;
  piezas.avisosCelular = avisos24h
    ? avisos24h.fallosUltimaHora >= FALLOS_HORA_ROJO
      ? 'error'
      : 'ok'
    : ultimoErrorAviso
      ? 'error'
      : 'ok';
  // C-AVISOS-GENERALES: un aviso a conductores programado que no salió, o uno trabado saliendo.
  const avisosGenerales = c.env.DB
    ? await saludAvisosGenerales(c.env.DB).catch((e: unknown) => {
        console.error('salud: avisos generales', e);
        return null;
      })
    : null;
  piezas.avisosGenerales = !c.env.DB
    ? 'pendiente'
    : avisosGenerales
      ? avisosGenerales.estado
      : 'error';
  // C-AVISOS-GUARDADOS: un aviso que no quedó en la campana de la persona.
  piezas.avisosGuardados = ultimoErrorGuardarAviso ? 'error' : 'ok';
  // C-AVISOS-WEB: sin llaves VAPID, «pendiente».
  piezas.avisosWeb = saludAvisosWeb(c.env);
  // C-TASA-BCV-AUTO: «pendiente» mientras no se haya tomado nunca; «error» si la última quedó retenida.
  if (c.env.DB)
    // C-TASA-FECHA-VALOR: el atraso de la tasa solo pone la pieza en rojo en producción.
    piezas.tasaBcv = await saludTasaBcv(
      c.env.DB,
      Date.now(),
      dominioCorreo(c.env) === DOMINIO_CORREO,
    ).catch((e: unknown) => {
      console.error('salud: tasa bcv', e);
      return 'error' as const;
    });
  piezas.sms = !smsConfigurado(c.env) ? 'pendiente' : ultimoErrorSms ? 'error' : 'ok';
  // C-SMS-VENEZUELA: «pendiente» mientras esté apagado; «tope» si se alcanzó el máximo del día.
  piezas.smsVenezuela = await saludSmsMasivo(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: sms venezuela', e);
    return 'error' as const;
  });
  // C-SMS-GASTO: el gasto de SMS de las últimas 24 horas contra el presupuesto del día.
  // C-CODIGO-CANALES: y el canal WhatsApp del código (apagado = «pendiente»). Una sola lectura.
  const codigo = await saludCodigo(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: gasto de sms y whatsapp', e);
    return { smsGasto: 'error' as const, whatsapp: 'error' as const };
  });
  piezas.smsGasto = codigo.smsGasto;
  piezas.whatsapp = codigo.whatsapp;
  // C-CODIGOS-AVISO: rojo al 80 % del tope de códigos de hoy y si Meta rechaza mensajes por el pago.
  // El canario avisa al equipo por correo y SMS al cambiar a rojo.
  const dbCodigos = c.env.DB;
  if (dbCodigos) {
    piezas.codigosCupo = await saludCupoCodigos(c.env, dbCodigos).catch((e: unknown) => {
      console.error('salud: cupo de códigos', e);
      return 'error' as const;
    });
    piezas.whatsappPago = await saludPagoWhatsapp(dbCodigos).catch((e: unknown) => {
      console.error('salud: pago de whatsapp', e);
      return 'error' as const;
    });
  }
  // C-WHATSAPP-FALTA: el mensaje «te falta» del vigilante (pendiente sin credenciales o sin plantilla
  // aprobada; amarillo desde el 80 % del presupuesto del día). Sin credenciales no lee la base.
  // C-WHATSAPP-ENTRANTE: sin el secreto de la huella, amarillo (solo rige el tope general). No lee la base.
  piezas.whatsappEntrante = saludWhatsappEntrante(c.env);
  piezas.whatsappFalta = await saludWhatsappFalta(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: whatsapp te falta', e);
    return 'error' as const;
  });
  // C-LECTURAS-SALUD: los disparadores en UNA lectura de sqlite_master para las cuatro piezas que
  // los miran (antes, cuatro recorridos). Si falla, cada pieza vuelve a preguntar por su cuenta.
  const presentes = c.env.DB
    ? await disparadoresPresentes(c.env.DB).catch((e: unknown) => {
        console.error('salud: disparadores', e);
        return undefined;
      })
    : undefined;
  // C-DINERO-30-DIAS (NXT-1): los últimos 30 días, no solo la última conciliación.
  if (c.env.DB)
    piezas.dinero = await saludDinero(c.env.DB).catch((e: unknown) => {
      console.error('salud: dinero', e);
      return 'error' as const;
    });
  // Fase 0: retiros sin doble pago (disparadores puestos, conciliación al día, nada en revisión).
  if (c.env.DB)
    piezas.retiros = await saludRetiros(c.env, c.env.DB, presentes).catch((e: unknown) => {
      console.error('salud: retiros', e);
      return 'error' as const;
    });
  // C-ESPERA-PUNTOS: nadie con puntos de espera en negativo y ningún viaje con más rebaja que su servicio.
  if (c.env.DB)
    piezas.esperaPuntos = await saludEsperaPuntos(c.env.DB).catch((e: unknown) => {
      console.error('salud: puntos de espera', e);
      return 'error' as const;
    });
  // C-AGENTE-DIVOOX: ningún fondo de agente en negativo y lo pagado cuadra con lo que bajó de los fondos.
  if (c.env.DB)
    piezas.agentes = await saludAgentes(c.env.DB, presentes).catch((e: unknown) => {
      console.error('salud: agentes', e);
      return 'error' as const;
    });
  // C-RETIRO-PAGO-MOVIL: los disparadores puestos y cada retiro con su apartado (y su devolución).
  if (c.env.DB)
    piezas.retirosPagoMovil = await saludRetirosPagoMovil(c.env.DB, presentes).catch(
      (e: unknown) => {
        console.error('salud: retiros por pago móvil', e);
        return 'error' as const;
      },
    );
  // C-CONNECT-UN-INTENTO: si Stripe rechazó una cuenta conectada, el freno queda a la vista.
  if (c.env.DB)
    piezas.connect = await saludConnect(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: connect', e);
      return 'error' as const;
    });
  // Fase 1: catálogo de servicios (Moto y Carro apagados, disparadores puestos). Moto se admite
  // encendida solo en el sitio de pruebas (C-MOTO-SOLO-PRUEBAS).
  if (c.env.DB)
    piezas.servicios = await saludServicios(c.env.DB, entornoDe(c.req.url), presentes).catch(
      (e: unknown) => {
        console.error('salud: servicios', e);
        return 'error' as const;
      },
    );
  // C-APROBADOS-NO-ELEGIBLES: un conductor real con vehículo aprobado que el reparto no tomaría.
  if (c.env.DB)
    piezas.aprobadosNoElegibles = await saludAprobadosNoElegibles(c.env.DB).catch((e: unknown) => {
      console.error('salud: aprobados no elegibles', e);
      return 'error' as const;
    });
  const aprobadosEsperandoAlConductor = c.env.DB
    ? await esperanAlConductor(c.env.DB).catch(() => null)
    : null;
  // C-SERVICIO-SIN-TARIFA: nada encendido sin su tarifa en la ciudad.
  if (c.env.DB)
    piezas.tarifas = await saludTarifas(c.env.DB, entornoDe(c.req.url)).catch((e: unknown) => {
      console.error('salud: tarifas', e);
      return 'error' as const;
    });
  // Divoox Moto · M7: ningún viaje cerrado con comisión apartada ni deudas sin su viaje.
  if (c.env.DB)
    piezas.viajes = await saludViajes(c.env.DB).catch((e: unknown) => {
      console.error('salud: viajes', e);
      return 'error' as const;
    });
  // C-RESERVA-SIN-VENTANA: lo apartado de un viaje o pedido que ya no está en curso y que la
  // reparación del reloj no arregló en más de una hora. Pieza de operación: rojo y aviso, el sitio sigue.
  if (c.env.DB)
    piezas.reservasColgadas = await saludReservasColgadas(c.env.DB).catch((e: unknown) => {
      console.error('salud: reservas colgadas', e);
      return 'error' as const;
    });
  if (c.env.DB) {
    // Preparar y enlazar la consulta también puede fallar antes de recibir una promesa.
    try {
      await c.env.DB.prepare(
        'SELECT id FROM tarifas_especiales WHERE cancelada IS NULL AND fin>? LIMIT 1',
      )
        .bind(Date.now())
        .first();
      piezas.tarifasEspeciales = 'ok';
    } catch (e) {
      console.error('salud: tarifas especiales', e);
      piezas.tarifasEspeciales = 'error';
    }
  }
  // C-TABULADOR-VIGIA: la semilla del tabulador de El Vigía (ok = sembrado; pendiente = sin la zona
  // o corriendo; error = falló o quedó colgada). Una lectura.
  if (c.env.DB)
    piezas.tabuladorVigia = await saludTabuladorVigia(c.env.DB).catch((e: unknown) => {
      console.error('salud: tabulador de El Vigía', e);
      return 'error' as const;
    });
  // C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard): ya no hay pieza `panicoZonas`;
  // una zona sin responsable de pánico no pone la salud en rojo (su pánico va al equipo central).
  // C-PANICO-SIEMPRE-CON-DESTINO: el pánico de una zona sin responsable siempre tiene a quién llegar.
  if (c.env.DB)
    piezas.panicoDestino = await saludPanicoDestino(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: destino del pánico', e);
      return 'error' as const;
    });
  // C-COMIDA-VENEZUELA: ciudad con Comida encendida fuera de EE. UU. en otra moneda que su país.
  if (c.env.DB)
    piezas.comidaPaises = await saludComidaPaises(c.env.DB).catch((e: unknown) => {
      console.error('salud: comida por país', e);
      return 'error' as const;
    });
  // C-COMISION-VE-POR-DEFECTO: ninguna ciudad con comercios o abierta a registro queda sin comisión.
  if (c.env.DB)
    piezas.comisionComercios = await saludComisionComercios(c.env.DB).catch((e: unknown) => {
      console.error('salud: comisión de comercios', e);
      return 'error' as const;
    });
  // C-COMIDA-PAGO-RESTAURANTE: ningún pago de la comida atascado (el vigilante los cierra a tiempo).
  if (c.env.DB)
    piezas.pagoComida = await saludPagoComida(c.env.DB).catch((e: unknown) => {
      console.error('salud: pago de la comida', e);
      return 'error' as const;
    });
  // Fase 2: tiempo real (apagado = «pendiente»; las apps siguen con la consulta normal).
  if (c.env.DB)
    piezas.tiempoReal = await saludTiempoReal(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: tiempo real', e);
      return 'pendiente' as const;
    });
  // Fase 3: exclusividad (cero inconsistencias entre pedidos, operaciones y ocupación).
  if (c.env.DB)
    piezas.exclusividad = await saludExclusividad(c.env.DB, presentes).catch((e: unknown) => {
      console.error('salud: exclusividad', e);
      return 'error' as const;
    });
  // Reloj seguro: vueltas buenas a tiempo, sin rachas de errores ni tareas críticas fallidas.
  // C-RELOJ-PRUEBAS-PAUSA: con el reloj de pruebas en pausa, su salud no se consulta.
  if (relojEnPausa(c.req.url)) piezas.reloj = 'pendiente';
  else if (c.env.DB)
    piezas.reloj = await saludReloj(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: reloj', e);
      return 'error' as const;
    });
  // C-RELOJ-HORARIAS: ninguna tarea de cada hora (o media hora) lleva más de un turno sin correr.
  if (relojEnPausa(c.req.url)) piezas.relojHorarias = 'pendiente';
  else if (c.env.DB)
    piezas.relojHorarias = await saludRelojHorarias(
      c.env.DB,
      tareasHorarias(),
      new Date(),
      // C-SEMAFORO-TAREA-NUEVA: una tarea nueva sin marca no es error en los primeros minutos de la versión.
      edadInstanciaMs(),
    ).catch((e: unknown) => {
      console.error('salud: tareas horarias del reloj', e);
      return 'error' as const;
    });
  // C-PRESUPUESTO-VUELTA-PRUEBAS: hoy ninguna vuelta de pruebas se frenó ni se pasó el tope diario.
  if (c.env.DB && entornoDe(c.req.url) !== 'produccion')
    piezas.pruebasContinuas = await saludVueltasPruebas(c.env.DB).catch((e: unknown) => {
      console.error('salud: vueltas de pruebas', e);
      return 'error' as const;
    });
  // C-TRANSICIONES-PEDIDO: el disparador que impide los saltos de estado de los pedidos existe.
  if (c.env.DB)
    piezas.transiciones = await saludTransiciones(c.env.DB, presentes).catch((e: unknown) => {
      console.error('salud: transiciones', e);
      return 'error' as const;
    });
  // Fase 2: el libro internacional nunca deja un prepago, una reserva ni un fondo de punto en negativo.
  if (c.env.DB)
    piezas.libro = await saludLibro(c.env.DB).catch((e: unknown) => {
      console.error('salud: libro', e);
      return 'error' as const;
    });
  // C-CUPON-DIVOOX: ningún cupón gasta más que su presupuesto y todo regalo cobrado llega al conductor.
  if (c.env.DB)
    piezas.regalos = await saludRegalos(c.env.DB).catch((e: unknown) => {
      console.error('salud: regalos', e);
      return 'error' as const;
    });
  // C-SALDO-CLIENTE: ningún Saldo Divoox en negativo y lo apartado cuadra con los viajes vivos.
  if (c.env.DB)
    piezas.saldo_clientes = await saludSaldoClientes(c.env.DB).catch((e: unknown) => {
      console.error('salud: saldo de clientes', e);
      return 'error' as const;
    });
  // C-CAMILA-TOPE: Camila no gasta más IA que su tope ni da más regalos que los permitidos.
  if (c.env.DB)
    piezas.camila = await saludCamila(c.env.DB).catch((e: unknown) => {
      console.error('salud: camila', e);
      return 'error' as const;
    });
  // C-DIVOOX-ONE-TOPE: Divoox One no gasta más IA que su tope fijo del día (5 dólares).
  if (c.env.DB)
    piezas.divooxOne = await saludOne(c.env.DB).catch((e: unknown) => {
      console.error('salud: divoox one', e);
      return 'error' as const;
    });
  // C-VERIFICACION-IA: la verificación de fotos con IA no gasta más que su tope del día.
  if (c.env.DB)
    piezas.verificacion_ia = await saludVerificacionIa(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: verificación con IA', e);
      return 'error' as const;
    });
  // C-CAMILA-CORREO-HILO: la entrada de correo de Camila (y sus respuestas) no falló en 24 horas.
  const correoEntrante = c.env.DB
    ? await saludCorreoEntrante(c.env.DB).catch((e: unknown) => {
        console.error('salud: correo entrante', e);
        return null;
      })
    : null;
  // Si ni siquiera se pudo leer, «atrasado»: la entrada de correo no tumba el sitio.
  if (c.env.DB) piezas.correoEntrante = correoEntrante?.estado ?? 'atrasado';
  // Disputas (contracargos) sin responder que vencen pronto: rojo para que alguien las atienda.
  if (c.env.DB)
    piezas.disputas = await saludDisputas(c.env.DB).catch((e: unknown) => {
      console.error('salud: disputas', e);
      return 'error' as const;
    });
  // C-ERRORES-VISIBLES: errores no controlados en la última hora («pendiente», para revisar).
  if (c.env.DB)
    piezas.errores = await saludErrores(c.env.DB).catch((e: unknown) => {
      console.error('salud: errores', e);
      return 'error' as const;
    });
  // C-BANDEJA-DINERO: casos del cobro en mano esperando a soporte («pendiente», no es un error).
  if (c.env.DB)
    piezas.bandeja = await saludBandeja(c.env.DB).catch((e: unknown) => {
      console.error('salud: bandeja', e);
      return 'error' as const;
    });
  // C-COBRO-AL-ENTREGAR: ningún cobro de una entrega en revisión ni atrasado más de 2 horas.
  if (c.env.DB)
    piezas.cobros = await saludCobros(c.env.DB).catch((e: unknown) => {
      console.error('salud: cobros', e);
      return 'error' as const;
    });
  // C-AUTORIZACION-VENCIDA: un pedido abierto con la tarjeta autorizada hace 96 horas o más
  // («pendiente»: a la vista para que alguien lo entregue o lo cancele antes de que venza).
  if (c.env.DB)
    piezas.autorizaciones = await saludAutorizaciones(c.env.DB).catch((e: unknown) => {
      console.error('salud: autorizaciones', e);
      return 'error' as const;
    });
  // Flex · Fase 4: la última conciliación de las billeteras de empresa no encontró diferencias.
  if (c.env.DB)
    piezas.billeteras = await saludBilleteras(c.env.DB).catch((e: unknown) => {
      console.error('salud: billeteras', e);
      return 'error' as const;
    });
  // C-RUTA-POR-CALLES: Google Routes respondiendo (ok), sin llave o sin la API (estimada: se usa la
  // fórmula) o roto (error), y cuántas consultas van hoy contra el tope. Solo lee.
  // C-BANNERS: la llave de fal, el tope diario de imágenes con IA y el último error (una lectura).
  if (c.env.DB)
    piezas.banners = await saludBanners(c.env, c.env.DB).catch((e: unknown) => {
      console.error('salud: banners', e);
      // Los banners del inicio no tumban el sitio: si no se pudo leer, «atrasado» (sin 503).
      return 'atrasado' as const;
    });
  // C-REGISTRO-TODO-EL-PAIS: el último paso de los que esperan su ciudad a una zona abierta (una
  // lectura por clave). Rojo si el último falló; no tumba el sitio (es de operación).
  const espera = c.env.DB
    ? await saludEspera(c.env.DB).catch((e: unknown) => {
        console.error('salud: espera', e);
        return { estado: 'error' as const, ultimoPaso: null };
      })
    : null;
  if (espera) piezas.esperaCiudades = espera.estado;
  const rutas = await saludRutas(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: rutas', e);
    return { estado: 'error' as const, consultasHoy: 0, tope: 0 };
  });
  piezas.rutas = rutas.estado;
  // C-HORA-LLEGADA: la hora de llegada con tráfico (ok), con la fórmula (estimada: sin llave), al
  // tope del día (tope: no tumba el sitio; avisa por correo una vez al día) o rota (error). Solo lee.
  const llegada = await saludLlegada(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: llegada', e);
    return { estado: 'error' as const, calculosHoy: 0, tope: 0 };
  });
  piezas.llegada = llegada.estado;
  // C-TRAZO-AVISA: la línea por las calles del mapa del conductor. Rojo si hoy falló varias veces
  // (su app está dibujando la recta de respaldo); «tope» si se acabaron las consultas del día. Solo lee.
  const trazo = await saludTrazo(c.env, c.env.DB).catch((e: unknown) => {
    console.error('salud: trazo', e);
    return { estado: 'error' as const, consultasHoy: 0, fallosHoy: 0, tope: 0 };
  });
  piezas.trazo = trazo.estado;
  // C-BUSCADOR-CUOTA: rojo mientras Google rechaza las búsquedas de direcciones (cuota agotada, llave);
  // vuelve a «ok» cuando una búsqueda de verdad responde. Solo lee: aquí no se le pregunta a Google.
  const buscador = await saludBuscador(c.env).catch((e: unknown): SaludBuscador => {
    console.error('salud: buscador de direcciones', e);
    return { estado: 'error', busquedasHoy: 0, tope: 0, rechazos: {} };
  });
  piezas.buscadorDirecciones = buscador.estado;
  // C-MEDIDOR-BASES: lo que decidió el medidor en su última vuelta (rojo desde el 70 % de un tope;
  // avisa al equipo sin tumbar el sitio). Una sola lectura: aquí no se vuelve a medir.
  if (c.env.DB)
    piezas.capacidad = await saludCapacidad(c.env.DB).catch((e: unknown) => {
      console.error('salud: capacidad', e);
      return 'error' as const;
    });
  // C-COPIA-A-SU-HORA: la última copia COMPLETA del almacén (no una variable, C-RESPALDO-REAL). Más
  // de 25 horas sin una es rojo y avisa al equipo; no tumba el sitio (pieza de operación).
  let copia: CopiaHecha | null = null;
  const almacenCopias = almacenDeCopias(c.env);
  if (!almacenCopias) piezas.respaldo = 'pendiente';
  else {
    const leida = await ultimaCopiaCompleta(almacenCopias).catch((e: unknown) => {
      console.error('salud: copia de la base', e);
      return undefined;
    });
    copia = leida ?? null;
    const estado = leida === undefined ? 'error' : estadoCopia(copia);
    // Un fallo de la copia en la última hora, anotado en la base (igual en todas las instancias).
    const fallo =
      estado !== 'error' && c.env.DB
        ? await falloRecienteDeCopia(c.env.DB).catch((e: unknown) => {
            console.error('salud: fallo de la copia', e);
            return null;
          })
        : null;
    piezas.respaldo = fallo ? 'error' : estado;
  }
  // C-BASE-POR-PAIS (fase 2): cada base encendida responde, tiene el esquema entero, su respaldo al
  // día y ninguna zona de otro estado. Sin celdas encendidas no lee nada.
  const celdas = await saludDeCeldas(c.env).catch((e: unknown) => {
    console.error('salud: celdas', e);
    return { estado: 'error' as const, celdas: [] };
  });
  if (celdas) piezas.celdas = celdas.estado;

  // C-APROBADOS-NO-ELEGIBLES: una pieza de operación (un conductor trabado) se ve en rojo y avisa por
  // correo, pero no tumba la salud del sitio (no es una caída: el sitio y el dinero siguen bien).
  const algunError = Object.entries(piezas).some(
    ([k, v]) => v === 'error' && !PIEZAS_DE_OPERACION.has(k),
  );
  // C-SEMAFORO-DICE-LA-CAUSA (26 dic 2026): cuál es el dato que puso la pieza en rojo. En verde no
  // hace ninguna consulta. C-SALUD-CAUSA-CON-SECRETO: son datos internos; solo se buscan y se dicen con
  // el secreto del reloj (lo manda el semáforo). La respuesta pública no cambia.
  const conCausa = await traeSecretoReloj(c.req.header('x-reloj-secreto'), c.env.RELOJ_SECRETO);
  if (conCausa) c.header('Cache-Control', 'no-store');
  const causas =
    conCausa && c.env.DB
      ? await causasDeSalud(c.env.DB, piezas, presentes, {
          relojHorarias: async (db) => ({
            tareasSinCorrer: await tareasHorariasAtrasadas(
              db,
              tareasHorarias(),
              new Date(),
              edadInstanciaMs(),
            ),
          }),
        })
      : {};
  // F11: un correo al equipo cuando una pieza pasa a rojo y otro cuando se recupera. La capacidad no:
  // la decide y la avisa el medidor en su vuelta (C-MEDIDOR-BASES); aquí solo se muestra, sin escribir.
  if (c.env.DB)
    await alertarCanario(
      c.env,
      c.env.DB,
      Object.fromEntries(Object.entries(piezas).filter(([k]) => k !== 'capacidad')),
      buscador.estado === 'error' ? { buscadorDirecciones: detalleBuscador(buscador) } : {},
    ).catch((e: unknown) => console.error('salud: alertas del canario', e));
  return c.json(
    {
      servicio: MARCA.nombre,
      ok: !algunError,
      piezas,
      // C-CANARIO-SOLO-LO-DEL-EQUIPO: lo que espera al conductor es un número, no un estado.
      informativo: { aprobadosEsperandoAlConductor },
      rutas: { consultasHoy: rutas.consultasHoy, tope: rutas.tope },
      llegada: { calculosHoy: llegada.calculosHoy, tope: llegada.tope },
      trazo: { consultasHoy: trazo.consultasHoy, fallosHoy: trazo.fallosHoy, tope: trazo.tope },
      // C-BUSCADOR-CUOTA: aproximadas y solo de este sitio (la cuota es una para todos los ambientes).
      buscadorDirecciones: { busquedasHoy: buscador.busquedasHoy, tope: buscador.tope },
      correo: correo
        ? {
            fallos24h: correo.fallos24h,
            ultimoFallo: correo.ultimoFallo,
            cupoAlto: correo.cupoAlto,
            rebotes24h: correo.rebotes24h,
            enlaces24h: correo.enlaces24h,
            // C-CORREO-CUPO: los totales del día (el detalle por tipo es del equipo, no público).
            hoy: correo.hoy,
          }
        : null,
      correoEntrante,
      esperaCiudades: espera?.ultimoPaso ?? null,
      // C-SENAL-NO-DESCONECTA: desconexiones NO voluntarias de conductores en 24 horas (solo conteos).
      desconexiones: c.env.DB
        ? await contadorDesconexiones(c.env.DB).catch((e: unknown) => {
            console.error('salud: desconexiones', e);
            return null;
          })
        : null,
      // C-RECARGA-PAGO-MOVIL: recargas por pago móvil esperando y minutos de la más vieja (conteos).
      recargasPagoMovil: c.env.DB
        ? await contadorRecargas(c.env.DB).catch((e: unknown) => {
            console.error('salud: recargas por pago móvil', e);
            return null;
          })
        : null,
      ultimoRespaldo: copia?.dia ?? null,
      respaldoTerminado: copia?.terminada ?? null,
      celdas: celdas?.celdas ?? null,
      // C-PRUEBAS-SOLO-AUTORIZADOS: solo el sitio de pruebas dice que filtra, cuántos destinos tiene y
      // qué canales no filtra. En producción el campo no existe ni se lee nada.
      ...(filtroPruebas ? { avisosPruebas: filtroPruebas } : {}),
      // C-SEMAFORO-DICE-LA-CAUSA (3 dic 2026): con una pieza en rojo, el POR QUÉ (nombres de columnas
      // del esquema público y conteos; nada de personas ni secretos). Antes el semáforo veía un 503 mudo.
      detalles: {
        ...causas,
        ...(piezas.esquema === 'error'
          ? {
              esquema: {
                error: ultimoErrorEsquema?.slice(0, 300) ?? null,
                faltan: columnasFaltantes.slice(0, 30),
              },
            }
          : {}),
        // C-BUSCADOR-CUOTA: el código del rechazo (429 = ráfaga o tope diario).
        ...(buscador.estado === 'error'
          ? { buscadorDirecciones: { rechazos: buscador.rechazos } }
          : {}),
        ...(piezas.saldo_clientes !== 'ok' && detalleSaldoClientes
          ? { saldo_clientes: detalleSaldoClientes }
          : {}),
        // C-SIN-LECTURA-CON-MOTIVO: cuántas fotos de las últimas 24 horas se leyeron y por qué no las demás.
        ...(detalleVerificacionIa && Object.keys(detalleVerificacionIa.sinLectura24h).length
          ? { verificacion_ia: detalleVerificacionIa }
          : {}),
        // C-AVISOS-DICE-LA-CAUSA (11 dic 2026): el motivo del último aviso al celular que falló, sin
        // las llaves de los teléfonos. Antes la pieza se ponía roja sin decir por qué.
        // C-AVISOS-CONTADOS: cuántos fallaron en 24 h, por código, y cuántas personas no recibieron.
        // C-AVISOS-GENERALES: cuántos avisos a conductores están atrasados o trabados.
        ...(piezas.avisosGenerales === 'error' && avisosGenerales
          ? {
              avisosGenerales: {
                atrasados: avisosGenerales.atrasados,
                trabados: avisosGenerales.trabados,
              },
            }
          : {}),
        ...(piezas.avisosCelular === 'error' || avisos24h?.fallos24h
          ? {
              avisosCelular: {
                ...(ultimoErrorAviso ? detalleAviso(ultimoErrorAviso) : {}),
                ...(avisos24h ?? {}),
              },
            }
          : {}),
      },
      version: VERSION_SERVIDOR,
    },
    algunError ? 503 : 200,
  );
});

/** Versión y commit con que se COMPILÓ este servidor (C-VERSION-DEL-ARTEFACTO). Público: no lleva secretos. */
app.get('/datos/version', (c) =>
  c.json({ servidor: VERSION_SERVIDOR }, 200, { 'Cache-Control': 'no-store' }),
);

/** Datos públicos que la landing y las apps leen sin sesión (el WhatsApp de soporte, por ahora). */
app.get('/datos/publico', async (c) =>
  c.json(
    {
      // C-PROMOCIONES-PANEL (C-FIN-BONO-12DIC): la web anuncia el regalo de bienvenida solo mientras la
      // fecha que Richard fija en el panel no haya pasado (la misma con que el servidor corta la entrega).
      bonoBienvenida: c.env.DB ? await bonoClientesPublico(c.env.DB).catch(() => null) : null,
      // C-REGALO-ANUNCIO-VIVO: las ciudades donde hoy se regala (la web y las condiciones las anuncian).
      bienvenidaCiudades: c.env.DB ? await bienvenidasAbiertas(c.env.DB).catch(() => []) : [],
      whatsapp: c.env.WHATSAPP_SOPORTE ?? '',
      whatsappVentas: c.env.WHATSAPP_VENTAS ?? '',
      correoSoporte: CORREOS_SOPORTE.divoox,
      stripePublica: c.env.STRIPE_PUBLISHABLE_KEY ?? '',
      // Clave pública del escudo anti-robots: vacía = apagado (F5).
      turnstileSitio: c.env.TURNSTILE_SITE_KEY ?? '',
    },
    200,
    {
      'Cache-Control': 'public, max-age=0, s-maxage=60',
    },
  ),
);

const RUTAS_PUBLICAS = new Set([
  '/',
  '/how-it-works',
  '/privacy',
  '/terms',
  '/restaurant-terms',
  '/driver-terms',
  '/promo-terms',
  '/delete-account',
  '/support',
  '/sms-consent',
  '/contact',
  '/register-line',
  '/docs',
  '/flex',
  '/investor-relations',
  '/track',
  '/download',
  // C-PAGINA-ESTADO: la página pública de estado (sus datos van aparte, con su propia caché).
  '/status',
]);
export const esRutaPublica = (rutaConIdioma: string) => {
  // /es/... es la misma página pública en español (el inglés va sin prefijo).
  // C-FLEX-DOCS-CHINO: /zh/docs/... es Docs de Divoox Flex en chino (solo Docs lleva /zh).
  const ruta =
    rutaConIdioma === '/es' || rutaConIdioma.startsWith('/es/')
      ? rutaConIdioma.slice(3) || '/'
      : esDocsEnChino(rutaConIdioma)
        ? rutaConIdioma.slice(3)
        : rutaConIdioma;
  return RUTAS_PUBLICAS.has(ruta) || /^\/(docs|country|city|food)\//.test(ruta);
};
// C-DOMINIO-DIVOOX: la etiqueta canónica que pone el servidor apunta a la dirección principal.
// El mapa y hreflang solo terminan en barra en la raíz. Conservar la navegación y sus anclas.
export const urlCanonica = (ruta: string) =>
  `https://${DOMINIO_PRINCIPAL}${ruta.replace(/\/+$/, '') || '/'}`;

export function conCanonica(res: Response, href: string): Response {
  if (!res.headers.get('content-type')?.includes('text/html')) return res;
  if (typeof HTMLRewriter === 'undefined') return res;
  let tiene = false;
  return (
    new HTMLRewriter()
      .on('link[rel="canonical"]', {
        element(e) {
          tiene = true;
          e.setAttribute('href', href);
        },
      })
      // C-TUMBITE-REDIRIGE: la página que no traía etiqueta canónica la recibe (siempre divoox.com).
      .on('head', {
        element(e) {
          e.onEndTag((fin) => {
            if (!tiene) fin.before(`<link rel="canonical" href="${href}" />`, { html: true });
          });
        },
      })
      .transform(res)
  );
}

/**
 * Todo lo que no es /datos lo sirven los estáticos. Las páginas de la app web
 * (landing, legales, panel) son una sola página: si el archivo no existe, se
 * entrega index.html y el navegador decide qué mostrar.
 */
/**
 * C-AYUDA-INTERNA: direcciones de Docs que fueron del equipo interno (la sección «Operations team» y
 * sus capturas). Responden 410 «ya no existe» para que los buscadores las olviden.
 */
export const esDocsInterno = (ruta: string) =>
  /^(\/es)?\/docs\/operations(\/|$)/.test(ruta) ||
  // La guía de la doble firma mostraba la bandeja «Para aprobar» del equipo (estaba en «trust»).
  /^(\/es)?\/docs\/(trust\/)?two-person-approval$/.test(ruta) ||
  (/^\/(docs|media\/docs-grande)\/[^/]+$/.test(ruta) &&
    CAPTURA_INTERNA.test(ruta.replace(/^.*\//, '')));

const PAGINA_RETIRADA = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page removed · Divoox</title></head><body style="font-family:system-ui,sans-serif;margin:0;padding:48px 16px;text-align:center;color:#101010;background:#fff"><h1>This page no longer exists</h1><p>Esta página ya no existe.</p><p><a href="/docs" style="color:#C20A1A">Divoox Docs</a></p></body></html>`;

/**
 * C-DOCS-404 (12 dic 2026, Gerencia): una dirección de Docs que no existe (/es/docs/zzzz-no-existe)
 * respondía 200 con la portada genérica. Todas las páginas de Docs que existen se prearman al
 * compilar; si la pedida no está, se entrega la página «no encontramos esa página» (con el buscador
 * y el menú de Docs) y el estado 404, para que los buscadores no la guarden.
 */
export const esRutaDeDocs = (ruta: string) => /^(\/es|\/zh)?\/docs\/./.test(ruta);
/** C-FLEX-DOCS-CHINO: Docs en chino (solo las guías de Divoox Flex) vive bajo /zh/docs. */
export const esDocsEnChino = (ruta: string) => ruta === '/zh/docs' || ruta.startsWith('/zh/docs/');
/**
 * La portada de Docs del idioma de la dirección: es el cuerpo del 404. La app, al cargar, ve que la
 * dirección no existe y dibuja «No encontramos esa página» con el buscador (C-DOCS-404). No se
 * prearma una página aparte: el paquete va justo de peso (C-PAQUETE-TOPE).
 */
export const portadaDeDocs = (ruta: string) =>
  `${ruta.startsWith('/es/') ? '/es' : esDocsEnChino(ruta) ? '/zh' : ''}/docs`;

/** A qué raíz cae una ruta de página que no existe como archivo. */
export function raizDeApp(ruta: string): string {
  // C-ENLACE-INVITACION: los enlaces con que una empresa (Flex) o un restaurante (flota propia)
  // invitan a su repartidor son páginas del sitio; si caían en la app Driver salía «página no existe».
  // C-INVITAR-LIDER-UN-PASO: también el enlace personal del líder de una línea (/driver/lead/…).
  if (/^\/driver\/(join|fleet|lead)\//.test(ruta)) return '/';
  // C-CAMIONES-AVISO-DICE-DONDE: las cargas del camionero son la web de Driver en una dirección que la
  // app instalada no reclama (una Driver sin Camiones se quedaría con /driver/…).
  if (cargaDeEnlace(ruta)) return '/driver/';
  for (const base of ['/app', '/driver', '/restaurant'])
    if (ruta === base || ruta.startsWith(`${base}/`)) return `${base}/`;
  return '/';
}

/**
 * C-ENLACES-ABREN-APP (29 nov 2026): los archivos con que iPhone y Android comprueban que divoox.com
 * es de nuestras apps (Universal Links y App Links verificados). JSON, sin redirecciones y sin
 * extensión en el de Apple, como piden los dos. Salen de la pieza única `enlacesApp`.
 */
const CABECERAS_ASOCIACION = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=3600',
  'Access-Control-Allow-Origin': '*',
};
for (const ruta of ['/.well-known/apple-app-site-association', '/apple-app-site-association'])
  app.get(ruta, (c) => c.body(JSON.stringify(asociacionApple()), 200, CABECERAS_ASOCIACION));
app.get('/.well-known/assetlinks.json', (c) =>
  c.body(JSON.stringify(asociacionAndroid()), 200, CABECERAS_ASOCIACION),
);

app.notFound(async (c) => {
  if (c.req.path.startsWith('/datos/'))
    return c.json(
      {
        error: enIdiomaDePeticion(
          'Esta dirección no existe.',
          idiomaDeLaPeticion((n) => c.req.header(n)),
        ),
      },
      404,
    );
  // C-AYUDA-INTERNA (16 nov 2026, Richard): lo que fue la sección pública del equipo de operaciones
  // ya no existe (410, fuera de los buscadores); esas guías viven solo en la ayuda interna.
  if (esDocsInterno(c.req.path))
    return c.html(PAGINA_RETIRADA, 410, {
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'public, max-age=300',
    });
  // C-SIN-JURISDICCIONES-RESTRINGIDAS (15 dic 2026, Stripe): la página de un país o ciudad sancionado
  // (Cuba, Irán, Corea del Norte, Siria, Crimea, Donetsk, Luhansk) ya no existe: 410, nunca 200.
  if (esRutaRestringida(c.req.path))
    return c.html(PAGINA_RETIRADA, 410, {
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'public, max-age=300',
    });
  if (!c.env.ASSETS) return c.text('No encontrado', 404);
  // C-TROZOS-UNA-VEZ: los bloques compartidos de las páginas no son páginas.
  if (c.req.path.startsWith(RUTA_TROZOS)) return c.text('No encontrado', 404);
  const esPagina =
    (c.req.method === 'GET' || c.req.method === 'HEAD') && !/\.[a-z0-9]+$/i.test(c.req.path);
  const esHtml = (c.req.method === 'GET' || c.req.method === 'HEAD') && /\.html$/i.test(c.req.path);
  const pedir = (ruta: string) =>
    c.env.ASSETS!.fetch(
      new Request(new URL(ruta, c.req.url), { method: c.req.method, headers: c.req.raw.headers }),
    );
  /** C-TROZOS-UNA-VEZ: pone el pie y la barra de Docs en la página (null si falta un trozo). */
  let anunciosFechados = false;
  const armarPagina = async (r: Response): Promise<Response | null> => {
    if (c.req.method !== 'GET' || !r.headers.get('content-type')?.includes('text/html')) return r;
    const html = await r.text();
    let cuerpo = html;
    if (tieneTrozos(html)) {
      try {
        cuerpo = await armarTrozos(html, async (nombre) => {
          const t = await c.env.ASSETS!.fetch(
            new Request(new URL(`${CARPETA_PAGINAS}${RUTA_TROZOS}${nombre}`, c.req.url)),
          );
          return t.ok ? t.text() : null;
        });
      } catch (e) {
        console.error('C-TROZOS-UNA-VEZ', c.req.path, e);
        return null;
      }
    }
    const cabeceras = new Headers(r.headers);
    if (cuerpo.includes('data-lz-fecha="')) {
      cuerpo = vigenciaPortada(cuerpo);
      anunciosFechados = cuerpo.includes('data-lz-fecha="');
      cabeceras.delete('etag');
      cabeceras.delete('last-modified');
    }
    cabeceras.delete('content-length');
    return new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: cabeceras });
  };
  const paginaNoDisponible = () =>
    c.text('La página no está disponible en este momento. Intenta de nuevo.', 503, {
      'Retry-After': '30',
      'Cache-Control': 'no-store',
    });
  let res: Response | null = null;
  // C-TUMBITE-REDIRIGE: las páginas viajan en CARPETA_PAGINAS para que la plataforma no las sirva
  // sin pasar por aquí. Se buscan ahí primero; un paquete viejo (o el de la computadora) las trae
  // en la raíz, y entonces se sigue como siempre.
  if (esPagina || esHtml) {
    res = await pedir(`${CARPETA_PAGINAS}${c.req.path}`);
    // C-DOCS-404: una dirección de Docs que no existe no cae en la portada del sitio (daba 200);
    // sigue abajo a su 404 con la portada de Docs.
    if (res.status === 404 && esPagina && !esRutaDeDocs(c.req.path))
      res = await pedir(`${CARPETA_PAGINAS}${raizDeApp(c.req.path)}`);
    // La plataforma ajusta la barra final con 307 («/app» → «/app/»): la persona ve la dirección
    // pública, nunca la carpeta interna.
    const destino = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && destino) {
      const u = new URL(destino, c.req.url);
      if (u.pathname.startsWith(`${CARPETA_PAGINAS}/`)) {
        u.pathname = u.pathname.slice(CARPETA_PAGINAS.length);
        res = new Response(null, {
          status: res.status,
          headers: { location: u.pathname + u.search },
        });
      }
    }
    if (res.status === 404) res = null;
  }
  if (!res) res = await c.env.ASSETS.fetch(c.req.raw);
  // C-DOCS-404: una página de Docs que no existe (o la propia página del 404 pedida a mano).
  if (esPagina && esRutaDeDocs(c.req.path) && res.status === 404) {
    const portada = portadaDeDocs(c.req.path);
    let aviso = await pedir(`${CARPETA_PAGINAS}${portada}`);
    // Un paquete viejo (o el de la computadora) trae las páginas en la raíz; si tampoco, la app web.
    if (!aviso.ok) aviso = await pedir(portada);
    if (!aviso.ok) aviso = await pedir(raizDeApp(c.req.path));
    // C-TROZOS-UNA-VEZ: la portada de Docs viaja con marcas; sale armada también en el 404.
    if (aviso.ok) {
      const armada = await armarPagina(aviso);
      if (!armada) return paginaNoDisponible();
      aviso = armada;
    }
    const noExiste = new Response(aviso.ok ? aviso.body : 'No encontrado', {
      status: 404,
      headers: aviso.ok ? aviso.headers : { 'Content-Type': 'text/plain; charset=utf-8' },
    });
    noExiste.headers.set('X-Robots-Tag', 'noindex, nofollow');
    noExiste.headers.set('Cache-Control', 'public, max-age=60');
    return noExiste;
  }
  if (res.status === 404 && esPagina) {
    // Se pide la raíz «/», no «/index.html»: la plataforma redirige /index.html a / (307)
    // y eso mandaba a la persona a la portada en vez de a la página que pidió.
    // Las apps web viven en /app (cliente), /driver y /restaurant: sus rutas internas caen en su raíz.
    res = await pedir(raizDeApp(c.req.path));
  }
  // C-TROZOS-UNA-VEZ: el pie y la barra de Docs viajan una vez; aquí vuelven a su sitio en la página,
  // con los mismos bytes que antes de la dieta. Sin su trozo, la página no sale a medias.
  if (res.ok) {
    const armada = await armarPagina(res);
    if (!armada) return paginaNoDisponible();
    res = armada;
  }
  let respuesta = new Response(res.body, res);
  // Las conversaciones de tickets (/t/<codigo>) son privadas: ningún buscador las guarda.
  // Igual el viaje compartido (/ride/<codigo>, M6): privado y en vivo.
  // C-NOINDEX-ES: también sus versiones en español (/es/ride/…).
  if (RUTAS_PRIVADAS.some((p) => c.req.path.startsWith(p) || c.req.path.startsWith(`/es${p}`)))
    respuesta.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (esRutaPublica(c.req.path) && res.ok) {
    // Caché de borde para las páginas públicas (sin cookies). El panel nunca se cachea.
    respuesta.headers.set(
      'Cache-Control',
      anunciosFechados ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=3600',
    );
    // La etiqueta canónica dice la dirección de ESTA página (el index.html trae la de la portada
    // para todas; sin esto Google cree que privacidad y términos son copias de la portada).
    respuesta = conCanonica(respuesta, urlCanonica(c.req.path));
  }
  // C-ENLACES-ABREN-APP: en el celular, la página de un enlace de la app ofrece abrirla ahí mismo.
  if (res.ok) respuesta = conAbrirEnApp(respuesta, c.req.path, c.req.url);
  // C-META-MEDICION: el guion de medición (y el píxel de Meta, si está su ID) en cada página pública.
  if (res.ok) respuesta = conMedicion(respuesta, c.req.path, c.env, c.req.url);
  // C-ESTADO-MEDIDO: la página de estado llega con sus datos (nunca se queda en «Cargando…»).
  if (res.ok && esPaginaEstado(c.req.path))
    respuesta = await conEstadoInicial(respuesta, c.req.path, c.env.DB);
  return respuesta;
});

app.route('/datos', geobloqueoRutas);
app.route('/datos/cuentas', cuentas);
// C-RASTRO: antes de las fichas del superadmin (rutas más específicas primero).
// C-WHATSAPP-ENTREGA: el aviso de estados de Meta (firmado; sin sesión).
app.route('/datos', whatsappAviso);
app.route('/datos', bolivarConnectAviso);
app.route('/datos', rastroRutas);
// C-HISTORIAL-COMUNICACIONES: la pestaña «Mensajes» de las fichas (antes de las fichas).
app.route('/datos', comunicacionesRutas);
// C-GASTOS-ENVIOS: la sección «Gastos» del superadmin (solo calcula; nunca frena un envío).
app.route('/datos', gastosRutas);
// C-CAMPANA-PANEL: cómo va la campaña (registros con su origen, aprobados, primer viaje).
app.route('/datos', campanaRutas);
app.route('/datos', clientesNuevosRutas);
// C-MEDIDOR-BASES: la capacidad de cada base (Resumen) y sus topes (Configuración).
app.route('/datos', medidorRutas);
// C-CODIGO-LLEGA: el enlace para confirmar el celular (a una persona o en tanda lenta).
app.route('/datos', verificarCelularAdmin);
app.route('/datos', historialDineroRutas);
app.route('/datos', rezagadosRutas);
app.route('/datos', whatsappFaltaRutas);
// C-WHATSAPP-PEDIDOS: la foto de cada aviso, el interruptor por servicio y ciudad y el tablero.
app.route('/datos', avisosWhatsappRutas);
// C-AVISOS-WEB: suscribirse y darse de baja de los avisos en el navegador.
app.route('/datos/avisos-web', rutasAvisosWeb);
app.route('/datos', gerente);
app.route('/datos', camila);
app.route('/datos', camilaFallos);
// C-CAMILA-AUDITOR: lo que midió el auditor (solo lectura) y su interruptor.
app.route('/datos', auditorRutas);
// C-CASOS-SOPORTE: los casos de soporte de las gerencias (puerta de sesiones, superadmin y «Mis casos»).
app.route('/datos', casosSoporte);
app.route('/datos', catalogo);
app.route('/datos', dinero);
app.route('/datos', diagnostico);
app.route('/datos', ciudadPruebas);
// C-CIUDAD-JUEGO: los robots de la ciudad de pruebas le hablan a esta misma app por dentro.
fijarAppCiudad(app);
app.route('/datos', servicios);
app.route('/datos', ambulancias);
// C-CAMIONES-CLASIFICADOS (26 dic 2026): camiones como avisos clasificados (Venezuela).
app.route('/datos', camiones);
// C-PREGUNTA-CORTA: el interruptor por app y por ciudad (Configuración).
app.route('/datos', preguntaCortaRutas);
// C-SMS-RESPALDO-VIAJE: el interruptor del SMS de respaldo del viaje (Configuración).
app.route('/datos', smsRespaldoRutas);
app.route('/datos', avisameServicio);
// C-BUSCADOR-SIN-RESULTADO: lo que se busca en Docs y no se encuentra (sin datos personales).
app.route('/datos', docsBusquedas);
// C-META-MEDICION: la copia de servidor (API de Conversiones) de los eventos de la web.
app.route('/datos', rutasMedicionMeta);
app.route('/datos', conductorPapeles);
// C-CORREGIR-NOMBRE: el equipo de verificaciones corrige el nombre mal escrito de una cuenta.
app.route('/datos', corregirNombreRutas);
// C-REGISTRO-TODO-EL-PAIS: el lugar donde vive la cuenta y la lista de espera por ciudad.
app.route('/datos', lugarCuenta);
// C-CIUDADES-MUNICIPIOS: el catálogo de ciudades, su penetración y la tabla del Gerente de Zona.
app.route('/datos', ciudadesCatalogoRutas);
app.route('/datos', activacion);
app.route('/datos', negocioKyc);
app.route('/datos', perfilTienda);
app.route('/datos', socios);
app.route('/datos', catalogoFoto);
app.route('/datos', verificacionConductor);
app.route('/datos', serviciosConectados);
app.route('/datos', tasasReferencia);
app.route('/datos', buscar);
app.route('/datos', demanda);
app.route('/datos', avisos);
app.route('/datos', marketing);
// C-AVISOS-GENERALES: «Avisos a conductores» (equipo y Gerente de Zona) y abrir un aviso en Driver.
app.route('/datos', rutasAvisosGenerales);
// C-CONTRATO-FIRMA: los contratos de zona (página pública de firma y su sección del panel).
// C-PAGINA-ESTADO: «Estado público» del superadmin y el aviso de mantenimiento de una publicación.
app.route('/datos', estadoPublicoRutas);
app.route('/datos', contratos);
app.route('/datos', repartidorGrandes);
// C-PERFIL-CONDUCTOR: «Así te ven los pasajeros» (el conductor) y el perfil del conductor del viaje (el pasajero).
app.route('/datos', perfilConductor);
app.route('/datos', viajes);
// C-DIVOOX-ONE: pedir el viaje hablando o escribiendo; usa por dentro las mismas rutas de la app.
app.route('/datos', oneRutas);
usarRaizOne(app);
// C-VIAJES-HISTORIAL: antes que viajesPasajero, para que /viajes/historial no caiga en /viajes/:id.
app.route('/datos', viajesHistorial);
// C-RECIBO-VIAJE: el recibo que se entrega al pasajero (correo, enlace con QR y PDF).
app.route('/datos', reciboViaje);
// C-VIAJE-PROGRAMADO: antes que viajesPasajero, para que /viajes/programados no caiga en /viajes/:id.
app.route('/datos', viajesProgramados);
app.route('/datos', viajesFijos);
app.route('/datos', viajeDirecto);
app.route('/datos', chatViaje);
// C-MODERACION: reportar, bloquear y la bandeja de reportes del equipo.
app.route('/datos', moderacion);
// C-AYUDA-INTERNA: la ayuda del equipo («?» del superadmin), solo con sesión del equipo.
app.route('/datos', ayudaInterna);
// C-VIAJE-PARADAS y C-CARRO-DINAMICA (14 nov 2026).
app.route('/datos', paradasViaje);
app.route('/datos', destinoViaje);
// C-MOVER-RECOGIDA: mover el punto de recogida (una vez, dentro del círculo) y «Llamar» del viaje.
app.route('/datos', recogidaViaje);
app.route('/datos', llamadaViaje);
app.route('/datos', llamadaApp);
app.route('/datos', agenteOfertaRutas);
app.route('/datos', pinMataMapa);
app.route('/datos', pinConSalida);
// C-VIAJE-SIN-PIN: el código del viaje como opción del perfil y «No estoy en el vehículo».
app.route('/datos', viajeSinPin);
app.route('/datos', dinamicaViaje);
// C-CERCA-ANTES-DE-PEDIR: antes que viajesPasajero, para que /viajes/cerca no caiga en /viajes/:id.
app.route('/datos', cercaRutas);
app.route('/datos', viajesPasajero);
// C-PRECIO-ZONA: las etiquetas de ruta del panel (precios fijos de la zona).
app.route('/datos', preciosZona);
// C-TABULADOR-SERVIDOR: el tabulador de cada ciudad (Gerente de Zona y superadmin).
app.route('/datos', tarifasEspeciales);
app.route('/datos', tabuladorZona);
app.route('/datos', listaPrecios);
// C-TABULADOR-SECTORES: la tabla de sectores de cada ciudad (Configuración → Tarifas por país o ciudad).
app.route('/datos', tabuladorSectores);
app.route('/datos', gerenteContacto);
app.route('/datos', grupoZona);
app.route('/datos', metodosPagoZona);
app.route('/datos', encuestasPrecios);
// C-CANCELACION-JUSTA: el tablero de cancelaciones y sus reglas.
app.route('/datos', cancelacionesAdmin);
app.route('/datos', lugaresPropios);
app.route('/datos', medicionesLugares);
app.route('/datos', comidaCiudad);
app.route('/datos', pruebasComidaVe);
app.route('/datos', seguridadViaje);
app.route('/datos', ajustesViaje);
// C-AVISO-ACTUALIZAR: la última versión de cada app en la tienda y la mínima que sirve.
app.route('/datos', versionesApp);
// C-ANUNCIOS-CON-TOPE: qué anuncios internos siguen vivos, su alcance y su interruptor.
app.route('/datos', anunciosInternosRutas);
app.route('/datos', pausaEstadosRutas);
// C-OFERTA-SEGUNDOS-PANEL: los segundos para aceptar un viaje o envío, en Configuración.
app.route('/datos', ofertaSegundosRutas);
app.route('/datos', emergenciaEnCursoMinRutas);
app.route('/datos', ofertaRadioRutas);
app.route('/datos', lugares);
app.route('/datos', tiendas);
// C-AGUA-RECARGA (9 dic 2026): agua en botellón (modo del comercio y las paradas de la recarga).
app.route('/datos', agua);
app.route('/datos', tiendasPeso);
app.route('/datos', interno);
// C-BASE-POR-PAIS fase 3: la mudanza de un estado a su base, paso a paso (solo con MUDANZA_SECRETO).
app.route('/datos', mudanza);
app.route('/datos', pagoComidaRutas);
app.route('/datos', pedidos);
app.route('/datos', operacion);
app.route('/datos', regalos);
app.route('/datos', altaEquipo);
app.route('/datos', ciudadPiloto);
app.route('/datos', zonas);
app.route('/datos', espera);
app.route('/datos', flota);
app.route('/datos', cancelaciones);
app.route('/datos', ciudadesWeb);
app.route('/datos', equipo);
// C-PERMISOS-FINOS (MON-5, 15 nov 2026): equipo interno, invitaciones, «Ver dato» y segundo factor.
app.route('/datos', equipoInterno);
app.route('/datos', segundoFactor);
// C-BUSCADOR-SERIO y C-FILTROS-GUARDADOS (15 nov 2026): el buscador y los filtros del superadmin.
app.route('/datos', buscadorInterno);
// C-FICHA-OPERACION: después de /admin/viajes/tarifas, /ajustes y /dinamica (rutas fijas de arriba).
app.route('/datos', fichaViajeRutas);
// C-RASTREO-VIVO: el mapa en vivo de la ficha del pedido y del viaje (solo lectura).
app.route('/datos', rastreoVivoRutas);
app.route('/datos', preferenciasInternas);
// C-VOZ-BIENVENIDA: la voz de bienvenida de Driver (su interruptor y los audios de los nombres).
app.route('/datos', vozViaje);
app.route('/datos', piloto);
app.route('/datos', cuentaPrueba);
app.route('/datos', informes);
// C-PANEL-ARMAZON: lecturas de los tableros del panel web (nunca escriben).
app.route('/datos', tableroPanel);
app.route('/datos', enVivo);
// C-OPERACION-CIUDAD: la flota de una ciudad ahora (solo lectura).
app.route('/datos', operacionCiudad);
// C-PRUEBA-TIMBRE: una oferta de prueba a cada conductor de una ciudad (no es un viaje).
app.route('/datos', pruebaTimbreRutas);
app.route('/datos', timbreBienvenidaRutas);
// C-CUENTAS-TRABADAS: los conductores aprobados que no pueden trabajar de verdad.
app.route('/datos', cuentasTrabadasRutas);
app.route('/datos', reservasColgadasRutas);
// C-CAMPANA-SE-VACIA: el gesto de abrir cualquier campana («visto hasta», por cuenta).
app.route('/datos', rutasCampana);
app.route('/datos', turnos);
app.route('/datos', grupos);
app.route('/datos', pedidoCompartido);
app.route('/datos', seguridadRepartidor);
// C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: ver, escribir y cerrar la emergencia de un conductor.
app.route('/datos', emergenciasConductor);
app.route('/datos', apiPos);
app.route('/datos', tickets);
app.route('/datos', erroresApp);
// C-TIEMPO-RESPUESTA-OFERTA: cuándo tocó Aceptar o Rechazar y cuánto le tardó la respuesta.
app.route('/datos', tiemposOfertaRutas);
app.route('/datos', franquicias);
app.route('/datos', superadmin);
app.route('/datos', internacional);
app.route('/datos', favoritos);
app.route('/datos', cupones);
app.route('/datos', regalosDivoox);
app.route('/datos', cuponesComida);
app.route('/datos', saldoConductores);
// C-FIADO-RECIBO: el fiado del saldo de conductores y los recibos de cada carga.
app.route('/datos', saldoFiado);
app.route('/datos', regaloTodas);
// C-CUPOS-REGALO-ZONA: los cupos de regalo de campaña por zona (superadmin).
app.route('/datos', cuposCampanaRutas);
app.route('/datos', robotIdentidadRutas);
app.route('/datos', fotoAlConectarRutas);
app.route('/datos', saldoClientes);
// C-PROMO-CONDUCTOR-FUNDADOR: «El Aguinaldo Divoox» (conductor y panel).
app.route('/datos', fundador);
app.route('/datos', programaReferidos);
// C-SOCIO-FLOTA: el Socio de Flota, su código y «Mi flota».
app.route('/datos', socioFlota);
// C-AGENTE-DIVOOX: el panel del agente, «Cobrar en efectivo» del conductor y Dinero → Agentes.
app.route('/datos', agentes);
// C-PALANCAS-GERENTE: los permisos por gerente y los registros de su ciudad.
app.route('/datos', permisosGerenteRutas);
// C-PANICO-PREGUNTA: la pestaña «Pánico» del Gerente de Zona (permiso `panico.zona`).
app.route('/datos', panicoGerente);
// C-KYC-ZONA: la bandeja de Verificaciones del superadmin, recortada a la ciudad del gerente.
app.route('/datos', puenteKycZona);
ponerAppPuente(app);
// C-RETIRO-PAGO-MOVIL: el retiro de ganancias que paga el Gerente de Zona por pago móvil.
app.route('/datos', retirosPagoMovil);
app.route('/datos', creditoConductor);
app.route('/datos', direcciones);
app.route('/datos', fotoPuerta);
app.route('/datos', videosAyuda);
app.route('/datos', restauranteMas);
app.route('/datos', anuncios);
// C-BANNERS: los banners del inicio de la app (lectura pública) y su administrador.
app.route('/datos', banners);
// C-TUTORIALES-VIDEO: los videos tutoriales del «Manual de arranque» (lectura pública y su panel).
app.route('/datos', tutoriales);
app.route('/datos', promociones);
app.route('/datos', modoDestino);
app.route('/datos', plus);
app.route('/datos', tarjetasRegalo);
app.route('/datos', referidos);
app.route('/datos', lineas);
// C-GERENTE-ZONA: Gerentes de Zona (panel) y el acuerdo del gerente en Driver.
app.route('/datos', gerentesZona);
app.route('/datos', postulacionesGerente);
app.route('/datos', stripeAvisos);
app.route('/datos', kyc);
app.route('/datos', cambioFoto);
app.route('/datos', fotos);
app.route('/', media);
app.route('/datos', respaldo);
// C-FLEX-COMPRADOR: el comprador del paquete en la app Divoox (y su conductor en Driver).
app.route('/datos/v1/flex/comprador', flexComprador);
app.route('/datos/v1/flex', flex);
app.route('/datos', finanzasAdmin);
app.route('/datos', comidaQuienPaga);
app.route('/datos', controlDual);
// C-FLEX-RECARGA-LOCAL: lo del equipo bajo /datos/admin/finanzas (perfiles y bitácora del equipo).
app.route('/datos', flexRecargasLocalesAdmin);
app.route('/datos', flexAltaAdmin);
app.route('/datos', excepcionesConciliacion);
// Divoox Rewards · Fase 2: lectura del modo sombra (solo admin y solo en pruebas).
app.route('/datos', rewardsSombra);
app.route('/datos', puntosAdmin);

app.onError(async (err, c) => {
  // Cada mensaje sale en el idioma de quien pidió (el inglés es el principal).
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  if (err instanceof ErrorDatos) {
    // C-SESION-TERMINADA: la sesión vencida va marcada sin dudas (código y cabecera): las apps solo
    // salen con esta marca; cualquier otro 401 (llave de una API, firma) no cierra una sesión.
    if (err.estado === 401 && err.message === SESION_TERMINADA) {
      c.header('x-sesion', 'terminada');
      return c.json(
        {
          error: enIdiomaDePeticion(err.message, idioma),
          campo: err.campo,
          codigo: 'sesion_terminada',
          // C-SESION-OTRO-TELEFONO: por qué terminó, si el servidor la cerró (p. ej. 'otro_telefono').
          ...(c.get('cierre') ? { motivo: c.get('cierre') } : {}),
        },
        401,
      );
    }
    return c.json(
      {
        error: enIdiomaDePeticion(err.message, idioma),
        campo: err.campo,
        ...(err.codigo ? { codigo: err.codigo } : {}),
      },
      err.estado,
    );
  }
  console.error('error no controlado', err);
  // C-ESCUDO-BASE: una saturación no se escribe en la base saturada (cada fila la hundía más): se cuenta
  // en memoria y sale en una fila de resumen por minuto. Los demás errores quedan escritos como siempre.
  if (esBaseOcupada(err)) contarSaturacion(c.req.method, c.req.path);
  // C-ERRORES-VISIBLES: queda escrito para poder diagnosticarlo después (si la base responde).
  else if (c.env.DB)
    await guardarError(
      c.env.DB,
      c.req.method,
      c.req.path,
      err,
      (c.get('usuario') as { id?: string } | null | undefined)?.id ?? null,
    ).catch((e: unknown) => console.error('no se pudo guardar el error', e));
  // C-DINERO-SIN-REFLEJOS: la cuenta se mudó a otra base hace un momento; nada se escribió aquí.
  if (String((err as { message?: unknown } | null)?.message ?? err).includes(CUENTA_EN_OTRA_BASE))
    return c.json(
      {
        error: enIdiomaDePeticion(MENSAJE_CUENTA_EN_OTRA_BASE, idioma),
        codigo: CUENTA_EN_OTRA_BASE,
      },
      409,
    );
  // C-BASE-OCUPADA: la base saturada es pasajera. Se dice así (no «algo salió mal») y con 503: el
  // panel y las apps repiten la lectura una vez, con su propia espera al azar.
  if (esBaseOcupada(err)) {
    // C-ESCUDO-BASE: la espera, al azar entre 2 y 8 s, para que los teléfonos no vuelvan todos juntos.
    c.header('retry-after', reintentarEnSegundos());
    return c.json(
      { error: enIdiomaDePeticion(MENSAJE_BASE_OCUPADA, idioma), codigo: CODIGO_BASE_OCUPADA },
      503,
    );
  }
  return c.json(
    {
      error: enIdiomaDePeticion('Algo salió mal de nuestro lado. Ya lo estamos revisando.', idioma),
    },
    500,
  );
});
