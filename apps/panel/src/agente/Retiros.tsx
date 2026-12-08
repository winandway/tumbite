import { textosOperaciones } from './Operaciones';
import { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { BotonCamara } from '../panel/camara';
import { api, pedir } from '../panel/api';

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
    tasa: (t: string) => `Tasa de hoy: Bs. ${t} por dólar.`,
    sinTasa: 'Todavía no hay tasa del día: transfiere el monto en dólares a la tasa oficial.',
    pidio: (h: number) => (h < 1 ? 'Lo pidió hace menos de una hora' : `Lo pidió hace ${h} h`),
    atrasado: 'Pasó de 72 horas: págalo ya',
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
    pagar: 'Marcar como pagado',
    pagando: 'Guardando…',
    falta: 'Adjunta la captura del pago para poder marcarlo como pagado.',
    pagadoAviso: (n: string) => `Listo. A ${n} le llegó el aviso de que su retiro fue pagado.`,
    recientes: 'Pagados en los últimos 30 días',
    pagadoPor: (g: string) => `Pagado por ${g}`,
    anulado: 'Anulado por Divoox',
    verCaptura: 'Ver captura',
    ocultar: 'Ocultar',
  },
  en: {
    pestana: 'Payouts',
    porPagarN: (n: number) => (n === 1 ? '1 payout to send' : `${n} payouts to send`),
    titulo: 'Payouts to send',
    ayuda:
      'Send each driver a mobile payment, attach the screenshot, and mark it as paid. You have up to 72 hours from the request.',
    vacio: 'There are no payouts to send in your zone.',
    tasa: (t: string) => `Today’s rate: Bs. ${t} per dollar.`,
    sinTasa: 'Today’s rate isn’t available yet: send the dollar amount at the official rate.',
    pidio: (h: number) => (h < 1 ? 'Requested less than an hour ago' : `Requested ${h} h ago`),
    atrasado: 'Over 72 hours: pay it now',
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
    pagar: 'Mark as paid',
    pagando: 'Saving…',
    falta: 'Attach the payment screenshot to mark it as paid.',
    pagadoAviso: (n: string) => `Done. ${n} was notified that the payout was paid.`,
    recientes: 'Paid in the last 30 days',
    pagadoPor: (g: string) => `Paid by ${g}`,
    anulado: 'Canceled by Divoox',
    verCaptura: 'See screenshot',
    ocultar: 'Hide',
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
};
type Lista = { horas: number; tasa: { tasa: number; fecha: string } | null; retiros: Retiro[] };

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** Los que esperan pago (para el número de la pestaña y la portada). */
export function useRetirosPorPagar() {
  const [n, setN] = useState(0);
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
  return { porPagar: n, releer: () => setVuelta((v) => v + 1) };
}

export function RetirosPorPagar({
  idioma,
  alCambiar,
}: {
  idioma: Idioma;
  /** Se pagó uno: la pestaña actualiza su número. */
  alCambiar?: () => void;
}) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const [lista, setLista] = useState<Lista | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const leer = useCallback(async () => {
    try {
      setLista(await pedir<Lista>('GET', '/datos/agent/withdrawals'));
    } catch (x) {
      setError(mensaje(x));
    }
  }, []);
  useEffect(() => {
    let vivo = true;
    pedir<Lista>('GET', '/datos/agent/withdrawals')
      .then((d) => {
        if (vivo) setLista(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, []);
  if (!lista)
    return error ? (
      <p className="error-general" role="alert">
        {error}
      </p>
    ) : null;
  const porPagar = lista.retiros.filter((r) => r.estado === 'pendiente');
  const cerrados = lista.retiros.filter((r) => r.estado !== 'pendiente');
  const tasaTexto = (n: number) =>
    n.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  return (
    <section className="agente-flujo agente-retiros" data-testid="agente-retiros">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.ayuda}</p>
      {porPagar.some((r) => r.pais === 'VE') ? (
        <p className="pista">{lista.tasa ? t.tasa(tasaTexto(lista.tasa.tasa)) : t.sinTasa}</p>
      ) : null}
      {aviso ? (
        <p className="agente-aviso exito" role="status">
          {aviso}
        </p>
      ) : null}
      {porPagar.length === 0 ? <p className="pista">{t.vacio}</p> : null}
      {porPagar.map((r) => (
        <PorPagar
          key={r.id}
          r={r}
          idioma={idioma}
          alPagar={(nombre) => {
            setAviso(t.pagadoAviso(nombre));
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
  alPagar,
}: {
  r: Retiro;
  idioma: Idioma;
  alPagar: (nombre: string) => void;
}) {
  const t = enIdioma(TEXTOS_RETIROS, idioma);
  const [captura, setCaptura] = useState('');
  const [referencia, setReferencia] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState('');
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
      const x = await api.subirFotoCon<{ captura: string }>(
        archivo,
        `/datos/agent/withdrawals/${r.id}/proof`,
      );
      setCaptura(x.captura);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function pagar() {
    if (!captura) return setError(t.falta);
    setError('');
    setPagando(true);
    try {
      await pedir('POST', `/datos/agent/withdrawals/${r.id}/pay`, { captura, referencia });
      alPagar(r.conductor);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setPagando(false);
    }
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
            {r.atrasado ? t.atrasado : t.pidio(r.horas)}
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
      <div className="campo">
        <span className="etiqueta">{t.captura}</span>
        {captura ? (
          <p className="exito">
            {t.capturaLista}{' '}
            <button type="button" className="enlace" onClick={() => setCaptura('')}>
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
        <label htmlFor={`ref-${r.id}`}>{t.referencia}</label>
        <input
          id={`ref-${r.id}`}
          inputMode="numeric"
          maxLength={40}
          value={referencia}
          onChange={(e) => setReferencia(e.target.value.replace(/[^\dA-Za-z-]/g, ''))}
        />
      </div>
      {!captura ? (
        <p className="pista" data-testid="agente-retiro-falta">
          {t.falta}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="boton exito"
        data-testid="agente-retiro-pagar"
        disabled={!captura || pagando || subiendo}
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
  return (
    <li>
      <span>{r.conductor}</span>
      <em className={r.estado === 'pagado' ? 'ok' : 'pendiente'}>
        {r.estado !== 'pagado'
          ? t.anulado
          : r.hechoPor
            ? textosOperaciones(idioma).pagadoPorOperaciones(r.hechoPor)
            : t.pagadoPor(r.gerente ?? '')}
      </em>
      <strong>{formatearMonto(r.monto, r.moneda, idioma)}</strong>
      {r.conCaptura ? (
        <small>
          <button
            type="button"
            className="enlace"
            onClick={() => {
              if (imagen) return setImagen('');
              void api
                .verFoto(`/datos/agent/withdrawals/${r.id}/proof`)
                .then(setImagen)
                .catch(() => undefined);
            }}
          >
            {imagen ? t.ocultar : t.verCaptura}
          </button>
        </small>
      ) : null}
      {imagen ? <img className="agente-retiro-captura" src={imagen} alt={t.verCaptura} /> : null}
    </li>
  );
}
