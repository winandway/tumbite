import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { SugerenciaCorreo } from '../panel/SugerenciaCorreo';
import { pedir } from './zonaPanel';

/**
 * C-PANICO-ALERTAS-ZONA (16 dic 2026, Richard por Gerencia) — todos los países. Las alertas de pánico
 * de la ciudad (WhatsApp, SMS, correo y su panel) le llegan a quien tiene el permiso de pánico Y las
 * aceptó él mismo aquí. Nunca un número sin permiso de su dueño. Mientras no las active, su panel se
 * lo pide al entrar; si nadie de la ciudad las tiene, el Gerente de Zona lo ve. Lee una vez al entrar.
 */
export type EstadoAlertas = {
  tienePermiso: boolean;
  activo: boolean;
  correo: string | null;
  celular: boolean;
  zonaCubierta: boolean;
  equipo: { tipo: string; nombre: string; activo: boolean }[];
  panicos: { abiertos: number; enRojo: number; ultimo: string | null } | null;
};

export const TEXTOS_ALERTAS_PANICO = {
  es: {
    interruptor: 'Recibir alertas de pánico de mi zona',
    explica:
      'Cada vez que alguien toque el botón de pánico en un viaje de tu ciudad, te llega un aviso por WhatsApp, SMS y correo con su nombre, si es pasajero o conductor, la hora y el enlace al caso. Nada más.',
    activar: 'Activar mis alertas',
    apagar: 'Apagar mis alertas',
    confirmar:
      'Acepto recibir en mi celular (WhatsApp y SMS) y en mi correo un aviso de cada pánico de mi ciudad. Puedo apagarlo cuando quiera.',
    si: 'Sí, quiero recibirlas',
    cancelar: 'Ahora no',
    correo: 'Correo donde las recibes',
    activas: 'Tus alertas de pánico están activas.',
    apagadas: 'Tus alertas de pánico están apagadas.',
    sinCelular: 'Tu cuenta no tiene celular: te llegarán solo por correo y en tu panel.',
    pideActivar:
      'Atiendes los pánicos de tu ciudad, pero todavía no recibes sus alertas. Actívalas para enterarte al instante.',
    nadie:
      'Nadie de tu equipo recibe hoy las alertas de pánico de tu ciudad. El equipo central de Divoox sí las recibe siempre.',
    nadieConPermiso:
      'Elige quién las recibe: en «Operaciones», enciende «Atender los pánicos de su ciudad» a quien opera, y esa persona las activa desde su panel.',
    nadieSinPermiso:
      'Para encender la pestaña «Pánico» en tu ciudad, escríbele al equipo de Divoox desde «Ayuda».',
    equipo: 'Quién las recibe en tu ciudad',
    recibe: 'las recibe',
    noRecibe: 'no las ha activado',
    error: 'No pudimos guardar el cambio. Revisa tu internet y vuelve a intentarlo.',
    abiertos: (n: number) => (n === 1 ? '1 pánico abierto' : `${n} pánicos abiertos`),
  },
  en: {
    interruptor: 'Get panic alerts for my area',
    explica:
      'Every time someone presses the panic button on a ride in your city, you get an alert by WhatsApp, text message and email with their name, whether they are the rider or the driver, the time and the link to the case. Nothing else.',
    activar: 'Turn on my alerts',
    apagar: 'Turn off my alerts',
    confirmar:
      'I agree to get an alert on my phone (WhatsApp and text message) and by email for every panic alert in my city. I can turn it off at any time.',
    si: 'Yes, send them to me',
    cancelar: 'Not now',
    correo: 'Email where you get them',
    activas: 'Your panic alerts are on.',
    apagadas: 'Your panic alerts are off.',
    sinCelular:
      'Your account has no phone number: you will get them only by email and in your panel.',
    pideActivar:
      'You handle panic alerts in your city, but you are not getting them yet. Turn them on to know right away.',
    nadie:
      'Nobody on your team is getting the panic alerts for your city today. The central Divoox team always gets them.',
    nadieConPermiso:
      'Choose who gets them: in “Operations”, turn on “Handle panic alerts in their city” for the person who operates, and they turn them on from their panel.',
    nadieSinPermiso:
      'To turn on the “Panic” tab in your city, message the Divoox team from “Help”.',
    equipo: 'Who gets them in your city',
    recibe: 'gets them',
    noRecibe: 'hasn’t turned them on',
    error: 'We couldn’t save the change. Check your connection and try again.',
    abiertos: (n: number) => (n === 1 ? '1 open panic alert' : `${n} open panic alerts`),
  },
};

