import {
  METROS_LLEGUE_LEJOS,
  VIGILANCIA_NUEVA,
  lecturaPrecisa,
  metrosEntre,
  vigilarInicio,
  type LecturaInicio,
  type VigilanciaInicio,
} from '@tumbite/compartido';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard) — todos los países, viajes de
 * pasajeros. El recordatorio «No has iniciado el viaje» de Driver: recibe las lecturas del GPS (de la
 * pantalla y de la tarea de fondo, las mismas) y avisa por la pantalla o por una notificación. Cuándo
 * toca lo decide `vigilarInicio` (compartido); aquí, por dónde y que nunca se repita de más.
 *
 * NUNCA inicia el viaje. No sabe de teléfono: recibe el «motor», para probarlo.
 */
type Punto = { lat: number; lng: number };

export type ViajeSinIniciar = {
  viajeId: string;
  /** Donde marcó «Llegué» (del servidor). Sin señal no se sabe: vale la primera lectura precisa. */
  llegada: Punto | null;
  recogida: Punto | null;
  textos: { titulo: string; cuerpo: string };
};

type Guardado = { viaje: ViajeSinIniciar; vigilancia: VigilanciaInicio };

export type MotorRecordatorio = {
  delante(): boolean;
  avisarDelante(): void;
  /** Termina cuando el teléfono ya tiene el aviso (la tarea de fondo lo espera). */
  avisarDetras(v: ViajeSinIniciar): void | Promise<void>;
  ahora(): number;
  /**
   * ¿El viaje sigue en «Llegué», sin iniciar? Con la app detrás la pantalla no se entera si el pasajero
   * canceló: se le pregunta al servidor antes de cada aviso. Sin señal, `true` (más vale avisar).
   */
  sigue(viajeId: string): Promise<boolean>;
  callar(): void;
  guardar(texto: string | null): void;
  leer(): Promise<string | null>;
};

/** La pregunta de `sigue` que lleva más que esto sin respuesta ya no frena el aviso. */
export const TOPE_PREGUNTA_SIGUE_MS = 4_000;
/**
 * Lo más que la tarea de fondo espera al recordatorio: por debajo de los 15 segundos en que Android la
 * corta (C-ENVIO-CABE-EN-EL-TRABAJO). Un aviso que tarda más se da por no salido y se intenta otra vez.
 */
export const TOPE_RECORDATORIO_MS = 8_000;

export function crearRecordatorio(motor: MotorRecordatorio) {
  let actual: Guardado | null = null;
  // Android puede relanzar solo la tarea de fondo, sin la pantalla: ahí se lee lo guardado.
  let sabido = false;
  // El aviso de fondo que está saliendo (uno a la vez). Con la app detrás Android congela la app y sus
  // relojes entre lecturas: un tope con reloj puede no correr, así que también lo vence la lectura
  // siguiente, por la hora.
  let intento: { desde: number; fase: 'pregunta' | 'aviso' } | null = null;
  let sinPreguntar = false;
  const oyentes = new Set<() => void>();
  const poner = (g: Guardado | null, guardar: boolean) => {
    const antes = actual?.vigilancia.rodando ?? false;
    actual = g;
    if (guardar) motor.guardar(g ? JSON.stringify(g) : null);
    if (antes !== (g?.vigilancia.rodando ?? false)) for (const f of oyentes) f();
  };

  async function recuperar() {
    if (sabido) return;
    const texto = await motor.leer().catch(() => null);
    // Mientras se leía, la pantalla ya dijo qué viaje hay: manda la pantalla.
    if (sabido) return;
    sabido = true;
    if (!texto) return;
    try {
      actual = JSON.parse(texto) as Guardado;
    } catch {
      motor.guardar(null);
    }
  }

  const olvidarIntento = () => {
    intento = null;
    sinPreguntar = false;
  };

  /** El viaje que está en «Llegué» sin iniciar, o null (inició, lo soltó, lo cancelaron). */
  async function fijar(v: ViajeSinIniciar | null): Promise<void> {
    if (!v) {
      const habia = actual != null || !sabido;
      sabido = true;
      olvidarIntento();
      if (habia) {
        motor.callar();
        poner(null, true);
      }
      return;
    }
    await recuperar();
    const mismo = actual?.viaje.viajeId === v.viajeId ? actual : null;
    if (!mismo) olvidarIntento();
    sabido = true;
    poner(
      {
        viaje: { ...v, llegada: v.llegada ?? mismo?.viaje.llegada ?? null },
        // Reabrir la app no reinicia la cuenta de avisos.
        vigilancia: mismo?.vigilancia ?? VIGILANCIA_NUEVA,
      },
      true,
    );
  }

  /** ¿Salió? No, si ya no toca, si falló o si tardó tanto que otra lectura lo dio por perdido. */
  async function avisarPorDetras(viaje: ViajeSinIniciar): Promise<boolean> {
    const mio: NonNullable<typeof intento> = { desde: motor.ahora(), fase: 'pregunta' };
    intento = mio;
    try {
      if (!sinPreguntar) {
        const sigue = await motor.sigue(viaje.viajeId).catch(() => true);
        // Mientras se preguntaba pudo iniciar, soltarlo o cambiar de viaje.
        if (actual?.viaje.viajeId !== viaje.viajeId) return false;
        if (!sigue) {
          await fijar(null);
          return false;
        }
        if (intento !== mio) return false;
      }
      sinPreguntar = false;
      mio.desde = motor.ahora();
      mio.fase = 'aviso';
      await motor.avisarDetras(viaje);
      return intento === mio;
    } finally {
      if (intento === mio) intento = null;
    }
  }

  return {
    fijar,
    async lectura(l: LecturaInicio): Promise<void> {
      await recuperar();
      if (!actual) return;
      if (intento) {
        const tope = intento.fase === 'pregunta' ? TOPE_PREGUNTA_SIGUE_MS : TOPE_RECORDATORIO_MS;
        if (motor.ahora() - intento.desde > tope) {
          sinPreguntar = intento.fase === 'pregunta';
          intento = null;
        }
      }
      if (!actual.viaje.llegada) {
        if (!lecturaPrecisa(l.precisionM)) return;
        poner({ ...actual, viaje: { ...actual.viaje, llegada: { lat: l.lat, lng: l.lng } } }, true);
      }
      const { viaje } = actual;
      if (!viaje.llegada) return;
      const antes = actual.vigilancia;
      const { vigilancia, avisar } = vigilarInicio(antes, l, {
        llegada: viaje.llegada,
        recogida: viaje.recogida,
      });
      // El aviso se cuenta (y se guarda en el teléfono) cuando ya salió, no antes: uno cortado a la mitad
      // o que no respondió no queda gastado, y la lectura siguiente lo intenta otra vez.
      const { avisos, ultimoAvisoEn } = antes;
      poner({ viaje, vigilancia: { ...vigilancia, avisos, ultimoAvisoEn } }, false);
      if (!avisar) {
        // Dejó de rodar: la próxima vez se vuelve a preguntar antes de avisar.
        if (vigilancia.seguidas === 0) sinPreguntar = false;
        return;
      }
      if (motor.delante()) motor.avisarDelante();
      else if (intento) return;
      else if (!(await avisarPorDetras(viaje))) return;
      if (actual?.viaje.viajeId !== viaje.viajeId) return;
      const v = actual.vigilancia;
      poner({ ...actual, vigilancia: { ...v, avisos: v.avisos + 1, ultimoAvisoEn: l.en } }, true);
    },
    rodando: () => actual?.vigilancia.rodando ?? false,
    alCambiar(f: () => void) {
      oyentes.add(f);
      return () => {
        oyentes.delete(f);
      };
    },
  };
}

