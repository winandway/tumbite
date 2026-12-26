import { useEffect, useState } from 'react';
import { formatearMonto, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';
import { type Apagado, type Deudor, TablaApagados } from '../panel/CreditoConductores';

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
    apagados: 'Conductores con el crédito apagado',
    apagadosAyuda:
      'A estos conductores de tu zona Divoox hoy no les presta la comisión, y aquí dice por qué. Los avisos normales de un viaje no apagan el crédito.',
  },
  en: {
    error: 'Could not load outstanding balances. Reopen Payments.',
    titulo: 'Who owes Divoox',
    ayuda:
      'Divoox lends drivers the fee for their rides when their balance runs short. Their new earnings pay it first; they can also top up with you.',
    apagados: 'Drivers with credit turned off',
    apagadosAyuda:
      'Divoox is not lending the fee to these drivers in your zone today, and this says why. Routine ride notices don’t turn credit off.',
  },
};

export function Deudores({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<
    Pick<Deudor, 'conductorId' | 'nombre' | 'debe' | 'moneda'>[] | null
  >(null);
  // C-CREDITO-SOLO-GRAVES: a quién de su zona se le apagó el crédito y por qué.
  const [apagados, setApagados] = useState<Apagado[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ deudores: Deudor[]; apagados?: Apagado[] }>('GET', '/datos/agent/owed')
      .then((d) => {
        if (!vivo) return;
        setLista(d.deudores);
        setApagados(d.apagados ?? []);
      })
      .catch(() => {
        if (vivo) setError(t.error);
      });
    return () => {
      vivo = false;
    };
  }, [t.error]);
  if (!error && !lista?.length && !apagados.length) return null;
  return (
    <>
      {error || lista?.length ? (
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
      ) : null}
      {apagados.length ? (
        <section className="agente-flujo" data-testid="agente-credito-apagado">
          <h2>{t.apagados}</h2>
          <p className="pista">{t.apagadosAyuda}</p>
          <TablaApagados apagados={apagados} idioma={idioma} />
        </section>
      ) : null}
    </>
  );
}
