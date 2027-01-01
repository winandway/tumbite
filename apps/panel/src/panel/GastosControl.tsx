import { useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { palabra } from './diseno/palabras';
import { useHora } from './horario';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: quiere ver casi en tiempo real lo que debe) — todos los
 * países. La primera parte de «Gastos»: cuánto va el mes, qué necesita atención, cada proveedor con su
 * dato y de dónde sale, y lo próximo que se cobra. Solo mira: aquí no se paga ni se frena nada. Lo que
 * no se sabe dice «Sin dato», nunca cero. Los gastos van en rojo.
 */
export type Pago = { estado: 'pagado' | 'pendiente' | 'rechazado'; fecha: string; usd: number };
export type FilaGasto = {
  id: string;
  nombre?: string;
  tipo: 'proveedor' | 'fijo';
  estado: 'ok' | 'falta_permiso' | 'error' | 'anotado';
  fuente: 'oficial' | 'contador' | 'estimacion' | 'anotado';
  mesUsd: number | null;
  medidoDesde?: string;
  hoyUsd: number | null;
  saldoUsd?: number;
  debeUsd?: number;
  proximo?: { fecha: string; usd: number | null };
  tarjeta?: string;
  topeUsd?: number;
  ultimoPago?: Pago;
  pagoRechazado: boolean;
  leidoEn?: string;
  guardado?: boolean;
  mapas?: { tipo: string; cantidad: number; gratis: number; usd: number }[];
};
export type Atencion = {
  tipo: 'rechazado' | 'tope' | 'saldo' | 'doble' | 'cobro';
  id: string;
  nombre?: string;
  nivel?: number;
  usd: number | null;
  contraUsd?: number;
  fecha?: string;
  tarjeta?: string;
};
export type ControlGastos = {
  mes: string;
  totalUsd: number;
  estimadoUsd: number;
  sinDato: string[];
  filas: FilaGasto[];
  atencion: Atencion[];
};

