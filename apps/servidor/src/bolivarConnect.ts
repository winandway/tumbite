import { entornoDeHost } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-BOLIVAR-CONNECT-SOLO-PRUEBAS (17 dic 2026, Gerencia por orden de Richard) — Venezuela.
 *
 * Adaptador de Bolívar Connect (https://bolivarconnect.com/docs), la API B2B para cobrar por pago móvil
 * con confirmación automática y pagar en masa en bolívares. Ficha: docs/investigaciones-rea/2026-12-17-
 * bolivar-connect.md. Tres piezas, todas SIN efecto en el dinero de Divoox (nada acredita, nada descuenta):
 *   1. `verificarPagoMovil`: ¿llegó este pago a la cuenta del BDV? (POST /v1/bancos/bdv/verificaciones).
 *   2. `cotizar` + `dispersar`: pedir un pago a un conductor o a un Gerente (POST /v1/quotes y /v1/payouts).
 *   3. `leerAviso`: recibir el webhook con la firma HMAC comprobada.
 *
 * NACE APAGADO Y SOLO EN PRUEBAS. El adaptador solo habla si se cumplen las cuatro cosas a la vez:
 *   - BOLIVAR_CONNECT_ENCENDIDO=si,
 *   - hay llave (BOLIVAR_CONNECT_API_KEY, del ambiente, nunca del repositorio),
 *   - la llave es `sk_test_…` (una `sk_live_…` se rechaza SIEMPRE: con ella el dinero sería real), y
 *   - el sitio no es producción (por el dominio de la petición o por SITIO_URL).
 * La dirección es la del ambiente de pruebas de ellos (`qa.`): no se cambia por variable (solo a localhost,
 * para el simulador de las pruebas). Para encender producción hace falta una orden escrita de Richard Y editar
 * este archivo y su candado: no basta una variable.
 *
 * Qué NO tocar: la guarda `motivoApagado`, la dirección fija, la exigencia de `Idempotency-Key` en cada
 * dispersión, y que «settled» en la respuesta de POST /payouts NO cierra nada (el desenlace lo da el aviso).
 */
export const BOLIVAR_CONNECT_PRUEBAS = 'https://qa.bolivarconnect.com/v1';
/** Se fija la versión del contrato (nombres en inglés, documentada en su OpenAPI) en cada llamada. */
export const VERSION_CONTRATO = '2026-11-03';
const TIEMPO_MS = 10_000;

/** Límites publicados por ellos (referencia/limites), en céntimos de bolívar. El banco puede ser más estricto. */
export const LIMITES_BOLIVAR_CONNECT = {
  /** ~925 Bs: se mueve con la tasa; no se manda nada al borde. */
  minimoOrientativo: 92_500,
  pagoMovilMax: 10_000_000,
  transferenciaMax: 50_000_000,
  diarioMax: 200_000_000,
} as const;

export type MotivoApagado = 'apagado' | 'sin_llave' | 'llave_real' | 'produccion';

export class ErrorBolivarConnect extends Error {
  constructor(
    public readonly codigo: string,
    mensaje: string,
    public readonly estado = 0,
    public readonly solicitud?: string,
    public readonly meta?: unknown,
  ) {
    super(mensaje);
  }
  /**
   * ¿Tiene sentido reintentar? Solo fallos de red, 429 y 5xx, y SIEMPRE con la MISMA `Idempotency-Key`
   * (reintentar con otra es exactamente cómo se paga dos veces).
   */
  get reintentable() {
    return this.estado === 0 || this.estado === 429 || this.estado >= 500;
  }
}

function hostDeSitio(env: Env): string | null {
  try {
    return env.SITIO_URL ? new URL(env.SITIO_URL).host : null;
  } catch {
    return null;
  }
}

/** Por qué NO se puede usar el adaptador (null si se puede). `host` es el de la petición, si hay una. */
export function motivoApagado(env: Env, host?: string): MotivoApagado | null {
  if (env.BOLIVAR_CONNECT_ENCENDIDO !== 'si') return 'apagado';
  const llave = env.BOLIVAR_CONNECT_API_KEY ?? '';
  if (!llave) return 'sin_llave';
  if (!llave.startsWith('sk_test_')) return 'llave_real';
  const sitio = hostDeSitio(env);
  if (
    (host && entornoDeHost(host) === 'produccion') ||
    (sitio && entornoDeHost(sitio) === 'produccion')
  )
    return 'produccion';
  return null;
}
export const bolivarConnectEncendido = (env: Env, host?: string) =>
  motivoApagado(env, host) === null;

function base(env: Env): string {
  const u = env.BOLIVAR_CONNECT_API_URL;
  if (!u) return BOLIVAR_CONNECT_PRUEBAS;
  try {
    const o = new URL(u);
    return o.hostname === 'localhost' || o.hostname === '127.0.0.1'
      ? `${o.origin}/v1`
      : BOLIVAR_CONNECT_PRUEBAS;
  } catch {
    return BOLIVAR_CONNECT_PRUEBAS;
  }
}

// ───────────────────────────── Importes ─────────────────────────────

/** 92500 → «925.00» (el texto decimal que piden los cobros del BDV). Nunca coma flotante. */
export function centimosATexto(centimos: number): string {
  if (!Number.isSafeInteger(centimos) || centimos < 0)
    throw new ErrorBolivarConnect('importe_invalido', 'El importe debe ser un entero de céntimos.');
  return `${Math.floor(centimos / 100)}.${String(centimos % 100).padStart(2, '0')}`;
}
/** «500.00» · «500» · «500.5» → céntimos; cualquier otra forma, null. */
export function textoACentimos(texto: unknown): number | null {
  if (typeof texto !== 'string' && typeof texto !== 'number') return null;
  const [entero = '', decimales = '', resto] = String(texto).trim().split('.');
  if (resto !== undefined || !/^\d{1,12}$/.test(entero) || !/^\d{0,2}$/.test(decimales))
    return null;
  return Number(entero) * 100 + Number(decimales.padEnd(2, '0'));
}
/** Lo que no es un objeto, vacío: así se lee sin romper una respuesta rara. */
function objeto(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}
/** Los importes de sus respuestas vienen como texto de enteros (unidades menores). */
function menores(v: unknown): number | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  if (!/^\d{1,15}$/.test(String(v))) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

// ───────────────────────────── Datos de las personas ─────────────────────────────

/** 04141234567 · +584141234567 · 4141234567 → 04141234567; otra cosa, null. */
export function normalizarCelularVE(valor: string): string | null {
  const d = valor.replace(/[\s().-]/g, '').replace(/^\+/, '');
  const local = d.startsWith('58') ? `0${d.slice(2)}` : d.startsWith('0') ? d : `0${d}`;
  return /^0(412|414|416|422|424|426)\d{7}$/.test(local) ? local : null;
}
/** V12345678 · e-12345678 → V12345678 (letra V, E o J y de 5 a 9 dígitos). */
export function normalizarCedulaVE(valor: string): string | null {
  const c = valor.toUpperCase().replace(/[\s.-]/g, '');
  return /^[VEJ]\d{5,9}$/.test(c) ? c : null;
}

// ───────────────────────────── Cliente ─────────────────────────────

type Peticion = typeof fetch;
type Opciones = { host?: string; fetch?: Peticion };

export type EstadoVerificacion =
  | 'aprobado'
  | 'ya_usado'
  | 'monto_distinto'
  | 'ambiguo'
  | 'no_encontrado'
  | 'referencia_corta'
  | 'desconocido';

export type ResultadoVerificacion = {
  estado: EstadoVerificacion;
  /** SOLO `aprobado`: el pago está en la cuenta, por el monto exacto, y quedó marcado como usado. */
  aprobado: boolean;
  /** Si ya lo usó otro pedido, cuál (para soporte; nunca se muestra al cliente). */
  pedidoQueLoUso: string | null;
  pagoCentimos: number | null;
};

export type Cotizacion = {
  id: string;
  entregaCentimos: number;
  comisionCentimos: number;
  debitaCentimos: number;
  venceEn: string | null;
};

export type Beneficiario = {
  nombre: string;
  cedula: string;
  bancoCodigo: string;
  telefono: string;
  /** 20 dígitos; solo para `transferencia`. */
  cuenta?: string;
};
export type Remitente = {
  cedula: string;
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
};

export type Desenlace = 'en_curso' | 'liquidado' | 'fallido' | 'devuelto' | 'en_duda';
export type ResultadoDispersion = {
  id: string | null;
  /** Lo que dijo la red: submitted · settled · failed · unknown. */
  estado: string;
  /**
   * `en_curso` es lo normal en producción. `liquidado` en la respuesta es un artefacto del ambiente de
   * pruebas: TAMPOCO cierra nada hasta que llegue el aviso firmado y se lea el pago.
   */
  desenlace: Desenlace;
  /** `failed` no costó nada y se puede corregir y reintentar con OTRA cotización y OTRA clave; lo demás, jamás. */
  puedeReintentarConOtraCotizacion: boolean;
  motivo: string | null;
  referenciaBanco: string | null;
  comisionCentimos: number | null;
  debitadoCentimos: number | null;
  metodoUsado: string | null;
};

export type Aviso = {
  id: string;
  tipo: string;
  intento: number | null;
  pagoId: string;
  referenciaBanco: string | null;
  motivo: string | null;
  concepto: string | null;
};

const ESTADOS_VERIFICACION = new Map<string, EstadoVerificacion>(
  Object.entries({
    aprobado: 'aprobado',
    approved: 'aprobado',
    ya_usado: 'ya_usado',
    already_used: 'ya_usado',
    monto_distinto: 'monto_distinto',
    amount_mismatch: 'monto_distinto',
    ambiguo: 'ambiguo',
    ambiguous: 'ambiguo',
    no_encontrado: 'no_encontrado',
    not_found: 'no_encontrado',
    referencia_corta: 'referencia_corta',
  } as Record<string, EstadoVerificacion>),
);

export function clienteBolivarConnect(env: Env, opciones: Opciones = {}) {
  const motivo = motivoApagado(env, opciones.host);
  if (motivo)
    throw new ErrorBolivarConnect(
      'apagado',
      `Bolívar Connect está apagado (${motivo}): solo corre en pruebas y con la bandera encendida.`,
    );
  const llave = env.BOLIVAR_CONNECT_API_KEY as string;
  const url = base(env);
  const pedir = opciones.fetch ?? fetch;

  async function llamar(
    metodo: 'GET' | 'POST',
    ruta: string,
    cuerpo?: unknown,
    cabeceras: Record<string, string> = {},
  ): Promise<unknown> {
    let res: Response;
    try {
      res = await pedir(`${url}${ruta}`, {
        method: metodo,
        headers: {
          'x-api-key': llave,
          'BC-Version': VERSION_CONTRATO,
          ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
          ...cabeceras,
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(TIEMPO_MS),
      });
    } catch {
      // Cortó la red o se acabó el tiempo: pudo haberse ejecutado. Solo se reintenta con la MISMA clave.
      throw new ErrorBolivarConnect('sin_respuesta', 'Bolívar Connect no respondió a tiempo.');
    }
    const datos: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const e = (datos as { error?: Record<string, unknown> } | null)?.error ?? {};
      const codigo = typeof e.code === 'string' ? e.code : `http_${res.status}`;
      throw new ErrorBolivarConnect(
        codigo,
        `Bolívar Connect respondió ${codigo}.`,
        res.status,
        typeof e.request_id === 'string' ? e.request_id : undefined,
        e.meta,
      );
    }
    return datos;
  }

  return {
    /**
     * COBRAR. El cliente pagó por pago móvil a la cuenta del BDV y escribió la referencia. Esto marca el
     * comprobante como USADO para `pedido` (un comprobante sirve una sola vez): `pedido` debe ser el id
     * estable de lo que se está cobrando (p. ej. `recarga:<id>`), nunca uno inventado por intento.
     */
    async verificarPagoMovil(p: {
      referencia: string;
      montoCentimos: number;
      pedido: string;
    }): Promise<ResultadoVerificacion> {
      const referencia = p.referencia.replace(/\D/g, '').slice(-20);
      if (referencia.length < 4)
        return {
          estado: 'referencia_corta',
          aprobado: false,
          pedidoQueLoUso: null,
          pagoCentimos: null,
        };
      if (!/^[\w:.-]{1,64}$/.test(p.pedido))
        throw new ErrorBolivarConnect('pedido_invalido', 'El identificador del pedido no sirve.');
      if (p.montoCentimos <= 0)
        throw new ErrorBolivarConnect('importe_invalido', 'El monto debe ser mayor que cero.');
      const monto = centimosATexto(p.montoCentimos);
      const r = (await llamar('POST', '/bancos/bdv/verificaciones', {
        referencia,
        monto,
        pedido: p.pedido,
      })) as Record<string, unknown> | null;
      const crudo = String(r?.estado ?? r?.status ?? '');
      let estado: EstadoVerificacion = ESTADOS_VERIFICACION.get(crudo) ?? 'desconocido';
      const pago = (r?.pago ?? r?.payment) as Record<string, unknown> | undefined;
      const pagoCentimos = textoACentimos(pago?.monto ?? pago?.amount);
      // Defensa: «aprobado» solo si el pago que cuenta es EXACTAMENTE el pedido. Un monto distinto en
      // la respuesta nunca se acepta, diga lo que diga el estado.
      if (estado === 'aprobado' && pagoCentimos !== null && pagoCentimos !== p.montoCentimos)
        estado = 'monto_distinto';
      return {
        estado,
        aprobado: estado === 'aprobado',
        pedidoQueLoUso:
          estado === 'ya_usado' && typeof r?.pedido === 'string' ? (r.pedido as string) : null,
        pagoCentimos,
      };
    },

    /** Gratis, de un solo uso y de unos 60 segundos: se pide justo antes de dispersar. */
    async cotizar(entregaCentimos: number): Promise<Cotizacion> {
      if (
        !Number.isSafeInteger(entregaCentimos) ||
        entregaCentimos < LIMITES_BOLIVAR_CONNECT.minimoOrientativo
      )
        throw new ErrorBolivarConnect(
          'monto_bajo_minimo',
          'Ese monto está por debajo del mínimo de la red (unos 925 Bs).',
        );
      const r = (await llamar('POST', '/quotes', {
        deliver: { asset: 'BS', amount: entregaCentimos },
      })) as Record<string, unknown> | null;
      const id = typeof r?.id === 'string' ? r.id : '';
      const entrega = menores(objeto(r?.deliver).amount);
      const comision = menores(objeto(r?.fee).amount);
      const debita = menores(objeto(r?.spend).amount);
      if (!id || entrega === null || comision === null || debita === null)
        throw new ErrorBolivarConnect('respuesta_inesperada', 'La cotización vino incompleta.');
      return {
        id,
        entregaCentimos: entrega,
        comisionCentimos: comision,
        debitaCentimos: debita,
        venceEn: typeof r?.expires_at === 'string' ? r.expires_at : null,
      };
    },

    /**
     * PAGAR. Una dispersión por pago móvil (o transferencia) al beneficiario, contra una cotización fresca.
     * `claveIdempotencia` es OBLIGATORIA y única por operación (p. ej. `retiro:<id>`): con ella, un corte de
     * red se reintenta sin pagar dos veces. `unknown` jamás se reintenta. No decide nada del dinero de
     * Divoox: quien llame cierra su asiento SOLO con el aviso firmado.
     */
    async dispersar(p: {
      claveIdempotencia: string;
      cotizacion: Cotizacion;
      metodo: 'pago_movil' | 'transferencia';
      beneficiario: Beneficiario;
      remitente: Remitente;
      concepto?: string;
      /** `true` (de fábrica): si ese instrumento no puede, falla en vez de cambiar de canal. */
      canalEstricto?: boolean;
      ahoraMs?: number;
    }): Promise<ResultadoDispersion> {
      if (!/^[\w:.-]{8,64}$/.test(p.claveIdempotencia))
        throw new ErrorBolivarConnect(
          'idempotencia_requerida',
          'Toda dispersión lleva su clave de idempotencia (8 a 64 caracteres).',
        );
      const { cotizacion: q } = p;
      const tope =
        p.metodo === 'pago_movil'
          ? LIMITES_BOLIVAR_CONNECT.pagoMovilMax
          : LIMITES_BOLIVAR_CONNECT.transferenciaMax;
      if (q.entregaCentimos > tope)
        throw new ErrorBolivarConnect('limite_excedido', 'Supera el tope por operación del banco.');
      if (q.entregaCentimos < LIMITES_BOLIVAR_CONNECT.minimoOrientativo)
        throw new ErrorBolivarConnect('monto_bajo_minimo', 'Por debajo del mínimo de la red.');
      if (q.venceEn && Date.parse(q.venceEn) <= (p.ahoraMs ?? Date.now()))
        throw new ErrorBolivarConnect('cotizacion_vencida', 'Pide una cotización nueva.');
      const cedula = normalizarCedulaVE(p.beneficiario.cedula);
      const telefono = normalizarCelularVE(p.beneficiario.telefono);
      const remCedula = normalizarCedulaVE(p.remitente.cedula);
      const remTelefono = normalizarCelularVE(p.remitente.telefono);
      if (!cedula)
        throw new ErrorBolivarConnect('beneficiario_invalido', 'Cédula del beneficiario.');
      if (!telefono)
        throw new ErrorBolivarConnect('beneficiario_invalido', 'Celular del beneficiario.');
      if (!/^\d{4}$/.test(p.beneficiario.bancoCodigo))
        throw new ErrorBolivarConnect('beneficiario_invalido', 'Banco del beneficiario.');
      if (p.beneficiario.nombre.trim().length < 2)
        throw new ErrorBolivarConnect('beneficiario_invalido', 'Nombre del beneficiario.');
      if (
        p.metodo === 'transferencia' &&
        !(
          /^\d{20}$/.test(p.beneficiario.cuenta ?? '') &&
          p.beneficiario.cuenta?.startsWith(p.beneficiario.bancoCodigo)
        )
      )
        throw new ErrorBolivarConnect('beneficiario_invalido', 'Cuenta del beneficiario.');
      if (!remCedula || !remTelefono || !/^\S+@\S+\.\S+$/.test(p.remitente.correo))
        throw new ErrorBolivarConnect('remitente_invalido', 'Datos del remitente.');
      const concepto = p.concepto?.replace(/\s+/g, ' ').trim();
      if (concepto !== undefined && (concepto.length < 3 || concepto.length > 30))
        throw new ErrorBolivarConnect('concepto_invalido', 'El concepto lleva de 3 a 30 letras.');

      const r = (await llamar(
        'POST',
        '/payouts',
        {
          quoteId: q.id,
          method: p.metodo,
          methodPolicy: p.canalEstricto === false ? 'preferred' : 'strict',
          beneficiary: {
            fullName: p.beneficiario.nombre.trim(),
            nationalId: cedula,
            bankCode: p.beneficiario.bancoCodigo,
            phone: telefono,
            ...(p.metodo === 'transferencia' ? { accountNumber: p.beneficiario.cuenta } : {}),
          },
          sender: {
            nationalId: remCedula,
            firstName: p.remitente.nombre.trim(),
            lastName: p.remitente.apellido.trim(),
            phone: remTelefono,
            email: p.remitente.correo.trim(),
            nationality: 'VEN',
          },
          ...(concepto ? { reference: concepto } : {}),
        },
        { 'Idempotency-Key': p.claveIdempotencia },
      )) as Record<string, unknown> | null;
      return aDispersion(r);
    },

    /** Antes de cerrar nada: el estado completo del pago (lo que dice el aviso se confirma aquí). */
    async leerPago(id: string): Promise<ResultadoDispersion> {
      if (!/^[\w-]{8,64}$/.test(id))
        throw new ErrorBolivarConnect('pago_invalido', 'El identificador del pago no sirve.');
      return aDispersion(
        (await llamar('GET', `/payments/${encodeURIComponent(id)}`)) as Record<
          string,
          unknown
        > | null,
      );
    },
  };
}

function aDispersion(r: Record<string, unknown> | null): ResultadoDispersion {
  const estado = String(r?.status ?? 'unknown');
  const desenlace: Desenlace =
    estado === 'submitted'
      ? 'en_curso'
      : estado === 'settled'
        ? 'liquidado'
        : estado === 'failed'
          ? 'fallido'
          : estado === 'reversed' || estado === 'returned'
            ? 'devuelto' // el banco devolvió un pago ya liquidado: los fondos vuelven; hay que avisar a la persona
            : 'en_duda'; // unknown o algo nuevo: jamás se supone que salió bien ni mal
  const motivo = r?.reason ?? r?.status_reason;
  return {
    id: typeof r?.id === 'string' ? r.id : null,
    estado,
    desenlace,
    puedeReintentarConOtraCotizacion: desenlace === 'fallido',
    motivo: typeof motivo === 'string' ? motivo : null,
    referenciaBanco:
      typeof (r?.bankReference ?? r?.bank_reference) === 'string'
        ? ((r?.bankReference ?? r?.bank_reference) as string)
        : null,
    comisionCentimos: menores(r?.feeAmount ?? r?.fee_amount),
    debitadoCentimos: menores(r?.totalDebited ?? r?.source_amount),
    metodoUsado: typeof r?.method === 'string' ? r.method : null,
  };
}

// ───────────────────────────── Aviso (webhook) ─────────────────────────────

/** Ventana contra repeticiones: ±5 minutos (la aplica el receptor, es decir, nosotros). */
export const VENTANA_AVISO_MS = 300_000;

async function hmacHex(secreto: string, texto: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const f = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto));
  return [...new Uint8Array(f)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Comparación en tiempo constante (nunca `===` sobre una firma). */
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * `x-signature` = `sha256=` + HMAC-SHA256(secreto, `<x-timestamp>.<cuerpo crudo>`) en hexadecimal, sobre los
 * BYTES crudos del cuerpo (no sobre el objeto leído y vuelto a escribir). `x-timestamp` son milisegundos.
 */
export async function firmaAvisoValida(p: {
  secreto: string | undefined;
  cuerpo: string;
  firma: string | null | undefined;
  marca: string | null | undefined;
  ahoraMs?: number;
}): Promise<boolean> {
  if (!p.secreto || !p.firma || !p.marca) return false;
  if (!/^\d{10,16}$/.test(p.marca)) return false;
  // Por si alguna vez llegara en segundos: se mide en milisegundos; la firma sigue siendo sobre el texto tal cual.
  const ms = p.marca.length <= 11 ? Number(p.marca) * 1000 : Number(p.marca);
  if (Math.abs((p.ahoraMs ?? Date.now()) - ms) >= VENTANA_AVISO_MS) return false;
  const dada = p.firma.startsWith('sha256=') ? p.firma.slice(7) : p.firma;
  return iguales(await hmacHex(p.secreto, `${p.marca}.${p.cuerpo}`), dada.toLowerCase());
}

export type LecturaAviso =
  | { ok: true; aviso: Aviso }
  | { ok: false; motivo: 'apagado' | 'sin_secreto' | 'firma' | 'cuerpo' };

/**
 * Recibe el aviso: apagado → nada; sin secreto → nada; firma mala o vieja → nada; con firma buena y un
 * cuerpo que se entiende → el aviso, listo para que quien lo use lo deduplique por `id` (llega al menos una
 * vez) y lea el pago completo antes de cerrar su asiento. Este paso NO escribe en ninguna base.
 */
export async function leerAviso(
  env: Env,
  p: {
    cuerpo: string;
    firma: string | null | undefined;
    marca: string | null | undefined;
    host?: string;
    ahoraMs?: number;
  },
): Promise<LecturaAviso> {
  if (motivoApagado(env, p.host)) return { ok: false, motivo: 'apagado' };
  if (!env.BOLIVAR_CONNECT_WEBHOOK_SECRET) return { ok: false, motivo: 'sin_secreto' };
  const valida = await firmaAvisoValida({
    secreto: env.BOLIVAR_CONNECT_WEBHOOK_SECRET,
    cuerpo: p.cuerpo,
    firma: p.firma,
    marca: p.marca,
    ahoraMs: p.ahoraMs,
  });
  if (!valida) return { ok: false, motivo: 'firma' };
  let o: Record<string, unknown>;
  try {
    o = objeto(JSON.parse(p.cuerpo));
  } catch {
    return { ok: false, motivo: 'cuerpo' };
  }
  const carga = objeto(o.payload);
  const id = o.id !== undefined && o.id !== null ? String(o.id) : '';
  const tipo = typeof o.eventType === 'string' ? o.eventType : '';
  const pagoId = typeof carga.paymentId === 'string' ? carga.paymentId : '';
  if (!id || !tipo || !pagoId) return { ok: false, motivo: 'cuerpo' };
  const dato = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    ok: true,
    aviso: {
      id,
      tipo,
      intento: typeof o.attempt === 'number' && Number.isInteger(o.attempt) ? o.attempt : null,
      pagoId,
      referenciaBanco: dato(carga.bankReference),
      motivo: dato(carga.reason),
      concepto: dato(carga.reference),
    },
  };
}
