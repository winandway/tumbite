import { useEffect, useRef, useState } from 'react';
import { pedir } from './api';
import './alarmaPanico.css';

/**
 * C-PANICO-PANEL (24 nov 2026) — todos los países. Un pánico sin atender hace sonar el panel del
 * equipo y lo pone en rojo aunque la pestaña esté detrás (hasta donde el navegador lo deja):
 *
 * - Pregunta cada 30 s, con la pestaña a la vista o no (el navegador puede espaciarlo a 1 min detrás).
 *   Una lectura chica; mirar no escribe nada.
 * - Con un pánico abierto: franja roja fija arriba, la sirena propia de pánico en bucle, el título de
 *   la pestaña parpadea y, si el navegador dio permiso, un aviso del sistema.
 * - «Silenciar» calla la sirena en ESTA computadora (todas sus pestañas, también al recargar o al ir a
 *   «Ver y atender») hasta que llegue un pánico NUEVO, alguien vuelva a tocar el botón o uno suba a
 *   rojo. Las demás computadoras siguen sonando. La franja sigue roja hasta que alguien toma o cierra
 *   el caso en «Viajes» (también el de un conductor: C-EMERGENCIA-CONDUCTOR-SE-ATIENDE).
 * - `suenan`: cuántos tienen la sirena encendida. El servidor solo cuenta los de algo en curso, o que
 *   pidieron ayuda, y hasta 30 minutos. Sin nada en curso no hay ni franja ni sirena.
 */
export type EstadoPanico = {
  cantidad: number;
  ultimo: string | null;
  enRojo?: number;
  suenan?: number;
};

/**
 * Lo que «Silenciar» calla: el último pánico Y cuántos están en rojo. C-PANICO-PREGUNTA: si un caso
 * sube a rojo (pidió ayuda o no contestó en 2 minutos), vuelve a sonar aunque se hubiera silenciado.
 */
export const claveSilencio = (e: EstadoPanico | null) =>
  !e?.ultimo ? null : e.enRojo ? `${e.ultimo}|${e.enRojo}` : e.ultimo;

const partes = (clave: string) => {
  const [ultimo = '', rojos = '0'] = clave.split('|');
  return { ultimo, rojos: Number(rojos) || 0 };
};

/** Suena si hay algo más nuevo, o más casos en rojo, que lo que ya se silenció. */
export const debeSonar = (e: EstadoPanico | null, silenciado: string | null) => {
  if (!e || (e.suenan ?? e.cantidad) <= 0 || !e.ultimo) return false;
  if (!silenciado) return true;
  const s = partes(silenciado);
  return e.ultimo > s.ultimo || (e.enRojo ?? 0) > s.rojos;
};

/**
 * Lo silenciado, puesto al día: si alguien atendió uno de los rojos, el siguiente que suba a rojo tiene
 * que sonar (atender uno nunca vuelve a encender la sirena, pero tampoco deja un hueco callado).
 */
export const silencioAlDia = (e: EstadoPanico, silenciado: string | null) => {
  if (!silenciado) return null;
  const s = partes(silenciado);
  const rojos = Math.min(s.rojos, e.enRojo ?? 0);
  return rojos ? `${s.ultimo}|${rojos}` : s.ultimo;
};

const LLAVE_SILENCIO = 'divoox-panico-silenciado';
/** Se guarda en el navegador; si no deja, el silencio dura lo que dure la pestaña. */
const guardarSilencio = (clave: string | null) => {
  try {
    if (clave) window.localStorage.setItem(LLAVE_SILENCIO, clave);
  } catch (e) {
    console.warn('pánico del panel: no se pudo guardar el silencio', e);
  }
};
const leerSilencio = () => {
  try {
    return window.localStorage.getItem(LLAVE_SILENCIO);
  } catch {
    return null;
  }
};

