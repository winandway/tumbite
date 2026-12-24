import { useEffect, useRef, useState } from 'react';
import { type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import './cargarSaldoGerente.css';

/**
 * C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard no encontró cómo cargarle fondo a un Gerente: estaba en
 * Dinero → «Gerentes de Zona: saldo» → Abrir → «Anotar un movimiento» → «Le transferí fondo»). Todos
 * los países; los bolívares, donde hay tasa de referencia (Venezuela).
 *
 * Como en los paneles de agentes de las billeteras grandes, cargar saldo es la tarea del día y va a un
 * toque: botón rojo «Cargar saldo» en cada fila, arriba de la ficha, en el Resumen y en el buscador.
 * Todos abren el mismo formulario con «Le transferí fondo» ya elegido. Si pagó en bolívares, el
 * panel muestra la conversión con la tasa del día; el servidor la vuelve a calcular y es la que vale.
 */
export const TEXTOS_CARGAR_SALDO = {
  es: {
    cargar: 'Cargar saldo',
    // C-FICHA-GERENTE-LIMPIA: el botón rojo de arriba de la ficha.
    cargarFondo: 'Cargar fondo',
    rapidoTitulo: 'Cargar saldo a un Gerente de Zona',
    rapidoAyuda:
      'Elige al Gerente y anota lo que le transferiste. Le llega a su fondo al confirmar.',
    elegir: 'Gerente de Zona',
    elegirUno: 'Elige un Gerente de Zona',
    sinGerentes: 'Todavía no hay Gerentes de Zona vendiendo saldo.',
    enBs: 'Le pagué en bolívares',
    bolivares: 'Monto en bolívares',
    conversion: (bs: string, usd: string, tasa: string) => `Bs ${bs} = ${usd} a tasa ${tasa}`,
    tasaDe: (fecha: string) => `Tasa del día (${fecha}). Al confirmar se usa la tasa vigente.`,
    sinTasa: 'Hoy no hay tasa del día. Escribe el monto en dólares.',
    comprobanteBs: 'Referencia del pago móvil o de la transferencia',
    captura: 'Captura del pago',
    faltaCaptura: 'Sube la captura del pago que le hiciste. Sin captura no se anota.',
    capturaLista: 'Captura lista.',
    verCaptura: 'Ver captura',
    resumenBoton: 'Cargar saldo a un Gerente',
    // C-GERENTE-DOS-CAJAS: las dos cajas del Gerente, cada una en su moneda.
    caja: 'Caja',
    cajas: { pagar: 'Para pagar conductores', vender: 'Para vender saldo' },
    moneda: 'Moneda en que se lo transferiste',
    monedas: { VES: 'Bolívares', USD: 'Dólares' },
    dolares: 'Monto en dólares',
    conversionABs: (usd: string, bs: string, tasa: string) => `${usd} = Bs ${bs} a tasa ${tasa}`,
    // C-SALDO-VENDER-SIN-CAPTURA: el saldo para vender es digital y lo emite Divoox.
    recarga: 'Recarga directa',
    recargaAyuda:
      'Es saldo digital de Divoox: no lleva comprobante ni captura. Le llega al instante y queda en su historial con tu nombre, la fecha, el monto y la nota.',
    // C-FONDO-PROPIO-GERENTE: quién pone los bolívares (solo en las ciudades autorizadas).
    origen: '¿Quién pone el dinero?',
    origenes: {
      divoox: 'Lo transfirió Divoox',
      propio: 'Lo pone el Gerente de su propia cuenta',
    },
    origenesAyuda: {
      divoox: 'Con el comprobante y la captura del pago.',
      propio: 'Divoox no le envió este dinero. La constancia interna es opcional.',
    },
    fondoPropio: 'Fondo propio del Gerente, sin captura',
    fondoConConstancia: 'Fondo propio del Gerente con constancia interna',
    constancia: 'Constancia interna del fondo propio (opcional)',
    constanciaLista: 'Constancia adjunta.',
    errorConstancia: 'No se pudo guardar la constancia. Vuelve a intentarlo.',
    constanciaNoEsPago: 'Una constancia interna no sirve como comprobante bancario.',
    topePropio: (monto: string) => `Máximo por carga: ${monto}.`,
    pasaTopePropio: (monto: string) => `El máximo por carga del fondo propio es ${monto}.`,
    notaPropia: 'Nota (obligatoria): por qué lo pone el Gerente',
    faltaNota: 'Escribe la nota: por qué el Gerente pone este fondo.',
  },
  en: {
    cargar: 'Load balance',
    cargarFondo: 'Load float',
    rapidoTitulo: 'Load balance for a Zone Manager',
    rapidoAyuda:
      'Pick the Zone Manager and record what you sent. It reaches their float when you confirm.',
    elegir: 'Zone Manager',
    elegirUno: 'Pick a Zone Manager',
    sinGerentes: 'No Zone Managers are selling balance yet.',
    enBs: 'I paid them in bolívares',
    bolivares: 'Amount in bolívares',
    conversion: (bs: string, usd: string, tasa: string) => `Bs ${bs} = ${usd} at a rate of ${tasa}`,
    tasaDe: (fecha: string) =>
      `Today’s rate (${fecha}). The current rate is used when you confirm.`,
    sinTasa: 'There’s no exchange rate today. Enter the amount in dollars.',
    comprobanteBs: 'Mobile payment or transfer reference',
    captura: 'Payment screenshot',
    faltaCaptura: 'Upload the screenshot of the payment you sent. Without it, nothing is recorded.',
    capturaLista: 'Screenshot ready.',
    verCaptura: 'View screenshot',
    resumenBoton: 'Load balance for a Zone Manager',
    caja: 'Account',
    cajas: { pagar: 'To pay drivers', vender: 'To sell balance' },
    moneda: 'Currency you sent it in',
    monedas: { VES: 'Bolívares', USD: 'Dollars' },
    dolares: 'Amount in dollars',
    conversionABs: (usd: string, bs: string, tasa: string) =>
      `${usd} = Bs ${bs} at a rate of ${tasa}`,
    recarga: 'Direct top-up',
    recargaAyuda:
      'This is Divoox digital balance: no receipt or screenshot needed. It reaches them instantly and stays in their history with your name, the date, the amount and the note.',
    origen: 'Who is providing the money?',
    origenes: {
      divoox: 'Divoox sent it',
      propio: 'The Manager, from their own account',
    },
    origenesAyuda: {
      divoox: 'With the payment reference and screenshot.',
      propio: 'Divoox didn’t send this money. An internal record is optional.',
    },
    fondoPropio: 'Manager’s own fund, no screenshot',
    fondoConConstancia: 'Manager’s own fund with an internal record',
    constancia: 'Internal record of the Manager’s own funds (optional)',
    constanciaLista: 'Internal record attached.',
    errorConstancia: 'We couldn’t save the internal record. Please try again.',
    constanciaNoEsPago: 'An internal record cannot be used as proof of a bank transfer.',
    topePropio: (monto: string) => `Limit per load: ${monto}.`,
    pasaTopePropio: (monto: string) => `The limit per load for the Manager’s own fund is ${monto}.`,
    notaPropia: 'Note (required): why the Manager is providing it',
    faltaNota: 'Write the note: why the Manager is providing this fund.',
  },
};

/** Mismo prefijo reservado y límite que en el servicio privado de fotos. */
export const esClaveConstancia = (clave: unknown): clave is string =>
  typeof clave === 'string' && /^CONST-[\w-]{2,58}$/.test(clave);
export const reservadaParaConstancia = (clave: string) =>
  /^CONST-/i.test(clave.replace(/\s+/g, ''));

/** La dirección que abre el formulario de carga (de un Gerente, o para elegirlo). */
export const enlaceCargarSaldo = (base: string, agenteId?: string) =>
  `${base}/agents?cargar=${encodeURIComponent(agenteId ?? '1')}`;

/** Lo que pide la dirección: `?cargar=<id>` abre ese Gerente; `?cargar=1`, elegir a quién. */
export function cargarDeLaDireccion(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('cargar');
}

/** Bolívares (centavos) → dólares (centavos) con la tasa. Redondeo igual que el servidor. */
export const dolaresDeBs = (bs: number, tasa: number) => Math.round(bs / tasa);

export function textoConversion(idioma: Idioma, bs: number, tasa: number) {
  const t = enIdioma(TEXTOS_CARGAR_SALDO, idioma);
  const n = (x: number, d: number) =>
    x.toLocaleString(idioma === 'es' ? 'es-VE' : 'en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  return t.conversion(
    n(bs / 100, 2),
    formatearMonto(dolaresDeBs(bs, tasa), 'USD', idioma),
    n(tasa, Math.round(tasa) === tasa ? 2 : 4),
  );
}

/** C-GERENTE-DOS-CAJAS: dólares (centavos) → bolívares (céntimos) para la caja de pagar. */
export function textoConversionABs(idioma: Idioma, usd: number, tasa: number) {
  const t = enIdioma(TEXTOS_CARGAR_SALDO, idioma);
  const n = (x: number, d: number) =>
    x.toLocaleString(idioma === 'es' ? 'es-VE' : 'en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  return t.conversionABs(
    formatearMonto(usd, 'USD', idioma),
    n(Math.round(usd * tasa) / 100, 2),
    n(tasa, Math.round(tasa) === tasa ? 2 : 4),
  );
}

/** Arriba de «Saldo de Gerentes de Zona»: elegir al Gerente y cargar en un toque. */
export function CargarRapido({
  idioma,
  gerentes,
  enfocar,
  alElegir,
}: {
  idioma: Idioma;
  gerentes: { id: string; nombre: string; ciudad: string; activo: boolean }[];
  enfocar: boolean;
  alElegir: (id: string) => void;
}) {
  const t = enIdioma(TEXTOS_CARGAR_SALDO, idioma);
  const activos = gerentes.filter((g) => g.activo);
  const [id, setId] = useState(activos.length === 1 ? (activos[0]?.id ?? '') : '');
  const caja = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (!enfocar || !caja.current) return;
    caja.current.scrollIntoView?.({ block: 'center' });
    caja.current.focus();
  }, [enfocar]);
  return (
    <div className="flex-tarjeta" data-testid="cargar-saldo-rapido">
      <h3>{t.rapidoTitulo}</h3>
      {activos.length === 0 ? (
        <p className="pista">{t.sinGerentes}</p>
      ) : (
        <>
          <p className="pista">{t.rapidoAyuda}</p>
          <div className="fila-botones">
            <label className="campo">
              {t.elegir}
              <select ref={caja} value={id} onChange={(e) => setId(e.target.value)}>
                <option value="">{t.elegirUno}</option>
                {activos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {`${g.nombre} · ${g.ciudad}`}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="boton"
              disabled={!id}
              data-testid="cargar-saldo-rapido-boton"
              onClick={() => alElegir(id)}
            >
              {t.cargar}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * C-FONDO-PROPIO-GERENTE: quién pone los bolívares de la caja «Para pagar conductores». Solo se muestra
 * en las ciudades autorizadas; sin tocar nada, los transfirió Divoox (con captura).
 */
export function QuienPoneElDinero({
  idioma,
  propio,
  tope,
  alElegir,
}: {
  idioma: Idioma;
  propio: boolean;
  /** Máximo por carga del fondo propio, en céntimos de bolívar. */
  tope: number;
  alElegir: (origen: 'divoox' | 'propio') => void;
}) {
  const t = enIdioma(TEXTOS_CARGAR_SALDO, idioma);
  const maximo = t.topePropio(formatearMonto(tope, 'VES', idioma));
  const opciones = [
    { origen: 'divoox', texto: t.origenes.divoox, ayuda: t.origenesAyuda.divoox },
    {
      origen: 'propio',
      texto: t.origenes.propio,
      ayuda: `${t.origenesAyuda.propio} ${maximo}`,
    },
  ] as const;
  return (
    <fieldset className="configuracion-grupo quien-pone" data-testid="agente-libro-origen">
      <legend>{t.origen}</legend>
      {opciones.map((o) => (
        <label key={o.origen} className="configuracion-opcion">
          <input
            type="radio"
            name="origen-fondo"
            value={o.origen}
            checked={propio === (o.origen === 'propio')}
            onChange={() => alElegir(o.origen)}
          />
          <span>
            {o.texto}
            <br />
            <small className="pista">{o.ayuda}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * C-SALDO-VENDER-SIN-CAPTURA: la clave de una recarga directa (sin comprobante). El servidor no anota
 * dos veces la misma clave: un doble toque en «Confirmar» no duplica la recarga.
 */
export function nuevaClave(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, '').toUpperCase();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.toUpperCase();
}
