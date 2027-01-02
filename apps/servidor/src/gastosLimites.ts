import { ONE_TOPE_CENTAVOS_DIA, TOPE_BUSQUEDAS_DIA } from '@tumbite/compartido';
import { CANAL_AVISO, leerAjustesAvisos } from './avisosWhatsapp';
import { imagenesDeHoy, topeImagenes } from './banners';
import { leerAjustes } from './camila/memoria';
import { gastoDeHoy } from './camila/modelo';
import { TOPE_ESCUCHA_DIARIO_MICRO } from './camila/percepcion/transcriptor';
import { TOPE_BORRADORES_CENTAVOS } from './casosSoporte/borrador';
import { claveContadorSugerencias, topeSugerenciasDia } from './cuotaBuscador';
import type { Env } from './env';
import { TOPE_RUTAS_CALLES_EMPRESA_DIA } from './flex/rutaCalles';
import type { BaseGasto } from './gastos';
import { TOPE_SMS_GASTOS_DIA, claveSmsGastos } from './gastosAvisos';
import { calculosLlegadaHoy, topeLlegadaDia } from './llegadaEstimada';
import { gastoOneHoy } from './one/gasto';
import { TOPE_RUTAS_MAPA_DIA, claveContadorRutasMapa } from './rutaMapaConductor';
import { TOPE_RUTAS_USUARIO_DIA, consultasRutasHoy, topeRutasDia } from './rutaPorCalles';
import { topeCatalogoMicro } from './rutas/catalogoFoto';
import { TOPE_GOOGLE_SECTOR_DIA } from './sectorPunto';
import { TOPE_PANICO_DIA, TOPE_SMS_LINEAS_DIA } from './sms';
import { smsMasivoDeHoy, topeSmsMasivo } from './smsMasivo';
import { TOPE_RESPALDO_PERSONA_DIA } from './smsRespaldoViaje';
import {
  MAX_ENVIOS_DIA,
  MINUTOS_COLA_CODIGO,
  cupoCodigos,
  gastoHoy,
  presupuestoSmsDia,
} from './telefonoVuelta';
import { contarEnTodas } from './topesGlobales';
import { gastoVerificacionHoy, topeVerificacionMicro } from './verificacionIa';
import { presupuestoWhatsappDia } from './whatsapp';
import { gastoDelDia, leerAjustesWhatsappFalta } from './whatsappFalta';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: «tienes que dejarlo por escrito en alguna parte del panel…
 * es importante para saberlo, porque a veces nos olvidamos de eso») — todos los países. La ÚNICA lista
 * de los límites que nos pusimos y que tocan dinero, con su texto en los dos idiomas.
 *
 * - Los nuestros se LEEN de su constante, su variable o sus ajustes: aquí nunca se copia el número.
 * - Los de Google no se pueden leer solos: van anotados a mano, con la fecha de la última comprobación
 *   (`GOOGLE_COMPROBADO`). Si allá cambia uno, se cambia aquí el número y la fecha.
 * - Lo usado hoy solo sale si tenemos contador. Si no se pudo leer es `null`, nunca cero.
 * Solo lee: no escribe, no frena nada y no cambia ningún límite.
 */
export const GOOGLE_COMPROBADO = '2027-01-01';

type Unidad = 'consultas' | 'usd' | 'mensajes' | 'imagenes' | 'avisos';
export type Cantidad = { n: number; unidad: Unidad; aproximado?: boolean };
type Texto = { nombre: string; siLlega: string; evita: string; donde: string };
export type Limite = {
  id: string;
  grupo: 'mapas' | 'ia' | 'mensajes';
  /** `null`: no se pudo leer. Dos cantidades: frena la que llegue primero. */
  limite: Cantidad[] | null;
  /** `24h` cuenta las últimas 24 horas; `persona`, por día y por persona. */
  periodo: 'dia' | '24h' | 'mes' | 'persona';
  antes?: number;
  /** Cuándo se puso. `antes`: ya existía cuando se armó esta lista. `null`: nadie anotó la fecha. */
  desde: string | null;
  /** Solo en los anotados a mano: la última vez que alguien lo comprobó. */
  comprobado?: string;
  soloAvisa?: true;
  /** Ausente: no hay contador. `null`: no se pudo leer. */
  usado?: Cantidad | null;
  /** Cada estado con base propia lleva su cuenta: `usado` es la del que más va. */
  porEstado?: true;
  es: Texto;
  en: Texto;
};

