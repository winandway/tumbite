import { metrosEntre } from './llegada';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard: «que no vuelva a pasar más»; todos los países,
 * Moto, Carro, Envíos y Camiones). Caso real en Ciudad Guayana: el conductor llegó a una recogida sin
 * internet, no pudo meter el código ni deslizar «Iniciar», llevó al pasajero y, ya con señal a 11 km,
 * la app le exigía volver al punto. Regla: el conductor nunca queda atrapado por falta de internet.
 *
 * Cada paso (llegué, iniciar, terminar, no se presentó) se guarda en el teléfono con la lectura del
 * GPS de ESE momento y su hora, y se manda solo cuando vuelve la señal. El servidor valida con esa
 * lectura guardada, no con la posición del momento en que llega el envío. Esta pieza es la parte pura
 * que comparten la app Driver y el servidor: la huella del código, la prueba del paso y la fila.
 */

/** Lectura del GPS guardada en el teléfono en el momento del paso. */
export type LecturaPaso = {
  lat: number;
  lng: number;
  /** Precisión que informa el teléfono, en metros (null si no la da). */
  precisionM: number | null;
  /** Hora de la lectura según el teléfono (milisegundos). */
  tomadaEn: number;
  /** Android avisa cuando la ubicación viene de una app de ubicación falsa. */
  simulada?: boolean;
};

/** Lo que viaja en el cuerpo del paso (campo `sinSenal`). Las dos horas son del MISMO reloj. */
export type PruebaPaso = {
  lectura: LecturaPaso | null;
  /** Cuándo deslizó el conductor (reloj del teléfono). */
  hechoEn: number;
  /** Cuándo sale este envío (reloj del teléfono): la diferencia con `hechoEn` es la demora real. */
  enviadoEn: number;
};

/** Un paso guardado en el teléfono, esperando señal. */
export type PasoGuardado = {
  operacionId: string;
  paso: PasoGuardable;
  cuerpo: Record<string, unknown>;
  /** La misma clave en cada reintento: el servidor no repite nada. */
  clave: string;
  hechoEn: number;
  lectura: LecturaPaso | null;
  /** C-ENVIOS: la foto del paquete tomada sin conexión; se sube antes de mandar el paso. */
  fotoUri?: string | null;
  /**
   * C-PASO-GUARDADO-ANTES: todavía falta una comprobación de la pantalla (lejos del destino o de la
   * parada, el código, la foto). No sale por la fila y, si la app se cierra así, no se da por hecho.
   */
  sinRevisar?: boolean;
  /** De qué conductor es: en un teléfono con dos cuentas, lo de una no sale con la sesión de la otra. */
  cuenta?: string;
};

export type PasoConductor = 'llegue' | 'iniciar' | 'terminar' | 'no-se-presento';
/** C-PASO-GUARDADO-ANTES (23 dic 2026): los pasos de una parada también se guardan. */
export type PasoParada = `paradas/${number}/${'llegue' | 'seguir' | 'saltar'}`;
export type PasoGuardable = PasoConductor | PasoParada;

const ESTADO_TRAS_PASO = new Map<PasoConductor, { desde: string[]; hacia: string }>([
  ['llegue', { desde: ['asignado'], hacia: 'conductor_llego' }],
  // C-PIN-MATA-MAPA: con el PIN se puede iniciar sin haber marcado «Llegué».
  ['iniciar', { desde: ['conductor_llego', 'asignado'], hacia: 'en_curso' }],
  ['terminar', { desde: ['en_curso'], hacia: 'terminado' }],
  ['no-se-presento', { desde: ['conductor_llego'], hacia: 'no_show' }],
]);

const ES_PASO_PARADA = /^paradas\/(\d{1,2})\/(llegue|seguir|saltar)$/;
/** «paradas/2/llegue» → la parada 2 y su acción (null si es un paso del viaje). */
export function pasoDeParada(paso: string) {
  const m = ES_PASO_PARADA.exec(paso);
  return m ? { orden: Number(m[1]), accion: m[2] as 'llegue' | 'seguir' | 'saltar' } : null;
}

