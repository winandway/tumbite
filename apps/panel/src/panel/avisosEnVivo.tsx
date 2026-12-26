import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BellOff, BellRing, Settings, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { activarAvisosWeb } from '@tumbite/compartido/src/avisosWeb';
import { api, pedir } from './api';
import { SesionArmazon } from './armazon/Armazon';
import {
  type DetalleCambio,
  EVENTO_CAMBIO,
  EVENTO_SIN_SONIDO,
  type Entorno,
  type EstadoAlarma,
  type NombreEvento,
  ALARMA_PANEL,
  crearSonador,
  entornoNavegador,
} from './sonarEvento';
import './alarmaInsistente.css';
import { usePreferencias } from './usePreferencias';
import {
  aVolumen,
  fijarAjustesAlarma,
  reiniciarAjustesAlarma,
  VOLUMEN_DE_FABRICA,
} from './volumenAlarma';
import { AyudaAqui } from './AyudaAqui';
import { T_VERIFICACIONES, queSubio } from './KycPiezas';
import { ir } from '../ruta';

/**
 * C-VERIFICACIONES-EN-VIVO (23 nov 2026, Richard): «que suene cuando llegue una persona completa
 * para hacer ya el KYC, y que yo no tenga que estar actualizando». Todos los países.
 *
 * Con el superadmin abierto, una marca barata (`GET /datos/admin/kyc/marca`) se pide cada 5 s con la
 * pestaña a la vista y alguien trabajando; cada 30 s si nadie toca nada; cada 60 s con la pestaña en
 * segundo plano. Solo si la marca cambió, la bandeja, la campana y los números del menú se vuelven a
 * leer. La PRIMERA marca es la base: lo que ya estaba no suena (recargar no vuelve a sonar).
 */
export type EventosMarca = Partial<Record<NombreEvento, string | null>>;
export type Marca = {
  firma: string;
  pendientes: number;
  ultimaEnviada: string | null;
  /** C-ALARMA-INSISTENTE: lo más nuevo de cada clase (verificación, documento, soporte). */
  eventos?: EventosMarca;
  /** C-KYC-UN-SOLO-LUGAR: quién fue y qué subió (lo último por revisar), y a qué tarjeta de su ficha lleva. */
  ultimo?: QuienSubio | null;
};
export type QuienSubio = { id: string; nombre: string; que: string; en: string; doc: string };

/**
 * C-KYC-UN-SOLO-LUGAR (6 dic 2026, Richard: «cuando suena el aviso, no sé quién fue»): la franja dice
 * «Nuevo: <nombre> subió <documento>» y «Revisar» abre esa ficha en ese documento.
 */
export function textoQuienSubio(idioma: Idioma, u: QuienSubio): string {
  const tv = enIdioma(T_VERIFICACIONES, idioma);
  return idioma === 'en'
    ? `New: ${u.nombre} uploaded ${queSubio(tv, u.que)}`
    : `Nuevo: ${u.nombre} subió ${queSubio(tv, u.que)}`;
}
export const enlaceQuienSubio = (base: string, u: QuienSubio) =>
  `${base}/verifications/${encodeURIComponent(u.id)}#doc-${encodeURIComponent(u.doc)}`;
export const CLASES_EVENTO: readonly NombreEvento[] = [
  'soporte',
  'comercio',
  'documento',
  'verificacion',
];

/** Las clases que trajeron algo NUEVO (más reciente que en la marca anterior), con su fecha. */
export function eventosNuevos(previa: Marca | null, actual: Marca): [NombreEvento, string][] {
  if (!previa) return [];
  const antes = new Map(Object.entries(previa.eventos ?? { verificacion: previa.ultimaEnviada }));
  const ahora = new Map(Object.entries(actual.eventos ?? { verificacion: actual.ultimaEnviada }));
  return CLASES_EVENTO.flatMap((k): [NombreEvento, string][] => {
    const a = ahora.get(k);
    const b = antes.get(k);
    return a && (!b || a > b) ? [[k, a]] : [];
  });
}

