import { PAISES_CAMIONES } from '@tumbite/compartido';

/**
 * ¿Pide desde fuera de Venezuela? Lo dice la red (Cloudflare), sin permiso de ubicación ni preguntas. Sin
 * país, o por una red anónima («XX», «T1»), no se supone nada: queda la frase de siempre.
 */
export function desdeFuera(c: { req: { header: (n: string) => string | undefined } }): boolean {
  const pais = (c.req.header('cf-ipcountry') ?? '').toUpperCase();
  return /^[A-Z]{2}$/.test(pais) && pais !== 'XX' && !PAISES_CAMIONES.includes(pais);
}
