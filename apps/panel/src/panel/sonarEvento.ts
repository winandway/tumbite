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
 * constantemente»). Antes sonaba un «plin» una sola vez y nadie lo oía. Ahora, por cada evento nuevo:
 * - la alarma ORIGINAL de Divoox (scripts/sonidos/generar-alarma-panel.mjs) suena unos 4 s y para
 *   (ajuste de Richard del 1 dic: «que suene solo unos 4 segundos y pare»), o antes si alguien toca
 *   la pantalla o «Visto»;
 * - la franja de arriba y el título de la pestaña que parpadea siguen hasta «Visto» (o un toque);
 * - se repite por el sonido mismo (al terminar, vuelve a empezar), no por un reloj: así sigue sonando
 *   con la pestaña en segundo plano, donde el navegador frena los relojes.
 * Silenciada (interruptor «Sonido de avisos», en Configuración, Verificaciones y Soporte), no suena ni
 * parpadea; el evento queda visto igual.
 */
export const ALARMA_PANEL = '/sonidos/alarma-panel.wav';
/** Lo que suena el sonido. La franja y el título siguen hasta «Visto». */
export const DURACION_ALARMA_MS = 4_000;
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
  /** La alarma en bucle durante `duracionMs`; al acabar llama a `alTerminar`. Devuelve con qué callarla. */
  sonarEnBucle: (src: string, duracionMs: number, alTerminar: () => void) => () => void;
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
      // A los 4 s calla solo el sonido: la franja y el título siguen hasta «Visto» (o un toque).
      let sonando = true;
      const pararSonido = entorno.sonarEnBucle(
        new Map(Object.entries(SONIDOS)).get(nombre) ?? ALARMA_PANEL,
        DURACION_ALARMA_MS,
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
    sonarEnBucle: (src, duracionMs, alTerminar) => {
      const fin = Date.now() + duracionMs;
      const audio = new Audio(src);
      let vivo = true;
      const soltar = () => {
        vivo = false;
        audio.removeEventListener('ended', otraVez);
        clearTimeout(reloj);
        audio.pause();
      };
      const sonar = () =>
        void audio.play().catch((e: unknown) => {
          // Callada a medias («Visto» con el sonido arrancando) no es un error.
          if (!vivo) return;
          console.warn('alarma del panel: no pudo sonar', e);
          // Solo si el navegador pide un primer toque se le pide a la persona.
          if ((e as { name?: string } | null)?.name === 'NotAllowedError')
            window.dispatchEvent(new CustomEvent(EVENTO_SIN_SONIDO));
        });
      // Se repite por el sonido mismo: el evento «ended» llega aunque la pestaña esté detrás.
      function otraVez() {
        if (!vivo) return;
        if (Date.now() >= fin) {
          soltar();
          alTerminar();
          return;
        }
        audio.currentTime = 0;
        sonar();
      }
      audio.addEventListener('ended', otraVez);
      // Respaldo por si el sonido no pudo empezar: a los 30 s se termina igual.
      const reloj = setTimeout(() => {
        if (!vivo) return;
        soltar();
        alTerminar();
      }, duracionMs + 1_500);
      try {
        sonar();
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
