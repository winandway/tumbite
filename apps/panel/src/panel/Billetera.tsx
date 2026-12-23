import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  compararConOtras,
  planesEquivalentes,
  type Usuario,
  almacenNavegador,
  dolaresACentavos,
  enIdioma,
  formatearDolares,
  formatearMonto,
  nombrarMovimiento,
  retiroMinimo,
  useBorrador,
} from '@tumbite/compartido';
import { AltaCobros } from './AltaCobros';
import { AvisoBorrador } from './AvisoBorrador';
import { pedir } from './api';

type Mov = {
  id: string;
  pedidoId: string | null;
  monto: number;
  concepto: string;
  fecha: string;
  /** C-AJUSTE-CON-NOMBRE: de dónde salió el movimiento. */
  origen?: string | null;
  viajeFecha?: string | null;
  metodoViaje?: string | null;
};
type Resumen = {
  entregados: number;
  enCurso: number;
  cancelados: number;
  ventas: number;
  regalos: number;
  comision: number;
  neto: number;
};
type Datos = {
  saldo: number;
  movimientos: Mov[];
  cuentaConectada: boolean;
  retiroPorGerente?: boolean;
  pagosActivos: boolean;
  retirosActivos?: boolean;
  retirosEnProceso?: { id: string; monto: number; estado: string; fecha: string }[];
};

