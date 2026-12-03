import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, montoATexto } from '@tumbite/compartido';
import { api } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026) — todos los países. El tablero de cancelaciones
 * de viajes: cuántas hubo, cuánto se acreditó a los conductores (en su saldo para trabajar), cuánto se
 * cobró de las deudas de los clientes y quiénes tienen más strikes; y las reglas: el aviso de strikes,
 * el borrón tras N viajes y la suspensión (apagada hasta encenderla aquí).
 */
type Reglas = {
  strikesParaAviso: number;
  borrarTrasViajes: number;
  suspension: { activa: boolean; strikes: number; dias: 7 | 15 };
};
type Tablero = {
  dias: number;
  reglas: Reglas;
  porMoneda: {
    moneda: string;
    cuantas: number;
    cancelaciones: number;
    noSePresento: number;
    acreditado: number;
    cobrado: number;
    pendiente: number;
  }[];
  masStrikes: { id: string; nombre: string; strikes: number; debe: number; moneda: string }[];
};

const T = {
  es: {
    titulo: 'Cancelaciones de viajes',
    detalle:
      'Últimos 30 días. El conductor recibe cada cargo al instante en su saldo para trabajar; el cliente lo paga de su saldo, al recargar o en su próximo viaje.',
    cuantas: 'Cancelaciones con cargo',
    noShow: '«No se presentó»',
    acreditado: 'Acreditado a conductores',
    cobrado: 'Cobrado a clientes',
    pendiente: 'Por cobrar a clientes',
    masStrikes: 'Clientes con más strikes',
    nadie: 'Nadie tiene strikes en este período.',
    debe: 'debe',
    reglas: 'Reglas',
    aviso: 'Strikes para pedirle con amabilidad que pague',
    borrar: 'Los strikes se borran tras estos viajes completados',
    suspension: 'Suspender por strikes',
    suspStrikes: 'Strikes para suspender',
    suspDias: 'Días de suspensión',
    guardar: 'Guardar reglas',
    guardado: 'Reglas guardadas.',
    error: 'No se pudo hacer. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Ride cancellations',
    detalle:
      'Last 30 days. The driver gets each fee right away in their balance to work with; the rider pays it from their balance, when they top up, or on their next ride.',
    cuantas: 'Cancellations with a fee',
    noShow: 'No-shows',
    acreditado: 'Credited to drivers',
    cobrado: 'Collected from riders',
    pendiente: 'To collect from riders',
    masStrikes: 'Riders with the most strikes',
    nadie: 'No one has strikes in this period.',
    debe: 'owes',
    reglas: 'Rules',
    aviso: 'Strikes before kindly asking them to pay',
    borrar: 'Strikes are cleared after this many completed rides',
    suspension: 'Suspend for strikes',
    suspStrikes: 'Strikes to suspend',
    suspDias: 'Suspension days',
    guardar: 'Save rules',
    guardado: 'Rules saved.',
    error: 'That did not work. Try again.',
  },
};

export function TableroCancelaciones({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puedeConfigurar = usePermisos().puedeVer('viajes.configurar');
  const [d, setD] = useState<Tablero | null>(null);
  const [reglas, setReglas] = useState<Reglas | null>(null);
  const [aviso, setAviso] = useState('');
  const cargar = useCallback(
    () =>
      api
        .pedir<Tablero>('GET', '/datos/admin/cancelaciones-viaje')
        .then((r) => {
          setD(r);
          setReglas(r.reglas);
        })
        .catch(() => setAviso(t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar() {
    if (!reglas) return;
    setAviso('');
    try {
      await api.pedir('PUT', '/datos/admin/cancelaciones-viaje/reglas', reglas);
      setAviso(t.guardado);
    } catch (x) {
      setAviso(x instanceof ErrorApi ? x.message : t.error);
    }
  }

  if (!d || !reglas) return aviso ? <p role="alert">{aviso}</p> : null;
  const m = (n: number, moneda: string) => montoATexto(n, moneda);
  const numero = (v: string, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(Number(v) || min)));
  return (
    <section className="tarjeta-form" id="cancelaciones" data-testid="tablero-cancelaciones">
      <h2>{t.titulo}</h2>
      <p className="pd-detalle">{t.detalle}</p>
      {d.porMoneda.map((x) => (
        <ul key={x.moneda} className="tabulador-lista" data-testid={`cancelaciones-${x.moneda}`}>
          <li>
            {t.cuantas}: <b>{x.cancelaciones}</b> · {t.noShow}: <b>{x.noSePresento}</b>
          </li>
          <li>
            {t.acreditado}: <b>{m(x.acreditado, x.moneda)}</b>
          </li>
          <li>
            {t.cobrado}: <b>{m(x.cobrado, x.moneda)}</b> · {t.pendiente}:{' '}
            <b>{m(x.pendiente, x.moneda)}</b>
          </li>
        </ul>
      ))}
      <h3>{t.masStrikes}</h3>
      {d.masStrikes.length ? (
        <ul className="tabulador-lista" data-testid="cancelaciones-strikes">
          {d.masStrikes.map((c) => (
            <li key={c.id}>
              <b>{c.nombre}</b> · {c.strikes} strikes
              {c.debe > 0 ? ` · ${t.debe} ${m(c.debe, c.moneda)}` : ''}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.nadie}</p>
      )}
      <h3>{t.reglas}</h3>
      <label>
        {t.aviso}
        <input
          type="number"
          min={1}
          max={20}
          value={reglas.strikesParaAviso}
          disabled={!puedeConfigurar}
          onChange={(e) =>
            setReglas({ ...reglas, strikesParaAviso: numero(e.target.value, 1, 20) })
          }
        />
      </label>
      <label>
        {t.borrar}
        <input
          type="number"
          min={1}
          max={100}
          value={reglas.borrarTrasViajes}
          disabled={!puedeConfigurar}
          onChange={(e) =>
            setReglas({ ...reglas, borrarTrasViajes: numero(e.target.value, 1, 100) })
          }
        />
      </label>
      <label className="casilla-fila">
        <input
          type="checkbox"
          checked={reglas.suspension.activa}
          disabled={!puedeConfigurar}
          onChange={(e) =>
            setReglas({ ...reglas, suspension: { ...reglas.suspension, activa: e.target.checked } })
          }
          data-testid="cancelaciones-suspension"
        />
        {t.suspension}
      </label>
      <label>
        {t.suspStrikes}
        <input
          type="number"
          min={1}
          max={50}
          value={reglas.suspension.strikes}
          disabled={!puedeConfigurar}
          onChange={(e) =>
            setReglas({
              ...reglas,
              suspension: { ...reglas.suspension, strikes: numero(e.target.value, 1, 50) },
            })
          }
        />
      </label>
      <label>
        {t.suspDias}
        <select
          value={reglas.suspension.dias}
          disabled={!puedeConfigurar}
          onChange={(e) =>
            setReglas({
              ...reglas,
              suspension: { ...reglas.suspension, dias: e.target.value === '15' ? 15 : 7 },
            })
          }
        >
          <option value={7}>7</option>
          <option value={15}>15</option>
        </select>
      </label>
      {aviso ? <p role="status">{aviso}</p> : null}
      {puedeConfigurar ? (
        <button type="button" className="boton" onClick={() => void guardar()}>
          {t.guardar}
        </button>
      ) : null}
    </section>
  );
}
