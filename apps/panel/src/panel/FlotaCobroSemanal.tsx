import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia) — todos los países. «Cobro semanal de las
 * flotas» en Configuración. Nace APAGADO: apagado, nadie queda en pausa por la semana y el socio no ve
 * ningún 3 %. Encendido, el reloj cierra cada jueves la semana de cada conductor de flota (el 15 % de lo
 * trabajado desde la fecha de inicio y desde que entró), le avisa el miércoles y deja en pausa (sin
 * ofertas) a quien no pagó el corte hasta que lo pague. Nunca le cobra solo al conductor: paga con una
 * recarga normal que confirma el Gerente de Zona. Cada jueves acredita al socio su 3 % de lo pagado.
 * La fecha de inicio se cambia aquí mismo (decisiones de Richard del 16 dic 2026).
 */
const T = {
  es: {
    titulo: 'Cobro semanal de las flotas',
    ayuda:
      'Encendido, cada jueves a las 11:59 p. m. de Venezuela se cierra la semana de cada conductor de una flota: el 15 % de lo que trabajó esa semana queda como su pago. Quien entró a mitad de semana paga solo sus días, y su dinero a favor paga primero. El miércoles le llega el recordatorio. Si el viernes no pagó, su carro queda en pausa (sin ofertas) hasta que el Gerente de Zona confirme su recarga. Divoox nunca le cobra solo. Cada jueves el socio recibe en su saldo su 3 % de lo que su flota pagó. Apagado, nadie queda en pausa por la semana y el socio no ve su 3 %. El tope de deuda de la flota (50 US$ por carro) vale siempre.',
    etiqueta: 'Cobro semanal de las flotas encendido',
    encendido: 'Encendido. El próximo cierre es el jueves.',
    apagado: 'Apagado. Nadie queda en pausa por la semana.',
    cambio: (f: string) => `Último cambio: ${f}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de dinero.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
    desde: 'El cobro cuenta desde',
    desdeAyuda:
      'Desde las 12:00 a. m. de ese día, hora de Venezuela. Lo trabajado antes es de gracia: no paga comisión y nunca entra en un cierre.',
    guardarDesde: 'Guardar fecha',
    desdeGuardada: 'Fecha guardada.',
  },
  en: {
    titulo: 'Weekly fleet billing',
    ayuda:
      'On, every Thursday at 11:59 p.m. Venezuela time each fleet driver’s week closes: 15 % of what they worked that week becomes their payment. Someone who joined mid-week pays only their days, and money in their favor pays first. They get a reminder on Wednesday. If they haven’t paid by Friday, their car is paused (no offers) until the Zone Manager confirms their top-up. Divoox never charges them on its own. Every Thursday the partner gets their 3 % of what their fleet paid in their balance. Off, no one is paused for the week and the partner doesn’t see their 3 %. The fleet debt limit (US$50 per car) always applies.',
    etiqueta: 'Weekly fleet billing on',
    encendido: 'On. The next close is on Thursday.',
    apagado: 'Off. No one is paused for the week.',
    cambio: (f: string) => `Last change: ${f}`,
    sinPermiso: 'Only people with money permission can change it.',
    falla: 'Could not change it. Try again.',
    desde: 'Billing counts from',
    desdeAyuda:
      'From 12:00 a.m. that day, Venezuela time. Anything worked before is free: it pays no commission and never goes into a close.',
    guardarDesde: 'Save date',
    desdeGuardada: 'Date saved.',
  },
};

type Estado = { encendido: boolean; actualizadoEn: string | null; desde: string };

export function FlotaCobroSemanal({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('dinero.configurar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // La fecha que se escribe (año-mes-día); vacía = la guardada.
  const [dia, setDia] = useState('');
  const [guardada, setGuardada] = useState(false);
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
  async function cambiar(encendido: boolean, desde?: string) {
    setError('');
    setGuardada(false);
    setOcupado(true);
    try {
      const r = await pedir<{ encendido: boolean; desde: string }>(
        'PUT',
        '/datos/admin/flota-cobro-semanal',
        desde ? { encendido, desde } : { encendido },
      );
      setEstado({
        encendido: r.encendido,
        actualizadoEn: new Date().toISOString(),
        desde: r.desde,
      });
      if (desde) {
        setDia('');
        setGuardada(true);
      }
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
          <label className="campo">
            <span>{t.desde}</span>
            <input
              type="date"
              data-testid="flota-cobro-desde"
              value={dia || estado.desde.slice(0, 10)}
              disabled={!puede || ocupado}
              onChange={(e) => {
                setDia(e.target.value);
                setGuardada(false);
              }}
            />
          </label>
          <p className="pista">{t.desdeAyuda}</p>
          {dia && dia !== estado.desde.slice(0, 10) ? (
            <button
              type="button"
              className="boton"
              disabled={!puede || ocupado}
              onClick={() => void cambiar(estado.encendido, dia)}
            >
              {t.guardarDesde}
            </button>
          ) : null}
          {guardada ? <p className="texto-exito">{t.desdeGuardada}</p> : null}
          {!puede ? <p className="pista">{t.sinPermiso}</p> : null}
        </>
      ) : null}
    </div>
  );
}
