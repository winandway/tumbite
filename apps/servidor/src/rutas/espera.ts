import { Hono } from 'hono';
import { nombreRubro, ciudadEscritaValida, esquemaEspera, lugarEscrito } from '@tumbite/compartido';
import { lugarAlAnotarse } from '../esperaLugar';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { pasaTurnstile } from '../turnstile';
import { ErrorDatos, leerCuerpo } from '../validar';
import { zonaPara } from './zonas';
import { crearTicket } from './tickets';
import { accesoDe, filtroAlcance } from '../accesoInterno';

export const espera = new Hono<{ Bindings: Env; Variables: Variables }>();

/** C-TICKET-ESPERA: qué quiere hacer quien se anota, dicho para el equipo (siempre en español). */
export const QUE_EQUIPO = {
  comensal: 'pedir comida',
  restaurante: 'traer su negocio',
  repartidor: 'empezar a repartir',
} as const;

espera.post('/lista-espera', limiteIntentos(5, 60_000), async (c) => {
  // C-DISPONIBLE-MUNDO: las apps no tienen el recuadro del escudo web; quien ya entró a su cuenta
  // pasa con su sesión para anotar SU correo (el límite de intentos sigue delante).
  const d = await leerCuerpo(c, esquemaEspera);
  // Solo para anotarse a sí mismo: con otro correo, la sesión no reemplaza al escudo (si no, una
  // cuenta podría mandar correos de bienvenida a terceros).
  const sesion = c.get('usuario');
  const ok =
    (sesion != null && sesion.correo.toLowerCase() === d.correo) ||
    (await pasaTurnstile(
      c.env.TURNSTILE_SECRET_KEY,
      c.req.header('cf-turnstile-response'),
      c.req.header('cf-connecting-ip'),
    ));
  if (!ok)
    throw new ErrorDatos(
      'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
      undefined,
      403,
    );
  const db = base(c);
  // C-ESPERA-LUGAR-REAL: la ciudad real sale de su ubicación (o del lugar que eligió). Lo escrito a mano
  // solo vale si no hay ninguno de los dos, y entonces tiene que decir una ciudad.
  const { lugar, origen: origenLugar } = await lugarAlAnotarse(c.env, d);
  if (!lugar && !ciudadEscritaValida(d.ciudad))
    throw new ErrorDatos('Escribe tu ciudad o pueblo, no solo el estado o el país.', 'ciudad', 422);
  const ciudad = lugar ? lugar.ciudad : d.ciudad;
  const donde = lugar ? lugarEscrito(lugar) : d.ciudad;
  // Zona por su punto (la ubicación o el de su ciudad); si no hay punto, por el nombre de la ciudad.
  const punto = d.lat != null && d.lng != null ? d : lugar;
  const zona =
    (punto ? await zonaPara(db, punto.lat, punto.lng, false) : null) ??
    (await db
      .prepare('SELECT id, nombre FROM zonas WHERE lower(nombre) = lower(?)')
      .bind(ciudad)
      .first<{ id: string; nombre: string }>());
  const paisZona = zona
    ? await db
        .prepare('SELECT pais FROM zonas WHERE id = ?')
        .bind(zona.id)
        .first<{ pais: string }>()
    : null;
  const pais = lugar?.pais || d.pais || paisZona?.pais || '';
  const esNegocio = d.tipo === 'restaurante';
  // Si ya estaba anotado, se actualizan sus datos en vez de dar error: lo importante es no perderlo.
  await db
    .prepare(
      `INSERT INTO lista_espera (id, tipo, zona_id, nombre, correo, telefono, ciudad, codigo_postal, negocio, vehiculo, idioma, pais, lat, lng, origen,
         lugar_pais, lugar_estado, lugar_municipio, lugar_ciudad, lugar_id, lugar_lat, lugar_lng, lugar_origen,
         rubro, direccion_negocio, telefono_negocio, negocio_lat, negocio_lng)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(tipo, correo) DO UPDATE SET nombre=excluded.nombre, telefono=excluded.telefono, ciudad=excluded.ciudad,
       codigo_postal=excluded.codigo_postal, negocio=excluded.negocio, vehiculo=excluded.vehiculo, idioma=excluded.idioma,
       pais=CASE WHEN excluded.pais <> '' THEN excluded.pais ELSE lista_espera.pais END,
       lat=COALESCE(excluded.lat, lista_espera.lat), lng=COALESCE(excluded.lng, lista_espera.lng), origen=excluded.origen,
       zona_id=COALESCE(excluded.zona_id, lista_espera.zona_id),
       lugar_pais=COALESCE(excluded.lugar_pais, lista_espera.lugar_pais),
       lugar_estado=COALESCE(excluded.lugar_estado, lista_espera.lugar_estado),
       lugar_municipio=CASE WHEN excluded.lugar_id IS NOT NULL THEN excluded.lugar_municipio ELSE lista_espera.lugar_municipio END,
       lugar_ciudad=COALESCE(excluded.lugar_ciudad, lista_espera.lugar_ciudad),
       lugar_id=COALESCE(excluded.lugar_id, lista_espera.lugar_id),
       lugar_lat=COALESCE(excluded.lugar_lat, lista_espera.lugar_lat),
       lugar_lng=COALESCE(excluded.lugar_lng, lista_espera.lugar_lng),
       lugar_origen=COALESCE(excluded.lugar_origen, lista_espera.lugar_origen),
       rubro=excluded.rubro, direccion_negocio=excluded.direccion_negocio, telefono_negocio=excluded.telefono_negocio,
       negocio_lat=excluded.negocio_lat, negocio_lng=excluded.negocio_lng`,
    )
    .bind(
      nuevoId(),
      d.tipo,
      zona?.id ?? null,
      d.nombre,
      d.correo,
      d.telefono,
      ciudad,
      d.codigoPostal,
      d.negocio,
      d.vehiculo,
      d.idioma,
      pais,
      d.lat,
      d.lng,
      d.origen,
      lugar?.pais ?? null,
      lugar?.estado ?? null,
      lugar?.municipio ?? null,
      lugar?.ciudad ?? null,
      lugar?.lugarId ?? null,
      lugar?.lat ?? null,
      lugar?.lng ?? null,
      lugar ? origenLugar : null,
      esNegocio ? d.rubro : '',
      esNegocio ? d.direccionNegocio : '',
      esNegocio ? d.telefonoNegocio : '',
      esNegocio ? d.negocioLat : null,
      esNegocio ? d.negocioLng : null,
    )
    .run();
  // Cada anotación abre un ticket: la persona recibe su bienvenida con su enlace privado para
  // conversar con el equipo, y a Richard le llega el aviso (antes no le llegaba nada).
  const en = d.idioma === 'en';
  const que = en
    ? {
        comensal: 'order food',
        restaurante: 'bring your business on board',
        repartidor: 'start delivering',
      }[d.tipo]
    : {
        comensal: 'pedir comida',
        restaurante: 'traer tu negocio',
        repartidor: 'empezar a repartir',
      }[d.tipo];
  const municipio = lugar?.municipio ? ` (municipio ${lugar.municipio})` : '';
  await crearTicket(c.env, db, {
    tipo: `espera_${d.tipo}`,
    nombre: d.nombre,
    correo: d.correo,
    telefono: d.telefono,
    ciudad,
    idioma: d.idioma,
    asunto: en ? `Waitlist in ${donde}` : `Lista de espera en ${donde}`,
    // C-TICKET-ESPERA: el mensaje es para el equipo y va siempre en español (antes salía mezclado:
    // «Se anotó para order food en Madrid»). La persona recibe su correo en su idioma (`intro`).
    mensaje: [
      esNegocio && d.negocio ? `Negocio: ${d.negocio}` : '',
      esNegocio && d.rubro ? `Rubro: ${nombreRubro(d.rubro, 'es')}` : '',
      esNegocio && d.direccionNegocio ? `Dirección del negocio: ${d.direccionNegocio}` : '',
      esNegocio && d.telefonoNegocio ? `Teléfono del negocio: ${d.telefonoNegocio}` : '',
      d.vehiculo ? `Vehículo: ${d.vehiculo}` : '',
      d.codigoPostal ? `Código postal: ${d.codigoPostal}` : '',
      `Se anotó para ${QUE_EQUIPO[d.tipo]} en ${donde}${municipio}.`,
      lugar
        ? origenLugar === 'ubicacion'
          ? 'La ciudad salió de su ubicación.'
          : 'Eligió su ciudad de la lista.'
        : 'Escribió su ciudad a mano (no dio su ubicación).',
    ]
      .filter(Boolean)
      .join('\n'),
    zonaId: zona?.id ?? null,
    asuntoCorreo: en ? `You're on the list, ${d.nombre}` : `Ya estás en la lista, ${d.nombre}`,
    intro: en
      ? `You're signed up to ${que} with Divoox in ${donde}. We'll email you first the moment we open in your area. Thanks for being early.`
      : `Quedaste anotado para ${que} con Divoox en ${donde}. Te avisamos primero, por este correo, en cuanto abramos en tu zona. Gracias por llegar temprano.`,
  });
  return c.json(
    {
      ok: true,
      zona: zona ? { id: zona.id, nombre: zona.nombre } : null,
      // C-ESPERA-LUGAR-REAL: la ciudad que quedó guardada, para mostrársela a la persona.
      lugar: lugar ? { ...lugar, escrito: donde, origen: origenLugar } : null,
    },
    201,
  );
});

