import { useCallback, useEffect, useState } from 'react';
import { Hora } from './horario';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  montoATexto,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { Campo, CampoClave } from './CampoClave';
import { pedir } from './api';
import { ConfirmarDinero } from './ConfirmarDinero';
import { detalleEnPalabras } from './detalleConciliacion';
import { AyudaAqui } from './AyudaAqui';
import { Enlace } from '../Enlace';

/**
 * C-CONTROL-DUAL (SIG-4, 2 nov 2026): la bandeja «Para aprobar». El dinero hecho a mano por encima
 * del límite de su moneda (devoluciones, reembolsos, ajustes de billetera, fondos de puntos de venta
 * y cobros confirmados a mano) espera aquí hasta que OTRA persona con perfil Total o Finanzas lo
 * apruebe con su contraseña. Si no hay nadie más que pueda aprobar, la pantalla lo dice.
 */
const T = {
  es: {
    titulo: 'Para aprobar',
    ayuda:
      'El dinero que se mueve a mano por encima del límite lo aprueba otra persona del equipo, nunca la misma que lo pidió. Así trabajan los bancos: una persona lo pide y otra lo revisa.',
    vacio: 'No hay nada esperando aprobación.',
    pidio: 'Lo pidió',
    motivo: 'Motivo',
    clave: 'Tu contraseña para aprobar',
    ver: 'Ver la contraseña',
    ocultar: 'Ocultar la contraseña',
    aprobar: 'Aprobar',
    aprobarDe: (monto: string, que: string) => `Aprobar ${monto} · ${que}`,
    rechazarDe: (monto: string, que: string) => `Rechazar ${monto} · ${que}`,
    confirmaAprobar: 'Confirma la aprobación',
    confirmaRechazar: 'Confirma el rechazo',
    vasAprobar: (monto: string, que: string, quien: string) =>
      `Vas a aprobar «${que}» por ${monto}, pedido por ${quien}. Al aprobar, el movimiento de dinero se hace en el momento.`,
    vasRechazar: (monto: string, que: string, quien: string) =>
      `Vas a rechazar «${que}» por ${monto}, pedido por ${quien}. El dinero no se mueve.`,
    siAprobar: (monto: string) => `Sí, aprobar ${monto}`,
    siRechazar: (monto: string) => `Sí, rechazar ${monto}`,
    cancelar: 'Cancelar',
    nota: 'Motivo del rechazo',
    rechazar: 'Rechazar',
    retirar: 'Retirar mi solicitud',
    tuya: 'Es tuya: la aprueba otra persona.',
    aprobada: 'Aprobado: el movimiento ya se hizo.',
    rechazada: 'Rechazado: no se movió nada.',
    sinPerfil: 'Tu perfil no aprueba dinero. Lo aprueba una cuenta con perfil Total o Finanzas.',
    sinOtra:
      'No hay otra cuenta con perfil Total o Finanzas: nadie más puede aprobar lo que tú pidas. Asigna ese perfil a otra persona en «Equipo interno».',
    limites: 'Límite por moneda',
    // C-MENU-POR-USO: los límites son configuración: viven en Configuración.
    limitesEnConfiguracion: 'El límite de cada moneda se cambia en Configuración.',
    irConfiguracion: 'Ir a Configuración',
    limitesAyuda:
      'Por encima de este monto, el movimiento a mano espera la segunda firma; se suma lo que la misma persona movió en 24 horas. En cero, todo la pide. Bajarlo es inmediato; subirlo lo aprueba otra cuenta Total.',
    guardar: 'Guardar límites',
    guardado: 'Límites guardados.',
    recientes: 'Últimas revisadas',
    estados: {
      aprobada: 'Aprobada',
      rechazada: 'Rechazada',
      fallida: 'No se pudo hacer',
      ejecutando: 'Haciéndose',
    },
    tipos: {
      devolucion_pedido: 'Devolución de un pedido',
      reembolso_recarga: 'Reembolso de una recarga',
      ajuste_billetera: 'Ajuste de billetera',
      fondo_punto: 'Fondo de un punto de venta',
      saldo_conductor: 'Carga de saldo a un conductor',
      confirmar_liquidacion: 'Cobro confirmado a mano',
      excedente_devuelto: 'Excedente devuelto por el repartidor',
      umbral: 'Subir el límite del control dual',
      excusa_conciliacion: 'Excusar un día de la conciliación',
    },
    dia: 'Día',
    vendido: 'vendido ese día',
  },
  en: {
    titulo: 'Approvals',
    ayuda:
      'Money moved by hand above the limit is approved by another team member, never the one who asked for it. That’s how banks work: one person requests, another reviews.',
    vacio: 'Nothing is waiting for approval.',
    pidio: 'Requested by',
    motivo: 'Reason',
    clave: 'Your password to approve',
    ver: 'Show password',
    ocultar: 'Hide password',
    aprobar: 'Approve',
    aprobarDe: (monto: string, que: string) => `Approve ${monto} · ${que}`,
    rechazarDe: (monto: string, que: string) => `Reject ${monto} · ${que}`,
    confirmaAprobar: 'Confirm the approval',
    confirmaRechazar: 'Confirm the rejection',
    vasAprobar: (monto: string, que: string, quien: string) =>
      `You are about to approve “${que}” for ${monto}, requested by ${quien}. Once approved, the money moves right away.`,
    vasRechazar: (monto: string, que: string, quien: string) =>
      `You are about to reject “${que}” for ${monto}, requested by ${quien}. No money moves.`,
    siAprobar: (monto: string) => `Yes, approve ${monto}`,
    siRechazar: (monto: string) => `Yes, reject ${monto}`,
    cancelar: 'Cancel',
    nota: 'Reason for rejecting',
    rechazar: 'Reject',
    retirar: 'Withdraw my request',
    tuya: 'It’s yours: someone else approves it.',
    aprobada: 'Approved: the money movement is done.',
    rechazada: 'Rejected: nothing moved.',
    sinPerfil: 'Your profile can’t approve money. A Full or Finance profile approves it.',
    sinOtra:
      'There’s no other account with a Full or Finance profile: nobody else can approve what you request. Give that profile to someone else in «Internal team».',
    limites: 'Limit per currency',
    limitesEnConfiguracion: 'The limit for each currency is changed in Settings.',
    irConfiguracion: 'Go to Settings',
    limitesAyuda:
      'Above this amount, a manual money movement waits for the second signature; what the same person moved in 24 hours adds up. At zero, everything needs it. Lowering it is immediate; raising it is approved by another Full account.',
    guardar: 'Save limits',
    guardado: 'Limits saved.',
    recientes: 'Recently reviewed',
    estados: {
      aprobada: 'Approved',
      rechazada: 'Rejected',
      fallida: 'Couldn’t be done',
      ejecutando: 'In progress',
    },
    tipos: {
      devolucion_pedido: 'Order refund',
      reembolso_recarga: 'Top-up refund',
      ajuste_billetera: 'Wallet adjustment',
      fondo_punto: 'Sales point funding',
      saldo_conductor: 'Driver balance top-up',
      confirmar_liquidacion: 'Charge confirmed by hand',
      excedente_devuelto: 'Overpayment returned by the driver',
      umbral: 'Raise the dual-control limit',
      excusa_conciliacion: 'Excuse a reconciliation day',
    },
    dia: 'Day',
    vendido: 'sold that day',
  },
};

