import { useEffect, useState } from 'react';
import { formatearMonto, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';
import { type Deudor } from '../panel/CreditoConductores';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): el Gerente de Zona ve qué conductores de SU zona le deben
 * a Divoox por comisiones y cuánto (Divoox se las presta hasta el límite de la ciudad). Solo lee.
 */
const T = {
  es: {
    error: 'No pudimos consultar los saldos pendientes. Vuelve a abrir Pagos.',
    titulo: 'Quién le debe a Divoox',
    ayuda:
      'Divoox les presta la comisión de sus carreras cuando su saldo no alcanza. Sus ganancias nuevas pagan primero la deuda; también pueden recargar contigo.',
  },
  en: {
    error: 'Could not load outstanding balances. Reopen Payments.',
    titulo: 'Who owes Divoox',
    ayuda:
      'Divoox lends drivers the fee for their rides when their balance runs short. Their new earnings pay it first; they can also top up with you.',
  },
};

export function Deudores({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<
    Pick<Deudor, 'conductorId' | 'nombre' | 'debe' | 'moneda'>[] | null
  >(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ deudores: Deudor[] }>('GET', '/datos/agent/owed')
      .then((d) => {
        if (vivo) setLista(d.deudores);
      })
      .catch(() => {
        if (vivo) setError(t.error);
      });
    return () => {
      vivo = false;
    };
  }, [t.error]);
  if (!error && !lista?.length) return null;
  return (
    <section className="agente-flujo" data-testid="agente-deudores">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="agente-aviso" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="gerente-personas">
        {lista?.map((d) => (
          <li key={d.conductorId}>
            <span>{d.nombre}</span>
            <strong>{formatearMonto(d.debe, d.moneda, idioma)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
