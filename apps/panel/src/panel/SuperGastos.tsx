import { useEffect, useState } from 'react';
import {
  type Idioma,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { palabra } from './diseno/palabras';
import { type ControlGastos, GastosControl, type Pago, nombreProveedor } from './GastosControl';
import { GastosLimites, type Limite } from './GastosLimites';
import { useHora } from './horario';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia: «yo quiero ver cuánto estoy gastando… No quiero
 * restricciones con esto… solo para saber cuánto estoy gastando») — todos los países. La sección
 * «Gastos», junto a la Configuración: un calculador de lo que se gasta en envíos (WhatsApp por
 * categoría de Meta y país, SMS por proveedor y país, correo, avisos al celular, la IA de Camila y los
 * gastos fijos), con hoy, la semana, el mes y el periodo de factura, lo que salió gratis y el cuadre
 * contra la factura real. Solo calcula: NUNCA frena un envío. Las tarifas se editan aquí.
 */

/** C-GASTOS-CONECTADOS: con qué se paga, hasta cuánto y cómo salió el último pago. */
export type Cobro = {
  /** Los últimos cuatro o «PayPal»: el servidor no acepta más dígitos. */
  tarjeta?: string;
  topeUsd?: number;
  proximoCobro?: string;
  ultimoPago?: Pago;
};
const PROVEEDORES = [
  'meta_ads',
  'whatsapp',
  'google_cloud',
  'cloudflare',
  'fal',
  'deepseek',
  'elevenlabs',
  'expo',
  'smsmasivo',
  'twilio',
] as const;
const PREPAGOS = new Set<string>(['fal', 'deepseek']);

type Fila = [number, number, number, number | null, number];
export type Tarifas = {
  actualizadas: string;
  whatsapp: {
    vigentesDesde: string;
    fuente: string;
    servicioGratisMes: number;
    mercados: Record<string, Fila>;
  };
  sms: Record<string, Record<string, number>>;
  correoUsd: number;
  pushUsd: number;
  fijos: ({
    id: string;
    nombre: string;
    usd: number | null;
    cada: 'mes' | 'anio' | 'unico';
  } & Cobro)[];
  proveedores?: Record<string, Cobro & { saldoMinimoUsd?: number }>;
  inicioFactura: string;
  /** C-GASTOS-META-OFICIAL: la zona horaria de la cuenta de Meta (corta los días y la factura). */
  zonaHoraria?: string;
  facturas: {
    id: string;
    proveedor: 'whatsapp' | 'sms';
    desde: string;
    hasta: string;
    usd: number;
    nota: string;
  }[];
};
export type Linea = {
  canal: 'whatsapp' | 'sms' | 'correo' | 'push' | 'ia';
  categoria: string;
  donde: string;
  cantidad: number;
  sinConfirmar: number;
  tarifaUsd: number;
  usd: number;
};
/** C-GASTOS-META-OFICIAL: lo que Meta dice que cobró por WhatsApp (su dato oficial). */
export type LineaMeta = {
  categoria: string;
  tipo: string;
  pais: string;
  cantidad: number;
  usd: number;
};
export type SegunMeta =
  | { ok: true; usd: number; cobrados: number; gratis: number; lineas: LineaMeta[] }
  | { ok: false; motivo: string };
export type Resumen = {
  segunMeta?: SegunMeta | null;
  desde: string;
  hasta: string;
  totalUsd: number;
  porCanal: Record<Linea['canal'], number>;
  fijosUsd: number;
  lineas: Linea[];
};
export type Cuadre = Tarifas['facturas'][number] & {
  calculadoUsd: number;
  diferenciaUsd: number;
  mensajes: number;
  sinConfirmar: number;
  lineas: Linea[];
  segunMeta?: SegunMeta | null;
};
export type RespuestaGastos = {
  tarifas: Tarifas;
  /** C-GASTOS-CONECTADOS: `null` si no se pudo armar (lo demás se ve igual). */
  control?: ControlGastos | null;
  /** Los límites que nos pusimos: `null` si no se pudieron armar. */
  limites?: Limite[] | null;
  periodos: Record<'hoy' | 'semana' | 'mes' | 'factura', Resumen>;
  cuadres: Cuadre[];
  /** C-GASTOS-TODOS-LOS-ESTADOS: los estados con base propia que entraron en la suma. */
  estados?: string[];
  /** Los que no contestaron: sus envíos NO están en estos totales. */
  faltan?: string[];
};

const PERIODOS = ['hoy', 'semana', 'mes', 'factura'] as const;
/** Las zonas que puede tener la cuenta de Meta (la de Windoce LLC es Nueva York). */
const ZONAS_META = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Caracas',
  'UTC',
] as const;
type Periodo = (typeof PERIODOS)[number];

