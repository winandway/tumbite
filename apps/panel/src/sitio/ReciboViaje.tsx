import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  type ReciboViaje as Recibo,
  reciboParaMostrar,
} from '@tumbite/compartido';
import { api } from '../panel/api';
import { Enlace } from '../Enlace';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países. El «Recibo de viaje» por
 * su enlace secreto: lo abre el pasajero desde el código QR del conductor, desde el botón del correo
 * o desde «Compartir». Sin cuenta y sin indexar. Lo que se lee sale de `reciboParaMostrar`, la misma
 * pieza del PDF y del correo (C-RECIBO-UNA-SOLA-PIEZA). No es una factura fiscal: lo dice al pie.
 */
const T = {
  es: {
    cargando: 'Cargando el recibo…',
    noExiste: 'Este recibo no existe o su enlace ya venció.',
    sinCargar: 'No pudimos cargar el recibo. Revisa tu conexión e inténtalo de nuevo.',
    reintentar: 'Intentar de nuevo',
    recogida: 'Recogida',
    destino: 'Destino',
    viaje: 'Viaje',
    pdf: 'Descargar PDF',
    imprimir: 'Imprimir',
    volver: '← Ir a Divoox',
  },
  en: {
    cargando: 'Loading the receipt…',
    noExiste: 'This receipt doesn’t exist or its link has expired.',
    sinCargar: 'We couldn’t load the receipt. Check your connection and try again.',
    reintentar: 'Try again',
    recogida: 'Pickup',
    destino: 'Drop-off',
    viaje: 'Ride',
    pdf: 'Download PDF',
    imprimir: 'Print',
    volver: '← Go to Divoox',
  },
};

export function ReciboViaje({ codigo, idioma }: { codigo: string; idioma: Idioma }) {
  const i = idioma === 'en' ? 'en' : 'es';
  const t = i === 'en' ? T.en : T.es;
  const [r, setR] = useState<Recibo | null>(null);
  // «vencido»: el enlace no existe (no hay nada que reintentar). «caido»: falló la carga; se ofrece
  // intentar otra vez y nunca se muestra el texto crudo del error.
  const [falla, setFalla] = useState<'' | 'vencido' | 'caido'>('');
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    // Sin indexar, y C-ENLACE-SECRETO-NO-SALE: desde esta página no viaja referente (el servidor ya
    // lo manda en su cabecera; esto cubre una copia vieja de la página guardada en el navegador).
    const metas = [
      ['robots', 'noindex, nofollow'],
      ['referrer', 'no-referrer'],
    ].map(([nombre, contenido]) => {
      const meta = document.createElement('meta');
      meta.name = nombre ?? '';
      meta.content = contenido ?? '';
      document.head.appendChild(meta);
      return meta;
    });
    return () => metas.forEach((meta) => meta.remove());
  }, []);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ recibo: Recibo }>('GET', `/datos/recibos/${codigo}`)
      .then((x) => {
        if (vivo) setR(x.recibo);
      })
      .catch((x: unknown) => {
        if (vivo) setFalla(x instanceof ErrorApi && x.estado === 404 ? 'vencido' : 'caido');
      });
    return () => {
      vivo = false;
    };
  }, [codigo, intento]);

  if (!r)
    return (
      <main className="ticket">
        <p role={falla ? 'alert' : 'status'}>
          {falla === 'vencido' ? t.noExiste : falla === 'caido' ? t.sinCargar : t.cargando}
        </p>
        {falla === 'caido' ? (
          <button
            type="button"
            className="boton"
            onClick={() => {
              setFalla('');
              setIntento((n) => n + 1);
            }}
          >
            {t.reintentar}
          </button>
        ) : null}
        <Enlace a="/" className="docs-volver">
          {t.volver}
        </Enlace>
      </main>
    );
  const m = reciboParaMostrar(r, i);
  return (
    <main className="ticket recibo-viaje">
      <article className="recibo-tarjeta" data-testid="recibo-viaje">
        <header className="recibo-cabeza">
          <img src="/marca/divoox-logo.svg" alt="Divoox" width={132} height={32} />
          <div>
            <h1>{m.titulo}</h1>
            <p>
              {t.viaje} {m.numero}
            </p>
          </div>
        </header>
        <p className="recibo-fecha">
          {m.fecha} · {m.servicio}
        </p>
        <dl className="recibo-ruta">
          <dt>{t.recogida}</dt>
          <dd>{m.origen}</dd>
          <dt>{t.destino}</dt>
          <dd>{m.destino}</dd>
        </dl>
        <table className="recibo-lineas">
          <tbody>
            {m.lineas.map((l) => (
              <tr key={`${l.tipo}-${l.etiqueta}`} className={`recibo-${l.tipo}`}>
                <th scope="row">{l.etiqueta}</th>
                <td>{l.valor}</td>
              </tr>
            ))}
            {m.enMano ? (
              <tr className="recibo-pieza">
                <th scope="row">
                  {m.enMano.etiqueta}
                  <small>{m.enMano.tasa}</small>
                </th>
                <td>{m.enMano.valor}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <table className="recibo-datos">
          <tbody>
            {m.datos.map((d) => (
              <tr key={d.etiqueta}>
                <th scope="row">{d.etiqueta}</th>
                <td>{d.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <footer className="recibo-pie">
          <strong>{m.gracias}</strong>
          <span>{m.leyenda}</span>
        </footer>
      </article>
      <div className="recibo-botones recibo-no-imprimir">
        <a className="boton" href={`/datos/recibos/${codigo}/pdf?idioma=${i}`}>
          {t.pdf}
        </a>
        <button type="button" className="boton secundario" onClick={() => window.print()}>
          {t.imprimir}
        </button>
      </div>
    </main>
  );
}
