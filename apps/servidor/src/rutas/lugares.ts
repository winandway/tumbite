import { baseDeEspeciales, ordenEspecial, especialDeServicio } from '../tarifasEspeciales';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import {
  PAISES_BLOQUEADOS,
  busquedaBloqueada,
  jurisdiccionBloqueada,
  lugarBloqueado,
  partirDireccion,
  sinPlusCode,
} from '@tumbite/compartido';
import { zonaPara, zonaParaCuenta } from './zonas';
import { ErrorDatos, errorLugarBloqueado } from '../validar';
import { trasBuscar } from '../cuotaBuscador';
import {
  PREFIJO_LUGAR_PROPIO,
  PREFIJO_TABULADOR,
  buscarEnCiudad,
  lugaresDeLaCiudad,
  puntoDeLugar,
  sugerenciaDeLugar,
} from '../lugaresPropios';

export { PREFIJO_LUGAR_PROPIO, PREFIJO_TABULADOR };

const idiomaDe = (c: { req: { header: (n: string) => string | undefined } }) =>
  (c.req.header('x-idioma') ?? 'es').startsWith('en') ? ('en' as const) : ('es' as const);

/**
 * Divoox Flex (todos los países): búsqueda de direcciones con Google Places (API nueva), SIEMPRE por
 * el servidor para que la llave nunca viaje a una app ni a la web. Sin la llave GOOGLE_PLACES_KEY
 * la búsqueda queda apagada (503) y la ubicación se marca con el pin en el mapa, que es lo que
 * manda igual en Venezuela (C-FLEX-UBICACION). Cada llamada tiene tiempo límite (C-LLAMADAS-CON-LIMITE).
 */
export const lugares = new Hono<{ Bindings: Env; Variables: Variables }>();

const TIEMPO_MS = 8_000;
/** Código de país de dos letras (ISO 3166-1). */
const PAIS = z
  .string()
  .regex(/^[A-Za-z]{2}$/)
  .transform((x) => x.toUpperCase());

function llave(env: Env): string {
  const k = env.GOOGLE_PLACES_KEY;
  if (!k)
    throw new ErrorDatos(
      'La búsqueda de direcciones se activa muy pronto. Marca el punto en el mapa.',
      undefined,
      503,
    );
  return k;
}

const LETRAS_QUE_SE_BUSCAN = 120;

