import { crearApi } from '@tumbite/compartido';
import { DATOS } from './sitio';

/**
 * C-DOMINIO-DIVISIONES: la API del panel de empresas cuando corre como sitio aparte. El armado del
 * sitio aparte cambia la del panel general (apps/panel/src/panel/api.ts) por esta, para que TODAS las
 * piezas hablen con divoox.com. La sesión viaja en la cookie segura de divoox.com (mismo sitio:
 * flex.divoox.com y divoox.com comparten divoox.com), con «credentials: include».
 */
/** De dónde se piden los datos crudos (letras, archivos): divoox.com. */
export const BASE_DATOS = DATOS;

export const api = crearApi({
  base: DATOS,
  // C-FLEX-IDIOMA-CHINO: el servidor sabe español e inglés; con el chino ('zh-CN') se le habla en inglés.
  idioma: () => (document.documentElement.lang === 'es' ? 'es' : 'en'),
  pase: () => (window as unknown as { tumbitePase?: string }).tumbitePase,
});

export async function pedir<T>(
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  ruta: string,
  cuerpo?: unknown,
  extra?: { cabeceras?: Record<string, string>; senal?: AbortSignal },
): Promise<T> {
  return api.pedir<T>(metodo, ruta, cuerpo, extra);
}

/** Crear algo en Divoox Flex: cada intento lleva su propia clave de idempotencia. */
export function crear<T>(ruta: string, cuerpo: unknown): Promise<T> {
  return api.pedir<T>('POST', ruta, cuerpo, {
    cabeceras: { 'idempotency-key': crypto.randomUUID() },
  });
}