/** El estado de sus alertas (una lectura al entrar y otra después de cada cambio). */
export function useAlertasPanico() {
  const [estado, setEstado] = useState<EstadoAlertas | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<EstadoAlertas>('GET', '/datos/agent/panic/alerts')
      .then((r) => {
        if (vivo) setEstado(r);
      })
      .catch((x: unknown) => console.warn('gerente: no se pudo leer las alertas de pánico', x));
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  return { estado, releer: () => setVuelta((n) => n + 1) };
}

/** El interruptor con su confirmación (en la pestaña «Pánico» y en el aviso de la entrada). */
export function InterruptorAlertas({
  idioma,
  estado,
  alCambiar,
}: {
  idioma: Idioma;
  estado: EstadoAlertas;
  alCambiar: () => void;
}) {
  const t = enIdioma(TEXTOS_ALERTAS_PANICO, idioma);
  const [confirmando, setConfirmando] = useState(false);
  const [correo, setCorreo] = useState(estado.correo ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState('');

  const guardar = (activo: boolean) => {
    setOcupado(true);
    setFalla('');
    pedir('PUT', '/datos/agent/panic/alerts', {
      activo,
      ...(activo ? { confirmo: true } : {}),
      correo: correo.trim() || null,
    })
      .then(() => {
        setConfirmando(false);
        alCambiar();
      })
      .catch((x: unknown) => setFalla(x instanceof ErrorApi && x.message ? x.message : t.error))
      .finally(() => setOcupado(false));
  };

  if (!estado.tienePermiso) return null;
  return (
    <div className="alertas-panico" data-testid="alertas-panico">
      <h3>{t.interruptor}</h3>
      <p>{t.explica}</p>
      <p role="status">
        <strong>{estado.activo ? t.activas : t.apagadas}</strong>
      </p>
      {!estado.celular ? <p>{t.sinCelular}</p> : null}
      {estado.activo ? (
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() => guardar(false)}
        >
          {t.apagar}
        </button>
      ) : confirmando ? (
        <div className="alertas-panico-confirmar">
          <label>
            {t.correo}
            <input
              type="email"
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
            <SugerenciaCorreo correo={correo} idioma={idioma} aceptar={setCorreo} />
          </label>
          <p>{t.confirmar}</p>
          <div className="alertas-panico-botones">
            <button
              type="button"
              className="boton"
              disabled={ocupado}
              onClick={() => guardar(true)}
            >
              {t.si}
            </button>
            <button
              type="button"
              className="boton secundario"
              disabled={ocupado}
              onClick={() => setConfirmando(false)}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="boton" onClick={() => setConfirmando(true)}>
          {t.activar}
        </button>
      )}
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
    </div>
  );
}

/** Lo que el Gerente de Zona ve de su equipo (quién las recibe). */
export function EquipoAlertas({ idioma, estado }: { idioma: Idioma; estado: EstadoAlertas }) {
  const t = enIdioma(TEXTOS_ALERTAS_PANICO, idioma);
  if (!estado.equipo.length) return null;
  return (
    <div className="alertas-panico-equipo">
      <h3>{t.equipo}</h3>
      <ul>
        {estado.equipo.map((x) => (
          <li key={`${x.tipo}-${x.nombre}`}>
            {x.nombre}: {x.activo ? t.recibe : t.noRecibe}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * El aviso de la entrada (arriba de todo): a quien atiende los pánicos y no las activó, se lo pide;
 * al Gerente de Zona, si nadie de su ciudad las recibe, se lo dice y le explica cómo elegir.
 */
export function AvisoAlertasPanico({
  idioma,
  estado,
  esGerenteDeZona,
  alCambiar,
  alAbrir,
}: {
  idioma: Idioma;
  estado: EstadoAlertas | null;
  esGerenteDeZona: boolean;
  alCambiar: () => void;
  alAbrir: () => void;
}) {
  const t = enIdioma(TEXTOS_ALERTAS_PANICO, idioma);
  if (!estado) return null;
  const pideActivar = estado.tienePermiso && !estado.activo;
  const nadie = esGerenteDeZona && !estado.zonaCubierta;
  if (!pideActivar && !nadie) return null;
  return (
    <section className="aviso-alertas-panico" role="status" data-testid="aviso-alertas-panico">
      {nadie ? (
        <p>
          <strong>{t.nadie}</strong>{' '}
          {estado.tienePermiso || estado.equipo.length ? t.nadieConPermiso : t.nadieSinPermiso}
        </p>
      ) : null}
      {pideActivar ? (
        <>
          {!nadie ? <p>{t.pideActivar}</p> : null}
          <InterruptorAlertas idioma={idioma} estado={estado} alCambiar={alCambiar} />
        </>
      ) : null}
      {estado.tienePermiso && estado.panicos?.abiertos ? (
        <button type="button" className="boton secundario" onClick={alAbrir}>
          {t.abiertos(estado.panicos.abiertos)}
        </button>
      ) : null}
    </section>
  );
}
