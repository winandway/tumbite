import { Hono } from 'hono';
import { z } from 'zod';
import {
  AYUDANTES_DE_CARGA,
  type AcuerdoPorAceptar,
  type CargaMia,
  type CargaPublicada,
  type ConfigCamiones,
  FOTOS_POR_CARGA,
  LARGO_ENCARGADO,
  LARGO_LUGAR,
  LARGO_MENSAJE,
  LARGO_QUE_LLEVA,
  type Mudanza,
  PAISES_CAMIONES,
  PISO_MAXIMO,
  type RespuestaDeCamion,
  aE164,
  cargaVigente,
  conHora,
  diaLegible,
  esHora,
  formatearMonto,
  nombreDeCamion,
  precioDeReferencia,
  primerNombre,
  pagoQueToca,
  partesDePago,
  ESTADOS_GUIA,
  type EstadoGuia,
  TIPOS_DE_CAMION,
  TIPOS_DE_CARGA,
  type TipoDeCamion,
  type TipoDeCarga,
  lineaDeGuia,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { bloqueo, bloqueoEntre } from '../rutas/moderacion';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  type Punto,
  camionesPorCiudad,
  ciudadCorrecta,
  ciudadDeEntrega,
  ciudadesCercanas,
  ciudadesComo,
  destinos,
  estadoSiSeSabe,
  puntoDe,
} from './anillos';
import { avisarA, avisarCarga } from './avisos';
import { barriosDe, buscarBarrios } from './barrios';
import {
  agregarDocumento,
  documentosDe,
  enlaceDeDocumento,
  quitarDocumento,
  verConEnlace,
  verDocumento,
} from './documentos';
import {
  type FilaAcuerdo,
  type Idioma,
  SQL_ACUERDO,
  SQL_ACUERDO_A_LA_VISTA,
  abiertoEn,
  acuerdoDelHilo,
  acuerdoPorId,
  acuerdoPublico,
  venceCarga,
  camionDelConductor,
  camionPorId,
  camionesDeLaZona,
  camionesPorIds,
  desdeFuera,
  exigirAbierto,
  exigirRutaDelAcuerdo,
  exigirRutaPermitida,
  idiomaDe,
  leerConfig,
  relojDe,
  aMs,
  type Zona,
  SQL_FLETE_VIVO,
  sqlMensajeALaVista,
  sqlSinBloqueo,
  zonaDe,
  exigirDiaDeFlete,
} from './comun';
import { sqlCamionALaVista, sqlMismoLado } from './lados';
import { llamadasDe } from './llamada';
import { SQL_FOTOS_PUBLICAS, clavesDe, leerImagen, servirFoto } from './fotos';
import {
  exigirSusFotos,
  ponerFotos,
  quitarFotoSuelta,
  subirFotoDeCarga,
  verFotoDeCarga,
} from './fotosCarga';
import {
  type FilaCarga,
  bloquearEnHilo,
  cargaPorId,
  escribirEnHilo,
  apartarComision,
  asegurarApartada,
  exigirComision,
  liberarSinTumbar,
  exigirSinCelular,
  rutaDe,
  encargadosDe,
  hayHilo,
  leerHilo,
  mudanzaDe,
} from './trato';
import { acuerdoALaVista, kilometrosDe, lugaresALaVista, rutaALaVista } from './lugarALaVista';
import { comisionDeReferencia, medirRuta } from './referencia';
import { CuerpoProblema, contarProblema } from './problemas';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
 * cualquier país. Lo que hace el cliente: ver los camiones de una ciudad, publicar su carga una vez,
 * leer los precios que le contestan, hablar por el chat, aceptar el acuerdo, seguir la franja y
 * calificar. No hay cobros: el flete se lo pagan entre ellos.
 */
export const camionesCliente = new Hono<{ Bindings: Env; Variables: Variables }>();

/** «lunes 28 de diciembre, 8:00 a. m», para cerrar una frase con su propio punto. */
const cuandoEs = (a: FilaAcuerdo, idioma: 'es' | 'en') =>
  conHora(
    diaLegible(a.dia, idioma),
    a.mudanza ? (JSON.parse(a.mudanza) as Mudanza).hora : null,
    idioma,
  ).replace(/\.$/, '');

const sinCache = (c: { header: (n: string, v: string) => void }) =>
  c.header('cache-control', 'private, no-store');

// ---------------------------------------------------------------- directorio

