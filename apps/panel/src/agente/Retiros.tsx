import { avisoLectura, type Lectura } from '@tumbite/compartido/src/comprobante';
import { leerComprobanteWeb } from '@tumbite/compartido/src/lecturaWeb';
import { textosOperaciones } from './Operaciones';
import { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  enIdioma,
  exigeReferenciaPagoMovil,
  formatearMonto,
  referenciaPagoMovilCompleta,
} from '@tumbite/compartido';
import { BotonCamara } from '../panel/camara';
import { CambiosRetiro, type CambioRetiro } from '../CambiosRetiro';
import { CorregirRetiro } from './CorregirRetiro';
import { pedir, subirFotoAgente, verFotoAgente } from './zonaPanel';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — todos los países sin retiro por Stripe (hoy
 * Venezuela). «Retiros por pagar» del Gerente de Zona: los conductores de SU zona que pidieron
 * retirar a su pago móvil, con el monto en dólares y en bolívares a la tasa de hoy, y los datos para
 * copiar. Transfiere, adjunta la captura (obligatoria: «Tomar foto» o subir la imagen) y solo
 * entonces se habilita «Marcar como pagado». El servidor decide todo lo de dinero.
 */
export const TEXTOS_RETIROS = {
  es: {
    pestana: 'Retiros',
    porPagarN: (n: number) => (n === 1 ? '1 retiro por pagar' : `${n} retiros por pagar`),
    titulo: 'Retiros por pagar',
    ayuda:
      'Transfiere por pago móvil a cada conductor, adjunta la captura y márcalo como pagado. Tienes hasta 72 horas desde que lo pidió.',
    vacio: 'No hay retiros por pagar en tu zona.',
    tasa: (t: string, fecha: string) => `Tasa del ${fecha}: Bs. ${t} por dólar.`,
    sinTasa: 'Todavía no hay tasa del día: transfiere el monto en dólares a la tasa oficial.',
    pidio: (h: number) => (h < 1 ? 'Lo pidió hace menos de una hora' : `Lo pidió hace ${h} h`),
    atrasado: 'Plazo de 72 horas vencido',
    banco: 'Banco',
    cedula: 'Cédula',
    telefono: 'Celular',
    montoBs: 'Monto en bolívares',
    copiar: 'Copiar',
    copiado: 'Copiado',
    captura: 'Captura de la transferencia',
    subir: 'Subir imagen',
    subiendo: 'Subiendo…',
    capturaLista: 'Captura adjunta.',
    quitar: 'Cambiarla',
    referencia: 'Número de referencia (opcional)',
    referenciaObligatoria: 'Número de referencia',
    faltaReferencia: 'Escribe el número de referencia del comprobante.',
    referenciaCorrecta: 'El número es correcto',
    referenciaCorrectaAyuda:
      'Si de verdad es el número de este pago, se marca pagado y el equipo de Divoox lo revisa.',
    pagar: 'Marcar como pagado',
    pagando: 'Guardando…',
    falta: 'Adjunta la captura del pago para poder marcarlo como pagado.',
    pagadoAviso: (n: string) => `Listo. A ${n} le llegó el aviso de que su retiro fue pagado.`,
    cambiaron: 'Los datos de este retiro cambiaron mientras lo tenías abierto',
    cambiaronAntes: (d: string) => `Tú tenías a la vista: ${d}.`,
    cambiaronSinTransferir: 'Si todavía no transferiste, usa los datos nuevos de arriba.',
    cambiaronYaTransferi:
      'Si ya transferiste a los datos anteriores, no transfieras otra vez. Pregúntale al conductor si le llegó. Si le llegó, toca «Corregir datos», vuelve a poner los anteriores y márcalo como pagado. Si no le llegó, guarda tu captura y escríbele a Divoox.',
    cambiaronVisto: 'Ya vi los datos nuevos',
    recientes: 'Cerrados en los últimos 30 días',
    pagadoPor: (g: string) => `Pagado por ${g}`,
    anulado: 'Anulado por Divoox',
    devuelto: 'Devuelto al conductor',
    verCaptura: 'Ver captura',
    ocultar: 'Ocultar',
    // C-CAJA-GERENTE: solo vale lo que está en el sistema.
    enMano: 'Dinero de Divoox en tu mano',
    enManoAyuda:
      'Lo que Divoox te envió menos los retiros que pagaste aquí con su captura. Úsalo para pagar los retiros de tu zona.',
    enRevision: (n: number) =>
      n === 1 ? '1 pago tuyo está en revisión.' : `${n} pagos tuyos están en revisión.`,
    // C-GERENTE-DOS-CAJAS
    fondoBs: 'Fondo para pagar (Bs.)',
    fondoBsAyuda:
      'Los bolívares que Divoox te transfirió. Cada pago resta la ganancia del conductor a la tasa del día del pago.',
    fondoBsBajo: 'Tu fondo está bajo. Avísale a Divoox para que te lo recargue.',
    // C-FONDO-PROPIO-GERENTE: los bolívares los pone él de su cuenta.
    fondoPropioAyuda:
      'Los bolívares que pones tú de tu cuenta y que Divoox anotó aquí. Cada pago resta la ganancia del conductor a la tasa del día del pago.',
    fondoPropioBajo:
      'Tu fondo está bajo. Dile a Divoox cuánto agregas de tu cuenta para que lo anote.',
    pasoFondoPropio:
      'Paga desde tu cuenta con los bolívares de tu fondo propio, hasta lo que está anotado aquí.',
    fondoPropio: 'Fondo propio del Gerente, sin captura',
    historialBs: 'Movimientos del fondo',
    carga: 'Carga de Divoox',
    devolucion: 'Devuelto a Divoox',
    pagoA: (quien: string) => `Pago a ${quien}`,
    aTasa: (usd: string, tasa: string) => `${usd} a tasa ${tasa}`,
    enRevisionCorta: 'En revisión',
    montoCaptura: (moneda: string) => `Monto que transferiste (${moneda}), como sale en tu captura`,
    faltaMonto: 'Escribe el monto que transferiste, como sale en tu captura.',
    noCuadra:
      'El monto de tu captura no cuadra con lo que había que transferir. Quedó pagado, pero en revisión: Divoox mirará tu captura.',
  },
  en: {
    pestana: 'Payouts',
    porPagarN: (n: number) => (n === 1 ? '1 payout to send' : `${n} payouts to send`),
    titulo: 'Payouts to send',
    ayuda:
      'Send each driver a mobile payment, attach the screenshot, and mark it as paid. You have up to 72 hours from the request.',
    vacio: 'There are no payouts to send in your zone.',
    tasa: (t: string, fecha: string) => `Rate on ${fecha}: Bs. ${t} per dollar.`,
    sinTasa: 'Today’s rate isn’t available yet: send the dollar amount at the official rate.',
    pidio: (h: number) => (h < 1 ? 'Requested less than an hour ago' : `Requested ${h} h ago`),
    atrasado: '72-hour deadline passed',
    banco: 'Bank',
    cedula: 'ID number',
    telefono: 'Phone',
    montoBs: 'Amount in bolívares',
    copiar: 'Copy',
    copiado: 'Copied',
    captura: 'Transfer screenshot',
    subir: 'Upload image',
    subiendo: 'Uploading…',
    capturaLista: 'Screenshot attached.',
    quitar: 'Change it',
    referencia: 'Reference number (optional)',
    referenciaObligatoria: 'Reference number',
    faltaReferencia: 'Enter the reference number from the receipt.',
    referenciaCorrecta: 'The number is correct',
    referenciaCorrectaAyuda:
      'If it really is the number for this payment, it’s marked as paid and the Divoox team reviews it.',
    pagar: 'Mark as paid',
    pagando: 'Saving…',
    falta: 'Attach the payment screenshot to mark it as paid.',
    pagadoAviso: (n: string) => `Done. ${n} was notified that the payout was paid.`,
    cambiaron: 'The details of this payout changed while you had it open',
    cambiaronAntes: (d: string) => `You were looking at: ${d}.`,
    cambiaronSinTransferir: 'If you haven’t sent the transfer yet, use the new details above.',
    cambiaronYaTransferi:
      'If you already sent it to the previous details, don’t send it again. Ask the driver if it arrived. If it did, tap “Correct details,” put the previous ones back, and mark it as paid. If it didn’t, keep your screenshot and write to Divoox.',
    cambiaronVisto: 'I’ve seen the new details',
    recientes: 'Closed in the last 30 days',
    pagadoPor: (g: string) => `Paid by ${g}`,
    anulado: 'Canceled by Divoox',
    devuelto: 'Returned to the driver',
    verCaptura: 'See screenshot',
    ocultar: 'Hide',
    enMano: 'Divoox money on hand',
    enManoAyuda:
      'What Divoox sent you minus the payouts you paid here with their screenshot. Use it to pay the payouts in your zone.',
    enRevision: (n: number) =>
      n === 1 ? '1 of your payments is under review.' : `${n} of your payments are under review.`,
    fondoBs: 'Fund to pay drivers (local currency)',
    fondoBsAyuda:
      'The local currency Divoox sent you. Each payment takes off the driver’s earnings at that day’s rate.',
    fondoBsBajo: 'Your fund is low. Let Divoox know so they can top it up.',
    fondoPropioAyuda:
      'The local currency you provide from your own account, as recorded here by Divoox. Each payment takes off the driver’s earnings at that day’s rate.',
    fondoPropioBajo:
      'Your fund is low. Tell Divoox how much you’re adding from your account so it can be recorded.',
    pasoFondoPropio:
      'Pay from your own account with your own fund, up to the amount recorded here.',
    fondoPropio: 'Manager’s own fund, no screenshot',
    historialBs: 'Fund activity',
    carga: 'Load from Divoox',
    devolucion: 'Returned to Divoox',
    pagoA: (quien: string) => `Paid to ${quien}`,
    aTasa: (usd: string, tasa: string) => `${usd} at a rate of ${tasa}`,
    enRevisionCorta: 'Under review',
    montoCaptura: (moneda: string) => `Amount you sent (${moneda}), as shown on your screenshot`,
    faltaMonto: 'Enter the amount you sent, as shown on your screenshot.',
    noCuadra:
      'The amount on your screenshot doesn’t match what had to be sent. It’s marked paid, but under review: Divoox will check your screenshot.',
  },
};

