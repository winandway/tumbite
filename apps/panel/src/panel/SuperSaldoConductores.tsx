import { SelectorCiudad } from './SelectorCiudad';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  CLASES_CARGA,
  almacenNavegador,
  enIdioma,
  esClaseCarga,
  etiquetaMotivoRecibo,
  formatearMonto,
  sinAcentos,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { ChuloGerente } from './ChuloGerente';
import { CreditoConductores } from './CreditoConductores';
import { CuposCampana } from './CuposCampana';
import { ReservasColgadas } from './ReservasColgadas';
import { CuentaFiado, QuienDebeFiado, ReciboSaldo, useDeudaFiado } from './SaldoFiado';
import { PAUSA_TECLAS_MS } from './memoriaBusqueda';
import { pedir } from './api';
import { conFirmaDueno } from './firmaDueno';

/**
 * C-SALDO-CONDUCTOR (17 nov 2026): los conductores de cada ciudad con su saldo y sus carreras, la
 * carga manual de saldo (con revisión y confirmación, y la firma de otra persona por encima del
 * límite) y el regalo de arranque para conductores nuevos de la ciudad, con su presupuesto.
 */
const T = {
  es: {
    titulo: 'Saldo de conductores',
    ayuda:
      'Cada conductor tiene su saldo (lo recarga él y de ahí sale la comisión de Divoox en cada carrera; sin saldo no recibe carreras) y sus ganancias (lo que Divoox le debe, por ejemplo por los regalos de sus pasajeros).',
    ciudad: 'Ciudad',
    conductores: 'Conductores',
    activos: 'Activos (7 días)',
    conectados: 'Conectados ahora',
    sinSaldo: 'Sin saldo',
    nombre: 'Conductor',
    estado: 'Estado',
    conectado: 'Conectado',
    activo: 'Activo',
    inactivo: 'Sin carreras recientes',
    saldo: 'Saldo',
    reservado: 'Apartado',
    ganancias: 'Ganancias',
    carreras: 'Carreras (7 días / total)',
    arranque: 'Regalo de arranque',
    cargar: 'Cargar',
    sinConductores: 'Esta ciudad todavía no tiene conductores.',
    buscar: 'Buscar conductor',
    buscarPista: 'Nombre, celular o placa',
    debe: 'Debe (fiado)',
    cuenta: 'Fiado y recibos',
    debenFiado: 'Deben fiado',
    nota: 'Nota (opcional)',
    avisoAbono: (m: string) =>
      `Esta persona debe ${m} de fiado. Un abono le carga saldo pero NO baja esa deuda: si te está pagando, usa «Registrar pago» en su cuenta de fiado.`,
    avisoFiado: (m: string, total: string, tope: string) =>
      `Le vas a fiar ${m}: quedará debiendo ${total}. Se le puede fiar hasta ${tope} a la vez.`,
    confirmarFiado: (m: string, n: string, total: string) =>
      `Vas a FIAR ${m} de saldo a ${n}. Quedará debiendo ${total}. Queda en el libro con tu nombre.`,
    sinDeudaLeida:
      'No pudimos leer cuánto debe esta persona de fiado. Abre «Fiado y recibos» en su fila antes de seguir.',
    confirmarFiadoSinDeuda: (m: string, n: string) =>
      `Vas a FIAR ${m} de saldo a ${n}. No pudimos leer cuánto debe ya: quedará debiendo eso más lo de antes. Queda en el libro con tu nombre.`,
    buscarCuenta: (n: number, total: number, c: string) => `${n} de ${total} conductores en ${c}`,
    sinCoincidencia: (q: string) => `Ningún conductor coincide con «${q}» en ninguna ciudad.`,
    sinCoincidenciaAyuda:
      'Prueba con su celular, su placa o solo su primer nombre. Las cuentas suspendidas no salen aquí.',
    enCiudad: (c: string) => `En ${c}`,
    enOtras: 'En otras ciudades',
    nadieAqui: (c: string) => `Nadie coincide en ${c}.`,
    buscandoTodas: 'Buscando en todas las ciudades…',
    buscandoOtras: 'Buscando en las otras ciudades…',
    faltanLetras: 'Escribe al menos dos letras para buscar también en las otras ciudades.',
    sobran: 'Hay más personas que coinciden. Escribe también el apellido, el celular o la placa.',
    falloBuscar:
      'No pudimos buscar en las otras ciudades. Revisa tu conexión y vuelve a intentarlo.',
    reintentar: 'Buscar otra vez',
    sinCiudad: 'Todavía sin ciudad',
    sinCiudadCarga: 'Se le puede cargar cuando tenga su ciudad.',
    ciudadDe: (c: string) => `Su ciudad: ${c}`,
    cargarA: (n: string) => `Cargar saldo a ${n}`,
    monto: (m: string) => `Monto (${m})`,
    motivo: 'Motivo',
    comprobante: 'Comprobante (opcional, por ejemplo la referencia del banco)',
    revisar: 'Revisar la carga',
    confirmarTexto: (m: string, n: string, mo: string) =>
      `Vas a cargar ${m} al saldo de ${n} por «${mo}». Queda en el libro con tu nombre.`,
    confirmar: 'Confirmar la carga',
    volver: 'Volver',
    cancelar: 'Cancelar',
    cargado: 'Saldo cargado.',
    pendiente:
      'Pasa tu límite de hoy: quedó en «Para aprobar» para que otra persona del equipo la firme.',
    tope: (m: string) => `Tope fijo de Divoox: hasta ${m} por carga.`,
    regaloTitulo: 'Regalo de arranque para conductores nuevos',
    regaloAyuda:
      'Cada conductor que se registre en esta ciudad desde que lo enciendas recibe este saldo una sola vez, solo, al quedar listo para trabajar. Quien ya estaba registrado no lo recibe. Si el tope del día se llena, el siguiente lo recibe al día siguiente. Cuando se gasta el presupuesto, se apaga solo. Este saldo no vence: si el negocio no lo usa, se queda en su cuenta.',
    regaloMonto: 'Saldo de regalo por conductor (dólares)',
    regaloPresupuesto: 'Presupuesto total (dólares)',
    regaloTope: 'Tope por día en la ciudad (dólares, cada 24 horas)',
    regaloVigencia: 'Vence si no lo usa (días)',
    regaloSinLimite: 'Vacío = sin límite',
    hoy: 'Últimas 24 horas',
    desde: (f: string) => `Encendido desde ${f}`,
    regaloActivo: 'Encendido',
    regaloGuardar: 'Guardar el regalo de arranque',
    dado: 'Entregado',
    queda: 'Queda',
    recibieron: (n: number) =>
      n === 1 ? '1 conductor lo recibió' : `${n} conductores lo recibieron`,
    comercioTitulo: 'Regalo de bienvenida para negocios nuevos',
    comercioAyuda:
      'Cada negocio que se registre en esta ciudad desde que lo enciendas recibe este saldo en su cuenta de Divoox Merchant una sola vez, solo, al quedar aprobado. Los negocios que ya estaban registrados no lo reciben. Si el tope del día se llena, el siguiente lo recibe al día siguiente. Cuando se gasta el presupuesto, se apaga solo.',
    comercioMonto: 'Saldo de regalo por negocio (dólares)',
    comercioGuardar: 'Guardar el regalo de negocios',
    comercioRecibieron: (n: number) =>
      n === 1 ? '1 negocio lo recibió' : `${n} negocios lo recibieron`,
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Driver balances',
    ayuda:
      'Each driver has a balance (they top it up and the Divoox commission for each trip comes out of it; without balance they get no trips) and earnings (what Divoox owes them, for example for their riders’ gifts).',
    ciudad: 'City',
    conductores: 'Drivers',
    activos: 'Active (7 days)',
    conectados: 'Online now',
    sinSaldo: 'No balance',
    nombre: 'Driver',
    estado: 'Status',
    conectado: 'Online',
    activo: 'Active',
    inactivo: 'No recent trips',
    saldo: 'Balance',
    reservado: 'Set aside',
    ganancias: 'Earnings',
    carreras: 'Trips (7 days / total)',
    arranque: 'Starter gift',
    cargar: 'Top up',
    sinConductores: 'This city has no drivers yet.',
    buscar: 'Search driver',
    buscarPista: 'Name, phone, or plate',
    debe: 'Owes (credit)',
    cuenta: 'Credit and receipts',
    debenFiado: 'Owe credit',
    nota: 'Note (optional)',
    avisoAbono: (m: string) =>
      `This person owes ${m} on credit. This top-up adds balance but does NOT lower that debt: if they are paying you, use “Record payment” in their credit account.`,
    avisoFiado: (m: string, total: string, tope: string) =>
      `You are giving ${m} on credit: they will owe ${total}. They can owe up to ${tope} at a time.`,
    confirmarFiado: (m: string, n: string, total: string) =>
      `You are giving ${n} ${m} of balance ON CREDIT. They will owe ${total}. It goes in the ledger under your name.`,
    sinDeudaLeida:
      'We couldn’t read how much this person owes on credit. Open “Credit and receipts” on their row before going on.',
    confirmarFiadoSinDeuda: (m: string, n: string) =>
      `You are giving ${n} ${m} of balance ON CREDIT. We couldn’t read how much they already owe: they will owe that plus what they owed before. It goes in the ledger under your name.`,
    buscarCuenta: (n: number, total: number, c: string) => `${n} of ${total} drivers in ${c}`,
    sinCoincidencia: (q: string) => `No driver matches “${q}” in any city.`,
    sinCoincidenciaAyuda:
      'Try their phone, their plate, or just their first name. Suspended accounts don’t show here.',
    enCiudad: (c: string) => `In ${c}`,
    enOtras: 'In other cities',
    nadieAqui: (c: string) => `No one matches in ${c}.`,
    buscandoTodas: 'Searching every city…',
    buscandoOtras: 'Searching the other cities…',
    faltanLetras: 'Type at least two letters to search the other cities too.',
    sobran: 'More people match. Add their last name, phone, or plate.',
    falloBuscar: 'We couldn’t search the other cities. Check your connection and try again.',
    reintentar: 'Search again',
    sinCiudad: 'No city yet',
    sinCiudadCarga: 'You can top them up once they have a city.',
    ciudadDe: (c: string) => `Their city: ${c}`,
    cargarA: (n: string) => `Top up ${n}’s balance`,
    monto: (m: string) => `Amount (${m})`,
    motivo: 'Reason',
    comprobante: 'Receipt (optional, for example the bank reference)',
    revisar: 'Review the top-up',
    confirmarTexto: (m: string, n: string, mo: string) =>
      `You’re adding ${m} to ${n}’s balance for “${mo}.” It’s recorded in the ledger under your name.`,
    confirmar: 'Confirm the top-up',
    volver: 'Back',
    cancelar: 'Cancel',
    cargado: 'Balance added.',
    pendiente:
      'It’s over your limit for today: it’s waiting in “To approve” for another team member to sign off.',
    tope: (m: string) => `Fixed Divoox limit: up to ${m} per top-up.`,
    regaloTitulo: 'Starter gift for new drivers',
    regaloAyuda:
      'Every driver who signs up in this city after you turn it on gets this balance once, automatically, when they are ready to drive. Drivers who were already signed up do not get it. If the daily cap fills up, the next driver gets it the following day. When the budget is used up, it turns off on its own.',
    regaloMonto: 'Gift balance per driver (dollars)',
    regaloPresupuesto: 'Total budget (dollars)',
    regaloTope: 'Daily cap for the city (dollars, every 24 hours)',
    regaloVigencia: 'Expires if unused (days)',
    regaloSinLimite: 'Empty = no limit',
    hoy: 'Last 24 hours',
    desde: (f: string) => `On since ${f}`,
    regaloActivo: 'On',
    regaloGuardar: 'Save the starter gift',
    dado: 'Given',
    queda: 'Left',
    recibieron: (n: number) => (n === 1 ? '1 driver got it' : `${n} drivers got it`),
    comercioTitulo: 'Welcome gift for new businesses',
    comercioAyuda:
      'Every business that signs up in this city after you turn it on gets this balance in its Divoox Merchant account once, automatically, when it is approved. Businesses that were already signed up do not get it. If the daily cap fills up, the next one gets it the following day. When the budget is used up, it turns off on its own. This balance does not expire: if the business does not use it, it stays in its account.',
    comercioMonto: 'Gift balance per business (dollars)',
    comercioGuardar: 'Save the business gift',
    comercioRecibieron: (n: number) => (n === 1 ? '1 business got it' : `${n} businesses got it`),
    cargando: 'Loading…',
  },
};