/**
 * Qué parada es, sin depender de su número: el servidor las numera de nuevo cuando se salta una, y el
 * teléfono sin señal conserva los números viejos. Cuántas quedan detrás no cambia.
 */
export type MarcaParada = { lat: number; lng: number; despues: number };
type ParadaMinima = { orden: number; lat?: number; lng?: number };

export function marcaDeParada(
  paradas: readonly ParadaMinima[] | undefined,
  orden: number,
): MarcaParada | null {
  const i = paradas?.findIndex((q) => q.orden === orden) ?? -1;
  const q = paradas?.find((x) => x.orden === orden);
  if (!paradas || q?.lat == null || q.lng == null) return null;
  return { lat: q.lat, lng: q.lng, despues: paradas.length - 1 - i };
}

/** La parada de un paso: por su número o, si ya no existe, por su sitio en la lista y su punto. */
export function paradaDelPaso<P extends ParadaMinima>(
  paradas: readonly P[],
  orden: number,
  marca: unknown,
): P | undefined {
  const porNumero = paradas.find((q) => q.orden === orden);
  const m = marca as Partial<MarcaParada> | null | undefined;
  if (porNumero || typeof m?.despues !== 'number') return porNumero;
  const q = paradas[paradas.length - 1 - m.despues];
  return q && q.lat === m.lat && q.lng === m.lng ? q : undefined;
}

export const esPasoGuardable = (paso: string): paso is PasoGuardable =>
  ESTADO_TRAS_PASO.has(paso as PasoConductor) || pasoDeParada(paso) !== null;

/** A qué estado lleva un paso (para pintar la pantalla mientras no hay señal). */
export const estadoTrasPaso = (paso: PasoConductor) => ESTADO_TRAS_PASO.get(paso)?.hacia ?? null;

const hora = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** La parada con su paso guardado encima: llegó, siguió o la saltó. Lo que ya no corresponde se ignora. */
function conParadaGuardada<
  T extends { paradas?: (ParadaMinima & { estado: string; llegoEn?: string | null })[] },
>(
  v: T,
  { orden, accion }: NonNullable<ReturnType<typeof pasoDeParada>>,
  marca: unknown,
  en: string,
): T {
  const toca = paradaDelPaso(v.paradas ?? [], orden, marca);
  if (!toca || toca.estado !== (accion === 'seguir' ? 'en_parada' : 'pendiente')) return v;
  const paradas = (v.paradas ?? []).flatMap((q) => {
    if (q !== toca) return [q];
    if (accion === 'saltar') return [];
    return [
      accion === 'llegue'
        ? { ...q, estado: 'en_parada', llegoEn: en }
        : { ...q, estado: 'visitada' },
    ];
  });
  return { ...v, paradas };
}

/**
 * El viaje como lo ve el conductor con sus pasos guardados encima de lo último que dijo el servidor:
 * la pantalla avanza aunque no haya señal. Un paso que ya no corresponde (el servidor ya lo tiene) se
 * ignora. Devuelve el mismo objeto si no hay nada que aplicar.
 */
export function viajeConPasosGuardados<
  T extends {
    id: string;
    estado: string;
    llego_en?: string | null;
    paradas?: (ParadaMinima & { estado: string; llegoEn?: string | null })[];
  },
