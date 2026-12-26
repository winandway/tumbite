import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';
import { pedir } from './api';
import './rezagados.css';

/**
 * C-RECIBO-VIAJE, paso 2 (26 dic 2026) — todos los países. En Configuración: el recibo de viaje por
 * WhatsApp. Nace apagado; se enciende país por país, cada uno con su tope de mensajes al día. Donde la
 * ley ya manda el recibo por correo no se puede encender (el servidor también lo frena).
 */
type FilaPais = {
  pais: string;
  admite: boolean;
  encendido: boolean;
  topeDiario: number;
  hoy: number;
};
type Datos = {
  /** Lo dice el servidor: permiso para configurar y alcance total, lo mismo que exige al guardar. */
  puedeCambiar: boolean;
  paises: FilaPais[];
  plantillas: { nombre: string; idioma: string; estado: { estado: string } | null }[];
};

const T = {
  es: {
    titulo: 'Recibo de viaje por WhatsApp',
    ayuda:
      'El pasajero que lo pide recibe el PDF de su recibo en su celular confirmado. Nunca sale solo. Cada mensaje se paga a Meta (en Venezuela, cerca de un centavo de dólar): al llegar al tope del día, la app ofrece solo el correo hasta el día siguiente.',
    cargando: 'Cargando…',
    tope: 'Mensajes al día',
    hoy: (n: number) => `Hoy: ${n}`,
    siempreCorreo: 'El recibo sale siempre por correo, por ley.',
    plantilla: 'Plantilla en Meta',
    aprobada: 'Aprobada',
    noAprobada: 'Sin aprobar: no se ofrece',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    soloTotal:
      'Solo lectura: lo cambia alguien del equipo con alcance total y permiso para configurar Tickets.',
  },
  en: {
    titulo: 'Ride receipt on WhatsApp',
    ayuda:
      'Riders who ask for it get the PDF of their receipt on their confirmed phone. It never goes out on its own. Each message is paid to Meta (in Venezuela, about one US cent): once the daily cap is reached, the app only offers email until the next day.',
    cargando: 'Loading…',
    tope: 'Messages per day',
    hoy: (n: number) => `Today: ${n}`,
    siempreCorreo: 'The receipt always goes out by email, by law.',
    plantilla: 'Template on Meta',
    aprobada: 'Approved',
    noAprobada: 'Not approved: not offered',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved.',
    soloTotal:
      'Read only: someone on the team with full scope and permission to configure Tickets can change it.',
  },
};

const RUTA = '/datos/admin/camila/whatsapp-recibo';
const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function WhatsappRecibo({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(
    () =>
      pedir<Datos>('GET', RUTA)
        .then(setD)
        .catch((e: unknown) => setError(mensajeDe(e))),
    [],
  );
  useEffect(() => void leer(), [leer]);

  const cambiar = (pais: string, con: Partial<FilaPais>) =>
    setD(
      (x) => x && { ...x, paises: x.paises.map((p) => (p.pais === pais ? { ...p, ...con } : p)) },
    );

  async function guardar() {
    if (!d) return;
    setOcupado(true);
    setMsg('');
    setError('');
    try {
      await pedir('PUT', RUTA, {
        paises: Object.fromEntries(
          d.paises
            .filter((p) => p.admite)
            .map((p) => [p.pais, { encendido: p.encendido, topeDiario: p.topeDiario }]),
        ),
      });
      setMsg(t.guardado);
      await leer();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setOcupado(false);
    }
  }

  const nombres = new Intl.DisplayNames([idioma], { type: 'region' });
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="whatsapp-recibo">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {d ? (
        <>
          <p>
            {t.plantilla}:{' '}
            {d.plantillas.map((p) => {
              const si = p.estado?.estado === 'APPROVED';
              return (
                <Insignia key={p.idioma} tono={si ? 'hecho' : 'apagado'}>
                  {p.idioma === 'es' ? 'ES' : 'EN'} · {si ? t.aprobada : t.noAprobada}
                </Insignia>
              );
            })}
          </p>
          <fieldset className="rez-sin-marco" disabled={!d.puedeCambiar || ocupado}>
            {d.paises.map((p) => (
              <div key={p.pais} className="wa-fila">
                <label className="casilla-fila">
                  <input
                    type="checkbox"
                    checked={p.admite && p.encendido}
                    disabled={!p.admite}
                    onChange={(e) => cambiar(p.pais, { encendido: e.target.checked })}
                    data-testid={`whatsapp-recibo-${p.pais}`}
                  />{' '}
                  {nombres.of(p.pais) ?? p.pais}
                </label>
                {p.admite ? (
                  <>
                    <label className="campo">
                      {t.tope}
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={p.topeDiario}
                        onChange={(e) =>
                          cambiar(p.pais, {
                            topeDiario: Math.min(
                              5000,
                              Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            ),
                          })
                        }
                        data-testid={`whatsapp-recibo-tope-${p.pais}`}
                      />
                    </label>
                    <span className="pista">{t.hoy(p.hoy)}</span>
                  </>
                ) : (
                  <span className="pista">{t.siempreCorreo}</span>
                )}
              </div>
            ))}
            {d.puedeCambiar ? (
              <button
                type="button"
                className="boton"
                onClick={() => void guardar()}
                data-testid="whatsapp-recibo-guardar"
              >
                {ocupado ? t.guardando : t.guardar}
              </button>
            ) : null}
          </fieldset>
          {!d.puedeCambiar ? <p className="pista">{t.soloTotal}</p> : null}
        </>
      ) : error ? null : (
        <p className="pista">{t.cargando}</p>
      )}
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