type Conductor = {
  id: string;
  nombre: string;
  conectado: boolean;
  activo: boolean;
  saldo: number;
  reservado: number;
  ganancias: number;
  carreras: number;
  carreras7d: number;
  regaloArranque: boolean;
  /** C-FIADO-RECIBO: para buscar por celular o placa, y lo que debe de fiado. */
  celular?: string;
  placas?: string;
  debe?: number;
  /** C-GERENTE-ZONA: cargo activo de Gerente de Zona (chulito azul). */
  esGerente?: boolean;
  /**
   * C-SALDO-BUSCAR-TODAS: solo en los encontrados por el buscador. Lo que vale es la ciudad, la moneda y
   * el tope de ESA persona, nunca los de la ciudad abierta.
   */
  deBuscador?: {
    zonaId: string | null;
    ciudad: string | null;
    moneda: string;
    cargaMaxima: number;
  };
};
/** Lo que contesta el buscador de todas las ciudades. Sin ciudad todavía, todo lo de ella viene vacío. */
type Encontrado = Omit<Conductor, 'deBuscador'> & {
  zonaId: string | null;
  ciudad: string | null;
  moneda: string | null;
  cargaMaxima: number;
};
type Datos = {
  zonas: { id: string; nombre: string; pais: string; moneda: string }[];
  ciudad: {
    zonaId: string;
    moneda: string;
    total: number;
    activos: number;
    conectados: number;
    sinSaldo: number;
    debenFiado?: number;
    totalFiado?: number;
    conductores: Conductor[];
  } | null;
  regalosNuevos: {
    zonaId: string;
    monto: number;
    presupuesto: number;
    activo: boolean;
    dado: number;
    restante: number;
    conductores: number;
    topeDiario: number | null;
    vigenciaDias: number | null;
    dadoUltimas24h: number;
    encendidoEn: string | null;
  }[];
  /** C-REGALO-COMERCIO-NUEVO: el regalo del negocio nuevo, con la misma forma. */
  regalosComercio?: Datos['regalosNuevos'];
  topes: { cargaMaxima: number; regaloNuevoMaximo: number; presupuestoRegaloNuevoMaximo: number };
};