const T = {
  es: {
    titulo: 'Gastos',
    sub: 'Cuánto va, qué se cobra pronto y a qué tarjeta',
    intro:
      'Cuánto se gasta en envíos, calculado con lo que ya salió y la tarifa de cada proveedor. Solo calcula: esta pantalla no frena ningún mensaje. Los topes de envío están arriba, en «Límites que nos pusimos».',
    periodos: {
      hoy: 'Hoy',
      semana: 'Esta semana',
      mes: 'Este mes',
      factura: 'Periodo de factura',
    },
    desde: (f: string) => `Desde el ${f}`,
    conFijos: (f: string) => `Incluye ${f} de gastos fijos`,
    detalle: 'Detalle',
    canales: {
      whatsapp: 'WhatsApp',
      sms: 'SMS',
      correo: 'Correo',
      push: 'Avisos al celular',
      ia: 'Inteligencia artificial',
    },
    categorias: {
      autenticacion: 'Código de verificación (autenticación)',
      utilidad: 'Aviso o recordatorio (utilidad)',
      marketing: 'Promoción (marketing)',
      servicio: 'Respuesta de soporte (servicio, cobrada)',
      servicio_gratis: 'Respuesta de soporte (servicio, gratis)',
      recibido: 'Mensaje que nos escribieron',
      sms: 'SMS',
      correo: 'Correo enviado',
      push: 'Aviso enviado',
      ia: 'Consultas de Camila',
    },
    columnas: ['Canal', 'Tipo', 'Mercado o país', 'Cantidad', 'Tarifa', 'Costo'],
    sinConfirmar: (n: number) => `${n} sin confirmar entrega (no se cobran hasta entregarse)`,
    vacio: 'No salió nada en este periodo.',
    gratisTitulo: 'Lo que sale gratis',
    gratis: [
      'Lo que la persona nos escribe por WhatsApp nunca se cobra.',
      'Las respuestas de texto dentro de las 24 horas (servicio) son gratis hasta 1.000 por mes en cada número; desde la 1.001 se cobran a la tarifa de servicio.',
      'Las plantillas de utilidad que se mandan con la ventana de 24 horas abierta se cobran desde el 1 de octubre de 2026; antes eran gratis.',
      'El correo va incluido en el plan del sitio y los avisos al celular no cobran por envío.',
    ],
    gratisEnPeriodo: 'En este periodo salieron gratis',
    cuadreTitulo: 'Cuadre contra la factura',
    cuadre: (c: Cuadre, f: (n: number) => string, d: (x: string) => string) =>
      `${c.proveedor === 'whatsapp' ? 'WhatsApp' : 'SMS'}, del ${d(c.desde)} al ${d(c.hasta)}: factura ${f(c.usd)}${c.nota ? ` (${c.nota})` : ''}. Calculado: ${f(c.calculadoUsd)} con ${c.mensajes} mensajes.`,
    diferencia: (d: string) => `Diferencia: ${d}.`,
    cuadra: 'Cuadra.',
    metaTitulo: 'WhatsApp según Meta (oficial)',
    metaResumen: (usd: string, cobrados: number, gratis: number) =>
      `Meta cobró ${usd} por ${cobrados} mensajes entregados; ${gratis} salieron gratis.`,
    metaNoCoincide: (meta: string, divoox: string) =>
      `No coincide: Meta cobró ${meta} y Divoox anotó ${divoox}. Lo de Meta es lo que va en la factura. La diferencia suele venir del sitio de pruebas, que usa el mismo número de WhatsApp, o de mensajes enviados desde el administrador de Meta.`,
    metaCoincide: 'Coincide con lo que anotó Divoox.',
    metaSinConexion: 'Sin conexión con Meta: falta la cuenta de WhatsApp en el servidor.',
    metaError: (m: string) =>
      `No se pudo leer a Meta ahora (${m}). Se vuelve a intentar en un minuto.`,
    metaEnCuadre: (usd: string) => `Según Meta, en esos mismos días: ${usd}.`,
    colsMetaOficial: ['Categoría', 'Precio', 'País', 'Cantidad', 'Costo'],
    tiposMeta: {
      cobrado: 'Cobrado',
      gratis_servicio: 'Gratis (respuesta en 24 horas)',
      gratis_entrada: 'Gratis (entrada por anuncio)',
      gratis: 'Gratis',
    },
    zonaHoraria: 'Zona horaria de la cuenta de Meta',
    porQue:
      'Por qué puede haber diferencia: mensajes que Meta entregó pero cuya confirmación no llegó, mensajes enviados desde la app de WhatsApp Business o el administrador de Meta (fuera de Divoox), impuestos del país de la tarjeta, y que Meta corta el día por la zona horaria de la cuenta.',
    fijosTitulo: 'Gastos fijos',
    cada: { mes: 'al mes', anio: 'al año', unico: 'una sola vez' },
    tarifasTitulo: 'Tarifas, fijos y facturas',
    tarifasIntro: (desde: string, act: string) =>
      `Tarifas de WhatsApp vigentes desde el ${desde} (tabla oficial de Meta). Anotadas el ${act}.`,
    inicioFactura: 'Inicio del periodo de factura',
    servicioGratis: 'Respuestas de servicio gratis por mes',
    correoUsd: 'Correo (USD por envío)',
    pushUsd: 'Aviso al celular (USD por envío)',
    whatsappTabla: 'WhatsApp por mercado (USD por mensaje entregado)',
    vigentesDesde: 'Vigentes desde',
    colsMeta: ['Mercado', 'Marketing', 'Utilidad', 'Autenticación', 'Servicio'],
    smsTabla: 'SMS por proveedor y país (USD por mensaje; «*» es cualquier otro país)',
    fijo: 'Gasto fijo',
    nombre: 'Nombre',
    monto: 'USD',
    agregarFijo: 'Agregar gasto fijo',
    envios: 'Envíos',
    sinMonto: 'Falta el monto',
    sinControl: 'No se pudo leer a los proveedores ahora. Vuelve a abrir Gastos en unos minutos.',
    proveedoresTabla: 'Tarjeta, tope y cobro de cada proveedor',
    tarjeta: 'Tarjeta (últimos 4 o PayPal)',
    tope: 'Tope al mes (USD)',
    minimo: 'Avisar con saldo de (USD)',
    proximoCobro: 'Próximo cobro',
    ultimoPago: 'Último pago',
    fechaPago: 'Fecha del pago',
    montoPago: 'Monto del pago (USD)',
    pagos: {
      '': 'Sin anotar',
      pagado: 'Pagado',
      pendiente: 'Pendiente',
      rechazado: 'Rechazado',
    },
    facturasTabla: 'Facturas reales',
    proveedor: 'Proveedor',
    del: 'Del',
    al: 'Al',
    nota: 'Nota',
    agregarFactura: 'Agregar factura',
    quitar: 'Quitar',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    oficiales: 'Volver a las tarifas oficiales',
    cargando: 'Cargando…',
    faltan: (e: string) =>
      `Sin ${e} todavía: su base no contestó y sus envíos no están en estos totales. Vuelve a abrir Gastos en unos minutos.`,
    sinEstado: (e: string) => `Sin ${e}`,
    conEstados: (e: string) => `Suma la base central y la de ${e}.`,
  },
  en: {
    titulo: 'Costs',
    sub: 'What has been spent, what is due soon and on which card',
    intro:
      'How much sending costs, calculated from what was actually sent and each provider’s rate. It only calculates: this screen holds back no message. Sending limits are above, under “Limits we set for ourselves.”',
    periodos: {
      hoy: 'Today',
      semana: 'This week',
      mes: 'This month',
      factura: 'Billing period',
    },
    desde: (f: string) => `Since ${f}`,
    conFijos: (f: string) => `Includes ${f} in fixed costs`,
    detalle: 'Breakdown',
    canales: {
      whatsapp: 'WhatsApp',
      sms: 'SMS',
      correo: 'Email',
      push: 'Phone notifications',
      ia: 'Artificial intelligence',
    },
    categorias: {
      autenticacion: 'Verification code (authentication)',
      utilidad: 'Notice or reminder (utility)',
      marketing: 'Promotion (marketing)',
      servicio: 'Support reply (service, charged)',
      servicio_gratis: 'Support reply (service, free)',
      recibido: 'Message written to us',
      sms: 'SMS',
      correo: 'Email sent',
      push: 'Notification sent',
      ia: 'Camila queries',
    },
    columnas: ['Channel', 'Type', 'Market or country', 'Count', 'Rate', 'Cost'],
    sinConfirmar: (n: number) => `${n} without delivery confirmation (not charged until delivered)`,
    vacio: 'Nothing was sent in this period.',
    gratisTitulo: 'What’s free',
    gratis: [
      'Messages people write to us on WhatsApp are never charged.',
      'Free-form replies within 24 hours (service) are free up to 1,000 per month per number; from the 1,001st they are charged at the service rate.',
      'Utility templates sent while the 24-hour window is open are charged since October 1, 2026; before that they were free.',
      'Email is included in the site plan, and phone notifications have no per-message charge.',
    ],
    gratisEnPeriodo: 'Free in this period',
    cuadreTitulo: 'Check against the invoice',
    cuadre: (c: Cuadre, f: (n: number) => string, d: (x: string) => string) =>
      `${c.proveedor === 'whatsapp' ? 'WhatsApp' : 'SMS'}, ${d(c.desde)} to ${d(c.hasta)}: invoice ${f(c.usd)}${c.nota ? ` (${c.nota})` : ''}. Calculated: ${f(c.calculadoUsd)} from ${c.mensajes} messages.`,
    diferencia: (d: string) => `Difference: ${d}.`,
    cuadra: 'It matches.',
    metaTitulo: 'WhatsApp according to Meta (official)',
    metaResumen: (usd: string, cobrados: number, gratis: number) =>
      `Meta charged ${usd} for ${cobrados} delivered messages; ${gratis} were free.`,
    metaNoCoincide: (meta: string, divoox: string) =>
      `It doesn’t match: Meta charged ${meta} and Divoox recorded ${divoox}. Meta’s figure is what goes on the invoice. The difference usually comes from the test site, which uses the same WhatsApp number, or from messages sent from Meta’s manager.`,
    metaCoincide: 'It matches what Divoox recorded.',
    metaSinConexion: 'No connection to Meta: the WhatsApp account is missing on the server.',
    metaError: (m: string) => `Couldn’t read Meta right now (${m}). It will retry in a minute.`,
    metaEnCuadre: (usd: string) => `According to Meta, on those same days: ${usd}.`,
    colsMetaOficial: ['Category', 'Pricing', 'Country', 'Count', 'Cost'],
    tiposMeta: {
      cobrado: 'Charged',
      gratis_servicio: 'Free (reply within 24 hours)',
      gratis_entrada: 'Free (ad entry point)',
      gratis: 'Free',
    },
    zonaHoraria: 'Meta account time zone',
    porQue:
      'Why there may be a difference: messages Meta delivered whose confirmation never arrived, messages sent from the WhatsApp Business app or Meta’s manager (outside Divoox), taxes in the card’s country, and Meta cutting days by the account’s time zone.',
    fijosTitulo: 'Fixed costs',
    cada: { mes: 'per month', anio: 'per year', unico: 'one time' },
    tarifasTitulo: 'Rates, fixed costs and invoices',
    tarifasIntro: (desde: string, act: string) =>
      `WhatsApp rates in effect since ${desde} (Meta’s official table). Recorded on ${act}.`,
    inicioFactura: 'Billing period start',
    servicioGratis: 'Free service replies per month',
    correoUsd: 'Email (USD per message)',
    pushUsd: 'Phone notification (USD per message)',
    whatsappTabla: 'WhatsApp by market (USD per delivered message)',
    vigentesDesde: 'In effect since',
    colsMeta: ['Market', 'Marketing', 'Utility', 'Authentication', 'Service'],
    smsTabla: 'SMS by provider and country (USD per message; “*” is any other country)',
    fijo: 'Fixed cost',
    nombre: 'Name',
    monto: 'USD',
    agregarFijo: 'Add fixed cost',
    envios: 'Messages',
    sinMonto: 'Amount missing',
    sinControl: 'Couldn’t read the providers right now. Open Costs again in a few minutes.',
    proveedoresTabla: 'Card, limit and billing for each provider',
    tarjeta: 'Card (last 4 or PayPal)',
    tope: 'Monthly limit (USD)',
    minimo: 'Alert at balance of (USD)',
    proximoCobro: 'Next charge',
    ultimoPago: 'Last payment',
    fechaPago: 'Payment date',
    montoPago: 'Payment amount (USD)',
    pagos: { '': 'Not entered', pagado: 'Paid', pendiente: 'Pending', rechazado: 'Declined' },
    facturasTabla: 'Actual invoices',
    proveedor: 'Provider',
    del: 'From',
    al: 'To',
    nota: 'Note',
    agregarFactura: 'Add invoice',
    quitar: 'Remove',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved.',
    oficiales: 'Back to the official rates',
    cargando: 'Loading…',
    faltan: (e: string) =>
      `${e} not included yet: its database didn’t answer, so its sends are missing from these totals. Open Costs again in a few minutes.`,
    sinEstado: (e: string) => `Without ${e}`,
    conEstados: (e: string) => `Adds up the central database and ${e}.`,
  },
};