export const SONDEO_ACTIVO_MS = 5_000;
export const SONDEO_QUIETO_MS = 30_000;
export const SONDEO_OCULTO_MS = 60_000;
/** Sin tocar nada este tiempo, se pregunta menos. */
export const QUIETO_TRAS_MS = 10 * 60_000;

export function intervaloSondeo(oculta: boolean, inactivoMs: number) {
  if (oculta) return SONDEO_OCULTO_MS;
  return inactivoMs > QUIETO_TRAS_MS ? SONDEO_QUIETO_MS : SONDEO_ACTIVO_MS;
}

/** ¿Cambió algo? ¿Entró una verificación NUEVA (la más nueva es más reciente que la de antes)? */
export function compararMarca(previa: Marca | null, actual: Marca) {
  if (!previa) return { cambio: false, nueva: null as string | null };
  const nueva =
    actual.ultimaEnviada && (!previa.ultimaEnviada || actual.ultimaEnviada > previa.ultimaEnviada)
      ? actual.ultimaEnviada
      : null;
  return { cambio: actual.firma !== previa.firma, nueva };
}

const T = {
  es: {
    titulos: {
      verificacion: 'Verificación lista para revisar',
      documento: 'Documento nuevo para revisar',
      soporte: 'Mensaje nuevo en soporte',
      comercio: 'Un comercio espera tu aprobación',
    } as Record<NombreEvento, string>,
    visto: 'Visto',
    revisar: 'Revisar',
    sonando: 'Suena unos segundos. Este aviso sigue aquí hasta que toques «Visto» o la pantalla.',
    activar: 'Toca aquí para activar la alarma de avisos',
    activarAyuda: 'El navegador pide un primer toque para dejar sonar el panel.',
    aviso: 'Verificación lista para revisar',
    esperan: (n: number) => (n === 1 ? '1 espera revisión' : `${n} esperan revisión`),
    sonido: 'Sonido de avisos',
    ajustes: 'Ajustes de avisos y de verificaciones',
    sonidoSi: 'Sonido encendido',
    volumen: 'Volumen de la alarma',
    probar: 'Probar sonido',
    accesoAlarma: 'Alarma: sonido y volumen',
    sonidoNo: 'Sonido silenciado',
    fuera: 'Avisarme también fuera del panel',
    fueraSi: 'Avisos en este aparato: encendidos',
    fueraNo: 'Apagar los avisos fuera del panel',
    bloqueado: 'El navegador tiene bloqueados los avisos de esta página: actívalos en sus ajustes.',
    sinSoporte: 'Este navegador no puede mostrar avisos fuera de la página.',
  },
  en: {
    titulos: {
      verificacion: 'Verification ready to review',
      documento: 'New document to review',
      soporte: 'New support message',
      comercio: 'A business is waiting for approval',
    } as Record<NombreEvento, string>,
    visto: 'Seen',
    revisar: 'Review',
    sonando:
      'It rings for a few seconds. This notice stays here until you tap «Seen» or the screen.',
    activar: 'Tap here to turn on the alert sound',
    activarAyuda: 'Your browser needs one tap before the dashboard can play sounds.',
    aviso: 'Verification ready to review',
    esperan: (n: number) => (n === 1 ? '1 waiting for review' : `${n} waiting for review`),
    sonido: 'Notification sound',
    ajustes: 'Alert and verification settings',
    sonidoSi: 'Sound on',
    volumen: 'Alarm volume',
    probar: 'Test sound',
    accesoAlarma: 'Alarm: sound and volume',
    sonidoNo: 'Sound muted',
    fuera: 'Also notify me outside the dashboard',
    fueraSi: 'Notifications on this device: on',
    fueraNo: 'Turn off notifications outside the dashboard',
    bloqueado:
      'Your browser is blocking notifications for this page: turn them on in its settings.',
    sinSoporte: 'This browser can’t show notifications outside the page.',
  },
};