/** «dólares», «soles»: la moneda del saldo de esa persona, en palabras. */
const NOMBRES_MONEDA = new Map([
  ['USD', { es: 'dólares', en: 'dollars' }],
  ['PEN', { es: 'soles', en: 'soles' }],
  ['VES', { es: 'bolívares', en: 'bolívares' }],
  ['COP', { es: 'pesos', en: 'pesos' }],
]);
const nombreMoneda = (moneda: string, idioma: Idioma): string => {
  const n = NOMBRES_MONEDA.get(moneda);
  return n ? (idioma === 'en' ? n.en : n.es) : moneda;
};

const aCentavos = (s: string) => Math.round(Number(String(s).replace(',', '.') || 0) * 100);

/** Cuántas letras pide la búsqueda en todas las ciudades (las mismas que el servidor). */
const MINIMO_LETRAS = 2;

/** C-CARGA-A-LA-VISTA y C-FIADO-RECIBO: nombre (palabras en cualquier orden), celular o placa. */
function coincide(c: Pick<Conductor, 'nombre' | 'celular' | 'placas'>, escrito: string): boolean {
  const buscado = sinAcentos(escrito).trim();
  if (!buscado) return true;
  const nombre = sinAcentos(c.nombre);
  // «0424…» y «+58 424…» son el mismo celular: el cero de marcar no cuenta.
  const cifras = buscado.replace(/\D/g, '').replace(/^0+/, '');
  return (
    buscado.split(' ').every((palabra) => nombre.includes(palabra)) ||
    sinAcentos(c.placas ?? '')
      .replace(/[\s-]/g, '')
      .includes(buscado.replace(/[\s-]/g, '')) ||
    (cifras.length >= 3 && (c.celular ?? '').replace(/\D/g, '').includes(cifras))
  );
}

/**
 * C-SALDO-BUSCAR-TODAS: lo escrito se busca también en las demás ciudades, con una pausa entre teclas y
 * cancelando la pregunta anterior. La ciudad abierta viaja como `abierta`, nunca como `zona`: con `zona`
 * la entrada preguntaría solo en la base de esa ciudad.
 */
