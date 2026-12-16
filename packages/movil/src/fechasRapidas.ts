/**
 * C-SIN-FORMATEADOR-POR-SEGUNDO (15 dic 2026) — todos los países · las tres apps.
 *
 * En Android, Hermes arma cada `Intl.DateTimeFormat` en Java (con ICU): crear uno cuesta mucho. REA
 * en ejecución vio a Driver conectado gastar 35-100 % de CPU con la pila en
 * `hermes.intl.DateTimeFormat.<init>`, y a los 40 s en el fondo Android lo dio por colgado («no
 * responde») y mató el rastreo. Lo creaban piezas de fecha en cada redibujo (validar una zona, sacar
 * la hora de una ciudad, `toLocaleDateString`…), y cualquier pieza nueva podía volver a hacerlo.
 *
 * Arreglo de raíz, en un solo lugar: el formateador se guarda por (idioma, opciones) y se reutiliza.
 * `new Intl.DateTimeFormat(…)` y `fecha.toLocaleDateString/TimeString/String(…)` dan lo mismo que
 * antes (mismas reglas de opciones por defecto), pero sin crear uno nuevo cada vez.
 */

type Opciones = Intl.DateTimeFormatOptions;
type Idiomas = string | string[] | undefined;

const TOPE = 300;
const guardados = new Map<string, Intl.DateTimeFormat>();
const Original = Intl.DateTimeFormat;

/** La llave del formateador: idioma y opciones tal cual (los mismos datos dan el mismo resultado). */
function llave(idiomas: Idiomas, opciones: Opciones | undefined): string | null {
  try {
    return JSON.stringify([idiomas ?? null, opciones ?? null]);
  } catch {
    return null;
  }
}

export function formateadorGuardado(idiomas?: Idiomas, opciones?: Opciones): Intl.DateTimeFormat {
  const k = llave(idiomas, opciones);
  if (k === null) return new Original(idiomas, opciones);
  const ya = guardados.get(k);
  if (ya) return ya;
  // Un valor malo (zona que no existe) lanza aquí igual que antes, y no se guarda.
  const nuevo = new Original(idiomas, opciones);
  if (guardados.size >= TOPE) guardados.delete(guardados.keys().next().value as string);
  guardados.set(k, nuevo);
  return nuevo;
}

/** Cuántos formateadores hay guardados (para las pruebas). */
export function formateadoresGuardados(): number {
  return guardados.size;
}

const CAMPOS_FECHA = ['weekday', 'year', 'month', 'day'] as const;
const CAMPOS_HORA = ['dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits'] as const;

/** Las opciones por defecto de `toLocale…String` (ToDateTimeOptions de la especificación). */
function conDefectos(
  opciones: Opciones | undefined,
  pide: 'date' | 'time' | 'any',
  pone: 'date' | 'time' | 'all',
): Opciones {
  const o: Opciones = { ...(opciones ?? {}) };
  const tiene = (campos: readonly string[]) =>
    campos.some((c) => new Map(Object.entries(o)).get(c) !== undefined);
  // Como el estándar: solo fecha con estilo de hora (o al revés) es un error.
  if (pide === 'date' && o.timeStyle !== undefined)
    throw new TypeError('timeStyle no va con toLocaleDateString');
  if (pide === 'time' && o.dateStyle !== undefined)
    throw new TypeError('dateStyle no va con toLocaleTimeString');
  let faltan = true;
  if ((pide === 'date' || pide === 'any') && tiene(CAMPOS_FECHA)) faltan = false;
  if ((pide === 'time' || pide === 'any') && tiene(CAMPOS_HORA)) faltan = false;
  if (o.dateStyle !== undefined || o.timeStyle !== undefined) faltan = false;
  if (faltan && (pone === 'date' || pone === 'all')) {
    o.year = 'numeric';
    o.month = 'numeric';
    o.day = 'numeric';
  }
  if (faltan && (pone === 'time' || pone === 'all')) {
    o.hour = 'numeric';
    o.minute = 'numeric';
    o.second = 'numeric';
  }
  return o;
}

let puesto = false;

/** Se instala una vez, al cargar @tumbite/movil. */
export function instalarFechasRapidas(): void {
  if (puesto) return;
  puesto = true;
  function DateTimeFormat(this: unknown, idiomas?: Idiomas, opciones?: Opciones) {
    return formateadorGuardado(idiomas, opciones);
  }
  DateTimeFormat.prototype = Original.prototype;
  Object.defineProperty(DateTimeFormat, 'supportedLocalesOf', {
    value: Original.supportedLocalesOf.bind(Original),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(Intl, 'DateTimeFormat', {
    value: DateTimeFormat,
    configurable: true,
    writable: true,
  });

  const proto = Date.prototype;
  const usar = (pide: 'date' | 'time' | 'any', pone: 'date' | 'time' | 'all') =>
    function (this: Date, idiomas?: Idiomas, opciones?: Opciones): string {
      if (Number.isNaN(this.getTime())) return 'Invalid Date';
      return formateadorGuardado(idiomas, conDefectos(opciones, pide, pone)).format(this);
    };
  for (const [nombre, f] of [
    ['toLocaleDateString', usar('date', 'date')],
    ['toLocaleTimeString', usar('time', 'time')],
    ['toLocaleString', usar('any', 'all')],
  ] as const)
    Object.defineProperty(proto, nombre, { value: f, configurable: true, writable: true });
}

instalarFechasRapidas();
