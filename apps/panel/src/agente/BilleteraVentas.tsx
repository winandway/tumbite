import type { Idioma } from '@tumbite/compartido';

/**
 * C-BILLETERA-GERENTE (13 dic 2026, Richard): la billetera de ventas del Gerente de Zona, en su panel
 * («Mi caja») y en la ficha del Gerente del superadmin. Lo cobrado en dólares y en bolívares (cada venta
 * con su tasa BCV fijada), lo ya entregado a Divoox, lo que tiene en su poder y venta por venta.
 */
export type Movimiento = {
  id: string;
  tipo: 'venta' | 'venta_comercio' | 'entrega';
  fecha: string;
  persona: string | null;
  usd: number;
  moneda: 'USD' | 'VES';
  bs: number | null;
  tasa: number | null;
  medio: 'efectivo' | 'pago_movil' | null;
  anulada: boolean;
  referencia: string | null;
};
export type Billetera = {
  prepago: boolean;
  cobrado: { usd: number; bs: number; usdDeBs: number; ventas: number };
  entregado: { usd: number; bs: number; usdDeBs: number };
  enSuPoder: { usd: number; bs: number };
  debe: number;
  cuadre: { ventasUsd: number; libroUsd: number; cuadra: boolean; descuadradas: string[] };
  movimientos: Movimiento[];
};

export const TEXTOS_BILLETERA = {
  es: {
    introUsd: 'Lo que cobraste por vender saldo, venta por venta.',
    introEquipoUsd: 'Lo que este Gerente cobró por vender saldo, venta por venta.',
    titulo: 'Billetera de ventas',
    intro:
      'Lo que cobraste por vender saldo, en la moneda en que te pagaron. Cada venta en bolívares guarda su tasa BCV.',
    introEquipo:
      'Lo que este Gerente cobró por vender saldo, en la moneda en que le pagaron, con la tasa BCV de cada venta.',
    enSuPoder: 'En tu poder',
    enSuPoderEquipo: 'En su poder',
    dolares: 'En dólares',
    bolivares: 'En bolívares',
    equivale: (usd: string) => `Equivale a ${usd} de saldo`,
    entregado: 'Ya entregado a Divoox',
    debe: 'Debe a Divoox',
    prepago: 'Su saldo para vender es prepago: lo cobrado ya es suyo.',
    cuadra: 'Cuadra con el libro.',
    noCuadra: (n: number) =>
      `No cuadra con el libro: ${n} ${n === 1 ? 'venta' : 'ventas'} con los bolívares distintos a su tasa. Avisa a Divoox.`,
    movimientos: 'Movimiento venta por venta',
    fecha: 'Fecha',
    detalle: 'Detalle',
    saldo: 'Saldo',
    cobrado: 'Cobrado',
    medio: 'Medio',
    venta: 'Venta',
    ventaComercio: 'Venta a comercio',
    entrega: 'Entrega a Divoox',
    efectivo: 'Efectivo',
    pagoMovil: 'Pago móvil',
    anulada: 'anulada',
    tasa: (t: string) => `tasa ${t}`,
    sinMovimientos: 'Todavía no hay ventas.',
  },
  en: {
    titulo: 'Sales wallet',
    introUsd: 'What you collected for selling balance, sale by sale.',
    introEquipoUsd: 'What this Manager collected for selling balance, sale by sale.',
    intro:
      'What you collected for selling balance, in the currency you were paid. Every sale in bolívares keeps its BCV rate.',
    introEquipo:
      'What this Manager collected for selling balance, in the currency they were paid, with the BCV rate of each sale.',
    enSuPoder: 'In your hands',
    enSuPoderEquipo: 'In their hands',
    dolares: 'In dollars',
    bolivares: 'In bolívares',
    equivale: (usd: string) => `Worth ${usd} of balance`,
    entregado: 'Already handed to Divoox',
    debe: 'Owes Divoox',
    prepago: 'Their selling balance is prepaid: what they collect is already theirs.',
    cuadra: 'Matches the ledger.',
    noCuadra: (n: number) =>
      `Does not match the ledger: ${n} ${n === 1 ? 'sale' : 'sales'} with bolívares that differ from their rate. Tell Divoox.`,
    movimientos: 'Sale by sale',
    fecha: 'Date',
    detalle: 'Detail',
    saldo: 'Balance',
    cobrado: 'Collected',
    medio: 'Method',
    venta: 'Sale',
    ventaComercio: 'Sale to a business',
    entrega: 'Handed to Divoox',
    efectivo: 'Cash',
    pagoMovil: 'Mobile payment',
    anulada: 'voided',
    tasa: (t: string) => `rate ${t}`,
    sinMovimientos: 'No sales yet.',
  },
};

