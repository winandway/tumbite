import { useSyncExternalStore } from 'react';
import type { RespuestaLugarCuenta } from '@tumbite/compartido';

/**
 * C-UNA-HOJA-A-LA-VEZ (30 nov 2026, Richard por Gerencia) — todos los países. La pregunta
 * «¿Dónde vives?» y el aviso de IA de Driver nunca se tapan: una sola hoja a la vez y en orden fijo.
 * Primero la ciudad; el aviso sale solo cuando esta hoja está «cerrada». Mientras se lee si hace
 * falta preguntar («leyendo»), el aviso espera para no aparecer y quedar tapado un instante después.
 */
export type EstadoHojaLugar = 'leyendo' | 'abierta' | 'cerrada';

export function estadoHojaLugar(e: {
  conSesion: boolean;
  /** Se está pidiendo el lugar de la cuenta al servidor. */
  leyendo: boolean;
  datos: RespuestaLugarCuenta | null;
  sinCiudad: boolean;
  /** Ya se le preguntó en este teléfono (null mientras se lee la marca). */
  preguntado: boolean | null;
  /** Dijo que vive en otro país (null mientras se lee la marca). */
  otroPais: boolean | null;
  /** Está viendo el «después» de elegir (su ciudad aún en espera). */
  despues: boolean;
}): EstadoHojaLugar {
  if (!e.conSesion) return 'cerrada';
  if (e.sinCiudad || e.despues) return 'abierta';
  if (e.leyendo) return 'leyendo';
  // Sin respuesta del servidor (sin red): no se pregunta, así que no frena al aviso.
  if (e.datos === null) return 'cerrada';
  if (e.otroPais === null) return 'leyendo';
  if (e.otroPais) return 'cerrada';
  if (e.datos.lugar !== null) return 'cerrada';
  if (e.preguntado === null) return 'leyendo';
  return e.preguntado ? 'cerrada' : 'abierta';
}

// Sin la pregunta montada (otra pantalla), no hay hoja de la ciudad: «cerrada».
let actual: EstadoHojaLugar = 'cerrada';
const oyentes = new Set<() => void>();

/** Lo llama la pregunta «¿Dónde vives?» cada vez que cambia (y «cerrada» al desmontarse). */
export function publicarHojaLugar(estado: EstadoHojaLugar) {
  if (actual === estado) return;
  actual = estado;
  oyentes.forEach((o) => o());
}

/** El estado de la hoja «¿Dónde vives?», para que otra hoja espere su turno. */
export function useHojaLugar(): EstadoHojaLugar {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => {
        oyentes.delete(o);
      };
    },
    () => actual,
    () => actual,
  );
}

/**
 * C-UNA-HOJA-A-LA-VEZ · el anuncio del día (14 dic 2026, Gerencia): la bienvenida al grupo de la zona
 * va DEBAJO del anuncio principal. El anuncio publica si está leyendo, abierto o cerrado, y la
 * bienvenida espera a que esté «cerrada» (sin anuncio montado: «cerrada»).
 */
let anuncioActual: EstadoHojaLugar = 'cerrada';
const oyentesAnuncio = new Set<() => void>();

/** Lo llama el anuncio interno cada vez que cambia (y «cerrada» al desmontarse). */
export function publicarHojaAnuncio(estado: EstadoHojaLugar) {
  if (anuncioActual === estado) return;
  anuncioActual = estado;
  oyentesAnuncio.forEach((o) => o());
}

/** El estado del anuncio del día, para que la bienvenida al grupo espere su turno. */
export function useHojaAnuncio(): EstadoHojaLugar {
  return useSyncExternalStore(
    (o) => {
      oyentesAnuncio.add(o);
      return () => {
        oyentesAnuncio.delete(o);
      };
    },
    () => anuncioActual,
    () => anuncioActual,
  );
}
