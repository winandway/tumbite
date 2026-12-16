import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia) — todos los países. «Cobro semanal de las
 * flotas» en Configuración. Nace APAGADO: apagado, nadie queda en pausa por la semana y el socio no ve
 * ningún 3 %. Encendido, el reloj cierra cada jueves la semana de cada conductor de flota, le avisa el
 * miércoles y deja en pausa (sin ofertas) a quien no pagó el corte hasta que lo pague. Nunca cobra solo
 * ni mueve dinero: el conductor paga con una recarga normal. Solo Richard decide encenderlo.
 */
const T = {
  es: {
    titulo: 'Cobro semanal de las flotas',
    ayuda:
      'Encendido, cada jueves a las 11:59 p. m. de Venezuela se cierra la semana de cada conductor de una flota: lo que debe de comisión queda como su pago de la semana. El miércoles le llega el recordatorio. Si el viernes no pagó, su carro queda en pausa (sin ofertas) hasta que pague con una recarga normal. Divoox nunca le cobra solo. Apagado, nadie queda en pausa por la semana y el socio no ve su 3 %. El tope de deuda de la flota (50 US$ por carro) vale siempre.',
    etiqueta: 'Cobro semanal de las flotas encendido',
    encendido: 'Encendido. El próximo cierre es el jueves.',
    apagado: 'Apagado. Nadie queda en pausa por la semana.',
    cambio: (f: string) => `Último cambio: ${f}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de dinero.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Weekly fleet billing',
    ayuda:
      'On, every Thursday at 11:59 p.m. Venezuela time each fleet driver’s week closes: the commission they owe becomes their payment for the week. They get a reminder on Wednesday. If they haven’t paid by Friday, their car is paused (no offers) until they pay with a regular top-up. Divoox never charges them on its own. Off, no one is paused for the week and the partner doesn’t see their 3 %. The fleet debt limit (US$50 per car) always applies.',
    etiqueta: 'Weekly fleet billing on',
    encendido: 'On. The next close is on Thursday.',
    apagado: 'Off. No one is paused for the week.',
    cambio: (f: string) => `Last change: ${f}`,
    sinPermiso: 'Only people with money permission can change it.',
    falla: 'Could not change it. Try again.',
  },
};

type Estado = { encendido: boolean; actualizadoEn: string | null };

export function FlotaCobroSemanal({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('dinero.configurar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<Estado>('GET', '/datos/admin/flota-cobro-semanal')
      .then((e) => {
        if (vivo) setEstado(e);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, []);
  async function cambiar(encendido: boolean) {
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ encendido: boolean }>('PUT', '/datos/admin/flota-cobro-semanal', {
        encendido,
      });
      setEstado({ encendido: r.encendido, actualizadoEn: new Date().toISOString() });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.falla);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="flota-cobro-semanal">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {estado ? (
        <>
          <label className="campo-casilla">
            <input
              type="checkbox"
              checked={estado.encendido}
              disabled={!puede || ocupado}
              onChange={(e) => void cambiar(e.target.checked)}
            />{' '}
            {t.etiqueta}
          </label>
          <p className={estado.encendido ? 'texto-exito' : 'pista'}>
            {estado.encendido ? t.encendido : t.apagado}
          </p>
          {estado.actualizadoEn ? (
            <p className="pista">{t.cambio(estado.actualizadoEn.slice(0, 16).replace('T', ' '))}</p>
          ) : null}
          {!puede ? <p className="pista">{t.sinPermiso}</p> : null}
        </>
      ) : null}
    </div>
  );
}