type Retiro = {
  id: string;
  monto: number;
  moneda: string;
  pais: string;
  banco: string;
  bancoNombre: string;
  cedula: string;
  telefono: string;
  estado: 'pendiente' | 'pagado' | 'anulado';
  conCaptura: boolean;
  referencia: string;
  pagoMontoLocal: number | null;
  pagadoEn: string | null;
  creadoEn: string;
  horas: number;
  atrasado: boolean;
  conductor: string;
  gerente: string | null;
  /** C-GERENTE-OPERACIONES: si lo pagó un Gerente de Operaciones, su nombre corto. */
  hechoPor?: string | null;
  montoLocal: number | null;
  motivo?: string;
  /** C-RETIRO-CORREGIR-DATOS: quién lo corrigió o lo devolvió, el más nuevo primero. */
  cambios?: CambioRetiro[];
};
type Lista = {
  horas: number;
  tasa: { tasa: number; fecha: string } | null;
  retiros: Retiro[];
  /** C-CAJA-GERENTE: el dinero de Divoox que tiene en la mano. */
  caja?: {
    enMano: number;
    enRevision: number;
    /** C-GERENTE-DOS-CAJAS: su fondo para pagar en bolívares, con sus últimos movimientos. */
    fondoBs?: {
      disponible: number;
      cargado: number;
      enRevision: number;
      bajo: boolean;
      /** C-FONDO-PROPIO-GERENTE: hoy lo pone él de su cuenta. */
      propio?: boolean;
      movimientos: {
        id: string;
        fecha: string;
        tipo: 'carga' | 'devolucion' | 'pago_retiro' | 'pago_efectivo';
        bs: number;
        usd: number | null;
        tasa: number | null;
        conductor: string | null;
        estado: 'coincide' | 'revisar' | 'no_coincide';
        propio?: boolean;
      }[];
    };
  };
};

