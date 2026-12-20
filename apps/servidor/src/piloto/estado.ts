// Solo ensayo. Sin rutas públicas. El receptor se instala en Global y la consulta en el destino.
import { sign, verify } from 'hono/jwt';
import type { estadoEnGlobal } from './pasaporte';

type Pais = 'VE' | 'CO';
type Estado = ReturnType<typeof estadoEnGlobal>;
type Enviar = (comprobante: string) => ReturnType<Estado>;
const aud = 'divoox-ensayo/global/estado';
const falla = () => new Error('Pase no disponible');
const hash = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const segundos = () => Math.floor(Date.now() / 1000);
export const esquemaEstado = `CREATE TABLE IF NOT EXISTS piloto_consultas (
  id TEXT PRIMARY KEY NOT NULL, vence INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS piloto_consultas_expiran ON piloto_consultas(vence)`;

export function consultaFirmada(pais: Pais, clave: string, ref: string, enviar: Enviar) {
  if (!hash(ref) || !hash(clave)) throw falla();
  return async (huella: string) => {
    if (!hash(huella)) throw falla();
    const iat = segundos();
    const prueba = await sign(
      { iss: pais, aud, iat, exp: iat + 30, jti: crypto.randomUUID(), sub: ref, huella },
      clave,
      'HS256',
    );
    const resultado = await enviar(prueba);
    if (
      segundos() >= iat + 30 ||
      resultado.paisServicio !== pais ||
      resultado.rol !== 'cliente' ||
      !resultado.globalId
    )
      throw falla();
    return resultado;
  };
}

export function recibirConsulta(
  global: D1Database,
  pais: Pais,
  claves: Readonly<Record<Pais, string>>,
  estado: Estado,
): Enviar {
  if (
    (pais !== 'CO' && pais !== 'VE') ||
    !hash(claves.CO) ||
    !hash(claves.VE) ||
    claves.CO === claves.VE
  )
    throw falla();
  return async (prueba) => {
    if (typeof prueba !== 'string' || prueba.length > 1400) throw falla();
    const p = await verify(prueba, pais === 'CO' ? claves.CO : claves.VE, {
      alg: 'HS256',
      iss: pais,
      aud,
    }).catch(() => null);
    const t = segundos();
    if (
      !p ||
      p.iss !== pais ||
      p.aud !== aud ||
      !hash(p.sub) ||
      !hash(p.huella) ||
      typeof p.jti !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(p.jti) ||
      typeof p.iat !== 'number' ||
      !Number.isSafeInteger(p.iat) ||
      p.iat > t ||
      p.exp !== p.iat + 30 ||
      p.exp <= t
    )
      throw falla();
    const unico = await global
      .prepare(
        'INSERT INTO piloto_consultas(id,vence) VALUES(?,?) ON CONFLICT(id) DO NOTHING RETURNING id',
      )
      .bind(p.jti, p.exp)
      .first();
    if (!unico) throw falla();
    const u = await estado(p.huella, p.sub);
    if (u.paisServicio !== pais || segundos() >= p.exp) throw falla();
    return u;
  };
}

// Limpieza programable fuera de la ruta de lectura. Los vencidos son inválidos aunque sigan almacenados.
export async function limpiarConsultas(global: D1Database) {
  return global
    .prepare(
      'DELETE FROM piloto_consultas WHERE id IN (SELECT id FROM piloto_consultas WHERE vence<=? ORDER BY vence LIMIT 100)',
    )
    .bind(segundos())
    .run();
}

// El servicio de ensayo se inyecta. El dominio reservado no resuelve a producción.
// Nunca confiar en un URL ni en encabezados aportados por la aplicación móvil.
const urlEstado = 'https://global.invalid/datos/ensayo/estado';
type Servicio = (peticion: Request) => Promise<Response>;
const headers = { 'Cache-Control': 'no-store' };
export function servicioEstado(recibir: Enviar): Servicio {
  return async (peticion) => {
    if (peticion.url !== urlEstado || peticion.method !== 'POST' || peticion.body !== null)
      return new Response(null, { status: 400, headers });
    const auth = peticion.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return new Response(null, { status: 401, headers });
    try {
      const { globalId, paisServicio, rol } = await recibir(auth.slice(7));
      return Response.json({ globalId, paisServicio, rol }, { headers });
    } catch {
      return new Response(null, { status: 403, headers });
    }
  };
}

export function enlaceEstado(servicio: Servicio): Enviar {
  return async (prueba) => {
    const control = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const solicitar = async () => {
        const r = await servicio(
          new Request(urlEstado, {
            method: 'POST',
            redirect: 'manual',
            cache: 'no-store',
            signal: control.signal,
            headers: { Authorization: 'Bearer ' + prueba },
          }),
        );
        if (r.status !== 200 || r.redirected || r.headers.get('Cache-Control') !== 'no-store')
          throw falla();
        const dato = (await r.json()) as {
          globalId?: unknown;
          paisServicio?: unknown;
          rol?: unknown;
        };
        if (
          typeof dato.globalId !== 'string' ||
          !dato.globalId ||
          dato.rol !== 'cliente' ||
          (dato.paisServicio !== 'VE' && dato.paisServicio !== 'CO')
        )
          throw falla();
        return {
          globalId: dato.globalId,
          paisServicio: dato.paisServicio as Pais,
          rol: 'cliente' as const,
        };
      };
      return await Promise.race([
        solicitar(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            control.abort();
            reject(falla());
          }, 3000);
        }),
      ]);
    } catch {
      throw falla();
    } finally {
      clearTimeout(timer);
    }
  };
}
