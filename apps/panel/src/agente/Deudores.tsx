import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';
import { type Deudor, TablaDeudores } from '../panel/CreditoConductores';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): el Gerente de Zona ve qué conductores de SU zona le deben
 * a Divoox por comisiones y cuánto (Divoox se las presta hasta el límite de la ciudad). Solo lee.
 */
const T = {
  es: {
    titulo: 'Quién le debe a Divoox',
    ayuda:
      'Divoox les presta la comisión de sus carreras cuando su saldo no alcanza. Sus ganancias nuevas pagan primero la deuda; también pueden recargar contigo.',
  },
  en: {
    titulo: 'Who owes Divoox',
    ayuda:
      'Divoox lends drivers the fee for their rides when their balance runs short. Their new earnings pay it first; they can also top up with you.',
  },
};

export function Deudores({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Deudor[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ deudores: Deudor[] }>('GET', '/datos/agent/owed')
      .then((d) => {
        if (vivo) setLista(d.deudores);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, []);
  return (
    <section className="agente-flujo" data-testid="agente-deudores">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="agente-aviso" role="alert">
          {error}
        </p>
      ) : null}
      {lista ? <TablaDeudores deudores={lista} idioma={idioma} /> : null}
    </section>
  );
}