const T = {
  es: {
    titulo: 'Beneficios',
    saldo: 'Saldo disponible',
    conectar: 'Conectar mi cuenta bancaria',
    continuar: 'Terminar de conectar mi cuenta',
    conectarAyuda:
      'Tus datos bancarios se escriben en el formulario seguro de Stripe, aquí mismo. Divoox nunca los ve.',
    retirar: 'Retirar',
    monto: 'Monto a retirar',
    retirado: 'Listo: el retiro va en camino a tu banco.',
    retiroEnProceso: 'Retiro en proceso: Stripe lo está confirmando. Ya salió de tu saldo.',
    enProcesoTitulo: 'Retiros en proceso',
    enProceso: 'En proceso',
    pausa: 'Los retiros están en pausa por mantenimiento. Tu saldo está a salvo.',
    movimientos: 'Movimientos',
    vacio: 'Todavía no hay movimientos.',
    conceptos: {
      venta: 'Venta',
      entrega: 'Entrega',
      propina: 'Propina',
      retiro: 'Retiro',
      ajuste: 'Ajuste hecho por Divoox',
      regalo: 'Regalo a cliente',
    } as Record<string, string>,
    // C-ETIQUETAS-BILLETERA (9 dic 2026): las mismas etiquetas que la billetera de Driver.
    origenes: {
      saldo_divoox: 'Saldo Divoox del pasajero',
      cobro_efectivo: 'Cobro en efectivo con tu Gerente',
      cobro_efectivo_devuelto: 'Código vencido: volvió a tus ganancias',
      regalo_a_saldo: 'Pagado con promoción: pasado a tu saldo para comisiones',
      saldo_a_ganancias: 'Divoox devolvió a tus ganancias lo que habías pasado a tu saldo',
    } as Record<string, string>,
    pedido: 'Pedido',
    montoMal: 'Escribe un monto como 25.00',
    minimo: 'Mínimo $10.00 por retiro.',
    hoy: 'Hoy',
    entregados: 'Pedidos entregados',
    ventas: 'Ventas',
    regalos: 'Regalos a clientes',
    comision: 'Comisión de Divoox',
    neto: 'Te toca',
    enCurso: 'en curso',
    cancelados: 'cancelados',
    comparaTitulo: 'Comparado con otras apps',
    comparaMes: (n: number) =>
      `Con tus ventas de los últimos 30 días (${n} ${n === 1 ? 'pedido' : 'pedidos'}), esto es lo que te queda en cada app:`,
    comparaEjemplo: 'Por cada 1.000 dólares de ventas, esto es lo que te queda en cada app:',
    conTumbite: (pct: string) => `Divoox, ${pct} de comisión`,
    comisionTitulo: 'Tu comisión',
    comisionArranque: (fecha: string | null) =>
      fecha
        ? `Hoy pagas 10 % de comisión. Es nuestro apoyo para tus tres primeros meses: que arranques y consigas tus clientes. Desde el ${fecha} pasa a 13 %.`
        : 'Hoy pagas 10 % de comisión. Es nuestro apoyo para tus tres primeros meses: que arranques y consigas tus clientes. Después pasa a 13 %.',
    comisionPublicidad:
      'Hoy pagas 13 % de comisión: el 10 % de siempre más 3 % que Divoox invierte en publicidad.',
    comisionFija: (pct: string) =>
      `Pagas ${pct} de comisión, el mismo desde tu primer día. Incluye la publicidad de Divoox para traerte más clientes.`,
    comisionPorQue:
      'Ese 3 % adicional va entero a publicidad: anuncios para que más personas conozcan tu negocio y te compren. Más clientes, de más calidad, y muchas más ventas. El cambio lo hace el sistema solo, sin trámites.',
    masQue: (a: string, b: string) =>
      `Con Divoox te quedan ${a} más que con DoorDash y ${b} más que con Uber Eats.`,
    fuente:
      'Comisiones que DoorDash y Uber Eats publican en sus páginas oficiales (octubre de 2026), en su plan más básico.',
  },
  en: {
    titulo: 'Earnings',
    saldo: 'Available balance',
    conectar: 'Connect my bank account',
    continuar: 'Finish connecting my account',
    conectarAyuda:
      'You enter your bank details in Stripe’s secure form, right here. Divoox never sees them.',
    retirar: 'Cash out',
    monto: 'Amount to cash out',
    retirado: 'Done: your cash-out is on its way to your bank.',
    retiroEnProceso:
      'Withdrawal in progress: Stripe is confirming it. It already left your balance.',
    enProcesoTitulo: 'Withdrawals in progress',
    enProceso: 'In progress',
    pausa: 'Withdrawals are paused for maintenance. Your balance is safe.',
    movimientos: 'Activity',
    vacio: 'No activity yet.',
    conceptos: {
      venta: 'Sale',
      entrega: 'Delivery',
      propina: 'Tip',
      retiro: 'Cash-out',
      ajuste: 'Adjustment made by Divoox',
      regalo: 'Customer gift',
    } as Record<string, string>,
    origenes: {
      saldo_divoox: 'Rider’s Divoox Balance',
      cobro_efectivo: 'Cash pickup with your Zone Manager',
      cobro_efectivo_devuelto: 'Code expired: back in your earnings',
      regalo_a_saldo: 'Paid with a promotion: moved to your balance for commissions',
      saldo_a_ganancias: 'Divoox moved back to your earnings what you had moved to your balance',
    } as Record<string, string>,
    pedido: 'Order',
    montoMal: 'Enter an amount like 25.00',
    minimo: 'Minimum $10.00 per cash-out.',
    hoy: 'Today',
    entregados: 'Orders delivered',
    ventas: 'Sales',
    regalos: 'Customer gifts',
    comision: 'Divoox commission',
    neto: 'Your payout',
    enCurso: 'in progress',
    cancelados: 'canceled',
    comparaTitulo: 'Compared with other apps',
    comparaMes: (n: number) =>
      `With your sales from the last 30 days (${n} ${n === 1 ? 'order' : 'orders'}), here’s what you keep on each app:`,
    comparaEjemplo: 'For every $1,000 in sales, here’s what you keep on each app:',
    conTumbite: (pct: string) => `Divoox, ${pct} commission`,
    comisionTitulo: 'Your commission',
    comisionArranque: (fecha: string | null) =>
      fecha
        ? `You pay a 10% commission today. That’s our support for your first three months, so you can get started and build your customer base. Starting ${fecha}, it moves to 13%.`
        : 'You pay a 10% commission today. That’s our support for your first three months, so you can get started and build your customer base. After that, it moves to 13%.',
    comisionPublicidad:
      'You pay a 13% commission today: the base 10% plus 3% that Divoox invests in advertising.',
    comisionFija: (pct: string) =>
      `You pay a ${pct} commission, the same from your very first day. It includes Divoox advertising to bring you more customers.`,
    comisionPorQue:
      'That extra 3% goes entirely to advertising: ads that put your business in front of more people who order from you. More customers, better customers, and a lot more sales. The system makes the change automatically, with no paperwork.',
    masQue: (a: string, b: string) =>
      `With Divoox you keep ${a} more than with DoorDash and ${b} more than with Uber Eats.`,
    fuente:
      'Commissions DoorDash and Uber Eats publish on their official pages (October 2026), on their most basic plan.',
  },
};