>(viaje: T, fila: readonly PasoGuardado[]): T {
  let v = viaje;
  for (const p of fila) {
    if (p.operacionId !== viaje.id) continue;
    const parada = pasoDeParada(p.paso);
    if (parada) {
      v = conParadaGuardada(v, parada, p.cuerpo.parada, hora(p.hechoEn));
      continue;
    }
    const regla = ESTADO_TRAS_PASO.get(p.paso as PasoConductor);
    if (!regla || !regla.desde.includes(v.estado)) continue;
    v = {
      ...v,
      estado: regla.hacia,
      // La espera corre en la pantalla desde que deslizó «Llegué», no desde que vuelva la señal.
      ...(regla.hacia === 'conductor_llego' ? { llego_en: hora(p.hechoEn) } : {}),
    };
  }
  return v;
}

/** La fila sin lo que ya no hace falta: pasos de otro viaje o que el servidor ya tiene. */
export function filaVigente(
  fila: readonly PasoGuardado[],
  viajeDelServidor: { id: string; estado: string } | null,
): PasoGuardado[] {
  if (!viajeDelServidor) return [...fila];
  let estado = viajeDelServidor.estado;
  const quedan: PasoGuardado[] = [];
  for (const p of fila) {
    if (p.operacionId !== viajeDelServidor.id) {
      quedan.push(p);
      continue;
    }
    if (pasoDeParada(p.paso)) {
      if (estado === 'en_curso') quedan.push(p);
      continue;
    }
    const regla = ESTADO_TRAS_PASO.get(p.paso as PasoConductor);
    if (!regla || !regla.desde.includes(estado)) continue;
    estado = regla.hacia;
    quedan.push(p);
  }
  return quedan;
}

/** La prueba que acompaña un paso al mandarlo. */
export const pruebaDePaso = (
  p: { hechoEn: number; lectura: LecturaPaso | null },
  ahora: number,
): PruebaPaso => ({ lectura: p.lectura, hechoEn: p.hechoEn, enviadoEn: ahora });

/** Metros de la lectura guardada a un punto (null sin lectura o sin punto). */
export function metrosDeLectura(
  lectura: LecturaPaso | null,
  punto: { lat: number | null | undefined; lng: number | null | undefined },
): number | null {
  if (!lectura || punto.lat == null || punto.lng == null) return null;
  return metrosEntre(lectura, { lat: punto.lat, lng: punto.lng });
}

