import { ContactoValencia } from './ContactoValencia';
import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-SMS-RESPALDO-VIAJE (16 dic 2026, Richard por Gerencia) — todos los países. «SMS de respaldo del
 * viaje» en Configuración: si el conductor escribe o marca «Llegué» y el aviso no sonó en ningún
 * teléfono del pasajero, le llega un SMS con el enlace del viaje. Uno por viaje y motivo, y un tope
 * por persona al día. El interruptor lo apaga para todos al instante, sin compilar.
 */
type Estado = {
  encendido: boolean;
  topePersonaDia: number;
  enviados24h: number;
  sinEnviar24h: number;
};

const T = {
  es: {
    titulo: 'SMS de respaldo del viaje',
    ayuda:
      'Cuando el conductor le escribe al pasajero o marca «Llegué» y el aviso no sonó en ningún teléfono del pasajero, le llega un SMS con el enlace para abrir su viaje. Sale uno por viaje y por motivo, y solo a quien aceptó recibir SMS.',
    encendido: 'Encendido',
    apagado: 'Apagado',
    tope: (n: number) => `Como mucho ${n} por pasajero al día`,
    hoy: (n: number, sin: number) =>
      `Últimas 24 horas: ${n} enviados${sin ? `, ${sin} sin enviar (sin casilla de SMS, tope del proveedor o error)` : ''}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardadoApagado: 'Apagado. No sale ningún SMS de respaldo.',
    guardadoEncendido: 'Encendido. Sale con sus topes.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Ride backup SMS',
    ayuda:
      'When the driver messages the rider or taps “Arrived” and the notification did not reach any of the rider’s phones, the rider gets a text with the link to open the ride. One per ride and reason, and only to people who agreed to receive texts.',
    encendido: 'On',
    apagado: 'Off',
    tope: (n: number) => `At most ${n} per rider per day`,
    hoy: (n: number, sin: number) =>
      `Last 24 hours: ${n} sent${sin ? `, ${sin} not sent (no text consent, provider limit or error)` : ''}`,
    sinPermiso: 'Only people with configuration permission can change it.',
    guardadoApagado: 'Off. No backup texts go out.',
    guardadoEncendido: 'On. Texts go out with their limits.',
    falla: 'Could not change it. Try again.',
  },
};

export function SmsRespaldoViaje({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/sms-respaldo-viaje')
      .then(setEstado)
      .catch((e: unknown) => console.error('sms de respaldo del viaje', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function cambiar(encendido: boolean) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/sms-respaldo-viaje', { encendido });
      setAviso({ ok: true, texto: encendido ? t.guardadoEncendido : t.guardadoApagado });
      cargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="sms-respaldo-titulo"
      data-testid="sms-respaldo-viaje"
    >
      <h2 id="sms-respaldo-titulo">{t.titulo}</h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={estado.encendido}
              disabled={!puede || enviando}
              title={puede ? undefined : t.sinPermiso}
              aria-label={t.titulo}
              onChange={(e) => void cambiar(e.target.checked)}
              data-testid="sms-respaldo-interruptor"
            />{' '}
            {estado.encendido ? t.encendido : t.apagado}
          </label>
          <p className="suave">{t.tope(estado.topePersonaDia)}</p>
          <p className="suave">{t.hoy(estado.enviados24h, estado.sinEnviar24h)}</p>
        </>
      ) : null}
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
      <ContactoValencia en={idioma === 'en'} />
    </section>
  );
}
