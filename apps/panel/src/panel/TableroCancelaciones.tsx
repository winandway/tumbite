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
  deudas?: Deuda[];
};
type Deuda = {
  id: string;
  clienteId: string;
  cliente: string;
  motivo: 'cancelacion' | 'no_se_presento';
  monto: number;
  moneda: string;
  estado: 'pendiente' | 'cobrada' | 'perdonada';
  operacionId: string | null;
  conductor: string | null;
  creadoEn: string;
};

const T = {
  es: {
    titulo: 'Cancelaciones de viajes',
    detalle:
      'Últimos 30 días. El conductor recibe cada cargo al instante en su saldo para trabajar; el cliente lo paga de su saldo o al recargar. Nunca se suma a otro viaje.',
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
    cargos: 'Cargos a pasajeros',
    cargosDetalle:
      'Cada penalización, una por una. Si no le correspondía al pasajero, anúlala aquí: queda registrada con tu nombre y tu motivo. Un cargo pendiente se quita sin devolver nada; uno ya cobrado se anula y se devuelve (al pasajero como Saldo Divoox y al conductor que lo cobró, su descuento).',
    sinCargos: 'No hay cargos en este período.',
    motivoNoShow: 'No se presentó',
    motivoCancel: 'Cancelación',
    pendienteEstado: 'Pendiente',
    cobradaEstado: 'Cobrada',
    anuladaEstado: 'Anulada',
    conductor: 'conductor',
    anular: 'Anular cargo',
    anularDevolver: 'Anular y devolver',
    motivoAnular: 'Motivo (queda en el registro, mínimo 10 letras)',
    confirmarPendiente: 'Confirmar: anular el cargo',
    confirmarCobrada: 'Confirmar: anular y devolver el dinero',
    cancelar: 'Cancelar',
    anulado: 'Cargo anulado.',
    yaAnulado: 'Ese cargo ya estaba anulado; no se devolvió dos veces.',
    todosPendientes: 'Quitar todos los cargos pendientes',
    todosCobrados: 'Anular y devolver todos los cobrados',
    loteDetalle:
      'Para todos a la vez: los pendientes quedan en cero (nadie debe nada) y los ya cobrados se devuelven como Saldo Divoox.',
    confirmarLotePendientes: 'Confirmar: quitar todos los pendientes',
    confirmarLoteCobrados: 'Confirmar: anular y devolver todos los cobrados',
    loteListo: 'Listo. Cargos anulados:',
    loteFallidas: 'No se pudieron anular:',
  },
  en: {
    titulo: 'Ride cancellations',
    detalle:
      'Last 30 days. The driver gets each fee right away in their balance to work with; the rider pays it from their balance or when they top up. It’s never added to another ride.',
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
    cargos: 'Rider charges',
    cargosDetalle:
      'Every penalty, one by one. If it was not the rider’s fault, cancel it here: it is recorded with your name and your reason. A pending charge is removed with nothing to refund; one already collected is canceled and refunded (to the rider as Divoox balance and to the driver who collected it, their deduction).',
    sinCargos: 'No charges in this period.',
    motivoNoShow: 'No-show',
    motivoCancel: 'Cancellation',
    pendienteEstado: 'Pending',
    cobradaEstado: 'Collected',
    anuladaEstado: 'Canceled',
    conductor: 'driver',
    anular: 'Cancel charge',
    anularDevolver: 'Cancel and refund',
    motivoAnular: 'Reason (kept in the record, at least 10 letters)',
    confirmarPendiente: 'Confirm: cancel the charge',
    confirmarCobrada: 'Confirm: cancel and refund the money',
    cancelar: 'Back',
    anulado: 'Charge canceled.',
    yaAnulado: 'That charge was already canceled; nothing was refunded twice.',
    todosPendientes: 'Remove all pending charges',
    todosCobrados: 'Cancel and refund all collected charges',
    loteDetalle:
      'For everyone at once: pending charges go to zero (nobody owes anything) and collected ones are refunded as Divoox balance.',
    confirmarLotePendientes: 'Confirm: remove all pending charges',
    confirmarLoteCobrados: 'Confirm: cancel and refund all collected charges',
    loteListo: 'Done. Charges canceled:',
    loteFallidas: 'Could not cancel:',
  },
};

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026) — todos los países. Lista de cargos a pasajeros con el botón
 * «Anular cargo» (pendiente: no hay nada que devolver) o «Anular y devolver» (ya cobrado). Pide motivo
 * y confirmación; lo hace una persona con permiso de reembolsos, nunca una ruta suelta.
 */