/** Lo que responde el servidor cuando el movimiento quedó esperando la segunda firma (202). */
export type RespuestaPendiente = {
  pendiente?: boolean;
  aprobadores?: number;
  aprobacion?: { tipo?: string };
};

/** Aviso en el idioma de la pantalla; `null` si el movimiento se hizo de una. */
export function textoPendiente(r: unknown, idioma: Idioma): string | null {
  const p = (r ?? {}) as RespuestaPendiente;
  if (!p.pendiente) return null;
  // SIG-4x: subir un límite lo aprueba otra cuenta Total; mientras tanto sigue el de antes.
  if (p.aprobacion?.tipo === 'umbral')
    return idioma === 'en'
      ? 'Raising the limit is approved by another Full account: it’s waiting in «Approvals». Until then, the previous limit stays.'
      : 'Subir el límite lo aprueba otra cuenta con perfil Total: quedó esperando en «Para aprobar». Mientras tanto sigue el límite de antes.';
  // ETP-3: excusar un día de la conciliación también lleva la segunda firma.
  if (p.aprobacion?.tipo === 'excusa_conciliacion')
    return idioma === 'en'
      ? 'Requested: another Full or Finance account approves it in «Approvals». Until then, the money health check stays red.'
      : 'Pedida: otra cuenta con perfil Total o Finanzas la aprueba en «Para aprobar». Mientras tanto el canario de dinero sigue en rojo.';
  const sinOtra = !p.aprobadores;
  if (idioma === 'en')
    return sinOtra
      ? 'This amount is above the dual-control limit and no other Full or Finance account can approve it. It was saved in «Approvals»: give that profile to someone else in «Internal team».'
      : 'This amount is above the dual-control limit: it’s waiting for another team member (Full or Finance) to approve it in «Approvals».';
  return sinOtra
    ? 'Este monto pasa el límite del control dual y no hay otra cuenta con perfil Total o Finanzas que lo pueda aprobar. Quedó guardado en «Para aprobar»: asigna ese perfil a otra persona en «Equipo interno».'
    : 'Este monto pasa el límite del control dual: quedó esperando que otra persona del equipo (Total o Finanzas) lo apruebe en «Para aprobar».';
}

