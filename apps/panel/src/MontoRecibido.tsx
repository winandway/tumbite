import {
  type Idioma,
  acreditadoPorRecibido,
  montoDeBanco,
  recibidoMaximo,
} from '@tumbite/compartido';
import { useState } from 'react';

/**
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026, caso real de Valencia) — todo país con pago móvil. La casilla
 * «Monto que llegó» de «Sí llegó», en la bandeja del Gerente y en la de Gerencia. Viene con lo que el
 * conductor dijo, en la moneda en que pagó, y dice en vivo cuánto saldo se va a acreditar con la misma
 * cuenta del servidor (la tasa que quedó fijada al pedir).
 */
export type RecargaRecibida = {
  monto: number;
  pagadoEn: 'USD' | 'VES';
  tasa: number | null;
  bs: number | null;
  /** Lo que llegó y el saldo acreditado (solo aprobadas). */
  recibido?: number | null;
  acreditado?: number | null;
  /** Lo más que el servidor deja confirmar, según la configuración del país. */
  recibidoMax?: number | null;
};

const TEXTOS = {
  es: {
    etiqueta: (m: string) => `Monto que llegó (${m})`,
    ayuda: 'Escribe lo que ves en el banco. Si llegó otro monto, corrígelo aquí.',
    igual: 'Se acreditan',
    distinto: (pidio: string, llego: string) => `Pidió ${pidio}, llegaron ${llego}: se acreditan`,
    invalido: 'Escribe el monto que llegó, por ejemplo 2.000,00.',
    alto: (m: string) =>
      `Es mucho más de lo que reportó el conductor: aquí se confirma hasta ${m}. Revisa los ceros. Si de verdad llegó tanto, escríbele a Divoox.`,
    menos: (da: string, pidio: string) =>
      `Confirmo que llegó menos de lo pedido: se acreditan ${da} en vez de ${pidio}.`,
    hecha: (pidio: string, llego: string) => `Pidió ${pidio}, llegaron ${llego}`,
    acreditados: (m: string) => `Se acreditaron ${m}.`,
  },
  en: {
    etiqueta: (m: string) => `Amount that arrived (${m})`,
    ayuda: 'Enter what you see in the bank. If a different amount arrived, fix it here.',
    igual: 'Balance to credit:',
    distinto: (pidio: string, llego: string) =>
      `Asked for ${pidio}, ${llego} arrived. Balance to credit:`,
    invalido: 'Enter the amount that arrived, for example 2,000.00.',
    alto: (m: string) =>
      `That is much more than the driver reported: you can confirm up to ${m} here. Check the zeros. If that much really arrived, write to Divoox.`,
    menos: (da: string, pidio: string) =>
      `I confirm less than requested arrived: ${da} will be credited instead of ${pidio}.`,
    hecha: (pidio: string, llego: string) => `Asked for ${pidio}, ${llego} arrived`,
    acreditados: (m: string) => `${m} credited.`,
  },
};
const textos = (idioma: Idioma) => TEXTOS[idioma === 'en' ? 'en' : 'es'];

