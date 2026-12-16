/**
 * C-DRIVER-LIVIANO (16 dic 2026, emergencia por base saturada, orden de Gerencia) — todos los países.
 * Lo que el Driver pregunta cada pocos segundos y no cambia en segundos (los vehículos de cada
 * servicio y el «sí» de si la zona tiene restaurantes) sale de una memoria
 * de 60 segundos dentro del servidor, en vez de leerse en la base en cada petición de cada conductor. Lo personal (conectado, habilitaciones,
 * preferencias, saldo, pedidos, ofertas) se sigue leyendo siempre: nada de dinero ni de despacho sale
 * de aquí.
 *
 * La memoria es por aislado (cada copia del servidor tiene la suya) y nunca dura más de `ms`. En las
 * pruebas está apagada (cada prueba arma su base y cambia el catálogo a mitad), salvo la que la prueba.
 */
type Guardado = { hasta: number; valor: Promise<unknown> };
const memoria = new Map<string, Guardado>();
const TOPE_CLAVES = 2_000;

const enPruebas = () =>
  typeof process !== 'undefined' &&
  Boolean((process as { env?: Record<string, string> }).env?.VITEST);
let forzada: boolean | null = null;

/** Solo para las pruebas de la memoria: encenderla (true), apagarla (false) o volver a lo normal (null). */
export function forzarMemoriaCorta(v: boolean | null) {
  forzada = v;
  memoria.clear();
}

export const MS_MEMORIA_CORTA = 60_000;

export async function recordar<T>(
  clave: string,
  leer: () => Promise<T>,
  ms = MS_MEMORIA_CORTA,
  /** Solo se guarda la respuesta que cumple esto (p. ej. el «sí»: un «no» se vuelve a leer siempre). */
  guardarSi: (v: T) => boolean = () => true,
): Promise<T> {
  if (!(forzada ?? !enPruebas())) return leer();
  const ahora = Date.now();
  const g = memoria.get(clave);
  if (g && g.hasta > ahora) return g.valor as Promise<T>;
  if (memoria.size >= TOPE_CLAVES) memoria.clear();
  const valor = leer();
  memoria.set(clave, { hasta: ahora + ms, valor });
  // Una lectura que falla no se guarda: la siguiente petición vuelve a intentar.
  valor.then(
    (v) => {
      if (!guardarSi(v) && memoria.get(clave)?.valor === valor) memoria.delete(clave);
    },
    () => {
      if (memoria.get(clave)?.valor === valor) memoria.delete(clave);
    },
  );
  return valor;
}

/**
 * C-DRIVER-MEMORIA-POR-CONDUCTOR (16 dic 2026, emergencia por base saturada, orden de Gerencia): la
 * clave de lo que es de UN conductor. Lleva su id para poder olvidarlo cuando él escribe algo.
 */
export const claveDeConductor = (conductorId: string, que: string) => `u:${conductorId}|${que}`;

/** Olvida todo lo guardado de ese conductor (cualquier escritura suya: conectar, aceptar, cambiar). */
export function olvidarConductor(conductorId: string) {
  const prefijo = `u:${conductorId}|`;
  for (const k of memoria.keys()) if (k.startsWith(prefijo)) memoria.delete(k);
}

/** Cuánto dura lo de un conductor: el sondeo del Driver es cada 5 s, así pregunta 1 de cada 6. */
export const MS_MEMORIA_CONDUCTOR = 30_000;
