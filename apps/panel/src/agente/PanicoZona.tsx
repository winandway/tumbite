import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { CasoPanico, type CasoPanicoDatos } from '../panel/CasoPanico';
import { EmergenciasConductores } from '../panel/EmergenciasConductores';
import { EquipoAlertas, type EstadoAlertas, InterruptorAlertas } from './AlertasPanico';
import { pedir } from './zonaPanel';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
 * de zona») — todos los países. La pestaña «Pánico» del Gerente de Zona (y de su equipo, si se la
 * pasa): los pánicos abiertos de los viajes de SU ciudad, con la MISMA tarjeta del superadmin
 * (respuesta, mapa, llamar, chat por el canal oficial con las preguntas listas, cierre con opciones).
 * Solo con el permiso `panico.zona`. Lee al abrir y cada 30 segundos con la pestaña a la vista.
 */
export const TEXTOS_PANICO_ZONA = {
  es: {
    pestana: 'Pánico',
    titulo: 'Pánicos de tu ciudad',
    ayuda:
      'Aquí también ves la emergencia que un conductor de tu ciudad toca en Driver: en rojo si tenía un viaje, pedido o ruta en curso; en ámbar si no. Cuando alguien toca el botón de pánico en un viaje de tu ciudad, Divoox le pregunta al instante si está bien. Aquí ves su respuesta: en verde si fue sin querer, en ámbar mientras contesta y en rojo si pidió ayuda o no contestó en 2 minutos. En rojo, llama ya.',
    pasos: [
      'Mira el color. Rojo: llama ya a la persona con el botón «Llamar».',
      'Si no contesta, escríbele por el chat. Elige una pregunta lista, por ejemplo «¿Dónde estás ahora?».',
      'Si hay peligro, avisa a la policía (911 o el número de tu país) y escribe «Ya avisamos a las autoridades».',
      'Cuando termine, ciérralo tocando qué pasó. Solo «Otro» pide escribir.',
    ],
    vacio: 'No hay pánicos abiertos en tu ciudad.',
    error: 'No pudimos cargar los pánicos. Revisa tu internet y vuelve a intentarlo.',
    reintentar: 'Volver a intentar',
  },
  en: {
    pestana: 'Panic',
    titulo: 'Panic alerts in your city',
    ayuda:
      'You also see here the emergency a driver in your city presses in Driver: in red if they had a ride, order or route in progress; in amber if not. When someone presses the panic button on a ride in your city, Divoox asks them right away if they’re OK. Here you see their answer: green if it was an accident, amber while they answer, and red if they asked for help or did not answer in 2 minutes. Red means call now.',
    pasos: [
      'Look at the color. Red: call the person right away with the “Call” button.',
      'If they don’t pick up, message them in the chat. Pick a ready question, such as “Where are you right now?”.',
      'If there is danger, call the police (911 or your country’s number) and send “We already notified the authorities”.',
      'When it’s over, close it by tapping what happened. Only “Other” asks you to write.',
    ],
    vacio: 'There are no open panic alerts in your city.',
    error: 'We couldn’t load the panic alerts. Check your connection and try again.',
    reintentar: 'Try again',
  },
};

export function PanicoZona({
  idioma,
  alertas = null,
  alCambiarAlertas = () => undefined,
  esGerenteDeZona = false,
}: {
  idioma: Idioma;
  /** C-PANICO-ALERTAS-ZONA: su interruptor de alertas (y, al Gerente de Zona, quién las recibe). */
  alertas?: EstadoAlertas | null;
  alCambiarAlertas?: () => void;
  esGerenteDeZona?: boolean;
}) {
  const t = enIdioma(TEXTOS_PANICO_ZONA, idioma);
  const [casos, setCasos] = useState<CasoPanicoDatos[] | null>(null);
  const [conductores, setConductores] = useState<CasoPanicoDatos[]>([]);
  const [falla, setFalla] = useState('');

  const [vuelta, setVuelta] = useState(0);
  const cargar = () => setVuelta((n) => n + 1);

  useEffect(() => {
    let vivo = true;
    pedir<{ casos: CasoPanicoDatos[]; conductores?: CasoPanicoDatos[] }>(
      'GET',
      '/datos/agent/panic',
    )
      .then((r) => {
        if (!vivo) return;
        setCasos(r.casos);
        setConductores(r.conductores ?? []);
        setFalla('');
      })
      .catch((x: unknown) => {
        console.warn('gerente: no se pudo leer los pánicos', x);
        if (vivo) setFalla(x instanceof ErrorApi && x.message ? x.message : t.error);
      });
    return () => {
      vivo = false;
    };
  }, [vuelta, t.error]);

  useEffect(() => {
    const r = setInterval(() => {
      if (document.visibilityState === 'visible') setVuelta((n) => n + 1);
    }, 30_000);
    return () => clearInterval(r);
  }, []);

  return (
    <section className="tarjeta-form" data-testid="panico-zona">
      <h2>{t.titulo}</h2>
      {alertas ? (
        <>
          <InterruptorAlertas idioma={idioma} estado={alertas} alCambiar={alCambiarAlertas} />
          {esGerenteDeZona ? <EquipoAlertas idioma={idioma} estado={alertas} /> : null}
        </>
      ) : null}
      <p>{t.ayuda}</p>
      <ol>
        {t.pasos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      {falla ? (
        <p className="error-general" role="alert">
          {falla}{' '}
          <button type="button" className="boton secundario" onClick={cargar}>
            {t.reintentar}
          </button>
        </p>
      ) : null}
      {casos && !casos.length && !conductores.length ? <p>{t.vacio}</p> : null}
      {casos?.map((c) => (
        <CasoPanico
          key={String(c.id)}
          caso={c}
          idioma={idioma}
          pedir={pedir}
          rutaChat={`/datos/agent/panic/${String(c.id)}/chat`}
          rutaCerrar={`/datos/agent/panic/${String(c.id)}/close`}
          rutaTomar={`/datos/agent/panic/${String(c.id)}/take`}
          alCerrar={cargar}
        />
      ))}
      <EmergenciasConductores
        casos={conductores}
        idioma={idioma}
        pedir={pedir}
        rutas={(c) => ({
          chat: `/datos/agent/panic/drivers/${String(c.id)}/chat`,
          cerrar: `/datos/agent/panic/drivers/${String(c.id)}/close`,
          tomar: `/datos/agent/panic/drivers/${String(c.id)}/take`,
        })}
        alCerrar={cargar}
      />
    </section>
  );
}