type Contexto = {
  silenciado: boolean;
  cambiarSonido: (encendido: boolean) => void;
  /** C-VOLUMEN-ALARMA: 0 a 100, por cuenta. */
  volumen: number;
  cambiarVolumen: (volumen: number) => void;
  fuera: boolean;
  cambiarFuera: (encendido: boolean) => Promise<string>;
};
const AvisosEnVivo = createContext<Contexto | null>(null);

export function ProveedorAvisosEnVivo({
  activo,
  idioma,
  base = null,
  entorno,
  intervalo = intervaloSondeo,
  children,
}: {
  /** Solo el equipo (superadmin) vigila las verificaciones. */
  activo: boolean;
  idioma: Idioma;
  /** La dirección del superadmin (para «Revisar»: abre la ficha de quien subió algo). */
  base?: string | null;
  /** Para las pruebas: el navegador de mentira. */
  entorno?: Entorno;
  intervalo?: (oculta: boolean, inactivoMs: number) => number;
  children: React.ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const usuario = useContext(SesionArmazon).usuario;
  // C-VERIFICACIONES-EN-VIVO: el silencio y el aviso fuera del panel, por cuenta en el servidor.
  const pref = usePreferencias('avisos', {
    sonido: 'si',
    aparato: 'no',
    volumen: String(VOLUMEN_DE_FABRICA),
  });
  const silenciado = pref.valores.sonido === 'no';
  const volumen = aVolumen(pref.valores.volumen);
  // C-VOLUMEN-ALARMA: el volumen y el interruptor van a la pieza única que leen TODAS las alarmas.
  useEffect(() => {
    if (!activo) return;
    fijarAjustesAlarma({ volumen, silenciado });
    return () => reiniciarAjustesAlarma();
  }, [activo, volumen, silenciado]);
  const silencio = useRef(silenciado);
  const textos = useRef(t);
  const idiomaActual = useRef(idioma);
  const espera = useRef(intervalo);
  // Lo último de cada render, para el sondeo (que vive fuera del render).
  useEffect(() => {
    silencio.current = silenciado;
    textos.current = t;
    idiomaActual.current = idioma;
    espera.current = intervalo;
  });

  const [alarma, setAlarma] = useState<EstadoAlarma>(null);
  // C-KYC-UN-SOLO-LUGAR: quién subió lo que hizo sonar el timbre (verificación o documento).
  const [quien, setQuien] = useState<QuienSubio | null>(null);
  // C-ALARMA-INSISTENTE: si el navegador exige un primer toque para sonar, se pide UNA vez al entrar.
  const [pideToque, setPideToque] = useState(() => {
    const ua = (globalThis.navigator as { userActivation?: { hasBeenActive: boolean } } | undefined)
      ?.userActivation;
    return Boolean(ua && !ua.hasBeenActive);
  });
  const callar = useRef<() => void>(() => undefined);

  // Y si al sonar el navegador no dejó, se vuelve a pedir.
  useEffect(() => {
    if (!activo) return;
    const sinSonido = () => setPideToque(true);
    const toque = () => setPideToque(false);
    window.addEventListener(EVENTO_SIN_SONIDO, sinSonido);
    // C-TOQUE-NO-SE-PIERDE (26 dic 2026): la franja ocupa lugar arriba de la página. Se quita con el
    // toque COMPLETO («click»), nunca al apoyar el dedo: si desaparece entre apoyar y soltar, todo sube
    // bajo el dedo y el botón que la persona tocó no recibe el toque («toco Cargar y no pasa nada»).
    window.addEventListener('click', toque, { passive: true });
    window.addEventListener('keydown', toque);
    return () => {
      window.removeEventListener(EVENTO_SIN_SONIDO, sinSonido);
      window.removeEventListener('click', toque);
      window.removeEventListener('keydown', toque);
    };
  }, [activo]);

  // Mientras suena, cualquier toque en la pantalla (o una tecla) la calla.
  useEffect(() => {
    if (!alarma) return;
    // «Revisar» calla la alarma al tocarlo (con su clic): si se callara antes, el botón desaparecería.
    const visto = (e: Event) => {
      const el = e.target as Element | null;
      if (el?.closest?.('[data-testid="alarma-revisar"]')) return;
      callar.current();
    };
    // C-TOQUE-NO-SE-PIERDE: con el toque completo, por lo mismo que la franja de arriba. El botón
    // tocado ya recibió su clic cuando la franja se va.
    window.addEventListener('click', visto, { passive: true });
    window.addEventListener('keydown', visto);
    return () => {
      window.removeEventListener('click', visto);
      window.removeEventListener('keydown', visto);
    };
  }, [alarma]);

  useEffect(() => {
    if (!activo) return;
    // El sonador vive con la vigía: lo que ya sonó no vuelve a sonar mientras la página esté abierta.
    const sonador = crearSonador(entorno ?? entornoNavegador(), () => silencio.current, setAlarma);
    callar.current = () => sonador.visto();
    let vivo = true;
    let previa: Marca | null = null;
    let reloj: ReturnType<typeof setTimeout> | null = null;
    let ultimaActividad = Date.now();
    const actividad = () => {
      ultimaActividad = Date.now();
    };
    const oculta = () => document.visibilityState === 'hidden';
    const tic = async () => {
      try {
        const m = await pedir<Marca>('GET', '/datos/admin/kyc/marca');
        if (!vivo) return;
        const r = compararMarca(previa, m);
        if (!previa) {
          // La base: lo que ya estaba al abrir el panel no suena.
          for (const [k, v] of Object.entries(m.eventos ?? { verificacion: m.ultimaEnviada }))
            if (v) sonador.yaEstaba(k as NombreEvento, v);
        } else {
          // C-ALARMA-INSISTENTE: la clase más urgente que trajo algo nuevo hace sonar la alarma.
          const [nueva] = eventosNuevos(previa, m);
          if (nueva) {
            const [k, v] = nueva;
            const persona =
              (k === 'verificacion' || k === 'documento') && m.ultimo ? m.ultimo : null;
            const titulo =
              new Map(Object.entries(textos.current.titulos)).get(k) ?? textos.current.aviso;
            if (
              sonador.sonar(k, v, {
                // El aviso del navegador y el título de la pestaña también dicen quién fue.
                titulo: persona ? textoQuienSubio(idiomaActual.current, persona) : titulo,
                cuerpo: k === 'verificacion' ? textos.current.esperan(m.pendientes) : '',
              })
            )
              setQuien(persona);
          }
          if (r.cambio)
            window.dispatchEvent(
              new CustomEvent<DetalleCambio>(EVENTO_CAMBIO, {
                detail: { nueva: Boolean(r.nueva) },
              }),
            );
        }
        previa = m;
      } catch (e) {
        console.warn('verificaciones en vivo: no se pudo leer la marca', e);
      }
      if (vivo) reloj = setTimeout(tic, espera.current(oculta(), Date.now() - ultimaActividad));
    };
    // Al volver a la pestaña se pregunta enseguida.
    const alVolver = () => {
      if (oculta()) return;
      if (reloj) clearTimeout(reloj);
      void tic();
    };
    for (const ev of ['pointerdown', 'keydown', 'wheel'] as const)
      window.addEventListener(ev, actividad, { passive: true });
    document.addEventListener('visibilitychange', alVolver);
    void tic();
    return () => {
      vivo = false;
      sonador.visto();
      if (reloj) clearTimeout(reloj);
      for (const ev of ['pointerdown', 'keydown', 'wheel'] as const)
        window.removeEventListener(ev, actividad);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [activo, entorno]);

  const valor = useMemo<Contexto>(
    () => ({
      silenciado,
      cambiarSonido: (encendido) => pref.cambiar('sonido', encendido ? 'si' : 'no'),
      volumen,
      cambiarVolumen: (v) => pref.cambiar('volumen', String(aVolumen(String(Math.round(v))))),
      fuera: pref.valores.aparato === 'si',
      cambiarFuera: async (encendido) => {
        if (!encendido) {
          pref.cambiar('aparato', 'no');
          return '';
        }
        // El permiso del navegador se pide SOLO aquí, con el botón (nunca al cargar).
        const r = usuario ? await activarAvisosWeb(api, usuario.id) : 'error';
        if (r === 'permitido') {
          pref.cambiar('aparato', 'si');
          return '';
        }
        return r === 'bloqueado'
          ? textos.current.bloqueado
          : r === 'sin-soporte' || r === 'iphone-sin-inicio'
            ? textos.current.sinSoporte
            : textos.current.bloqueado;
      },
    }),
    [silenciado, volumen, pref, usuario],
  );
  return (
    <AvisosEnVivo.Provider value={valor}>
      {alarma ? (
        <div className="alarma-insistente" role="alert" data-testid="alarma-insistente">
          <BellRing size={20} aria-hidden="true" className="alarma-insistente-icono" />
          <div className="alarma-insistente-texto">
            <strong data-testid="alarma-titulo">{alarma.aviso.titulo}</strong>
            <span>{t.sonando}</span>
          </div>
          {quien && base ? (
            <button
              type="button"
              className="boton"
              data-testid="alarma-revisar"
              onClick={() => {
                callar.current();
                ir(enlaceQuienSubio(base, quien));
              }}
            >
              {t.revisar}
            </button>
          ) : null}
          <button
            type="button"
            className="boton"
            data-testid="alarma-visto"
            onClick={() => callar.current()}
          >
            {t.visto}
          </button>
        </div>
      ) : pideToque && !silenciado ? (
        <button
          type="button"
          className="alarma-activar"
          data-testid="alarma-activar"
          onClick={() => setPideToque(false)}
        >
          <BellRing size={16} aria-hidden="true" /> <strong>{t.activar}</strong>
          <span>{t.activarAyuda}</span>
        </button>
      ) : null}
      {children}
    </AvisosEnVivo.Provider>
  );
}

/** Los dos interruptores, en Verificaciones: el sonido y el aviso fuera del panel. */
/**
 * C-VOLUMEN-ALARMA: el interruptor, la barra de volumen (0 a 100 %) y «Probar sonido». Una sola pieza
 * para Configuración y para el acceso rápido de la barra de arriba.
 */
export function VolumenAlarma({
  idioma,
  conInterruptor = true,
}: {
  idioma: Idioma;
  /** En Configuración el interruptor ya está arriba (ControlesAvisos): aquí solo barra y prueba. */
  conInterruptor?: boolean;
}) {
  const t = enIdioma(T, idioma);
  const c = useContext(AvisosEnVivo);
  if (!c) return null;
  return (
    <div className="volumen-alarma" data-testid="volumen-alarma">
      {conInterruptor ? (
        <button
          type="button"
          className="boton secundario chico"
          aria-pressed={!c.silenciado}
          aria-label={t.sonido}
          data-testid="alarma-interruptor"
          onClick={() => c.cambiarSonido(c.silenciado)}
        >
          {c.silenciado ? (
            <BellOff size={16} aria-hidden="true" />
          ) : (
            <BellRing size={16} aria-hidden="true" />
          )}{' '}
          {c.silenciado ? t.sonidoNo : t.sonidoSi}
        </button>
      ) : null}
      <label className="volumen-alarma-barra">
        <span>{t.volumen}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={c.volumen}
          aria-label={t.volumen}
          aria-valuetext={`${c.volumen} %`}
          data-testid="alarma-volumen"
          onChange={(e) => c.cambiarVolumen(Number(e.target.value))}
        />
        <output data-testid="alarma-volumen-valor">{c.volumen} %</output>
      </label>
      <button
        type="button"
        className="boton secundario chico"
        data-testid="alarma-probar"
        onClick={() => {
          // La prueba suena aunque el interruptor esté apagado: es para oír el volumen.
          entornoNavegador().sonarUnaVez(ALARMA_PANEL, () => undefined);
        }}
      >
        <Volume2 size={16} aria-hidden="true" /> {t.probar}
      </button>
    </div>
  );
}

/**
 * C-VOLUMEN-ALARMA: el ícono de la alarma en la barra de arriba del superadmin. Al tocarlo se abre el
 * interruptor y la barra de volumen, sin ir a Configuración (Richard lo usa de noche).
 */
export function AccesoAlarma({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const c = useContext(AvisosEnVivo);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  if (!c) return null;
  return (
    <div className="acceso-alarma" ref={caja} data-testid="acceso-alarma">
      <button
        type="button"
        className="pd-icono-boton"
        aria-haspopup="true"
        aria-expanded={abierto}
        aria-label={t.accesoAlarma}
        title={t.accesoAlarma}
        data-testid="acceso-alarma-boton"
        onClick={() => setAbierto((a) => !a)}
      >
        {c.silenciado || c.volumen === 0 ? (
          <VolumeX size={20} aria-hidden="true" />
        ) : (
          <Volume2 size={20} aria-hidden="true" />
        )}
      </button>
      {abierto ? (
        <div className="acceso-alarma-menu" role="group" aria-label={t.accesoAlarma}>
          <VolumenAlarma idioma={idioma} />
        </div>
      ) : null}
    </div>
  );
}

export function ControlesAvisos({
  idioma,
  enTuerca = false,
  children,
}: {
  idioma: Idioma;
  /**
   * C-VERIFICACIONES-FLOTA (12 dic 2026, Richard: «botones que no todo el tiempo se usan… ponerlos en
   * una tuerquita»): el sonido, los avisos en este aparato y lo que venga en `children` (el enlace a
   * Configuración) van dentro de UN menú de tuerca. A la vista solo quedan la ayuda y la tuerca.
   */
  enTuerca?: boolean;
  children?: React.ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const c = useContext(AvisosEnVivo);
  const [mensaje, setMensaje] = useState('');
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  if (!c && !(enTuerca && children)) return null;
  const interruptores = c ? (
    <>
      <button
        type="button"
        className="boton secundario chico"
        aria-pressed={!c.silenciado}
        aria-label={t.sonido}
        data-testid="interruptor-sonido"
        onClick={() => c.cambiarSonido(c.silenciado)}
      >
        {c.silenciado ? (
          <BellOff size={16} aria-hidden="true" />
        ) : (
          <BellRing size={16} aria-hidden="true" />
        )}{' '}
        {c.silenciado ? t.sonidoNo : t.sonidoSi}
      </button>
      <button
        type="button"
        className="boton secundario chico"
        aria-pressed={c.fuera}
        data-testid="interruptor-fuera"
        title={c.fuera ? t.fueraNo : undefined}
        onClick={() => void c.cambiarFuera(!c.fuera).then(setMensaje)}
      >
        <Smartphone size={16} aria-hidden="true" /> {c.fuera ? t.fueraSi : t.fuera}
      </button>
      {mensaje ? (
        <p className="suave" role="status">
          {mensaje}
        </p>
      ) : null}
    </>
  ) : null;
  if (enTuerca)
    return (
      <div className="avisos-en-vivo avisos-tuerca" data-testid="controles-avisos" ref={caja}>
        <AyudaAqui guia="live-verifications" idioma={idioma} />
        <button
          type="button"
          className="boton secundario chico avisos-tuerca-boton"
          aria-haspopup="true"
          aria-expanded={abierto}
          aria-label={t.ajustes}
          title={t.ajustes}
          data-testid="ajustes-verificaciones"
          onClick={() => setAbierto((a) => !a)}
        >
          <Settings size={18} aria-hidden="true" />
        </button>
        {abierto ? (
          <div className="avisos-tuerca-menu" role="group" aria-label={t.ajustes}>
            {interruptores}
            {children}
          </div>
        ) : null}
      </div>
    );
  return (
    <div className="avisos-en-vivo" data-testid="controles-avisos">
      <AyudaAqui guia="live-verifications" idioma={idioma} />
      {interruptores}
    </div>
  );
}