/** Dólares con los decimales que hacen falta (los mensajes cuestan fracciones de centavo). */
export function usd(n: number, idioma: Idioma, decimales?: number) {
  const abs = Math.abs(n);
  const dec = decimales ?? (abs === 0 || abs >= 1 ? 2 : abs >= 0.01 ? 3 : 4);
  return `${n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })} USD`;
}

const GRATIS = new Set(['servicio_gratis', 'recibido']);

/** Una fecha «2026-11-22» dicha con la pieza única de fechas del panel (C-HORARIO-EMPLEADO). */
function useDia(idioma: Idioma) {
  const h = useHora(idioma);
  // A mediodía: ninguna zona horaria la corre de día.
  return (d: string) => h.fecha(`${d.slice(0, 10)} 12:00:00`, null, 'fecha');
}

/** C-GASTOS-META-OFICIAL: el dato oficial de Meta al lado de lo que anotó Divoox, con su aviso. */
function SegunMetaBloque({
  meta,
  divooxUsd,
  idioma,
}: {
  meta: SegunMeta | null | undefined;
  divooxUsd: number;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const f = (n: number) => usd(n, idioma);
  if (!meta) return null;
  if (!meta.ok)
    return (
      <div className="gastos-meta-oficial" data-testid="gastos-segun-meta">
        <h3>{t.metaTitulo}</h3>
        <p className="gastos-nota">
          {meta.motivo === 'sin_conexion' ? t.metaSinConexion : t.metaError(meta.motivo)}
        </p>
      </div>
    );
  const difiere = Math.abs(meta.usd - divooxUsd) >= 0.01;
  return (
    <div className="gastos-meta-oficial" data-testid="gastos-segun-meta">
      <h3>{t.metaTitulo}</h3>
      <p>{t.metaResumen(f(meta.usd), meta.cobrados, meta.gratis)}</p>
      <p
        className={difiere ? 'gastos-aviso' : 'gastos-coincide'}
        role={difiere ? 'alert' : 'status'}
        data-testid="gastos-meta-aviso"
      >
        {difiere ? t.metaNoCoincide(f(meta.usd), f(divooxUsd)) : t.metaCoincide}
      </p>
      {meta.lineas.length ? (
        <div className="tabla-scroll">
          <table className="gastos-tabla">
            <thead>
              <tr>
                {t.colsMetaOficial.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meta.lineas.map((l) => (
                <tr key={`${l.categoria}|${l.tipo}|${l.pais}`}>
                  <td>{palabra(t.categorias, l.categoria)}</td>
                  <td>{palabra(t.tiposMeta, l.tipo)}</td>
                  <td>{l.pais || '—'}</td>
                  <td className="gastos-num">
                    {l.cantidad.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}
                  </td>
                  <td className="gastos-num">{f(l.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function Detalle({ r, idioma }: { r: Resumen; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  if (!r.lineas.length) return <p role="status">{t.vacio}</p>;
  return (
    <div className="tabla-scroll">
      <table className="gastos-tabla" data-testid="gastos-detalle">
        <thead>
          <tr>
            {t.columnas.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.lineas.map((l) => (
            <tr key={`${l.canal}|${l.categoria}|${l.donde}`} data-categoria={l.categoria}>
              <td>{palabra(t.canales, l.canal)}</td>
              <td>
                {palabra(t.categorias, l.categoria)}
                {l.sinConfirmar ? (
                  <span className="gastos-nota">{t.sinConfirmar(l.sinConfirmar)}</span>
                ) : null}
              </td>
              <td>{l.donde || '—'}</td>
              <td className="gastos-num">
                {l.cantidad.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}
              </td>
              <td className="gastos-num">{l.tarifaUsd ? usd(l.tarifaUsd, idioma, 4) : '—'}</td>
              <td className="gastos-num">{usd(l.usd, idioma)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * El editor guarda lo que se escribe TAL CUAL (un «0.» a medio escribir no se pierde) y lo convierte
 * a número solo al guardar (`normalizar`).
 */
type Form = { tarifas: Tarifas };
const num = (s: unknown) => {
  const n = Number(String(s ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
/** Lo escrito en una casilla de número, guardado como texto hasta el momento de guardar. */
const crudo = (s: string) => s as unknown as number;
const vacio = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
/** Una casilla vacía no se guarda: ni tope de cero ni fecha en blanco. */
const limpiarCobro = <C extends Cobro & { saldoMinimoUsd?: number }>(c: C): C => {
  const x = { ...c };
  x.tarjeta = c.tarjeta?.trim() || undefined;
  x.topeUsd = vacio(c.topeUsd) ? undefined : num(c.topeUsd);
  if ('saldoMinimoUsd' in c)
    x.saldoMinimoUsd = vacio(c.saldoMinimoUsd) ? undefined : num(c.saldoMinimoUsd);
  x.proximoCobro = c.proximoCobro || undefined;
  x.ultimoPago = c.ultimoPago && { ...c.ultimoPago, usd: num(c.ultimoPago.usd) };
  return x;
};
export function normalizar(t: Tarifas): Tarifas {
  return {
    ...t,
    correoUsd: num(t.correoUsd),
    pushUsd: num(t.pushUsd),
    whatsapp: {
      ...t.whatsapp,
      servicioGratisMes: Math.round(num(t.whatsapp.servicioGratisMes)),
      mercados: Object.fromEntries(
        Object.entries(t.whatsapp.mercados).map(([m, f]) => [
          m,
          [num(f[0]), num(f[1]), num(f[2]), f[3] == null ? null : num(f[3]), num(f[4])] as Fila,
        ]),
      ),
    },
    sms: Object.fromEntries(
      Object.entries(t.sms).map(([p, paises]) => [
        p,
        Object.fromEntries(Object.entries(paises).map(([k, x]) => [k, num(x)])),
      ]),
    ),
    fijos: t.fijos.map((f) => limpiarCobro({ ...f, usd: vacio(f.usd) ? null : num(f.usd) })),
    proveedores: Object.fromEntries(
      Object.entries(t.proveedores ?? {}).map(([id, c]) => [id, limpiarCobro(c)]),
    ),
    facturas: t.facturas.map((f) => ({ ...f, usd: num(f.usd) })),
  };
}

/** C-GASTOS-CONECTADOS: las casillas de cobro, iguales en un gasto fijo y en un proveedor. */
function CamposCobro({
  valor,
  idioma,
  cambiar,
}: {
  valor: Cobro;
  idioma: Idioma;
  cambiar: (c: Cobro) => void;
}) {
  const t = enIdioma(T, idioma);
  const hoy = new Date().toISOString().slice(0, 10);
  const pago = valor.ultimoPago;
  return (
    <>
      <label>
        {t.tarjeta}
        <input
          value={valor.tarjeta ?? ''}
          maxLength={6}
          autoComplete="off"
          onChange={(e) => cambiar({ tarjeta: e.target.value })}
        />
      </label>
      <label>
        {t.tope}
        <input
          inputMode="decimal"
          value={String(valor.topeUsd ?? '')}
          onChange={(e) => cambiar({ topeUsd: crudo(e.target.value) })}
        />
      </label>
      <label>
        {t.proximoCobro}
        <input
          type="date"
          value={valor.proximoCobro ?? ''}
          onChange={(e) => cambiar({ proximoCobro: e.target.value })}
        />
      </label>
      <label>
        {t.ultimoPago}
        <select
          value={pago?.estado ?? ''}
          onChange={(e) =>
            cambiar({
              ultimoPago: e.target.value
                ? {
                    fecha: pago?.fecha ?? hoy,
                    usd: pago?.usd ?? 0,
                    estado: e.target.value as Pago['estado'],
                  }
                : undefined,
            })
          }
        >
          {(['', 'pagado', 'pendiente', 'rechazado'] as const).map((x) => (
            <option key={x} value={x}>
              {palabra(t.pagos, x)}
            </option>
          ))}
        </select>
      </label>
      {pago ? (
        <>
          <label>
            {t.fechaPago}
            <input
              type="date"
              required
              value={pago.fecha}
              onChange={(e) => cambiar({ ultimoPago: { ...pago, fecha: e.target.value } })}
            />
          </label>
          <label>
            {t.montoPago}
            <input
              inputMode="decimal"
              value={String(pago.usd)}
              onChange={(e) => cambiar({ ultimoPago: { ...pago, usd: crudo(e.target.value) } })}
            />
          </label>
        </>
      ) : null}
    </>
  );
}

function Editor({
  tarifas,
  idioma,
  alGuardar,
}: {
  tarifas: Tarifas;
  idioma: Idioma;
  alGuardar: (t: Tarifas) => void;
}) {
  const t = enIdioma(T, idioma);
  const dia = useDia(idioma);
  const b = useBorrador<Form>({
    formulario: 'gastos-tarifas',
    cuenta: 'superadmin',
    inicial: { tarifas },
    almacen: almacenNavegador,
  });
  const { cargarBase } = b;
  useEffect(() => {
    cargarBase({ tarifas });
  }, [cargarBase, tarifas]);
  const v = b.valores.tarifas;
  const [estado, setEstado] = useState<'' | 'guardando' | 'guardado' | string>('');
  const poner = (cambio: (x: Tarifas) => Tarifas) => b.cambiar('tarifas', cambio(v));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setEstado('guardando');
    try {
      const hoy = new Date().toISOString().slice(0, 10);
      const r = await pedir<{ tarifas: Tarifas }>('PUT', '/datos/admin/gastos/tarifas', {
        ...normalizar(v),
        actualizadas: hoy,
      });
      await b.limpiar();
      cargarBase({ tarifas: r.tarifas });
      setEstado('guardado');
      alGuardar(r.tarifas);
    } catch (x) {
      setEstado(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function oficiales() {
    const r = await pedir<{ tarifas: Tarifas }>('GET', '/datos/admin/gastos/tarifas-oficiales');
    poner((x) => ({ ...x, whatsapp: r.tarifas.whatsapp, sms: r.tarifas.sms }));
  }

  const mercados = Object.entries(v.whatsapp.mercados);
  return (
    <form className="formulario gastos-editor" onSubmit={(e) => void guardar(e)}>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <p className="pista">{t.tarifasIntro(dia(v.whatsapp.vigentesDesde), dia(v.actualizadas))}</p>
      <div className="gastos-campos">
        <label>
          {t.inicioFactura}
          <input
            type="date"
            value={v.inicioFactura}
            onChange={(e) => poner((x) => ({ ...x, inicioFactura: e.target.value }))}
          />
        </label>
        <label>
          {t.zonaHoraria}
          <select
            value={v.zonaHoraria ?? 'America/New_York'}
            onChange={(e) => poner((x) => ({ ...x, zonaHoraria: e.target.value }))}
          >
            {ZONAS_META.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.servicioGratis}
          <input
            inputMode="numeric"
            value={String(v.whatsapp.servicioGratisMes)}
            onChange={(e) =>
              poner((x) => ({
                ...x,
                whatsapp: { ...x.whatsapp, servicioGratisMes: crudo(e.target.value) },
              }))
            }
          />
        </label>
        <label>
          {t.correoUsd}
          <input
            inputMode="decimal"
            value={String(v.correoUsd)}
            onChange={(e) => poner((x) => ({ ...x, correoUsd: crudo(e.target.value) }))}
          />
        </label>
        <label>
          {t.pushUsd}
          <input
            inputMode="decimal"
            value={String(v.pushUsd)}
            onChange={(e) => poner((x) => ({ ...x, pushUsd: crudo(e.target.value) }))}
          />
        </label>
      </div>

      <h3>{t.fijosTitulo}</h3>
      {v.fijos.map((f, i) => (
        <div className="gastos-fila" key={f.id}>
          <label>
            {t.nombre}
            <input
              value={f.nombre}
              onChange={(e) =>
                poner((x) => ({
                  ...x,
                  fijos: x.fijos.map((y, j) => (j === i ? { ...y, nombre: e.target.value } : y)),
                }))
              }
            />
          </label>
          <label>
            {t.monto}
            <input
              inputMode="decimal"
              value={String(f.usd ?? '')}
              onChange={(e) =>
                poner((x) => ({
                  ...x,
                  fijos: x.fijos.map((y, j) =>
                    j === i ? { ...y, usd: crudo(e.target.value) } : y,
                  ),
                }))
              }
            />
          </label>
          <select
            aria-label={t.fijo}
            value={f.cada}
            onChange={(e) =>
              poner((x) => ({
                ...x,
                fijos: x.fijos.map((y, j) =>
                  j === i ? { ...y, cada: e.target.value as typeof f.cada } : y,
                ),
              }))
            }
          >
            {(['mes', 'anio', 'unico'] as const).map((c) => (
              <option key={c} value={c}>
                {palabra(t.cada, c)}
              </option>
            ))}
          </select>
          <CamposCobro
            valor={f}
            idioma={idioma}
            cambiar={(c) =>
              poner((x) => ({
                ...x,
                fijos: x.fijos.map((y, j) => (j === i ? { ...y, ...c } : y)),
              }))
            }
          />
          <button
            type="button"
            className="boton secundario"
            onClick={() => poner((x) => ({ ...x, fijos: x.fijos.filter((_, j) => j !== i) }))}
          >
            {t.quitar}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="boton secundario"
        onClick={() =>
          poner((x) => ({
            ...x,
            fijos: [...x.fijos, { id: `fijo-${Date.now()}`, nombre: '', usd: null, cada: 'mes' }],
          }))
        }
      >
        {t.agregarFijo}
      </button>

      <h3>{t.proveedoresTabla}</h3>
      {PROVEEDORES.map((id) => {
        const valor = new Map(Object.entries(v.proveedores ?? {})).get(id) ?? {};
        const cambiar = (c: Cobro & { saldoMinimoUsd?: number }) =>
          poner((x) => ({ ...x, proveedores: { ...x.proveedores, [id]: { ...valor, ...c } } }));
        return (
          <div
            className="gastos-fila"
            key={id}
            role="group"
            aria-label={nombreProveedor(id, idioma)}
          >
            <strong>{nombreProveedor(id, idioma)}</strong>
            <CamposCobro valor={valor} idioma={idioma} cambiar={cambiar} />
            {PREPAGOS.has(id) ? (
              <label>
                {t.minimo}
                <input
                  inputMode="decimal"
                  value={String(valor.saldoMinimoUsd ?? '')}
                  onChange={(e) => cambiar({ saldoMinimoUsd: crudo(e.target.value) })}
                />
              </label>
            ) : null}
          </div>
        );
      })}

      <h3>{t.facturasTabla}</h3>
      {v.facturas.map((f, i) => {
        const cambiar = (c: Partial<typeof f>) =>
          poner((x) => ({
            ...x,
            facturas: x.facturas.map((y, j) => (j === i ? { ...y, ...c } : y)),
          }));
        return (
          <div className="gastos-fila" key={f.id}>
            <select
              aria-label={t.proveedor}
              value={f.proveedor}
              onChange={(e) => cambiar({ proveedor: e.target.value as typeof f.proveedor })}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
            </select>
            <label>
              {t.del}
              <input
                type="date"
                value={f.desde}
                onChange={(e) => cambiar({ desde: e.target.value })}
              />
            </label>
            <label>
              {t.al}
              <input
                type="date"
                value={f.hasta}
                onChange={(e) => cambiar({ hasta: e.target.value })}
              />
            </label>
            <label>
              {t.monto}
              <input
                inputMode="decimal"
                value={String(f.usd)}
                onChange={(e) => cambiar({ usd: crudo(e.target.value) })}
              />
            </label>
            <label>
              {t.nota}
              <input
                value={f.nota}
                maxLength={120}
                onChange={(e) => cambiar({ nota: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="boton secundario"
              onClick={() =>
                poner((x) => ({ ...x, facturas: x.facturas.filter((_, j) => j !== i) }))
              }
            >
              {t.quitar}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="boton secundario"
        onClick={() =>
          poner((x) => {
            const hoy = new Date().toISOString().slice(0, 10);
            return {
              ...x,
              facturas: [
                ...x.facturas,
                {
                  id: `factura-${Date.now()}`,
                  proveedor: 'whatsapp',
                  desde: hoy,
                  hasta: hoy,
                  usd: 0,
                  nota: '',
                },
              ],
            };
          })
        }
      >
        {t.agregarFactura}
      </button>

      <h3>{t.smsTabla}</h3>
      {Object.entries(v.sms).map(([proveedor, paises]) => (
        <div className="gastos-fila" key={proveedor}>
          <strong>{proveedor}</strong>
          {Object.entries(paises).map(([pais, valor]) => (
            <label key={pais}>
              {pais}
              <input
                inputMode="decimal"
                value={String(valor)}
                onChange={(e) =>
                  poner((x) => ({
                    ...x,
                    sms: { ...x.sms, [proveedor]: { ...paises, [pais]: crudo(e.target.value) } },
                  }))
                }
              />
            </label>
          ))}
        </div>
      ))}

      <h3>{t.whatsappTabla}</h3>
      <label>
        {t.vigentesDesde}
        <input
          type="date"
          value={v.whatsapp.vigentesDesde}
          onChange={(e) =>
            poner((x) => ({ ...x, whatsapp: { ...x.whatsapp, vigentesDesde: e.target.value } }))
          }
        />
      </label>
      <div className="tabla-scroll">
        <table className="gastos-tabla gastos-meta">
          <thead>
            <tr>
              {t.colsMeta.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mercados.map(([mercado, f]) => (
              <tr key={mercado}>
                <th scope="row">{mercado}</th>
                {([0, 1, 2, 4] as const).map((i) => (
                  <td key={i}>
                    <input
                      aria-label={`${mercado} ${t.colsMeta[i === 4 ? 4 : i + 1]}`}
                      inputMode="decimal"
                      value={String(f.at(i) ?? 0)}
                      onChange={(e) =>
                        poner((x) => {
                          const nueva = [...f] as Fila;
                          nueva.splice(i, 1, crudo(e.target.value));
                          return {
                            ...x,
                            whatsapp: {
                              ...x.whatsapp,
                              mercados: { ...x.whatsapp.mercados, [mercado]: nueva },
                            },
                          };
                        })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="gastos-acciones">
        <button type="submit" className="boton" disabled={estado === 'guardando'}>
          {estado === 'guardando' ? t.guardando : t.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={() => void oficiales()}>
          {t.oficiales}
        </button>
        {estado === 'guardado' ? (
          <span role="status" className="exito">
            {t.guardado}
          </span>
        ) : estado && estado !== 'guardando' ? (
          <span role="alert">{estado}</span>
        ) : null}
      </div>
    </form>
  );
}

/** Los planes que pueden estar conectados y anotados a la vez (el servidor los une). */
const CON_NOTA = new Set(['expo', 'elevenlabs']);

export function SuperGastos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const dia = useDia(idioma);
  const [datos, setDatos] = useState<RespuestaGastos | null>(null);
  const [error, setError] = useState('');
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  // Sube al guardar las tarifas: se vuelve a calcular con las nuevas.
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<RespuestaGastos>('GET', '/datos/admin/gastos')
      .then((r) => {
        if (!vivo) return;
        setDatos(r);
        setError('');
      })
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  const f = (n: number) => usd(n, idioma);
  /** C-GASTOS-CONECTADOS: el tope se cambia en la misma tabla. Vacío = sin tope. */
  const guardarTope = async (fila: { id: string; tipo: string }, topeUsd: number | undefined) => {
    // Se parte de lo guardado ahora, no de lo que se leyó al abrir: nunca pisa otro cambio.
    const { tarifas: x } = await pedir<{ tarifas: Tarifas }>('GET', '/datos/admin/gastos');
    const previo = new Map(Object.entries(x.proveedores ?? {})).get(fila.id) ?? {};
    await pedir('PUT', '/datos/admin/gastos/tarifas', {
      ...normalizar(
        fila.tipo === 'fijo'
          ? { ...x, fijos: x.fijos.map((y) => (y.id === fila.id ? { ...y, topeUsd } : y)) }
          : {
              ...x,
              proveedores: { ...x.proveedores, [fila.id]: { ...previo, topeUsd } },
              // Un plan que también está anotado a mano: que su tope viejo no vuelva a aparecer.
              fijos: x.fijos.map((y) =>
                CON_NOTA.has(fila.id) && y.nombre.trim().toLowerCase().startsWith(fila.id)
                  ? { ...y, topeUsd: undefined }
                  : y,
              ),
            },
      ),
      actualizadas: new Date().toISOString().slice(0, 10),
    });
    setVuelta((n) => n + 1);
  };
  if (error)
    return (
      <section className="super">
        <h1>{t.titulo}</h1>
        <p role="alert">{error}</p>
      </section>
    );
  if (!datos)
    return (
      <section className="super" aria-busy="true">
        <h1>{t.titulo}</h1>
        <p role="status">{t.cargando}</p>
      </section>
    );
  const resumenes = new Map(Object.entries(datos.periodos));
  const de = (p: Periodo) => resumenes.get(p) ?? datos.periodos.mes;
  const actual = de(periodo);
  const gratis = actual.lineas.filter((l) => GRATIS.has(l.categoria));
  // C-GASTOS-TODOS-LOS-ESTADOS: un total sin un estado nunca se muestra como si fuera el real.
  const faltan = datos.faltan?.length ? datos.faltan.join(', ') : '';
  return (
    <section className="super gastos" data-testid="gastos">
      <div className="gastos-cabeza">
        <h1>{t.titulo}</h1>
        <AyudaAqui guia="sending-costs" idioma={idioma} />
      </div>
      <p className="gastos-sub">{t.sub}</p>
      {datos.control ? (
        <GastosControl control={datos.control} idioma={idioma} guardarTope={guardarTope} />
      ) : datos.control === null ? (
        <p role="alert" className="error" data-testid="gastos-sin-control">
          {t.sinControl}
        </p>
      ) : null}
      {datos.limites === undefined ? null : (
        <GastosLimites limites={datos.limites} idioma={idioma} />
      )}
      <h2>{t.envios}</h2>
      <p>{t.intro}</p>
      {faltan ? (
        <p role="alert" className="error" data-testid="gastos-faltan">
          {t.faltan(faltan)}
        </p>
      ) : datos.estados?.length ? (
        <p className="gastos-estados">
          <small>{t.conEstados(datos.estados.join(', '))}</small>
        </p>
      ) : null}
      <ul className="super-tarjetas" aria-label={t.titulo}>
        {PERIODOS.map((p) => (
          <li key={p} className="super-tarjeta">
            <button
              type="button"
              className="gastos-periodo"
              aria-pressed={periodo === p}
              onClick={() => setPeriodo(p)}
            >
              <span>{palabra(t.periodos, p)}</span>
              <strong data-testid={`gastos-total-${p}`}>{f(de(p).totalUsd)}</strong>
              {faltan ? <small>{t.sinEstado(faltan)}</small> : null}
              {p === 'factura' ? <small>{t.desde(dia(datos.tarifas.inicioFactura))}</small> : null}
              {de(p).fijosUsd ? <small>{t.conFijos(f(de(p).fijosUsd))}</small> : null}
            </button>
          </li>
        ))}
      </ul>

      <div className="tarjeta-form" data-testid="gastos-envios">
        <h2>
          {t.detalle} · {palabra(t.periodos, periodo)}
        </h2>
        <ul className="gastos-canales">
          {(Object.keys(actual.porCanal) as Linea['canal'][]).map((c) => (
            <li key={c}>
              <span>{palabra(t.canales, c)}</span>{' '}
              <strong>{f(new Map(Object.entries(actual.porCanal)).get(c) ?? 0)}</strong>
            </li>
          ))}
        </ul>
        <Detalle r={actual} idioma={idioma} />
        <SegunMetaBloque
          meta={actual.segunMeta}
          divooxUsd={actual.porCanal.whatsapp}
          idioma={idioma}
        />
      </div>

      <div className="tarjeta-form" data-testid="gastos-gratis">
        <h2>{t.gratisTitulo}</h2>
        <ul>
          {t.gratis.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
        {gratis.length ? (
          <p>
            {t.gratisEnPeriodo}:{' '}
            {gratis
              .map((l) => `${l.cantidad} · ${palabra(t.categorias, l.categoria)} · ${l.donde}`)
              .join('; ')}
          </p>
        ) : null}
      </div>

      <div className="tarjeta-form" data-testid="gastos-cuadre">
        <h2>{t.cuadreTitulo}</h2>
        {datos.cuadres.map((c) => (
          <div key={c.id} className="gastos-cuadre">
            <p>{t.cuadre(c, f, dia)}</p>
            <p>
              <strong>
                {Math.abs(c.diferenciaUsd) < 0.01 ? t.cuadra : t.diferencia(f(c.diferenciaUsd))}
              </strong>
            </p>
            {c.sinConfirmar ? (
              <p className="gastos-nota">{t.sinConfirmar(c.sinConfirmar)}</p>
            ) : null}
            {c.segunMeta?.ok ? (
              <p data-testid="gastos-cuadre-meta">
                <strong>{t.metaEnCuadre(f(c.segunMeta.usd))}</strong>
              </p>
            ) : null}
          </div>
        ))}
        <p className="gastos-nota">{t.porQue}</p>
      </div>

      <div className="tarjeta-form">
        <h2>{t.fijosTitulo}</h2>
        <ul>
          {datos.tarifas.fijos.map((x) => (
            <li key={x.id}>
              {x.nombre}: {x.usd === null ? t.sinMonto : f(x.usd)} {t.cada[x.cada]}
            </li>
          ))}
        </ul>
      </div>

      <details className="tarjeta-form gastos-tarifas">
        <summary>
          <h2>{t.tarifasTitulo}</h2>
        </summary>
        <Editor
          tarifas={datos.tarifas}
          idioma={idioma}
          alGuardar={(tarifas) => {
            setDatos({ ...datos, tarifas });
            setVuelta((n) => n + 1);
          }}
        />
      </details>
    </section>
  );
}
