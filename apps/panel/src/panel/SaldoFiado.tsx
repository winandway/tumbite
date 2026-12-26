import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  enIdioma,
  etiquetaMotivoRecibo,
  almacenNavegador,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';
import { api, pedir } from './api';

/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) — todos los países. Lo que ve el equipo del recibo de
 * cada carga y de la deuda del fiado: el recibo para mandar por WhatsApp, quién debe (una tarjeta por
 * persona, con sus botones dentro), la cuenta de cada persona con su historial, registrar un pago con
 * su captura, anular con motivo y pasar a fiado una carga que ya se hizo.
 */
const T = {
  es: {
    recibo: 'Recibo',
    para: 'Para',
    motivo: 'Motivo',
    fecha: 'Fecha',
    hechoPor: 'Lo hizo',
    debeDespues: 'Queda debiendo',
    noDebe: 'No debe nada',
    anulado: 'Anulado',
    whatsapp: 'Enviar por WhatsApp',
    pdf: 'Abrir PDF',
    copiar: 'Copiar enlace',
    copiado: 'Enlace copiado.',
    cerrar: 'Cerrar el recibo',
    publico:
      'El enlace que se comparte solo dice el nombre de pila, el monto, el motivo, la fecha y el número.',
    saludo: (n: string, num: string, mo: string, m: string, url: string) =>
      `Hola ${n}, este es tu recibo de Divoox ${num}: ${mo}, ${m}. ${url}`,
    quienDebe: 'Quién debe fiado',
    quienDebeEn: (c: string) => `Quién debe fiado en ${c}`,
    verTodas: 'Ver todas las ciudades',
    verSolo: (c: string) => `Ver solo ${c}`,
    nadieDebe: 'Nadie debe fiado.',
    debe: 'Debe',
    desde: 'Debe desde',
    registrarPagoDe: (n: string) => `Registrar pago de ${n}`,
    verCuentaDe: (n: string) => `Ver cuenta de ${n}`,
    cuentaDe: (n: string) => `Fiado y recibos de ${n}`,
    topeFiado: (m: string) => `Se le puede fiar hasta ${m} a la vez.`,
    cerrarCuenta: 'Cerrar',
    pago: 'Monto del pago',
    captura: 'Captura del pago (obligatoria)',
    capturaLista: 'Captura lista.',
    capturaFalta: 'Sin la captura el pago no se anota.',
    tomarFoto: 'Tomar foto',
    subirCaptura: 'Subir captura',
    cambiarCaptura: 'Cambiar captura',
    subiendo: 'Subiendo…',
    faltaCaptura: 'Sube la captura del pago. Sin captura no se anota.',
    referencia: 'Referencia del pago (opcional)',
    guardarPago: (m: string, n: string) => `Registrar pago de ${m} de ${n}`,
    confirmarReferencia: 'La referencia es correcta: guardar igual',
    pagoHecho: 'Pago anotado.',
    historial: 'Movimientos del fiado',
    sinMovimientos: 'Esta persona no tiene fiados.',
    que: {
      fiado: 'Fiado',
      pago: 'Pago',
      anulacion_fiado: 'Fiado anulado',
      anulacion_pago: 'Pago anulado',
    },
    debia: 'Debía después',
    verRecibo: 'Ver recibo',
    verCaptura: 'Ver captura',
    anularFiado: (m: string, n: string) => `Anular el fiado de ${m} de ${n}`,
    anularPago: (m: string, n: string) => `Anular el pago de ${m} de ${n}`,
    porQue: 'Por qué (obligatorio)',
    confirmarAnularFiado: (m: string, n: string) =>
      `Anular el fiado de ${m} de ${n} con este motivo`,
    confirmarAnularPago: (m: string, n: string) => `Anular el pago de ${m} de ${n} con este motivo`,
    volver: 'Volver',
    pasar: 'Cargas del equipo que se pueden pasar a fiado',
    pasarBoton: (m: string, n: string) => `Pasar a fiado la carga de ${m} de ${n}`,
    confirmarPasar: (m: string, n: string) =>
      `Pasar a fiado la carga de ${m} de ${n} con este motivo`,
    recibos: 'Recibos',
    cargando: 'Cargando…',
  },
  en: {
    recibo: 'Receipt',
    para: 'For',
    motivo: 'Reason',
    fecha: 'Date',
    hechoPor: 'Done by',
    debeDespues: 'Still owes',
    noDebe: 'Owes nothing',
    anulado: 'Voided',
    whatsapp: 'Send on WhatsApp',
    pdf: 'Open PDF',
    copiar: 'Copy link',
    copiado: 'Link copied.',
    cerrar: 'Close the receipt',
    publico: 'The shared link only shows the first name, amount, reason, date, and number.',
    saludo: (n: string, num: string, mo: string, m: string, url: string) =>
      `Hi ${n}, here is your Divoox receipt ${num}: ${mo}, ${m}. ${url}`,
    quienDebe: 'Who owes credit',
    quienDebeEn: (c: string) => `Who owes credit in ${c}`,
    verTodas: 'See all cities',
    verSolo: (c: string) => `See only ${c}`,
    nadieDebe: 'Nobody owes credit.',
    debe: 'Owes',
    desde: 'Owes since',
    registrarPagoDe: (n: string) => `Record payment from ${n}`,
    verCuentaDe: (n: string) => `View ${n}’s account`,
    cuentaDe: (n: string) => `Credit and receipts for ${n}`,
    topeFiado: (m: string) => `They can owe up to ${m} at a time.`,
    cerrarCuenta: 'Close',
    pago: 'Payment amount',
    captura: 'Payment screenshot (required)',
    capturaLista: 'Screenshot ready.',
    capturaFalta: 'Without the screenshot the payment is not recorded.',
    tomarFoto: 'Take photo',
    subirCaptura: 'Upload screenshot',
    cambiarCaptura: 'Change screenshot',
    subiendo: 'Uploading…',
    faltaCaptura: 'Upload the payment screenshot. Without it nothing is recorded.',
    referencia: 'Payment reference (optional)',
    guardarPago: (m: string, n: string) => `Record ${m} payment from ${n}`,
    confirmarReferencia: 'The reference is correct: save anyway',
    pagoHecho: 'Payment recorded.',
    historial: 'Credit activity',
    sinMovimientos: 'This person has no credit.',
    que: {
      fiado: 'Credit',
      pago: 'Payment',
      anulacion_fiado: 'Credit voided',
      anulacion_pago: 'Payment voided',
    },
    debia: 'Owed after',
    verRecibo: 'View receipt',
    verCaptura: 'View screenshot',
    anularFiado: (m: string, n: string) => `Void ${n}’s ${m} credit`,
    anularPago: (m: string, n: string) => `Void ${n}’s ${m} payment`,
    porQue: 'Why (required)',
    confirmarAnularFiado: (m: string, n: string) => `Void ${n}’s ${m} credit with this reason`,
    confirmarAnularPago: (m: string, n: string) => `Void ${n}’s ${m} payment with this reason`,
    volver: 'Back',
    pasar: 'Team top-ups that can be moved to credit',
    pasarBoton: (m: string, n: string) => `Move ${n}’s ${m} top-up to credit`,
    confirmarPasar: (m: string, n: string) => `Move ${n}’s ${m} top-up to credit with this reason`,
    recibos: 'Receipts',
    cargando: 'Loading…',
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const fecha = (iso: string, idioma: Idioma) =>
  new Date(`${iso.replace(' ', 'T')}Z`).toLocaleString(idioma === 'es' ? 'es-US' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const aCentavos = (s: string) => Math.round(Number(String(s).replace(',', '.') || 0) * 100);
const esDeuda = (motivo: string) =>
  motivo === 'fiado' || motivo === 'paso_a_fiado' || motivo === 'anulacion_pago';
const nuevaClave = () => crypto.randomUUID();

type Recibo = {
  id: string;
  numero: string;
  nombre: string;
  conductor: string;
  ciudad: string | null;
  monto: number;
  moneda: string;
  motivo: string;
  fecha: string;
  estado: 'vigente' | 'anulado';
  autor: string | null;
  debeDespues: number | null;
  url: string;
  urlEn: string;
  pdf: string;
};

/** El recibo completo de una carga o de un movimiento del fiado, listo para mandar. */
export function ReciboSaldo({
  reciboId,
  idioma,
  alCerrar,
}: {
  reciboId: string;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [r, setR] = useState<Recibo | null>(null);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<{ recibo: Recibo }>('GET', `/datos/admin/recibos-saldo/${encodeURIComponent(reciboId)}`)
      .then((d) => vivo && setR(d.recibo))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, [reciboId]);
  if (!r)
    return (
      <div className="flex-tarjeta recibo-saldo" data-testid="recibo-saldo">
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
        {/* Si el recibo no se pudo leer, igual se puede cerrar: la pantalla de afuera se entera. */}
        {error ? (
          <button type="button" className="boton secundario" onClick={alCerrar}>
            {t.cerrar}
          </button>
        ) : null}
      </div>
    );
  const dinero = (n: number) => formatearMonto(n, r.moneda, idioma);
  const motivo = etiquetaMotivoRecibo(r.motivo, idioma);
  const enlace = idioma === 'en' ? r.urlEn : r.url;
  const texto = t.saludo(r.nombre, r.numero, motivo, dinero(r.monto), enlace);
  return (
    <div className="flex-tarjeta recibo-saldo" data-testid="recibo-saldo">
      <header className="recibo-saldo-cabeza">
        <h3>
          {t.recibo} {r.numero}
          {r.estado === 'anulado' ? (
            <span className="recibo-saldo-anulado">{t.anulado}</span>
          ) : null}
        </h3>
        <span
          className={`pd-caso-monto pd-caso-monto-${esDeuda(r.motivo) ? 'problema' : 'exito'}`}
          data-testid="recibo-saldo-monto"
        >
          {dinero(r.monto)}
        </span>
      </header>
      <dl className="recibo-saldo-datos">
        <dt>{t.para}</dt>
        <dd>
          {r.conductor}
          {r.ciudad ? ` · ${r.ciudad}` : ''}
        </dd>
        <dt>{t.motivo}</dt>
        <dd>{motivo}</dd>
        <dt>{t.fecha}</dt>
        <dd>{fecha(r.fecha, idioma)}</dd>
        <dt>{t.hechoPor}</dt>
        <dd>{r.autor ?? '—'}</dd>
        <dt>{t.debeDespues}</dt>
        <dd className={r.debeDespues ? 'peligro' : undefined} data-testid="recibo-saldo-debe">
          {r.debeDespues ? dinero(r.debeDespues) : t.noDebe}
        </dd>
      </dl>
      <p className="pista">{t.publico}</p>
      <div className="fila-botones">
        <a
          className="boton exito"
          href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
          target="_blank"
          rel="noreferrer"
          data-testid="recibo-saldo-whatsapp"
        >
          {t.whatsapp}
        </a>
        <a
          className="boton secundario"
          href={`${r.pdf}?idioma=${idioma}`}
          target="_blank"
          rel="noreferrer"
        >
          {t.pdf}
        </a>
        <button
          type="button"
          className="boton secundario"
          onClick={() => {
            void navigator.clipboard?.writeText(enlace).then(() => setCopiado(true));
          }}
        >
          {t.copiar}
        </button>
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cerrar}
        </button>
      </div>
      {copiado ? (
        <p className="texto-exito" aria-live="polite">
          {t.copiado}
        </p>
      ) : null}
    </div>
  );
}

type Deudor = {
  id: string;
  nombre: string;
  celular: string;
  ciudad: string | null;
  moneda: string;
  debe: number;
  desde: string;
};

/** Quién debe fiado: una tarjeta por persona, con su ciudad, lo que debe en rojo y sus botones dentro. */
export function QuienDebeFiado({
  idioma,
  vuelta,
  ciudad,
  alElegir,
}: {
  idioma: Idioma;
  /** La ciudad elegida arriba: la lista empieza por ella, y un botón la abre a todas. */
  ciudad?: { zonaId: string; nombre: string } | null;
  /** Cambia cuando hubo una carga o un pago: se vuelve a leer. */
  vuelta: number;
  alElegir: (c: { id: string; nombre: string }, pagar: boolean) => void;
}) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Deudor[] | null>(null);
  const [error, setError] = useState('');
  const [todas, setTodas] = useState(false);
  const zona = todas ? '' : (ciudad?.zonaId ?? '');
  useEffect(() => {
    let vivo = true;
    pedir<{ deudores: Deudor[] }>(
      'GET',
      `/datos/admin/conductores-ciudad/fiados${zona ? `?zona=${encodeURIComponent(zona)}` : ''}`,
    )
      // Un servidor que todavía no trae la lista se toma como «nadie debe».
      .then((d) => vivo && setLista(Array.isArray(d.deudores) ? d.deudores : []))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta, zona]);
  const { visibles, selector } = useFiltroCiudad(lista ?? [], idioma === 'en' ? 'en' : 'es');
  return (
    <section className="quien-debe-fiado" data-testid="quien-debe-fiado">
      <h3>{zona && ciudad ? t.quienDebeEn(ciudad.nombre) : t.quienDebe}</h3>
      {ciudad ? (
        <p>
          <button
            type="button"
            className="enlace"
            data-testid="fiado-todas"
            onClick={() => setTodas((v) => !v)}
          >
            {todas ? t.verSolo(ciudad.nombre) : t.verTodas}
          </button>
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {lista === null ? (
        error ? null : (
          <p className="pista">{t.cargando}</p>
        )
      ) : lista.length === 0 ? (
        <p className="pista">{t.nadieDebe}</p>
      ) : (
        <>
          {selector}
          <ListaCasos testId="fiado-deudores">
            {visibles.map((d) => (
              <TarjetaCaso
                key={`${d.id}-${d.moneda}`}
                quien={d.nombre}
                ciudad={d.ciudad}
                monto={formatearMonto(d.debe, d.moneda, idioma)}
                montoTono="problema"
                detalle={`${t.desde} ${fecha(d.desde, idioma)}${d.celular ? ` · ${d.celular}` : ''}`}
                acciones={
                  <>
                    <button type="button" className="boton exito" onClick={() => alElegir(d, true)}>
                      {t.registrarPagoDe(d.nombre)}
                    </button>
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => alElegir(d, false)}
                    >
                      {t.verCuentaDe(d.nombre)}
                    </button>
                  </>
                }
              />
            ))}
          </ListaCasos>
        </>
      )}
    </section>
  );
}

type Movimiento = {
  cuando: string;
  que: 'fiado' | 'pago' | 'anulacion_fiado' | 'anulacion_pago';
  id: string;
  monto: number;
  moneda: string;
  autor: string;
  nota: string;
  captura: string | null;
  referencia: string;
  anulado: boolean;
  recibo: { id: string; numero: string } | null;
  debe: number;
};
type Cuenta = {
  moneda: string;
  debe: number;
  tope: number;
  movimientos: Movimiento[];
  recibos: {
    id: string;
    numero: string;
    motivo: string;
    monto: number;
    moneda: string;
    creadoEn: string;
  }[];
  cargasParaPasar: {
    id: string;
    monto: number;
    moneda: string;
    motivo: string;
    creadoEn: string;
  }[];
};

/** Lo que debe una persona (para el aviso del formulario de carga). */
export function useDeudaFiado(conductorId: string) {
  // `undefined`: todavía leyendo. `null`: no se pudo leer (sin permiso, sin ciudad o sin red).
  const [deuda, setDeuda] = useState<{ debe: number; tope: number } | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    pedir<Cuenta>('GET', `/datos/admin/conductores-ciudad/${encodeURIComponent(conductorId)}/fiado`)
      .then(
        (d) => vivo && setDeuda(typeof d.debe === 'number' ? { debe: d.debe, tope: d.tope } : null),
      )
      // Sin permiso, sin ciudad o sin red: el formulario lo dice, no da por hecho que no debe nada.
      .catch(() => vivo && setDeuda(null));
    return () => {
      vivo = false;
    };
  }, [conductorId]);
  return deuda;
}