/**
 * C-RETIRO-CORREGIR-DATOS: a dónde se transfiere. Al marcar pagado se manda lo que estaba A LA VISTA; si
 * alguien lo corrigió mientras tanto, el servidor no lo marca y la tarjeta lo explica.
 */
type Destino = { banco: string; cedula: string; telefono: string };
const destinoDe = (r: Destino): Destino => ({
  banco: r.banco,
  cedula: r.cedula,
  telefono: r.telefono,
});
const otroDestino = (a: Destino, b: Destino) =>
  a.banco !== b.banco || a.cedula !== b.cedula || a.telefono !== b.telefono;

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/**
 * Lo que tenía A LA VISTA en cada retiro por pagar, por id: la primera vez que se le mostró, o la última
 * que dijo «Ya vi los datos nuevos». Vive fuera de las tarjetas y releer la lista nunca lo pisa: si
 * viviera dentro, remontar una tarjeta daría por vistos unos datos que nadie miró, y se marcaría pagado
 * un dinero que salió a los de antes.
 */
type Vistos = ReadonlyMap<string, Destino>;
type Memoria = [Vistos, (cambio: (m: Vistos) => Vistos) => void];
const conLoNuevo = (m: Vistos, retiros: Retiro[]): Vistos =>
  new Map([
    ...retiros.filter((r) => r.estado === 'pendiente').map((r) => [r.id, destinoDe(r)] as const),
    ...m,
  ]);

