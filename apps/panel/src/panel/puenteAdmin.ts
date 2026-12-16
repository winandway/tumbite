import { createContext, useContext } from 'react';

/**
 * C-KYC-ZONA (15 dic 2026, Richard por Gerencia) — todos los países. Los Gerentes revisan la
 * verificación de los conductores de SU ciudad con la MISMA ficha de Verificaciones del superadmin.
 * Esa ficha llama a `/datos/admin/...`; mientras el gerente la tiene abierta, este puente lleva esas
 * llamadas a su puerta de zona (`/datos/agent/admin/...`), con su sesión de gerente y la zona que
 * mira. El servidor decide qué rutas abre (lista cerrada) y solo deja ver su ciudad.
 */
const PREFIJO_ADMIN = '/datos/admin/';
export const PREFIJO_PUENTE_ZONA = '/datos/agent/admin/';

let puente: { cabeceras: () => Record<string, string> } | null = null;

/** La dirección que de verdad se pide: con el puente encendido, la de la puerta de zona. */
export function rutaAdmin(ruta: string): string {
  if (!puente) return ruta;
  const conSitio = /^https?:\/\/[^/]+/.exec(ruta)?.[0] ?? '';
  const camino = ruta.slice(conSitio.length);
  return camino.startsWith(PREFIJO_ADMIN)
    ? `${conSitio}${PREFIJO_PUENTE_ZONA}${camino.slice(PREFIJO_ADMIN.length)}`
    : ruta;
}

export const puenteAdminEncendido = () => puente !== null;

/**
 * Enciende el puente (al abrir «Verificaciones» del gerente) y devuelve cómo apagarlo (al salir).
 * Envuelve `fetch` del navegador: así pasan por la puerta de zona también las fotos y las piezas que
 * llaman a `fetch` sin el cliente del panel.
 */
export function encenderPuenteAdmin(cabeceras: () => Record<string, string>): () => void {
  const original = window.fetch;
  puente = { cabeceras };
  const envuelto: typeof fetch = (entrada, init) => {
    const url =
      typeof entrada === 'string'
        ? entrada
        : entrada instanceof URL
          ? entrada.toString()
          : (entrada as Request).url;
    const nueva = rutaAdmin(url);
    if (nueva === url || typeof entrada !== 'string') return original(entrada, init);
    const headers = new Headers(init?.headers);
    for (const [k, v] of Object.entries(cabeceras())) headers.set(k, v);
    return original(nueva, { ...init, headers, credentials: 'include' });
  };
  window.fetch = envuelto;
  return () => {
    if (window.fetch === envuelto) window.fetch = original;
    puente = null;
  };
}

/**
 * Dentro de la ficha: `null` = el superadmin (todo); con valor = un Gerente revisando su ciudad. En
 * ese modo se esconde lo que es solo del superadmin (saldo, nombrar gerente, liberar la foto, dar
 * plazo, leer la placa con la IA, la ficha completa de la cuenta) y «Volver» regresa a su bandeja.
 */
export type ModoZona = { alVolver: () => void };
export const ModoKycZona = createContext<ModoZona | null>(null);
export const useModoKycZona = () => useContext(ModoKycZona);