/** La cuenta del fiado de UNA persona: lo que debe, registrar un pago, su historial y sus recibos. */
export function CuentaFiado({
  conductor,
  idioma,
  pagando,
  alCambiar,
  alCerrar,
}: {
  conductor: { id: string; nombre: string };
  idioma: Idioma;
  /** Abre con el formulario del pago a la vista. */
  pagando: boolean;
  alCambiar: () => void;
  alCerrar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [recibo, setRecibo] = useState('');
  const [foto, setFoto] = useState('');
  // Anular o pasar a fiado: qué y sobre cuál, con su motivo.
  const [accion, setAccion] = useState<{ que: 'fiado' | 'pago' | 'pasar'; id: string } | null>(
    null,
  );
  const [porQue, setPorQue] = useState('');
  // Lo escrito en el pago no se pierde si se cierra la ventana (regla de los formularios). La
  // captura no viaja en el borrador: es un archivo ya subido y de un solo pago.
  const b = useBorrador({
    formulario: `pago-fiado-${conductor.id}`,
    cuenta: 'superadmin',
    inicial: { monto: '', referencia: '' },
    almacen: almacenNavegador,
  });
  const [pago, setPago] = useState({ captura: '', clave: nuevaClave() });
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [refUsada, setRefUsada] = useState(false);
  // «ruta» y no «base»: «base» es la dirección del panel y el candado de enlaces la lee así.
  const ruta = `/datos/admin/conductores-ciudad/${encodeURIComponent(conductor.id)}/fiado`;
  useEffect(() => {
    let vivo = true;
    pedir<Cuenta>('GET', ruta)
      .then((d) => vivo && setCuenta(d))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, [ruta, vuelta]);
  const releer = () => {
    setVuelta((n) => n + 1);
    alCambiar();
  };
  if (!cuenta)
    return (
      <div className="flex-tarjeta cuenta-fiado" data-testid="cuenta-fiado">
        <h3>{t.cuentaDe(conductor.nombre)}</h3>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cerrarCuenta}
        </button>
      </div>
    );
  const dinero = (n: number) => formatearMonto(n, cuenta.moneda, idioma);
  const montoPago = aCentavos(b.valores.monto);

  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setSubiendo(true);
    try {
      const { captura } = await api.subirArchivo<{ captura: string }>(archivo, `${ruta}/captura`);
      setPago((p) => ({ ...p, captura }));
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function guardarPago(confirmarReferencia: boolean) {
    setError('');
    setOk('');
    if (montoPago <= 0) return setError(t.pago);
    if (!pago.captura) return setError(t.faltaCaptura);
    setEnviando(true);
    try {
      const r = await pedir<{ recibo: { id: string } | null }>('POST', `${ruta}/pagos`, {
        monto: montoPago,
        captura: pago.captura,
        referencia: b.valores.referencia,
        clave: pago.clave,
        confirmarReferencia,
      });
      setPago({ captura: '', clave: nuevaClave() });
      await b.limpiar();
      setRefUsada(false);
      setOk(t.pagoHecho);
      if (r.recibo) setRecibo(r.recibo.id);
      releer();
    } catch (x) {
      setRefUsada(x instanceof ErrorApi && x.campo === 'referencia_usada');
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  async function confirmarAccion() {
    if (!accion) return;
    setError('');
    setOk('');
    setEnviando(true);
    const ruta =
      accion.que === 'fiado'
        ? `/datos/admin/conductores-ciudad/fiados/${accion.id}/anular`
        : accion.que === 'pago'
          ? `/datos/admin/conductores-ciudad/pagos-fiado/${accion.id}/anular`
          : `/datos/admin/conductores-ciudad/cargas/${accion.id}/pasar-a-fiado`;
    try {
      const r = await pedir<{ recibo: { id: string } | null }>('POST', ruta, { motivo: porQue });
      setAccion(null);
      setPorQue('');
      if (r.recibo) setRecibo(r.recibo.id);
      releer();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  // El botón repite a quién y cuánto: en una lista de casos nunca «Anular» a secas.
  const motivoAccion = (id: string, que: 'fiado' | 'pago' | 'pasar', monto: string) =>
    accion?.id === id && accion.que === que ? (
      <div className="cuenta-fiado-motivo">
        <label className="campo">
          {t.porQue}
          <input value={porQue} onChange={(e) => setPorQue(e.target.value)} />
        </label>
        <div className="fila-botones">
          <button
            type="button"
            className="boton"
            disabled={enviando || porQue.trim().length < 5}
            onClick={() => void confirmarAccion()}
          >
            {que === 'pasar'
              ? t.confirmarPasar(monto, conductor.nombre)
              : que === 'fiado'
                ? t.confirmarAnularFiado(monto, conductor.nombre)
                : t.confirmarAnularPago(monto, conductor.nombre)}
          </button>
          <button type="button" className="boton secundario" onClick={() => setAccion(null)}>
            {t.volver}
          </button>
        </div>
      </div>
    ) : null;
  return (
    <div className="flex-tarjeta cuenta-fiado" data-testid="cuenta-fiado">
      <header className="recibo-saldo-cabeza">
        <h3>{t.cuentaDe(conductor.nombre)}</h3>
        <span
          className={`pd-caso-monto pd-caso-monto-${cuenta.debe > 0 ? 'problema' : 'neutro'}`}
          data-testid="cuenta-fiado-debe"
        >
          {cuenta.debe > 0 ? `${t.debe} ${dinero(cuenta.debe)}` : t.noDebe}
        </span>
      </header>
      <p className="pista">{t.topeFiado(dinero(cuenta.tope))}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" aria-live="polite">
          {ok}
        </p>
      ) : null}
      {recibo ? (
        <ReciboSaldo
          key={recibo}
          reciboId={recibo}
          idioma={idioma}
          alCerrar={() => setRecibo('')}
        />
      ) : null}
      {cuenta.debe > 0 ? (
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
      ) : null}
      {cuenta.debe > 0 ? (
        <form
          className="formulario cuenta-fiado-pago"
          data-testid="fiado-pago"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guardarPago(false);
          }}
        >
          <label className="campo">
            {t.pago}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              autoFocus={pagando}
              value={b.valores.monto}
              onChange={(e) => b.cambiar('monto', e.target.value)}
            />
          </label>
          <div className="campo">
            <span>{t.captura}</span>
            <div className="fila-botones">
              <label className="boton secundario">
                {t.tomarFoto}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  disabled={subiendo}
                  onChange={(e) => {
                    void subir(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="boton secundario">
                {subiendo ? t.subiendo : pago.captura ? t.cambiarCaptura : t.subirCaptura}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  data-testid="fiado-captura"
                  disabled={subiendo}
                  onChange={(e) => {
                    void subir(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {pago.captura ? (
              <small className="texto-exito" data-testid="fiado-captura-lista">
                {t.capturaLista}
              </small>
            ) : (
              <small className="pista">{t.capturaFalta}</small>
            )}
          </div>
          <label className="campo">
            {t.referencia}
            <input
              value={b.valores.referencia}
              onChange={(e) => b.cambiar('referencia', e.target.value)}
            />
          </label>
          <div className="fila-botones">
            <button type="submit" className="boton exito" disabled={enviando || subiendo}>
              {t.guardarPago(montoPago > 0 ? dinero(montoPago) : '', conductor.nombre)}
            </button>
            {refUsada ? (
              <button
                type="button"
                className="boton secundario"
                disabled={enviando}
                onClick={() => void guardarPago(true)}
              >
                {t.confirmarReferencia}
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
      <h4>{t.historial}</h4>
      {cuenta.movimientos.length === 0 ? (
        <p className="pista">{t.sinMovimientos}</p>
      ) : (
        <ListaCasos testId="fiado-movimientos">
          {cuenta.movimientos.map((m) => {
            const sube = m.que === 'fiado' || m.que === 'anulacion_pago';
            const vivo = !m.anulado && (m.que === 'fiado' || m.que === 'pago');
            return (
              <TarjetaCaso
                key={`${m.que}-${m.id}`}
                quien={`${new Map(Object.entries(t.que)).get(m.que) ?? m.que}${m.anulado && (m.que === 'fiado' || m.que === 'pago') ? ` · ${t.anulado}` : ''}`}
                monto={formatearMonto(m.monto, m.moneda, idioma)}
                montoTono={sube ? 'problema' : 'exito'}
                detalle={`${fecha(m.cuando, idioma)} · ${m.autor || '—'}${m.nota ? ` · ${m.nota}` : ''}${m.referencia ? ` · ${m.referencia}` : ''} · ${t.debia}: ${formatearMonto(m.debe, m.moneda, idioma)}`}
                acciones={
                  <>
                    {m.recibo ? (
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => setRecibo(m.recibo?.id ?? '')}
                      >
                        {t.verRecibo} {m.recibo.numero}
                      </button>
                    ) : null}
                    {m.captura && m.que === 'pago' ? (
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => {
                          void api
                            .verFoto(`${ruta}/captura/${m.captura ?? ''}`)
                            .then(setFoto)
                            .catch((x: unknown) => setError(mensaje(x)));
                        }}
                      >
                        {t.verCaptura}
                      </button>
                    ) : null}
                    {vivo ? (
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => {
                          setPorQue('');
                          setAccion({ que: m.que === 'fiado' ? 'fiado' : 'pago', id: m.id });
                        }}
                      >
                        {m.que === 'fiado'
                          ? t.anularFiado(
                              formatearMonto(m.monto, m.moneda, idioma),
                              conductor.nombre,
                            )
                          : t.anularPago(
                              formatearMonto(m.monto, m.moneda, idioma),
                              conductor.nombre,
                            )}
                      </button>
                    ) : null}
                  </>
                }
              >
                {vivo
                  ? motivoAccion(
                      m.id,
                      m.que === 'fiado' ? 'fiado' : 'pago',
                      formatearMonto(m.monto, m.moneda, idioma),
                    )
                  : null}
              </TarjetaCaso>
            );
          })}
        </ListaCasos>
      )}
      {foto ? (
        <p>
          <img className="cuenta-fiado-foto" src={foto} alt={t.verCaptura} loading="lazy" />
        </p>
      ) : null}
      {cuenta.cargasParaPasar.length > 0 ? (
        <>
          <h4>{t.pasar}</h4>
          <ListaCasos testId="fiado-pasar">
            {cuenta.cargasParaPasar.map((c) => (
              <TarjetaCaso
                key={c.id}
                quien={c.motivo}
                monto={formatearMonto(c.monto, c.moneda, idioma)}
                montoTono="exito"
                detalle={fecha(c.creadoEn, idioma)}
                acciones={
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => {
                      setPorQue('');
                      setAccion({ que: 'pasar', id: c.id });
                    }}
                  >
                    {t.pasarBoton(formatearMonto(c.monto, c.moneda, idioma), conductor.nombre)}
                  </button>
                }
              >
                {motivoAccion(c.id, 'pasar', formatearMonto(c.monto, c.moneda, idioma))}
              </TarjetaCaso>
            ))}
          </ListaCasos>
        </>
      ) : null}
      {cuenta.recibos.length > 0 ? (
        <>
          <h4>{t.recibos}</h4>
          <ul className="cuenta-fiado-recibos" data-testid="fiado-recibos">
            {cuenta.recibos.map((r) => (
              <li key={r.id}>
                <button type="button" className="enlace" onClick={() => setRecibo(r.id)}>
                  {r.numero}
                </button>{' '}
                · {etiquetaMotivoRecibo(r.motivo, idioma)} ·{' '}
                {formatearMonto(r.monto, r.moneda, idioma)} · {fecha(r.creadoEn, idioma)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="fila-botones">
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cerrarCuenta}
        </button>
      </div>
    </div>
  );
}
