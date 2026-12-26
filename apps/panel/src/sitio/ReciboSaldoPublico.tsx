import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  enIdioma,
  etiquetaMotivoRecibo,
  formatearMonto,
} from '@tumbite/compartido';
import { api } from '../panel/api';

/**
 * C-FIADO-RECIBO — todos los países. El recibo de una carga de saldo o de un pago de fiado, abierto
 * con su enlace secreto (/balance-receipt/<llave>). Solo dice lo mínimo: nombre de pila, monto, motivo,
 * fecha, número y si sigue vigente. No se indexa: el servidor manda «noindex» y la página también.
 */
const T = {
  es: {
    titulo: 'Recibo de saldo',
    para: 'Para',
    motivo: 'Motivo',
    fecha: 'Fecha',
    monto: 'Monto',
    anulado: 'Este recibo fue anulado.',
    pdf: 'Descargar PDF',
    noExiste: 'Este enlace no existe.',
    sinRed: 'No pudimos abrir el recibo. Revisa tu conexión y vuelve a intentarlo.',
    reintentar: 'Volver a intentar',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Balance receipt',
    para: 'For',
    motivo: 'Reason',
    fecha: 'Date',
    monto: 'Amount',
    anulado: 'This receipt was voided.',
    pdf: 'Download PDF',
    noExiste: 'This link does not exist.',
    sinRed: 'We couldn’t open the receipt. Check your connection and try again.',
    reintentar: 'Try again',
    cargando: 'Loading…',
  },
};

type Recibo = {
  numero: string;
  nombre: string;
  monto: number;
  moneda: string;
  motivo: string;
  fecha: string;
  estado: 'vigente' | 'anulado';
};

const esDeuda = (motivo: string) =>
  motivo === 'fiado' || motivo === 'paso_a_fiado' || motivo === 'anulacion_pago';

export function ReciboSaldoPublico({ llave, idioma }: { llave: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const i = idioma === 'en' ? 'en' : 'es';
  const [r, setR] = useState<Recibo | null>(null);
  const [falla, setFalla] = useState('');
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    // Ningún buscador debe guardar un recibo.
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ recibo: Recibo }>('GET', `/datos/publico/recibo-saldo/${llave}`)
      .then((d) => vivo && setR(d.recibo))
      .catch(
        (x: unknown) =>
          // Nunca el error en crudo: o el enlace no existe, o falló la red y se puede reintentar.
          vivo && setFalla(x instanceof ErrorApi && x.estado === 404 ? t.noExiste : t.sinRed),
      );
    return () => {
      vivo = false;
    };
  }, [llave, t.noExiste, t.sinRed, vuelta]);
  if (!r)
    return (
      <main className="recibo-publico" data-testid="recibo-publico">
        <p className={falla ? 'error-general' : 'pista'} role={falla ? 'alert' : undefined}>
          {falla || t.cargando}
        </p>
        {falla === t.sinRed ? (
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              setFalla('');
              setVuelta((n) => n + 1);
            }}
          >
            {t.reintentar}
          </button>
        ) : null}
      </main>
    );
  return (
    <main className="recibo-publico" data-testid="recibo-publico">
      <img className="recibo-publico-logo" src="/marca/divoox-logo.svg" alt="Divoox" />
      <h1>{t.titulo}</h1>
      <p className="pista">{r.numero}</p>
      <p className={`recibo-publico-monto ${esDeuda(r.motivo) ? 'deuda' : 'entra'}`}>
        <small>{t.monto}</small>
        {formatearMonto(r.monto, r.moneda, i)}
      </p>
      <dl className="recibo-saldo-datos">
        <dt>{t.para}</dt>
        <dd>{r.nombre}</dd>
        <dt>{t.motivo}</dt>
        <dd>{etiquetaMotivoRecibo(r.motivo, i)}</dd>
        <dt>{t.fecha}</dt>
        <dd>
          <time dateTime={`${r.fecha.replace(' ', 'T')}Z`}>
            {new Date(`${r.fecha.replace(' ', 'T')}Z`).toLocaleString(
              i === 'es' ? 'es-US' : 'en-US',
              {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              },
            )}
          </time>
        </dd>
      </dl>
      {r.estado === 'anulado' ? (
        <p className="error-general" role="status">
          {t.anulado}
        </p>
      ) : null}
      <p>
        <a
          className="boton secundario"
          href={`/datos/publico/recibo-saldo/${llave}/pdf?idioma=${i}`}
          target="_blank"
          rel="noreferrer"
        >
          {t.pdf}
        </a>
      </p>
    </main>
  );
}