/**
 * La tarea de fondo termina SIEMPRE: cuando salió la ubicación y, además, terminó el recordatorio o
 * venció su tope, lo que pase primero. La ubicación nunca espera al aviso. Con la app detrás el reloj
 * puede no correr: la tarea siguiente suelta a la anterior.
 */
export function crearEsperaDeTarea(topeMs = TOPE_RECORDATORIO_MS) {
  let soltarAnterior: () => void = () => undefined;
  return async (envio: Promise<unknown>, recordatorio: Promise<unknown>): Promise<void> => {
    soltarAnterior();
    const acotado = new Promise<void>((ok) => {
      const reloj = setTimeout(ok, topeMs);
      const fin = () => {
        clearTimeout(reloj);
        ok();
      };
      soltarAnterior = fin;
      void recordatorio.then(fin, fin);
    });
    await Promise.all([envio, acotado]);
  };
}

type ViajeMinimo = {
  id: string;
  estado: string;
  origen_lat: number | null;
  origen_lng: number | null;
  llegada?: LlegadaDelViaje | null;
};
/** Lo que manda el servidor de «Llegué» (null: todavía no lo sabe, o servidor anterior). */
export type LlegadaDelViaje = {
  lat: number | null;
  lng: number | null;
  lejos: boolean;
  enPunto: boolean;
};

const puntoDe = (lat: number | null | undefined, lng: number | null | undefined): Punto | null =>
  lat != null && lng != null ? { lat, lng } : null;

/** ¿Está en «Llegué» y sin iniciar? Los envíos no: su paso es recoger el paquete. */
export const estaSinIniciar = (estado: string, esEnvio: boolean) =>
  estado === 'conductor_llego' && !esEnvio;

/** Lo que el recordatorio vigila de este viaje, o null si no hay nada que vigilar. */
export function loQueSeVigila(
  viaje: ViajeMinimo | null,
  esEnvio: boolean,
  textos: ViajeSinIniciar['textos'],
): ViajeSinIniciar | null {
  if (!viaje || !estaSinIniciar(viaje.estado, esEnvio)) return null;
  return {
    viajeId: viaje.id,
    llegada: puntoDe(viaje.llegada?.lat, viaje.llegada?.lng),
    recogida: puntoDe(viaje.origen_lat, viaje.origen_lng),
    textos,
  };
}

/**
 * ¿Se ofrece «Ver punto de recogida»? Solo si marcó «Llegué» lejos: en el punto, no lo necesita. Sin
 * señal el servidor no lo ha dicho: decide dónde está ahora.
 */
export function llegoLejosDelPunto(viaje: ViajeMinimo, yo: Punto | null): boolean {
  if (viaje.llegada) return viaje.llegada.lejos;
  const recogida = puntoDe(viaje.origen_lat, viaje.origen_lng);
  return yo != null && recogida != null && metrosEntre(yo, recogida) > METROS_LLEGUE_LEJOS;
}
