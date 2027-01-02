import { useEffect, useState } from 'react';
import { type Idioma, almacenNavegador, enIdioma, useBorrador } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { palabra } from './diseno/palabras';
import { useHora } from './horario';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: quiere ver casi en tiempo real lo que debe) — todos los
 * países. La primera parte de «Gastos»: cuánto va el mes, qué necesita atención, cada proveedor con su
 * dato y de dónde sale, y lo próximo que se cobra. Solo mira: aquí no se paga ni se frena nada. Lo que
 * no se sabe dice «Falta», nunca cero. El tope se cambia en su celda. Los gastos van en rojo.
 */
export type Pago = { estado: 'pagado' | 'pendiente' | 'rechazado'; fecha: string; usd: number };
export type FilaGasto = {
  id: string;
  nombre?: string;
  tipo: 'proveedor' | 'fijo';
  estado: 'ok' | 'esperando' | 'falta_permiso' | 'error' | 'anotado';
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
  /** El gasto del mes solo cubre estos días. */
  parcial?: { desde: string; hasta: string };
  /** Cuentas que contestaron sin ningún renglón: no están en el gasto del mes. */
  cuentasSinDato?: number;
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
  /** Pagos de una sola vez de este mes: van aparte, no en el total. */
  unaVez?: { nombre: string; usd: number | null }[];
  filas: FilaGasto[];
  atencion: Atencion[];
};