function CargosAPasajeros({
  idioma,
  deudas,
  alAnular,
}: {
  idioma: Idioma;
  deudas: Deuda[];
  alAnular: () => Promise<unknown>;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('dinero.reembolsar');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [lote, setLote] = useState<'pendientes' | 'cobradas' | null>(null);

  async function anularLote(alcance: 'pendientes' | 'cobradas') {
    setAviso('');
    setOcupado(true);
    try {
      const r = await api.pedir<{ anuladas: number; fallidas: { id: string; error: string }[] }>(
        'POST',
        '/datos/admin/deudas-pasajero/anular-todas',
        { alcance, motivo: motivo.trim() },
      );
      setAviso(
        `${t.loteListo} ${r.anuladas}.` +
          (r.fallidas.length ? ` ${t.loteFallidas} ${r.fallidas.length}.` : ''),
      );
      setLote(null);
      setMotivo('');
      await alAnular();
    } catch (x) {
      setAviso(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupado(false);
    }
  }

  async function anular(d: Deuda) {
    setAviso('');
    setOcupado(true);
    try {
      const r = await api.pedir<{ repetida: boolean }>(
        'POST',
        `/datos/admin/deudas-pasajero/${d.id}/anular`,
        { motivo: motivo.trim(), devolverAlPasajero: d.estado === 'cobrada' },
      );
      setAviso(r.repetida ? t.yaAnulado : t.anulado);
      setAbierta(null);
      setMotivo('');
      await alAnular();
    } catch (x) {
      setAviso(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupado(false);
    }
  }

  const estadoTexto = (e: Deuda['estado']) =>
    e === 'pendiente' ? t.pendienteEstado : e === 'cobrada' ? t.cobradaEstado : t.anuladaEstado;
  return (
    <>
      <h3>{t.cargos}</h3>
      <p className="pd-detalle">{t.cargosDetalle}</p>
      {puede ? (
        <div data-testid="cargos-lote">
          <p className="pd-detalle">{t.loteDetalle}</p>
          {lote ? (
            <div>
              <label>
                {t.motivoAnular}
                <input
                  type="text"
                  value={motivo}
                  maxLength={300}
                  onChange={(e) => setMotivo(e.target.value)}
                  data-testid="motivo-lote"
                />
              </label>
              <button
                type="button"
                className="boton"
                disabled={ocupado || motivo.trim().length < 10}
                onClick={() => void anularLote(lote)}
              >
                {lote === 'pendientes' ? t.confirmarLotePendientes : t.confirmarLoteCobrados}
              </button>{' '}
              <button type="button" onClick={() => setLote(null)}>
                {t.cancelar}
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setLote('pendientes');
                  setAbierta(null);
                  setMotivo('');
                  setAviso('');
                }}
              >
                {t.todosPendientes}
              </button>{' '}
              <button
                type="button"
                onClick={() => {
                  setLote('cobradas');
                  setAbierta(null);
                  setMotivo('');
                  setAviso('');
                }}
              >
                {t.todosCobrados}
              </button>
            </>
          )}
        </div>
      ) : null}
      {deudas.length ? (
        <ul className="tabulador-lista" data-testid="cargos-pasajeros">
          {deudas.map((d) => (
            <li key={d.id} data-testid={`cargo-${d.id}`}>
              <b>{d.cliente}</b> · {d.motivo === 'no_se_presento' ? t.motivoNoShow : t.motivoCancel}{' '}
              · <b>{montoATexto(d.monto, d.moneda)}</b> · {estadoTexto(d.estado)}
              {d.conductor ? ` · ${t.conductor}: ${d.conductor}` : ''} · {d.creadoEn.slice(0, 10)}
              {puede && d.estado !== 'perdonada' ? (
                abierta === d.id ? (
                  <div>
                    <label>
                      {t.motivoAnular}
                      <input
                        type="text"
                        value={motivo}
                        maxLength={300}
                        onChange={(e) => setMotivo(e.target.value)}
                        data-testid={`motivo-${d.id}`}
                      />
                    </label>
                    <button
                      type="button"
                      className="boton"
                      disabled={ocupado || motivo.trim().length < 10}
                      onClick={() => void anular(d)}
                    >
                      {d.estado === 'cobrada' ? t.confirmarCobrada : t.confirmarPendiente}
                    </button>{' '}
                    <button type="button" onClick={() => setAbierta(null)}>
                      {t.cancelar}
                    </button>
                  </div>
                ) : (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAbierta(d.id);
                        setMotivo('');
                        setAviso('');
                      }}
                    >
                      {d.estado === 'cobrada' ? t.anularDevolver : t.anular}
                    </button>
                  </>
                )
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.sinCargos}</p>
      )}
      {aviso ? <p role="status">{aviso}</p> : null}
    </>
  );
}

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
      <CargosAPasajeros idioma={idioma} deudas={d.deudas ?? []} alAnular={cargar} />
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