const GOOGLE = {
  es: 'En la consola de Google Cloud.',
  en: 'In the Google Cloud console.',
};
const PROGRAMA = {
  es: 'No hay botón: lo cambia el equipo que programa.',
  en: 'There is no button: the engineering team changes it.',
};

const hoyUtc = () => new Date().toISOString().slice(0, 10);
const usd = (n: number): Cantidad => ({ n: Math.round(n * 1000) / 1000, unidad: 'usd' });
const deMicro = (micro: number) => usd(micro / 1_000_000);
const consultas = (n: number): Cantidad => ({ n, unidad: 'consultas' });
const mensajes = (n: number): Cantidad => ({ n, unidad: 'mensajes' });
const avisosDeTexto = (n: number): Cantidad => ({ n, unidad: 'avisos' });

/** Una lectura que falla no tumba la lista: queda en el registro y la tarjeta lo dice. */
const probar = <T>(que: string, leer: () => Promise<T>): Promise<T | null> =>
  leer().catch((e: unknown) => {
    console.error(`gastos: no se pudo leer un límite (${que})`, e);
    return null;
  });

export async function limitesPropios(
  env: Env,
  db: D1Database,
  bases: readonly BaseGasto[],
): Promise<Limite[]> {
  /** El estado que más va: cada base frena por su cuenta. */
  const elMayor = (que: string, leer: (b: D1Database) => Promise<number>) =>
    probar(que, async () =>
      Math.max(
        ...(await Promise.all(
          bases.map((b) => (b.db ? leer(b.db) : Promise.reject(new Error('estado sin base')))),
        )),
      ),
    );
  const numero = async (b: D1Database, sql: string, ...valores: unknown[]) =>
    Number(
      (
        await b
          .prepare(sql)
          .bind(...valores)
          .first<{ n: number | null }>()
      )?.n ?? 0,
    );
  const smsDeTipo = (tipo: string) =>
    probar(tipo, () =>
      contarEnTodas(
        env,
        db,
        "SELECT COUNT(*) AS n FROM sms_enviados WHERE tipo = ? AND creado_en >= datetime('now', '-1 day')",
        tipo,
      ),
    );
  const CONTADOR = 'SELECT n FROM contadores WHERE clave = ?';
  const porEstado = bases.length > 1 ? ({ porEstado: true } as const) : {};
  const o = <T>(x: T | null, f: (x: T) => Cantidad) => (x === null ? null : f(x));

  const [
    sugerencias,
    precio,
    mapa,
    llegada,
    sector,
    ajustesCamila,
    camila,
    audios,
    one,
    fotos,
    catalogo,
    borradores,
    banners,
    codigos,
    envios,
    masivo,
    panico,
    lineas,
    avisos,
    avisosHoy,
    falta,
    smsGastos,
  ] = await Promise.all([
    probar('sugerencias', () => numero(db, CONTADOR, claveContadorSugerencias())),
    elMayor('rutas', consultasRutasHoy),
    elMayor('mapa', (b) => numero(b, CONTADOR, claveContadorRutasMapa())),
    elMayor('llegada', calculosLlegadaHoy),
    elMayor('sector', (b) =>
      numero(b, "SELECT COUNT(*) AS n FROM sectores_google WHERE creado_en >= date('now')"),
    ),
    probar('ajustes de Camila', () => leerAjustes(db)),
    probar('Camila', () => gastoDeHoy(db)),
    elMayor('audios', (b) =>
      numero(
        b,
        "SELECT SUM(microdolares) AS n FROM camila_medios WHERE tipo = 'audio' AND creado_en >= date('now')",
      ),
    ),
    probar('Divoox One', () => gastoOneHoy(db)),
    probar('fotos', () => gastoVerificacionHoy(db)),
    probar('catálogo', () =>
      numero(db, 'SELECT SUM(microdolares) AS n FROM catalogo_ia_gasto WHERE dia = ?', hoyUtc()),
    ),
    probar('borradores', () =>
      numero(db, 'SELECT microdolares AS n FROM casos_soporte_gasto WHERE dia = ?', hoyUtc()),
    ),
    probar('banners', () => imagenesDeHoy(db, Date.now())),
    probar('códigos', () => cupoCodigos(env, db)),
    probar('envíos', () => gastoHoy(db, env)),
    probar('SMS a Venezuela', () => smsMasivoDeHoy(db, env)),
    smsDeTipo('equipo_panico'),
    smsDeTipo('equipo_panico_linea'),
    probar('ajustes de avisos', () => leerAjustesAvisos(db)),
    probar('avisos', () =>
      contarEnTodas(
        env,
        db,
        `SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE canal = ? AND creado_en >= date('now')
           AND estado <> 'sin_destino'`,
        CANAL_AVISO,
      ),
    ),
    probar('recordatorios', async () => {
      const ajustes = await leerAjustesWhatsappFalta(db);
      return { ajustes, usado: await gastoDelDia(db, ajustes).catch(() => null) };
    }),
    probar('SMS de gastos', () => numero(db, CONTADOR, claveSmsGastos())),
  ]);

  /** Uno de los que se ponen en la consola de Google, anotado a mano. */
  const google = (
    id: string,
    x: Pick<Limite, 'limite' | 'es' | 'en'> & Partial<Limite>,
  ): Limite => ({
    id: `google-${id}`,
    grupo: 'mapas',
    periodo: 'dia',
    desde: 'antes',
    comprobado: GOOGLE_COMPROBADO,
    ...x,
  });

  return [
    google('cercanos', {
      limite: [consultas(300)],
      antes: 75_000,
      desde: '2027-01-01',
      es: {
        nombre: 'Google: lugares cercanos',
        siLlega:
          'Un viaje con destino fuera de nuestras ciudades dice «prueba otra vez» hasta el día siguiente. El sector de la oferta y los lugares populares pueden salir vacíos.',
        evita: 'La consulta de mapas más cara que usamos, disparada por un error o un abuso.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: nearby places',
        siLlega:
          'A trip to a destination outside our cities says “try again” until the next day. The area shown on the offer and popular places may come up empty.',
        evita: 'A runaway bill on the most expensive map request we use, from a bug or abuse.',
        donde: GOOGLE.en,
      },
    }),
    google('texto', {
      limite: [consultas(300)],
      antes: 75_000,
      desde: '2027-01-01',
      es: {
        nombre: 'Google: búsqueda por texto',
        siLlega:
          'Un sector nuevo del tabulador queda sin punto en el mapa, por revisar. El pasajero no nota nada.',
        evita: 'Que cargar muchos sectores de una vez dispare la cuenta.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: text search',
        siLlega:
          'A new area in the fare table is left without a point on the map, to be reviewed. Riders notice nothing.',
        evita: 'Loading many areas at once from running up the bill.',
        donde: GOOGLE.en,
      },
    }),
    google('fotos', {
      limite: [consultas(100)],
      antes: 175_000,
      desde: '2027-01-01',
      es: {
        nombre: 'Google: fotos de lugares',
        siLlega: 'Nada: hoy no usamos estas fotos en ninguna pantalla.',
        evita: 'Un cobro por algo que no usamos.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: place photos',
        siLlega: 'Nothing: no screen uses these photos today.',
        evita: 'A charge for something we do not use.',
        donde: GOOGLE.en,
      },
    }),
    google('sugerencias', {
      limite: [consultas(topeSugerenciasDia(env))],
      usado: o(sugerencias, (n) => ({ ...consultas(n), aproximado: true })),
      es: {
        nombre: 'Google: sugerencias al escribir una dirección',
        siLlega:
          'El buscador deja de sugerir direcciones hasta el día siguiente. Siguen saliendo los lugares propios y se puede marcar el punto en el mapa. Antes, al 70 %, sale un correo al equipo.',
        evita: 'Que las búsquedas de direcciones disparen la cuenta.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: suggestions while typing an address',
        siLlega:
          'The search box stops suggesting addresses until the next day. Our own places still show up and people can set the point on the map. Before that, at 70%, the team gets an email.',
        evita: 'Address searches from running up the bill.',
        donde: GOOGLE.en,
      },
    }),
    google('lugar', {
      limite: [consultas(1000)],
      es: {
        nombre: 'Google: detalle de la dirección elegida',
        siLlega:
          'Al tocar una sugerencia de Google dice «No pudimos buscar la dirección. Marca el punto en el mapa.» Los lugares propios siguen funcionando.',
        evita: 'Que elegir direcciones una y otra vez dispare la cuenta.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: details of the chosen address',
        siLlega:
          'Tapping a Google suggestion says the address could not be found and asks to set the point on the map. Our own places keep working.',
        evita: 'Repeated address picks from running up the bill.',
        donde: GOOGLE.en,
      },
    }),
    google('rutas', {
      limite: [consultas(8000)],
      es: {
        nombre: 'Google: rutas',
        siLlega:
          'Nadie ve un error: el precio, el mapa y la hora de llegada pasan a calcularse con nuestra fórmula. Es difícil llegar: nuestros propios topes de rutas, aquí abajo, frenan mucho antes.',
        evita: 'Es la segunda barrera, por si falla la nuestra.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: routes',
        siLlega:
          'Nobody sees an error: the price, the map and the arrival time switch to our own formula. It is hard to reach: our own route limits, below, stop much earlier.',
        evita: 'It is the second barrier, in case ours fails.',
        donde: GOOGLE.en,
      },
    }),
    google('gasto', {
      limite: [usd(50)],
      periodo: 'mes',
      desde: null,
      soloAvisa: true,
      es: {
        nombre: 'Google: aviso de gasto del mes',
        siLlega:
          'Llega un correo al 50, 90 y 100 %. Solo avisa: no corta nada, y Google sigue cobrando si se pasa.',
        evita: 'Enterarnos tarde, cuando ya llegó la factura.',
        donde: GOOGLE.es,
      },
      en: {
        nombre: 'Google: monthly spending alert',
        siLlega:
          'An email arrives at 50, 90 and 100%. It only alerts: it stops nothing, and Google keeps charging past it.',
        evita: 'Finding out late, once the invoice arrives.',
        donde: GOOGLE.en,
      },
    }),
    {
      id: 'rutas-precio',
      grupo: 'mapas',
      limite: [consultas(topeRutasDia(env))],
      periodo: 'dia',
      desde: '2026-11-13',
      usado: o(precio, consultas),
      ...porEstado,
      es: {
        nombre: 'Rutas por calles para el precio',
        siLlega:
          'El precio del viaje se calcula con la distancia estimada por fórmula. Nadie ve un error.',
        evita: 'Pagar una ruta por cada precio que se mira. Lo comparten los viajes y Divoox Flex.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Street routes for pricing',
        siLlega:
          'The trip price is worked out from the distance estimated by formula. Nobody sees an error.',
        evita: 'Paying for a route every time a price is viewed. Trips and Divoox Flex share it.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'rutas-mapa',
      grupo: 'mapas',
      limite: [consultas(TOPE_RUTAS_MAPA_DIA)],
      periodo: 'dia',
      desde: '2026-12-17',
      usado: o(mapa, consultas),
      ...porEstado,
      es: {
        nombre: 'Línea de la ruta en el mapa del conductor',
        siLlega: 'El conductor ve una línea recta en lugar de la ruta por las calles.',
        evita: 'Pagar por redibujar la ruta muchas veces.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Route line on the driver’s map',
        siLlega: 'The driver sees a straight line instead of the route along the streets.',
        evita: 'Paying to redraw the route many times.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'llegada',
      grupo: 'mapas',
      limite: [consultas(topeLlegadaDia(env))],
      periodo: 'dia',
      desde: '2026-11-16',
      usado: o(llegada, consultas),
      ...porEstado,
      es: {
        nombre: 'Hora de llegada con tráfico',
        siLlega:
          'La hora de llegada se estima con nuestra fórmula, sin el tráfico del momento. Le llega un correo al equipo.',
        evita: 'Una de las consultas más caras, que se repite durante todo el viaje.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Arrival time with traffic',
        siLlega:
          'The arrival time is estimated with our formula, without live traffic. The team gets an email.',
        evita: 'One of the most expensive requests, which repeats throughout the trip.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'sector',
      grupo: 'mapas',
      limite: [consultas(TOPE_GOOGLE_SECTOR_DIA)],
      periodo: 'dia',
      desde: '2026-12-16',
      usado: o(sector, consultas),
      ...porEstado,
      es: {
        nombre: 'Sector del viaje en la oferta',
        siLlega: 'La oferta dice solo la ciudad, sin el sector.',
        evita: 'Que los sectores gasten ellos solos las consultas de lugares cercanos.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Trip area shown on the offer',
        siLlega: 'The offer shows only the city, without the area.',
        evita: 'Areas from using up the nearby places requests on their own.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'busquedas-persona',
      grupo: 'mapas',
      limite: [consultas(TOPE_BUSQUEDAS_DIA)],
      periodo: 'persona',
      desde: '2026-11-17',
      es: {
        nombre: 'Búsquedas de dirección por teléfono',
        siLlega:
          'En ese teléfono el buscador de destino deja de preguntar por hoy. Quedan los lugares recientes, los populares y fijar el punto en el mapa.',
        evita: 'Que un solo teléfono gaste las sugerencias de todos.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Address searches per phone',
        siLlega:
          'On that phone the destination search stops for the day. Recent places, popular places and setting the point on the map still work.',
        evita: 'A single phone from using up everyone’s suggestions.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'rutas-persona',
      grupo: 'mapas',
      limite: [consultas(TOPE_RUTAS_USUARIO_DIA)],
      periodo: 'persona',
      desde: '2026-11-13',
      es: {
        nombre: 'Rutas para el precio por pasajero',
        siLlega:
          'A ese pasajero el precio se le calcula por fórmula el resto del día. No ve ningún error.',
        evita: `Que una sola persona gaste las rutas de todos. Cada empresa de Divoox Flex tiene el suyo: ${TOPE_RUTAS_CALLES_EMPRESA_DIA} al día.`,
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Pricing routes per rider',
        siLlega:
          'That rider’s prices are worked out by formula for the rest of the day. They see no error.',
        evita: `A single person from using up everyone’s routes. Each Divoox Flex company has its own: ${TOPE_RUTAS_CALLES_EMPRESA_DIA} per day.`,
        donde: PROGRAMA.en,
      },
    },

    {
      id: 'ia-camila',
      grupo: 'ia',
      limite: ajustesCamila && [usd(ajustesCamila.topeDiarioCentavos / 100)],
      periodo: 'dia',
      desde: '2026-11-18',
      usado: o(camila, (g) => deMicro(g.microdolares)),
      es: {
        nombre: 'Camila: respuestas de soporte',
        siLlega:
          'Camila sigue contestando, pero solo con las guías y las respuestas aprobadas, hasta el día siguiente.',
        evita: 'Que una ola de mensajes vacíe el saldo prepago.',
        donde: 'En este panel: «Camila», pestaña «Ajustes».',
      },
      en: {
        nombre: 'Camila: support replies',
        siLlega:
          'Camila keeps replying, but only from the guides and approved answers, until the next day.',
        evita: 'A wave of messages from draining the prepaid balance.',
        donde: 'In this dashboard: “Camila,” “Settings” tab.',
      },
    },
    {
      id: 'ia-audios',
      grupo: 'ia',
      limite: [deMicro(TOPE_ESCUCHA_DIARIO_MICRO)],
      periodo: 'dia',
      desde: '2026-12-26',
      usado: o(audios, deMicro),
      ...porEstado,
      es: {
        nombre: 'Camila: notas de voz',
        siLlega: 'Camila deja de escuchar notas de voz hasta el día siguiente. Lo escrito sigue.',
        evita: 'Que audios largos o repetidos disparen el gasto.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Camila: voice notes',
        siLlega:
          'Camila stops listening to voice notes until the next day. Written messages continue.',
        evita: 'Long or repeated audio from driving up spending.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'ia-one',
      grupo: 'ia',
      limite: [usd(ONE_TOPE_CENTAVOS_DIA / 100)],
      periodo: 'dia',
      desde: '2026-12-13',
      usado: o(one, (g) => deMicro(g.microdolares)),
      es: {
        nombre: 'Divoox One',
        siLlega: 'Se apaga con un mensaje amable hasta el día siguiente.',
        evita: 'Que muchas conversaciones a la vez vacíen el saldo prepago.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Divoox One',
        siLlega: 'It turns off with a friendly message until the next day.',
        evita: 'Many conversations at once from draining the prepaid balance.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'ia-fotos',
      grupo: 'ia',
      limite: [deMicro(topeVerificacionMicro(env))],
      periodo: 'dia',
      desde: '2026-11-19',
      usado: o(fotos, (g) => deMicro(g.microdolares)),
      es: {
        nombre: 'Revisión de fotos y documentos',
        siLlega: 'Las fotos que falten las revisa una persona del equipo.',
        evita: 'Pagar de más un día de muchos registros.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Photo and document review',
        siLlega: 'A team member reviews the remaining photos.',
        evita: 'Overspending on a day with many sign-ups.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'ia-catalogo',
      grupo: 'ia',
      limite: [deMicro(topeCatalogoMicro(env))],
      periodo: 'dia',
      desde: '2026-11-29',
      usado: o(catalogo, deMicro),
      es: {
        nombre: 'Lectura de menús, productos y listas de precios',
        siLlega: 'El comercio escribe sus productos a mano hasta el día siguiente.',
        evita: 'Que una carga muy grande gaste sin freno.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Reading menus, products and price lists',
        siLlega: 'The store enters its products by hand until the next day.',
        evita: 'A very large upload from spending without a stop.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'ia-borradores',
      grupo: 'ia',
      limite: [usd(TOPE_BORRADORES_CENTAVOS / 100)],
      periodo: 'dia',
      desde: '2026-12-30',
      usado: o(borradores, deMicro),
      es: {
        nombre: 'Borradores para los casos de soporte',
        siLlega: 'No se prepara el borrador: el equipo escribe la respuesta.',
        evita: 'Gastar de más un día de muchos casos.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Drafts for support cases',
        siLlega: 'No draft is prepared: the team writes the reply.',
        evita: 'Overspending on a day with many cases.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'ia-banners',
      grupo: 'ia',
      limite: [{ n: topeImagenes(env), unidad: 'imagenes' }],
      periodo: 'dia',
      desde: '2026-11-17',
      usado: o(banners, (b) => ({ n: b.imagenes, unidad: 'imagenes' })),
      es: {
        nombre: 'Imágenes creadas para los banners',
        siLlega: 'No se crean más por hoy. La imagen se puede subir a mano.',
        evita: 'Gastar sin fin probando imágenes.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Images generated for banners',
        siLlega: 'No more are generated today. An image can still be uploaded by hand.',
        evita: 'Endless spending on trial images.',
        donde: PROGRAMA.en,
      },
    },

    {
      id: 'sms-codigos',
      grupo: 'mensajes',
      limite: [usd(presupuestoSmsDia(env))],
      periodo: '24h',
      desde: '2026-11-22',
      usado: o(envios, (g) => usd(g.smsUsd)),
      es: {
        nombre: 'Códigos por mensaje de texto',
        siLlega:
          'Los códigos salen solo por WhatsApp. Si tampoco se puede, la persona entra sin código.',
        evita:
          'Que alguien pida códigos en masa y nos los cobren. Cuenta todos los mensajes de texto del día.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Codes by text message',
        siLlega: 'Codes go out only on WhatsApp. If that fails too, people get in without a code.',
        evita:
          'Someone requesting codes in bulk at our expense. It counts every text sent that day.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'whatsapp-codigos',
      grupo: 'mensajes',
      limite: [usd(presupuestoWhatsappDia(env))],
      periodo: '24h',
      desde: '2026-11-22',
      usado: o(envios, (g) => usd(g.whatsappUsd)),
      es: {
        nombre: 'Códigos por WhatsApp',
        siLlega:
          'Los códigos salen solo por mensaje de texto. Si tampoco se puede, la persona entra sin código.',
        evita: 'Que alguien pida códigos en masa y nos los cobren.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Codes on WhatsApp',
        siLlega:
          'Codes go out only by text message. If that fails too, people get in without a code.',
        evita: 'Someone requesting codes in bulk at our expense.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'codigos',
      grupo: 'mensajes',
      limite: codigos && [mensajes(codigos.tope)],
      periodo: '24h',
      desde: '2026-12-12',
      usado: o(codigos, (c) => mensajes(c.usados)),
      es: {
        nombre: 'Códigos en total',
        siLlega: `La cuenta nueva espera su código hasta ${MINUTOS_COLA_CODIGO} minutos; después entra sin él.`,
        evita: 'Un abuso de códigos. Este tope sube solo si hay muchas cuentas nuevas.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Codes in total',
        siLlega: `A new account waits up to ${MINUTOS_COLA_CODIGO} minutes for its code; after that it gets in without one.`,
        evita: 'Code abuse. This limit rises by itself when there are many new accounts.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'codigos-persona',
      grupo: 'mensajes',
      limite: [mensajes(MAX_ENVIOS_DIA)],
      periodo: 'persona',
      desde: '2026-11-01',
      es: {
        nombre: 'Códigos por cuenta',
        siLlega: 'A esa cuenta no se le mandan más códigos ese día.',
        evita: 'Que una sola cuenta pida códigos sin parar.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Codes per account',
        siLlega: 'That account gets no more codes that day.',
        evita: 'A single account from requesting codes nonstop.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'sms-venezuela',
      grupo: 'mensajes',
      limite: [mensajes(topeSmsMasivo(env))],
      periodo: '24h',
      desde: '2026-11-22',
      usado: o(masivo, mensajes),
      es: {
        nombre: 'Mensajes de texto a Venezuela',
        siLlega:
          'No salen más mensajes de texto a Venezuela por ese proveedor. Si WhatsApp tampoco puede, nadie queda trancado esperando un código.',
        evita: 'Gastar de una vez el saldo comprado.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Text messages to Venezuela',
        siLlega:
          'No more texts go to Venezuela through that provider. If WhatsApp cannot send either, nobody is left stuck waiting for a code.',
        evita: 'Spending the purchased balance all at once.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'whatsapp-avisos',
      grupo: 'mensajes',
      limite: avisos && [mensajes(avisos.topeDiario), usd(avisos.presupuestoDiaUsd)],
      periodo: 'dia',
      desde: '2026-11-30',
      usado: o(avisosHoy, mensajes),
      es: {
        nombre: 'Avisos de pedidos por WhatsApp',
        siLlega:
          'Los avisos de pedidos dejan de salir por WhatsApp hasta el día siguiente. El pedido sigue igual en la app.',
        evita: 'Una factura alta de mensajes un día de muchos pedidos.',
        donde: 'En este panel: «Configuración», «Avisos de pedidos por WhatsApp».',
      },
      en: {
        nombre: 'Order updates on WhatsApp',
        siLlega:
          'Order updates stop going out on WhatsApp until the next day. The order continues as usual in the app.',
        evita: 'A high message bill on a day with many orders.',
        donde: 'In this dashboard: “Settings,” “Order updates on WhatsApp.”',
      },
    },
    {
      id: 'whatsapp-falta',
      grupo: 'mensajes',
      limite: falta && [mensajes(falta.ajustes.topeDiario), usd(falta.ajustes.presupuestoDiaUsd)],
      periodo: '24h',
      desde: '2026-11-25',
      usado: o(falta?.usado ?? null, (g) => mensajes(g.mensajes)),
      es: {
        nombre: 'Recordatorios de lo que falta, por WhatsApp',
        siLlega: 'No salen más recordatorios a quien dejó su registro a medias.',
        evita: 'Gastar de más en recordatorios.',
        donde: 'En este panel: «Configuración», «WhatsApp: lo que le falta».',
      },
      en: {
        nombre: 'Reminders of what is missing, on WhatsApp',
        siLlega: 'No more reminders go to people who left their sign-up unfinished.',
        evita: 'Overspending on reminders.',
        donde: 'In this dashboard: “Settings,” “WhatsApp: what is missing.”',
      },
    },
    {
      id: 'sms-panico',
      grupo: 'mensajes',
      limite: [mensajes(TOPE_PANICO_DIA)],
      periodo: '24h',
      desde: '2026-11-16',
      usado: o(panico, mensajes),
      es: {
        nombre: 'Mensajes de texto del botón de pánico',
        siLlega: 'No salen más mensajes de texto de pánico al equipo hasta que baje la cuenta.',
        evita: 'Un envío en cadena por un error o una broma.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Panic button text messages',
        siLlega: 'No more panic texts go to the team until the count drops.',
        evita: 'A chain of messages caused by a bug or a prank.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'sms-emergencia-equipos',
      grupo: 'mensajes',
      limite: [mensajes(TOPE_SMS_LINEAS_DIA)],
      periodo: '24h',
      desde: '2026-11-19',
      usado: o(lineas, mensajes),
      es: {
        nombre: 'Mensajes de texto de emergencia a los equipos',
        siLlega: 'No salen más de estos mensajes de texto hasta que baje la cuenta.',
        evita: 'Un envío en cadena por un error o una broma.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Emergency text messages to teams',
        siLlega: 'No more of these texts go out until the count drops.',
        evita: 'A chain of messages caused by a bug or a prank.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'sms-respaldo',
      grupo: 'mensajes',
      limite: [mensajes(TOPE_RESPALDO_PERSONA_DIA)],
      periodo: 'persona',
      desde: '2026-12-16',
      es: {
        nombre: 'Mensajes de texto de respaldo del viaje',
        siLlega: 'A esa persona no le sale otro mensaje de texto de respaldo ese día.',
        evita: 'Pagar muchos mensajes por la misma persona.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Backup trip text messages',
        siLlega: 'That person gets no more backup texts that day.',
        evita: 'Paying for many messages to the same person.',
        donde: PROGRAMA.en,
      },
    },
    {
      id: 'sms-gastos',
      grupo: 'mensajes',
      limite: [avisosDeTexto(TOPE_SMS_GASTOS_DIA)],
      periodo: 'dia',
      desde: '2027-01-01',
      usado: o(smsGastos, avisosDeTexto),
      es: {
        nombre: 'Mensajes de texto de los avisos de «Gastos»',
        siLlega:
          'Los demás avisos del día llegan solo por correo. Cuenta avisos, no mensajes: cada uno le llega a todo el equipo que recibe lo de dinero.',
        evita: 'Que avisar del gasto sea otro gasto.',
        donde: PROGRAMA.es,
      },
      en: {
        nombre: 'Text messages for “Costs” alerts',
        siLlega:
          'The rest of that day’s alerts arrive only by email. It counts alerts, not texts: each one goes to everyone on the team who gets money alerts.',
        evita: 'Spending alerts from becoming another expense.',
        donde: PROGRAMA.en,
      },
    },
  ];
}
