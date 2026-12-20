// Ensayo cerrado. Cada módulo se empaqueta por separado, sin importar el servidor comercial.
import { sign, verify } from 'hono/jwt';
import { consultaFirmada, enlaceEstado, recibirConsulta, servicioEstado } from './estado';
import { estadoEnGlobal } from './pasaporte';
import { validarOrigenEnsayo } from './internacional';
import { santaMarta } from '../../../../packages/compartido/src/pilotoSantaMarta';

const G = 'https://divoox-global-pruebas.divoox-global.workers.dev/datos/ensayo';
const C = 'https://divoox-co-pruebas.divoox-colombia.workers.dev/datos/ensayo';
const interno = 'https://global.invalid/datos/ensayo/estado';
const reloj = () => Math.floor(Date.now() / 1000);
type Canal = { ENTORNO: string; ESTADO_CO: string; SONDA_CO: string };
type Global = Canal & {
  GLOBAL: D1Database;
  ESTADO_VE: string;
  OPERADOR?: string;
  DIAGNOSTICO_HASTA?: string;
};
type Colombia = Canal & { CATALOGO: D1Database; MAGDALENA: D1Database };
type Enviar = (r: Request) => Promise<Response>;
const falla = () => new Error('Ensayo no disponible');
const clave = (s: string) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
function respuesta(status: number) {
  return new Response(null, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Trace-Id': crypto.randomUUID(),
      'X-Ensayo': '1',
    },
  });
}
// Un POST sin datos puede llegar como un flujo vacío. Nunca confiar solo en la cabecera.
async function sinDatos(r: Request) {
  const longitud = r.headers.get('Content-Length');
  if (r.headers.has('Transfer-Encoding') || (longitud !== null && longitud !== '0')) return false;
  if (!r.body) return true;
  if (longitud !== '0' || r.bodyUsed) return false;
  const lector = r.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lector.read().then((parte) => parte.done === true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), 500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    void lector.cancel().catch(() => undefined);
    lector.releaseLock();
  }
}
type Etapa =
  | 'entrada'
  | 'cuerpo'
  | 'configuracion'
  | 'firma'
  | 'campos'
  | 'registro'
  | 'origen'
  | 'colombia'
  | 'revalidacion';
