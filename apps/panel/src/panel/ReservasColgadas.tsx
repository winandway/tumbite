import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-RESERVA-VIAJE-DEVUELTA (16 dic 2026): las comisiones de viajes que quedaron apartadas ANTES del
 * arreglo (el reloj solo repara las nuevas). Cada una se devuelve a su conductor con un botón, una
 * por una, revisando primero el monto y el nombre. Solo la ve quien tiene alcance total; si no hay
 * ninguna, no aparece nada.
 */
const T = {
  es: {
    titulo: 'Comisiones apartadas de viajes que no se hicieron',
    ayuda:
      'Son comisiones que quedaron apartadas del saldo de un conductor aunque el viaje se canceló o lo tomó otro. Desde el 16 de diciembre vuelven solas; estas son de antes y se devuelven una por una.',
    devolver: 'Devolver',
    confirmarTexto: (m: string, n: string) =>
      `Vas a devolver ${m} al saldo de ${n}. Queda en el libro y en la auditoría con tu nombre.`,
    confirmar: 'Confirmar la devolución',
    volver: 'Volver',
    hecho: (m: string, n: string) => `Listo: ${m} volvieron al saldo de ${n}.`,
  },
  en: {
    titulo: 'Commissions held for trips that did not happen',
    ayuda:
      'These commissions stayed held from a driver’s balance even though the trip was canceled or taken by someone else. Since December 16 they come back on their own; these are older and are returned one by one.',
    devolver: 'Return',
    confirmarTexto: (m: string, n: string) =>
      `You are about to return ${m} to ${n}’s balance. It is recorded in the ledger and the audit log under your name.`,
    confirmar: 'Confirm the return',
    volver: 'Back',
    hecho: (m: string, n: string) => `Done: ${m} went back to ${n}’s balance.`,
  },
};

type Reserva = {
  operacionId: string;
  conductorId: string;
  monto: number;
  nombre: string;
  moneda: string;
};

export function ReservasColgadas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Reserva[]>([]);
  const [vuelta, setVuelta] = useState(0);
  const [revisando, setRevisando] = useState<Reserva | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ reservas: Reserva[] }>('GET', '/datos/admin/reservas-colgadas')
      .then((d) => {
        if (vivo) setLista(Array.isArray(d.reservas) ? d.reservas : []);
      })
      // Sin alcance total no se muestra: no es un error de la pantalla.
      .catch(() => {
        if (vivo) setLista([]);
      });
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  if (!lista.length && !ok) return null;
  const dinero = (r: Reserva) => formatearMonto(r.monto, r.moneda, idioma);
  async function confirmar(r: Reserva) {
    setError('');
    setEnviando(true);
    try {
      await pedir('POST', '/datos/admin/reservas-colgadas/devolver', {
        operacionId: r.operacionId,
        conductorId: r.conductorId,
      });
      setOk(t.hecho(dinero(r), r.nombre));
      setRevisando(null);
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="reservas-colgadas">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {revisando ? (
        <div>
          <p>{t.confirmarTexto(dinero(revisando), revisando.nombre)}</p>
          <button
            type="button"
            className="boton"
            disabled={enviando}
            onClick={() => void confirmar(revisando)}
          >
            {t.confirmar}
          </button>{' '}
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => setRevisando(null)}
          >
            {t.volver}
          </button>
        </div>
      ) : (
        <ul>
          {lista.map((r) => (
            <li key={`${r.operacionId}:${r.conductorId}`}>
              {r.nombre} · <span className="texto-exito">{dinero(r)}</span>{' '}
              <button type="button" className="boton" onClick={() => setRevisando(r)}>
                {t.devolver}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
