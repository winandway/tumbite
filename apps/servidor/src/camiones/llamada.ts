import { type Context, Hono } from 'hono';
import { etiquetaLlamada, primerNombre } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { avisarLlamadaPerdida, notificar } from '../notificaciones';
import {
  ESTADO_LLAMADA_APP,
  SEGUNDOS_TIMBRE,
  livekitConfigurado,
  paisesLlamadaApp,
  permisoLivekit,
} from '../rutas/llamadaApp';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { type FilaAcuerdo, acuerdoPorId, sqlSinBloqueo } from './comun';
import { conSitio, sinCamionesEnSuApp } from './dondeContestar';

/**
 * C-CAMIONES-LLAMADA (26 dic 2026, aprobado por Gerencia con la demostración: «desde ahora pueden
 * llamarse por la app») — Venezuela, también con el cliente fuera del país. La misma llamada por
 * internet de los viajes (C-LLAMADA-APP) entre el cliente y su conductor contratado: desde que se
 * acepta el acuerdo hasta que el flete queda pagado. Nadie ve el número de nadie, nunca: aquí no hay
 * opción de llamar a la línea aunque en los viajes del país sí la haya.
 */
export const camionesLlamada = new Hono<{ Bindings: Env; Variables: Variables }>();
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

const { llamando, enCurso, rechazada, colgada, sinRespuesta, terminada } = ESTADO_LLAMADA_APP;
const SIN_LLAMADA = {
  disponible: false,
  entrante: null as { id: string; de: 'cliente' | 'conductor' } | null,
  telefonoOtro: null,
  numerosVisibles: false,
};

type Fila = {
  id: string;
  acuerdo_id: string;
  de_usuario: string;
  estado: string;
  vencida: number;
  vieja: number;
};
/** Una contestada que nadie cerró (las dos apps sin señal) se da por terminada: el flete dura días. */
const MINUTOS_EN_CURSO = 60;
type Llamable = Pick<
  FilaAcuerdo,
  'id' | 'cliente_id' | 'conductor_id' | 'estado' | 'paso' | 'pais'
>;

const SQL_FILA = `SELECT id, acuerdo_id, de_usuario, estado,
    (creado_en <= datetime('now', '-${SEGUNDOS_TIMBRE} seconds')) AS vencida,
    (creado_en <= datetime('now', '-${MINUTOS_EN_CURSO} minutes')) AS vieja FROM camiones_llamadas`;
const visible = (f: Fila) =>
  f.estado === llamando && Number(f.vencida) === 1
    ? sinRespuesta
    : f.estado === enCurso && Number(f.vieja) === 1
      ? terminada
      : f.estado;
/** El estado como lo espera la pantalla de la llamada, sin el «app_». */
const paraLaApp = (estado: string) => estado.slice('app_'.length);
const seLlaman = (a: Llamable) => a.estado === 'aceptado' && a.paso !== null && a.paso !== 'pagado';

