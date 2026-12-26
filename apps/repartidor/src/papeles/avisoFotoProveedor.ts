import { type Idioma, type VehiculoDeFoto, fotoSeLeeSola } from '@tumbite/compartido';
import type { Verificacion } from './logica';

/**
 * C-LINEA-FOTO-PROVEEDOR (26 dic 2026) — todos los países, Driver para Android. La línea junto al botón que envía
 * cada foto de verificación. Texto exacto de Gerencia: informa, no pide nada, y no se cambia sin su dictamen.
 */
const LINEA_FOTO = {
  es: {
    linea:
      'Al enviar esta foto, un proveedor externo la revisa automáticamente y puede usarla para mejorar su servicio, según sus condiciones.',
    privacidad: 'Privacidad',
  },
  en: {
    linea:
      'When you send this photo, an outside provider reviews it automatically and may use it to improve its service, under its own terms.',
    privacidad: 'Privacy',
  },
} as const;
export const textosLineaFoto = (idioma: Idioma) =>
  idioma === 'en' ? LINEA_FOTO.en : LINEA_FOTO.es;

/** Lo que se sabe de la persona, de la lectura de «Tus papeles» que la app ya hace. `null` = todavía nada. */
export type LoSabido = {
  permisoIa?: boolean | null;
  pasos?: readonly Pick<Verificacion['pasos'][number], 'paso'>[];
} | null;

/** Su país no pide el reverso del documento: si lo sube igual, no se lee. */
const sinReverso = (s: LoSabido) =>
  Boolean(s?.pasos?.some((p) => p.paso === 'doc_frente')) &&
  !s?.pasos?.some((p) => p.paso === 'doc_reverso');

/**
 * Sale a todos en Android, sin mirar si contestaron el aviso de las fotos. No sale en el iPhone, ni a quien
 * eligió que sus fotos las revise una persona (no van al proveedor), ni en una foto que nadie lee sola.
 */
export function saleLineaFoto(
  sistema: string,
  foto: string,
  vehiculo: VehiculoDeFoto | undefined,
  sabido: LoSabido,
): boolean {
  if (sistema !== 'android' || sabido?.permisoIa === false) return false;
  if (foto === 'doc_reverso' && sinReverso(sabido)) return false;
  return fotoSeLeeSola(foto, vehiculo);
}

// Un solo dato para todas las pantallas: ninguna vuelve a preguntarle al servidor por él.
let sabido: LoSabido = null;
const oyentes = new Set<() => void>();
export const loSabido = () => sabido;
export function oirLoSabido(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
/** Lo llaman `usePapeles` (cada lectura y al salir de la cuenta) y el ajuste del perfil al cambiarlo. */
export function recordarLoSabido(nuevo: LoSabido) {
  sabido = nuevo;
  oyentes.forEach((f) => f());
}
