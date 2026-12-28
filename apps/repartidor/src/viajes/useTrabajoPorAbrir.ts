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
 * trabajo aceptado no se abre; `null` = el inicio de siempre. Lo suelta la respuesta del servidor, nunca un
 * reloj sin red. En duda y con el servidor contestando, TOPE_ABRIENDO_MS evita que un fallo nuestro lo deje
 * atrapado. Ya confirmado no hay tope: es suyo hasta que una lectura buena diga otra cosa.
 */
export function useTrabajoPorAbrir(p: {
  enCurso: AceptarEnCurso | null;
  aviso: AvisoAceptar | null;
  /** El servidor ya dijo que es suyo y se están leyendo sus datos. */
  confirmada: boolean;
  sinRed: boolean;
  idioma: string;
}): string | null {
  const espera = trabajoPorAbrir(p.enCurso, p.aviso);
  // Solo cuenta con red; al volver, el plazo empieza entero.
  const desde = espera && !espera.suyo && !p.sinRed ? (espera.respondio ?? null) : null;
  const [vencida, setVencida] = useState<number | null>(null);
  useEffect(() => {
    if (desde === null) return;
    const reloj = setTimeout(() => setVencida(desde), TOPE_ABRIENDO_MS);
    return () => {
      clearTimeout(reloj);
      setVencida(null);
    };
  }, [desde]);
  if (!espera || (desde !== null && desde === vencida)) return null;
  return textoPorAbrir(
    { de: espera.de, suyo: espera.suyo || p.confirmada, sinRed: p.sinRed },
    p.idioma,
  );
}