/** Los fletes de la lista en los que hoy se pueden llamar: contratados, sin bloqueo y con el país encendido. */
async function conLlamada(env: Env, db: D1Database, lista: Llamable[]): Promise<Set<string>> {
  const vivos = livekitConfigurado(env) ? lista.filter(seLlaman) : [];
  if (!vivos.length) return new Set();
  const paises = env.SITIO_DE_PRUEBAS === 'si' ? null : await paisesLlamadaApp(db);
  const { results } = await db
    .prepare(
      `SELECT a.id FROM camiones_acuerdos a WHERE a.id IN (SELECT value FROM json_each(?))
         AND ${sqlSinBloqueo('a.cliente_id', 'a.conductor_id')}`,
    )
    .bind(JSON.stringify(vivos.filter((a) => !paises || paises.includes(a.pais)).map((a) => a.id)))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** Lo que cada tarjeta de flete necesita: si se pueden llamar y si le está sonando. Solo lee. */
export async function llamadasDe(env: Env, db: D1Database, lista: Llamable[], yo: string) {
  const abiertas = await conLlamada(env, db, lista);
  const { results } = abiertas.size
    ? await db
        .prepare(
          `${SQL_FILA} WHERE acuerdo_id IN (SELECT value FROM json_each(?)) AND estado = '${llamando}'
             AND de_usuario != ? AND creado_en > datetime('now', '-${SEGUNDOS_TIMBRE} seconds')`,
        )
        .bind(JSON.stringify([...abiertas]), yo)
        .all<Fila>()
    : { results: [] };
  return (a: Llamable) => {
    if (!abiertas.has(a.id)) return SIN_LLAMADA;
    const f = results.find((x) => x.acuerdo_id === a.id);
    const de = f?.de_usuario === a.cliente_id ? ('cliente' as const) : ('conductor' as const);
    return { ...SIN_LLAMADA, disponible: true, entrante: f ? { id: f.id, de } : null };
  };
}

const cambiar = (db: D1Database, f: Fila, a: string) =>
  db
    .prepare('UPDATE camiones_llamadas SET estado = ? WHERE id = ? AND estado = ?')
    .bind(a, f.id, f.estado)
    .run();

/** El flete, solo para sus dos personas (a los demás, «no existe»). */
async function fleteDe(c: Ctx) {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const a = await acuerdoPorId(db, c.req.param('id') ?? '');
  if (!a || (u.id !== a.cliente_id && u.id !== a.conductor_id))
    throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  return { u, db, a, soyCliente: u.id === a.cliente_id };
}
type Flete = Awaited<ReturnType<typeof fleteDe>>;

async function llamadaDe(c: Ctx, { db, a }: Flete) {
  const f = await db
    .prepare(`${SQL_FILA} WHERE id = ? AND acuerdo_id = ?`)
    .bind(c.req.param('llamada') ?? '', a.id)
    .first<Fila>();
  if (!f) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
  return f;
}

/** El permiso para entrar a la sala de ESTA llamada: una sala por llamada, solo micrófono. */
async function entrada(env: Env, { u, a, soyCliente }: Flete, id: string, estado: string) {
  const sala = `flete-${a.id}-${id}`;
  const token = await permisoLivekit(env, {
    sala,
    identidad: soyCliente ? 'cliente' : 'conductor',
    nombre: primerNombre(u.nombre),
  });
  return { llamada: { id, estado, url: String(env.LIVEKIT_URL), sala, token } };
}

const RUTA = '/camiones/acuerdos/:id/llamada-app';

camionesLlamada.post(RUTA, limiteIntentos(20, 60_000), async (c) => {
  const f = await fleteDe(c);
  const { u, db, a, soyCliente } = f;
  if (!(await conLlamada(c.env, db, [a])).has(a.id))
    throw new ErrorDatos(
      'La llamada por la app no está disponible ahora. Escríbele por el chat.',
      undefined,
      409,
    );
  const previa = await db
    .prepare(`${SQL_FILA} WHERE acuerdo_id = ? ORDER BY creado_en DESC, rowid DESC LIMIT 1`)
    .bind(a.id)
    .first<Fila>();
  if (previa) {
    const estado = visible(previa);
    if (previa.estado !== estado) await cambiar(db, previa, estado);
    // Si los dos tocan «Llamar» a la vez, el segundo contesta la del primero (una sola sala).
    if (estado === llamando && previa.de_usuario !== u.id) {
      await cambiar(db, previa, enCurso);
      return c.json(await entrada(c.env, f, previa.id, paraLaApp(enCurso)));
    }
    // La suya todavía sonando, o la que ya está en curso: se vuelve a entrar a la misma.
    if (estado === llamando || estado === enCurso)
      return c.json(await entrada(c.env, f, previa.id, paraLaApp(estado)));
  }
  const id = nuevoId();
  await db
    .prepare(
      'INSERT INTO camiones_llamadas (id, acuerdo_id, de_usuario, estado) VALUES (?, ?, ?, ?)',
    )
    .bind(id, a.id, u.id, llamando)
    .run();
  const quien = primerNombre(u.nombre);
  const sinApp = soyCliente && (await sinCamionesEnSuApp(db, [a.conductor_id])).has(a.conductor_id);
  const aviso = notificar(
    c.env,
    db,
    soyCliente ? { id: a.conductor_id, app: 'repartidor' } : { id: a.cliente_id, app: 'cliente' },
    (i) => ({
      titulo:
        i === 'en'
          ? `${quien}, ${soyCliente ? 'your haul customer' : 'your truck driver'}, is calling`
          : `${quien}, ${soyCliente ? 'el cliente de tu flete' : 'el conductor de tu camión'}, te está llamando`,
      cuerpo: sinApp
        ? conSitio(i === 'en' ? 'Answer the call.' : 'Contesta la llamada.', 'camiones_acuerdo', i)
        : i === 'en'
          ? 'Tap to answer in the app.'
          : 'Toca para contestar en la app.',
      // Sin `conductorId`: en la app del cliente abre «Tu camión», donde suena, y no el chat.
      datos: { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id, llamadaApp: id },
      canal: 'llamada',
      etiqueta: etiquetaLlamada(id),
      vigenciaSegundos: SEGUNDOS_TIMBRE,
    }),
  ).catch((e: unknown) => console.error('camiones: aviso de la llamada', a.id, String(e)));
  if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(aviso);
  else await aviso;
  return c.json(await entrada(c.env, f, id, paraLaApp(llamando)));
});

/** El estado, para la pantalla de quien llama. No escribe nada. */
camionesLlamada.get(`${RUTA}/:llamada`, async (c) =>
  c.json({ estado: paraLaApp(visible(await llamadaDe(c, await fleteDe(c)))) }),
);

camionesLlamada.post(`${RUTA}/:llamada/contestar`, async (c) => {
  const f = await fleteDe(c);
  const ll = await llamadaDe(c, f);
  if (ll.de_usuario === f.u.id) throw new ErrorDatos('Esa llamada no existe.', undefined, 404);
  const estado = visible(ll);
  if (
    (estado !== llamando && estado !== enCurso) ||
    !(await conLlamada(c.env, f.db, [f.a])).has(f.a.id)
  )
    throw new ErrorDatos(
      'Esa llamada ya terminó. Puedes llamar tú desde el flete.',
      undefined,
      409,
    );
  if (estado === llamando) await cambiar(f.db, ll, enCurso);
  return c.json(await entrada(c.env, f, ll.id, paraLaApp(enCurso)));
});

camionesLlamada.post(`${RUTA}/:llamada/terminar`, async (c) => {
  const f = await fleteDe(c);
  const ll = await llamadaDe(c, f);
  const estado = visible(ll);
  const final =
    estado === enCurso
      ? terminada
      : estado === llamando
        ? ll.de_usuario === f.u.id
          ? colgada
          : rechazada
        : estado;
  const cambio = final !== ll.estado ? await cambiar(f.db, ll, final) : null;
  // C-LLAMADA-SUENA: colgó quien llamaba; el teléfono del otro deja de timbrar.
  if (final === colgada && cambio?.meta.changes)
    await avisarLlamadaPerdida(
      c.env,
      f.db,
      f.soyCliente
        ? { id: f.a.conductor_id, app: 'repartidor' }
        : { id: f.a.cliente_id, app: 'cliente' },
      {
        id: ll.id,
        quien: primerNombre(f.u.nombre),
        datos: { tipo: 'camiones_acuerdo', cargaId: f.a.carga_id, acuerdoId: f.a.id },
      },
    );
  return c.json({ estado: paraLaApp(final) });
});