// Ventana explícita de hasta 5 minutos. Nunca guardar la petición, la identidad o el error.
async function diagnosticar(e: Global, etapa: Etapa) {
  const fin = Number(e.DIAGNOSTICO_HASTA);
  const ahora = reloj();
  if (
    e.ENTORNO !== 'ensayo-20dic' ||
    !Number.isSafeInteger(fin) ||
    fin <= ahora ||
    fin > ahora + 300
  )
    return;
  try {
    await e.GLOBAL.prepare(
      "INSERT INTO piloto_auditoria(ventana,servicio,resultado,total) VALUES(?,'sonda',?,1) ON CONFLICT(ventana,servicio,resultado) DO UPDATE SET total=total+1 WHERE total<100",
    )
      .bind(fin, etapa)
      .run();
  } catch {
    // Un fallo de auditoría no altera el rechazo.
  }
}
class CuerpoInvalido extends Error {}
async function entrada(r: Request, e: Canal, base: string) {
  if (
    e.ENTORNO !== 'ensayo-20dic' ||
    !clave(e.ESTADO_CO) ||
    !clave(e.SONDA_CO) ||
    e.ESTADO_CO === e.SONDA_CO
  )
    throw falla();
  if (r.url === base + '/salud' && r.method === 'GET') return respuesta(204);
  if (r.method !== 'POST' || r.headers.has('Origin')) throw falla();
  const a = r.headers.get('Authorization');
  if (!a?.startsWith('Bearer ') || a.length > 1410) throw falla();
  if (!(await sinDatos(r))) throw new CuerpoInvalido();
  return a.slice(7);
}
function post(url: string, token: string, signal: AbortSignal) {
  return new Request(url, {
    method: 'POST',
    redirect: 'manual',
    cache: 'no-store',
    signal,
    headers: { Authorization: 'Bearer ' + token },
  });
}
export async function globalEnsayo(r: Request, e: Global, enviar: Enviar = fetch) {
  let etapa: Etapa = 'entrada';
  try {
    const t = await entrada(r, e, G);
    if (t instanceof Response) return t;
    if (r.url === G + '/sonda') {
      etapa = 'configuracion';
      const k = e.OPERADOR;
      if (
        !k ||
        !clave(k) ||
        !clave(e.ESTADO_VE) ||
        new Set([k, e.ESTADO_CO, e.ESTADO_VE, e.SONDA_CO]).size !== 4
      )
        throw falla();
      etapa = 'firma';
      const p = await verify(t, k, { alg: 'HS256', iss: 'operador-ensayo', aud: G + '/sonda' });
      etapa = 'campos';
      if (
        p.pais !== 'CO' ||
        typeof p.iat !== 'number' ||
        !Number.isSafeInteger(p.iat) ||
        p.iat > reloj() ||
        p.exp !== p.iat + 30 ||
        p.exp <= reloj() ||
        typeof p.jti !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(p.jti) ||
        typeof p.sub !== 'string' ||
        !clave(p.sub) ||
        typeof p.huella !== 'string' ||
        !clave(p.huella)
      )
        throw falla();
      etapa = 'registro';
      if (
        !(await e.GLOBAL.prepare(
          'INSERT INTO piloto_consultas(id,vence) VALUES(?,?) ON CONFLICT(id) DO NOTHING RETURNING id',
        )
          .bind(p.jti, p.exp)
          .first())
      )
        throw falla();
      etapa = 'origen';
      const validar = estadoEnGlobal(e.GLOBAL, 'CO', validarOrigenEnsayo(e.GLOBAL));
      const previo = await validar(p.huella, p.sub);
      if (previo.globalId !== 'sim-ensayo-20dic') throw falla();
      etapa = 'colombia';
      await comprobarColombia(e.SONDA_CO, p.sub, p.huella, enviar);
      etapa = 'revalidacion';
      if ((await validar(p.huella, p.sub)).globalId !== previo.globalId || p.exp <= reloj())
        throw falla();
      return respuesta(204);
    }
    if (r.url !== G + '/estado' || e.ESTADO_VE === e.SONDA_CO) throw falla();
    const validar = validarOrigenEnsayo(e.GLOBAL);
    const receptor = recibirConsulta(
      e.GLOBAL,
      'CO',
      { CO: e.ESTADO_CO, VE: e.ESTADO_VE },
      estadoEnGlobal(e.GLOBAL, 'CO', validar),
    );
    const res = await servicioEstado(receptor)(post(interno, t, r.signal));
    res.headers.set('X-Trace-Id', crypto.randomUUID());
    res.headers.set('X-Content-Type-Options', 'nosniff');
    return res;
  } catch (error) {
    if (r.method === 'POST' && r.url === G + '/sonda' && e.DIAGNOSTICO_HASTA)
      await diagnosticar(e, error instanceof CuerpoInvalido ? 'cuerpo' : etapa);
    return respuesta(403);
  }
}
// Solo desde el operador de Global. La referencia y la huella proceden del piloto.
// Sin reintento automático. Una comprobación nueva usa un identificador distinto.
export async function comprobarColombia(
  sonda: string,
  ref: string,
  huella: string,
  enviar: Enviar = fetch,
) {
  if (!clave(sonda) || !clave(ref) || !clave(huella)) throw falla();
  const iat = reloj();
  const jwt = await sign(
    {
      iss: 'global-ensayo',
      aud: C + '/visita',
      pais: 'CO',
      sub: ref,
      huella,
      iat,
      exp: iat + 30,
      jti: crypto.randomUUID(),
    },
    sonda,
    'HS256',
  );
  const ac = new AbortController();
  const id = setTimeout(() => ac.abort(), 5000);
  try {
    const res = await enviar(post(C + '/visita', jwt, ac.signal));
    if (
      res.status !== 204 ||
      res.redirected ||
      res.headers.get('Cache-Control') !== 'no-store' ||
      reloj() >= iat + 30
    )
      throw falla();
    return true;
  } finally {
    clearTimeout(id);
  }
}
export async function colombiaEnsayo(r: Request, e: Colombia, enviar: Enviar = fetch) {
  try {
    const t = await entrada(r, e, C);
    if (t instanceof Response) return t;
    if (r.url !== C + '/visita' || e.CATALOGO === e.MAGDALENA) throw falla();
    const p = await verify(t, e.SONDA_CO, {
      alg: 'HS256',
      iss: 'global-ensayo',
      aud: C + '/visita',
    });
    if (
      p.pais !== 'CO' ||
      typeof p.iat !== 'number' ||
      !Number.isSafeInteger(p.iat) ||
      p.iat > reloj() ||
      p.exp !== p.iat + 30 ||
      reloj() >= p.exp ||
      typeof p.jti !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(p.jti) ||
      typeof p.sub !== 'string' ||
      !clave(p.sub) ||
      typeof p.huella !== 'string' ||
      !clave(p.huella)
    )
      throw falla();
    if (
      !(await e.CATALOGO.prepare(
        'INSERT INTO piloto_consultas(id,vence) VALUES(?,?) ON CONFLICT(id) DO NOTHING RETURNING id',
      )
        .bind(p.jti, p.exp)
        .first())
    )
      throw falla();
    const confirma = consultaFirmada(
      'CO',
      e.ESTADO_CO,
      p.sub,
      enlaceEstado((req) =>
        enviar(post(G + '/estado', req.headers.get('Authorization')!.slice(7), req.signal)),
      ),
    );
    const usuario = await confirma(p.huella);
    const ciudad = await e.CATALOGO.prepare(
      "SELECT c.zona FROM piloto_ciudades c JOIN piloto_regiones r ON c.region=r.codigo WHERE c.divipola='47001' AND c.nombre='Santa Marta' AND c.estado='borrador' AND r.codigo='47' AND r.nombre='Magdalena' AND r.base_pruebas='divoox-co-magdalena-pruebas'",
    ).first<{ zona: string }>();
    if (ciudad?.zona !== santaMarta.id) throw falla();
    const area = await e.MAGDALENA.prepare(
      "SELECT poligono FROM piloto_cobertura WHERE zona=? AND ciudad='Santa Marta' AND moneda='COP' AND horario='America/Bogota' AND estado='borrador'",
    )
      .bind(ciudad.zona)
      .first<{ poligono: string }>();
    if (
      !area ||
      JSON.stringify(JSON.parse(area.poligono)) !== JSON.stringify(santaMarta.poligono) ||
      (await confirma(p.huella)).globalId !== usuario.globalId ||
      reloj() >= p.exp
    )
      throw falla();
    return respuesta(204);
  } catch {
    return respuesta(403);
  }
}