function useEnTodas(escrito: string, abierta: string, vuelta: number) {
  const q = escrito.replace(/\s+/g, ' ').trim();
  const pregunta = q.length >= MINIMO_LETRAS && abierta ? q : '';
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<{
    q: string;
    conductores: Encontrado[];
    sobran: boolean;
    fallo: boolean;
  } | null>(null);
  useEffect(() => {
    if (!pregunta) return;
    const control = new AbortController();
    const reloj = setTimeout(() => {
      pedir<{ conductores: Encontrado[]; sobran?: number }>(
        'GET',
        `/datos/admin/conductores-ciudad/buscar?q=${encodeURIComponent(pregunta)}&abierta=${encodeURIComponent(abierta)}`,
        undefined,
        { senal: control.signal },
      )
        .then((r) => {
          if (control.signal.aborted) return;
          // Una respuesta sin la lista no es «nadie coincide»: es un fallo.
          if (!Array.isArray(r?.conductores)) throw new Error('sin lista');
          setResultado({
            q: pregunta,
            conductores: r.conductores,
            sobran: Number(r.sobran ?? 0) > 0,
            fallo: false,
          });
        })
        .catch(() => {
          if (!control.signal.aborted)
            setResultado({ q: pregunta, conductores: [], sobran: false, fallo: true });
        });
    }, PAUSA_TECLAS_MS);
    return () => {
      clearTimeout(reloj);
      control.abort();
    };
  }, [pregunta, abierta, vuelta, intento]);
  // Lo de una búsqueda anterior nunca se muestra como respuesta de la de ahora.
  const vigente = pregunta && resultado?.q === pregunta ? resultado : null;
  return {
    faltanLetras: q !== '' && !pregunta,
    buscando: pregunta !== '' && !vigente,
    resultado: vigente,
    reintentar: () => {
      setResultado(null);
      setIntento((n) => n + 1);
    },
  };
}

