import { crearApi } from '@tumbite/compartido';
import { crearCeldasPanel } from './celdasPanel';

/** El panel vive en el mismo sitio que el servidor: la sesión viaja en una cookie segura. */
/** De dónde se piden los datos: el mismo sitio (el panel aparte de Flex pone aquí divoox.com). */
export const BASE_DATOS = '';

export const api = crearApi({
  base: '',
  // El idioma que se está viendo: en las páginas públicas lo decide la dirección (/es o no).
  idioma: () => (document.documentElement.lang === 'es' ? 'es' : 'en'),
  pase: () => (window as unknown as { tumbitePase?: string }).tumbitePase,
  // C-BASE-POR-PAIS fase 3: el equipo ve todos los estados y cada cambio va a la base de su fila.
  celdas: crearCeldasPanel(),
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
