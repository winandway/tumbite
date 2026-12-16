import { crearAudioAlarma } from './volumenAlarma';

/**
 * C-VERIFICACIONES-EN-VIVO (23 nov 2026, Richard) — la pieza ÚNICA «sonar por evento nuevo» del panel.
 * Suenan la verificación lista para revisar, los documentos y vehículos por revisar y los mensajes a
 * soporte (casos de Camila y tickets). El pánico tiene su propia sirena (AlarmaPanico).
 *
 * Reglas de la campana (C-CAMPANA-SE-VACIA):
 * - Cada evento (nombre + id) hace sonar la alarma UNA vez (C-ALARMA-INSISTENTE: 30 s seguidos). Lo
 *   que ya estaba al abrir el panel se marca como visto sin sonar: recargar nunca vuelve a sonar.
 * - Con el sonido silenciado (preferencia por cuenta, en el servidor) no suena, pero el evento queda
 *   visto igual (no suena «atrasado» al quitar el silencio).
 * - Con la pestaña en segundo plano: además, aviso del navegador (si la persona ya dio el permiso con
 *   el botón, nunca se pide al cargar) y el título de la pestaña lo dice hasta que vuelve.
 */
export type NombreEvento = 'verificacion' | 'documento' | 'soporte' | 'comercio';

/**
 * C-ALARMA-INSISTENTE (1 dic 2026, Richard: «necesitamos que sea una alarma insistente… que suene
 * constantemente») y C-TIMBRE-UNA-VEZ (6 dic 2026, Richard por Gerencia: «suena tres veces y dura
 * unos 3 segundos… que suene UNA sola vez»). Por cada evento nuevo:
 * - la alarma ORIGINAL de Divoox (scripts/sonidos/generar-alarma-panel.mjs) suena UNA vez, entera
 *   (algo más de un segundo), mismo sonido y mismo volumen; nunca se vuelve a empezar sola;
 * - la franja de arriba y el título de la pestaña que parpadea siguen hasta «Visto» (o un toque):
 *   eso es lo que insiste, no el sonido.
 * Silenciada (interruptor «Sonido de avisos», en Configuración, Verificaciones y Soporte), no suena ni
 * parpadea; el evento queda visto igual. El pánico tiene su propia sirena que sí se repite (C-PANICO).
 */
export const ALARMA_PANEL = '/sonidos/alarma-panel.wav';
/** Respaldo: si el sonido no avisa que terminó, a este tiempo se da por terminado igual. */
export const RESPALDO_FIN_MS = 5_000;
export const PARPADEO_MS = 1_000;

/** Los sonidos ORIGINALES de Divoox (los genera un guion del repo; ver cada archivo). */
export const SONIDOS: Readonly<Record<NombreEvento, string>> = {
  verificacion: ALARMA_PANEL,
  documento: ALARMA_PANEL,
  soporte: ALARMA_PANEL,
  // C-COMERCIOS-REVISOR: un comercio que necesita a una persona.
  comercio: ALARMA_PANEL,
};

export type Aviso = { titulo: string; cuerpo: string };
export type EstadoAlarma = { nombre: NombreEvento; aviso: Aviso } | null;

export type Entorno = {
  /** La alarma UNA vez; al acabar llama a `alTerminar`. Devuelve con qué callarla. */
  sonarUnaVez: (src: string, alTerminar: () => void) => () => void;
  /** ¿La pestaña está en segundo plano? */
  oculta: () => boolean;
  /** Aviso del navegador (solo si ya hay permiso). */
  avisoNavegador: (a: Aviso) => void;
  /** El título de la pestaña parpadea. Devuelve con qué pararlo. */
  parpadearTitulo: (texto: string) => () => void;
};