// ── La huella del código ────────────────────────────────────────────────────────────────────────
// La app la descarga con el viaje y comprueba el código del pasajero SIN conexión: un código
// equivocado se dice ahí mismo, sin esperar la señal. No reemplaza al servidor: al sincronizar, el
// servidor vuelve a comparar el código escrito con el suyo. Un código de cuatro dígitos se puede
// adivinar por fuerza bruta a partir de su huella; por eso la huella da comodidad, no seguridad, y
// todo viaje iniciado sin conexión queda marcado para revisión.

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const gira = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** SHA-256 en hexadecimal de un texto ASCII (identificadores y dígitos). Igual en la app y el servidor. */
export function sha256Texto(texto: string): string {
  const largo = texto.length;
  const total = Math.ceil((largo + 9) / 64) * 64;
  const datos = new DataView(new ArrayBuffer(total));
  for (let i = 0; i < largo; i++) datos.setUint8(i, texto.charCodeAt(i) & 0xff);
  datos.setUint8(largo, 0x80);
  datos.setUint32(total - 4, largo * 8);
  const h = new DataView(new ArrayBuffer(32));
  [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ].forEach((x, i) => h.setUint32(i * 4, x));
  const w = new DataView(new ArrayBuffer(256));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w.setUint32(i * 4, datos.getUint32(o + i * 4));
    for (let i = 16; i < 64; i++) {
      const a = w.getUint32((i - 15) * 4);
      const b = w.getUint32((i - 2) * 4);
      const s0 = gira(a, 7) ^ gira(a, 18) ^ (a >>> 3);
      const s1 = gira(b, 17) ^ gira(b, 19) ^ (b >>> 10);
      w.setUint32(i * 4, (w.getUint32((i - 16) * 4) + s0 + w.getUint32((i - 7) * 4) + s1) >>> 0);
    }
    let a = h.getUint32(0);
    let b = h.getUint32(4);
    let c = h.getUint32(8);
    let d = h.getUint32(12);
    let e = h.getUint32(16);
    let f = h.getUint32(20);
    let g = h.getUint32(24);
    let hh = h.getUint32(28);
    for (let i = 0; i < 64; i++) {
      const s1 = gira(e, 6) ^ gira(e, 11) ^ gira(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + (K.at(i) ?? 0) + w.getUint32(i * 4)) >>> 0;
      const s0 = gira(a, 2) ^ gira(a, 13) ^ gira(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((x, i) => h.setUint32(i * 4, (h.getUint32(i * 4) + x) >>> 0));
  }
  let hex = '';
  for (let i = 0; i < 8; i++)
    hex += h
      .getUint32(i * 4)
      .toString(16)
      .padStart(8, '0');
  return hex;
}

/** La huella de un código de cuatro dígitos, atada al viaje y a su uso (recogida o entrega). */
export const huellaCodigo = (
  operacionId: string,
  codigo: string,
  uso: 'recogida' | 'entrega' = 'recogida',
) => sha256Texto(`divoox:${uso}:${operacionId}:${codigo}`);

/** ¿El código escrito es el del viaje? Sin huella no se sabe (null): lo dirá el servidor. */
export function codigoCoincide(
  huella: string | null | undefined,
  operacionId: string,
  codigo: string,
  uso: 'recogida' | 'entrega' = 'recogida',
): boolean | null {
  if (!huella) return null;
  return huellaCodigo(operacionId, codigo, uso) === huella;
}

/** Intentos del código sin conexión, por viaje (el mismo tope que el servidor). */
export const INTENTOS_CODIGO_SIN_SENAL = 5;

export const TEXTOS_SIN_SENAL = {
  es: {
    llegue: 'Sin conexión: guardamos tu llegada y la enviamos apenas vuelva la señal.',
    iniciar: 'Sin conexión: guardamos el inicio del viaje y lo enviamos apenas vuelva la señal.',
    terminar: 'Sin conexión: guardamos el final del viaje y lo enviamos apenas vuelva la señal.',
    noSePresento: 'Sin conexión: guardamos tu reporte y lo enviamos apenas vuelva la señal.',
    paradaLlegue:
      'Sin conexión: guardamos tu llegada a la parada y la enviamos apenas vuelva la señal.',
    parada: 'Sin conexión: guardamos lo de la parada y lo enviamos apenas vuelva la señal.',
    paradaLejos: 'Todavía no estás en la parada. Acércate y vuelve a intentarlo.',
    franja:
      'Sin conexión. Sigue con tu viaje: lo guardamos en tu teléfono y se envía solo al volver la señal.',
    enviando: 'Volvió la señal. Enviando lo que guardamos…',
    enviado: 'Listo: enviamos lo que guardamos sin conexión.',
    codigoMal:
      'El código no coincide. Tu pasajero lo tiene en su app, en la pantalla del viaje: pídele que te lo lea de ahí.',
    codigoEntregaMal: 'El PIN no coincide. Pídeselo a quien recibe.',
    codigoTope:
      'Demasiados intentos con el código. Cuando tengas señal, llama a soporte desde la app.',
    cobroAlVolver: 'El monto se confirma cuando vuelva la señal.',
    porConfirmar: 'Por confirmar',
    yaCobraste: 'Ya cobraste este viaje antes de salir. No cobres otra vez.',
    cobraEsto:
      'Cobra este monto. Es el precio que aceptaste. Si hubo espera u otro cargo, el total se confirma cuando vuelva la señal.',
    cobraSoloParte:
      'El cliente usó su saldo o un regalo. Cobra solo esta parte. El resto se confirma cuando vuelva la señal.',
    noCobresTodavia:
      'El cliente usó su saldo o un regalo. No cobres en mano por ahora. El pago se confirma cuando vuelva la señal.',
    buscaSenal:
      'El cliente usó su saldo o un regalo y todavía no sabemos cuánto le toca pagar en mano. Busca señal antes de cobrar.',
    parteDivoox: 'Parte de Divoox: {monto} · por confirmar',
    parteDivooxAyuda: 'La verás en Ganancias cuando se confirme.',
    sinSenalAhora: 'Sin conexión en este momento. Lo intentamos otra vez apenas vuelva la señal.',
    fotoAntes: 'Toma la foto del paquete antes de salir. La guardamos en tu teléfono.',
    fotoGuardada:
      'Sin conexión: guardamos la foto del paquete y la enviamos apenas vuelva la señal.',
    guardadoTitulo: 'Guardado en tu teléfono',
    guardadoTexto: 'Lo enviamos apenas vuelva la señal. No tienes que volver ni hacer nada más.',
    devuelto: 'Un paso guardado no entró',
    deOtroViaje: 'Es de un viaje anterior, no del que llevas ahora.',
    entendido: 'Entendido',
  },
  en: {
    llegue: 'No connection: we saved your arrival and will send it as soon as the signal is back.',
    iniciar:
      'No connection: we saved the trip start and will send it as soon as the signal is back.',
    terminar:
      'No connection: we saved the trip end and will send it as soon as the signal is back.',
    noSePresento:
      'No connection: we saved your report and will send it as soon as the signal is back.',
    paradaLlegue:
      'No connection: we saved your arrival at the stop and will send it as soon as the signal is back.',
    parada:
      'No connection: we saved your stop update and will send it as soon as the signal is back.',
    paradaLejos: 'You’re not at the stop yet. Get closer and try again.',
    franja:
      'No connection. Keep going: your trip is saved on your phone and sent automatically when the signal is back.',
    enviando: 'Signal is back. Sending what we saved…',
    enviado: 'Done: we sent what was saved while you were offline.',
    codigoMal: 'The code doesn’t match. Ask your rider for it again.',
    codigoEntregaMal: 'The PIN doesn’t match. Ask the recipient for it.',
    codigoTope: 'Too many attempts with the code. When you have signal, call support from the app.',
    cobroAlVolver: 'The amount is confirmed when the signal is back.',
    porConfirmar: 'To be confirmed',
    yaCobraste: 'You already collected for this trip before leaving. Don’t collect again.',
    cobraEsto:
      'Collect this amount. It’s the price you accepted. If there was waiting time or another charge, the total is confirmed when the signal is back.',
    cobraSoloParte:
      'The customer used their balance or a gift. Collect only this part. The rest is confirmed when the signal is back.',
    noCobresTodavia:
      'The customer used their balance or a gift. Don’t collect in person for now. The payment is confirmed when the signal is back.',
    buscaSenal:
      'The customer used their balance or a gift and we don’t know yet how much they pay in person. Find a signal before collecting.',
    parteDivoox: 'Divoox’s part: {monto} · to be confirmed',
    parteDivooxAyuda: 'You’ll see it in Earnings once it’s confirmed.',
    sinSenalAhora: 'No connection right now. We’ll try again as soon as the signal is back.',
    fotoAntes: 'Take the package photo before leaving. We’ll keep it on your phone.',
    fotoGuardada:
      'No connection: we saved the package photo and will send it as soon as the signal is back.',
    guardadoTitulo: 'Saved on your phone',
    guardadoTexto:
      'We’ll send it as soon as the signal is back. You don’t need to go back or do anything else.',
    devuelto: 'A saved step didn’t go through',
    deOtroViaje: 'It’s about an earlier trip, not the one you’re on now.',
    entendido: 'Got it',
  },
} as const;

/** Los textos sin conexión en el idioma de la app. */
export const textosSinSenal = (idioma: string) =>
  idioma === 'en' ? TEXTOS_SIN_SENAL.en : TEXTOS_SIN_SENAL.es;

/** El texto «guardamos tu …» de cada paso. */
export function textoPasoGuardado(paso: PasoGuardable, idioma: 'es' | 'en'): string {
  const t = textosSinSenal(idioma);
  const parada = pasoDeParada(paso);
  if (parada) return parada.accion === 'llegue' ? t.paradaLlegue : t.parada;
  if (paso === 'llegue') return t.llegue;
  if (paso === 'iniciar') return t.iniciar;
  if (paso === 'terminar') return t.terminar;
  return t.noSePresento;
}

// ── El envío de la fila cuando vuelve la señal ──────────────────────────────────────────────────

export type ResultadoFilaSinSenal = {
  /** Lo que sigue guardado (no hubo señal, o el servidor no respondió). */
  fila: PasoGuardado[];
  enviados: number;
  /**
   * Los pasos que el servidor no aceptó (uno por viaje como mucho): se le dicen TODOS al conductor, con
   * las palabras del servidor (C-RECHAZO-NO-SE-PIERDE).
   */
  devueltos: PasoDevuelto[];
};
export type PasoDevuelto = {
  paso: PasoGuardable;
  operacionId: string;
  mensaje: string;
  cuenta?: string;
};

/**
 * ¿Se guarda y se reintenta (true) o el servidor ya decidió (false)? Sin conexión, la sesión por
 * renovar o el servidor caído se esperan; una respuesta clara del servidor (409, 404, 429) no.
 */
export function seReintenta(x: unknown): boolean {
  const estado = (x as { estado?: unknown } | null)?.estado;
  if (typeof estado !== 'number') return true;
  return estado === 0 || estado === 401 || estado === 408 || estado >= 500;
}

/**
 * Manda la fila en orden, viaje por viaje. Un viaje se detiene en su primer paso que no sale por falta
 * de señal (nada se pierde ni se desordena), pero nunca detiene a otro: primero va el viaje del último
 * paso guardado, que es el de ahora, y después lo que quedó de los anteriores. Si el servidor devuelve
 * un paso, ese y los siguientes del MISMO viaje se sueltan: la pantalla vuelve a lo que diga el
 * servidor y muestra su mensaje.
 */
export async function enviarPasosGuardados(
  fila: readonly PasoGuardado[],
  mandar: (p: PasoGuardado) => Promise<void>,
): Promise<ResultadoFilaSinSenal> {
  let enviados = 0;
  const devueltos: PasoDevuelto[] = [];
  const quedan = new Set<PasoGuardado>();
  const viajes = [...new Set([...fila].reverse().map((p) => p.operacionId))];
  for (const viaje of viajes) {
    const suyos = fila.filter((p) => p.operacionId === viaje);
    for (const [i, p] of suyos.entries()) {
      try {
        await mandar(p);
        enviados++;
      } catch (x) {
        if (seReintenta(x)) suyos.slice(i).forEach((q) => quedan.add(q));
        else
          devueltos.push({
            paso: p.paso,
            operacionId: p.operacionId,
            mensaje: x instanceof Error ? x.message : String(x),
          });
        break;
      }
    }
  }
  return { fila: fila.filter((p) => quedan.has(p)), enviados, devueltos };
}

/**
 * C-RED-NO-SE-CUELGA (22 dic 2026): con la app detrás, Android detiene los relojes de JavaScript y la
 * fila de pasos solo salía al volver a abrir la app. La tarea de ubicación de fondo la intenta mandar
 * con cada lectura, como mucho cada 15 segundos (nunca en cada lectura: no gasta datos ni batería).
 */
export const ESPERA_FILA_DESDE_FONDO_MS = 15_000;
export const tocaVaciarFilaDesdeFondo = (ultimoMs: number | null, ahoraMs: number) =>
  ultimoMs == null || ahoraMs - ultimoMs >= ESPERA_FILA_DESDE_FONDO_MS;
