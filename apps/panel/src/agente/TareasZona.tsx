import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «deberían ya descentralizarse en cada punto») — todos los
 * países. Lo que la zona necesita, en el panel de quien puede resolverlo ahí: la tarea al Gerente de
 * Operaciones (o al Gerente de Zona si no tiene), con su botón; el reporte al Gerente de Zona. El
 * contacto de pánico se pone con el número PROPIO y una casilla de consentimiento: nadie pone el de otro.
 */
type Tipo = 'panico_sin_responsable' | 'panico_copiado';

export type TareasDeZona = {
  zona: { id: string; nombre: string } | null;
  plazoHoras: number;
  tareas: { tipo: Tipo; horas: number }[];
  reporte: { tipo: Tipo; horas: number; aCargo: string[] }[] | null;
  contactoPanico: { nombre: string; esMio: boolean } | null;
  miNumeroFinal: string;
};

export const TEXTOS_TAREAS_ZONA = {
  es: {
    titulo: (zona: string) => `Tareas de ${zona}`,
    que: {
      panico_sin_responsable: (zona: string) =>
        `${zona} no tiene contacto de pánico. Si un conductor o un pasajero toca el botón de pánico, nadie de la zona recibe el aviso.`,
      panico_copiado: (zona: string) =>
        `El contacto de pánico de ${zona} es el de otra ciudad. Pon a alguien de aquí.`,
    } satisfies Record<Tipo, (zona: string) => string>,
    corto: {
      panico_sin_responsable: 'Falta el contacto de pánico',
      panico_copiado: 'El contacto de pánico es de otra ciudad',
    } satisfies Record<Tipo, string>,
    plazo: (horas: number, plazo: number) =>
      horas >= plazo
        ? `Lleva ${horas} horas: ya le llegó al equipo central.`
        : `Abierta ${horas < 1 ? 'hace menos de una hora' : `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`}. Si en ${plazo} horas nadie la resuelve, le llega al equipo central.`,
    acepto: (final: string) =>
      `Acepto recibir en mi celular${final ? ` (termina en ${final})` : ''} los avisos de pánico de mi zona, por SMS y llamada, y atenderlos.`,
    serYo: 'Ser yo el contacto de pánico',
    sinNumero: 'Tu perfil no tiene un celular válido. Ponlo en tu perfil para poder aceptar.',
    marcaPrimero: 'Marca la casilla para aceptar.',
    reporte: 'Reporte de tu zona',
    aCargo: (nombres: string[]) => `Lo tiene: ${nombres.join(', ')}`,
    contacto: (nombre: string) => `Contacto de pánico: ${nombre}.`,
    contactoTu: 'Eres el contacto de pánico de tu zona.',
    dejar: 'Dejar de ser el contacto',
    error: 'No se pudo guardar. Inténtalo de nuevo.',
  },
  en: {
    titulo: (zona: string) => `${zona} tasks`,
    que: {
      panico_sin_responsable: (zona: string) =>
        `${zona} has no panic contact. If a driver or a rider taps the panic button, no one in the zone gets the alert.`,
      panico_copiado: (zona: string) =>
        `${zona}’s panic contact is from another city. Set someone from here.`,
    } satisfies Record<Tipo, (zona: string) => string>,
    corto: {
      panico_sin_responsable: 'Panic contact missing',
      panico_copiado: 'Panic contact is from another city',
    } satisfies Record<Tipo, string>,
    plazo: (horas: number, plazo: number) =>
      horas >= plazo
        ? `Open for ${horas} hours: the central team has been alerted.`
        : `Opened ${horas < 1 ? 'less than an hour ago' : `${horas} ${horas === 1 ? 'hour' : 'hours'} ago`}. If no one solves it within ${plazo} hours, it goes to the central team.`,
    acepto: (final: string) =>
      `I agree to receive my zone’s panic alerts on my phone${final ? ` (ending in ${final})` : ''}, by text and call, and to respond to them.`,
    serYo: 'Make me the panic contact',
    sinNumero: 'Your profile has no valid phone number. Add it to your profile to accept.',
    marcaPrimero: 'Check the box to accept.',
    reporte: 'Your zone report',
    aCargo: (nombres: string[]) => `Assigned to: ${nombres.join(', ')}`,
    contacto: (nombre: string) => `Panic contact: ${nombre}.`,
    contactoTu: 'You are your zone’s panic contact.',
    dejar: 'Stop being the contact',
    error: 'Couldn’t save. Please try again.',
  },
};

export function TareasZona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_TAREAS_ZONA, idioma);
  const [d, setD] = useState<TareasDeZona | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const leer = useCallback(
    () =>
      pedir<TareasDeZona>('GET', '/datos/agent/zone-tasks')
        .then(setD)
        // Sin red no se inventa nada: la tarjeta simplemente no sale.
        .catch((x: unknown) => console.warn('gerente: no se pudieron leer las tareas', x)),
    [],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  // Una respuesta sin la forma esperada (otra versión del servidor) no rompe el inicio.
  if (!d?.zona || !Array.isArray(d.tareas)) return null;
  const zona = d.zona.nombre;
  const enviar = async (metodo: 'POST' | 'DELETE') => {
    if (metodo === 'POST' && !acepto) return setError(t.marcaPrimero);
    setEnviando(true);
    setError('');
    try {
      setD(
        await pedir<TareasDeZona>(
          metodo,
          '/datos/agent/zone-tasks/panic-contact',
          metodo === 'POST' ? { acepto: true } : undefined,
        ),
      );
      setAcepto(false);
    } catch (x) {
      setError(x instanceof Error && x.message ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  };
  const hayAlgo = d.tareas.length > 0 || (d.reporte?.length ?? 0) > 0 || d.contactoPanico?.esMio;
  if (!hayAlgo) return null;
  return (
    <section className="agente-aviso tareas-zona" data-testid="tareas-zona" aria-live="polite">
      <h2>
        <ShieldAlert size={20} aria-hidden="true" />
        {t.titulo(zona)}
      </h2>
      {d.tareas.map((x) => (
        <div key={x.tipo} className="tarea-zona" data-testid={`tarea-zona-${x.tipo}`}>
          <p>
            <strong>{t.que[x.tipo](zona)}</strong>
          </p>
          <p className="pista">{t.plazo(x.horas, d.plazoHoras)}</p>
          {d.miNumeroFinal ? (
            <>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={acepto}
                  data-testid="tarea-zona-acepto"
                  onChange={(e) => setAcepto(e.target.checked)}
                />
                <span>{t.acepto(d.miNumeroFinal)}</span>
              </label>
              <button
                type="button"
                className="boton"
                data-testid="tarea-zona-ser-yo"
                disabled={enviando}
                onClick={() => void enviar('POST')}
              >
                {t.serYo}
              </button>
            </>
          ) : (
            <p className="pista">{t.sinNumero}</p>
          )}
        </div>
      ))}
      {d.reporte && d.reporte.length && !d.tareas.length ? (
        <div data-testid="reporte-zona">
          <p className="pista">{t.reporte}</p>
          {d.reporte.map((x) => (
            <div key={x.tipo} className="tarea-zona">
              <p>
                <strong>{t.corto[x.tipo]}</strong>
              </p>
              <p>{t.aCargo(x.aCargo)}</p>
              <p className="pista">{t.plazo(x.horas, d.plazoHoras)}</p>
            </div>
          ))}
        </div>
      ) : null}
      {d.contactoPanico?.esMio ? (
        <div className="tarea-zona" data-testid="contacto-zona-mio">
          <p>{t.contactoTu}</p>
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => void enviar('DELETE')}
          >
            {t.dejar}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="error-campo" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
