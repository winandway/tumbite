import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { api, pedir } from './api';
import { BotonCamara } from './camara';

/**
 * C-CAJA-GERENTE (8 dic 2026, Richard: «solo vale lo que está en el sistema») — todos los países donde
 * el Gerente paga retiros (hoy Venezuela). La caja de UN Gerente de Zona: lo que Divoox le envió, lo
 * que pagó a conductores y vale (retiros pagados en el sistema con captura que cuadra), lo que está en
 * revisión y lo que debe tener en la mano. Cada línea abre su captura. Se descarga en CSV.
 */
export const TEXTOS_CAJA = {
  es: {
    titulo: 'Caja del Gerente',
    ayuda:
      'Solo vale lo que está en el sistema: lo que Divoox le envió con su captura y los retiros que pagó desde su panel con una captura que cuadra con el monto.',
    enviado: 'Enviado por Divoox',
    pagado: 'Pagado a conductores',
    revision: 'Pagos en revisión',
    noCoincide: 'No coinciden',
    enMano: 'Debe tener en la mano',
    alerta: (n: number, monto: string) =>
      `Tiene dinero de Divoox en la mano y ${n === 1 ? 'hay 1 retiro' : `hay ${n} retiros`} de su zona esperando más de 24 horas (${monto}).`,
    faltanCapturas: (n: number) =>
      n === 1
        ? 'A 1 envío le falta su captura. Súbela para que quede probado.'
        : `A ${n} envíos les falta su captura. Súbelas para que queden probados.`,
    envios: 'Lo que Divoox le envió',
    pagos: 'Lo que pagó a conductores',
    fecha: 'Fecha',
    monto: 'Monto',
    bolivares: 'Bolívares',
    tasa: 'Tasa',
    referencia: 'Referencia',
    captura: 'Captura',
    conductor: 'Conductor',
    debia: 'Debía transferir',
    dice: 'Dice la captura',
    estado: 'Estado',
    verCaptura: 'Ver captura',
    faltaCaptura: 'Falta captura',
    subirCaptura: 'Subir captura',
    subiendo: 'Subiendo…',
    devuelto: 'Devuelto a Divoox',
    compensado: 'De lo vendido',
    efectivo: 'Efectivo con código',
    efectivoAyuda: 'Lo confirmó el conductor con su código',
    valido: 'Válido',
    enRevision: 'En revisión',
    noCoincideEstado: 'No coincide',
    siCoincide: 'Sí coincide',
    noCoincideBoton: 'No coincide',
    sinEnvios: 'Divoox todavía no le ha enviado dinero.',
    sinPagos: 'Todavía no ha pagado retiros desde su panel.',
    descargar: 'Descargar (CSV)',
    guardado: 'Listo.',
  },
  en: {
    titulo: 'Manager cash',
    ayuda:
      'Only what is in the system counts: what Divoox sent them, with its screenshot, and the payouts they paid from their panel with a screenshot that matches the amount.',
    enviado: 'Sent by Divoox',
    pagado: 'Paid to drivers',
    revision: 'Payments under review',
    noCoincide: 'Don’t match',
    enMano: 'Should have on hand',
    alerta: (n: number, monto: string) =>
      `They hold Divoox money and ${n === 1 ? '1 payout' : `${n} payouts`} in their zone have waited over 24 hours (${monto}).`,
    faltanCapturas: (n: number) =>
      n === 1
        ? '1 transfer is missing its screenshot. Upload it so it’s on record.'
        : `${n} transfers are missing their screenshot. Upload them so they’re on record.`,
    envios: 'What Divoox sent them',
    pagos: 'What they paid to drivers',
    fecha: 'Date',
    monto: 'Amount',
    bolivares: 'Local currency',
    tasa: 'Rate',
    referencia: 'Reference',
    captura: 'Screenshot',
    conductor: 'Driver',
    debia: 'Should have sent',
    dice: 'Screenshot shows',
    estado: 'Status',
    verCaptura: 'View screenshot',
    faltaCaptura: 'Missing screenshot',
    subirCaptura: 'Upload screenshot',
    subiendo: 'Uploading…',
    devuelto: 'Returned to Divoox',
    compensado: 'From balance sold',
    efectivo: 'Cash with code',
    efectivoAyuda: 'Confirmed by the driver with their code',
    valido: 'Valid',
    enRevision: 'Under review',
    noCoincideEstado: 'Doesn’t match',
    siCoincide: 'It matches',
    noCoincideBoton: 'Doesn’t match',
    sinEnvios: 'Divoox hasn’t sent them any money yet.',
    sinPagos: 'They haven’t paid any payouts from their panel yet.',
    descargar: 'Download (CSV)',
    guardado: 'Done.',
  },
};