const T = {
  es: {
    va: 'Lo que va del mes',
    incluye: (x: string) => `Incluye ${x} estimados con la tarifa oficial.`,
    falta: (x: string) => `Falta sumar: ${x}. Su dato todavía no llega.`,
    completo: 'Están todos los proveedores.',
    atencion: 'Necesita atención',
    nada: 'Todo al día.',
    etiquetas: {
      rechazado: 'Pago rechazado',
      tope: 'Tope',
      saldo: 'Saldo bajo',
      doble: 'Más de lo normal',
      cobro: 'Se cobra pronto',
    },
    detalle: {
      rechazado: (m: string) => `El pago de ${m} no pasó.`,
      tope: (n: number, m: string, c: string) => `Llegó al ${n} % de su tope: van ${m} de ${c}.`,
      saldo: (m: string) => `Quedan ${m}.`,
      doble: (m: string, c: string) => `Hoy van ${m}. Un día normal son ${c}.`,
      cobro: (f: string, m: string) => `El ${f}: ${m}.`,
    },
    porProveedor: 'Por proveedor',
    filtros: {
      todos: 'Todos',
      ok: 'Conectados',
      falta: 'Por conectar',
      anotado: 'Anotados a mano',
    },
    columnas: {
      servicio: 'Servicio',
      mes: 'Este mes',
      tarjeta: 'Tarjeta',
      dato: 'De dónde sale',
      tope: 'Tope al mes',
      pago: 'Último pago',
    },
    sinDato: 'Sin dato',
    porDefinir: 'Por definir',
    sinAnotar: 'Sin anotar',
    estados: {
      ok: 'Conectado',
      falta_permiso: 'Falta permiso',
      error: 'No contestó',
      anotado: 'Anotado a mano',
    },
    fuentes: {
      oficial: 'Lo dice el proveedor',
      contador: 'Contador propio por tarifa',
      estimacion: 'Estimación con la tarifa oficial',
      anotado: 'Gasto fijo',
    },
    leido: (f: string) => `Leído: ${f}`,
    guardado: (f: string) => `Último dato: ${f}`,
    saldo: (m: string) => `Saldo: ${m}`,
    debe: (m: string) => `Por cobrar: ${m}`,
    desde: (f: string) => `Medido desde el ${f}`,
    termina: (x: string) => (x === 'PayPal' ? 'PayPal' : `Termina en ${x}`),
    pagos: { pagado: 'Pagado', pendiente: 'Pendiente', rechazado: 'Rechazado' },
    proximos: 'Próximos cobros',
    sinProximos: 'Ninguna fecha anotada. Se anotan abajo, en «Tarifas, fijos y facturas».',
    colProximos: ['Cuándo', 'Servicio', 'Monto'],
    porMedir: 'Por medir',
    avisa: 'Cómo avisa',
    avisos: [
      'Por correo, una sola vez por cada cosa. Lo urgente va también por mensaje de texto.',
      'Al 50, 80 y 100 % del tope de cada servicio.',
      'Tres días antes de un cobro.',
      'El mismo día, si un servicio va por el doble de lo normal.',
      'Cuando un pago no pasa o un saldo está por acabarse.',
    ],
    mapas: 'Mapas de Google, estimado',
    mapasNota:
      'Sale de nuestros contadores por la tarifa oficial. El cobro real puede ser mayor: no se cuentan el lugar que la persona elige, las búsquedas de lugares cercanos ni los mapas de la web.',
    colMapas: ['Consulta', 'Este mes', 'Gratis al mes', 'Costo'],
    tiposMapa: {
      rutas: 'Rutas por calles',
      llegada: 'Hora de llegada con tráfico',
      sugerencias: 'Sugerencias de direcciones',
    },
    nombres: {
      meta_ads: 'Anuncios de Meta',
      whatsapp: 'WhatsApp de Meta',
      google_cloud: 'Google Cloud',
      cloudflare: 'Cloudflare',
      fal: 'fal',
      deepseek: 'Inteligencia artificial',
      elevenlabs: 'ElevenLabs',
      smsmasivo: 'SMS Masivo',
      twilio: 'Twilio',
    },
    para: {
      meta_ads: 'Facebook e Instagram',
      whatsapp: 'Códigos, avisos y soporte',
      google_cloud: 'Mapas y direcciones',
      cloudflare: 'Servidores, por uso',
      fal: 'Imágenes, prepago',
      deepseek: 'Respuestas de Camila, prepago',
      elevenlabs: 'Voces de los videos',
      smsmasivo: 'Mensajes de texto a Venezuela',
      twilio: 'Mensajes de texto y llamadas',
    },
  },
  en: {
    va: 'This month so far',
    incluye: (x: string) => `Includes ${x} estimated from the official rate.`,
    falta: (x: string) => `Not included yet: ${x}. Their figures haven’t come in.`,
    completo: 'Every provider is included.',
    atencion: 'Needs attention',
    nada: 'Everything is up to date.',
    etiquetas: {
      rechazado: 'Payment declined',
      tope: 'Limit',
      saldo: 'Low balance',
      doble: 'Above normal',
      cobro: 'Due soon',
    },
    detalle: {
      rechazado: (m: string) => `The ${m} payment didn’t go through.`,
      tope: (n: number, m: string, c: string) => `Reached ${n}% of its limit: ${m} of ${c}.`,
      saldo: (m: string) => `${m} left.`,
      doble: (m: string, c: string) => `${m} today. A normal day is ${c}.`,
      cobro: (f: string, m: string) => `On ${f}: ${m}.`,
    },
    porProveedor: 'By provider',
    filtros: { todos: 'All', ok: 'Connected', falta: 'To connect', anotado: 'Entered by hand' },
    columnas: {
      servicio: 'Service',
      mes: 'This month',
      tarjeta: 'Card',
      dato: 'Where it comes from',
      tope: 'Monthly limit',
      pago: 'Last payment',
    },
    sinDato: 'No data',
    porDefinir: 'Not set',
    sinAnotar: 'Not entered',
    estados: {
      ok: 'Connected',
      falta_permiso: 'Needs permission',
      error: 'No answer',
      anotado: 'Entered by hand',
    },
    fuentes: {
      oficial: 'Reported by the provider',
      contador: 'Our own count at their rate',
      estimacion: 'Estimate at the official rate',
      anotado: 'Fixed cost',
    },
    leido: (f: string) => `Read: ${f}`,
    guardado: (f: string) => `Latest figure: ${f}`,
    saldo: (m: string) => `Balance: ${m}`,
    debe: (m: string) => `To be charged: ${m}`,
    desde: (f: string) => `Measured since ${f}`,
    termina: (x: string) => (x === 'PayPal' ? 'PayPal' : `Ending in ${x}`),
    pagos: { pagado: 'Paid', pendiente: 'Pending', rechazado: 'Declined' },
    proximos: 'Upcoming charges',
    sinProximos: 'No dates entered. Add them below, in “Rates, fixed costs and invoices.”',
    colProximos: ['When', 'Service', 'Amount'],
    porMedir: 'To be measured',
    avisa: 'How it alerts you',
    avisos: [
      'By email, once per event. Urgent ones also go by text message.',
      'At 50, 80 and 100% of each service’s limit.',
      'Three days before a charge.',
      'The same day, if a service is running at twice its normal spend.',
      'When a payment fails or a balance is about to run out.',
    ],
    mapas: 'Google Maps, estimated',
    mapasNota:
      'From our own counters at the official rate. The actual charge may be higher: the place a person picks, nearby place searches and web maps are not counted.',
    colMapas: ['Request', 'This month', 'Free per month', 'Cost'],
    tiposMapa: {
      rutas: 'Street routes',
      llegada: 'Arrival time with traffic',
      sugerencias: 'Address suggestions',
    },
    nombres: {
      meta_ads: 'Meta ads',
      whatsapp: 'WhatsApp by Meta',
      google_cloud: 'Google Cloud',
      cloudflare: 'Cloudflare',
      fal: 'fal',
      deepseek: 'Artificial intelligence',
      elevenlabs: 'ElevenLabs',
      smsmasivo: 'SMS Masivo',
      twilio: 'Twilio',
    },
    para: {
      meta_ads: 'Facebook and Instagram',
      whatsapp: 'Codes, notices and support',
      google_cloud: 'Maps and addresses',
      cloudflare: 'Servers, by usage',
      fal: 'Images, prepaid',
      deepseek: 'Camila’s replies, prepaid',
      elevenlabs: 'Voices for videos',
      smsmasivo: 'Text messages to Venezuela',
      twilio: 'Text messages and calls',
    },
  },
};