/** Las ciudades donde hay Camiones. Sirve desde cualquier país: el cliente escoge la ciudad. */
camionesCliente.get('/camiones/ciudades', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const marcas = PAISES_CAMIONES.map(() => '?').join(', ');
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, z.lat, z.lng, z.zona_horaria AS zonaHoraria FROM zonas z
        WHERE z.activa = 1 AND z.pais IN (${marcas})
          AND (EXISTS (SELECT 1 FROM servicios_zona sz WHERE sz.zona_id = z.id AND sz.servicio_id = 'camiones' AND sz.estado = 'disponible')
            OR EXISTS (SELECT 1 FROM servicios_prueba sx WHERE sx.zona_id = z.id AND sx.servicio_id = 'camiones'))
        ORDER BY z.nombre LIMIT 60`,
    )
    .bind(...PAISES_CAMIONES)
    .all<{
      id: string;
      nombre: string;
      pais: string;
      lat: number;
      lng: number;
      zonaHoraria: string;
    }>();
  const abiertas: typeof results = [];
  for (const zona of results) if (await abiertoEn(db, zona.id, u?.id ?? null)) abiertas.push(zona);
  const cuantos = await camionesPorCiudad(db, u?.id ?? null);
  const idioma = idiomaDe(c);
  sinCache(c);
  return c.json({
    // La pantalla de publicar lo usa para decir, antes de publicar, que puede pagar un familiar.
    desdeFuera: desdeFuera(c),
    // Primero donde hay camiones, de más a menos; empatadas, por nombre (así vienen de la consulta).
    ciudades: abiertas
      .map((zona) => ({
        ...zona,
        estado: estadoSiSeSabe(zona, idioma),
        camiones: cuantos.get(zona.id) ?? 0,
      }))
      .sort((a, b) => b.camiones - a.camiones),
  });
});

camionesCliente.get('/camiones', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const zonaId = String(c.req.query('zona') ?? '').slice(0, 64);
  const zona = zonaId ? await zonaDe(db, zonaId) : null;
  sinCache(c);
  if (!zona || !(await abiertoEn(db, zona.id, u?.id ?? null)))
    return c.json({ zona: null, abierto: false, camiones: [] });
  const cfg = await leerConfig(db);
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre },
    abierto: true,
    camiones: await camionesDeLaZona(db, zona.id, cfg, idiomaDe(c), u?.id ?? null),
  });
});

/** Una foto del aviso de un camión: pública desde que el equipo la aprueba. */
camionesCliente.get('/camiones/:id/fotos/:foto', async (c) => {
  const f = await base(c)
    .prepare(
      `SELECT ${SQL_FOTOS_PUBLICAS('f')} AS fotos, ${sqlMismoLado('d.zona_id', "''")} AS deTodos
         FROM camiones_fichas f JOIN repartidores d ON d.usuario_id = f.conductor_id
        WHERE f.vehiculo_id = ?1 AND f.visible = 1 AND ${sqlCamionALaVista('d.zona_id', 'f.conductor_id', '?2')}
          AND NOT EXISTS (SELECT 1 FROM contenido_oculto o WHERE o.tipo = 'ficha_camion' AND o.ref = f.vehiculo_id)`,
    )
    .bind(c.req.param('id'), c.get('usuario')?.id ?? '')
    .first<{ fotos: string; deTodos: number }>();
  // La de un camión de prueba nunca queda en una caché de todos.
  return servirFoto(c.env, clavesDe(f?.fotos), c.req.param('foto'), f?.deTodos === 1);
});

/**
 * C-CAMIONES-BARRIOS: los barrios de una ciudad con Camiones mientras se escribe. No toca la base de más. Va
 * ANTES de `/camiones/:id`, que si no se queda con la palabra «barrios».
 */
camionesCliente.get('/camiones/barrios', limiteIntentos(240, 60_000), async (c) => {
  exigir(c);
  const zona = await zonaDe(base(c), c.req.query('zona') ?? '');
  const texto = (c.req.query('q') ?? '').slice(0, LARGO_LUGAR);
  const barrios = zona ? buscarBarrios(await barriosDe(c.env, zona), texto) : [];
  sinCache(c);
  return c.json({ barrios: barrios.map(({ nombre, punto }) => ({ nombre, punto })) });
});

const numeroDe = (x: string | undefined, tope: number) => {
  const n = Number(x);
  return x && Number.isFinite(n) && Math.abs(n) <= tope ? n : null;
};

/**
 * C-CAMIONES-ASISTENTE: a cuántos camiones les va a llegar («Enviar a los 3 camiones»). Se cuenta con la
 * misma lista del aviso, sin avisarle a nadie y sin escribir. También va antes de `/camiones/:id`.
 */
camionesCliente.get('/camiones/alcance', limiteIntentos(120, 60_000), async (c) => {
  const u = exigir(c);
  const db = base(c);
  const q = c.req.query();
  const enviada = await zonaDe(db, q.zona ?? '');
  if (!enviada) throw new ErrorDatos('Elige la ciudad donde se recoge la carga.', 'zonaId', 422);
  const recogida = puntoDe(numeroDe(q.rLat, 90), numeroDe(q.rLng, 180));
  const entrega = puntoDe(numeroDe(q.eLat, 90), numeroDe(q.eLng, 180));
  const cfg = await leerConfig(db);
  const ciudades = recogida || entrega ? await ciudadesComo(db, enviada) : [];
  const otra = ciudadCorrecta(ciudades, enviada, recogida);
  const zona = (otra && (await zonaDe(db, otra.id))) || enviada;
  await exigirAbierto(db, zona.id, u.id);
  const tipo = TIPOS_DE_CAMION.find((t) => t === q.tipo) ?? null;
  const cuantos = async (tipoCamion: TipoDeCamion | null) =>
    (
      await destinos(db, cfg, zona, {
        id: '',
        clienteId: u.id,
        pesoKg: numeroDe(q.peso, 60_000) || null,
        tipoCamion,
        camionId: null,
        va: { recogida, zonaEntregaId: ciudadDeEntrega(ciudades, entrega, cfg)?.id ?? null },
      })
    ).length;
  const camiones = await cuantos(tipo);
  sinCache(c);
  return c.json({ camiones, deCualquiera: tipo ? await cuantos(null) : camiones });
});

/** C-CAMIONES-ASISTENTE: las fotos de lo que lleva. Privadas; ver `fotosCarga.ts`. */
camionesCliente.post('/camiones/fotos-de-carga', limiteIntentos(30, 60_000), async (c) => {
  const u = exigir(c);
  const f = await subirFotoDeCarga(base(c), u.id, c.req.query('subida'), await leerImagen(c));
  return c.json({ id: f.id }, f.nueva ? 201 : 200);
});
camionesCliente.get('/camiones/fotos-de-carga/:id', async (c) =>
  verFotoDeCarga(c.env, base(c), c.req.param('id'), exigir(c).id),
);
camionesCliente.delete('/camiones/fotos-de-carga/:id', async (c) => {
  await quitarFotoSuelta(c.env, base(c), c.req.param('id'), exigir(c).id);
  return c.json({ ok: true });
});

camionesCliente.get('/camiones/:id', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const cfg = await leerConfig(db);
  const r = await camionPorId(db, c.req.param('id'), cfg, idiomaDe(c), u?.id ?? null);
  if (!r || !(await abiertoEn(db, r.camion.zonaId, u?.id ?? null)))
    throw new ErrorDatos('Ese camión ya no está disponible.', undefined, 404);
  sinCache(c);
  return c.json({ camion: r.camion });
});

// ---------------------------------------------------------------- publicar la carga

const coord = (tope: number) => z.number().finite().min(-tope).max(tope).optional();
const CAMPOS_ENCARGADO = {
  nombre: z.string().trim().max(LARGO_ENCARGADO).default(''),
  telefono: z.string().trim().max(30).default(''),
};
const CuerpoCarga = z
  .object({
    zonaId: z.string().trim().min(1).max(64),
    queLleva: z.string().trim().min(3, 'Cuéntanos qué vas a llevar.').max(LARGO_QUE_LLEVA),
    recoger: z.string().trim().min(3, 'Escribe dónde se recoge la carga.').max(LARGO_LUGAR),
    entregar: z.string().trim().min(3, 'Escribe dónde se entrega la carga.').max(LARGO_LUGAR),
    dia: z.string().trim().max(10),
    recogerLat: coord(90),
    recogerLng: coord(180),
    entregarLat: coord(90),
    entregarLng: coord(180),
    zonaEntregaId: z.string().trim().max(64).optional(),
    /** Peso aproximado en kilos: con él, solo se avisa a los camiones que pueden llevarla. */
    pesoKg: z.number().int().min(1).max(60_000).optional(),
    /** C-CAMIONES-MUDANZA: las dos preguntas opcionales. */
    quienCarga: z.enum(['cliente', 'conductor']).nullish(),
    pisoRecoger: z.number().int().min(0).max(PISO_MAXIMO).nullish(),
    pisoEntregar: z.number().int().min(0).max(PISO_MAXIMO).nullish(),
    /** C-CAMIONES-PERMISOS: de un toque, y tampoco obliga a nada. */
    tipoCarga: z.enum(TIPOS_DE_CARGA).nullish(),
    guia: z.enum(ESTADOS_GUIA).nullish(),
    /** C-CAMIONES-ASISTENTE: también opcionales; lo que una app de antes no manda queda como estaba. */
    ayudantes: z.number().int().min(0).max(AYUDANTES_DE_CARGA).nullish(),
    ascensorRecoger: z.boolean().nullish(),
    ascensorEntregar: z.boolean().nullish(),
    tipoCamion: z.enum(TIPOS_DE_CAMION).nullish(),
    fotos: z.array(z.string().max(64)).max(FOTOS_POR_CARGA).nullish(),
    /** C-CAMIONES-HORA: «HH:MM»; vacía la quita y sin mandarla queda la que tenía. */
    hora: z
      .string()
      .trim()
      .refine((h) => !h || esHora(h), 'Escribe la hora así: 8:00.')
      .nullish(),
    /** C-CAMIONES-ENCARGADO: igual, lo que no se manda queda como estaba. */
    recibeRecoger: z.object(CAMPOS_ENCARGADO).strict().nullish(),
    recibeEntregar: z.object(CAMPOS_ENCARGADO).strict().nullish(),
    /** Solo cuando el cliente abrió un camión y tocó «Avisarle que lo necesito». */
    camionId: z.string().trim().max(64).optional(),
  })
  .strict();

/** Solo se guarda cómo va la guía si a ese tipo de carga le puede hacer falta una. */
const guiaDe = (d: { tipoCarga?: TipoDeCarga | null; guia?: EstadoGuia | null }) =>
  lineaDeGuia(d.tipoCarga, 'es') ? (d.guia ?? null) : null;

/** Las columnas del asistente: el ascensor solo cuenta de un piso para arriba. */
const columnasAsistente = (d: DatosCarga) => {
  const ascensor = (piso: number | null | undefined, hay: boolean | null | undefined) =>
    piso && hay != null ? Number(hay) : null;
  return {
    quien: d.ayudantes == null ? (d.quienCarga ?? null) : d.ayudantes > 0 ? 'conductor' : null,
    ayudantes: d.ayudantes ?? null,
    ascensorRecoger: ascensor(d.pisoRecoger, d.ascensorRecoger),
    ascensorEntregar: ascensor(d.pisoEntregar, d.ascensorEntregar),
  };
};

const sigueVigente = (f: FilaCarga, cfg: ConfigCamiones, hoy: string) =>
  cargaVigente({ dia: f.dia, creadaMs: aMs(f.creado_en) }, Date.now(), hoy, cfg);

function cargaPublica(f: FilaCarga & { ciudad: string; zonaHoraria: string }, cfg: ConfigCamiones) {
  const vigente = sigueVigente(f, cfg, relojDe(f.zonaHoraria).hoy);
  const carga: CargaPublicada = {
    id: f.id,
    queLleva: f.que_lleva,
    recoger: f.recoger,
    entregar: f.entregar,
    dia: f.dia,
    estado: f.estado === 'abierta' && !vigente ? 'vencida' : f.estado,
    ciudad: f.ciudad,
    zonaId: f.zona_id,
    camionId: f.camion_id,
    avisados: f.avisados,
    avisadosFuera: f.avisados_fuera,
    pesoKg: f.peso_kg,
    ...mudanzaDe(f),
    creadaEn: f.creado_en,
    venceEn: new Date(venceCarga(f, f.zonaHoraria, cfg)).toISOString(),
    zonaHoraria: f.zonaHoraria,
  };
  return carga;
}

type DatosCarga = z.infer<typeof CuerpoCarga>;

/** Las cuatro columnas de quien recibe: el teléfono en E.164 y sin nada de contacto en el nombre. */
function columnasEncargados(d: DatosCarga, pais: string) {
  const una = (e: DatosCarga['recibeRecoger'], campo: string) => {
    if (e?.nombre) exigirSinCelular({ [campo]: e.nombre });
    const telefono = e?.telefono ? aE164(e.telefono, pais) : null;
    if (e?.telefono && !telefono)
      throw new ErrorDatos('Revisa el teléfono de quien recibe al camión.', campo, 422);
    return [e?.nombre || null, telefono];
  };
  return [...una(d.recibeRecoger, 'recibeRecoger'), ...una(d.recibeEntregar, 'recibeEntregar')];
}

/**
 * Lo que tiene que cumplir una carga al publicarla y al cambiarla. La ciudad la decide el punto de
 * recogida: si cae en otra ciudad nuestra, la carga es de esa (y ahí se cuenta el día y la comisión).
 */
async function revisarCarga(db: D1Database, cfg: ConfigCamiones, d: DatosCarga, yo: string) {
  exigirRutaPermitida(d);
  const enviada = await zonaDe(db, d.zonaId);
  if (!enviada) throw new ErrorDatos('Elige la ciudad donde se recoge la carga.', 'zonaId', 422);
  const recogida = puntoDe(d.recogerLat, d.recogerLng);
  const entrega = puntoDe(d.entregarLat, d.entregarLng);
  const ciudades = recogida || entrega ? await ciudadesComo(db, enviada) : [];
  const otra = ciudadCorrecta(ciudades, enviada, recogida);
  const zona = (otra && (await zonaDe(db, otra.id))) || enviada;
  await exigirAbierto(db, zona.id, yo);
  exigirDiaDeFlete(d.dia, relojDe(zona.zonaHoraria).hoy);
  exigirSinCelular({ queLleva: d.queLleva, recoger: d.recoger, entregar: d.entregar });
  return {
    zona,
    ciudadCorregida: zona.id === enviada.id ? null : { zonaId: zona.id, nombre: zona.nombre },
    va: {
      recogida,
      // Manda el punto; la ciudad que diga la app solo vale si no hay punto.
      zonaEntregaId: entrega
        ? (ciudadDeEntrega(ciudades, entrega, cfg)?.id ?? null)
        : d.zonaEntregaId || null,
    },
  };
}

/** C-CAMIONES-SOLO-SECTOR: lo que verá el conductor de esas dos direcciones. */
const sectoresDe = async (
  env: Env,
  db: D1Database,
  zona: Zona,
  va: { recogida: { lat: number; lng: number } | null; zonaEntregaId: string | null },
  d: { recoger: string; entregar: string; entregarLat?: number; entregarLng?: number },
) =>
  lugaresALaVista(env, db, {
    zona,
    zonaEntrega: va.zonaEntregaId ? await zonaDe(db, va.zonaEntregaId) : null,
    recogida: va.recogida,
    entrega: puntoDe(d.entregarLat, d.entregarLng),
    recoger: d.recoger,
    entregar: d.entregar,
  });

/** A cuántos camiones les llegó y, si a ninguno, las ciudades más cercanas que sí tienen. */
async function alcanceDe(
  db: D1Database,
  zona: Zona,
  g: {
    avisados: number;
    avisadosFuera: number;
    recogida: Punto | null;
    pesoKg: number | null;
    tipoCamion?: TipoDeCamion | null;
    sinCamiones: boolean;
  },
  yo: string,
  idioma: Idioma,
) {
  return {
    avisados: g.avisados,
    avisadosFuera: g.avisadosFuera,
    sinCamiones: g.sinCamiones,
    ciudadesCercanas: g.sinCamiones
      ? await ciudadesCercanas(db, zona, g.recogida, g.pesoKg, yo, idioma, g.tipoCamion)
      : [],
  };
}

/** Las cargas de esa persona que siguen abiertas de verdad (las vencidas no le gastan el cupo). */
async function cargasAbiertas(db: D1Database, clienteId: string, cfg: ConfigCamiones) {
  const { results } = await db
    .prepare(
      `SELECT g.*, z.zona_horaria AS zonaHoraria FROM camiones_cargas g JOIN zonas z ON z.id = g.zona_id
        WHERE g.cliente_id = ? AND g.estado = 'abierta' AND g.creado_en > datetime('now', ?) LIMIT 100`,
    )
    .bind(clienteId, `-${cfg.diasAbierta} days`)
    .all<FilaCarga & { zonaHoraria: string }>();
  return results.filter((g) => sigueVigente(g, cfg, relojDe(g.zonaHoraria).hoy));
}

/**
 * Publica una carga y avisa a los camiones. `repetidaDe` es la carga vencida o cerrada de la que sale:
 * dos toques seguidos no la publican dos veces, devuelven la misma.
 */
async function publicarCarga(
  env: Env,
  db: D1Database,
  u: { id: string; nombre: string },
  d: DatosCarga,
  idioma: Idioma,
  repetidaDe: string | null = null,
) {
  const cfg = await leerConfig(db);
  const { zona, ciudadCorregida, va } = await revisarCarga(db, cfg, d, u.id);
  const hechas = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM camiones_cargas WHERE cliente_id = ? AND creado_en > datetime('now', '-1 day')",
    )
    .bind(u.id)
    .first<{ n: number }>();
  if (Number(hechas?.n ?? 0) >= cfg.cargasPorClienteDia)
    throw new ErrorDatos(
      'Ya publicaste varias cargas hoy. Revisa las respuestas que te llegaron.',
      undefined,
      429,
    );
  if ((await cargasAbiertas(db, u.id, cfg)).length >= cfg.cargasAbiertasPorCliente)
    throw new ErrorDatos(
      'Ya tienes varias cargas abiertas. Cierra una o contrata un camión para publicar otra.',
      undefined,
      429,
    );
  let camionId: string | null = null;
  if (d.camionId) {
    // El camión puede ser de otra ciudad: el cliente lo escogió a él.
    const r = await camionPorId(db, d.camionId, cfg, idioma, u.id);
    if (!r) throw new ErrorDatos('Ese camión ya no está disponible.', 'camionId', 404);
    if (r.conductorId === u.id)
      throw new ErrorDatos('Ese camión es tuyo. Elige otro.', 'camionId', 422);
    if (
      d.pesoKg &&
      !(await camionDelConductor(db, r.conductorId, cfg, 'es', r.camion.id, d.pesoKg))
    )
      throw new ErrorDatos(
        'Ese camión no puede con ese peso. Elige uno más grande o publica tu carga para todos.',
        'pesoKg',
        422,
      );
    camionId = r.camion.id;
  }
  const id = nuevoId();
  const recibe = columnasEncargados(d, zona.pais);
  await exigirSusFotos(db, u.id, d.fotos);
  const mas = columnasAsistente(d);
  // A un camión escogido por su ficha no se le pide otro tipo.
  const tipoCamion = camionId ? null : (d.tipoCamion ?? null);
  const sector = await sectoresDe(env, db, zona, va, d);
  const puesta = await db
    .prepare(
      `INSERT INTO camiones_cargas (id, cliente_id, zona_id, que_lleva, recoger, recoger_lat, recoger_lng,
         entregar, entregar_lat, entregar_lng, zona_entrega_id, dia, camion_id, peso_kg, repetida_de,
         quien_carga, piso_recoger, piso_entregar, tipo_carga, guia, recoger_sector, entregar_sector, hora,
         recibe_recoger_nombre, recibe_recoger_tel, recibe_entregar_nombre, recibe_entregar_tel,
         ayudantes, ascensor_recoger, ascensor_entregar, tipo_camion, ruta_m)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22,
              ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31,
              -- Publicada otra vez es la misma ruta: no se vuelve a preguntar.
              (SELECT x.ruta_m FROM camiones_cargas x WHERE x.id = ?15)
        WHERE ?15 IS NULL OR NOT EXISTS (SELECT 1 FROM camiones_cargas x
                WHERE x.repetida_de = ?15 AND x.dia = ?12 AND x.estado = 'abierta')`,
    )
    .bind(
      id,
      u.id,
      zona.id,
      d.queLleva,
      d.recoger,
      va.recogida?.lat ?? null,
      va.recogida?.lng ?? null,
      d.entregar,
      d.entregarLat ?? null,
      d.entregarLng ?? null,
      va.zonaEntregaId,
      d.dia,
      camionId,
      d.pesoKg ?? null,
      repetidaDe,
      mas.quien,
      d.pisoRecoger ?? null,
      d.pisoEntregar ?? null,
      d.tipoCarga ?? null,
      guiaDe(d),
      sector.recoger,
      sector.entregar,
      d.hora || null,
      ...recibe,
      mas.ayudantes,
      mas.ascensorRecoger,
      mas.ascensorEntregar,
      tipoCamion,
    )
    .run();
  if (Number(puesta.meta.changes) === 0) return null;
  if (d.fotos?.length)
    // La carga ya está: una copia que falle no la frena ni la deja sin avisar.
    await ponerFotos(env, db, u.id, id, d.fotos).catch((e: unknown) =>
      console.error('camiones: las fotos de la carga', id, String(e)),
    );
  await medirRuta(env, db, cfg, zona, id);
  // La carga ya quedó publicada: los avisos no la frenan (y si fallan, no se dice que no hay camiones).
  const guardada = (await cargaPorId(db, id)) as FilaCarga;
  const salio = await avisarCarga(env, db, cfg, zona, {
    id,
    clienteId: u.id,
    cliente: primerNombre(u.nombre),
    queLleva: d.queLleva,
    aLaVista: { es: rutaALaVista(guardada, 'es'), en: rutaALaVista(guardada, 'en') },
    km: kilometrosDe(guardada),
    dia: d.dia,
    hora: d.hora || null,
    pesoKg: d.pesoKg ?? null,
    tipoCamion,
    camionId,
    va,
  }).catch((e: unknown) => {
    console.error('camiones: avisar la carga', String(e));
    return null;
  });
  return {
    id,
    ciudadCorregida,
    ...(await alcanceDe(
      db,
      zona,
      {
        avisados: salio?.avisados ?? 0,
        avisadosFuera: salio?.avisadosFuera ?? 0,
        recogida: va.recogida,
        pesoKg: d.pesoKg ?? null,
        tipoCamion,
        sinCamiones: salio?.avisados === 0 && !camionId,
      },
      u.id,
      idioma,
    )),
  };
}

camionesCliente.post('/camiones/cargas', async (c) => {
  const u = exigir(c);
  const d = await leerCuerpo(c, CuerpoCarga);
  return c.json(await publicarCarga(c.env, base(c), u, d, idiomaDe(c)), 201);
});

const TOPE_MIAS = 30;

/** C-CAMIONES-DOS-LADOS: con la carga abierta, solo cuentan los precios de su lado (`g` la carga, `r` el precio). */
const SQL_PRECIO_DE_SU_LADO = `(g.estado != 'abierta' OR ${sqlMismoLado('g.zona_id', 'r.conductor_id')})`;

/** Sus últimas cargas y, además, todas las que tienen un flete vivo, por viejas que sean. */
camionesCliente.get('/camiones/cargas/mias', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const cfg = await leerConfig(db);
  const idioma = idiomaDe(c);
  const { results } = await db
    .prepare(
      `SELECT g.*, z.nombre AS ciudad, z.zona_horaria AS zonaHoraria,
              t.precio, t.moneda, t.carroceria, co.nombre AS conductor,
              (SELECT COUNT(*) FROM camiones_respuestas r WHERE r.carga_id = g.id AND r.estado = 'enviada'
                  AND ${sqlSinBloqueo('g.cliente_id', 'r.conductor_id')} AND ${SQL_PRECIO_DE_SU_LADO}) AS respuestas,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = g.id AND m.de = 'conductor' AND m.leido_en IS NULL
                  AND ${sqlMensajeALaVista('m')} AND ${sqlSinBloqueo('g.cliente_id', 'm.conductor_id')}) AS sinLeer
         FROM camiones_cargas g JOIN zonas z ON z.id = g.zona_id
         LEFT JOIN camiones_acuerdos t ON t.carga_id = g.id AND t.estado = 'aceptado'
         LEFT JOIN usuarios co ON co.id = t.conductor_id
        WHERE g.id IN (SELECT id FROM (SELECT x.id FROM camiones_cargas x WHERE x.cliente_id = ?1
                         ORDER BY x.creado_en DESC, x.rowid DESC LIMIT ${TOPE_MIAS})
                       UNION SELECT a.carga_id FROM camiones_acuerdos a WHERE a.cliente_id = ?1 AND ${SQL_FLETE_VIVO})
        ORDER BY g.creado_en DESC, g.rowid DESC`,
    )
    .bind(u.id)
    .all<
      FilaCarga & {
        ciudad: string;
        zonaHoraria: string;
        respuestas: number;
        sinLeer: number;
        precio: number | null;
        moneda: string | null;
        carroceria: string | null;
        conductor: string | null;
      }
    >();
  sinCache(c);
  return c.json({
    cargas: results.map((f): CargaMia => ({
      ...cargaPublica(f, cfg),
      respuestas: Number(f.respuestas),
      sinLeer: Number(f.sinLeer),
      precio: f.precio,
      moneda: f.moneda,
      conductor: f.precio === null ? null : primerNombre(f.conductor),
      camion: f.precio === null ? null : nombreDeCamion(f.carroceria, idioma),
    })),
  });
});

async function cargaDelCliente(db: D1Database, id: string, clienteId: string) {
  const g = await cargaPorId(db, id);
  if (!g || g.cliente_id !== clienteId)
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  return g;
}

/**
 * El acuerdo que está esperando que el cliente lo acepte: el más reciente de los que hoy se pueden
 * aceptar. Uno con un cambio pedido no espera al cliente, espera al conductor.
 */
async function acuerdoPorAceptar(
  db: D1Database,
  cargaId: string,
  hoy: string,
  idioma: Idioma,
): Promise<AcuerdoPorAceptar | null> {
  const a = await db
    .prepare(
      `SELECT a.conductor_id AS conductorId, co.nombre, a.carroceria, a.precio
         FROM camiones_acuerdos a JOIN usuarios co ON co.id = a.conductor_id
        WHERE a.carga_id = ? AND a.estado = 'propuesto' AND a.dia >= ? AND ${SQL_ACUERDO_A_LA_VISTA}
        ORDER BY a.creado_en DESC, a.rowid DESC LIMIT 1`,
    )
    .bind(cargaId, hoy)
    .first<{ conductorId: string; nombre: string; carroceria: string; precio: number }>();
  return (
    a && {
      conductorId: a.conductorId,
      conductor: primerNombre(a.nombre),
      camion: nombreDeCamion(a.carroceria, idioma),
      precio: a.precio,
    }
  );
}

camionesCliente.get('/camiones/cargas/:id', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma: Idioma = idiomaDe(c);
  const g = await cargaDelCliente(db, c.req.param('id'), u.id);
  const [cfg, zona] = await Promise.all([leerConfig(db), zonaDe(db, g.zona_id)]);
  const { results } = await db
    .prepare(
      `SELECT r.conductor_id AS conductorId, r.vehiculo_id AS vehiculoId, r.precio, r.moneda, r.actualizado_en AS enviadaEn,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = r.carga_id AND m.conductor_id = r.conductor_id
                  AND m.de = 'conductor' AND m.leido_en IS NULL AND ${sqlMensajeALaVista('m')}) AS sinLeer
         FROM camiones_respuestas r JOIN camiones_cargas g ON g.id = r.carga_id
        WHERE r.carga_id = ?1 AND r.estado = 'enviada' AND ${sqlSinBloqueo('r.conductor_id', '?2')}
          AND ${SQL_PRECIO_DE_SU_LADO}
        ORDER BY r.precio, r.actualizado_en LIMIT 60`,
    )
    .bind(g.id, u.id)
    .all<{
      conductorId: string;
      vehiculoId: string;
      precio: number;
      moneda: string;
      enviadaEn: string;
      sinLeer: number;
    }>();
  const camiones = await camionesPorIds(
    db,
    results.map((r) => r.vehiculoId),
    cfg,
    idioma,
  );
  const respuestas: RespuestaDeCamion[] = [];
  for (const r of results) {
    const camion = camiones.get(r.vehiculoId);
    if (!camion) continue;
    respuestas.push({
      conductorId: r.conductorId,
      conductor: camion.conductor,
      camion,
      estrellas: camion.estrellas,
      calificaciones: camion.calificaciones ?? 0,
      precio: r.precio,
      moneda: r.moneda,
      enviadaEn: r.enviadaEn,
      sinLeer: Number(r.sinLeer),
    });
  }
  // El camión al que le avisó (aunque todavía no conteste), para que pueda abrir el chat con él.
  const avisado = g.camion_id ? await camionPorId(db, g.camion_id, cfg, idioma, u.id) : null;
  const acuerdo = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.carga_id = ? AND a.estado IN ('propuesto', 'cambio_pedido', 'aceptado')
         AND ${SQL_ACUERDO_A_LA_VISTA}
       ORDER BY (a.estado = 'aceptado') DESC, a.creado_en DESC LIMIT 1`,
    )
    .bind(g.id)
    .first<FilaAcuerdo>();
  const carga = cargaPublica(
    { ...g, ciudad: zona?.nombre ?? '', zonaHoraria: zona?.zonaHoraria ?? 'UTC' },
    cfg,
  );
  const esperando = carga.estado === 'abierta' && !acuerdo;
  const comisionPb =
    zona && g.ruta_m && carga.estado === 'abierta'
      ? await comisionDeReferencia(db, cfg, zona)
      : null;
  const alcance = zona
    ? await alcanceDe(
        db,
        zona,
        {
          avisados: g.avisados,
          avisadosFuera: g.avisados_fuera,
          recogida: puntoDe(g.recoger_lat, g.recoger_lng),
          pesoKg: g.peso_kg,
          tipoCamion: g.tipo_camion,
          sinCamiones: esperando && !g.camion_id && g.avisados === 0 && !respuestas.length,
        },
        u.id,
        idioma,
      )
    : {
        avisados: g.avisados,
        avisadosFuera: g.avisados_fuera,
        sinCamiones: false,
        ciudadesCercanas: [],
      };
  sinCache(c);
  return c.json({
    carga,
    ...alcance,
    // C-CAMIONES-REFERENCIA: una guía por su ruta; null = no se dice nada.
    referencia:
      zona && comisionPb !== null
        ? precioDeReferencia(
            {
              metros: g.ruta_m,
              pesoKg: g.peso_kg,
              carroceria: avisado?.camion.carroceria,
              comisionPb,
              moneda: zona.moneda,
            },
            cfg,
          )
        : null,
    respuestas,
    avisado: avisado ? { conductorId: avisado.conductorId, camion: avisado.camion } : null,
    // Le avisó a un camión y todavía no contesta: el nombre del camión, sin datos del conductor.
    sinContestar:
      esperando && avisado && !results.some((r) => r.conductorId === avisado.conductorId)
        ? [avisado.camion.nombre]
        : [],
    acuerdo: acuerdo ? acuerdoPublico(acuerdo, idioma, 'cliente', cfg) : null,
    acuerdoPorAceptar:
      acuerdo && carga.estado === 'abierta'
        ? await acuerdoPorAceptar(db, g.id, relojDe(zona?.zonaHoraria ?? 'UTC').hoy, idioma)
        : null,
    // Para cambiarla desde cualquier teléfono sin perderlos. Van aquí y no en `carga`: son del dueño.
    puntoRecoger: puntoDe(g.recoger_lat, g.recoger_lng),
    puntoEntregar: puntoDe(g.entregar_lat, g.entregar_lng),
    zonaEntregaId: g.zona_entrega_id,
    encargados: encargadosDe(g),
  });
});