type Envio = {
  id: string;
  fecha: string;
  concepto: 'fondo' | 'devolucion_fondo' | 'compensacion';
  monto: number;
  bolivares: number | null;
  tasa: number | null;
  referencia: string;
  conCaptura: boolean;
  captura: string | null;
};
type Pago = {
  id: string;
  tipo: 'retiro' | 'efectivo';
  fecha: string;
  conductor: string;
  monto: number;
  moneda: string;
  esperado: number;
  monedaPago: 'VES' | 'USD';
  montoCaptura: number | null;
  referencia: string;
  estado: 'coincide' | 'revisar' | 'no_coincide';
  captura: string | null;
};
export type Caja = {
  totales: {
    enviado: number;
    pagadoValido: number;
    enRevision: number;
    noCoincide: number;
    enMano: number;
    enviosSinCaptura: number;
  };
  esperando: { retiros: number; monto: number };
  alerta: boolean;
  envios: Envio[];
  pagos: Pago[];
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const fecha = (iso: string, idioma: Idioma) =>
  new Date(`${iso.replace(' ', 'T')}Z`).toLocaleDateString(idioma === 'es' ? 'es' : 'en-US', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export function CajaGerente({ agenteId, idioma }: { agenteId: string; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_CAJA, idioma);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [subiendo, setSubiendo] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<Caja>('GET', `/datos/admin/agentes/${agenteId}/caja`)
      .then((c) => {
        if (vivo) setCaja(c);
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, [agenteId, vuelta]);
  const usd = (c: number) => formatearMonto(c, 'USD', idioma);
  const local = (c: number | null, moneda: 'VES' | 'USD') =>
    c == null ? '—' : formatearMonto(c, moneda, idioma);
  const listo = () => {
    setOk(t.guardado);
    setVuelta((n) => n + 1);
  };
  async function revisar(id: string, resultado: 'ok' | 'no_coincide') {
    setError('');
    try {
      await pedir('POST', `/datos/admin/retiros-pago-movil/${id}/revision`, { resultado });
      listo();
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function subir(libroId: string, archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setSubiendo(libroId);
    try {
      const { captura } = await api.subirArchivo<{ captura: string }>(
        archivo,
        `/datos/admin/agentes/${agenteId}/captura`,
      );
      await pedir('POST', `/datos/admin/agentes/${agenteId}/libro/${libroId}/captura`, {
        captura,
      });
      listo();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo('');
    }
  }
  const estadoPago = (e: Pago['estado']) =>
    e === 'coincide' ? t.valido : e === 'revisar' ? t.enRevision : t.noCoincideEstado;
  return (
    <section className="flex-tarjeta" data-testid="caja-gerente">
      <div className="fila-botones">
        <h3>{t.titulo}</h3>
        <a
          className="boton secundario"
          href={`/datos/admin/agentes/${agenteId}/caja?formato=csv`}
          download
          data-testid="caja-gerente-csv"
        >
          {t.descargar}
        </a>
      </div>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {caja ? (
        <>
          {caja.alerta ? (
            <p className="error-general" role="alert" data-testid="caja-gerente-alerta">
              {t.alerta(caja.esperando.retiros, usd(caja.esperando.monto))}
            </p>
          ) : null}
          {caja.totales.enviosSinCaptura ? (
            <p className="error-general" data-testid="caja-gerente-faltan">
              {t.faltanCapturas(caja.totales.enviosSinCaptura)}
            </p>
          ) : null}
          <div className="flex-kpis" data-testid="caja-gerente-totales">
            {(
              [
                [t.enviado, caja.totales.enviado, false],
                [t.pagado, caja.totales.pagadoValido, false],
                [t.revision, caja.totales.enRevision, caja.totales.enRevision > 0],
                ...(caja.totales.noCoincide
                  ? ([[t.noCoincide, caja.totales.noCoincide, true]] as const)
                  : []),
                [t.enMano, caja.totales.enMano, false],
              ] as const
            ).map(([etiqueta, valor, rojo]) => (
              <div key={etiqueta} className="flex-kpi">
                <span>{etiqueta}</span>
                <strong className={rojo ? 'peligro' : undefined}>{usd(valor)}</strong>
              </div>
            ))}
          </div>

          <h4>{t.envios}</h4>
          {caja.envios.length === 0 ? (
            <p className="pista">{t.sinEnvios}</p>
          ) : (
            <div className="tabla-ancha">
              <table className="tabla" aria-label={t.envios} data-testid="caja-gerente-envios">
                <thead>
                  <tr>
                    <th>{t.fecha}</th>
                    <th>{t.monto}</th>
                    <th>{t.bolivares}</th>
                    <th>{t.tasa}</th>
                    <th>{t.referencia}</th>
                    <th>{t.captura}</th>
                  </tr>
                </thead>
                <tbody>
                  {caja.envios.map((e) => (
                    <tr key={e.id}>
                      <td>{fecha(e.fecha, idioma)}</td>
                      <td>
                        {e.concepto === 'devolucion_fondo'
                          ? `${t.devuelto}: `
                          : e.concepto === 'compensacion'
                            ? `${t.compensado}: `
                            : ''}
                        {usd(Math.abs(e.monto))}
                      </td>
                      <td>{local(e.bolivares, 'VES')}</td>
                      <td>{e.tasa ?? '—'}</td>
                      <td>{e.referencia}</td>
                      <td>
                        {e.captura ? (
                          <a href={e.captura} target="_blank" rel="noreferrer">
                            {t.verCaptura}
                          </a>
                        ) : e.concepto === 'fondo' ? (
                          <span className="fila-botones">
                            <span className="peligro">{t.faltaCaptura}</span>
                            <label className="boton secundario">
                              {subiendo === e.id ? t.subiendo : t.subirCaptura}
                              <input
                                type="file"
                                hidden
                                accept="image/jpeg,image/png,image/webp"
                                disabled={Boolean(subiendo)}
                                data-testid={`caja-gerente-subir-${e.id}`}
                                onChange={(x) => {
                                  void subir(e.id, x.target.files?.[0]);
                                  x.target.value = '';
                                }}
                              />
                            </label>
                            <BotonCamara
                              idioma={idioma}
                              deshabilitado={Boolean(subiendo)}
                              alTomar={(archivo) => void subir(e.id, archivo)}
                              alFallar={setError}
                            />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4>{t.pagos}</h4>
          {caja.pagos.length === 0 ? (
            <p className="pista">{t.sinPagos}</p>
          ) : (
            <div className="tabla-ancha">
              <table className="tabla" aria-label={t.pagos} data-testid="caja-gerente-pagos">
                <thead>
                  <tr>
                    <th>{t.fecha}</th>
                    <th>{t.conductor}</th>
                    <th>{t.monto}</th>
                    <th>{t.debia}</th>
                    <th>{t.dice}</th>
                    <th>{t.estado}</th>
                    <th>{t.captura}</th>
                  </tr>
                </thead>
                <tbody>
                  {caja.pagos.map((p) => (
                    <tr key={p.id} data-testid={`caja-gerente-pago-${p.id}`}>
                      <td>{fecha(p.fecha, idioma)}</td>
                      <td>{p.conductor}</td>
                      <td>{formatearMonto(p.monto, p.moneda, idioma)}</td>
                      <td>{local(p.esperado, p.monedaPago)}</td>
                      <td>{local(p.montoCaptura, p.monedaPago)}</td>
                      <td className={p.estado === 'coincide' ? undefined : 'peligro'}>
                        {estadoPago(p.estado)}
                      </td>
                      <td>
                        <span className="fila-botones">
                          {p.captura ? (
                            <a href={p.captura} target="_blank" rel="noreferrer">
                              {t.verCaptura}
                            </a>
                          ) : (
                            <span className="pista" title={t.efectivoAyuda}>
                              {t.efectivo}
                            </span>
                          )}
                          {p.estado === 'revisar' ? (
                            <>
                              <button
                                type="button"
                                className="boton secundario"
                                onClick={() => void revisar(p.id, 'ok')}
                              >
                                {t.siCoincide}
                              </button>
                              <button
                                type="button"
                                className="boton secundario"
                                onClick={() => void revisar(p.id, 'no_coincide')}
                              >
                                {t.noCoincideBoton}
                              </button>
                            </>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}

/** C-CAJA-GERENTE: la alerta del equipo, arriba de «Saldo de Gerentes de Zona» y en el Resumen. */
export type AlertaCaja = {
  agenteId: string;
  gerente: string;
  zona: string;
  enMano: number;
  retiros: number;
  monto: number;
};
export const textoAlertaCaja = (idioma: Idioma, a: AlertaCaja) =>
  idioma === 'es'
    ? `${a.gerente} (${a.zona}) tiene ${formatearMonto(a.enMano, 'USD', idioma)} de Divoox en la mano y ${a.retiros === 1 ? '1 retiro espera' : `${a.retiros} retiros esperan`} más de 24 horas.`
    : `${a.gerente} (${a.zona}) holds ${formatearMonto(a.enMano, 'USD', idioma)} of Divoox money and ${a.retiros === 1 ? '1 payout has' : `${a.retiros} payouts have`} waited over 24 hours.`;

export function AlertasCaja({
  idioma,
  alAbrir,
}: {
  idioma: Idioma;
  alAbrir?: (agenteId: string) => void;
}) {
  const [alertas, setAlertas] = useState<AlertaCaja[]>([]);
  useEffect(() => {
    let vivo = true;
    pedir<{ alertas: AlertaCaja[] }>('GET', '/datos/admin/agentes/caja/alertas')
      .then((r) => {
        if (vivo) setAlertas(Array.isArray(r?.alertas) ? r.alertas : []);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  if (!alertas.length) return null;
  return (
    <div className="error-general" role="alert" data-testid="caja-alertas">
      {alertas.map((a) => (
        <p key={a.agenteId}>
          {textoAlertaCaja(idioma, a)}{' '}
          {alAbrir ? (
            <button type="button" className="enlace" onClick={() => alAbrir(a.agenteId)}>
              {idioma === 'es' ? 'Ver su caja' : 'See their cash'}
            </button>
          ) : null}
        </p>
      ))}
    </div>
  );
}