const cifra = (c: number, idioma: Idioma) =>
  (c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const enBolivares = (r: RecargaRecibida) => r.pagadoEn === 'VES' && r.bs != null;
const pedido = (r: RecargaRecibida) => (enBolivares(r) ? Number(r.bs) : r.monto);
const conMoneda = (r: RecargaRecibida, c: number, idioma: Idioma, dinero: (c: number) => string) =>
  enBolivares(r) ? `Bs ${cifra(c, idioma)}` : dinero(c);

/** Con qué abre la casilla: lo que el conductor dijo que pagó. */
export const recibidoInicial = (r: RecargaRecibida, idioma: Idioma) => cifra(pedido(r), idioma);

/** Lo escrito, en la unidad menor de la moneda en que pagó, y el saldo que da. null = no se puede confirmar. */
export function leerRecibido(r: RecargaRecibida, texto: string) {
  const recibido = montoDeBanco(texto);
  const maximo = r.recibidoMax ?? recibidoMaximo(pedido(r));
  if (!recibido) return { recibido: null, fallo: 'invalido' as const, maximo, menos: false };
  if (recibido > maximo) return { recibido: null, fallo: 'alto' as const, maximo, menos: false };
  // Una recarga en bolívares siempre trae su tasa; sin ella no se inventa una cuenta.
  const acreditado = acreditadoPorRecibido(r, recibido);
  if (!acreditado) return { recibido: null, fallo: 'invalido' as const, maximo, menos: false };
  // Menos de lo pedido puede ser un cero que falta: se confirma aparte (el servidor también lo exige).
  return { recibido, acreditado, fallo: null, maximo, menos: acreditado < r.monto };
}

/**
 * Lo que se escribe en la casilla y, si llegó menos de lo pedido, la confirmación aparte. `cuerpo` es lo
 * que se manda al servidor; null = todavía no se puede acreditar.
 */
export function useMontoRecibido(r: RecargaRecibida, idioma: Idioma) {
  const [valor, setValor] = useState(() => recibidoInicial(r, idioma));
  const [confirmado, setConfirmado] = useState(false);
  const l = leerRecibido(r, valor);
  return {
    valor,
    confirmado,
    // Otro monto es otra decisión: la confirmación se vuelve a pedir.
    cambiar: (v: string) => {
      setValor(v);
      setConfirmado(false);
    },
    confirmar: setConfirmado,
    cuerpo:
      l.recibido == null || (l.menos && !confirmado)
        ? null
        : { recibido: l.recibido, ...(l.menos ? { confirmaMenos: true } : {}) },
  };
}

export function MontoRecibido({
  id,
  r,
  idioma,
  dinero,
  monto: { valor, cambiar, confirmado, confirmar },
}: {
  id: string;
  r: RecargaRecibida;
  idioma: Idioma;
  dinero: (c: number) => string;
  monto: ReturnType<typeof useMontoRecibido>;
}) {
  const t = textos(idioma);
  const l = leerRecibido(r, valor);
  return (
    <div className="campo recarga-recibido">
      <label htmlFor={id}>{t.etiqueta(enBolivares(r) ? 'Bs' : 'USD')}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={20}
        value={valor}
        data-testid="recarga-recibido"
        aria-invalid={l.fallo ? true : undefined}
        aria-describedby={`${id}-saldo`}
        onChange={(e) => cambiar(e.target.value)}
      />
      <p className="pista">{t.ayuda}</p>
      <p
        id={`${id}-saldo`}
        role="status"
        className={l.fallo ? 'error-general' : 'recarga-recibido-saldo'}
        data-testid="recarga-a-acreditar"
      >
        {l.fallo === 'invalido' ? (
          t.invalido
        ) : l.fallo === 'alto' ? (
          t.alto(conMoneda(r, l.maximo, idioma, dinero))
        ) : (
          <>
            {l.recibido === pedido(r)
              ? t.igual
              : t.distinto(dinero(r.monto), conMoneda(r, l.recibido, idioma, dinero))}{' '}
            <strong className="texto-exito">{dinero(l.acreditado)}</strong>
          </>
        )}
      </p>
      {l.fallo === null && l.menos ? (
        <label className="recarga-recibido-menos">
          <input
            type="checkbox"
            checked={confirmado}
            data-testid="recarga-confirma-menos"
            onChange={(e) => confirmar(e.target.checked)}
          />
          <span>{t.menos(dinero(l.acreditado), dinero(r.monto))}</span>
        </label>
      ) : null}
    </div>
  );
}

/** «Se acreditaron $2.10.»: lo que dice el servidor, que manda si otra persona confirmó a la vez. */
export const textoAcreditado = (
  r: Pick<RecargaRecibida, 'acreditado'> | undefined,
  idioma: Idioma,
  dinero: (c: number) => string,
) => (r?.acreditado ? `${textos(idioma).acreditados(dinero(r.acreditado))} ` : '');

/** En «Últimas atendidas»: lo pedido y lo que llegó, solo si fue distinto. */
export function textoPedidoYRecibido(
  r: RecargaRecibida,
  idioma: Idioma,
  dinero: (c: number) => string,
  antes = '',
) {
  if (r.recibido == null || r.recibido === pedido(r)) return '';
  return `${antes}${textos(idioma).hecha(dinero(r.monto), conMoneda(r, r.recibido, idioma, dinero))}`;
}