const yaNoEstaAbierta = (g: FilaCarga | null) =>
  g?.estado === 'contratada'
    ? new ErrorDatos('Esa carga ya tiene un camión contratado.', undefined, 409)
    : g?.estado === 'cerrada'
      ? new ErrorDatos('Esa carga ya no está abierta.', undefined, 409)
      : new ErrorDatos('Esa carga ya venció. Publícala otra vez con el día nuevo.', undefined, 409);

/** La carga de ese cliente con su ciudad, si sigue abierta y vigente. */
async function cargaAbierta(db: D1Database, id: string, clienteId: string, cfg: ConfigCamiones) {
  const g = await cargaDelCliente(db, id, clienteId);
  const zona = await zonaDe(db, g.zona_id);
  if (!zona || g.estado !== 'abierta' || !sigueVigente(g, cfg, relojDe(zona.zonaHoraria).hoy))
    throw yaNoEstaAbierta(g);
  return { g, zona };
}

/** Los datos de una carga ya guardada, como los manda la app. */
const datosDe = (g: FilaCarga): DatosCarga => ({
  zonaId: g.zona_id,
  queLleva: g.que_lleva,
  recoger: g.recoger,
  entregar: g.entregar,
  dia: g.dia,
  recogerLat: g.recoger_lat ?? undefined,
  recogerLng: g.recoger_lng ?? undefined,
  entregarLat: g.entregar_lat ?? undefined,
  entregarLng: g.entregar_lng ?? undefined,
  zonaEntregaId: g.zona_entrega_id ?? undefined,
  pesoKg: g.peso_kg ?? undefined,
  ...mudanzaDe(g),
  recibeRecoger: encargadosDe(g).recoger,
  recibeEntregar: encargadosDe(g).entregar,
});