const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fechaCorta = (f: string, idioma: Idioma) => {
  const d = new Date(f.includes('T') ? f : `${f.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? f
    : d.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
};

export function BilleteraVentas({
  datos,
  idioma,
  dinero,
  delEquipo = false,
}: {
  datos: Billetera | null | undefined;
  idioma: Idioma;
  dinero: (c: number) => string;
  /** En la ficha del superadmin: «su» en vez de «tu». */
  delEquipo?: boolean;
}) {
  if (!datos || !datos.cobrado || !Array.isArray(datos.movimientos)) return null;
  const t = TEXTOS_BILLETERA[idioma === 'en' ? 'en' : 'es'];
  const conBs = datos.cobrado.bs > 0 || datos.entregado.bs > 0;
  // C-BILLETERA-GANANCIAS: los bolívares solo existen donde la ciudad cobra en bolívares (allí el saldo
  // es prepago); un Gerente de Estados Unidos no ve ni la casilla ni la tasa BCV.
  const enBolivares = conBs || datos.prepago;
  return (
    <section className="agente-billetera" data-testid="agente-billetera">
      <h2>{t.titulo}</h2>
      <p className="pista">
        {enBolivares
          ? delEquipo
            ? t.introEquipo
            : t.intro
          : delEquipo
            ? t.introEquipoUsd
            : t.introUsd}
      </p>
      <div className="agente-tarjetas">
        <div className="agente-tarjeta" data-testid="billetera-usd">
          <span>
            {delEquipo ? t.enSuPoderEquipo : t.enSuPoder} · {t.dolares}
          </span>
          <strong>{dinero(datos.enSuPoder.usd)}</strong>
          <small>
            {t.cobrado}: {dinero(datos.cobrado.usd)} · {t.entregado}: {dinero(datos.entregado.usd)}
          </small>
        </div>
        {enBolivares ? (
          <div className="agente-tarjeta" data-testid="billetera-bs">
            <span>
              {delEquipo ? t.enSuPoderEquipo : t.enSuPoder} · {t.bolivares}
            </span>
            <strong>{bsTexto(datos.enSuPoder.bs, idioma)}</strong>
            <small>
              {t.cobrado}: {bsTexto(datos.cobrado.bs, idioma)}
              {conBs ? ` · ${t.equivale(dinero(datos.cobrado.usdDeBs))}` : ''}
            </small>
            {datos.entregado.bs > 0 ? (
              <small>
                {t.entregado}: {bsTexto(datos.entregado.bs, idioma)}
              </small>
            ) : null}
          </div>
        ) : null}
        <div className="agente-tarjeta" data-testid="billetera-debe">
          <span>{t.debe}</span>
          <strong>{dinero(datos.debe)}</strong>
          {datos.prepago ? <small>{t.prepago}</small> : null}
        </div>
      </div>
      <p
        className={datos.cuadre.cuadra ? 'agente-aviso exito' : 'agente-aviso'}
        role="status"
        data-testid="billetera-cuadre"
      >
        {datos.cuadre.cuadra ? t.cuadra : t.noCuadra(Math.max(1, datos.cuadre.descuadradas.length))}
      </p>
      <h3>{t.movimientos}</h3>
      {datos.movimientos.length ? (
        <div className="tabla-envoltura">
          <table className="tabla" data-testid="billetera-movimientos">
            <thead>
              <tr>
                <th>{t.fecha}</th>
                <th>{t.detalle}</th>
                <th>{t.saldo}</th>
                <th>{t.cobrado}</th>
                <th>{t.medio}</th>
              </tr>
            </thead>
            <tbody>
              {datos.movimientos.map((m) => (
                <tr key={m.id} className={m.anulada ? 'tachada' : undefined}>
                  <td>{fechaCorta(m.fecha, idioma)}</td>
                  <td>
                    {m.tipo === 'entrega'
                      ? `${t.entrega}${m.referencia ? ` · ${m.referencia}` : ''}`
                      : `${m.tipo === 'venta' ? t.venta : t.ventaComercio}${m.persona ? ` · ${m.persona}` : ''}`}
                    {m.anulada ? ` (${t.anulada})` : ''}
                  </td>
                  <td>{dinero(m.usd)}</td>
                  <td>
                    {m.moneda === 'VES' && m.bs != null
                      ? `${bsTexto(m.bs, idioma)}${m.tasa ? ` · ${t.tasa(m.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE'))}` : ''}`
                      : dinero(m.usd)}
                  </td>
                  <td>
                    {m.medio === 'pago_movil'
                      ? t.pagoMovil
                      : m.medio === 'efectivo'
                        ? t.efectivo
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="pista">{t.sinMovimientos}</p>
      )}
    </section>
  );
}
