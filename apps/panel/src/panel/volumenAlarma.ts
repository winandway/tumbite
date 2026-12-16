import { useSyncExternalStore } from 'react';

/**
 * C-VOLUMEN-ALARMA (14 dic 2026, Richard por Gerencia: «quiero un toggle y un volumen para la
 * alarma… si le bajo volumen a la computadora, también le bajo a la alarma») — todos los países.
 * La pieza ÚNICA del volumen y del silencio de las alarmas del panel. Cada sonido de alarma nace con
 * `crearAudioAlarma` (nunca con `new Audio` suelto) y pregunta aquí si puede sonar:
 * - el volumen va de 0 a 100 % y se guarda por cuenta (preferencia `volumen` de «avisos»), igual que
 *   el interruptor; `ProveedorAvisosEnVivo` lo vuelca aquí y todas las pantallas lo leen de aquí;
 * - apagado el interruptor, NINGÚN sonido de alarma suena, pero el aviso visual se queda;
 * - la sirena de pánico NO baja con este volumen: es seguridad (C-PANICO) y siempre suena entera.
 * Sin cuenta del equipo (el panel del comercio) quedan los valores de fábrica: 100 % y encendida.
 */
export type AjustesAlarma = { volumen: number; silenciado: boolean };
export const VOLUMEN_DE_FABRICA = 100;
const DE_FABRICA: AjustesAlarma = { volumen: VOLUMEN_DE_FABRICA, silenciado: false };

/** El texto guardado («30») a un entero de 0 a 100; lo ilegible vuelve al de fábrica. */
export function aVolumen(texto: string | null | undefined): number {
  if (texto === undefined || texto === null || !/^\d{1,3}$/.test(texto)) return VOLUMEN_DE_FABRICA;
  return Math.min(100, Math.max(0, Number(texto)));
}

let actual: AjustesAlarma = DE_FABRICA;
const oyentes = new Set<() => void>();

export function fijarAjustesAlarma(nuevo: AjustesAlarma) {
  const volumen = Math.min(100, Math.max(0, Math.round(nuevo.volumen)));
  if (volumen === actual.volumen && nuevo.silenciado === actual.silenciado) return;
  actual = { volumen, silenciado: nuevo.silenciado };
  for (const f of [...oyentes]) f();
}
export const ajustesAlarma = (): AjustesAlarma => actual;
export const reiniciarAjustesAlarma = () => fijarAjustesAlarma(DE_FABRICA);

/** El volumen de `HTMLAudioElement.volume`: 30 % → 0,3. */
export const fraccionVolumen = (volumen: number) => volumen / 100;

/** ¿Puede sonar una alarma? Con el interruptor apagado, no. */
export const alarmaPuedeSonar = () => !actual.silenciado;

/** Un sonido de alarma con el volumen de la cuenta ya puesto. */
export function crearAudioAlarma(src: string): HTMLAudioElement {
  const audio = new Audio(src);
  audio.volume = fraccionVolumen(actual.volumen);
  return audio;
}
/** Pone el volumen de ahora a un sonido que ya existe (por ejemplo, el bucle de pedidos). */
export function ponerVolumenAlarma(audio: { volume: number }) {
  audio.volume = fraccionVolumen(actual.volumen);
}

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
/** Para las pantallas: se vuelven a pintar cuando cambia el volumen o el interruptor. */
export function useAjustesAlarma(): AjustesAlarma {
  return useSyncExternalStore(suscribir, ajustesAlarma, ajustesAlarma);
}