/** Publicar otra vez una carga vencida o cerrada: los mismos datos con un día nuevo. */
camionesCliente.post('/camiones/cargas/:id/repetir', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma = idiomaDe(c);
  const { dia } = await leerCuerpo(c, z.object({ dia: z.string().trim().max(10) }).strict());
  const g = await cargaDelCliente(db, c.req.param('id'), u.id);
  if (g.estado === 'contratada') throw yaNoEstaAbierta(g);
  const cfg = await leerConfig(db);
  const zona = await zonaDe(db, g.zona_id);
  if (g.estado === 'abierta' && sigueVigente(g, cfg, relojDe(zona?.zonaHoraria ?? 'UTC').hoy))
    throw new ErrorDatos('Esa carga sigue abierta. Puedes cambiarle el día.', undefined, 409);
  const yaPuesta = () =>
    db
      .prepare(
        "SELECT * FROM camiones_cargas WHERE repetida_de = ? AND dia = ? AND estado = 'abierta' LIMIT 1",
      )
      .bind(g.id, dia)
      .first<FilaCarga>();
  let misma = await yaPuesta();
  if (!misma) {
    // Si el camión al que le avisó ya no está o ya no puede con el peso, sale para todos.
    const suCamion = g.camion_id ? await camionPorId(db, g.camion_id, cfg, idioma, u.id) : null;
    const puede =
      suCamion &&
      (await camionDelConductor(
        db,
        suCamion.conductorId,
        cfg,
        idioma,
        suCamion.camion.id,
        g.peso_kg,
      ));
    const nueva = await publicarCarga(
      c.env,
      db,
      u,
      { ...datosDe(g), dia, camionId: puede ? puede.id : undefined },
      idioma,
      g.id,
    );
    if (nueva) return c.json(nueva, 201);
    misma = await yaPuesta();
  }
  if (!misma) throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  return c.json({
    id: misma.id,
    ciudadCorregida: null,
    ...(await alcanceDe(
      db,
      (await zonaDe(db, misma.zona_id)) as Zona,
      {
        avisados: misma.avisados,
        avisadosFuera: misma.avisados_fuera,
        recogida: puntoDe(misma.recoger_lat, misma.recoger_lng),
        pesoKg: misma.peso_kg,
        tipoCamion: misma.tipo_camion,
        sinCamiones: misma.avisados === 0 && !misma.camion_id,
      },
      u.id,
      idioma,
    )),
  });
});

/** Lo que necesita `avisarCarga` de una carga que ya está guardada. */
const paraAvisar = (g: FilaCarga, cliente: string) => ({
  id: g.id,
  clienteId: g.cliente_id,
  cliente: primerNombre(cliente),
  queLleva: g.que_lleva,
  aLaVista: { es: rutaALaVista(g, 'es'), en: rutaALaVista(g, 'en') },
  km: kilometrosDe(g),
  dia: g.dia,
  hora: g.hora,
  pesoKg: g.peso_kg,
  tipoCamion: g.tipo_camion,
  camionId: g.camion_id,
  va: { recogida: puntoDe(g.recoger_lat, g.recoger_lng), zonaEntregaId: g.zona_entrega_id },
});