espera.get('/admin/lista-espera', async (c) => {
  exigir(c, 'admin');
  const tipo = c.req.query('tipo');
  // C-PERMISOS-FINOS: con alcance limitado, solo quien pidió en una de sus ciudades (o países). La
  // lista de espera es la del reparto de comida (comensales, restaurantes y repartidores): cuenta
  // como servicio «comida» para quien tiene servicios limitados.
  const alc = filtroAlcance(accesoDe(c), { zona: 'zona_id', servicio: "'comida'" });
  const { results } = await base(c)
    .prepare(
      `SELECT id, tipo, zona_id AS zonaId, nombre, correo, telefono, ciudad, codigo_postal AS codigoPostal, negocio, vehiculo, idioma, pais, origen, creado_en AS fecha
       FROM lista_espera WHERE ${tipo ? 'tipo = ?' : '1'}${alc.sql} ORDER BY creado_en DESC LIMIT 500`,
    )
    .bind(...(tipo ? [tipo] : []), ...alc.valores)
    .all();
  const { results: totales } = await base(c)
    .prepare(`SELECT tipo, COUNT(*) AS n FROM lista_espera WHERE 1${alc.sql} GROUP BY tipo`)
    .bind(...alc.valores)
    .all<{ tipo: string; n: number }>();
  // De qué países nos están pidiendo: decide a dónde se abre después.
  const { results: paises } = await base(c)
    .prepare(
      `SELECT pais, COUNT(*) AS n FROM lista_espera WHERE pais <> ''${alc.sql} GROUP BY pais ORDER BY n DESC`,
    )
    .bind(...alc.valores)
    .all<{ pais: string; n: number }>();
  return c.json({
    personas: results,
    totales: Object.fromEntries(totales.map((t) => [t.tipo, Number(t.n)])),
    porPais: Object.fromEntries(paises.map((p) => [p.pais, Number(p.n)])),
  });
});
