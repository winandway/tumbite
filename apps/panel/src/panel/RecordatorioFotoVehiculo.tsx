import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso de Gerencia) — todos los países. Configuración →
 * «Recordatorio de la foto del vehículo»: por ciudad, cuántos conductores guardaron su vehículo sin
 * la foto, a cuántos les llegaría el recordatorio y su interruptor.
 *
 * Nace como estaba: encendido solo donde ya corren los recordatorios del registro (El Vigía y
 * Tucaní). Encender otra ciudad manda mensajes a gente real: por eso el interruptor pide confirmar
 * con el nombre de la ciudad y el número de personas. Mirar no manda ni escribe nada.
 */
type Ciudad = {
  zonaId: string;
  ciudad: string;
  pais: string;
  sinFotos: number;
  conWhatsapp: number;
  conIdentidad: number;
  alcanzables: number;
  todoEncendido: boolean;
  encendido: boolean;
};

const T = {
  es: {
    titulo: 'Recordatorio de la foto del vehículo',
    ayuda:
      'A quien guardó su vehículo en Divoox Driver y no subió la foto, se le recuerda por WhatsApp, correo o SMS, con los topes de siempre: uno al día por persona como mucho, tres en total, solo de día y nunca a quien pidió no recibir más. Aquí se enciende ciudad por ciudad. Encender una ciudad les escribe a personas reales.',
    cargando: 'Cargando las ciudades',
    error: 'No pudimos leer las ciudades. Vuelve a intentar en un momento.',
    vacio: 'Ninguna ciudad tiene conductores con el vehículo guardado sin su foto.',
    total: (n: number, c: number) => `${n} conductores con el vehículo sin fotos en ${c} ciudades.`,
    fila: (c: Ciudad) =>
      `${c.sinFotos} sin fotos · ${c.alcanzables} a quienes les llegaría · ${c.conWhatsapp} con WhatsApp confirmado · ${c.conIdentidad} con la identidad aprobada`,
    encendida: 'Encendido',
    apagada: 'Apagado',
    todo: 'Encendido con todos los recordatorios del registro. Se cambia en «Recordatorios de registro».',
    confirmarEncender: (c: Ciudad) =>
      `Vas a encender el recordatorio en ${c.ciudad}. Les llegará como mucho a ${c.alcanzables} conductores reales (los que se registraron hace poco), de a poco, solo para pedirles la foto y con su propio cupo del día. ¿Encender en ${c.ciudad}?`,
    confirmarApagar: (c: Ciudad) => `¿Apagar el recordatorio en ${c.ciudad}?`,
    etiqueta: (c: Ciudad) => `Recordatorio de la foto del vehículo en ${c.ciudad}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardado: (c: Ciudad, on: boolean) =>
      on
        ? `Encendido en ${c.ciudad}. Empieza en la siguiente vuelta del reloj.`
        : `Apagado en ${c.ciudad}.`,
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Vehicle photo reminder',
    ayuda:
      'Drivers who saved their vehicle in Divoox Driver without its photo get a reminder by WhatsApp, email or SMS, with the usual limits: at most one a day per person, three in total, daytime only and never to anyone who opted out. Turn it on city by city. Turning a city on messages real people.',
    cargando: 'Loading cities',
    error: 'We couldn’t load the cities. Try again in a moment.',
    vacio: 'No city has drivers with a saved vehicle and no photo.',
    total: (n: number, c: number) => `${n} drivers with no vehicle photos across ${c} cities.`,
    fila: (c: Ciudad) =>
      `${c.sinFotos} with no photos · ${c.alcanzables} it would reach · ${c.conWhatsapp} with WhatsApp confirmed · ${c.conIdentidad} with identity approved`,
    encendida: 'On',
    apagada: 'Off',
    todo: 'On with all sign-up reminders. Change it in “Sign-up reminders”.',
    confirmarEncender: (c: Ciudad) =>
      `You are about to turn the reminder on in ${c.ciudad}. It will reach at most ${c.alcanzables} real drivers (those who signed up recently), gradually, only to ask for the photo and with its own daily quota. Turn it on in ${c.ciudad}?`,
    confirmarApagar: (c: Ciudad) => `Turn the reminder off in ${c.ciudad}?`,
    etiqueta: (c: Ciudad) => `Vehicle photo reminder in ${c.ciudad}`,
    sinPermiso: 'Only people with configuration permission can change it.',
    guardado: (c: Ciudad, on: boolean) =>
      on ? `On in ${c.ciudad}. It starts on the next clock round.` : `Off in ${c.ciudad}.`,
    falla: 'Could not save. Try again.',
  },
};

export function RecordatorioFotoVehiculo({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<{ ciudades: Ciudad[] }>('GET', '/datos/admin/recordatorio-foto-vehiculo')
      .then((r) => {
        setCiudades(Array.isArray(r.ciudades) ? r.ciudades : []);
        setFallo(null);
      })
      // Sin alcance total el servidor dice por qué: se muestra eso, no «vuelve a intentar».
      .catch((e: unknown) =>
        setFallo(e instanceof ErrorApi && e.estado === 403 ? e.message : t.error),
      );
  }, [t.error]);
  useEffect(cargar, [cargar]);

  async function cambiar(c: Ciudad, encender: boolean) {
    if (!window.confirm(encender ? t.confirmarEncender(c) : t.confirmarApagar(c))) return;
    setEnviando(true);
    setAviso(null);
    try {
      const r = await pedir<{ ciudades: Ciudad[] }>(
        'PUT',
        '/datos/admin/recordatorio-foto-vehiculo',
        { zonaId: c.zonaId, encender },
      );
      setCiudades(r.ciudades);
      setAviso({ ok: true, texto: t.guardado(c, encender) });
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  const total = (ciudades ?? []).reduce((s, c) => s + c.sinFotos, 0);
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="recordatorio-foto-vehiculo-titulo"
      data-testid="recordatorio-foto-vehiculo"
    >
      <h2 id="recordatorio-foto-vehiculo-titulo">
        {t.titulo}
        <AyudaAqui guia="stuck-accounts" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {fallo ? (
        <p className="error-general" role="alert">
          {fallo}
        </p>
      ) : ciudades === null ? (
        <p className="suave" role="status">
          {t.cargando}…
        </p>
      ) : ciudades.length === 0 ? (
        <p className="suave">{t.vacio}</p>
      ) : (
        <>
          <p className="suave" data-testid="recordatorio-foto-vehiculo-total">
            {t.total(total, ciudades.filter((c) => c.sinFotos > 0).length)}
          </p>
          {ciudades.map((c) => (
            <label key={c.zonaId} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                aria-label={t.etiqueta(c)}
                checked={c.encendido}
                disabled={!puede || enviando || c.todoEncendido}
                onChange={(e) => void cambiar(c, e.target.checked)}
                data-testid={`recordatorio-foto-vehiculo-${c.zonaId}`}
              />{' '}
              <strong>{c.ciudad}</strong>{' '}
              <span className="suave">
                · {c.encendido ? t.encendida : t.apagada} · {t.fila(c)}
                {c.todoEncendido ? ` · ${t.todo}` : ''}
              </span>
            </label>
          ))}
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        </>
      )}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