/** Vuelve a mirar a quién le sirve una carga que cambió, y dice a cuántos les llegó en total. */
async function avisarCambiada(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  id: string,
  u: { id: string; nombre: string },
  idioma: Idioma,
) {
  const g = (await cargaPorId(db, id)) as FilaCarga;
  const salio = await avisarCarga(env, db, cfg, zona, paraAvisar(g, u.nombre)).catch(
    (e: unknown) => {
      console.error('camiones: avisar la carga', String(e));
      return null;
    },
  );
  const avisados = g.avisados + (salio?.avisados ?? 0);
  return alcanceDe(
    db,
    zona,
    {
      avisados,
      avisadosFuera: g.avisados_fuera + (salio?.avisadosFuera ?? 0),
      recogida: puntoDe(g.recoger_lat, g.recoger_lng),
      pesoKg: g.peso_kg,
      tipoCamion: g.tipo_camion,
      sinCamiones: salio !== null && avisados === 0 && !g.camion_id,
    },
    u.id,
    idioma,
  );
}

/**
 * C-CAMIONES-SEGUIR-LA-CARGA: a cuántos camiones MÁS les llegaría si la abre a todos. Se cuenta con la
 * misma lista del aviso y no le avisa a nadie.
 */
camionesCliente.get('/camiones/cargas/:id/otros', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const cfg = await leerConfig(db);
  const { g, zona } = await cargaAbierta(db, c.req.param('id'), u.id, cfg);
  const lista = await destinos(db, cfg, zona, { ...paraAvisar(g, u.nombre), camionId: null });
  const { results } = await db
    .prepare(
      "SELECT conductor_id AS id FROM camiones_avisos WHERE carga_id = ? AND canal = 'aviso'",
    )
    .bind(g.id)
    .all<{ id: string }>();
  const yaSaben = new Set(results.map((r) => r.id));
  sinCache(c);
  return c.json({ otros: lista.filter((d) => !yaSaben.has(d.id)).length });
});

/** Abrir a todos la carga que iba para un solo camión: su conversación con él no se pierde. */
camionesCliente.post('/camiones/cargas/:id/abrir', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const cfg = await leerConfig(db);
  const { g, zona } = await cargaAbierta(db, c.req.param('id'), u.id, cfg);
  exigirRutaPermitida(rutaDe(g));
  await exigirAbierto(db, zona.id, u.id);
  const r = await db
    .prepare(
      `UPDATE camiones_cargas SET camion_id = NULL, actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'abierta' AND camion_id IS NOT NULL`,
    )
    .bind(g.id)
    .run();
  if (Number(r.meta.changes) === 0 && g.camion_id)
    throw yaNoEstaAbierta(await cargaPorId(db, g.id));
  return c.json({
    id: g.id,
    ...(await avisarCambiada(c.env, db, cfg, zona, g.id, u, idiomaDe(c))),
  });
});

/**
 * Cambiar una carga abierta. Los que ya contestaron se enteran y pueden volver a poner su precio; las
 * tarjetas de acuerdo que llevaban los datos viejos dejan de valer; y se avisa a los camiones a los que
 * ahora les sirve. Guardar sin cambiar nada no molesta a nadie.
 */
async function cambiarCarga(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  u: { id: string; nombre: string },
  g: FilaCarga,
  d: DatosCarga,
  idioma: Idioma,
) {
  const { zona, ciudadCorregida, va } = await revisarCarga(db, cfg, d, u.id);
  // Una app de antes no manda la hora ni quién recibe: no se borran.
  const hora = d.hora === undefined ? g.hora : d.hora || null;
  const suyos = encargadosDe(g);
  const recibe = columnasEncargados(
    {
      ...d,
      recibeRecoger: d.recibeRecoger === undefined ? suyos.recoger : d.recibeRecoger,
      recibeEntregar: d.recibeEntregar === undefined ? suyos.entregar : d.recibeEntregar,
    },
    zona.pais,
  );
  if (g.camion_id && d.pesoKg) {
    const suyo = await camionPorId(db, g.camion_id, cfg, idioma, u.id);
    if (
      suyo &&
      !(await camionDelConductor(db, suyo.conductorId, cfg, idioma, g.camion_id, d.pesoKg))
    )
      throw new ErrorDatos(
        'Ese camión no puede con ese peso. Elige uno más grande o publica tu carga para todos.',
        'pesoKg',
        422,
      );
  }
  await exigirSusFotos(db, u.id, d.fotos);
  // Una app de antes no manda lo del asistente: se queda, salvo los ayudantes si cambió quién carga.
  const mas = columnasAsistente({
    ...d,
    ayudantes:
      d.ayudantes === undefined && (d.quienCarga ?? null) === g.quien_carga
        ? g.ayudantes
        : d.ayudantes,
    ascensorRecoger:
      d.ascensorRecoger === undefined ? mudanzaDe(g).ascensorRecoger : d.ascensorRecoger,
    ascensorEntregar:
      d.ascensorEntregar === undefined ? mudanzaDe(g).ascensorEntregar : d.ascensorEntregar,
  });
  const tipoCamion = g.camion_id ? null : d.tipoCamion === undefined ? g.tipo_camion : d.tipoCamion;
  const antes = [
    [g.zona_id, zona.id],
    [g.que_lleva, d.queLleva],
    [g.recoger, d.recoger],
    [g.recoger_lat, va.recogida?.lat ?? null],
    [g.recoger_lng, va.recogida?.lng ?? null],
    [g.entregar, d.entregar],
    [g.entregar_lat, d.entregarLat ?? null],
    [g.entregar_lng, d.entregarLng ?? null],
    [g.dia, d.dia],
    [g.hora, hora],
    [g.peso_kg, d.pesoKg ?? null],
    [g.quien_carga, mas.quien],
    [g.ayudantes, mas.ayudantes],
    [g.ascensor_recoger, mas.ascensorRecoger],
    [g.ascensor_entregar, mas.ascensorEntregar],
    [g.tipo_camion, tipoCamion],
    [g.piso_recoger, d.pisoRecoger ?? null],
    [g.piso_entregar, d.pisoEntregar ?? null],
  ];
  if (antes.some(([a, b]) => a !== b)) {
    const sector = await sectoresDe(env, db, zona, va, d);
    const seEnteran = await queLoRevisan(db, g.id, u.id);
    const [r] = await db.batch([
      db
        .prepare(
          `UPDATE camiones_cargas SET zona_id = ?, que_lleva = ?, recoger = ?, recoger_lat = ?, recoger_lng = ?,
                  entregar = ?, entregar_lat = ?, entregar_lng = ?, zona_entrega_id = ?, dia = ?, hora = ?, peso_kg = ?,
                  ayudantes = ?, ascensor_recoger = ?, ascensor_entregar = ?, tipo_camion = ?,
                  quien_carga = ?, piso_recoger = ?, piso_entregar = ?, recoger_sector = ?, entregar_sector = ?,
                  -- Si cambió un lugar, la ruta es otra.
                  ruta_m = CASE WHEN recoger_lat IS ? AND recoger_lng IS ? AND entregar_lat IS ?
                                 AND entregar_lng IS ? THEN ruta_m END,
                  -- Si cambió la ciudad de recogida, los de fuera son otros.
                  avisados_fuera = CASE WHEN zona_id = ? THEN avisados_fuera ELSE
                    (SELECT COUNT(*) FROM camiones_avisos s JOIN repartidores d ON d.usuario_id = s.conductor_id
                      WHERE s.carga_id = camiones_cargas.id AND s.canal = 'aviso' AND d.zona_id != ?) END,
                  actualizado_en = datetime('now')
            WHERE id = ? AND estado = 'abierta'`,
        )
        .bind(
          zona.id,
          d.queLleva,
          d.recoger,
          va.recogida?.lat ?? null,
          va.recogida?.lng ?? null,
          d.entregar,
          d.entregarLat ?? null,
          d.entregarLng ?? null,
          va.zonaEntregaId,
          d.dia,
          hora,
          d.pesoKg ?? null,
          mas.ayudantes,
          mas.ascensorRecoger,
          mas.ascensorEntregar,
          tipoCamion,
          mas.quien,
          d.pisoRecoger ?? null,
          d.pisoEntregar ?? null,
          sector.recoger,
          sector.entregar,
          va.recogida?.lat ?? null,
          va.recogida?.lng ?? null,
          d.entregarLat ?? null,
          d.entregarLng ?? null,
          zona.id,
          zona.id,
          g.id,
        ),
      db
        .prepare(
          `UPDATE camiones_acuerdos SET estado = 'retirado', actualizado_en = datetime('now')
            WHERE carga_id = ? AND estado IN ('propuesto', 'cambio_pedido')`,
        )
        .bind(g.id),
      // Con otra carga delante, cambiar el precio no le gasta sus veces. En otra moneda, su precio no vale.
      db
        .prepare(
          `UPDATE camiones_respuestas SET cambios = 0,
                  estado = CASE WHEN estado = 'enviada' AND moneda != ?2 THEN 'retirada' ELSE estado END
            WHERE carga_id = ?1`,
        )
        .bind(g.id, zona.moneda),
    ]);
    if (Number(r?.meta.changes ?? 0) === 0) throw yaNoEstaAbierta(await cargaPorId(db, g.id));
    await medirRuta(env, db, cfg, zona, g.id);
    for (const conductorId of seEnteran)
      await avisarA(
        env,
        db,
        { id: conductorId, app: 'repartidor' },
        {
          titulo: `${primerNombre(u.nombre)} cambió su carga`,
          cuerpo: 'Ábrela, mira lo que cambió y revisa tu precio.',
        },
        {
          titulo: `${primerNombre(u.nombre)} changed their load`,
          cuerpo: 'Open it, see what changed and check your price.',
        },
        { tipo: 'camiones_cambio', cargaId: g.id },
      );
  }
  // Quién recibe al camión tampoco cambia el viaje, y el conductor todavía no lo ve.
  await db
    .prepare(
      `UPDATE camiones_cargas SET recibe_recoger_nombre = ?, recibe_recoger_tel = ?, recibe_entregar_nombre = ?,
              recibe_entregar_tel = ? WHERE id = ?`,
    )
    .bind(...recibe, g.id)
    .run();
  // Las fotos ayudan a poner el precio, pero el viaje es el mismo.
  if (d.fotos) await ponerFotos(env, db, u.id, g.id, d.fotos);
  // Decir cómo va la guía no cambia el viaje: no retira ningún acuerdo ni molesta a nadie.
  if (g.tipo_carga !== (d.tipoCarga ?? null) || g.guia !== guiaDe(d))
    await db
      .prepare('UPDATE camiones_cargas SET tipo_carga = ?, guia = ? WHERE id = ?')
      .bind(d.tipoCarga ?? null, guiaDe(d), g.id)
      .run();
  return {
    id: g.id,
    ciudadCorregida,
    ...(await avisarCambiada(env, db, cfg, zona, g.id, u, idioma)),
  };
}