export function Billetera({ usuario, idioma }: { usuario: Usuario; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [hoy, setHoy] = useState<Resumen | null>(null);
  const [mes, setMes] = useState<{ ventas: number; regalos: number; pedidos: number } | null>(null);
  // C-MONEDA-RECORRIDO: las ventas del día y del mes van en la moneda del restaurante. El saldo, los
  // retiros y los movimientos son de Stripe (solo pedidos con tarjeta, que hoy solo existen en USD).
  const [moneda, setMoneda] = useState('USD');
  const [comision, setComision] = useState<ComisionVista | null>(null);
  const b = useBorrador({
    formulario: 'retiro',
    cuenta: usuario.id,
    inicial: { monto: '' },
    almacen: almacenNavegador,
  });
  const monto = b.valores.monto;
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(
    () =>
      Promise.all([
        pedir<Datos>('GET', '/datos/billetera'),
        usuario.rol === 'repartidor'
          ? pedir<{ paisCobro?: string; ciudadElegida?: boolean }>(
              'GET',
              '/datos/repartidor/saldo-prepago?mercado=1',
            )
          : null,
      ])
        .then(([fondos, mercado]) =>
          setD(
            mercado
              ? {
                  ...fondos,
                  retiroPorGerente:
                    fondos.retiroPorGerente !== false ||
                    mercado.paisCobro !== 'US' ||
                    mercado.ciudadElegida !== true,
                }
              : fondos,
          ),
        )
        .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e))),
    [usuario.rol],
  );
  useEffect(() => {
    void cargar();
    pedir<{
      resumen: Resumen;
      mes?: { ventas: number; regalos: number; pedidos: number };
      comision?: ComisionVista;
      moneda?: string;
    }>('GET', '/datos/restaurante/resumen')
      .then((r) => {
        setHoy(r.resumen);
        setMoneda(r.moneda ?? 'USD');
        setMes(r.mes ?? null);
        if (r.comision) setComision(r.comision);
      })
      .catch(() => setHoy(null));
  }, [cargar]);

  // C-ALTA-COBROS-DENTRO: el alta se abre aquí mismo con el componente de Stripe.
  const [bancoDriver] = useState(
    () =>
      usuario.rol === 'repartidor' &&
      new URLSearchParams(window.location.search).get('banco') === '1',
  );
  const [finAlta, finalizar] = useState(false);
  const [dandoDeAlta, setDandoDeAlta] = useState(false);

  async function retirar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setAviso('');
    const c = dolaresACentavos(monto);
    if (c === null) return setError(t.montoMal);
    // C-DECISIONES-MERCADO: el mismo mínimo que exige el servidor, dicho antes de pedir.
    if (c < (retiroMinimo('USD') ?? 1_000)) return setError(t.minimo);
    try {
      const r = await pedir<{ retiro?: { estado?: string } }>('POST', '/datos/billetera/retirar', {
        montoCentavos: c,
      });
      await b.limpiar();
      // Fase 0: si Stripe todavía no confirmó, se dice «en proceso», no «retirado».
      setAviso(r.retiro?.estado === 'en_proceso' ? t.retiroEnProceso : t.retirado);
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  if (!d) return error ? <p className="error-general">{error}</p> : null;
  if (bancoDriver && d.retiroPorGerente === false) {
    const en = idioma === 'en';
    return (
      <section data-testid="banco-driver">
        <h1>{en ? 'Bank account' : 'Cuenta bancaria'}</h1>
        {error ? <p role="alert">{error}</p> : null}
        {d.pagosActivos ? (
          <p>
            {en
              ? 'Your account is connected. Return to Driver and refresh your bank status.'
              : 'Tu cuenta está conectada. Vuelve a Driver y actualiza el estado del banco.'}
          </p>
        ) : finAlta ? (
          <>
            <p>
              {en
                ? 'Stripe has not confirmed payouts yet. Return to Driver to check the status.'
                : 'Stripe todavía no ha confirmado los pagos. Vuelve a Driver para consultar el estado.'}
            </p>
            <button type="button" className="boton" onClick={() => finalizar(false)}>
              {t.continuar}
            </button>
          </>
        ) : (
          <AltaCobros
            idioma={idioma}
            alTerminar={() => {
              finalizar(true);
              void cargar();
            }}
          />
        )}
      </section>
    );
  }
  return (
    <section>
      <h1>{t.titulo}</h1>
      {hoy && (
        <>
          <h2>{t.hoy}</h2>
          <div className="metricas">
            <div>
              <span>{t.entregados}</span>
              <strong>{hoy.entregados}</strong>
              <small>
                {hoy.enCurso} {t.enCurso} · {hoy.cancelados} {t.cancelados}
              </small>
            </div>
            <div>
              <span>{t.ventas}</span>
              <strong>{formatearMonto(hoy.ventas, moneda, idioma)}</strong>
            </div>
            <div>
              <span>{t.regalos}</span>
              <strong>
                {hoy.regalos > 0 ? '−' : ''}
                {formatearMonto(hoy.regalos, moneda, idioma)}
              </strong>
            </div>
            <div>
              <span>{t.comision}</span>
              <strong>
                {hoy.comision > 0 ? '−' : ''}
                {formatearMonto(hoy.comision, moneda, idioma)}
              </strong>
            </div>
            <div className="metrica-fuerte">
              <span>{t.neto}</span>
              <strong>{formatearMonto(hoy.neto, moneda, idioma)}</strong>
            </div>
          </div>
        </>
      )}
      {comision && <TuComision comision={comision} idioma={idioma} t={t} />}
      {mes && comision && (
        <Comparar mes={mes} pb={comision.pb} idioma={idioma} t={t} moneda={moneda} />
      )}
      <div className="saldo">
        <span>{t.saldo}</span>
        <strong>{formatearDolares(d.saldo, idioma)}</strong>
      </div>
      {d.retirosEnProceso?.length ? (
        <div className="tarjeta-form" aria-label={t.enProcesoTitulo}>
          <h2>{t.enProcesoTitulo}</h2>
          <ul>
            {d.retirosEnProceso.map((r) => (
              <li key={r.id}>
                {formatearDolares(r.monto, idioma)} · <strong>{t.enProceso}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {usuario.rol === 'repartidor' && d.retiroPorGerente !== false ? (
        <p className="tarjeta-form" data-testid="retiro-local">
          {idioma === 'en'
            ? 'Check your city in Divoox Driver, then open Wallet for local payouts.'
            : 'Verifica tu ciudad en Divoox Driver y abre Billetera para consultar cómo retirar en tu zona.'}
        </p>
      ) : d.pagosActivos && d.retirosActivos === false ? (
        <p className="tarjeta-form">{t.pausa}</p>
      ) : !d.pagosActivos ? (
        <div className="tarjeta-form">
          <p>{t.conectarAyuda}</p>
          {dandoDeAlta ? (
            <AltaCobros idioma={idioma} alTerminar={() => void cargar()} />
          ) : (
            <button type="button" className="boton" onClick={() => setDandoDeAlta(true)}>
              {d.cuentaConectada ? t.continuar : t.conectar}
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={retirar} className="tarjeta-form fila-botones">
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo" style={{ flex: 1 }}>
            <span>{t.monto}</span>
            <input
              inputMode="decimal"
              value={monto}
              onChange={(e) => b.cambiar('monto', e.target.value)}
              placeholder="0.00"
            />
            <small className="pista">{t.minimo}</small>
          </label>
          <button type="submit" className="boton">
            {t.retirar}
          </button>
        </form>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="ok" role="status">
          {aviso}
        </p>
      )}
      <h2>{t.movimientos}</h2>
      {d.movimientos.length === 0 ? (
        <p>{t.vacio}</p>
      ) : (
        <ul className="lista">
          {d.movimientos.map((m) => {
            const nombre = nombrarMovimiento(m, idioma);
            return (
              <li key={m.id}>
                <div className="lista-texto">
                  <strong>
                    {nombre?.titulo ??
                      (m.origen ? t.origenes[m.origen] : undefined) ??
                      t.conceptos[m.concepto] ??
                      m.concepto}
                  </strong>
                  {nombre?.explicacion ? <span>{nombre.explicacion}</span> : null}
                  <span>
                    {/* Igual que en la billetera del repartidor: «13 oct, 19:27», sin segundos. */}
                    {new Date(`${m.fecha.replace(' ', 'T')}Z`).toLocaleString(idioma, {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {m.pedidoId ? ` · ${t.pedido} #${m.pedidoId.slice(0, 4).toUpperCase()}` : ''}
                  </span>
                </div>
                <strong className={m.monto < 0 ? 'negativo' : 'positivo'}>
                  {formatearDolares(Math.abs(m.monto), idioma).replace(
                    /^/,
                    m.monto < 0 ? '−' : '+',
                  )}
                </strong>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** C-COMISION-10-13: lo que manda el servidor sobre la comisión que rige hoy. */
type ComisionVista = {
  pb: number;
  etapa: 'arranque' | 'publicidad' | 'fija';
  cambiaEn: string | null;
};

const pctComision = (pb: number, idioma: Idioma) =>
  `${(pb / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-US')}${idioma === 'en' ? '%' : ' %'}`;

/** Tu comisión, en palabras: 10 % los tres primeros meses y 13 % después (3 % a publicidad). */
function TuComision({
  comision,
  idioma,
  t,
}: {
  comision: ComisionVista;
  idioma: Idioma;
  t: (typeof T)['es'];
}) {
  const fecha = comision.cambiaEn
    ? new Date(comision.cambiaEn).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;
  return (
    <section className="tarjeta" aria-label={t.comisionTitulo} data-testid="tu-comision">
      <h2>
        {t.comisionTitulo}: {pctComision(comision.pb, idioma)}
      </h2>
      {/* C-COMISION-ZONA-FIJA: en una zona de comisión fija no se habla de tres meses ni del 13 %. */}
      {comision.etapa === 'fija' ? (
        <p>{t.comisionFija(pctComision(comision.pb, idioma))}</p>
      ) : (
        <>
          <p>{comision.etapa === 'arranque' ? t.comisionArranque(fecha) : t.comisionPublicidad}</p>
          <p className="ayuda">{t.comisionPorQue}</p>
        </>
      )}
    </section>
  );
}

/**
 * «Cuánto te queda con Divoox y con otras apps», con las ventas reales del restaurante de los
 * últimos 30 días (o con 1.000 dólares de ejemplo si todavía no vendió). Candado C-COMPARA-REST.
 */
function Comparar({
  mes,
  pb,
  idioma,
  t,
  moneda,
}: {
  mes: { ventas: number; regalos: number; pedidos: number };
  pb: number;
  idioma: Idioma;
  t: (typeof T)['es'];
  moneda: string;
}) {
  const conVentas = mes.ventas > 0;
  // C-COMISION-10-13: Divoox con la comisión que rige de verdad; las otras apps en su plan más básico.
  const c = compararConOtras(
    conVentas ? mes.ventas : 100000,
    conVentas ? mes.regalos : 0,
    'inicial',
    undefined,
    pb,
  );
  const $ = (x: number) => formatearMonto(x, moneda, idioma);
  const equivalentes = planesEquivalentes('inicial');
  const filas: [string, number, boolean][] = [
    [t.conTumbite(pctComision(pb, idioma)), c.tumbite, true],
    [`DoorDash ${equivalentes.doordash}`, c.doordash, false],
    [`Uber Eats ${equivalentes.ubereats}`, c.ubereats, false],
  ];
  return (
    <section className="tarjeta comparar" aria-label={t.comparaTitulo}>
      <h2>{t.comparaTitulo}</h2>
      <p>{conVentas ? t.comparaMes(mes.pedidos) : t.comparaEjemplo}</p>
      <ul>
        {filas.map(([nombre, monto, propio]) => (
          <li key={nombre} className={propio ? 'propio' : undefined}>
            <span>{nombre}</span>
            <strong>{$(monto)}</strong>
          </li>
        ))}
      </ul>
      <p className="comparar-resultado">
        {t.masQue($(c.tumbite - c.doordash), $(c.tumbite - c.ubereats))}
      </p>
      <p className="ayuda">{t.fuente}</p>
    </section>
  );
}