export function crearSonador(
  entorno: Entorno,
  silenciado: () => boolean,
  alCambiar: (e: EstadoAlarma) => void = () => undefined,
) {
  const vistos = new Set<string>();
  const llave = (nombre: NombreEvento, id: string) => `${nombre}:${id}`;
  let parar: (() => void)[] = [];
  let estado: EstadoAlarma = null;
  const callar = () => {
    const antes = parar;
    parar = [];
    for (const f of antes) f();
    if (estado) {
      estado = null;
      alCambiar(null);
    }
  };
  return {
    /** Lo que ya estaba: visto, sin sonar. */
    yaEstaba(nombre: NombreEvento, id: string) {
      vistos.add(llave(nombre, id));
    },
    /** Un evento NUEVO: la alarma insistente. Devuelve si sonó. */
    sonar(nombre: NombreEvento, id: string, aviso: Aviso): boolean {
      const k = llave(nombre, id);
      if (vistos.has(k)) return false;
      vistos.add(k);
      if (entorno.oculta()) entorno.avisoNavegador(aviso);
      if (silenciado()) return false;
      // Un evento nuevo mientras avisa otro: vuelve a empezar con el nuevo.
      callar();
      estado = { nombre, aviso };
      alCambiar(estado);
      // Suena una vez: la franja y el título siguen hasta «Visto» (o un toque).
      let sonando = true;
      const pararSonido = entorno.sonarUnaVez(
        new Map(Object.entries(SONIDOS)).get(nombre) ?? ALARMA_PANEL,
        () => {
          sonando = false;
        },
      );
      parar = [
        () => {
          if (sonando) pararSonido();
          sonando = false;
        },
        entorno.parpadearTitulo(aviso.titulo),
      ];
      return true;
    },
    /** «Visto» o un toque en la pantalla: se calla. */
    visto: callar,
    sonando: () => estado !== null,
  };
}

/** El aviso de la página cuando el navegador no dejó sonar (le falta un primer toque). */
export const EVENTO_SIN_SONIDO = 'divoox:alarma-sin-sonido';

/** El entorno de verdad: el navegador. */
export function entornoNavegador(): Entorno {
  let original: string | null = null;
  const volver = () => {
    if (document.visibilityState === 'visible' && original !== null) {
      document.title = original;
      original = null;
      document.removeEventListener('visibilitychange', volver);
    }
  };
  return {
    sonarUnaVez: (src, alTerminar) => {
      // C-VOLUMEN-ALARMA: el volumen de la cuenta, puesto al nacer el sonido.
      const audio = crearAudioAlarma(src);
      let vivo = true;
      const soltar = () => {
        vivo = false;
        audio.removeEventListener('ended', acabo);
        clearTimeout(reloj);
        audio.pause();
      };
      // C-TIMBRE-UNA-VEZ: al terminar NO se vuelve a empezar.
      function acabo() {
        if (!vivo) return;
        soltar();
        alTerminar();
      }
      audio.addEventListener('ended', acabo);
      // Respaldo por si el sonido no pudo empezar o no avisa que terminó.
      const reloj = setTimeout(acabo, RESPALDO_FIN_MS);
      try {
        void audio.play().catch((e: unknown) => {
          // Callada a medias («Visto» con el sonido arrancando) no es un error.
          if (!vivo) return;
          console.warn('alarma del panel: no pudo sonar', e);
          // Solo si el navegador pide un primer toque se le pide a la persona.
          if ((e as { name?: string } | null)?.name === 'NotAllowedError')
            window.dispatchEvent(new CustomEvent(EVENTO_SIN_SONIDO));
        });
      } catch (e) {
        console.warn('alarma del panel', e);
      }
      return () => {
        if (vivo) soltar();
      };
    },
    oculta: () => document.visibilityState === 'hidden',
    avisoNavegador: ({ titulo, cuerpo }) => {
      const N = (globalThis as { Notification?: typeof Notification }).Notification;
      if (!N || N.permission !== 'granted') return;
      try {
        new N(titulo, { body: cuerpo, tag: 'divoox-panel', requireInteraction: true });
      } catch (e) {
        console.warn('aviso del navegador', e);
      }
    },
    parpadearTitulo: (texto) => {
      if (original === null) original = document.title;
      const base = original;
      let encendido = true;
      document.title = `‼ ${texto}`;
      const reloj = setInterval(() => {
        encendido = !encendido;
        document.title = encendido ? `‼ ${texto}` : base;
      }, PARPADEO_MS);
      return () => {
        clearInterval(reloj);
        if (document.visibilityState === 'hidden') {
          // Detrás: el título lo sigue diciendo hasta que la persona vuelve.
          document.title = `● ${texto}`;
          document.addEventListener('visibilitychange', volver);
        } else {
          document.title = base;
          original = null;
        }
      };
    },
  };
}

/**
 * El evento de la página: cuando la marca de verificaciones cambia, la bandeja se vuelve a traer y
 * marca lo nuevo (`ids`), y la campana y los números del menú se vuelven a leer.
 */
export const EVENTO_CAMBIO = 'divoox:cambio-verificaciones';
export type DetalleCambio = { nueva: boolean };

/**
 * C-VERIFICACIONES-VEHICULOS: al decidir algo (aprobar o rechazar) se avisa a la página para que los
 * números del menú y la bandeja se vuelvan a leer enseguida (el número baja al hacer la tarea).
 */
export function avisarDecision() {
  window.dispatchEvent(new CustomEvent<DetalleCambio>(EVENTO_CAMBIO, { detail: { nueva: false } }));
}