camionesCliente.put('/camiones/cargas/:id', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCarga.omit({ camionId: true }));
  const cfg = await leerConfig(db);
  const { g } = await cargaAbierta(db, c.req.param('id'), u.id, cfg);
  return c.json(await cambiarCarga(c.env, db, cfg, u, g, d, idiomaDe(c)));
});

/** C-CAMIONES-SEGUIR-LA-CARGA: solo el día y la hora, desde su fila. Lo demás queda como está. */
camionesCliente.put('/camiones/cargas/:id/dia', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const nuevo = await leerCuerpo(c, CuerpoCarga.pick({ dia: true, hora: true }));
  const cfg = await leerConfig(db);
  const { g } = await cargaAbierta(db, c.req.param('id'), u.id, cfg);
  return c.json(await cambiarCarga(c.env, db, cfg, u, g, { ...datosDe(g), ...nuevo }, idiomaDe(c)));
});

/** Los conductores con un precio puesto en esa carga (sin los de un bloqueo ni el que se indica). */
async function queContestaron(db: D1Database, cargaId: string, clienteId: string, menos = '') {
  const { results } = await db
    .prepare(
      `SELECT r.conductor_id AS id FROM camiones_respuestas r
        WHERE r.carga_id = ?1 AND r.estado = 'enviada' AND r.conductor_id != ?3
          AND ${sqlSinBloqueo('r.conductor_id', '?2')} LIMIT 120`,
    )
    .bind(cargaId, clienteId, menos)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

/** Los que pusieron su precio y los que ya mandaron un acuerdo, aunque no pusieran precio antes. */
async function queLoRevisan(db: D1Database, cargaId: string, clienteId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.conductor_id AS id FROM camiones_acuerdos a
        WHERE a.carga_id = ?1 AND a.estado IN ('propuesto', 'cambio_pedido')
          AND ${sqlSinBloqueo('a.conductor_id', '?2')} LIMIT 120`,
    )
    .bind(cargaId, clienteId)
    .all<{ id: string }>();
  return new Set([...(await queContestaron(db, cargaId, clienteId)), ...results.map((r) => r.id)]);
}

/** Cerrar la carga: ya no la ven los camiones. Las respuestas que llegaron se conservan. */
camionesCliente.post('/camiones/cargas/:id/cerrar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const g = await cargaDelCliente(db, c.req.param('id'), u.id);
  if (g.estado === 'contratada')
    throw new ErrorDatos('Esa carga ya tiene un camión contratado.', undefined, 409);
  await db
    .prepare(
      "UPDATE camiones_cargas SET estado = 'cerrada', actualizado_en = datetime('now') WHERE id = ? AND estado = 'abierta'",
    )
    .bind(g.id)
    .run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- chat

async function hiloDelCliente(db: D1Database, cargaId: string, conductorId: string, yo: string) {
  const g = await cargaDelCliente(db, cargaId, yo);
  if (!(await hayHilo(db, g, conductorId)))
    throw new ErrorDatos('Ese camión todavía no te ha contestado.', undefined, 404);
  return g;
}

camionesCliente.get('/camiones/cargas/:id/chat/:conductor', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const conductorId = c.req.param('conductor');
  const g = await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
  const [mensajes, cfg, acuerdo, bloqueaste] = await Promise.all([
    leerHilo(db, g, conductorId, 'cliente'),
    leerConfig(db),
    acuerdoDelHilo(db, g.id, conductorId),
    // Quien bloqueó lo ve en su chat; el bloqueado nunca se entera.
    bloqueo(db, u.id, conductorId),
  ]);
  sinCache(c);
  return c.json({
    bloqueaste,
    mensajes,
    acuerdo: acuerdo ? acuerdoPublico(acuerdo, idiomaDe(c), 'cliente', cfg) : null,
    // «Desde ahora pueden llamarse por la app»: se dice solo si de verdad se puede.
    puedenLlamarse: Boolean(
      acuerdo && (await llamadasDe(c.env, db, [acuerdo], u.id))(acuerdo).disponible,
    ),
  });
});

const CuerpoMensaje = z.object({ texto: z.string().max(LARGO_MENSAJE * 2) }).strict();

camionesCliente.post('/camiones/cargas/:id/chat/:conductor', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const conductorId = c.req.param('conductor');
  const { texto } = await leerCuerpo(c, CuerpoMensaje);
  const g = await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
  const mensaje = await escribirEnHilo(db, await leerConfig(db), g, conductorId, 'cliente', texto);
  // Si el conductor lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!(await bloqueo(db, conductorId, u.id)))
    await avisarA(
      c.env,
      db,
      { id: conductorId, app: 'repartidor' },
      { titulo: `${primerNombre(u.nombre)} te escribió`, cuerpo: mensaje.texto },
      { titulo: `${primerNombre(u.nombre)} sent you a message`, cuerpo: mensaje.texto },
      { tipo: 'camiones_mensaje', cargaId: g.id },
    );
  return c.json({ mensaje }, 201);
});

/** Bloquear al conductor de este hilo: el mismo bloqueo de la cuenta («Personas bloqueadas»). */
camionesCliente.post(
  '/camiones/cargas/:id/chat/:conductor/bloquear',
  limiteIntentos(30, 60_000),
  async (c) => {
    const u = exigir(c);
    const db = base(c);
    const conductorId = c.req.param('conductor');
    await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
    await bloquearEnHilo(db, u.id, conductorId);
    return c.json({ ok: true }, 201);
  },
);

// ---------------------------------------------------------------- acuerdo

async function acuerdoDelCliente(db: D1Database, id: string, clienteId: string) {
  const a = await acuerdoPorId(db, id);
  if (!a || a.cliente_id !== clienteId)
    throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  return a;
}

/** Con un bloqueo entre los dos, una propuesta ya no se acepta ni se negocia. */
async function exigirPropuestaSinBloqueo(db: D1Database, a: FilaAcuerdo) {
  if (await bloqueoEntre(db, a.cliente_id, a.conductor_id))
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
}

/** Desde que propuso, a él o a su camión se le pudo caer la aprobación, o pudo cambiar de lado: así no se contrata. */
async function exigirQuePuedaTrabajar(db: D1Database, a: FilaAcuerdo) {
  const f = await db
    .prepare(
      `SELECT 1 FROM vehiculos v JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
        WHERE v.id = ?1 AND v.conductor_id = ?2 AND v.estado = 'aprobado' AND ${sqlMismoLado('?3', '?2')}`,
    )
    .bind(a.vehiculo_id, a.conductor_id, a.zona_id)
    .first();
  if (!f)
    throw new ErrorDatos(
      'Ese conductor o su camión ya no está disponible. Elige otro camión.',
      undefined,
      409,
    );
}

/**
 * Aparta la comisión del saldo del conductor ANTES de contratar: si no le alcanza, no se firma. Al cliente
 * no se le habla de comisiones; al conductor le llega cuánto le falta y que recargue.
 */
async function apartarOAvisar(env: Env, db: D1Database, a: FilaAcuerdo): Promise<number> {
  await exigirComision(env, db, {
    conductorId: a.conductor_id,
    pais: a.pais,
    moneda: a.moneda,
    zonaId: a.zona_id,
    precio: a.precio,
  });
  const saldo = await apartarComision(db, a);
  if (saldo.ok) return saldo.monto;
  await avisarA(
    env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: 'El cliente quiere aceptar tu acuerdo',
      cuerpo: `Te faltan ${formatearMonto(saldo.falta, a.moneda, 'es')} de saldo para la comisión de este flete. Recarga y avísale por el chat.`,
    },
    {
      titulo: 'The customer wants to accept your deal',
      cuerpo: `You need ${formatearMonto(saldo.falta, a.moneda, 'en')} more in your balance for the commission on this haul. Top up and let them know in the chat.`,
    },
    { tipo: 'camiones_saldo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  throw new ErrorDatos(
    'El conductor todavía no puede confirmar este acuerdo. Ya le avisamos.',
    undefined,
    409,
  );
}

/**
 * El cliente acepta la tarjeta: desde aquí queda contratado y corre la franja. Un solo acuerdo por
 * carga (lo garantiza la base): dos toques a la vez no contratan dos camiones.
 */
camionesCliente.post('/camiones/acuerdos/:id/aceptar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (a.estado === 'aceptado')
    return c.json({ acuerdo: acuerdoPublico(a, idiomaDe(c), 'cliente', await leerConfig(db)) });
  if (a.estado !== 'propuesto')
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  await exigirPropuestaSinBloqueo(db, a);
  // Con la ciudad apagada, la carga vencida o el día del acuerdo ya pasado no se contrata nada nuevo.
  await exigirAbierto(db, a.zona_id, u.id);
  const [g, zona, cfg] = await Promise.all([
    cargaPorId(db, a.carga_id),
    zonaDe(db, a.zona_id),
    leerConfig(db),
  ]);
  const { hoy } = relojDe(zona?.zonaHoraria ?? 'UTC');
  // (Si la carga ya no está abierta es porque contrató a otro o la cerró: lo dice el paso de abajo.)
  if (!g || (g.estado === 'abierta' && !sigueVigente(g, cfg, hoy)))
    throw new ErrorDatos(
      'Esa carga ya venció. Publícala otra vez con el día nuevo.',
      undefined,
      409,
    );
  if (a.dia < hoy)
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  // Los lugares de la tarjeta (los pudo cambiar el conductor) y los puntos de la carga.
  exigirRutaDelAcuerdo(a, rutaDe(g));
  exigirRutaPermitida(rutaDe(g));
  await exigirQuePuedaTrabajar(db, a);
  const apartado = await apartarOAvisar(c.env, db, a);
  let aceptado = false;
  let fallo: unknown = null;
  try {
    const r = await db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'aceptado', paso = 'contratado', aceptado_en = datetime('now'),
                comision_prevista = ?, cliente_fuera = ?, actualizado_en = datetime('now')
          WHERE id = ? AND estado = 'propuesto'
            AND EXISTS (SELECT 1 FROM camiones_cargas g WHERE g.id = camiones_acuerdos.carga_id AND g.estado = 'abierta')`,
      )
      .bind(apartado, desdeFuera(c) ? 1 : 0, a.id)
      .run();
    aceptado = Number(r.meta.changes) > 0;
  } catch (e) {
    // El índice único: esa carga ya tiene otro acuerdo aceptado.
    console.error('camiones: aceptar acuerdo', String(e));
    if (!/UNIQUE/i.test(String(e))) fallo = e;
  }
  if (!aceptado) {
    // Dos toques a la vez en el MISMO acuerdo: el otro lo contrató y la comisión apartada es la suya.
    const ya = await acuerdoPorId(db, a.id);
    if (ya?.estado === 'aceptado')
      return c.json({ acuerdo: acuerdoPublico(ya, idiomaDe(c), 'cliente', cfg) });
    await liberarSinTumbar(db, a, 'camion_no_aceptado');
    // La base falló: no es que la carga ya tenga camión. Se responde el error de verdad y puede repetir.
    if (fallo) throw fallo;
    throw new ErrorDatos('Esa carga ya tiene un camión contratado.', undefined, 409);
  }
  if (apartado > 0)
    await asegurarApartada(db, a).catch((e: unknown) =>
      console.error('camiones: comprobar la comisión apartada', a.id, String(e)),
    );
  await db.batch([
    db
      .prepare(
        "UPDATE camiones_cargas SET estado = 'contratada', actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(a.carga_id),
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'retirado', actualizado_en = datetime('now')
          WHERE carga_id = ? AND id != ? AND estado IN ('propuesto', 'cambio_pedido')`,
      )
      .bind(a.carga_id, a.id),
    // Los papeles que ya había subido para el conductor que canceló pasan al nuevo: no los sube otra vez.
    db
      .prepare(
        `UPDATE camiones_documentos SET acuerdo_id = ?2 WHERE acuerdo_id IN
           (SELECT id FROM camiones_acuerdos WHERE carga_id = ?1 AND estado = 'cancelado')`,
      )
      .bind(a.carga_id, a.id),
  ]);
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: 'Acuerdo aceptado: quedaste contratado',
      cuerpo: `${primerNombre(u.nombre)} aceptó tu acuerdo. ${a.recoger} a ${a.entregar}, ${cuandoEs(a, 'es')}.`,
    },
    {
      titulo: 'Deal accepted: you are booked',
      cuerpo: `${primerNombre(u.nombre)} accepted your deal. ${a.recoger} to ${a.entregar}, ${cuandoEs(a, 'en')}.`,
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  // Quien ya había puesto su precio se entera; quien solo tenía el aviso lo ve en su lista de Driver.
  // Sin la dirección: ese flete no es suyo (C-CAMIONES-SOLO-SECTOR).
  const [es, en] = [rutaALaVista(g, 'es'), rutaALaVista(g, 'en')];
  for (const conductorId of await queContestaron(db, a.carga_id, u.id, a.conductor_id))
    await avisarA(
      c.env,
      db,
      { id: conductorId, app: 'repartidor' },
      {
        titulo: 'El cliente ya escogió otro camión',
        cuerpo: `${es.recoger} a ${es.entregar}. Gracias por mandar tu precio.`,
      },
      {
        titulo: 'The customer chose another truck',
        cuerpo: `${en.recoger} to ${en.entregar}. Thanks for sending your price.`,
      },
      { tipo: 'camiones_tomada', cargaId: a.carga_id },
    );
  const nuevo = await acuerdoPorId(db, a.id);
  return c.json({ acuerdo: nuevo ? acuerdoPublico(nuevo, idiomaDe(c), 'cliente', cfg) : null });
});

const CuerpoCambio = z
  .object({
    precio: z.number().int().positive().max(100_000_000).optional(),
    nota: z.string().trim().max(200).default(''),
  })
  .strict();

/** El cliente pide un cambio (su precio o una nota): el conductor decide si manda otra tarjeta. */
camionesCliente.post('/camiones/acuerdos/:id/pedir-cambio', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCambio);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (!d.precio && !d.nota)
    throw new ErrorDatos('Dile al conductor qué quieres cambiar.', 'nota', 422);
  exigirSinCelular({ nota: d.nota });
  await exigirPropuestaSinBloqueo(db, a);
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET estado = 'cambio_pedido', cambio_precio = ?, cambio_nota = ?,
              actualizado_en = datetime('now') WHERE id = ? AND estado = 'propuesto'`,
    )
    .bind(d.precio ?? null, d.nota, a.id)
    .run();
  if (Number(r.meta.changes) === 0)
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: `${primerNombre(u.nombre)} pidió un cambio en el acuerdo`,
      cuerpo: d.nota || 'Ábrelo para ver el precio que te propone.',
    },
    {
      titulo: `${primerNombre(u.nombre)} asked for a change to the deal`,
      cuerpo: d.nota || 'Open it to see the price they suggest.',
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  return c.json({ ok: true });
});