/** Sugerencias mientras la persona escribe (cualquier persona con sesión, o el enlace del destinatario). */
lugares.get('/lugares/sugerencias', async (c) => {
  const pedido = z
    .object({
      // C-DESTINO-RESULTADOS: «¿A dónde vas?» busca desde la segunda letra.
      q: z.string().trim().min(2),
      pais: PAIS.optional(),
      sesion: z
        .string()
        .regex(/^[A-Za-z0-9_-]{8,64}$/)
        .optional(),
      lat: z.coerce.number().min(-90).max(90).optional(),
      lng: z.coerce.number().min(-180).max(180).optional(),
    })
    .parse(c.req.query());
  // C-LUGARES-SANCIONADOS (27 dic 2026, Stripe): «cuba» a secas, o un país bloqueado, no busca nada.
  if (busquedaBloqueada(pedido.q) || (pedido.pais && PAISES_BLOQUEADOS.includes(pedido.pais)))
    return c.json({ sugerencias: [], sinServicio: true });
  // C-DIRECCION-LARGA: una dirección pegada con todas sus referencias se busca por su comienzo; antes
  // daba error y la persona se quedaba sin sugerencias. El bloqueo de arriba y el país escrito, que va
  // al final, miran el texto entero.
  // Un emoji ocupa dos lugares: si el corte lo parte, su mitad suelta se quita.
  const q = {
    ...pedido,
    q: pedido.q
      .slice(0, LETRAS_QUE_SE_BUSCAN)
      .replace(/[\uD800-\uDBFF]$/, '')
      .trim(),
  };
  const db = base(c);
  // C-DESTINO-TABULADOR (26 nov 2026, robot P2: en El Vigía «KM 9» traía lugares de Colombia, República
  // Dominicana y Bolivia): la ciudad de la persona, por dónde está o, si la pantalla no lo manda, por
  // la de su cuenta. Sus destinos del tabulador van primero, y Google busca solo en su país.
  const ciudad = await ciudadDeLaPersona(db, c.get('usuario')?.id ?? null, q.lat, q.lng);
  // C-LUGARES-PROPIOS: los lugares propios de SU ciudad (y las rutas del tabulador sin lugar propio),
  // de la caché de la ciudad: buscar no escribe y casi nunca lee.
  const delTabulador = ciudad ? await propiosDeLaCiudad(db, ciudad, q, idiomaDe(c), c.env) : [];
  if (!c.env.GOOGLE_PLACES_KEY && delTabulador.length) return c.json({ sugerencias: delTabulador });
  const k = llave(c.env);
  // Con la ciudad de la persona, solo su país (la pantalla manda si trae el suyo: Flex).
  // C-DIRECCION-OTRO-PAIS (1 dic 2026): si la persona escribe un país («…, Venezuela»), se busca en ese
  // país aunque esté en otro (desde Novi, «Avenida Bolívar, El Vigía, Venezuela» daba solo calles de
  // EE. UU.), y sin el sesgo de su ciudad.
  const nombrado = q.pais ? null : paisEnElTexto(pedido.q);
  const deOtroPais = nombrado != null && nombrado !== (ciudad?.pais ?? null);
  const pais = q.pais ?? nombrado ?? ciudad?.pais ?? null;
  // C-DIRECCION-SUGERENCIAS: con país en la pantalla (Flex de una empresa), solo ese país. Sin
  // país (la portada, la app del cliente) se busca en TODO el mundo y el país de la conexión solo
  // va primero: limitarlo escondía Venezuela a quien la buscaba desde EE. UU. (28 oct 2026).
  const ip = c.req.header('cf-ipcountry');
  const deLaConexion = ip && /^[A-Za-z]{2}$/.test(ip) && ip !== 'XX' ? ip.toUpperCase() : null;
  // C-DIRECCION-CERCA (29 oct 2026): las direcciones cercanas van primero, como en DoorDash y Uber
  // Eats. Si la pantalla no manda dónde está la persona, se usa la ciudad aproximada de su conexión
  // (la da Cloudflare en cada petición). Visto en el carrito: desde Miami salían Canadá y Ohio arriba.
  // Cerca de ella: donde está si está en su ciudad; si no, el centro de su ciudad.
  const cerca =
    q.lat != null && q.lng != null && (!ciudad || ciudad.aqui)
      ? { lat: q.lat, lng: q.lng }
      : ciudad
        ? { lat: ciudad.lat, lng: ciudad.lng }
        : puntoDeLaConexion(c.req.raw);
  const pedir = async (restringir: boolean) => {
    const resp = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': k },
      body: JSON.stringify({
        input: q.q,
        ...(pais && restringir
          ? { includedRegionCodes: [pais.toLowerCase()] }
          : deLaConexion
            ? { regionCode: deLaConexion.toLowerCase() }
            : {}),
        languageCode: (c.req.header('x-idioma') ?? 'es').startsWith('en') ? 'en' : 'es',
        ...(q.sesion ? { sessionToken: q.sesion } : {}),
        // C-DESTINO-RESULTADOS: con la ubicación de la persona, Google da la distancia de cada lugar.
        ...(q.lat != null && q.lng != null
          ? { origin: { latitude: q.lat, longitude: q.lng } }
          : {}),
        ...(cerca && restringir && !deOtroPais
          ? {
              locationBias: {
                circle: { center: { latitude: cerca.lat, longitude: cerca.lng }, radius: 30_000 },
              },
            }
          : {}),
      }),
      signal: AbortSignal.timeout(TIEMPO_MS),
    }).catch((e: unknown) => {
      console.error('lugares: Google no respondió', e);
      return null;
    });
    // C-BUSCADOR-CUOTA: cuenta por muestra, avisa cerca del tope y anota si Google rechazó.
    await trasBuscar(c.env, 'sugerencias', resp);
    return resp;
  };
  const r = await pedir(true);
  if (!r?.ok) {
    if (r) console.error('lugares: Google respondió', r.status);
    // Si Google falla, los destinos del tabulador igual salen.
    if (delTabulador.length) return c.json({ sugerencias: delTabulador });
    throw new ErrorDatos(
      'No pudimos buscar la dirección. Marca el punto en el mapa.',
      undefined,
      503,
    );
  }
  type Prediccion = {
    placeId: string;
    text?: { text: string };
    structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } };
    distanceMeters?: number;
    types?: string[];
  };
  const leer = async (resp: Response) =>
    ((await resp.json()) as { suggestions?: { placePrediction?: Prediccion }[] }).suggestions ?? [];
  let crudas = await leer(r);
  // C-DIRECCION-OTRO-PAIS (1 dic 2026, revisión de Apple 5.6): con la ciudad de la persona Google busca
  // solo en su país, y desde Novi «Avenida Bolívar, El Vigía» no salía: Venezuela quedaba escondida a
  // quien la buscaba desde EE. UU. Si en su país no hay nada (ni del tabulador), se busca en todo el
  // mundo. «KM 9» en El Vigía sigue igual: en Venezuela sí hay resultados y no se busca afuera.
  if (pais && !q.pais && !deOtroPais && !crudas.length && !delTabulador.length) {
    const otra = await pedir(false);
    if (otra?.ok) crudas = await leer(otra);
  }
  const deGoogle = crudas
    .map((x) => x.placePrediction)
    .filter((x): x is Prediccion => Boolean(x?.placeId))
    // Un país entero nunca es una dirección: fuera en el idioma o alfabeto que venga («Куба»). Google
    // manda el tipo en esta misma respuesta y cobra por solicitud, no por dato.
    .filter((x) => !x.types?.includes('country'))
    // C-LUGARES-SANCIONADOS: Google no da el código del país aquí; decide el texto completo y, si viene
    // partido, también el nombre con su zona («Cuba» a secas no trae zona).
    .filter((x) => {
      const p = x.structuredFormat;
      const partido = [p?.mainText?.text, p?.secondaryText?.text].filter(Boolean).join(', ');
      return ![x.text?.text, partido].some((t) => lugarBloqueado({ direccion: t }));
    });
  return c.json({
    sugerencias: [
      ...delTabulador,
      ...deGoogle.slice(0, Math.max(0, 6 - delTabulador.length)).map((x) => ({
        id: x.placeId,
        texto: sinPlusCode(x.text?.text ?? '') || (x.text?.text ?? ''),
        ...(x.structuredFormat?.mainText?.text
          ? {
              principal: x.structuredFormat.mainText.text,
              // C-SIN-PLUS-CODE: «J86Q+CHP, Avenida…» se muestra sin el plus code.
              secundario: sinPlusCode(x.structuredFormat.secondaryText?.text ?? ''),
            }
          : {}),
        ...(typeof x.distanceMeters === 'number'
          ? { distanciaM: x.distanceMeters, paisPersona: ciudad?.pais ?? deLaConexion }
          : {}),
      })),
    ],
  });
});

