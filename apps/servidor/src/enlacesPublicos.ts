/* eslint-disable security/detect-unsafe-regex -- ancladas al inicio y al fin, sin repeticiones anidadas: la dirección se recorre una vez */
/**
 * C-ENLACE-ENCUENTRA-SU-ESTADO (1 ene 2027, antes de mudar Carabobo) — Venezuela. Un enlace que la persona
 * recibe (su recibo, el viaje compartido con la familia, el contrato por firmar, «confirma tu correo») no
 * trae sesión ni dice de qué ciudad es: entra por la central. Con su estado encendido, esa fila vive en la
 * base del estado y el enlace decía «no existe». Estas rutas, si la base que las atiende no tiene la fila,
 * se buscan en las demás. Una ruta nueva con un código en la dirección que no esté aquí ni en la lista de
 * las que llevan sesión pone en rojo `enlacesPublicos.test.ts`.
 */
export const ENLACES_PUBLICOS: readonly RegExp[] = [
  /^\/datos\/recibos\/(?!preferencia$)[^/]+(\/pdf)?$/,
  /^\/datos\/publico\/(viaje|recorrido|recibo-saldo|pedido|ubicacion|invitacion|linea)\/[^/]+(\/.+)?$/,
  /^\/datos\/publico\/whatsapp\/foto\/[^/]+$/,
  /^\/datos\/contratos\/(descarga\/)?[^/]+(\/(pdf|pdf-a-mano|firmar))?$/,
  /^\/datos\/(lineas|flota)\/invitacion\/[^/]+$/,
  /^\/datos\/entregas\/foto\/[^/]+$/,
  /^\/datos\/v1\/flex\/(seguimiento|invitacion-conductor|invitacion-dueno|publico\/ubicacion)\/[^/]+(\/foto)?$/,
  /^\/datos\/(restaurantes|tiendas|camiones)\/[^/]+(\/(resenas|franjas|productos|fotos\/[^/]+))?$/,
  /^\/datos\/camiones\/documentos\/[^/]+\/ver$/,
  /^\/datos\/tickets\/[^/]+(\/(mensajes|adjuntos))?$/,
  /^\/datos\/adjuntos\/[^/]+$/,
  /^\/datos\/connect\/continuar\/[^/]+$/,
  /^\/datos\/lugares\/fotos\/[^/]+$/,
  /^\/datos\/tabulador\/encuesta\/[^/]+(\/votos)?$/,
  /^\/datos\/reminders\/off$/,
  /^\/datos\/cuentas\/confirmar$/,
  /^\/datos\/cuentas\/(pase-web|puente)\/[^/]+$/,
  /^\/datos\/grupos\/[^/]+$/,
];

/** El punto de venta o el sistema de una empresa entra con su llave, que vive en la base de su comercio. */
export const LLAVE_DE_API = /^\/datos\/v1\//;

export const esEnlacePublico = (ruta: string) => ENLACES_PUBLICOS.some((r) => r.test(ruta));

/** ¿La base que contestó no tenía esa fila? (no escribió nada: se puede preguntar a otra). */
export function noEstabaAqui(ruta: string, res: Response): boolean {
  if (res.status === 404) return true;
  // Confirmar el correo dice 410 tanto si venció como si esa base nunca vio el enlace.
  if (ruta === '/datos/cuentas/confirmar') return res.status === 410;
  // El pase a la web redirige siempre; solo abre la sesión donde vive el pase.
  if (/^\/datos\/cuentas\/(pase-web|puente)\//.test(ruta))
    return res.status === 302 && !res.headers.get('set-cookie');
  return false;
}