/** Por qué ese flete ya no se puede cancelar. */
function noSeCancela(a: FilaAcuerdo | null) {
  if (a?.paso === 'entregado' || a?.paso === 'pagado')
    return new ErrorDatos('Ese flete ya se entregó.', undefined, 409);
  if (a?.en_disputa && a.estado === 'aceptado')
    return new ErrorDatos(
      'El equipo de Divoox está revisando este flete. No se puede cancelar hasta que termine.',
      undefined,
      409,
    );
  if (a?.estado === 'aceptado' && a.paso !== 'contratado')
    return new ErrorDatos(
      'La carga ya se recogió. Escríbenos por el chat de soporte y lo resolvemos contigo.',
      undefined,
      409,
    );
  return new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
}

const SQL_CANCELABLE = {
  personas:
    "(estado IN ('propuesto', 'cambio_pedido') OR (estado = 'aceptado' AND paso = 'contratado' AND en_disputa = 0))",
  equipo:
    "(estado IN ('propuesto', 'cambio_pedido') OR (estado = 'aceptado' AND paso NOT IN ('entregado', 'pagado')))",
};

/**
 * Cancelar. Antes de recoger no tiene costo y la carga vuelve a quedar abierta con las demás
 * respuestas: el cliente no empieza de cero. Con la carga ya recogida solo lo cancela el equipo, y la
 * carga queda cerrada (ya está en un camión). Entregado o pagado, no lo cancela nadie. La condición va
 * en la misma sentencia que escribe: si el flete avanzó mientras tanto, no se cancela.
 * Devuelve `false` si ya estaba cancelado (un segundo toque no avisa otra vez). La comisión apartada vuelve
 * al conductor. `soloSinRecoger`: el cierre automático, que nunca toca una carga ya recogida.
 */
