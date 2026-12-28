import { useEffect, useState } from 'react';
import {
  TOPE_ABRIENDO_MS,
  type AceptarEnCurso,
  type AvisoAceptar,
  textoPorAbrir,
  trabajoPorAbrir,
} from './aceptarOferta';

/**
 * C-ABRIENDO-SIN-DESCONECTAR (28 dic 2026) — todos los países · Driver. Lo que dice el inicio mientras un
 * trabajo aceptado no se abre; `null` = el inicio de siempre. Nunca lo deja atrapado: aunque nadie conteste,
 * a los TOPE_ABRIENDO_MS vuelve la barra.
 */
export function useTrabajoPorAbrir(
  enCurso: AceptarEnCurso | null,
  aviso: AvisoAceptar | null,
  /** El servidor ya dijo que es suyo y se están leyendo sus datos. */
  confirmada: boolean,
  idioma: string,
): string | null {
  const espera = trabajoPorAbrir(enCurso, aviso);
  const en = espera?.en ?? null;
  const [vencida, setVencida] = useState<number | null>(null);
  useEffect(() => {
    if (en === null) return;
    const reloj = setTimeout(() => setVencida(en), TOPE_ABRIENDO_MS);
    return () => clearTimeout(reloj);
  }, [en]);
  if (!espera || en === vencida) return null;
  return textoPorAbrir({ de: espera.de, suyo: espera.suyo || confirmada }, idioma);
}
