import * as Speech from 'expo-speech';
import { elegirVozCamila, type VozSistema } from './camila';

/**
 * C-DIVOOX-ONE-VOZ: Camila contesta también en voz alta, con la voz del propio celular (decisión de
 * Richard del 13 dic 2026: «voz del celular»; gratis y sin cuentas nuevas). Elige una voz de mujer en el
 * idioma de la persona; si el equipo no tiene, usa la que haya y no falla. Corto y al grano; la persona
 * la puede silenciar.
 *
 * Es una pieza aparte para cambiarla fácil: otra voz (de un proveedor, grabada…) solo tiene que cumplir
 * `MotorVoz` y entrar con `usarMotorVoz`. La pantalla no sabe de dónde sale la voz.
 */
export type EventosVoz = { alEmpezar?: () => void; alTerminar?: () => void };
export type MotorVoz = {
  decir: (texto: string, idioma: string, eventos?: EventosVoz) => void;
  callar: () => void;
};

const elegidas = new Map<string, VozSistema | null>();

async function vozPara(idioma: string): Promise<VozSistema | null> {
  const lengua = idioma === 'en' ? 'en' : 'es';
  if (elegidas.has(lengua)) return elegidas.get(lengua) ?? null;
  try {
    const voces = (await Speech.getAvailableVoicesAsync()) as VozSistema[];
    // Algunos navegadores cargan las voces tarde: con la lista vacía no se guarda la decisión.
    if (!voces.length) return null;
    const voz = elegirVozCamila(voces, lengua);
    elegidas.set(lengua, voz);
    return voz;
  } catch {
    return null;
  }
}

let turno = 0;

export const vozDelCelular: MotorVoz = {
  decir(texto, idioma, eventos) {
    const mio = ++turno;
    void Speech.stop();
    void vozPara(idioma).then((voz) => {
      if (mio !== turno) return; // la callaron o ya habló otra cosa mientras buscaba la voz
      const fin = () => {
        if (mio === turno) eventos?.alTerminar?.();
      };
      Speech.speak(texto, {
        language: voz?.language ?? (idioma === 'en' ? 'en-US' : 'es-419'),
        ...(voz ? { voice: voz.identifier } : {}),
        rate: 1.02,
        onStart: () => {
          eventos?.alEmpezar?.();
        },
        onDone: fin,
        onStopped: fin,
        onError: fin,
      });
    });
  },
  callar() {
    turno++;
    void Speech.stop();
  },
};

let motor: MotorVoz = vozDelCelular;

/** Para cambiar la voz de Camila (o para las pruebas). */
export function usarMotorVoz(m: MotorVoz | null) {
  motor = m ?? vozDelCelular;
}

export function decir(texto: string, idioma: string, eventos?: EventosVoz) {
  motor.decir(texto, idioma, eventos);
}

export function callar() {
  motor.callar();
}
