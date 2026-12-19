// Solo ensayo. El adaptador debe viajar por un enlace interno cifrado.
// Cada país conoce únicamente su propia llave. Global valida el canal asignado.
import { sign, verify } from 'hono/jwt';
import { sha256 } from '../cripto';
import { canalPiloto } from './canal';
import type { pasaportePiloto } from './pasaporte';
type Pais = 'VE' | 'CO';
type Flujo = ReturnType<typeof pasaportePiloto>;
type Solicitud = { pase: string; prueba: string };
type Enlace = (s: Solicitud) => ReturnType<Flujo['canjear']>;
const audiencia = 'divoox-ensayo/global/canje';
const error = () => new Error('Canal no disponible');
const segundos = () => Math.floor(Date.now() / 1000);
function verificarClave(k: string) {
  if (typeof k !== 'string' || !/^[a-f0-9]{64}$/.test(k)) throw error();
}
// La referencia debe proceder de la sesión comprobada en origen, nunca del formulario.
export function emisorPiloto(pais: Pais, clave: string, referencia: string, enviar: Enlace) {
  verificarClave(clave);
  if (!/^[a-f0-9]{64}$/.test(referencia)) throw error();
  return async (pase: string) => {
    const iat = segundos();
    const prueba = await sign(
      { iss: pais, aud: audiencia, sub: referencia, iat, exp: iat + 30, jti: await sha256(pase) },
      clave,
      'HS256',
    );
    return enviar({ pase, prueba });
  };
}
export function receptorPiloto(
  global: D1Database,
  flujo: Flujo,
  pais: Pais,
  claves: Readonly<Record<Pais, string>>,
): Enlace {
  verificarClave(claves.VE);
  verificarClave(claves.CO);
  if (claves.VE === claves.CO || (pais !== 'VE' && pais !== 'CO')) throw error();
  const clave = pais === 'VE' ? claves.VE : claves.CO;
  return async ({ pase, prueba }) =>
    canalPiloto(global, flujo, pais, async () => {
      if (
        typeof prueba !== 'string' ||
        prueba.length > 1400 ||
        typeof pase !== 'string' ||
        !/^[a-zA-Z0-9_-]{43}$/.test(pase)
      )
        return null;
      const p = await verify(prueba, clave, { alg: 'HS256', iss: pais, aud: audiencia });
      if (
        p.iss !== pais ||
        p.aud !== audiencia ||
        typeof p.sub !== 'string' ||
        !/^[a-f0-9]{64}$/.test(p.sub) ||
        typeof p.iat !== 'number' ||
        !Number.isSafeInteger(p.iat) ||
        p.iat > segundos() ||
        p.exp !== p.iat + 30 ||
        p.exp <= segundos() ||
        p.jti !== (await sha256(pase))
      )
        return null;
      return { pais, sesion: p.sub };
    })(pase);
}