export async function cancelarAcuerdo(
  db: D1Database,
  a: FilaAcuerdo,
  quien: 'cliente' | 'conductor' | 'equipo',
  motivo: string,
  o: { soloSinRecoger?: boolean } = {},
): Promise<boolean> {
  if (a.estado === 'cancelado' || a.estado === 'retirado') return false;
  const sePuede =
    quien === 'equipo' && !o.soloSinRecoger ? SQL_CANCELABLE.equipo : SQL_CANCELABLE.personas;
  const [r] = await db.batch([
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'cancelado', cancelado_por = ?, cancelado_motivo = ?,
                cancelado_en = datetime('now'), actualizado_en = datetime('now')
          WHERE id = ? AND ${sePuede}${o.soloSinRecoger ? ' AND dia = ?' : ''}`,
      )
      // El cierre solo cuenta los días desde el que leyó: si lo movieron, ya no toca.
      .bind(quien, motivo, a.id, ...(o.soloSinRecoger ? [a.dia] : [])),
    // La carga sigue a su acuerdo cancelado, y solo si no hay otro camión contratado en ella.
    db
      .prepare(
        `UPDATE camiones_cargas SET actualizado_en = datetime('now'),
                estado = CASE WHEN (SELECT paso FROM camiones_acuerdos WHERE id = ?2) = 'contratado'
                              THEN 'abierta' ELSE 'cerrada' END
          WHERE id = ?1 AND estado = 'contratada'
            AND EXISTS (SELECT 1 FROM camiones_acuerdos WHERE id = ?2 AND estado = 'cancelado' AND paso IS NOT NULL)
            AND NOT EXISTS (SELECT 1 FROM camiones_acuerdos WHERE carga_id = ?1 AND estado = 'aceptado')`,
      )
      .bind(a.carga_id, a.id),
  ]);
  if (Number(r?.meta.changes ?? 0) === 0) throw noSeCancela(await acuerdoPorId(db, a.id));
  // El flete no se hace: lo apartado vuelve al conductor.
  await liberarSinTumbar(db, a, 'camion_cancelado');
  return true;
}

/**
 * Después de cancelar un flete. Si la carga volvió a quedar abierta y su día no pasó, se avisa otra vez a
 * los camiones a quienes les sirve: una sola vez en la vida de esa carga. Si ya venció, el cliente lo
 * sabe por el mismo aviso de la cancelación (la pasada no se lo repite). Dice si sigue publicada.
 */
export async function trasCancelar(env: Env, db: D1Database, a: FilaAcuerdo): Promise<boolean> {
  const g = await cargaPorId(db, a.carga_id);
  const zona = g ? await zonaDe(db, g.zona_id) : null;
  if (!g || !zona || g.estado !== 'abierta') return false;
  const cfg = await leerConfig(db);
  const marcar = async (columna: 'vencida_avisada_en' | 'reavisada_en') =>
    Number(
      (
        await db
          .prepare(
            `UPDATE camiones_cargas SET ${columna} = datetime('now')
              WHERE id = ? AND ${columna} IS NULL AND estado = 'abierta'`,
          )
          .bind(g.id)
          .run()
      ).meta.changes,
    ) > 0;
  if (!sigueVigente(g, cfg, relojDe(zona.zonaHoraria).hoy)) {
    await marcar('vencida_avisada_en');
    return false;
  }
  if (a.paso && (await marcar('reavisada_en')))
    await avisarCarga(env, db, cfg, zona, paraAvisar(g, a.cliente ?? ''), {
      menos: a.conductor_id,
    }).catch((e: unknown) => console.error('camiones: volver a avisar la carga', String(e)));
  return true;
}

const CuerpoMotivo = z.object({ motivo: z.string().trim().max(200).default('') }).strict();

/** El motivo es opcional: cancelar sin escribir nada también vale. */
export async function leerMotivo(c: { req: { json: () => Promise<unknown> } }): Promise<string> {
  const crudo = await c.req.json().catch(() => ({}));
  const d = CuerpoMotivo.safeParse(crudo);
  return d.success ? d.data.motivo : '';
}

camionesCliente.post('/camiones/acuerdos/:id/cancelar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const motivo = await leerMotivo(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (!(await cancelarAcuerdo(db, a, 'cliente', motivo))) return c.json({ ok: true });
  await trasCancelar(c.env, db, a);
  // El flete ya no es suyo: el aviso se queda en su campana sin la dirección.
  const [es, en] = [acuerdoALaVista(a, 'es'), acuerdoALaVista(a, 'en')];
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: 'El cliente canceló el flete',
      cuerpo: `${es.recoger} a ${es.entregar}, ${a.dia}. No se te cobró nada.`,
    },
    {
      titulo: 'The customer canceled the haul',
      cuerpo: `${en.recoger} to ${en.entregar}, ${a.dia}. You were not charged anything.`,
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    { cerrado: true },
  );
  return c.json({ ok: true });
});

const CuerpoPague = z.object({ parte: z.enum(['carga', 'entrega']).default('entrega') }).strict();

/**
 * «Ya pagué»: se lo avisa al conductor, que es quien confirma que recibió el pago. Dice CUÁL de los pagos
 * hizo: con mitad y mitad son dos, y un doble toque nunca da por hecho el segundo.
 */
camionesCliente.post('/camiones/acuerdos/:id/pague', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const { parte } = await leerCuerpo(c, CuerpoPague);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  const partes = partesDePago(a.cuando_paga, a.precio);
  if (parte === 'carga') {
    if (a.estado !== 'aceptado' || a.paso === 'contratado' || !partes.carga)
      throw new ErrorDatos(
        'Podrás avisar ese pago cuando el conductor recoja tu carga.',
        undefined,
        409,
      );
  } else if (
    a.estado !== 'aceptado' ||
    !partes.entrega ||
    (a.paso !== 'entregado' && a.paso !== 'pagado')
  )
    throw new ErrorDatos('Podrás avisar tu pago cuando la carga esté entregada.', undefined, 409);
  const r = await db
    .prepare(
      parte === 'carga'
        ? `UPDATE camiones_acuerdos SET pago_carga_avisado_en = datetime('now'), actualizado_en = datetime('now')
            WHERE id = ? AND estado = 'aceptado' AND pago_carga_avisado_en IS NULL AND pago_carga_en IS NULL`
        : `UPDATE camiones_acuerdos SET pago_avisado_en = datetime('now'), actualizado_en = datetime('now')
            WHERE id = ? AND estado = 'aceptado' AND paso = 'entregado' AND pago_avisado_en IS NULL`,
    )
    .bind(a.id)
    .run();
  if (Number(r.meta.changes) > 0) {
    // eslint-disable-next-line security/detect-object-injection -- `parte` es una de dos palabras fijas.
    const monto = (idioma: 'es' | 'en') => formatearMonto(partes[parte], a.moneda, idioma);
    await avisarA(
      c.env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: `${primerNombre(u.nombre)} dice que ya te pagó ${monto('es')}`,
        cuerpo: 'Revisa tu pago móvil y confirma que lo recibiste.',
      },
      {
        titulo: `${primerNombre(u.nombre)} says they paid you ${monto('en')}`,
        cuerpo: 'Check your account and confirm you received it.',
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    );
  }
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  return c.json({
    ok: true,
    acuerdo: acuerdoPublico(nuevo, idiomaDe(c), 'cliente', await leerConfig(db)),
  });
});

/** «Tengo un problema con este flete»: le llega al equipo y lo ven los dos. No cambia el paso. */
camionesCliente.post('/camiones/acuerdos/:id/problema', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma = idiomaDe(c);
  const { texto } = await leerCuerpo(c, CuerpoProblema);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  const abierto = await contarProblema(c.env, db, u, a, 'cliente', texto, idioma);
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  return c.json(
    { acuerdo: acuerdoPublico(nuevo, idioma, 'cliente', await leerConfig(db)) },
    abierto ? 201 : 200,
  );
});

/** C-CAMIONES-DOCUMENTOS: los papeles del flete, después de contratar. */
camionesCliente.get('/camiones/acuerdos/:id/documentos', async (c) => {
  const db = base(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), exigir(c).id);
  sinCache(c);
  const { tipoCarga } = JSON.parse(a.mudanza ?? '{}') as { tipoCarga?: TipoDeCarga | null };
  return c.json({
    conductor: primerNombre(a.conductor),
    documentos: await documentosDe(db, a.id),
    tipoCarga: tipoCarga ?? null,
    datosParaLaGuia: a.estado === 'aceptado' && a.paso !== 'entregado' && a.paso !== 'pagado',
  });
});

camionesCliente.post('/camiones/acuerdos/:id/documentos', limiteIntentos(30, 60_000), async (c) => {
  const u = exigir(c);
  const db = base(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  const nuevo = await agregarDocumento(c, db, a, {
    nombre: c.req.query('nombre'),
    subida: c.req.query('subida'),
  });
  const documentos = await documentosDe(db, a.id);
  // Solo por el primero: cinco papeles no son cinco avisos.
  if (nuevo && documentos.length === 1)
    await avisarA(
      c.env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: `${primerNombre(u.nombre)} adjuntó los permisos y guías del viaje`,
        cuerpo: 'Ábrelos en Camiones, dentro de tu flete contratado.',
      },
      {
        titulo: `${primerNombre(u.nombre)} attached the haul permits and waybills`,
        cuerpo: 'Open it in Trucks, inside your hired haul.',
      },
      { tipo: 'camiones_acuerdo', acuerdoId: a.id, cargaId: a.carga_id },
    );
  return c.json({ documentos }, nuevo ? 201 : 200);
});

camionesCliente.delete('/camiones/documentos/:id', async (c) => {
  const u = exigir(c);
  await quitarDocumento(c.env, base(c), c.req.param('id'), u.id);
  return c.json({ ok: true });
});

/** El archivo, con la sesión de uno de los dos (las fotos se ven dentro de la app). */
camionesCliente.get('/camiones/documentos/:id', async (c) =>
  verDocumento(c.env, base(c), c.req.param('id'), exigir(c).id),
);

camionesCliente.post('/camiones/documentos/:id/abrir', async (c) => {
  sinCache(c);
  return c.json({ url: await enlaceDeDocumento(base(c), c.req.param('id'), exigir(c).id) });
});

/** Sin sesión: el visor de PDF del teléfono no la tiene. Lo abre la firma, que dura cinco minutos. */
camionesCliente.get('/camiones/documentos/:id/ver', limiteIntentos(60, 60_000), async (c) =>
  verConEnlace(c.env, base(c), c.req.param('id'), c.req.query()),
);

const CuerpoCalificar = z
  .object({
    estrellas: z.number().int().min(1).max(5),
    comentario: z.string().trim().max(300).default(''),
  })
  .strict();

/** Califica uno de los dos lados, una sola vez y a ciegas. Compartida con la ruta del conductor. */
export async function calificar(
  db: D1Database,
  a: FilaAcuerdo,
  de: 'cliente' | 'conductor',
  d: { estrellas: number; comentario: string },
) {
  if (a.estado !== 'aceptado' || (a.paso !== 'entregado' && a.paso !== 'pagado'))
    throw new ErrorDatos('Podrás calificar cuando la carga esté entregada.', undefined, 409);
  const autor = de === 'cliente' ? a.cliente_id : a.conductor_id;
  const para = de === 'cliente' ? a.conductor_id : a.cliente_id;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_calificaciones (acuerdo_id, de, autor_id, para_id, estrellas, comentario)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(a.id, de, autor, para, d.estrellas, d.comentario)
    .run();
  if (Number(r.meta.changes) === 0)
    throw new ErrorDatos('Ya calificaste este flete.', undefined, 409);
}

export { CuerpoCalificar, CuerpoMensaje };

camionesCliente.post('/camiones/acuerdos/:id/calificar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCalificar);
  await calificar(db, await acuerdoDelCliente(db, c.req.param('id'), u.id), 'cliente', d);
  return c.json({ ok: true }, 201);
});

/** A dónde paga el cliente: el pago móvil activo del conductor. Solo cuando ya le toca pagar. */
async function pagoMovilDe(db: D1Database, conductorId: string) {
  return db
    .prepare(
      `SELECT tipo, banco, titular, identificador FROM cuentas_cobro
        WHERE usuario_id = ? AND activa = 1 AND tipo = 'pago_movil' ORDER BY activa_desde DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ tipo: string; banco: string; titular: string; identificador: string }>();
}

/**
 * Los contratos vivos del cliente (la franja de su inicio y la tarjeta viva): los aceptados que no se
 * han pagado, y los pagados que todavía no calificó.
 */
camionesCliente.get('/camiones/contratos/vivo', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma = idiomaDe(c);
  const cfg = await leerConfig(db);
  const { results } = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.cliente_id = ? AND a.estado = 'aceptado'
         AND (${SQL_FLETE_VIVO} OR (a.pagado_en > datetime('now', '-7 days')
           AND NOT EXISTS (SELECT 1 FROM camiones_calificaciones q WHERE q.acuerdo_id = a.id AND q.de = 'cliente')))
       ORDER BY a.aceptado_en DESC LIMIT 20`,
    )
    .bind(u.id)
    .all<FilaAcuerdo>();
  const contratos = [];
  const llamada = await llamadasDe(c.env, db, results, u.id);
  for (const a of results) {
    const publico = acuerdoPublico(a, idioma, 'cliente', cfg);
    // Con el pago al cargar, desde que se recoge y hasta que el conductor lo confirma; si no, al entregar.
    const toca = a.paso === 'pagado' || pagoQueToca(publico, 'conductor') !== null;
    contratos.push({
      ...publico,
      conductorId: a.conductor_id,
      // Los datos de pago aparecen en el momento que acordaron, nunca antes.
      pagoMovil: toca ? await pagoMovilDe(db, a.conductor_id) : null,
      calificado: a.estrellas_cliente != null,
      desdeFuera: desdeFuera(c),
      llamada: llamada(a),
    });
  }
  sinCache(c);
  return c.json({ contratos });
});
