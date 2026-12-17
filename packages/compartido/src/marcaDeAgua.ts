/**
 * C-MARCA-DE-AGUA (17 dic 2026, Richard: «cuando se hagan esas capturas, obligar a tener gotas de
 * agua… del logo de nosotros»). Todos los países · Divoox, Driver y la web.
 *
 * El teléfono no deja que una app cambie la captura que toma la persona, y bloquear la captura
 * (FLAG_SECURE en Android) está PROHIBIDO: la gente comparte el viaje por seguridad. Lo que sí se
 * puede, y es lo que hacen las apps que marcan lo que se comparte, es dibujar siempre una marca de
 * agua suave: así toda captura (también un recorte) la lleva. Ficha:
 * `docs/investigaciones-rea/2026-12-17-marca-de-agua-capturas.md`.
 *
 * Esta es la ÚNICA pieza que decide cómo va: el isotipo oficial (vector 05, para fondo claro), sin
 * inclinarlo ni deformarlo (manual de marca), pequeño, repetido en rejilla abierta con filas
 * corridas, y muy tenue para no tapar ningún dato. La usan `MarcaDeAgua` (apps, paquete móvil) y
 * `ViajeCompartido` (web).
 *
 * Pantallas con marca de agua: el viaje en curso del cliente (Moto, Carro y envíos), el recibo del
 * viaje, la oferta del conductor (viajes y pedidos) y la página de «Compartir mi viaje».
 */

import { ISOTIPO_DIVOOX_SVG } from './isotipoDivoox.generado';

/** Lado del isotipo, en puntos (px en la web). */
export const LADO_MARCA_AGUA = 36;
/** Distancia entre isotipos de una misma fila y entre filas. */
export const PASO_X_MARCA_AGUA = 128;
export const PASO_Y_MARCA_AGUA = 148;
/** Tenue: se ve en la captura, nunca tapa un número ni una dirección. */
export const OPACIDAD_MARCA_AGUA = 0.07;
/** Dónde cae el primer isotipo (arriba a la izquierda). */
const INICIO_X = 20;
const INICIO_Y = 28;

export type PuntoMarcaAgua = { x: number; y: number };

/**
 * Dónde va cada isotipo en un área de `ancho` × `alto`. Las filas pares van corridas medio paso,
 * para que la rejilla no forme columnas rectas. Solo los que caben enteros: ninguno sale cortado.
 */
export function posicionesMarcaAgua(ancho: number, alto: number): PuntoMarcaAgua[] {
  if (!(ancho > 0) || !(alto > 0)) return [];
  const puntos: PuntoMarcaAgua[] = [];
  for (let fila = 0; ; fila++) {
    const y = INICIO_Y + fila * PASO_Y_MARCA_AGUA;
    if (y + LADO_MARCA_AGUA > alto) break;
    const corrido = fila % 2 === 1 ? PASO_X_MARCA_AGUA / 2 : 0;
    for (let x = INICIO_X + corrido; x + LADO_MARCA_AGUA <= ancho; x += PASO_X_MARCA_AGUA)
      puntos.push({ x, y });
    // Tope de seguridad: una pantalla absurda (o un error de medida) no dibuja miles.
    if (puntos.length > 400) break;
  }
  return puntos;
}

/**
 * Para la web: el mismo patrón como fondo CSS. Un cuadro de `PASO_X` × `2·PASO_Y` con dos isotipos
 * (la fila normal y la corrida) que se repite. Los trazos son los del vector oficial, tal cual.
 */
export function svgCuadroMarcaAgua(): string {
  const iso = (x: number, y: number) =>
    ISOTIPO_DIVOOX_SVG.replace(
      /<svg ([^>]*?)width="\d+" height="\d+"/,
      `<svg $1x="${x}" y="${y}" width="${LADO_MARCA_AGUA}" height="${LADO_MARCA_AGUA}"`,
    );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PASO_X_MARCA_AGUA}" height="${PASO_Y_MARCA_AGUA * 2}">` +
    iso(INICIO_X, INICIO_Y) +
    iso(INICIO_X + PASO_X_MARCA_AGUA / 2, INICIO_Y + PASO_Y_MARCA_AGUA) +
    '</svg>'
  );
}

/** Los estilos de la capa de la web (encima del contenido, sin recibir clics). */
export function estiloWebMarcaAgua(): Record<string, string | number> {
  return {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    zIndex: 1,
    opacity: OPACIDAD_MARCA_AGUA,
    backgroundImage: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgCuadroMarcaAgua())}")`,
    backgroundRepeat: 'repeat',
    backgroundSize: `${PASO_X_MARCA_AGUA}px ${PASO_Y_MARCA_AGUA * 2}px`,
  };
}