/** Los que esperan pago (para el número de la pestaña y la portada). */
export function useRetirosPorPagar() {
  const [n, setN] = useState(0);
  const [vistos, setVistos] = useState<Vistos>(new Map());
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<Lista>('GET', '/datos/agent/withdrawals')
      .then((r) => vivo && setN(r.retiros.filter((x) => x.estado === 'pendiente').length))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  // Al pagar uno, el número de la pestaña baja (C-CAMPANA: los números del menú son tareas).
  return {
    porPagar: n,
    releer: () => setVuelta((v) => v + 1),
    memoria: [vistos, setVistos] as Memoria,
  };
}

export function RetirosPorPagar({
  idioma,
  alCambiar,
  memoria,
}: {
  idioma: Idioma;
  /** Lo visto, guardado en el panel: sobrevive a cambiar de pestaña. */
  memoria?: Memoria;
  /** Se pagó uno: la pestaña actualiza su número. */
  alCambiar?: () => void;
}) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const [lista, setLista] = useState<Lista | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const propia = useState<Vistos>(new Map());
  const [vistos, setVistos] = memoria ?? propia;
  // Cuántas veces corrigió o devolvió él CADA retiro: solo esa tarjeta empieza de nuevo.
  const [propios, setPropios] = useState<ReadonlyMap<string, number>>(new Map());
  const recibir = useCallback(
    (d: Lista) => {
      setVistos((m) => conLoNuevo(m, d.retiros));
      setLista(d);
    },
    [setVistos],
  );
  const leer = useCallback(async () => {
    try {
      setError('');
      recibir(await pedir<Lista>('GET', '/datos/agent/withdrawals'));
    } catch (x) {
      setLista(null);
      setError(mensaje(x));
    }
  }, [recibir]);
  useEffect(() => {
    let vivo = true;
    pedir<Lista>('GET', '/datos/agent/withdrawals')
      .then((d) => {
        if (vivo) recibir(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, [recibir]);
  if (!lista)
    return error ? (
      <p className="error-general" role="alert">
        {aviso} {error}
        <button type="button" className="boton secundario" onClick={() => void leer()}>
          {idioma === 'en' ? 'Reload' : 'Volver a consultar'}
        </button>
      </p>
    ) : null;
  const porPagar = lista.retiros
    .filter((r) => r.estado === 'pendiente')
    .sort((a, b) => b.horas - a.horas);
  const en = idioma === 'en';
  const bs = lista.caja?.fondoBs;
  const moneda = bs && bs.cargado > 0 ? 'VES' : 'USD';
  const disponible = moneda === 'VES' ? bs?.disponible : lista.caja?.enMano;
  const comparables = porPagar.every((r) =>
    moneda === 'VES' ? r.montoLocal != null : r.moneda === 'USD',
  );
  const total = porPagar.reduce(
    (n, r) => n + (moneda === 'VES' ? (r.montoLocal ?? 0) : r.monto),
    0,
  );
  const vencidos = porPagar.filter((r) => r.atrasado).length;
  const montos = new Map<string, number>();
  for (const r of porPagar) montos.set(r.moneda, (montos.get(r.moneda) ?? 0) + r.monto);
  const cerrados = lista.retiros.filter((r) => r.estado !== 'pendiente');
  const tasaTexto = (n: number) =>
    n.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  return (
    <section className="agente-flujo agente-retiros" data-testid="agente-retiros">
      <h1>{t.titulo}</h1>
      {lista.caja?.fondoBs && lista.caja.fondoBs.cargado > 0 ? (
        <FondoBsGerente t={t} idioma={idioma} f={lista.caja.fondoBs} tasaTexto={tasaTexto} />
      ) : lista.caja ? (
        <div className="agente-en-mano" data-testid="agente-en-mano">
          <span>{t.enMano}</span>
          <strong>{formatearMonto(lista.caja.enMano, 'USD', idioma)}</strong>
          <small className="pista">{t.enManoAyuda}</small>
          {lista.caja.enRevision ? (
            <small className="peligro">{t.enRevision(lista.caja.enRevision)}</small>
          ) : null}
        </div>
      ) : null}
      <article className="agente-op-bloque" data-testid="resumen-retiros">
        <h2>{t.porPagarN(porPagar.length)}</h2>
        {porPagar.length > 0 && (
          <>
            <strong>
              {en ? 'Total pending · ' : 'Total pendiente · '}
              {[...montos].map(([m, n]) => formatearMonto(n, m, idioma)).join(' · ')}
              {moneda === 'VES' && comparables ? ' · ' + formatearMonto(total, moneda, idioma) : ''}
            </strong>
            <p>
              {en ? 'Past due' : 'Fuera de plazo'} · {vencidos}
            </p>
            {disponible != null && comparables && (
              <p className={total > disponible ? 'peligro' : 'pista'}>
                {total > disponible
                  ? en
                    ? 'Shortfall'
                    : 'Faltan'
                  : en
                    ? 'Remaining after all payments'
                    : 'Quedaría tras pagar todo'}{' '}
                · {formatearMonto(Math.abs(disponible - total), moneda, idioma)}
              </p>
            )}
            <ol>
              <li>
                {bs?.propio
                  ? t.pasoFondoPropio
                  : en
                    ? 'Confirm assigned funds with your zone manager or Divoox. Never use personal funds.'
                    : 'Confirma los fondos asignados con tu Gerente de Zona o Divoox. No uses dinero personal.'}
              </li>
              <li>
                {en
                  ? 'Check payment history, recipient and amount before transferring once.'
                  : 'Revisa el historial, el destinatario y el monto antes de hacer una sola transferencia.'}
              </li>
              <li>
                {en
                  ? 'Attach proof, enter the amount sent and mark paid only after bank confirmation.'
                  : 'Adjunta la captura, indica el monto enviado y marca como pagado solo si el banco confirmó la transferencia.'}
              </li>
            </ol>
          </>
        )}
      </article>

      <p className="pista">{t.ayuda}</p>
      {porPagar.some((r) => r.pais === 'VE') ? (
        <p className="pista">
          {lista.tasa ? t.tasa(tasaTexto(lista.tasa.tasa), lista.tasa.fecha) : t.sinTasa}
        </p>
      ) : null}
      {aviso ? (
        <p className="agente-aviso exito" role="status">
          {aviso}
        </p>
      ) : null}
      {porPagar.length === 0 ? <p className="pista">{t.vacio}</p> : null}
      {porPagar.map((r) => (
        <PorPagar
          key={`${r.id}-${propios.get(r.id) ?? 0}`}
          r={r}
          idioma={idioma}
          vistos={vistos.get(r.id) ?? destinoDe(r)}
          alVerlos={() => setVistos((m) => new Map([...m, [r.id, destinoDe(r)]]))}
          alReleer={() => void leer()}
          alPagar={(nombre, cuadra) => {
            setAviso(cuadra ? t.pagadoAviso(nombre) : `${t.pagadoAviso(nombre)} ${t.noCuadra}`);
            void leer();
            alCambiar?.();
          }}
          alCorregir={(texto) => {
            setAviso(texto);
            // Lo cambió él: ESTA tarjeta empieza de nuevo con lo que acaba de guardar. Las demás, intactas.
            setVistos((m) => new Map([...m].filter(([id]) => id !== r.id)));
            setPropios((m) => new Map([...m, [r.id, (m.get(r.id) ?? 0) + 1]]));
            void leer();
            alCambiar?.();
          }}
        />
      ))}
      {cerrados.length ? (
        <>
          <h2>{t.recientes}</h2>
          <ul className="agente-lista">
            {cerrados.map((r) => (
              <Cerrado key={r.id} r={r} idioma={idioma} />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function Copiable({
  etiqueta,
  valor,
  idioma,
}: {
  etiqueta: string;
  valor: string;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const [hecho, setHecho] = useState(false);
  return (
    <div className="agente-copiable">
      <dt>{etiqueta}</dt>
      <dd>
        <span>{valor}</span>
        <button
          type="button"
          className="enlace"
          aria-label={`${t.copiar}: ${etiqueta}`}
          onClick={() => {
            void navigator.clipboard?.writeText(valor).then(() => {
              setHecho(true);
              setTimeout(() => setHecho(false), 1500);
            });
          }}
        >
          <Copy size={14} aria-hidden="true" /> {hecho ? t.copiado : t.copiar}
        </button>
      </dd>
    </div>
  );
}

function PorPagar({
  r,
  idioma,
  vistos,
  alVerlos,
  alReleer,
  alPagar,
  alCorregir,
}: {
  r: Retiro;
  idioma: Idioma;
  /** Los datos que tenía a la vista: si `r` ya trae otros, se avisa y no se paga. */
  vistos: Destino;
  alVerlos: () => void;
  alReleer: () => void;
  alPagar: (nombre: string, cuadra: boolean) => void;
  alCorregir: (aviso: string) => void;
}) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const cambiaron = otroDestino(vistos, r);
  const [captura, setCaptura] = useState('');
  const [sugerencia, sugerir] = useState<Lectura>({});
  const monedaCaptura = r.montoLocal != null ? 'VES' : 'USD';
  const [montoCaptura, setMontoCaptura] = useState('');
  const [referencia, setReferencia] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState('');
  // C-REFERENCIA-UNICA-RETIRO: el servidor dice que ya usó esa referencia; puede confirmarla.
  const [referenciaRepetida, setReferenciaRepetida] = useState(false);
  // C-REFERENCIA-OBLIGATORIA: en Venezuela todo pago móvil trae su número (4 dígitos o más).
  const exigeReferencia = exigeReferenciaPagoMovil(r.pais);
  const [faltaReferencia, setFaltaReferencia] = useState(false);
  const bsNumero =
    r.montoLocal != null
      ? (r.montoLocal / 100).toLocaleString('es', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : '';
  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setSubiendo(true);
    try {
      const x = await subirFotoAgente<{ captura: string }>(
        archivo,
        `/datos/agent/withdrawals/${r.id}/proof`,
      );
      const d = await leerComprobanteWeb(archivo);
      sugerir(d);
      if (d.moneda === monedaCaptura && d.centavos)
        setMontoCaptura((actual) => actual || ((d.centavos ?? 0) / 100).toFixed(2));
      setReferencia((actual) => actual || d.referencia || '');
      setCaptura(x.captura);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function pagar(confirmarReferencia = false) {
    if (!captura) return setError(t.falta);
    // «7.300,50» (como escriben en Venezuela) o «7300.50».
    const normal = montoCaptura.includes(',')
      ? montoCaptura.replace(/\./g, '').replace(',', '.')
      : montoCaptura;
    const centavos = Math.round(Number(normal) * 100);
    if (!Number.isFinite(centavos) || centavos <= 0) return setError(t.faltaMonto);
    if (exigeReferencia && !referenciaPagoMovilCompleta(referencia)) {
      setFaltaReferencia(true);
      return setError(t.faltaReferencia);
    }
    setFaltaReferencia(false);
    setError('');
    setReferenciaRepetida(false);
    setPagando(true);
    try {
      const x = await pedir<{ retiro: { estadoCaptura: string | null } }>(
        'POST',
        `/datos/agent/withdrawals/${r.id}/pay`,
        { captura, referencia, montoCaptura: centavos, confirmarReferencia, vistos },
      );
      alPagar(r.conductor, x.retiro.estadoCaptura !== 'revisar');
    } catch (x) {
      setReferenciaRepetida(x instanceof ErrorApi && x.estado === 409 && x.campo === 'referencia');
      setError(mensaje(x));
      if (x instanceof ErrorApi && x.datos?.codigo === 'datos_cambiaron') alReleer();
    } finally {
      setPagando(false);
    }
  }
  function quitarCaptura() {
    setCaptura('');
    setReferencia('');
    setMontoCaptura('');
    sugerir({});
  }
  return (
    <article
      className={`agente-retiro${r.atrasado ? ' atrasado' : ''}`}
      data-testid="agente-retiro"
    >
      <header>
        <div>
          <strong>{r.conductor}</strong>
          <small className={r.atrasado ? 'peligro' : undefined}>
            {t.pidio(r.horas)} ·{' '}
            {r.atrasado
              ? t.atrasado
              : (idioma === 'en' ? 'Hours left' : 'Tiempo restante') +
                ' ≈ ' +
                Math.max(0, 72 - r.horas) +
                ' h'}
          </small>
        </div>
        <div className="agente-retiro-monto">
          <strong>{formatearMonto(r.monto, r.moneda, idioma)}</strong>
          {r.montoLocal != null ? (
            <small>{formatearMonto(r.montoLocal, 'VES', idioma)}</small>
          ) : null}
        </div>
      </header>
      <dl>
        <Copiable
          etiqueta={t.banco}
          valor={
            r.bancoNombre && r.bancoNombre !== r.banco ? `${r.banco} · ${r.bancoNombre}` : r.banco
          }
          idioma={idioma}
        />
        <Copiable etiqueta={t.cedula} valor={r.cedula} idioma={idioma} />
        <Copiable etiqueta={t.telefono} valor={r.telefono} idioma={idioma} />
        {bsNumero ? <Copiable etiqueta={t.montoBs} valor={bsNumero} idioma={idioma} /> : null}
      </dl>
      {cambiaron ? (
        <div className="agente-confirmar" role="alert" data-testid="agente-retiro-cambiaron">
          <strong>{t.cambiaron}</strong>
          <p>{t.cambiaronAntes([vistos.banco, vistos.cedula, vistos.telefono].join(' · '))}</p>
          <p>{t.cambiaronSinTransferir}</p>
          <p>{t.cambiaronYaTransferi}</p>
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              // La captura era de los datos de antes: para pagar con los nuevos se adjunta la suya.
              quitarCaptura();
              setError('');
              alVerlos();
            }}
          >
            {t.cambiaronVisto}
          </button>
        </div>
      ) : null}
      <CambiosRetiro cambios={r.cambios} idioma={idioma} />
      <CorregirRetiro r={r} idioma={idioma} alListo={alCorregir} />
      <div className="campo">
        <span className="etiqueta">{t.captura}</span>
        {captura ? (
          <p className="exito">
            {t.capturaLista}{' '}
            <button type="button" className="enlace" onClick={quitarCaptura}>
              {t.quitar}
            </button>
          </p>
        ) : (
          <div className="agente-botones">
            <BotonCamara
              idioma={idioma}
              deshabilitado={subiendo}
              alTomar={(f) => void subir(f)}
              alFallar={setError}
            />
            <label className="boton secundario agente-escanear">
              {subiendo ? t.subiendo : t.subir}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={subiendo}
                data-testid="agente-retiro-subir"
                onChange={(e) => {
                  void subir(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>
      <div className="campo">
        {captura ? (
          <p role="status">
            {avisoLectura(sugerencia, idioma === 'en', monedaCaptura, r.montoLocal ?? r.monto)}
          </p>
        ) : null}
        <label htmlFor={`monto-${r.id}`}>
          {t.montoCaptura(r.montoLocal != null ? 'Bs' : 'USD')}
        </label>
        <input
          id={`monto-${r.id}`}
          inputMode="decimal"
          maxLength={18}
          data-testid="agente-retiro-monto"
          value={montoCaptura}
          onChange={(e) => setMontoCaptura(e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </div>
      <div className="campo">
        <label htmlFor={`ref-${r.id}`}>
          {exigeReferencia ? t.referenciaObligatoria : t.referencia}
        </label>
        <input
          id={`ref-${r.id}`}
          inputMode="numeric"
          maxLength={40}
          required={exigeReferencia}
          aria-invalid={faltaReferencia || undefined}
          value={referencia}
          onChange={(e) => {
            setReferencia(e.target.value.replace(/[^\dA-Za-z-]/g, ''));
            if (faltaReferencia) {
              setFaltaReferencia(false);
              setError('');
            }
            if (referenciaRepetida) {
              setReferenciaRepetida(false);
              setError('');
            }
          }}
        />
      </div>
      {!captura ? (
        <p className="pista" data-testid="agente-retiro-falta">
          {t.falta}
        </p>
      ) : null}
      {error && !cambiaron ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {referenciaRepetida ? (
        <div className="campo">
          <p className="pista">{t.referenciaCorrectaAyuda}</p>
          <button
            type="button"
            className="boton secundario"
            data-testid="agente-retiro-referencia-correcta"
            disabled={pagando}
            onClick={() => void pagar(true)}
          >
            {t.referenciaCorrecta}
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="boton exito"
        data-testid="agente-retiro-pagar"
        disabled={!captura || !montoCaptura || pagando || subiendo || cambiaron}
        onClick={() => void pagar()}
      >
        {pagando ? t.pagando : t.pagar}
      </button>
    </article>
  );
}

function Cerrado({ r, idioma }: { r: Retiro; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const [imagen, setImagen] = useState('');
  const devuelto = r.cambios?.some((c) => c.accion === 'devuelto');
  return (
    <li>
      <span>{r.conductor}</span>
      <em className={r.estado === 'pagado' ? 'ok' : 'pendiente'}>
        {r.estado !== 'pagado'
          ? devuelto
            ? t.devuelto
            : t.anulado
          : r.hechoPor
            ? textosOperaciones(idioma).pagadoPorOperaciones(r.hechoPor)
            : t.pagadoPor(r.gerente ?? '')}
      </em>
      <strong>{formatearMonto(r.monto, r.moneda, idioma)}</strong>
      {r.cambios?.length ? (
        <div className="agente-retiro-cambios">
          <CambiosRetiro cambios={r.cambios} idioma={idioma} />
          {devuelto && r.motivo ? <small className="pista">{r.motivo}</small> : null}
        </div>
      ) : null}
      {r.conCaptura ? (
        <small>
          <button
            type="button"
            className="enlace"
            onClick={() => {
              if (imagen) return setImagen('');
              void verFotoAgente(`/datos/agent/withdrawals/${r.id}/proof`)
                .then(setImagen)
                .catch(() => undefined);
            }}
          >
            {imagen ? t.ocultar : t.verCaptura}
          </button>
        </small>
      ) : null}
      {imagen ? (
        <img
          loading="lazy"
          decoding="async"
          className="agente-retiro-captura"
          src={imagen}
          alt={t.verCaptura}
        />
      ) : null}
    </li>
  );
}

type FondoBsLista = NonNullable<NonNullable<Lista['caja']>['fondoBs']>;

/** C-GERENTE-DOS-CAJAS: su fondo para pagar en bolívares y cada movimiento con su tasa. */
function FondoBsGerente({
  t,
  idioma,
  f,
  tasaTexto,
}: {
  t: (typeof TEXTOS_RETIROS)['es'];
  idioma: Idioma;
  f: FondoBsLista;
  tasaTexto: (n: number) => string;
}) {
  const bs = (c: number) => formatearMonto(c, 'VES', idioma);
  const fecha = (iso: string) =>
    new Date(`${iso.replace(' ', 'T')}Z`).toLocaleDateString(idioma === 'es' ? 'es' : 'en-US', {
      day: 'numeric',
      month: 'short',
    });
  return (
    <>
      <div
        className={`agente-en-mano${f.bajo ? ' bajo' : ''}`}
        data-testid="agente-fondo-bs-retiros"
      >
        <span>{t.fondoBs}</span>
        <strong>{bs(f.disponible)}</strong>
        <small className="pista">{f.propio ? t.fondoPropioAyuda : t.fondoBsAyuda}</small>
        {f.bajo ? (
          <small className="peligro">{f.propio ? t.fondoPropioBajo : t.fondoBsBajo}</small>
        ) : null}
      </div>
      {f.movimientos.length ? (
        <details className="agente-historial-bs" data-testid="agente-historial-bs">
          <summary>{t.historialBs}</summary>
          <ul>
            {f.movimientos.map((m) => (
              <li key={`${m.tipo}-${m.id}`}>
                <span>
                  {fecha(m.fecha)} ·{' '}
                  {m.tipo === 'carga'
                    ? m.propio
                      ? t.fondoPropio
                      : t.carga
                    : m.tipo === 'devolucion'
                      ? t.devolucion
                      : t.pagoA(m.conductor ?? '')}
                  {m.usd != null && m.tasa != null && m.bs < 0
                    ? ` · ${t.aTasa(formatearMonto(m.usd, 'USD', idioma), tasaTexto(m.tasa))}`
                    : ''}
                  {m.estado === 'revisar' ? ` · ${t.enRevisionCorta}` : ''}
                </span>
                <strong className={m.bs < 0 ? 'peligro' : undefined}>
                  {`${m.bs < 0 ? '−' : '+'}${bs(Math.abs(m.bs))}`}
                </strong>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
