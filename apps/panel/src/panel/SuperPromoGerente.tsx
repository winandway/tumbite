import { useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { pedir } from './api';

/**
 * C-PROMO-GERENTE (6 dic 2026, orden de Richard vía Gerencia) — todos los países. En el superadmin:
 * en la ficha del Gerente, «Cargar saldo promocional» y «Retirar saldo promocional no usado» (monto
 * y motivo); en la lista de Gerentes, el reporte de lo cargado, lo dado y lo que queda por Gerente,
 * con cada movimiento, las alertas de entregas repetidas y el tope por persona y por día.
 */
export const TEXTOS_PROMO_ADMIN = {
  es: {
    titulo: 'Saldo promocional',
    // C-FICHA-GERENTE-LIMPIA: en la ficha se distingue del fondo para pagar retiros.
    tituloFicha: 'Saldo para regalar (no es el fondo)',
    ayuda:
      'Aparte de la venta de saldo: no cuenta para la comisión del 10 % ni para la entrega del lunes. Al conductor le llega a su saldo para comisiones y al cliente a su Saldo Divoox; ninguno lo puede retirar.',
    disponible: 'Disponible para dar',
    cargar: 'Cargar saldo promocional',
    retirar: 'Retirar saldo promocional no usado',
    accion: 'Qué hacer',
    monto: 'Monto',
    motivo: 'Motivo (mínimo 10 letras)',
    revisar: 'Revisar',
    confirmarCarga: (m: string, n: string) => `Vas a cargarle ${m} de saldo promocional a ${n}.`,
    confirmarRetiro: (m: string, n: string) => `Vas a retirarle ${m} de saldo promocional a ${n}.`,
    confirmar: 'Confirmar',
    volver: 'Volver',
    listo: 'Listo, quedó anotado.',
    faltaMonto: 'Escribe un monto mayor que cero.',
    faltaMotivo: 'Escribe el motivo (mínimo 10 letras).',
    gerente: 'Gerente',
    cargado: 'Cargado',
    dado: 'Dado',
    retirado: 'Retirado',
    queda: 'Queda',
    entregas: 'Entregas',
    sinMovimientos: 'Todavía no hay saldo promocional cargado.',
    movimientos: 'Movimientos',
    fecha: 'Fecha',
    que: 'Qué',
    persona: 'A quién',
    prueba: 'Prueba',
    verFoto: 'Ver foto',
    verEnlace: 'Ver enlace',
    conceptos: {
      carga: 'Carga',
      retiro: 'Retiro',
      entrega: 'Entrega',
      devolucion: 'Devuelto',
    } as Record<string, string>,
    tipos: { conductor: 'Conductor', cliente: 'Cliente' } as Record<string, string>,
    alertas: 'Alertas: más de 3 entregas a la misma persona en 7 días',
    tope: 'Tope por persona y por día',
    guardar: 'Guardar',
    guardado: 'Tope guardado.',
  },
  en: {
    titulo: 'Promotional balance',
    tituloFicha: 'Balance to give away (not the float)',
    ayuda:
      'Separate from balance sales: it does not count toward the 10% commission or the Monday settlement. Drivers get it in their commission balance and customers in their Divoox Balance; neither can withdraw it.',
    disponible: 'Available to give',
    cargar: 'Load promotional balance',
    retirar: 'Take back unused promotional balance',
    accion: 'What to do',
    monto: 'Amount',
    motivo: 'Reason (at least 10 letters)',
    revisar: 'Review',
    confirmarCarga: (m: string, n: string) =>
      `You are loading ${m} of promotional balance to ${n}.`,
    confirmarRetiro: (m: string, n: string) =>
      `You are taking back ${m} of promotional balance from ${n}.`,
    confirmar: 'Confirm',
    volver: 'Back',
    listo: 'Done, it was recorded.',
    faltaMonto: 'Write an amount greater than zero.',
    faltaMotivo: 'Write the reason (at least 10 letters).',
    gerente: 'Manager',
    cargado: 'Loaded',
    dado: 'Given',
    retirado: 'Taken back',
    queda: 'Left',
    entregas: 'Grants',
    sinMovimientos: 'No promotional balance has been loaded yet.',
    movimientos: 'Entries',
    fecha: 'Date',
    que: 'What',
    persona: 'To whom',
    prueba: 'Proof',
    verFoto: 'View photo',
    verEnlace: 'View link',
    conceptos: {
      carga: 'Load',
      retiro: 'Take back',
      entrega: 'Grant',
      devolucion: 'Returned',
    } as Record<string, string>,
    tipos: { conductor: 'Driver', cliente: 'Customer' } as Record<string, string>,
    alertas: 'Alerts: more than 3 grants to the same person in 7 days',
    tope: 'Limit per person per day',
    guardar: 'Save',
    guardado: 'Limit saved.',
  },
};

type FilaGerente = {
  agenteId: string;
  nombre: string;
  moneda: string;
  cargado: number;
  retirado: number;
  dado: number;
  disponible: number;
  entregas: number;
};
type Movimiento = {
  id: string;
  agenteId: string;
  gerente: string;
  concepto: string;
  monto: number;
  moneda: string;
  personaTipo: string | null;
  persona: string;
  motivo: string;
  prueba: string;
  fotoClave: string | null;
  creadoEn: string;
};
export type ReportePromo = {
  topes: { topePersonaDia: number };
  gerentes: FilaGerente[];
  movimientos: Movimiento[];
  alertas: { id: string; detalle: string; personaId: string | null; creadoEn: string }[];
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const aCentavos = (s: string) => Math.round(Number(String(s).replace(',', '.') || 0) * 100);
const fechaCorta = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return sql;
  return d.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

function useReporte(vuelta: number) {
  const [r, setR] = useState<ReportePromo | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<ReportePromo>('GET', '/datos/admin/agentes-promo')
      .then((d) => vivo && setR(d))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  return { r, setR, error };
}

function TablaMovimientos({
  idioma,
  movimientos,
  conGerente,
}: {
  idioma: Idioma;
  movimientos: Movimiento[];
  conGerente: boolean;
}) {
  const t = enIdioma(TEXTOS_PROMO_ADMIN, idioma);
  if (!movimientos.length) return <p className="pista">{t.sinMovimientos}</p>;
  return (
    <div className="tabla-ancha">
      <table className="tabla" aria-label={t.movimientos} data-testid="promo-movimientos">
        <thead>
          <tr>
            <th>{t.fecha}</th>
            {conGerente ? <th>{t.gerente}</th> : null}
            <th>{t.que}</th>
            <th>{t.persona}</th>
            <th>{t.monto}</th>
            <th>{t.motivo}</th>
            <th>{t.prueba}</th>
          </tr>
        </thead>
        <tbody>
          {movimientos.map((m) => (
            <tr key={m.id}>
              <td>{fechaCorta(m.creadoEn, idioma)}</td>
              {conGerente ? <td>{m.gerente}</td> : null}
              <td>{t.conceptos[m.concepto] ?? m.concepto}</td>
              <td>
                {m.persona
                  ? `${m.persona}${m.personaTipo ? ` · ${t.tipos[m.personaTipo] ?? ''}` : ''}`
                  : '—'}
              </td>
              <td className={m.monto < 0 ? undefined : 'texto-exito'}>
                {formatearMonto(m.monto, m.moneda, idioma)}
              </td>
              <td>{m.motivo}</td>
              <td>
                {m.fotoClave ? (
                  <a
                    href={`/datos/admin/agentes-promo/prueba?clave=${encodeURIComponent(m.fotoClave)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t.verFoto}
                  </a>
                ) : m.prueba ? (
                  <a href={m.prueba} target="_blank" rel="noreferrer noopener">
                    {t.verEnlace}
                  </a>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** En la ficha del Gerente: cargar o retirar, y sus movimientos. */
export function PromoDeGerente({
  agenteId,
  nombre,
  idioma,
}: {
  agenteId: string;
  nombre: string;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_PROMO_ADMIN, idioma);
  const [vuelta, setVuelta] = useState(0);
  const { r, error: errorCarga } = useReporte(vuelta);
  const b = useBorrador({
    formulario: `agente-promo-${agenteId}`,
    cuenta: 'superadmin',
    inicial: { accion: 'cargar', monto: '', motivo: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const idem = useRef(crypto.randomUUID());
  const fila = r?.gerentes.find((g) => g.agenteId === agenteId);
  const moneda = fila?.moneda ?? 'USD';
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const monto = aCentavos(v.monto);
  async function confirmar() {
    setError('');
    setEnviando(true);
    try {
      await pedir('POST', `/datos/admin/agentes/${agenteId}/promo`, {
        accion: v.accion,
        monto,
        motivo: v.motivo.trim(),
        idem: idem.current,
      });
      idem.current = crypto.randomUUID();
      await b.limpiar();
      setOk(t.listo);
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setRevisando(false);
      setEnviando(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agente-promo-admin">
      <h3>{t.tituloFicha}</h3>
      <p className="pista">{t.ayuda}</p>
      <div className="flex-kpis">
        {(
          [
            [t.disponible, fila?.disponible ?? 0],
            [t.cargado, fila?.cargado ?? 0],
            [t.dado, fila?.dado ?? 0],
            [t.retirado, fila?.retirado ?? 0],
          ] as const
        ).map(([etiqueta, valor]) => (
          <div key={etiqueta} className="flex-kpi">
            <span>{etiqueta}</span>
            <strong data-testid={etiqueta === t.disponible ? 'agente-promo-queda' : undefined}>
              {dinero(valor)}
            </strong>
          </div>
        ))}
      </div>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {revisando ? (
        <>
          <p data-testid="agente-promo-confirmar-admin">
            {v.accion === 'cargar'
              ? t.confirmarCarga(dinero(monto), nombre)
              : t.confirmarRetiro(dinero(monto), nombre)}
          </p>
          <div className="fila-botones">
            <button
              type="button"
              className="boton exito"
              disabled={enviando}
              onClick={() => void confirmar()}
            >
              {t.confirmar}
            </button>
            <button type="button" className="boton secundario" onClick={() => setRevisando(false)}>
              {t.volver}
            </button>
          </div>
        </>
      ) : (
        <form
          className="formulario"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            setOk('');
            if (monto <= 0) return setError(t.faltaMonto);
            if (v.motivo.trim().length < 10) return setError(t.faltaMotivo);
            setRevisando(true);
          }}
        >
          <label className="campo">
            {t.accion}
            <select
              value={v.accion}
              data-testid="agente-promo-accion"
              onChange={(e) => b.cambiar('accion', e.target.value)}
            >
              <option value="cargar">{t.cargar}</option>
              <option value="retirar">{t.retirar}</option>
            </select>
          </label>
          <label className="campo">
            {t.monto}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={v.monto}
              onChange={(e) => b.cambiar('monto', e.target.value)}
            />
          </label>
          <label className="campo">
            {t.motivo}
            <input
              value={v.motivo}
              maxLength={200}
              onChange={(e) => b.cambiar('motivo', e.target.value)}
            />
          </label>
          <div className="fila-botones">
            <button type="submit" className="boton">
              {t.revisar}
            </button>
          </div>
        </form>
      )}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {error || errorCarga ? (
        <p className="error-general" role="alert">
          {error || errorCarga}
        </p>
      ) : null}
      {r ? (
        <TablaMovimientos
          idioma={idioma}
          movimientos={r.movimientos.filter((m) => m.agenteId === agenteId)}
          conGerente={false}
        />
      ) : null}
    </div>
  );
}

/** En la lista de Gerentes: el reporte completo, las alertas y el tope por persona. */
export function ReporteSaldoPromocional({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_PROMO_ADMIN, idioma);
  const [vuelta, setVuelta] = useState(0);
  const { r, error } = useReporte(vuelta);
  const [tope, setTope] = useState('');
  const [aviso, setAviso] = useState('');
  if (!r)
    return error ? (
      <p className="error-general" role="alert">
        {error}
      </p>
    ) : null;
  const dinero = (c: number, moneda = 'USD') => formatearMonto(c, moneda, idioma);
  async function guardarTope() {
    setAviso('');
    try {
      await pedir('PUT', '/datos/admin/agentes-promo/topes', {
        topePersonaDia: aCentavos(tope),
      });
      setAviso(t.guardado);
      setTope('');
      setVuelta((n) => n + 1);
    } catch (x) {
      setAviso(mensaje(x));
    }
  }
  return (
    <section className="flex-tarjeta" data-testid="promo-reporte">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {r.alertas.length ? (
        <div className="error-general" role="alert" data-testid="promo-alertas">
          <strong>{t.alertas}</strong>
          <ul>
            {r.alertas.map((a) => (
              <li key={a.id}>{`${fechaCorta(a.creadoEn, idioma)} · ${a.detalle}`}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <form
        className="formulario fila-botones"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (aCentavos(tope) > 0) void guardarTope();
        }}
      >
        <label className="campo">
          {`${t.tope}: ${dinero(r.topes.topePersonaDia)}`}
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            value={tope}
            data-testid="promo-tope"
            onChange={(e) => setTope(e.target.value)}
          />
        </label>
        <button type="submit" className="boton secundario" disabled={aCentavos(tope) <= 0}>
          {t.guardar}
        </button>
      </form>
      {aviso ? <p className="pista">{aviso}</p> : null}
      {r.gerentes.length ? (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="promo-gerentes">
            <thead>
              <tr>
                <th>{t.gerente}</th>
                <th>{t.cargado}</th>
                <th>{t.dado}</th>
                <th>{t.retirado}</th>
                <th>{t.queda}</th>
                <th>{t.entregas}</th>
              </tr>
            </thead>
            <tbody>
              {r.gerentes.map((g) => (
                <tr key={`${g.agenteId}-${g.moneda}`}>
                  <td>{g.nombre}</td>
                  <td>{dinero(g.cargado, g.moneda)}</td>
                  <td>{dinero(g.dado, g.moneda)}</td>
                  <td>{dinero(g.retirado, g.moneda)}</td>
                  <td>
                    <strong>{dinero(g.disponible, g.moneda)}</strong>
                  </td>
                  <td>{g.entregas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <h4>{t.movimientos}</h4>
      <TablaMovimientos idioma={idioma} movimientos={r.movimientos} conGerente />
    </section>
  );
}
