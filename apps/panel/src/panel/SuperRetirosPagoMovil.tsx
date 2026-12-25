import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { CambiosRetiro, type CambioRetiro } from '../CambiosRetiro';
import { MenuTresPuntos } from './MenuTresPuntos';
import { api, pedir } from './api';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — todos los países sin retiro por Stripe. El
 * equipo ve TODOS los retiros que pagan los Gerentes de Zona por pago móvil, con su estado y su
 * captura. Los que pasan de 72 horas sin pagar salen en rojo, arriba. Uno por pagar con datos
 * equivocados se anula (con motivo) desde los tres puntos: el dinero vuelve al conductor una vez.
 */
const T = {
  es: {
    titulo: 'Retiros por pago móvil',
    ayuda:
      'Lo que los conductores retiran a su pago móvil y les paga su Gerente de Zona. Los que pasan de 72 horas sin pagar salen en rojo.',
    porPagar: 'Por pagar',
    atrasados: 'Pasaron de 72 horas',
    todos: 'Todos',
    filtro: 'Mostrar',
    estados: { pendiente: 'Por pagar', pagado: 'Pagado', anulado: 'Anulado' },
    conductor: 'Conductor',
    deRevision: 'Revisión de tiendas: apartado, ningún Gerente lo paga',
    zona: 'Zona',
    monto: 'Monto',
    pagoMovil: 'Pago móvil',
    estado: 'Estado',
    gerente: 'Pagado por',
    pedido: 'Pedido',
    captura: 'Captura',
    verCaptura: 'Ver',
    ocultar: 'Ocultar',
    vacio: 'Todavía no hay retiros por pago móvil.',
    horas: (h: number) => `hace ${h} h`,
    opciones: 'Opciones del retiro',
    anular: 'Anular y devolver el dinero',
    motivo: 'Motivo (lo verá el equipo)',
    confirmar: 'Anular el retiro',
    cancelar: 'Cancelar',
    anulado: 'Retiro anulado. El dinero volvió al saldo del conductor.',
  },
  en: {
    titulo: 'Mobile payment payouts',
    ayuda:
      'What drivers withdraw to their mobile payment account and their Zone Manager pays. Payouts over 72 hours without payment show in red.',
    porPagar: 'To pay',
    atrasados: 'Over 72 hours',
    todos: 'All',
    filtro: 'Show',
    estados: { pendiente: 'To pay', pagado: 'Paid', anulado: 'Canceled' },
    conductor: 'Driver',
    deRevision: 'App store review: set aside, no Zone Manager pays it',
    zona: 'Zone',
    monto: 'Amount',
    pagoMovil: 'Mobile payment',
    estado: 'Status',
    gerente: 'Paid by',
    pedido: 'Requested',
    captura: 'Screenshot',
    verCaptura: 'See',
    ocultar: 'Hide',
    vacio: 'There are no mobile payment payouts yet.',
    horas: (h: number) => `${h} h ago`,
    opciones: 'Payout options',
    anular: 'Cancel and return the money',
    motivo: 'Reason (the team will see it)',
    confirmar: 'Cancel the payout',
    cancelar: 'Back',
    anulado: 'Payout canceled. The money went back to the driver’s balance.',
  },
};