const T = {
  es: {
    incluye: (x: string) => `Incluye ${x} estimados con la tarifa oficial.`,
    falta: (x: string) => `Falta sumar: ${x}. Su dato todavía no llega.`,
    soloEstimado: (x: string) => `${x} (solo va una estimación)`,
    sinRenglones: (n: number) =>
      n === 1
        ? 'Una de sus cuentas no trajo renglones: no está sumada.'
        : `${n} de sus cuentas no trajeron renglones: no están sumadas.`,
    mayor: (x: string, n: number) => `${x} es el ${n} % de lo que va del mes.`,
    unaVez: (x: string) => `Aparte, pagos de una sola vez: ${x}.`,
    lectura: (f: string) => `Última lectura: ${f}`,
    sinLectura: 'Todavía no hay ninguna lectura.',
    atencion: 'Necesita atención',
    nada: 'Todo al día.',
    etiquetas: {
      rechazado: 'Pago rechazado',
      tope: 'Tope',
      saldo: 'Saldo bajo',
      doble: 'Más de lo normal',
      cobro: 'Se cobra pronto',
      sin_tope: 'Sin tope',
    },
    detalle: {
      rechazado: (m: string) => `El pago de ${m} no pasó.`,
      rechazado_sin: 'El último pago no pasó.',
      tope: (n: number, m: string, c: string) => `Llegó al ${n} % de su tope: van ${m} de ${c}.`,
      saldo: (m: string) => `Quedan ${m}.`,
      doble: (m: string, c: string) => `Hoy van ${m}. Un día normal son ${c}.`,
      cobro: (f: string, m: string) => `El ${f}: ${m}.`,
      sin_tope: (m: string) => `Van ${m}. Ponle un tope en la tabla y avisa antes de llegar.`,
    },
    porProveedor: 'Por proveedor',
    filtros: {
      todos: 'Todos',
      ok: 'Conectado',
      falta: 'Falta permiso',
      anotado: 'Anotado a mano',
    },
    columnas: {
      servicio: 'Servicio',
      tarjeta: 'Tarjeta',
      dato: 'De dónde sale el dato',
      tope: 'Tope al mes',
    },
    sinDato: 'Falta',
    porDefinir: 'Por definir',
    sinAnotar: 'Sin anotar',
    editarTope: (x: string) => `Cambiar el tope de ${x}`,
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    topeMal: 'No se pudo guardar. Revisa el monto e inténtalo de nuevo.',
    origen: {
      oficial: 'Conexión directa',
      contador: 'Contador propio por tarifa',
      estimacion: 'Estimado con nuestros contadores',
      esperando: 'Encendido, esperando el primer dato',
      falta_permiso: 'Falta un permiso de lectura',
      error: 'No contestó',
      anotado: 'Anotado a mano',
    },
    leido: (f: string) => `Leído: ${f}`,
    parcial: (a: string, b: string) => `Parcial: con datos del ${a} al ${b}.`,
    guardado: (f: string) => `Último dato: ${f}`,
    saldo: (m: string) => `Saldo: ${m}`,
    debe: (m: string) => `Por cobrar: ${m}`,
    consumido: 'Es lo consumido en el mes, no lo pagado. Lo por cobrar va aparte y no se suma.',
    desde: (f: string) => `Medido desde el ${f}`,
    termina: (x: string) => (x === 'PayPal' ? 'Se paga con PayPal' : `Tarjeta ${x}`),
    pagos: { pagado: 'Pagado', pendiente: 'Pendiente', rechazado: 'Rechazado' },
    proximos: 'Próximos cobros',
    sinProximos: 'Ninguna fecha anotada. Se anotan abajo, en «Tarifas, fijos y facturas».',
    colProximos: ['Cuándo', 'Servicio', 'Monto'],
    porMedir: 'Por medir',
    vencido: 'Vencido',
    alLimite: 'Al llegar al límite',
    alLimiteNota: 'Cobra cada vez que se junta el monto',
    porConectar: 'Por conectar',
    avisa: 'Cómo avisa',
    avisos: [
      'Por correo, una sola vez por cada cosa. Lo urgente va también por mensaje de texto, tres al día como mucho.',
      'También al celular o la computadora de quien encendió «Avisarme también fuera del panel».',
      'Al 50, 80 y 100 % del tope de cada servicio.',
      'Tres días antes de un cobro.',
      'El mismo día, si un servicio va por el doble de lo normal.',
      'Cuando un pago no pasa o un saldo está por acabarse.',
    ],
    alDia: 'Qué tan al día está cada dato',
    frescura: [
      'Mensajes, mapas y Camila: al momento, con nuestros contadores.',
      'WhatsApp, voces y compilaciones: al abrir esta pantalla y cada hora.',
      'Anuncios, imágenes y Cloudflare: igual, cuando tengan su permiso.',
      'Google Cloud: su factura llega con horas de atraso, a veces más de un día. Mientras tanto se estima con nuestro contador.',
      'Lo anotado a mano: cuando alguien del equipo lo cambia.',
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
      expo: 'Expo',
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
      expo: 'Compilación de las apps',
      smsmasivo: 'Mensajes de texto a Venezuela',
      twilio: 'Mensajes de texto y llamadas',
    },
  },
  en: {
    incluye: (x: string) => `Includes ${x} estimated from the official rate.`,
    falta: (x: string) => `Not included yet: ${x}. Their figures haven’t come in.`,
    soloEstimado: (x: string) => `${x} (only an estimate is included)`,
    sinRenglones: (n: number) =>
      n === 1
        ? 'One of its accounts returned no line items: it is not included.'
        : `${n} of its accounts returned no line items: they are not included.`,
    mayor: (x: string, n: number) => `${x} makes up ${n}% of this month so far.`,
    unaVez: (x: string) => `Separately, one-time payments: ${x}.`,
    lectura: (f: string) => `Last read: ${f}`,
    sinLectura: 'Nothing has been read yet.',
    atencion: 'Needs attention',
    nada: 'Everything is up to date.',
    etiquetas: {
      rechazado: 'Payment declined',
      tope: 'Limit',
      saldo: 'Low balance',
      doble: 'Above normal',
      cobro: 'Due soon',
      sin_tope: 'No limit',
    },
    detalle: {
      rechazado: (m: string) => `The ${m} payment didn’t go through.`,
      rechazado_sin: 'The last payment didn’t go through.',
      tope: (n: number, m: string, c: string) => `Reached ${n}% of its limit: ${m} of ${c}.`,
      saldo: (m: string) => `${m} left.`,
      doble: (m: string, c: string) => `${m} today. A normal day is ${c}.`,
      cobro: (f: string, m: string) => `On ${f}: ${m}.`,
      sin_tope: (m: string) =>
        `${m} so far. Set a limit in the table and you’ll be alerted before reaching it.`,
    },
    porProveedor: 'By provider',
    filtros: {
      todos: 'All',
      ok: 'Connected',
      falta: 'Needs permission',
      anotado: 'Entered by hand',
    },
    columnas: {
      servicio: 'Service',
      tarjeta: 'Card',
      dato: 'Where the figure comes from',
      tope: 'Monthly limit',
    },
    sinDato: 'Missing',
    porDefinir: 'Not set',
    sinAnotar: 'Not entered',
    editarTope: (x: string) => `Change the limit for ${x}`,
    guardar: 'Save',
    cancelar: 'Cancel',
    topeMal: 'Couldn’t save. Check the amount and try again.',
    origen: {
      oficial: 'Direct connection',
      contador: 'Our own count at their rate',
      estimacion: 'Estimated from our counters',
      esperando: 'On, waiting for the first figure',
      falta_permiso: 'Needs read permission',
      error: 'No answer',
      anotado: 'Entered by hand',
    },
    leido: (f: string) => `Read: ${f}`,
    parcial: (a: string, b: string) => `Partial: data from ${a} to ${b}.`,
    guardado: (f: string) => `Latest figure: ${f}`,
    saldo: (m: string) => `Balance: ${m}`,
    debe: (m: string) => `To be charged: ${m}`,
    consumido:
      'This is what was used this month, not what was paid. The amount due is separate and not added.',
    desde: (f: string) => `Measured since ${f}`,
    termina: (x: string) => (x === 'PayPal' ? 'Paid with PayPal' : `Card ${x}`),
    pagos: { pagado: 'Paid', pendiente: 'Pending', rechazado: 'Declined' },
    proximos: 'Upcoming charges',
    sinProximos: 'No dates entered. Add them below, in “Rates, fixed costs and invoices.”',
    colProximos: ['When', 'Service', 'Amount'],
    porMedir: 'To be measured',
    vencido: 'Overdue',
    alLimite: 'On reaching the threshold',
    alLimiteNota: 'Charges each time the amount builds up',
    porConectar: 'Not connected',
    avisa: 'How it alerts you',
    avisos: [
      'By email, once per event. Urgent ones also go by text message, three a day at most.',
      'Also on the phone or computer of anyone who turned on “Also notify me outside the dashboard.”',
      'At 50, 80 and 100% of each service’s limit.',
      'Three days before a charge.',
      'The same day, if a service is running at twice its normal spend.',
      'When a payment fails or a balance is about to run out.',
    ],
    alDia: 'How current each figure is',
    frescura: [
      'Messages, maps and Camila: right away, from our own counters.',
      'WhatsApp, voices and builds: when you open this screen and every hour.',
      'Ads, images and Cloudflare: the same, once they have permission.',
      'Google Cloud: its bill arrives hours late, sometimes more than a day. Until then it is estimated from our counter.',
      'Entered by hand: when someone on the team changes it.',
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
      expo: 'Expo',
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
      expo: 'App builds',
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
  x === 'todos' ||
  (x === 'falta'
    ? f.estado === 'falta_permiso'
    : x === 'ok'
      ? f.estado === 'ok' || f.estado === 'error' || f.estado === 'esperando'
      : f.estado === x);

type GuardarTope = (f: FilaGasto, usd: number | undefined) => Promise<void>;

/** El tope se cambia en su misma celda. Vacío = sin tope. Lo que quedó a medio escribir vuelve abierto. */
function CeldaTope({
  fila,
  nombre,
  idioma,
  guardar,
}: {
  fila: FilaGasto;
  nombre: string;
  idioma: Idioma;
  guardar: GuardarTope;
}) {
  const t = enIdioma(T, idioma);
  const guardado = fila.topeUsd ? String(fila.topeUsd) : '';
  const b = useBorrador({
    formulario: `gastos-tope-${fila.id}`,
    cuenta: 'superadmin',
    inicial: { tope: guardado },
    almacen: almacenNavegador,
  });
  const { cargarBase } = b;
  useEffect(() => {
    cargarBase({ tope: guardado });
  }, [cargarBase, guardado]);
  const texto = b.valores.tope;
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<'' | 'guardando' | 'mal'>('');
  const cerrar = async () => {
    await b.empezarDeNuevo();
    setAbierto(false);
    setEstado('');
  };
  if (!abierto && !b.recuperado)
    return (
      <button
        type="button"
        className="gastos-tope"
        aria-label={`${t.editarTope(nombre)}: ${fila.topeUsd ? dinero(fila.topeUsd, idioma) : t.porDefinir}`}
        onClick={() => setAbierto(true)}
      >
        {fila.topeUsd ? dinero(fila.topeUsd, idioma) : t.porDefinir}
      </button>
    );
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = texto.trim().replace(',', '.');
    const n = Number(limpio);
    if (limpio && !(n > 0)) return setEstado('mal');
    setEstado('guardando');
    try {
      await guardar(fila, limpio ? n : undefined);
      await cerrar();
    } catch {
      setEstado('mal');
    }
  };
  return (
    <form className="gastos-tope-form" onSubmit={(e) => void enviar(e)}>
      <input
        inputMode="decimal"
        aria-label={t.editarTope(nombre)}
        value={texto}
        onChange={(e) => b.cambiar('tope', e.target.value)}
      />
      <button type="submit" className="boton" disabled={estado === 'guardando'}>
        {t.guardar}
      </button>
      <button type="button" className="enlace" onClick={() => void cerrar()}>
        {t.cancelar}
      </button>
      {estado === 'mal' ? (
        <span role="alert" className="gastos-nota gastos-rojo">
          {t.topeMal}
        </span>
      ) : null}
    </form>
  );
}

export function GastosControl({
  control,
  idioma,
  guardarTope,
}: {
  control: ControlGastos;
  idioma: Idioma;
  guardarTope: GuardarTope;
}) {
  const t = enIdioma(T, idioma);
  const h = useHora(idioma);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const m = (n: number) => dinero(n, idioma);
  const dia = (d: string) => h.fecha(`${d} 12:00:00`, null, 'fecha');
  const nombre = (x: { id: string; nombre?: string }) => x.nombre ?? palabra(t.nombres, x.id);
  const mesEscrito = new Date(`${control.mes}-15T12:00:00Z`).toLocaleDateString(
    idioma === 'en' ? 'en-US' : 'es',
    { month: 'long', year: 'numeric', timeZone: 'UTC' },
  );
  const mes = mesEscrito.charAt(0).toUpperCase() + mesEscrito.slice(1);
  const visibles = control.filas.filter((f) => entra(f, filtro));
  const mapas = control.filas.find((f) => f.mapas)?.mapas;
  // Vienen de mayor a menor: la primera es la que más pesa.
  const primera = control.filas[0];
  const mayor = Math.max(primera?.mesUsd ?? 0, 0.01);
  const parte =
    control.totalUsd > 0 ? Math.round(((primera?.mesUsd ?? 0) / control.totalUsd) * 100) : 0;
  const sinTope = control.filas.find(
    (f) => f.tipo === 'proveedor' && !f.topeUsd && (f.mesUsd ?? 0) > 0,
  );
  const atencion = [
    ...control.atencion,
    ...(sinTope ? [{ tipo: 'sin_tope' as const, id: sinTope.id, usd: sinTope.mesUsd }] : []),
  ];
  const ultima = control.filas
    .flatMap((f) => f.leidoEn ?? [])
    .sort()
    .at(-1);
  const meta = control.filas.find((f) => f.id === 'meta_ads');
  const proximos = [
    ...control.filas
      .filter((f) => f.pagoRechazado)
      .map((f) => ({
        f,
        cuando: t.vencido,
        usd: f.ultimoPago?.estado === 'rechazado' ? f.ultimoPago.usd : (f.debeUsd ?? null),
      })),
    ...control.filas
      .flatMap((f) => (f.proximo ? [{ f, ...f.proximo }] : []))
      .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
      .map(({ f, fecha, usd }) => ({ f, cuando: dia(fecha), usd })),
  ];
  const detalle = (a: (typeof atencion)[number]) => {
    const usd = a.usd === null ? t.porMedir : m(a.usd);
    if (a.tipo === 'rechazado' && a.usd === null) return t.detalle.rechazado_sin;
    if (a.tipo === 'sin_tope') return t.detalle.sin_tope(usd);
    const contra = m(a.contraUsd ?? 0);
    if (a.tipo === 'tope') return t.detalle.tope(a.nivel ?? 0, usd, contra);
    if (a.tipo === 'doble') return t.detalle.doble(usd, contra);
    if (a.tipo === 'cobro') return t.detalle.cobro(dia(a.fecha ?? ''), usd);
    return t.detalle[a.tipo](usd);
  };
  return (
    <div className="gastos-control" data-testid="gastos-control">
      <p className="gastos-nota" data-testid="gastos-ultima-lectura">
        {ultima ? t.lectura(h.fecha(ultima)) : t.sinLectura}
      </p>
      <div className="gastos-dos">
        <div className="tarjeta-form">
          <h2>{mes}</h2>
          <strong className="gastos-total" data-testid="gastos-control-total">
            {m(control.totalUsd)}
          </strong>
          {primera && parte >= 50 ? (
            <p className="gastos-sub">{t.mayor(nombre(primera), parte)}</p>
          ) : null}
          {control.sinDato.length ? (
            <p className="gastos-sub" data-testid="gastos-sin-dato">
              {t.falta(
                control.filas
                  .filter((f) => control.sinDato.includes(f.id))
                  .map((f) =>
                    f.fuente === 'estimacion' && f.mesUsd !== null
                      ? t.soloEstimado(nombre(f))
                      : nombre(f),
                  )
                  .join(', '),
              )}
            </p>
          ) : null}
          {control.estimadoUsd ? (
            <p className="gastos-sub">{t.incluye(m(control.estimadoUsd))}</p>
          ) : null}
          {control.unaVez?.length ? (
            <p className="gastos-sub">
              {t.unaVez(
                control.unaVez
                  .map((x) => `${x.nombre}, ${x.usd === null ? t.porMedir : m(x.usd)}`)
                  .join('; '),
              )}
            </p>
          ) : null}
        </div>
        <div className="tarjeta-form" data-testid="gastos-atencion">
          <h2>{t.atencion}</h2>
          {atencion.length ? (
            <ul className="gastos-lista">
              {atencion.map((a) => (
                <li key={`${a.tipo}|${a.id}`}>
                  <span className={`gastos-etiqueta gastos-e-${a.tipo}`}>
                    {palabra(t.etiquetas, a.tipo)}
                  </span>
                  <strong>{nombre(a)}</strong>
                  <p>
                    {detalle(a)}
                    {'tarjeta' in a && a.tarjeta ? ` ${t.termina(a.tarjeta)}.` : ''}
                  </p>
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
          <table className="gastos-tabla gastos-proveedores" data-testid="gastos-proveedores">
            <thead>
              <tr>
                <th scope="col">{t.columnas.servicio}</th>
                <th scope="col" className="gastos-num">
                  {mes}
                </th>
                <th className="gastos-col-barra" aria-hidden="true" />
                <th scope="col" className="gastos-col-ancha">
                  {t.columnas.tarjeta}
                </th>
                <th scope="col">{t.columnas.dato}</th>
                <th scope="col" className="gastos-num gastos-col-ancha">
                  {t.columnas.tope}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => {
                const conDato = f.mesUsd !== null || f.saldoUsd !== undefined;
                // Sin permiso pero con estimación: se dicen las dos cosas.
                const origen = f.estado === 'ok' ? f.fuente : f.estado;
                const notas = [
                  f.tipo === 'proveedor' ? palabra(t.para, f.id) : '',
                  ...(f.mapas ?? [])
                    .filter((l) => l.usd > 0)
                    .map((l) => `${palabra(t.tiposMapa, l.tipo)}: ${m(l.usd)}`),
                  f.saldoUsd === undefined ? '' : t.saldo(m(f.saldoUsd)),
                  f.debeUsd ? t.debe(m(f.debeUsd)) : '',
                  // Consumido, pagado y por cobrar son tres cifras distintas: se dice cuál es esta.
                  f.id === 'meta_ads' && f.mesUsd !== null ? t.consumido : '',
                  f.cuentasSinDato ? t.sinRenglones(f.cuentasSinDato) : '',
                  f.parcial ? t.parcial(dia(f.parcial.desde), dia(f.parcial.hasta)) : '',
                  f.medidoDesde ? t.desde(dia(f.medidoDesde)) : '',
                ].filter(Boolean);
                return (
                  <tr key={f.id} data-proveedor={f.id}>
                    <td>
                      <strong>{nombre(f)}</strong>
                      {notas.map((x) => (
                        <span key={x} className="gastos-nota">
                          {x}
                        </span>
                      ))}
                    </td>
                    <td className="gastos-num">
                      <strong className="gastos-rojo">
                        {f.mesUsd === null ? t.sinDato : m(f.mesUsd)}
                      </strong>
                    </td>
                    <td className="gastos-col-barra" aria-hidden="true">
                      {f.mesUsd ? (
                        <span
                          className="gastos-barra"
                          style={{ width: `${(f.mesUsd / mayor) * 100}%` }}
                        />
                      ) : null}
                    </td>
                    <td className="gastos-col-ancha" data-titulo={t.columnas.tarjeta}>
                      {f.tarjeta ?? t.sinAnotar}
                      {f.ultimoPago ? (
                        <span className="gastos-nota">
                          {palabra(t.pagos, f.ultimoPago.estado)}: {dia(f.ultimoPago.fecha)},{' '}
                          {m(f.ultimoPago.usd)}
                        </span>
                      ) : f.pagoRechazado ? (
                        <span className="gastos-nota">{t.pagos.rechazado}</span>
                      ) : null}
                    </td>
                    <td>
                      <span className={`gastos-etiqueta gastos-e-${f.estado}`}>
                        {palabra(t.origen, origen)}
                      </span>
                      {conDato && f.estado !== 'ok' && f.tipo === 'proveedor' ? (
                        <span className="gastos-nota">{palabra(t.origen, f.fuente)}</span>
                      ) : null}
                      {conDato && f.leidoEn ? (
                        <span className="gastos-nota">
                          {(f.guardado ? t.guardado : t.leido)(h.fecha(f.leidoEn))}
                        </span>
                      ) : null}
                    </td>
                    <td className="gastos-num gastos-col-ancha" data-titulo={t.columnas.tope}>
                      <CeldaTope
                        fila={f}
                        nombre={nombre(f)}
                        idioma={idioma}
                        guardar={guardarTope}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="gastos-dos">
        <div className="tarjeta-form" data-testid="gastos-proximos">
          <h2>{t.proximos}</h2>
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
                  <tr key={`${p.f.id}|${p.cuando}`}>
                    <td>{p.cuando}</td>
                    <td>
                      {nombre(p.f)}
                      {p.f.tarjeta ? (
                        <span className="gastos-nota">{t.termina(p.f.tarjeta)}</span>
                      ) : null}
                    </td>
                    <td className="gastos-num gastos-rojo">
                      {p.usd === null ? t.porMedir : m(p.usd)}
                    </td>
                  </tr>
                ))}
                {meta ? (
                  <tr>
                    <td>{t.alLimite}</td>
                    <td>
                      {nombre(meta)}
                      <span className="gastos-nota">{t.alLimiteNota}</span>
                    </td>
                    <td className="gastos-num gastos-rojo">
                      {meta.debeUsd === undefined ? t.porConectar : m(meta.debeUsd)}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {proximos.length ? null : <p className="gastos-nota">{t.sinProximos}</p>}
        </div>
        <div className="tarjeta-form">
          <h2>{t.avisa}</h2>
          <ul>
            {t.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <h2>{t.alDia}</h2>
          <ul>
            {t.frescura.map((a) => (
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