/** El punto exacto de una sugerencia elegida. */
lugares.get('/lugares/punto/:id', async (c) => {
  const id = c.req.param('id');
  // C-DESTINO-TABULADOR y C-LUGARES-PROPIOS: un lugar propio o un destino del tabulador trae su punto
  // de la base, sin llamar a Google.
  const propio = await puntoDeLugar(base(c), id);
  if (propio) {
    if (lugarBloqueado({ direccion: propio.direccion, ...propio.punto }))
      throw errorLugarBloqueado();
    return c.json(propio);
  }
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(id))
    throw new ErrorDatos('Esa dirección no existe.', undefined, 404);
  const sesion = c.req.query('sesion');
  const k = llave(c.env);
  const url = new URL(`https://places.googleapis.com/v1/places/${id}`);
  if (sesion && /^[A-Za-z0-9_-]{8,64}$/.test(sesion)) url.searchParams.set('sessionToken', sesion);
  const r = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': k,
      // C-LUGARES-SANCIONADOS: con el país y la región de Google (mismo precio que la dirección).
      'X-Goog-FieldMask': 'location,formattedAddress,addressComponents',
    },
    signal: AbortSignal.timeout(TIEMPO_MS),
  }).catch((e: unknown) => {
    console.error('lugares: Google no respondió', e);
    return null;
  });
  await trasBuscar(c.env, 'punto', r);
  if (!r?.ok)
    throw new ErrorDatos(
      'No pudimos buscar la dirección. Marca el punto en el mapa.',
      undefined,
      503,
    );
  const d = (await r.json()) as {
    location?: { latitude: number; longitude: number };
    formattedAddress?: string;
    addressComponents?: ParteDireccion[];
  };
  // C-LUGARES-SANCIONADOS: un id de antes o guardado en el teléfono tampoco entrega sus coordenadas.
  if (
    partesBloqueadas(d.addressComponents) ||
    lugarBloqueado({
      direccion: d.formattedAddress,
      lat: d.location?.latitude,
      lng: d.location?.longitude,
    })
  )
    throw errorLugarBloqueado();
  if (!d.location) throw new ErrorDatos('Esa dirección no existe.', undefined, 404);
  return c.json({
    punto: { lat: d.location.latitude, lng: d.location.longitude },
    // C-SIN-PLUS-CODE: «J85P+QQ2 Terminal de Pasajeros, …» llega sin el plus code.
    direccion: sinPlusCode(d.formattedAddress ?? '') || (d.formattedAddress ?? ''),
  });
});