type Retiro = {
  id: string;
  monto: number;
  moneda: string;
  bancoNombre: string;
  cedula: string;
  telefono: string;
  estado: 'pendiente' | 'pagado' | 'anulado';
  conCaptura: boolean;
  referencia: string;
  pagoMontoLocal: number | null;
  motivo: string;
  horas: number;
  atrasado: boolean;
  deRevision?: boolean;
  conductor: string;
  zona: string;
  gerente: string | null;
  /** C-RETIRO-CORREGIR-DATOS: solo lectura. */
  cambios?: CambioRetiro[];
};
type Datos = { horas: number; retiros: Retiro[]; porPagar: number; atrasados: number };

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function SuperRetirosPagoMovil({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [filtro, setFiltro] = useState<'' | 'pendiente' | 'pagado' | 'anulado'>('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [captura, setCaptura] = useState<{ id: string; imagen: string } | null>(null);
  const [anulando, setAnulando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', `/datos/admin/retiros-pago-movil${filtro ? `?estado=${filtro}` : ''}`)
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, [filtro]);
  async function verCaptura(id: string) {
    if (captura?.id === id) return setCaptura(null);
    try {
      setCaptura({
        id,
        imagen: await api.verFoto(`/datos/admin/retiros-pago-movil/${id}/captura`),
      });
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function anular(id: string) {
    setError('');
    try {
      setDatos(
        await pedir<Datos>('POST', `/datos/admin/retiros-pago-movil/${id}/anular`, { motivo }),
      );
      setAnulando(null);
      setMotivo('');
      setOk(t.anulado);
    } catch (x) {
      setError(mensaje(x));
    }
  }
  const dinero = (r: Retiro) => formatearMonto(r.monto, r.moneda, idioma);
  return (
    <div className="super" data-testid="super-retiros-pago-movil">
      <h2>{t.titulo}</h2>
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
      {datos ? (
        <div className="super-rpm-tarjetas">
          <div className="super-rpm-cifra">
            <span>{t.porPagar}</span>
            <strong>{datos.porPagar}</strong>
          </div>
          <div className={`super-rpm-cifra${datos.atrasados ? ' peligro' : ''}`}>
            <span>{t.atrasados}</span>
            <strong data-testid="rpm-atrasados">{datos.atrasados}</strong>
          </div>
        </div>
      ) : null}
      <div className="campo super-rpm-filtro">
        <label htmlFor="rpm-filtro">{t.filtro}</label>
        <select
          id="rpm-filtro"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as typeof filtro)}
        >
          <option value="">{t.todos}</option>
          <option value="pendiente">{t.estados.pendiente}</option>
          <option value="pagado">{t.estados.pagado}</option>
          <option value="anulado">{t.estados.anulado}</option>
        </select>
      </div>
      {datos && datos.retiros.length === 0 ? <p className="pista">{t.vacio}</p> : null}
      {datos?.retiros.length ? (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="rpm-tabla">
            <thead>
              <tr>
                <th>{t.conductor}</th>
                <th>{t.zona}</th>
                <th>{t.monto}</th>
                <th>{t.pagoMovil}</th>
                <th>{t.estado}</th>
                <th>{t.gerente}</th>
                <th>{t.captura}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.retiros.map((r) => (
                <tr
                  key={r.id}
                  className={r.atrasado ? 'super-rpm-atrasado' : undefined}
                  data-atrasado={r.atrasado ? 'si' : undefined}
                >
                  <td>
                    {r.conductor}
                    <br />
                    <small className="pista">{t.horas(r.horas)}</small>
                    {r.deRevision ? (
                      <>
                        <br />
                        <small className="pista" data-testid="rpm-de-revision">
                          {t.deRevision}
                        </small>
                      </>
                    ) : null}
                  </td>
                  <td>{r.zona}</td>
                  <td>
                    {dinero(r)}
                    {r.pagoMontoLocal ? (
                      <>
                        <br />
                        <small className="pista">
                          {formatearMonto(r.pagoMontoLocal, 'VES', idioma)}
                        </small>
                      </>
                    ) : null}
                  </td>
                  <td>
                    {r.bancoNombre}
                    <br />
                    <small className="pista">
                      {r.telefono} · {r.cedula}
                    </small>
                  </td>
                  <td className={r.atrasado ? 'peligro' : undefined}>
                    {t.estados[r.estado]}
                    {r.motivo ? (
                      <>
                        <br />
                        <small className="pista">{r.motivo}</small>
                      </>
                    ) : null}
                    <CambiosRetiro cambios={r.cambios} idioma={idioma} />
                  </td>
                  <td>
                    {r.gerente ?? ''}
                    {r.referencia ? (
                      <>
                        <br />
                        <small className="pista">{r.referencia}</small>
                      </>
                    ) : null}
                  </td>
                  <td>
                    {r.conCaptura ? (
                      <button
                        type="button"
                        className="enlace"
                        onClick={() => void verCaptura(r.id)}
                      >
                        {captura?.id === r.id ? t.ocultar : t.verCaptura}
                      </button>
                    ) : null}
                    {captura?.id === r.id ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        className="super-rpm-captura"
                        src={captura.imagen}
                        alt={t.captura}
                      />
                    ) : null}
                  </td>
                  <td>
                    {r.estado === 'pendiente' ? (
                      anulando === r.id ? (
                        <div className="super-rpm-anular">
                          <label htmlFor={`rpm-motivo-${r.id}`}>{t.motivo}</label>
                          <input
                            id={`rpm-motivo-${r.id}`}
                            value={motivo}
                            maxLength={200}
                            onChange={(e) => setMotivo(e.target.value)}
                          />
                          <button
                            type="button"
                            className="boton peligro"
                            disabled={motivo.trim().length < 5}
                            onClick={() => void anular(r.id)}
                          >
                            {t.confirmar}
                          </button>
                          <button
                            type="button"
                            className="enlace"
                            onClick={() => setAnulando(null)}
                          >
                            {t.cancelar}
                          </button>
                        </div>
                      ) : (
                        <MenuTresPuntos
                          etiqueta={t.opciones}
                          opciones={[
                            { texto: t.anular, peligro: true, alTocar: () => setAnulando(r.id) },
                          ]}
                        />
                      )
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
