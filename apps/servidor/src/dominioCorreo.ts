import { correoConErrata, entornoDeHost, MENSAJE_CORREO_ERRATA } from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/**
 * C-CORREO-ERRATA (30 nov 2026, todos los países): el servidor no acepta un correo nuevo que no puede
 * recibir nada. Dos filtros:
 *   1. La errata segura de un proveedor grande (gmsil.com, gmial.com…), siempre. Muchas tienen dueño y
 *      reciben correo: los registros DNS no las atajan.
 *   2. En producción, el dominio sin buzón: no existe, o no tiene registro de correo (MX) ni dirección
 *      (A), o declara que no recibe nada (MX nulo, «0 .»). Se pregunta por DNS sobre HTTPS de
 *      Cloudflare; si esa consulta falla, se deja pasar (nunca se frena un registro por un tropiezo de red).
 * En pruebas y en local no se pregunta al DNS: las cuentas de prueba usan ejemplo.com, que no tiene buzón.
 */
export const MENSAJE_DOMINIO_SIN_CORREO =
  'Ese correo no puede recibir mensajes: lo que va después de la arroba no existe o no tiene correo. Revisa que esté bien escrito.';

export type ConsultaDns = (nombre: string, tipo: 'MX' | 'A') => Promise<DnsRespuesta | null>;
export type DnsRespuesta = { estado: number; datos: string[] };

async function dnsSobreHttps(nombre: string, tipo: 'MX' | 'A'): Promise<DnsRespuesta | null> {
  try {
    const r = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nombre)}&type=${tipo}`,
      { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(3_000) },
    );
    if (!r.ok) return null;
    const j = (await r.json()) as { Status?: number; Answer?: { type: number; data: string }[] };
    const codigo = tipo === 'MX' ? 15 : 1;
    return {
      estado: j.Status ?? -1,
      datos: (j.Answer ?? []).filter((a) => a.type === codigo).map((a) => a.data),
    };
  } catch {
    return null;
  }
}

let consultar: ConsultaDns = dnsSobreHttps;
/** Solo para las pruebas: cambia la consulta DNS (null vuelve a la de Cloudflare). */
export function usarConsultaDns(f: ConsultaDns | null) {
  consultar = f ?? dnsSobreHttps;
}

/** ¿El dominio puede recibir correo? null = no se pudo saber (se deja pasar). */
export async function dominioRecibeCorreo(dominio: string): Promise<boolean | null> {
  const mx = await consultar(dominio, 'MX');
  if (!mx) return null;
  if (mx.estado === 3) return false; // NXDOMAIN: el dominio no existe
  if (mx.estado !== 0) return null;
  if (mx.datos.length) return !mx.datos.every((d) => /^0\s+\.?$/.test(d.trim())); // MX nulo
  const a = await consultar(dominio, 'A');
  if (!a) return null;
  if (a.estado === 3) return false;
  if (a.estado !== 0) return null;
  return a.datos.length > 0; // sin MX, el correo va a la dirección A (RFC 5321)
}

/** Lanza 422 si el correo nuevo no puede recibir nada. `url` es la de la petición (decide el entorno). */
export async function exigirCorreoQueRecibe(url: string, correo: string): Promise<void> {
  if (correoConErrata(correo)) throw new ErrorDatos(MENSAJE_CORREO_ERRATA, 'correo', 422);
  if (entornoDeHost(new URL(url).host) !== 'produccion') return;
  const dominio = correo.trim().toLowerCase().split('@')[1] ?? '';
  if (!dominio || dominio.endsWith('.invalid')) return;
  if ((await dominioRecibeCorreo(dominio)) === false)
    throw new ErrorDatos(MENSAJE_DOMINIO_SIN_CORREO, 'correo', 422);
}