/** El nombre de un proveedor conectado (lo usa también el editor). */
export const nombreProveedor = (id: string, idioma: Idioma) =>
  palabra(enIdioma(T, idioma).nombres, id);

/** Dólares como en un recibo: siempre con sus dos decimales. */
export const dinero = (n: number, idioma: Idioma) =>
  `$${n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

type Filtro = 'todos' | 'ok' | 'falta' | 'anotado';
const FILTROS: readonly Filtro[] = ['todos', 'ok', 'falta', 'anotado'];
const entra = (f: FilaGasto, x: Filtro) =>
  x === 'todos' || (x === 'falta' ? ['falta_permiso', 'error'].includes(f.estado) : f.estado === x);

export function GastosControl({ control, idioma }: { control: ControlGastos; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const h = useHora(idioma);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const m = (n: number) => dinero(n, idioma);
  const dia = (d: string) => h.fecha(`${d} 12:00:00`, null, 'fecha');
  const nombre = (x: { id: string; nombre?: string }) => x.nombre ?? palabra(t.nombres, x.id);
  const mayor = Math.max(...control.filas.map((f) => f.mesUsd ?? 0), 0.01);
  const visibles = control.filas.filter((f) => entra(f, filtro));
  const mapas = control.filas.find((f) => f.mapas)?.mapas;
  const proximos = control.filas
    .flatMap((f) => (f.proximo ? [{ f, ...f.proximo }] : []))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const detalle = (a: Atencion) => {
    const usd = a.usd === null ? t.porMedir : m(a.usd);
    const contra = m(a.contraUsd ?? 0);
    if (a.tipo === 'tope') return t.detalle.tope(a.nivel ?? 0, usd, contra);
    if (a.tipo === 'doble') return t.detalle.doble(usd, contra);
    if (a.tipo === 'cobro') return t.detalle.cobro(dia(a.fecha ?? ''), usd);
    return t.detalle[a.tipo](usd);
  };
  return (
    <div className="gastos-control" data-testid="gastos-control">
      <div className="gastos-dos">
        <div className="tarjeta-form">
          <h2>{t.va}</h2>
          <strong className="gastos-total" data-testid="gastos-control-total">
            {m(control.totalUsd)}
          </strong>
          <p className="gastos-nota" data-testid="gastos-sin-dato">
            {control.sinDato.length
              ? t.falta(
                  control.filas
                    .filter((f) => control.sinDato.includes(f.id))
                    .map(nombre)
                    .join(', '),
                )
              : t.completo}
          </p>
          {control.estimadoUsd ? (
            <p className="gastos-nota">{t.incluye(m(control.estimadoUsd))}</p>
          ) : null}
        </div>
        <div className="tarjeta-form" data-testid="gastos-atencion">
          <h2>{t.atencion}</h2>
          {control.atencion.length ? (
            <ul className="gastos-lista">
              {control.atencion.map((a) => (
                <li key={`${a.tipo}|${a.id}`}>
                  <span className={`gastos-etiqueta gastos-e-${a.tipo}`}>
                    {palabra(t.etiquetas, a.tipo)}
                  </span>{' '}
                  <strong>{nombre(a)}</strong>
                  <span className="gastos-nota">
                    {detalle(a)}
                    {a.tarjeta ? ` ${t.termina(a.tarjeta)}.` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status">{t.nada}</p>
          )}
        </div>
      </div>

      <div className="tarjeta-form">
        <div className="gastos-cabeza">
          <h2>{t.porProveedor}</h2>
          <AyudaAqui guia="provider-costs" idioma={idioma} />
        </div>
        <div className="gastos-filtros" role="group" aria-label={t.porProveedor}>
          {FILTROS.map((x) => (
            <button key={x} type="button" aria-pressed={filtro === x} onClick={() => setFiltro(x)}>
              {palabra(t.filtros, x)} ({control.filas.filter((f) => entra(f, x)).length})
            </button>
          ))}
        </div>
        <div className="tabla-scroll">
          <table className="gastos-tabla" data-testid="gastos-proveedores">
            <thead>
              <tr>
                <th scope="col">{t.columnas.servicio}</th>
                <th scope="col" className="gastos-num">
                  {t.columnas.mes}
                </th>
                <th scope="col">{t.columnas.dato}</th>
                <th scope="col">{t.columnas.tarjeta}</th>
                <th scope="col">{t.columnas.pago}</th>
                <th scope="col" className="gastos-num">
                  {t.columnas.tope}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} data-proveedor={f.id}>
                  <td>
                    <strong>{nombre(f)}</strong>
                    {f.tipo === 'proveedor' ? (
                      <span className="gastos-nota">{palabra(t.para, f.id)}</span>
                    ) : null}
                    {f.saldoUsd === undefined ? null : (
                      <span className="gastos-nota">{t.saldo(m(f.saldoUsd))}</span>
                    )}
                    {f.debeUsd ? <span className="gastos-nota">{t.debe(m(f.debeUsd))}</span> : null}
                  </td>
                  <td className="gastos-num">
                    {f.mesUsd === null ? (
                      <span className="gastos-nota">{t.sinDato}</span>
                    ) : (
                      <strong className="gastos-rojo">{m(f.mesUsd)}</strong>
                    )}
                    {f.mesUsd ? (
                      <span
                        className="gastos-barra"
                        aria-hidden="true"
                        style={{ width: `${Math.max(2, (f.mesUsd / mayor) * 100)}%` }}
                      />
                    ) : null}
                    {f.medidoDesde ? (
                      <span className="gastos-nota">{t.desde(dia(f.medidoDesde))}</span>
                    ) : null}
                  </td>
                  <td>
                    <span className={`gastos-etiqueta gastos-e-${f.estado}`}>
                      {palabra(t.estados, f.estado)}
                    </span>
                    {f.mesUsd !== null || f.saldoUsd !== undefined ? (
                      <span className="gastos-nota">{palabra(t.fuentes, f.fuente)}</span>
                    ) : null}
                    {f.leidoEn && (f.mesUsd !== null || f.saldoUsd !== undefined) ? (
                      <span className="gastos-nota">
                        {(f.guardado ? t.guardado : t.leido)(h.fecha(f.leidoEn))}
                      </span>
                    ) : null}
                  </td>
                  <td>{f.tarjeta ? t.termina(f.tarjeta) : t.sinAnotar}</td>
                  <td>
                    {f.pagoRechazado ? (
                      <span className="gastos-etiqueta gastos-e-rechazado">
                        {t.pagos.rechazado}
                      </span>
                    ) : f.ultimoPago ? (
                      palabra(t.pagos, f.ultimoPago.estado)
                    ) : (
                      t.sinAnotar
                    )}
                    {f.ultimoPago ? (
                      <span className="gastos-nota">
                        {dia(f.ultimoPago.fecha)}, {m(f.ultimoPago.usd)}
                      </span>
                    ) : null}
                  </td>
                  <td className="gastos-num">{f.topeUsd ? m(f.topeUsd) : t.porDefinir}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="gastos-dos">
        <div className="tarjeta-form" data-testid="gastos-proximos">
          <h2>{t.proximos}</h2>
          {proximos.length ? (
            <div className="tabla-scroll">
              <table className="gastos-tabla">
                <thead>
                  <tr>
                    {t.colProximos.map((c, i) => (
                      <th key={c} scope="col" className={i === 2 ? 'gastos-num' : undefined}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {proximos.map((p) => (
                    <tr key={p.f.id}>
                      <td>{dia(p.fecha)}</td>
                      <td>{nombre(p.f)}</td>
                      <td className="gastos-num gastos-rojo">
                        {p.usd === null ? t.porMedir : m(p.usd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>{t.sinProximos}</p>
          )}
        </div>
        <div className="tarjeta-form">
          <h2>{t.avisa}</h2>
          <ul>
            {t.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      </div>

      {mapas ? (
        <div className="tarjeta-form" data-testid="gastos-mapas">
          <h2>{t.mapas}</h2>
          <div className="tabla-scroll">
            <table className="gastos-tabla">
              <thead>
                <tr>
                  {t.colMapas.map((c, i) => (
                    <th key={c} scope="col" className={i ? 'gastos-num' : undefined}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mapas.map((l) => (
                  <tr key={l.tipo}>
                    <td>{palabra(t.tiposMapa, l.tipo)}</td>
                    <td className="gastos-num">
                      {l.cantidad.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}
                    </td>
                    <td className="gastos-num">
                      {l.gratis.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}
                    </td>
                    <td className="gastos-num gastos-rojo">{m(l.usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="gastos-nota">{t.mapasNota}</p>
        </div>
      ) : null}
    </div>
  );
}