export function SuperSaldoConductores({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [zona, setZona] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [cargarA, setCargarA] = useState<Conductor | null>(null);
  // C-FIADO-RECIBO: el recibo de lo último que se hizo y la cuenta de fiado que está abierta.
  const [recibo, setRecibo] = useState('');
  const [cuentaDe, setCuentaDe] = useState<{ id: string; nombre: string; pagar: boolean } | null>(
    null,
  );
  // C-CARGA-A-LA-VISTA: el buscador de la lista y el formulario que queda a la vista en cada toque.
  const [buscar, setBuscar] = useState('');
  const [toque, setToque] = useState(0);
  const zonaCarga = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toque) return;
    const caja = zonaCarga.current;
    if (!caja) return;
    caja.scrollIntoView({ block: 'center', behavior: 'smooth' });
    caja.focus({ preventScroll: true });
  }, [toque]);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>(
      'GET',
      `/datos/admin/conductores-ciudad${zona ? `?zona=${encodeURIComponent(zona)}` : ''}`,
    )
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        // C-CARGA-A-LA-VISTA: el elegido solo sigue si está en la ciudad que acaba de llegar.
        // C-SALDO-BUSCAR-TODAS: a quien se eligió en el buscador no le importa qué ciudad está abierta.
        setCargarA((antes) =>
          antes && (antes.deBuscador || d.ciudad?.conductores.some((c) => c.id === antes.id))
            ? antes
            : null,
        );
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [zona, vuelta]);
  const recargar = () => setVuelta((n) => n + 1);
  const enTodas = useEnTodas(buscar, datos?.ciudad?.zonaId ?? '', vuelta);
  if (!datos)
    return (
      <div className="super" data-testid="super-saldo-conductores">
        <h2>{t.titulo}</h2>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
      </div>
    );
  const ciudad = datos.ciudad;
  const moneda = ciudad?.moneda ?? 'USD';
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const regalo = datos.regalosNuevos.find((r) => r.zonaId === ciudad?.zonaId) ?? null;
  const regaloComercio = datos.regalosComercio?.find((r) => r.zonaId === ciudad?.zonaId) ?? null;
  const nombreCiudad = datos.zonas.find((z) => z.id === ciudad?.zonaId)?.nombre ?? '';
  const buscado = buscar.trim();
  const encontrados: Conductor[] = (enTodas.resultado?.conductores ?? []).map(
    ({ zonaId, ciudad: suya, moneda: su, cargaMaxima, ...c }) => ({
      ...c,
      deBuscador: { zonaId, ciudad: suya, moneda: su ?? '', cargaMaxima },
    }),
  );
  // Cada persona sale una vez, en SU ciudad: la lista de la abierta tiene un máximo y, a quien todavía no
  // tiene ciudad propia, lo cuenta en la de fábrica.
  const otras = encontrados.filter((c) => c.deBuscador?.zonaId !== ciudad?.zonaId);
  const idsOtras = new Set(otras.map((c) => c.id));
  const deLaCiudad = (ciudad?.conductores ?? []).filter(
    (c) => coincide(c, buscado) && !idsOtras.has(c.id),
  );
  const idsCiudad = new Set(deLaCiudad.map((c) => c.id));
  const aLaVista = buscado
    ? [...deLaCiudad, ...encontrados.filter((c) => !idsOtras.has(c.id) && !idsCiudad.has(c.id))]
    : (ciudad?.conductores ?? []);
  const tablaDe = (filas: Conductor[], deOtras: boolean) => (
    <TablaSaldo
      filas={filas}
      conCiudad={deOtras}
      moneda={moneda}
      elegido={cargarA?.id ?? null}
      t={t}
      idioma={idioma}
      alCargar={(c) => {
        setOk('');
        setCargarA(c);
        setToque((n) => n + 1);
      }}
      alVerCuenta={(c) => {
        setOk('');
        setCuentaDe({ id: c.id, nombre: c.nombre, pagar: false });
      }}
    />
  );
  return (
    <div className="super" data-testid="super-saldo-conductores">
      <h2>
        {t.titulo}
        <AyudaAqui guia="driver-balance-top-up" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      <ReservasColgadas idioma={idioma} />
      {/* C-SELECTOR-CIUDAD-PANEL: País → Estado → Ciudad en vez de una fila de botones. */}
      <SelectorCiudad
        zonas={datos.zonas}
        valor={ciudad?.zonaId ?? null}
        alCambiar={(id) => {
          if (!id) return;
          // C-CARGA-A-LA-VISTA: otra ciudad empieza limpia (sin buscador, sin elegido, sin marca).
          setZona(id);
          setBuscar('');
          setCargarA(null);
          setCuentaDe(null);
          setRecibo('');
        }}
        idioma={idioma}
        pantalla="saldo-conductores"
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {ciudad ? (
        <>
          <div className="flex-kpis" data-testid="saldo-kpis">
            {(
              [
                [t.conductores, ciudad.total],
                [t.activos, ciudad.activos],
                [t.conectados, ciudad.conectados],
                [t.sinSaldo, ciudad.sinSaldo],
                [t.debenFiado, ciudad.debenFiado ?? 0],
              ] as const
            ).map(([etiqueta, n]) => (
              <div key={etiqueta} className="flex-kpi">
                <span>{etiqueta}</span>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          {cargarA ? (
            // El desplazamiento y el foco viven aquí, fuera del formulario que comparten otras pantallas.
            <div
              ref={zonaCarga}
              tabIndex={-1}
              className="saldo-carga-zona"
              data-testid="saldo-carga-zona"
            >
              <FormCarga
                key={cargarA.id}
                c={cargarA}
                t={t}
                idioma={idioma}
                moneda={cargarA.deBuscador?.moneda ?? moneda}
                ciudad={cargarA.deBuscador?.ciudad ?? undefined}
                tope={cargarA.deBuscador?.cargaMaxima ?? datos.topes.cargaMaxima}
                alTerminar={(mensaje, reciboId) => {
                  setCargarA(null);
                  setOk(mensaje);
                  setRecibo(reciboId ?? '');
                  recargar();
                }}
                alCancelar={() => setCargarA(null)}
              />
            </div>
          ) : null}
          {/* C-FIADO-RECIBO: el recibo de la carga que se acaba de hacer, para mandarlo. */}
          {recibo ? (
            <ReciboSaldo
              key={recibo}
              reciboId={recibo}
              idioma={idioma}
              alCerrar={() => setRecibo('')}
            />
          ) : null}
          {cuentaDe ? (
            <CuentaFiado
              key={`${cuentaDe.id}-${cuentaDe.pagar ? 'pago' : 'cuenta'}`}
              conductor={cuentaDe}
              idioma={idioma}
              pagando={cuentaDe.pagar}
              alCambiar={recargar}
              alCerrar={() => setCuentaDe(null)}
            />
          ) : null}
          {/* C-SALDO-BUSCAR-TODAS: siempre está, aunque la ciudad abierta no tenga conductores. */}
          <div className="saldo-buscador">
            <label className="campo">
              {t.buscar}
              <input
                type="search"
                value={buscar}
                placeholder={t.buscarPista}
                onChange={(e) => setBuscar(e.target.value)}
              />
            </label>
            {/* Siempre presente para que el lector de pantalla anuncie el primer resultado. */}
            <p className="pista" aria-live="polite" data-testid="saldo-buscador-cuenta">
              {buscado && ciudad.conductores.length > 0
                ? t.buscarCuenta(deLaCiudad.length, ciudad.conductores.length, nombreCiudad)
                : ''}
            </p>
          </div>
          {!buscado ? (
            ciudad.conductores.length === 0 ? (
              <p className="pista">{t.sinConductores}</p>
            ) : (
              tablaDe(aLaVista, false)
            )
          ) : (
            <ResultadosBusqueda
              t={t}
              escrito={buscado}
              ciudad={nombreCiudad}
              estado={enTodas}
              aqui={aLaVista.length ? tablaDe(aLaVista, false) : null}
              otras={otras.length ? tablaDe(otras, true) : null}
            />
          )}
          {/* C-FIADO-RECIBO: quién debe fiado, una tarjeta por persona. */}
          <QuienDebeFiado
            idioma={idioma}
            vuelta={vuelta}
            ciudad={
              ciudad
                ? {
                    zonaId: ciudad.zonaId,
                    nombre: datos.zonas.find((z) => z.id === ciudad.zonaId)?.nombre ?? '',
                  }
                : null
            }
            alElegir={(d, pagar) => {
              setOk('');
              setCuentaDe({ id: d.id, nombre: d.nombre, pagar });
            }}
          />
          {/* C-CREDITO-CONDUCTOR: el límite de crédito de la ciudad y quién debe. */}
          <CreditoConductores
            key={`credito-${ciudad.zonaId}`}
            zonaId={ciudad.zonaId}
            idioma={idioma}
          />
          <RegaloArranque
            key={ciudad.zonaId}
            zonaId={ciudad.zonaId}
            regalo={regalo}
            t={t}
            idioma={idioma}
            dinero={dinero}
            alGuardar={() => {
              setOk(idioma === 'en' ? 'Saved.' : 'Guardado.');
              recargar();
            }}
            setError={setError}
          />
          <RegaloArranque
            key={`comercio-${ciudad.zonaId}`}
            tipo="comercio"
            zonaId={ciudad.zonaId}
            regalo={regaloComercio}
            t={t}
            idioma={idioma}
            dinero={dinero}
            alGuardar={() => {
              setOk(idioma === 'en' ? 'Saved.' : 'Guardado.');
              recargar();
            }}
            setError={setError}
          />
          {/* C-CUPOS-REGALO-ZONA: los cupos de campaña de la ciudad, con su contador. */}
          <CuposCampana key={`cupos-${ciudad.zonaId}`} zonaId={ciudad.zonaId} idioma={idioma} />
        </>
      ) : null}
    </div>
  );
}

/** C-SALDO-BUSCAR-TODAS: lo encontrado en la ciudad abierta y, debajo, en las demás. */
function ResultadosBusqueda({
  t,
  escrito,
  ciudad,
  estado,
  aqui,
  otras,
}: {
  t: (typeof T)['es'];
  escrito: string;
  ciudad: string;
  estado: ReturnType<typeof useEnTodas>;
  aqui: ReactNode;
  otras: ReactNode;
}) {
  const { resultado, buscando, faltanLetras, reintentar } = estado;
  const terminada = resultado !== null && !resultado.fallo;
  return (
    <div data-testid="saldo-resultados">
      {aqui ? (
        <>
          <h3>{t.enCiudad(ciudad)}</h3>
          {aqui}
        </>
      ) : otras ? (
        <p className="pista">{t.nadieAqui(ciudad)}</p>
      ) : null}
      {otras ? (
        <section data-testid="saldo-otras-ciudades">
          <h3>{t.enOtras}</h3>
          {otras}
        </section>
      ) : null}
      <div aria-live="polite">
        {buscando ? <p className="pista">{aqui ? t.buscandoOtras : t.buscandoTodas}</p> : null}
        {faltanLetras ? <p className="pista">{t.faltanLetras}</p> : null}
        {terminada && !aqui && !otras ? (
          <p className="pista" data-testid="saldo-nadie">
            <strong>{t.sinCoincidencia(escrito)}</strong> {t.sinCoincidenciaAyuda}
          </p>
        ) : null}
        {terminada && resultado.sobran ? <p className="pista">{t.sobran}</p> : null}
      </div>
      {resultado?.fallo ? (
        <div className="error-general" role="alert" data-testid="saldo-buscar-fallo">
          <p>{t.falloBuscar}</p>
          <button type="button" className="boton secundario chico" onClick={reintentar}>
            {t.reintentar}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Las filas de conductores con su saldo y sus botones: las mismas en la ciudad abierta y en las demás. */
function TablaSaldo({
  filas,
  conCiudad,
  moneda,
  elegido,
  t,
  idioma,
  alCargar,
  alVerCuenta,
}: {
  filas: Conductor[];
  /** En las demás ciudades cada fila dice la suya. */
  conCiudad: boolean;
  /** La de la ciudad abierta; quien viene del buscador trae la suya. */
  moneda: string;
  elegido: string | null;
  t: (typeof T)['es'];
  idioma: Idioma;
  alCargar: (c: Conductor) => void;
  alVerCuenta: (c: Conductor) => void;
}) {
  const sinCiudad = (c: Conductor) => c.deBuscador?.zonaId === null;
  return (
    <div className="tabla-ancha">
      <table
        className="tabla saldo-tabla"
        aria-label={conCiudad ? t.enOtras : t.conductores}
        data-testid={conCiudad ? 'saldo-tabla-otras' : 'saldo-tabla'}
      >
        <thead>
          <tr>
            <th>{t.nombre}</th>
            <th>{t.estado}</th>
            <th>{t.saldo}</th>
            <th>{t.debe}</th>
            <th>{t.ganancias}</th>
            <th>{t.carreras}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {filas.map((c) => {
            const dinero = (n: number) =>
              c.deBuscador && !c.deBuscador.moneda
                ? '—'
                : formatearMonto(n, c.deBuscador?.moneda ?? moneda, idioma);
            return (
              <tr
                key={c.id}
                aria-current={elegido === c.id ? 'true' : undefined}
                className={elegido === c.id ? 'saldo-fila-elegida' : undefined}
              >
                <td>
                  {c.nombre} <ChuloGerente si={c.esGerente} idioma={idioma} />
                  {c.regaloArranque ? (
                    <span className="regalo-estado regalo-encendido">{t.arranque}</span>
                  ) : null}
                  {conCiudad ? (
                    <small className="saldo-su-ciudad">{c.deBuscador?.ciudad ?? t.sinCiudad}</small>
                  ) : null}
                </td>
                <td data-etiqueta={t.estado}>
                  {c.conectado ? t.conectado : c.activo ? t.activo : t.inactivo}
                </td>
                <td data-etiqueta={t.saldo} className={c.saldo <= 0 ? 'peligro' : undefined}>
                  {dinero(c.saldo)}
                  {c.reservado > 0 ? (
                    <small className="pista">
                      {' '}
                      ({t.reservado} {dinero(c.reservado)})
                    </small>
                  ) : null}
                </td>
                <td
                  className={c.debe ? 'peligro' : undefined}
                  data-etiqueta={t.debe}
                  data-testid="saldo-debe"
                >
                  {c.debe ? dinero(c.debe) : '—'}
                </td>
                <td
                  data-etiqueta={t.ganancias}
                  className={c.ganancias > 0 ? 'texto-exito' : undefined}
                >
                  {dinero(c.ganancias)}
                </td>
                <td data-etiqueta={t.carreras}>
                  {c.carreras7d} / {c.carreras}
                </td>
                <td className="saldo-acciones">
                  <button
                    type="button"
                    className="boton secundario chico"
                    disabled={sinCiudad(c)}
                    onClick={() => alCargar(c)}
                  >
                    {t.cargar}
                  </button>{' '}
                  <button
                    type="button"
                    className="boton secundario chico"
                    disabled={sinCiudad(c)}
                    onClick={() => alVerCuenta(c)}
                  >
                    {t.cuenta}
                  </button>
                  {sinCiudad(c) ? <small className="pista">{t.sinCiudadCarga}</small> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * C-FICHA-CARGAR-SALDO (29 nov 2026, prueba piloto, P3): «Cargar saldo» fuera de esta pantalla (la ficha
 * del conductor y «Cuenta creada» de Registrar conductor). Es el MISMO formulario y la MISMA ruta, con su
 * revisión, su confirmación y la firma de otra persona por encima del límite.
 */
export function CargarSaldoConductor({
  conductor,
  moneda,
  tope,
  idioma,
  alTerminar,
  alCancelar,
}: {
  conductor: { id: string; nombre: string };
  moneda: string;
  tope: number;
  idioma: Idioma;
  alTerminar: (mensaje: string) => void;
  alCancelar: () => void;
}) {
  const t = enIdioma(T, idioma);
  // C-FIADO-RECIBO: un recibo cada vez, también desde la ficha, el alta y la cabecera. Al cerrarlo
  // se avisa a la pantalla de afuera, que vuelve a leer el saldo.
  const [hecho, setHecho] = useState<{ mensaje: string; reciboId: string } | null>(null);
  if (hecho)
    return (
      <div className="flex-tarjeta" data-testid="saldo-carga-hecha">
        <p className="texto-exito" role="status">
          {hecho.mensaje}
        </p>
        <ReciboSaldo
          reciboId={hecho.reciboId}
          idioma={idioma}
          alCerrar={() => alTerminar(hecho.mensaje)}
        />
      </div>
    );
  return (
    <FormCarga
      c={conductor}
      t={t}
      idioma={idioma}
      moneda={moneda}
      tope={tope}
      alTerminar={(mensaje, reciboId) =>
        reciboId ? setHecho({ mensaje, reciboId }) : alTerminar(mensaje)
      }
      alCancelar={alCancelar}
    />
  );
}

function FormCarga({
  c,
  t,
  idioma,
  moneda,
  ciudad,
  tope,
  alTerminar,
  alCancelar,
}: {
  c: Pick<Conductor, 'id' | 'nombre'>;
  t: (typeof T)['es'];
  idioma: Idioma;
  /** La moneda y el tope del saldo de ESA persona (los de su ciudad). */
  moneda: string;
  /** C-SALDO-BUSCAR-TODAS: su ciudad, cuando se eligió en el buscador. */
  ciudad?: string;
  tope: number;
  alTerminar: (mensaje: string, reciboId?: string) => void;
  alCancelar: () => void;
}) {
  // Lo escrito no se pierde si se cierra la ventana (regla de los formularios).
  const b = useBorrador({
    formulario: `carga-saldo-${c.id}`,
    cuenta: 'superadmin',
    inicial: { monto: '', clase: CLASES_CARGA[0] as string, nota: '', comprobante: '' },
    almacen: almacenNavegador,
  });
  const dinero = (n: number) => formatearMonto(n, moneda, idioma);
  const etiquetaMonto = t.monto(nombreMoneda(moneda, idioma));
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const monto = aCentavos(b.valores.monto);
  // C-FIADO-RECIBO: el motivo es de lista fija. Un borrador viejo sin él arranca con el primero.
  const clase = esClaseCarga(b.valores.clase) ? b.valores.clase : CLASES_CARGA[0];
  const idiomaMotivo = idioma === 'en' ? 'en' : 'es';
  const motivo = etiquetaMotivoRecibo(clase, idiomaMotivo);
  const deuda = useDeudaFiado(c.id);
  // Una clave por formulario: el doble toque en «Confirmar» es una sola carga.
  const [clave] = useState(() => crypto.randomUUID());
  async function confirmar() {
    setError('');
    setEnviando(true);
    try {
      const r = await pedir<{ id?: string; pendiente?: boolean; recibo?: { id: string } | null }>(
        'POST',
        `/datos/admin/conductores-ciudad/${c.id}/saldo`,
        {
          monto,
          clase,
          motivo,
          nota: b.valores.nota ?? '',
          comprobante: b.valores.comprobante,
          clave,
        },
      );
      await b.limpiar();
      alTerminar(r.id ? t.cargado : t.pendiente, r.recibo?.id);
    } catch (x) {
      setRevisando(false);
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="saldo-carga">
      <h3>{t.cargarA(c.nombre)}</h3>
      {ciudad ? <p className="pista">{t.ciudadDe(ciudad)}</p> : null}
      <p className="pista">{t.tope(dinero(tope))}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {revisando ? (
        <>
          <p data-testid="saldo-confirmar-texto">
            {clase === 'fiado'
              ? deuda
                ? t.confirmarFiado(dinero(monto), c.nombre, dinero(deuda.debe + monto))
                : t.confirmarFiadoSinDeuda(dinero(monto), c.nombre)
              : t.confirmarTexto(dinero(monto), c.nombre, motivo)}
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
            if (monto <= 0) return setError(etiquetaMonto);
            setRevisando(true);
          }}
        >
          <label className="campo">
            {etiquetaMonto}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={b.valores.monto}
              onChange={(e) => b.cambiar('monto', e.target.value)}
            />
          </label>
          <label className="campo">
            {t.motivo}
            <select
              value={clase}
              data-testid="saldo-motivo"
              onChange={(e) => b.cambiar('clase', e.target.value)}
            >
              {CLASES_CARGA.map((m) => (
                <option key={m} value={m}>
                  {etiquetaMotivoRecibo(m, idiomaMotivo)}
                </option>
              ))}
            </select>
          </label>
          {clase === 'abono' && deuda && deuda.debe > 0 ? (
            <p className="aviso-fiado" role="note" data-testid="saldo-aviso-abono">
              {t.avisoAbono(dinero(deuda.debe))}
            </p>
          ) : null}
          {clase === 'fiado' && deuda ? (
            <p className="aviso-fiado" role="note" data-testid="saldo-aviso-fiado">
              {t.avisoFiado(dinero(monto), dinero(deuda.debe + monto), dinero(deuda.tope))}
            </p>
          ) : null}
          {/* La deuda no se pudo leer: se dice, en vez de dar por hecho que no debe nada. */}
          {(clase === 'fiado' || clase === 'abono') && deuda === null ? (
            <p className="aviso-fiado" role="note" data-testid="saldo-aviso-sin-deuda">
              {t.sinDeudaLeida}
            </p>
          ) : null}
          {clase !== 'regalo_arranque' ? (
            <label className="campo">
              {t.nota}
              <input
                maxLength={80}
                value={b.valores.nota ?? ''}
                onChange={(e) => b.cambiar('nota', e.target.value)}
              />
            </label>
          ) : null}
          <label className="campo">
            {t.comprobante}
            <input
              value={b.valores.comprobante}
              onChange={(e) => b.cambiar('comprobante', e.target.value)}
            />
          </label>
          <div className="fila-botones">
            {/* Un fiado no se revisa mientras todavía se lee lo que la persona debe. */}
            <button
              type="submit"
              className="boton"
              disabled={clase === 'fiado' && deuda === undefined}
            >
              {t.revisar}
            </button>
            <button type="button" className="boton secundario" onClick={alCancelar}>
              {t.cancelar}
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RegaloArranque({
  tipo = 'conductor',
  zonaId,
  regalo,
  t,
  idioma,
  dinero,
  alGuardar,
  setError,
}: {
  tipo?: 'conductor' | 'comercio';
  zonaId: string;
  regalo: Datos['regalosNuevos'][number] | null;
  t: (typeof T)['es'];
  idioma: Idioma;
  dinero: (n: number) => string;
  alGuardar: () => void;
  setError: (s: string) => void;
}) {
  const b = useBorrador({
    formulario: `regalo-${tipo === 'comercio' ? 'comercio' : 'arranque'}-${zonaId}`,
    cuenta: 'superadmin',
    inicial: {
      monto: regalo ? String(regalo.monto / 100) : '',
      presupuesto: regalo ? String(regalo.presupuesto / 100) : '',
      topeDiario: regalo?.topeDiario != null ? String(regalo.topeDiario / 100) : '',
      vigenciaDias: regalo?.vigenciaDias != null ? String(regalo.vigenciaDias) : '',
      activo: regalo?.activo ?? false,
    },
    almacen: almacenNavegador,
  });
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await conFirmaDueno(
        (motivo) =>
          pedir(
            'PUT',
            `/datos/admin/regalo-${tipo === 'comercio' ? 'comercio' : 'conductor'}-nuevo/${zonaId}`,
            {
              motivo,
              monto: aCentavos(b.valores.monto),
              presupuesto: aCentavos(b.valores.presupuesto),
              topeDiario: b.valores.topeDiario.trim() ? aCentavos(b.valores.topeDiario) : null,
              vigenciaDias: b.valores.vigenciaDias.trim()
                ? Math.round(Number(b.valores.vigenciaDias))
                : null,
              activo: b.valores.activo,
            },
          ),
        idioma,
      );
      await b.limpiar();
      alGuardar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  const pct = regalo
    ? `${Math.min(100, (regalo.dado / Math.max(1, regalo.presupuesto)) * 100)}%`
    : '0%';
  return (
    <div
      className="flex-tarjeta"
      data-testid={tipo === 'comercio' ? 'saldo-regalo-comercio' : 'saldo-regalo-arranque'}
    >
      <h3>{tipo === 'comercio' ? t.comercioTitulo : t.regaloTitulo}</h3>
      <p className="pista">{tipo === 'comercio' ? t.comercioAyuda : t.regaloAyuda}</p>
      {regalo ? (
        <>
          <div className="regalo-barra" role="img" aria-label={`${t.dado} ${dinero(regalo.dado)}`}>
            <i className="regalo-gastado" style={{ width: pct }} />
          </div>
          <p>
            {t.dado}: {dinero(regalo.dado)} · {t.queda}: {dinero(regalo.restante)} ·{' '}
            {tipo === 'comercio'
              ? t.comercioRecibieron(regalo.conductores)
              : t.recibieron(regalo.conductores)}
          </p>
          {regalo.topeDiario != null ? (
            <p>
              {t.hoy}: {dinero(regalo.dadoUltimas24h)} / {dinero(regalo.topeDiario)}
            </p>
          ) : null}
          {regalo.activo && regalo.encendidoEn ? (
            <p className="pista">
              {t.desde(
                new Date(`${regalo.encendidoEn.replace(' ', 'T')}Z`).toLocaleString(
                  idioma === 'es' ? 'es' : 'en-US',
                  { dateStyle: 'medium', timeStyle: 'short' },
                ),
              )}
            </p>
          ) : null}
        </>
      ) : null}
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void guardar(e)}>
        <label className="campo">
          {tipo === 'comercio' ? t.comercioMonto : t.regaloMonto}
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={b.valores.monto}
            onChange={(e) => b.cambiar('monto', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.regaloPresupuesto}
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={b.valores.presupuesto}
            onChange={(e) => b.cambiar('presupuesto', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.regaloTope}
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            placeholder={t.regaloSinLimite}
            value={b.valores.topeDiario}
            onChange={(e) => b.cambiar('topeDiario', e.target.value)}
          />
        </label>
        {/* C-REGALO-COMERCIO-NO-VENCE: el regalo del negocio no vence; su casilla no se muestra. */}
        {tipo === 'comercio' ? null : (
          <label className="campo">
            {t.regaloVigencia}
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              placeholder={t.regaloSinLimite}
              value={b.valores.vigenciaDias}
              onChange={(e) => b.cambiar('vigenciaDias', e.target.value)}
            />
          </label>
        )}
        <label className="casilla-fila">
          <input
            type="checkbox"
            checked={b.valores.activo}
            onChange={(e) => b.cambiar('activo', e.target.checked)}
          />
          {t.regaloActivo}
        </label>
        <button type="submit" className="boton">
          {tipo === 'comercio' ? t.comercioGuardar : t.regaloGuardar}
        </button>
      </form>
    </div>
  );
}
