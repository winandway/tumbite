import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { api, pedir } from './api';
import { BotonCamara } from './camara';
import {
  esClaveConstancia,
  reservadaParaConstancia,
  TEXTOS_CARGAR_SALDO,
} from './CargarSaldoGerente';
import { type DeudaZona, DeudaZonaGerente } from './DeudaZona';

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
    // C-SALDO-VENDER-SIN-CAPTURA: saldo digital para vender; no lleva captura.
    recargaDirecta: 'Recarga directa (saldo digital)',
    subirCaptura: 'Subir captura',
    subiendo: 'Subiendo…',
    devuelto: 'Devuelto a Divoox',
    compensado: 'De lo vendido',
    efectivo: 'Efectivo con código',
    efectivoAyuda: 'Lo confirmó el conductor con su código',
    valido: 'Válido',
    enRevision: 'En revisión',
    referenciaRepetida: 'Usó esta referencia en otro retiro',
    noCoincideEstado: 'No coincide',
    siCoincide: 'Sí coincide',
    noCoincideBoton: 'No coincide',
    sinEnvios: 'Divoox todavía no le ha enviado dinero.',
    sinPagos: 'Todavía no ha pagado retiros desde su panel.',
    descargar: 'Descargar (CSV)',
    guardado: 'Listo.',
    // C-GERENTE-DOS-CAJAS: dos cajas, cada una en su moneda.
    fondoBs: 'Fondo para pagar (Bs.)',
    fondoBsAyuda: 'Lo que Divoox le transfirió en bolívares para pagar a los conductores.',
    saldoVender: 'Saldo para vender (USD)',
    saldoVenderAyuda:
      'Los dólares que Divoox le cargó para vender saldo. Se venden a la tasa del día.',
    detalleBs: (cargado: string, pagado: string) => `Cargado ${cargado} · Pagado ${pagado}`,
    detalleRevision: (monto: string) => `En revisión ${monto}`,
    bajo: 'Fondo bajo',
    movimiento: 'Movimiento',
    dolares: 'Dólares',
    carga: 'Carga de Divoox',
    // C-FONDO-PROPIO-GERENTE: lo que puso el Gerente nunca se cuenta como envío de Divoox.
    fondoPropio: 'Fondo propio del Gerente, sin captura',
    propioConConstancia: 'Fondo propio del Gerente',
    verConstancia: 'Ver constancia',
    porQuePropio: 'Divoox no pagó: lo pone él, por contrato.',
    nota: (texto: string) => `Nota: ${texto}`,
    cargadoPor: (quien: string) => `Lo anotó ${quien}`,
    repartoBs: (divoox: string, propio: string) =>
      `De lo cargado: Divoox ${divoox} · Fondo propio del Gerente ${propio}`,
    alertaPropia: (n: number, monto: string) =>
      `Tiene fondo propio cargado y ${n === 1 ? 'hay 1 retiro' : `hay ${n} retiros`} de su zona esperando más de 24 horas (${monto}).`,
    devolucion: 'Devuelto a Divoox',
    pagoA: (quien: string) => `Pago a ${quien}`,
    efectivoA: (quien: string) => `Efectivo a ${quien}`,
    sinMovimientosBs: 'Todavía no tiene movimientos en bolívares.',
    historialVender: 'Cargas del saldo para vender',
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
    recargaDirecta: 'Direct top-up (digital balance)',
    subirCaptura: 'Upload screenshot',
    subiendo: 'Uploading…',
    devuelto: 'Returned to Divoox',
    compensado: 'From balance sold',
    efectivo: 'Cash with code',
    efectivoAyuda: 'Confirmed by the driver with their code',
    valido: 'Valid',
    enRevision: 'Under review',
    referenciaRepetida: 'Used this reference on another withdrawal',
    noCoincideEstado: 'Doesn’t match',
    siCoincide: 'It matches',
    noCoincideBoton: 'Doesn’t match',
    sinEnvios: 'Divoox hasn’t sent them any money yet.',
    sinPagos: 'They haven’t paid any payouts from their panel yet.',
    descargar: 'Download (CSV)',
    guardado: 'Done.',
    fondoBs: 'Fund to pay drivers (local currency)',
    fondoBsAyuda: 'What Divoox sent them in local currency to pay drivers.',
    saldoVender: 'Balance to sell (USD)',
    saldoVenderAyuda: 'The dollars Divoox loaded for them to sell balance, at today’s rate.',
    detalleBs: (cargado: string, pagado: string) => `Loaded ${cargado} · Paid ${pagado}`,
    detalleRevision: (monto: string) => `Under review ${monto}`,
    bajo: 'Running low',
    movimiento: 'Entry',
    dolares: 'Dollars',
    carga: 'Load from Divoox',
    fondoPropio: 'Manager’s own fund, no screenshot',
    propioConConstancia: 'Manager’s own fund',
    verConstancia: 'View internal record',
    porQuePropio: 'Divoox didn’t pay: they provide it, by contract.',
    nota: (texto: string) => `Note: ${texto}`,
    cargadoPor: (quien: string) => `Recorded by ${quien}`,
    repartoBs: (divoox: string, propio: string) =>
      `Loaded by: Divoox ${divoox} · Manager’s own fund ${propio}`,
    alertaPropia: (n: number, monto: string) =>
      `They have their own fund loaded and ${n === 1 ? '1 payout' : `${n} payouts`} in their zone have waited over 24 hours (${monto}).`,
    devolucion: 'Returned to Divoox',
    pagoA: (quien: string) => `Paid to ${quien}`,
    efectivoA: (quien: string) => `Cash to ${quien}`,
    sinMovimientosBs: 'No local-currency entries yet.',
    historialVender: 'Loads of the balance to sell',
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
  /** C-SALDO-VENDER-SIN-CAPTURA: recarga directa de saldo digital (no lleva captura). */
  recargaDirecta?: boolean;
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
  /** C-REFERENCIA-UNICA-RETIRO: en revisión porque ese Gerente ya había usado esa referencia. */
  referenciaRepetida?: boolean;
  captura: string | null;
};
export type Caja = {
  totales: {
    enviado: number;
    pagadoValido: number;
    /** C-CAJA-EN-MANO-UNA-CAJA: lo pagado en dólares (lo único que baja «en mano»). */
    pagadoValidoUsd?: number;
    /** Lo pagado desde el fondo en bolívares, en su equivalente en dólares. */
    pagadoValidoDesdeFondoBs?: number;
    enRevision: number;
    noCoincide: number;
    enMano: number;
    enviosSinCaptura: number;
  };
  esperando: { retiros: number; monto: number };
  alerta: boolean;
  envios: Envio[];
  pagos: Pago[];
  /** C-GERENTE-DOS-CAJAS */
  fondoBs?: FondoBs;
  saldoVender?: { disponible: number; moneda: 'USD' };
  /** C-CAJA-SIN-NEGATIVO */
  deuda?: DeudaZona;
};
export type MovimientoBs = {
  id: string;
  fecha: string;
  tipo: 'carga' | 'devolucion' | 'pago_retiro' | 'pago_efectivo';
  bs: number;
  usd: number | null;
  tasa: number | null;
  conductor: string | null;
  referencia: string;
  estado: 'coincide' | 'revisar' | 'no_coincide';
  /** C-FONDO-PROPIO-GERENTE: la puso el Gerente de su cuenta. */
  propio?: boolean;
  constancia?: string;
  autor?: string | null;
  motivo?: string;
};
export type FondoBs = {
  cargado: number;
  /** C-FONDO-PROPIO-GERENTE: de lo cargado, lo que puso el Gerente; y de lo que queda, lo de Divoox. */
  cargadoPropio?: number;
  deDivoox?: number;
  pagado: number;
  enRevision: number;
  disponible: number;
  bajo: boolean;
  umbral?: number | null;
  umbralEnBs?: boolean;
  movimientos: MovimientoBs[];
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
function constanciaPrivada(m: MovimientoBs, agenteId: string) {
  if (!m.propio || m.tipo !== 'carga' || typeof m.constancia !== 'string') return false;
  const prefijo = `/datos/admin/agentes/${encodeURIComponent(agenteId)}/captura/`;
  return m.constancia.startsWith(prefijo) && esClaveConstancia(m.constancia.slice(prefijo.length));
}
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
  const bs = (c: number) => formatearMonto(c, 'VES', idioma);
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
      if (reservadaParaConstancia(captura))
        throw new ErrorApi(enIdioma(TEXTOS_CARGAR_SALDO, idioma).constanciaNoEsPago, 422);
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
              {(caja.fondoBs?.cargadoPropio && caja.fondoBs.deDivoox === 0
                ? t.alertaPropia
                : t.alerta)(caja.esperando.retiros, usd(caja.esperando.monto))}
            </p>
          ) : null}
          {caja.totales.enviosSinCaptura ? (
            <p className="error-general" data-testid="caja-gerente-faltan">
              {t.faltanCapturas(caja.totales.enviosSinCaptura)}
            </p>
          ) : null}
          <div className="caja-dos" data-testid="caja-gerente-dos-cajas">
            {caja.fondoBs ? (
              <div
                className={`caja-dos-tarjeta${caja.fondoBs.bajo ? ' bajo' : ''}`}
                data-testid="caja-gerente-fondo-bs"
              >
                <span>{t.fondoBs}</span>
                <strong>{bs(caja.fondoBs.disponible)}</strong>
                <small>{t.detalleBs(bs(caja.fondoBs.cargado), bs(caja.fondoBs.pagado))}</small>
                {caja.fondoBs.cargadoPropio ? (
                  <small data-testid="caja-gerente-reparto-bs">
                    {t.repartoBs(
                      bs(caja.fondoBs.cargado - caja.fondoBs.cargadoPropio),
                      bs(caja.fondoBs.cargadoPropio),
                    )}
                  </small>
                ) : null}
                {caja.fondoBs.enRevision ? (
                  <small className="peligro">
                    {t.detalleRevision(bs(caja.fondoBs.enRevision))}
                  </small>
                ) : null}
                {caja.fondoBs.bajo ? <small className="peligro">{t.bajo}</small> : null}
              </div>
            ) : null}
            <div className="caja-dos-tarjeta" data-testid="caja-gerente-saldo-vender">
              <span>{t.saldoVender}</span>
              <strong>{usd(caja.saldoVender?.disponible ?? 0)}</strong>
              <small>{t.saldoVenderAyuda}</small>
            </div>
          </div>

          {caja.deuda && caja.fondoBs ? (
            <DeudaZonaGerente
              agenteId={agenteId}
              deuda={caja.deuda}
              umbral={caja.fondoBs.umbral ?? null}
              umbralEnBs={Boolean(caja.fondoBs.umbralEnBs)}
              idioma={idioma}
              alGuardar={() => setVuelta((n) => n + 1)}
            />
          ) : null}

          {caja.fondoBs ? (
            <>
              <h4>{t.fondoBs}</h4>
              {/* Con fondo propio, la tarjeta de arriba ya dice cuánto puso cada uno. */}
              {caja.fondoBs.cargadoPropio ? null : <p className="pista">{t.fondoBsAyuda}</p>}
              {caja.fondoBs.movimientos.length === 0 ? (
                <p className="pista">{t.sinMovimientosBs}</p>
              ) : (
                <div className="tabla-ancha">
                  <table
                    className="tabla"
                    aria-label={t.fondoBs}
                    data-testid="caja-gerente-historial-bs"
                  >
                    <thead>
                      <tr>
                        <th>{t.fecha}</th>
                        <th>{t.movimiento}</th>
                        <th>{t.bolivares}</th>
                        <th>{t.dolares}</th>
                        <th>{t.tasa}</th>
                        <th>{t.estado}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {caja.fondoBs.movimientos.map((m) => (
                        <tr key={`${m.tipo}-${m.id}`}>
                          <td>{fecha(m.fecha, idioma)}</td>
                          <td>
                            {m.tipo === 'carga'
                              ? m.propio
                                ? m.constancia
                                  ? t.propioConConstancia
                                  : t.fondoPropio
                                : t.carga
                              : m.tipo === 'devolucion'
                                ? t.devolucion
                                : m.tipo === 'pago_efectivo'
                                  ? t.efectivoA(m.conductor ?? '')
                                  : t.pagoA(m.conductor ?? '')}
                            {m.referencia && !m.propio ? ` · ${m.referencia}` : ''}
                            {m.propio ? (
                              <>
                                <br />
                                <small className="pista">{t.porQuePropio}</small>
                                {constanciaPrivada(m, agenteId) ? (
                                  <>
                                    <br />
                                    <a
                                      href={m.constancia}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {t.verConstancia}
                                    </a>
                                  </>
                                ) : null}
                                {m.motivo ? (
                                  <>
                                    <br />
                                    <small className="pista">{t.nota(m.motivo)}</small>
                                  </>
                                ) : null}
                              </>
                            ) : null}
                            {m.autor ? (
                              <>
                                <br />
                                <small className="pista">{t.cargadoPor(m.autor)}</small>
                              </>
                            ) : null}
                          </td>
                          <td className={m.bs < 0 ? 'peligro' : undefined}>
                            {`${m.bs < 0 ? '−' : '+'}${bs(Math.abs(m.bs))}`}
                          </td>
                          <td>{m.usd == null ? '—' : usd(m.usd)}</td>
                          <td>{m.tasa ?? '—'}</td>
                          <td className={m.estado === 'coincide' ? undefined : 'peligro'}>
                            {estadoPago(m.estado)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}

          <h4>{caja.fondoBs ? t.historialVender : t.envios}</h4>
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
                        ) : e.recargaDirecta ? (
                          <span className="pista">{t.recargaDirecta}</span>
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
                        {p.estado === 'revisar' && p.referenciaRepetida ? (
                          <small className="pista" data-testid="caja-gerente-referencia-repetida">
                            {' '}
                            · {t.referenciaRepetida}
                            {p.referencia ? ` (${p.referencia})` : ''}
                          </small>
                        ) : null}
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
  /** C-GERENTE-DOS-CAJAS: en bolívares si tiene fondo para pagar en bolívares. */
  moneda?: 'VES' | 'USD';
  /** C-FONDO-PROPIO-GERENTE: lo que tiene lo puso él; no es dinero de Divoox. */
  propio?: boolean;
  retiros: number;
  monto: number;
};
export const textoAlertaCaja = (idioma: Idioma, a: AlertaCaja) =>
  idioma === 'es'
    ? `${a.gerente} (${a.zona}) tiene ${formatearMonto(a.enMano, a.moneda ?? 'USD', idioma)} ${a.propio ? 'de fondo propio cargado' : 'de Divoox en la mano'} y ${a.retiros === 1 ? '1 retiro espera' : `${a.retiros} retiros esperan`} más de 24 horas.`
    : `${a.gerente} (${a.zona}) holds ${formatearMonto(a.enMano, a.moneda ?? 'USD', idioma)} ${a.propio ? 'of their own loaded fund' : 'of Divoox money'} and ${a.retiros === 1 ? '1 payout has' : `${a.retiros} payouts have`} waited over 24 hours.`;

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