const TEXTOS = {
  es: {
    franja: (n: number) =>
      n === 1
        ? 'PÁNICO sin atender: alguien pide ayuda'
        : `PÁNICO sin atender: ${n} personas piden ayuda`,
    rojo: (n: number) =>
      n === 1
        ? 'LLAMAR YA: un pánico pidió ayuda o no contestó en 2 minutos'
        : `LLAMAR YA: ${n} pánicos pidieron ayuda o no contestaron en 2 minutos`,
    ver: 'Ver y atender',
    silenciar: 'Silenciar',
    silenciada: 'Sirena silenciada en esta computadora. El caso sigue abierto.',
    yaNoSuena: 'La sirena suena 30 minutos. El caso sigue abierto: tómalo o ciérralo.',
    titulo: '‼ PÁNICO',
    aviso: 'Alguien tocó el botón de pánico en Divoox',
  },
  en: {
    franja: (n: number) =>
      n === 1 ? 'Unanswered PANIC: someone needs help' : `Unanswered PANIC: ${n} people need help`,
    rojo: (n: number) =>
      n === 1
        ? 'CALL NOW: a panic alert asked for help or did not answer in 2 minutes'
        : `CALL NOW: ${n} panic alerts asked for help or did not answer in 2 minutes`,
    ver: 'View and respond',
    silenciar: 'Mute',
    silenciada: 'Siren muted on this computer. The case is still open.',
    yaNoSuena: 'The siren rings for 30 minutes. The case is still open: take it or close it.',
    titulo: '‼ PANIC',
    aviso: 'Someone pressed the panic button on Divoox',
  },
};

const CADA_MS = 30_000;

export function AlarmaPanico({ idioma, base }: { idioma: 'es' | 'en'; base: string }) {
  const t = idioma === 'en' ? TEXTOS.en : TEXTOS.es;
  const [estado, setEstado] = useState<EstadoPanico | null>(null);
  const [silenciado, setSilenciado] = useState<string | null>(leerSilencio);
  const sirena = useRef<HTMLAudioElement | null>(null);
  const avisado = useRef<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const leer = () =>
      void pedir<EstadoPanico>('GET', '/datos/admin/panico/sin-atender')
        .then((r) => {
          if (!vivo) return;
          const e = {
            cantidad: r.cantidad,
            ultimo: r.ultimo,
            enRojo: r.enRojo ?? 0,
            suenan: r.suenan ?? r.cantidad,
          };
          setEstado(e);
          // Lo que otra pestaña de esta computadora ya silenció, también vale aquí.
          setSilenciado((antes) => {
            const nuevo = silencioAlDia(e, leerSilencio() ?? antes);
            guardarSilencio(nuevo);
            return nuevo;
          });
        })
        .catch((e: unknown) => console.warn('pánico del panel: no se pudo leer', e));
    leer();
    const reloj = window.setInterval(leer, CADA_MS);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, []);

  const sonar = debeSonar(estado, silenciado);

  // La sirena en bucle mientras toque.
  useEffect(() => {
    if (!sonar) {
      sirena.current?.pause();
      return;
    }
    sirena.current ??= new Audio('/panico_bucle.wav');
    sirena.current.loop = true;
    void sirena.current.play().catch((e: unknown) => console.warn('pánico del panel: sonido', e));
    return () => sirena.current?.pause();
  }, [sonar]);

  // El título parpadea y, con permiso del navegador, un aviso del sistema (una vez por pánico).
  useEffect(() => {
    if (!sonar || !estado?.ultimo) return;
    const original = document.title;
    let alterno = false;
    const reloj = window.setInterval(() => {
      alterno = !alterno;
      document.title = alterno ? t.titulo : original;
    }, 1000);
    if (
      avisado.current !== estado.ultimo &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      avisado.current = estado.ultimo;
      try {
        new Notification(t.titulo, {
          body: t.aviso,
          tag: 'divoox-panico',
          requireInteraction: true,
        });
      } catch (e) {
        console.warn('pánico del panel: aviso del sistema', e);
      }
    }
    return () => {
      window.clearInterval(reloj);
      document.title = original;
    };
  }, [sonar, estado?.ultimo, t]);

  if (!estado || estado.cantidad <= 0) return null;
  return (
    <div className="alarma-panico" role="alert" data-testid="alarma-panico">
      <strong>{estado.enRojo ? t.rojo(estado.enRojo) : t.franja(estado.cantidad)}</strong>
      <a className="boton" href={`${base}/rides`}>
        {t.ver}
      </a>
      {sonar ? (
        <button
          type="button"
          className="boton secundario"
          onClick={() => {
            const clave = claveSilencio(estado);
            guardarSilencio(clave);
            setSilenciado(clave);
          }}
        >
          {t.silenciar}
        </button>
      ) : (
        <span>{estado.suenan === 0 ? t.yaNoSuena : t.silenciada}</span>
      )}
    </div>
  );
}