type ParteDireccion = { shortText?: string; longText?: string; types?: string[] };
/** ¿El país o la región que da Google están bloqueados? */
function partesBloqueadas(partes: ParteDireccion[] | undefined): boolean {
  const de = (tipo: string) => partes?.find((x) => x.types?.includes(tipo));
  const region = de('administrative_area_level_1');
  return Boolean(
    jurisdiccionBloqueada({
      pais: de('country')?.shortText,
      region: region?.longText ?? region?.shortText,
    }),
  );
}

type CiudadPersona = {
  id: string;
  nombre: string;
  pais: string;
  lat: number;
  lng: number;
  zonaHoraria: string;
  /** La persona está dentro de esa ciudad ahora (no es solo la de su cuenta). */
  aqui?: boolean;
};

/**
 * C-DESTINO-TABULADOR: la ciudad con servicio donde está la persona (por su ubicación) o, si la
 * pantalla no la manda, la de su cuenta. Fuera de toda ciudad, ninguna (se busca como siempre).
 */
async function ciudadDeLaPersona(
  db: D1Database,
  usuarioId: string | null,
  lat: number | undefined,
  lng: number | undefined,
): Promise<CiudadPersona | null> {
  if (lat != null && lng != null) {
    const z = await zonaParaCuenta(db, usuarioId, lat, lng);
    if (z)
      return {
        id: z.id,
        nombre: z.nombre,
        pais: z.pais,
        lat: z.lat,
        lng: z.lng,
        zonaHoraria: z.zonaHoraria,
        aqui: true,
      };
  }
  // Fuera de toda ciudad (o sin ubicación): la ciudad de su cuenta.
  if (!usuarioId) return null;
  return db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, z.lat, z.lng, z.zona_horaria AS zonaHoraria FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id) AND z.activa = 1
        WHERE u.id = ?`,
    )
    .bind(usuarioId)
    .first<CiudadPersona>();
}

/**
 * C-LUGARES-PROPIOS: lo que casa con lo escrito entre los lugares de la ciudad (los propios y los del
 * tabulador), el mejor primero, con su precio si la persona está donde empieza la ruta.
 */
async function propiosDeLaCiudad(
  db: D1Database,
  ciudad: CiudadPersona,
  q: { q: string; lat?: number | undefined; lng?: number | undefined },
  idioma: 'es' | 'en',
  env: Env,
) {
  const { lista, noche } = await lugaresDeLaCiudad(db, ciudad.id);
  const donde = q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : null;
  const lugares = buscarEnCiudad(lista, q.q);
  const especial = lugares.some((l) => l.precio)
    ? await ordenEspecial(baseDeEspeciales(env, db), ciudad.id, new Date())
    : null;
  return lugares.map((l) =>
    sugerenciaDeLugar(l, ciudad, noche, {
      idioma,
      donde,
      porcentaje: l.precio
        ? especialDeServicio(especial, l.precio.servicio)?.porcentaje
        : undefined,
    }),
  );
}

/** ¿Está encendida la búsqueda? (las pantallas muestran el buscador solo si sí). */
lugares.get('/lugares/estado', (c) => c.json({ busqueda: Boolean(c.env.GOOGLE_PLACES_KEY) }));

/** Ciudad aproximada de la conexión (Cloudflare: `request.cf` o las cabeceras de ubicación). */
export function puntoDeLaConexion(req: Request): { lat: number; lng: number } | null {
  const cf = (req as Request & { cf?: { latitude?: string; longitude?: string } }).cf;
  const lat = Number(cf?.latitude ?? req.headers.get('cf-iplatitude') ?? NaN);
  const lng = Number(cf?.longitude ?? req.headers.get('cf-iplongitude') ?? NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return null;
  return { lat, lng };
}

// ───────────────────── «¿A dónde vas?»: Recientes y Populares (17 nov 2026) ─────────────────────

/**
 * C-DESTINO-RECIENTES: los destinos de los viajes propios (90 días, 60 como mucho), con la fecha. El
 * orden por hora y día lo hace la app con la hora del teléfono (ordenarRecientes, sin IA). Solo lee.
 */
lugares.get('/lugares/recientes', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  // C-RECIENTES-CIUDAD (18 nov 2026): con la ubicación de la persona, solo los destinos de la ciudad
  // donde está (en Novi no salen lugares de El Vigía). Fuera de toda ciudad con servicio, ninguno.
  // Sin ubicación (apps anteriores), como antes.
  const q = z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
    })
    .safeParse(c.req.query());
  c.header('cache-control', 'private, no-store');
  const zona = q.success ? await zonaParaCuenta(db, u.id, q.data.lat, q.data.lng) : null;
  if (q.success && !zona) return c.json({ destinos: [] });
  const { results } = await db
    .prepare(
      `SELECT v.destino_direccion AS direccion, v.destino_lat AS lat, v.destino_lng AS lng, o.creado_en AS en
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.cliente_id = ?1 AND o.creado_en >= datetime('now', '-90 days') AND v.estado <> 'pago_pendiente'
          AND (?2 IS NULL OR o.zona_id = ?2)
        ORDER BY o.creado_en DESC LIMIT 60`,
    )
    .bind(u.id, zona?.id ?? null)
    .all<{ direccion: string; lat: number; lng: number; en: string }>();
  return c.json({
    destinos: results
      // C-LUGARES-SANCIONADOS: lo guardado de antes tampoco se ofrece.
      .filter((x) => !lugarBloqueado(x))
      .map((x) => ({
        // C-SIN-PLUS-CODE: también lo guardado antes del arreglo.
        direccion: sinPlusCode(x.direccion) || x.direccion,
        lat: Number(x.lat),
        lng: Number(x.lng),
        en: `${String(x.en).replace(' ', 'T')}Z`,
      })),
  });
});

/** Mínimo de clientes distintos para que un lugar sea «popular» (nunca la casa de nadie). */
export const MIN_CLIENTES_POPULAR = 10;
const DIA_MS = 86_400_000;
/** «Ninguno» (sin datos ni buscador del mapa) se guarda una hora: no repite la consulta en cada apertura. */
const HORA_MS = 3_600_000;

/**
 * El nombre de un lugar popular, sin el número de ninguna casa (revisión del 18 nov): «43381 Grand
 * River Ave» → «Grand River Ave»; «Av. Bolívar #25» → «Av. Bolívar». La segunda parte (zona o ciudad)
 * solo si no lleva números.
 */
export function nombreSinNumero(direccion: string): { titulo: string; detalle: string } {
  const { titulo, detalle } = partirDireccion(direccion);
  // Por palabras (sin expresiones que puedan atascarse): fuera el número del principio («43381 …») y
  // el del final con su marca («# 25», «No. 25», «25-10»).
  const esNumero = (x: string) => /^\d+[A-Za-z]?$/.test(x) || /^\d+-\d+$/.test(x);
  const marca = new Set(['#', 'no', 'no.', 'nro', 'nro.', 'n°']);
  const p = titulo.split(/\s+/).filter(Boolean);
  if (p.length > 1 && esNumero(p[0] ?? '')) p.shift();
  // Apartamento, unidad, oficina o piso con su número («Apt 4B», «Suite 300», «Apto 5-2», «Piso 8»):
  // desde esa palabra hasta el final.
  const unidad = new Set([
    'apt',
    'apt.',
    'unit',
    'suite',
    'ste',
    'ste.',
    'apto',
    'apto.',
    'piso',
    'ofic',
    'ofic.',
    'oficina',
    'local',
    'depto',
    'depto.',
    'dpto',
    'dpto.',
    'dept',
    'dept.',
    'apartamento',
    'apartment',
    'departamento',
    'floor',
    'fl',
    'fl.',
    'room',
    'rm',
    'casa',
  ]);
  const corte = p.findIndex(
    (x, i) => i > 0 && unidad.has(x.toLowerCase()) && esNumero(p[i + 1] ?? ''),
  );
  if (corte > 0) p.splice(corte);
  const ultimo = p.at(-1) ?? '';
  if (p.length > 1 && /^#\d/.test(ultimo)) p.pop();
  else if (p.length > 2 && esNumero(ultimo) && marca.has((p.at(-2) ?? '').toLowerCase()))
    p.splice(-2);
  else if (p.length > 1 && /^\d+-\d+$/.test(ultimo)) p.pop();
  const limpio = p.join(' ').trim();
  return { titulo: limpio || titulo, detalle: /\d/.test(detalle) ? '' : detalle };
}
type Popular = { titulo: string; detalle: string; lat: number; lng: number };
/** C-LUGARES-SANCIONADOS: ni los populares calculados ni los guardados del día. */
const sinBloqueados = (l: Popular[]) =>
  l.filter((x) => !lugarBloqueado({ direccion: x.detalle, lat: x.lat, lng: x.lng }));

/**
 * C-DESTINO-POPULARES: lo más pedido en la ciudad por varias personas distintas (5 o más en 90 días),
 * con el punto redondeado a unos 100 metros. Ciudad nueva sin datos: lugares conocidos cercanos del
 * mapa (terminal, hospital, plaza, centro comercial, universidad). Se calcula una vez al día por
 * ciudad y se guarda en `config` (clave `populares:<zona>`, sin tabla nueva): mirar no escribe
 * (una fila por ciudad y día).
 */
lugares.get('/lugares/populares', async (c) => {
  const q = z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
    })
    .safeParse(c.req.query());
  if (!q.success) return c.json({ origen: 'ninguno', lugares: [] });
  const db = base(c);
  const zona = await zonaPara(db, q.data.lat, q.data.lng);
  if (!zona) return c.json({ origen: 'ninguno', lugares: [] });
  const clave = `populares:${zona.id}`;
  const guardado = await db
    .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
    .bind(clave)
    .first<{ valor: string; actualizado_en: string }>();
  const g = guardado
    ? (JSON.parse(guardado.valor) as { origen: string; lugares: Popular[] })
    : null;
  if (
    guardado &&
    g &&
    Date.now() - Date.parse(`${guardado.actualizado_en.replace(' ', 'T')}Z`) <
      (g.origen === 'ninguno' ? HORA_MS : DIA_MS)
  ) {
    c.header('cache-control', 'public, max-age=600');
    // C-SIN-PLUS-CODE: una lista guardada antes del arreglo también sale sin códigos de mapa.
    return c.json({
      ...g,
      lugares: sinBloqueados(g.lugares).map((l) => ({
        ...l,
        detalle: sinPlusCode(String(l.detalle ?? '')),
      })),
    });
  }
  const { results } = await db
    .prepare(
      `SELECT ROUND(v.destino_lat, 3) AS lat, ROUND(v.destino_lng, 3) AS lng,
              COUNT(DISTINCT o.cliente_id) AS clientes, MAX(v.destino_direccion) AS direccion
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.zona_id = ? AND o.creado_en >= datetime('now', '-90 days') AND v.estado = 'terminado'
        GROUP BY 1, 2 HAVING clientes >= ? ORDER BY clientes DESC LIMIT 5`,
    )
    .bind(zona.id, MIN_CLIENTES_POPULAR)
    .all<{ lat: number; lng: number; clientes: number; direccion: string }>();
  let origen = 'ciudad';
  let lista: Popular[] = results.map((x) => ({
    ...nombreSinNumero(String(x.direccion)),
    lat: Number(x.lat),
    lng: Number(x.lng),
  }));
  if (!lista.length) {
    origen = 'mapa';
    lista = await conocidosDelMapa(
      c.env,
      { lat: zona.lat, lng: zona.lng },
      c.req.header('x-idioma'),
    );
    if (!lista.length) origen = 'ninguno';
  }
  lista = sinBloqueados(lista);
  // «Ninguno» también se guarda, pero solo una hora (el día que se enciende el mapa, sale pronto).
  await db
    .prepare(
      "INSERT INTO config (clave, valor, actualizado_en) VALUES (?, ?, datetime('now')) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en",
    )
    .bind(clave, JSON.stringify({ origen, lugares: lista }))
    .run();
  return c.json({ origen, lugares: lista });
});

/** Lugares conocidos cerca del centro de la ciudad (Google Places, búsqueda cercana por tipo). */
async function conocidosDelMapa(
  env: Env,
  centro: { lat: number; lng: number },
  idioma: string | undefined,
): Promise<Popular[]> {
  if (!env.GOOGLE_PLACES_KEY) return [];
  const r = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY,
      'X-Goog-FieldMask': 'places.displayName,places.shortFormattedAddress,places.location',
    },
    body: JSON.stringify({
      includedTypes: ['bus_station', 'hospital', 'shopping_mall', 'university', 'park'],
      maxResultCount: 5,
      rankPreference: 'POPULARITY',
      languageCode: (idioma ?? 'es').startsWith('en') ? 'en' : 'es',
      locationRestriction: {
        circle: { center: { latitude: centro.lat, longitude: centro.lng }, radius: 8_000 },
      },
    }),
    signal: AbortSignal.timeout(TIEMPO_MS),
  }).catch((e: unknown) => {
    console.error('lugares: Google no respondió (populares)', e);
    return null;
  });
  if (!r?.ok) {
    if (r) console.error('lugares: Google respondió (populares)', r.status);
    return [];
  }
  const d = (await r.json()) as {
    places?: {
      displayName?: { text: string };
      shortFormattedAddress?: string;
      location?: { latitude: number; longitude: number };
    }[];
  };
  return (d.places ?? [])
    .filter((p) => p.displayName?.text && p.location)
    .map((p) => ({
      titulo: p.displayName!.text,
      detalle: sinPlusCode(p.shortFormattedAddress ?? ''),
      lat: Math.round(p.location!.latitude * 1000) / 1000,
      lng: Math.round(p.location!.longitude * 1000) / 1000,
    }));
}

/** C-DIRECCION-OTRO-PAIS: el país que la persona escribió en la dirección («…, Venezuela»). */
const PAISES_ESCRITOS: [string, string][] = [
  ['venezuela', 'VE'],
  ['colombia', 'CO'],
  ['peru', 'PE'],
  ['mexico', 'MX'],
  ['estados unidos', 'US'],
  ['united states', 'US'],
];
export function paisEnElTexto(texto: string): string | null {
  const t = ` ${texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')} `;
  for (const [nombre, pais] of PAISES_ESCRITOS) if (t.includes(` ${nombre} `)) return pais;
  return null;
}