type Solicitud = {
  id: string;
  tipo: keyof (typeof T)['es']['tipos'];
  objeto: string;
  monto: number;
  moneda: string;
  motivo: string;
  estado: string;
  nota: string | null;
  error: string | null;
  pedidoPor: string;
  pedidoPorNombre: string | null;
  creadoEn: string;
  revisadoPorNombre: string | null;
  /** Solo en «excusa_conciliacion»: el día y su detalle, para mostrarlo en palabras. */
  datos?: string | null;
};
type Bandeja = {
  pendientes: Solicitud[];
  recientes: Solicitud[];
  umbrales: Record<string, number>;
  miPerfil: string;
  puedoAprobar: boolean;
  aprobadoresAparte: number;
};

/**
 * C-MENU-POR-USO (25 nov 2026, Richard: «Límite por moneda… va en Configuración»). El límite de cada
 * moneda para el control dual, ahora dentro de Configuración. Subirlo lo firma otra cuenta Total (sale
 * en «Para aprobar»); bajarlo es inmediato. Es la misma ruta de siempre, con su auditoría.
 */
export function LimitesPorMoneda({ idioma, miId }: { idioma: Idioma; miId: string }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Bandeja | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const b = useBorrador({
    formulario: 'limites-por-moneda',
    cuenta: miId,
    inicial: { limites: '{}' },
    almacen: almacenNavegador,
  });
  const limites = JSON.parse(b.valores.limites || '{}') as Record<string, string>;
  const cargar = useCallback(() => {
    pedir<Bandeja>('GET', '/datos/admin/aprobaciones-dinero')
      .then(setD)
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  useEffect(cargar, [cargar]);
  if (!d) return error ? <p role="alert">{error}</p> : null;
  const limite = (moneda: string) =>
    new Map(Object.entries(limites)).get(moneda) ??
    montoATexto(new Map(Object.entries(d.umbrales)).get(moneda) ?? 0, moneda);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOk('');
    const umbrales = Object.fromEntries(
      Object.keys(d.umbrales).map((m) => [m, textoAMonto(limite(m), m)]),
    );
    pedir('PUT', '/datos/admin/aprobaciones-dinero/umbrales', { umbrales })
      .then(async (r) => {
        await b.limpiar();
        // SIG-4x: si alguno sube, queda esperando la firma de otra cuenta Total (202).
        setOk(textoPendiente(r, idioma) ?? t.guardado);
        cargar();
      })
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  };
  return (
    <section className="tarjeta-form" aria-labelledby="limites-titulo" data-testid="limites-moneda">
      <h2 id="limites-titulo">
        {t.limites}
        <AyudaAqui guia="two-person-approval" idioma={idioma} />
      </h2>
      <p className="suave">{t.limitesAyuda}</p>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      <form onSubmit={guardar}>
        {Object.keys(d.umbrales).map((m) => (
          <Campo
            key={m}
            etiqueta={m}
            valor={limite(m)}
            cambiar={(v) => b.cambiar('limites', JSON.stringify({ ...limites, [m]: v }))}
          />
        ))}
        {d.miPerfil === 'total' && (
          <button type="submit" className="boton">
            {t.guardar}
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {ok && <p role="status">{ok}</p>}
    </section>
  );
}

export function SuperAprobaciones({
  idioma,
  miId,
  base = '',
}: {
  idioma: Idioma;
  miId: string;
  base?: string;
}) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Bandeja | null>(null);
  // C-REVISION-EN-TARJETAS: la solicitud que espera su ventana de confirmación.
  const [pregunta, setPregunta] = useState<{ id: string; aprobar: boolean } | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const b = useBorrador({
    formulario: 'super-aprobaciones',
    cuenta: miId,
    inicial: { clave: '', nota: '' },
    almacen: almacenNavegador,
    sensibles: ['clave'],
  });
  const cargar = useCallback(() => {
    pedir<Bandeja>('GET', '/datos/admin/aprobaciones-dinero')
      .then(setD)
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  useEffect(cargar, [cargar]);
  if (!d) return <p role={error ? 'alert' : 'status'}>{error || '…'}</p>;
  const tipo = (s: Solicitud) => new Map(Object.entries(t.tipos)).get(s.tipo) ?? s.tipo;
  const estado = (e: string) => new Map(Object.entries(t.estados)).get(e) ?? e;

  async function hacer(fn: () => Promise<string | void>, exito: string) {
    setError('');
    setOk('');
    try {
      const otro = await fn();
      setOk(otro || exito);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  const aprobar = (s: Solicitud) =>
    hacer(async () => {
      await pedir('POST', `/datos/admin/aprobaciones-dinero/${s.id}/aprobar`, {
        clave: b.valores.clave,
      });
      b.cambiar('clave', '');
    }, t.aprobada);
  const rechazar = (s: Solicitud) =>
    hacer(async () => {
      await pedir('POST', `/datos/admin/aprobaciones-dinero/${s.id}/rechazar`, {
        nota: b.valores.nota,
      });
      b.cambiar('nota', '');
    }, t.rechazada);

  return (
    <section className="super">
      <h1>
        {t.titulo}
        <AyudaAqui guia="two-person-approval" idioma={idioma} />
      </h1>
      <p className="suave">{t.ayuda}</p>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      {!d.puedoAprobar && <p className="aviso">{t.sinPerfil}</p>}
      {d.aprobadoresAparte === 0 && <p className="aviso">{t.sinOtra}</p>}
      {error && <p role="alert">{error}</p>}
      {ok && <p role="status">{ok}</p>}
      {d.pendientes.length === 0 ? (
        <p>{t.vacio}</p>
      ) : (
        <>
          {d.puedoAprobar && (
            <div className="tarjeta-form">
              <CampoClave
                etiqueta={t.clave}
                valor={b.valores.clave}
                cambiar={(v) => b.cambiar('clave', v)}
                textoVer={t.ver}
                textoOcultar={t.ocultar}
              />
              <Campo
                etiqueta={t.nota}
                valor={b.valores.nota}
                cambiar={(v) => b.cambiar('nota', v)}
              />
            </div>
          )}
          <ul className="lista">
            {d.pendientes.map((s) => {
              const mia = s.pedidoPor === miId;
              return (
                <li key={s.id} className="tarjeta-form">
                  <strong>{tipo(s)}</strong> · {formatearMonto(s.monto, s.moneda, idioma)}
                  {s.tipo === 'excusa_conciliacion' ? ` ${t.vendido}` : ''}
                  <p className="suave">
                    {t.pidio}: {s.pedidoPorNombre ?? '—'} ·{' '}
                    <Hora fecha={s.creadoEn} idioma={idioma} />
                  </p>
                  {s.motivo && (
                    <p>
                      {t.motivo}: {s.motivo}
                    </p>
                  )}
                  {s.tipo === 'excusa_conciliacion' && (
                    <DiaExcusa datos={s.datos} idioma={idioma} />
                  )}
                  <div className="fila-botones">
                    {mia ? (
                      <>
                        <span className="suave">{t.tuya}</span>
                        <button
                          type="button"
                          className="boton secundario"
                          onClick={() => void rechazar(s)}
                        >
                          {t.retirar}
                        </button>
                      </>
                    ) : d.puedoAprobar ? (
                      <>
                        <button
                          type="button"
                          className="boton exito"
                          onClick={() => setPregunta({ id: s.id, aprobar: true })}
                        >
                          {t.aprobarDe(formatearMonto(s.monto, s.moneda, idioma), tipo(s))}
                        </button>
                        <button
                          type="button"
                          className="boton secundario"
                          onClick={() => setPregunta({ id: s.id, aprobar: false })}
                        >
                          {t.rechazarDe(formatearMonto(s.monto, s.moneda, idioma), tipo(s))}
                        </button>
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {(() => {
            // C-REVISION-EN-TARJETAS: la ventana repite qué se aprueba, cuánto y quién lo pidió.
            const s = pregunta ? d.pendientes.find((x) => x.id === pregunta.id) : undefined;
            if (!pregunta || !s) return null;
            const monto = formatearMonto(s.monto, s.moneda, idioma);
            const quien = s.pedidoPorNombre ?? '—';
            return (
              <ConfirmarDinero
                titulo={pregunta.aprobar ? t.confirmaAprobar : t.confirmaRechazar}
                texto={
                  pregunta.aprobar
                    ? t.vasAprobar(monto, tipo(s), quien)
                    : t.vasRechazar(monto, tipo(s), quien)
                }
                si={pregunta.aprobar ? t.siAprobar(monto) : t.siRechazar(monto)}
                cancelar={t.cancelar}
                exito={pregunta.aprobar}
                alCerrar={() => setPregunta(null)}
                alConfirmar={() => {
                  setPregunta(null);
                  void (pregunta.aprobar ? aprobar(s) : rechazar(s));
                }}
              />
            );
          })()}
        </>
      )}

      <p className="suave" data-testid="limites-en-configuracion">
        {t.limitesEnConfiguracion}{' '}
        {base ? <Enlace a={`${base}/configuration`}>{t.irConfiguracion}</Enlace> : null}
      </p>

      {d.recientes.length > 0 && (
        <>
          <h2>{t.recientes}</h2>
          <ul className="lista">
            {d.recientes.map((s) => (
              <li key={s.id}>
                {tipo(s)} · {formatearMonto(s.monto, s.moneda, idioma)} ·{' '}
                <span
                  className={s.estado === 'aprobada' ? 'insignia insignia-aprobado' : 'insignia'}
                >
                  {estado(s.estado)}
                </span>{' '}
                <span className="suave">
                  {s.pedidoPorNombre ?? '—'} → {s.revisadoPorNombre ?? '—'}
                  {s.error ? ` · ${s.error}` : ''}
                  {s.nota ? ` · ${s.nota}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** ETP-3: el día que se pide excusar y su detalle en palabras (no el JSON crudo), es/en. */
function DiaExcusa({ datos, idioma }: { datos?: string | null; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const leer = (): { dia: string; detalle: unknown } => {
    try {
      const d = JSON.parse(datos ?? '{}') as { dia?: string; detalle?: string };
      return { dia: String(d.dia ?? ''), detalle: JSON.parse(d.detalle ?? '{}') };
    } catch {
      return { dia: '', detalle: null };
    }
  };
  const { dia, detalle } = leer();
  return (
    <div className="suave">
      {dia && (
        <p>
          {t.dia}: <strong>{dia}</strong>
        </p>
      )}
      {detalleEnPalabras(detalle, idioma).map((g) => (
        <div key={g.titulo}>
          <p>{g.titulo}</p>
          <ul>
            {g.lineas.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
