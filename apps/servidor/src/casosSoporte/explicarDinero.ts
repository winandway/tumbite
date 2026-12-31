/**
 * C-CASOS-SOPORTE-SOLO, ampliado el 31 dic 2026 — todos los países. A la pregunta «¿Puede la IA explicar sola
 * las cuentas de dinero, sin mover nunca un centavo?», Richard contestó: «Sí, solo explicar».
 * Una lista de palabras prohibidas no separa explicar de decidir (el revisor pasó 127 de 175 frases). Va al revés:
 * - ENTRA solo una pregunta de «por qué», hecha entera con palabras conocidas. Cualquier otra espera al equipo.
 * - SALE solo lo que escribe este código con los movimientos de la cuenta. El modelo dice cuáles, y nada más:
 *   su texto no se manda, así que no puede prometer, dar la razón ni poner una cifra.
 */
export const TEMA_EXPLICA = 'explica_dinero';

/** Lo que las lecturas dicen cuando la cuenta no se puede explicar sola. Una sola de estas la detiene. */
export const NO_SE_PUDO_LEER = 'No se pudo leer ahora: no digas que no hay nada.';
export const EN_REVISION = 'Su cobro lo está revisando el equipo.';
export const NO_CUADRA =
  'Los movimientos de este viaje no cuadran: lo tiene que mirar el equipo, no lo expliques.';

/** Lo que un pasajero debía de otro viaje y se le descontó al conductor: el equipo ha tenido que devolverlo. */
export const CARGO_DE_OTRO = 'Este cargo lo mira el equipo caso por caso.';
/** Un movimiento que las lecturas no conocen: nunca se le inventa un nombre. */
export const SIN_NOMBRE = 'Un movimiento que tiene que mirar el equipo';
const LA_DETIENE = [NO_SE_PUDO_LEER, EN_REVISION, NO_CUADRA, CARGO_DE_OTRO, SIN_NOMBRE];

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Con qué puede empezar la pregunta. */
const PREGUNTA =
  /^(y )?(por que|a que se deb(e|io)|de donde (sale|salio|salieron|viene)|que (es|significa)) /;
/** Lo que acompaña a la pregunta sin decir nada: saludos, la orden de abrir el caso y la firma del teléfono. */
const SALUDO =
  /^(hola|buen(os|as)( (dias|tardes|noches))?|saludos|(muchas )?gracias|por favor|(hola )?equipo|una (duda|pregunta|consulta)|abre un caso|enviado desde mi \w+)$/;
/** Las únicas palabras de la pregunta, además del nombre de la cuenta y de los números. */
const PALABRAS = new Set(
  (
    'por que a se de donde sale salio salieron viene es significa y o el la los las un una su sus mi le lo este esta ese esa ' +
    'eso esto en con del al para saldo billetera ganancias comision descuento descontaron desconto descontado cobraron cobro ' +
    'cargo cargaron abono compensacion cancelacion regalo bienvenida movimiento monto bajo subio cambio tiene quedo aparece ' +
    'negativo viaje viajes carrera conductor conductora moto carro app divoox usd dolares bs bolivares centavos ayer hoy ' +
    'anoche dia fecha lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio ' +
    'agosto septiembre octubre noviembre diciembre duda pregunta consulta sobre'
  ).split(' '),
);
const palabras = (t: string) => t.match(/[\p{L}\p{N}]+/gu) ?? [];

/** ¿Pregunta por qué, y nada más? Un reclamo, un pedido o una palabra que no conocemos dicen que no. */
export function soloPreguntaPorQue(mensajes: string, nombre: string): boolean {
  const suyas = new Set(palabras(plano(nombre)));
  const frases = plano(mensajes)
    .split(/[^\p{L}\p{N}\s.,]+|[.,](?!\d)|\n/u)
    .map((f) => f.trim())
    .filter(Boolean);
  const preguntas = frases.filter((f) => !SALUDO.test(f) && !/^\d+$/.test(f));
  return (
    preguntas.length > 0 &&
    preguntas.every(
      (f) =>
        PREGUNTA.test(f) &&
        palabras(f.replace(PREGUNTA, '')).every(
          (w) => PALABRAS.has(w) || suyas.has(w) || /^\d+$/.test(w),
        ),
    )
  );
}

/**
 * Los movimientos que se pueden contar tal cual: su número y su frase. La llena SOLO `billetera`. Nunca se sacan
 * del texto de la cuenta: ahí hay datos que escribe el conductor (el modelo de su teléfono) y con un salto de
 * línea colaban un movimiento falso (visto por el revisor, 31 dic 2026). En los datos cada uno lleva `[mov 3]`.
 */
export type Movimientos = Map<string, string>;
export type CuentaLeida = { nombre: string; texto: string; movimientos: Movimientos };
export const sinMarcas = (t: string) => t.replace(/\s*\[mov \d+\]/g, '');
const MAXIMO = 4;

/** Lo que se le manda: los movimientos que señaló el modelo, con las palabras del código. Vacío: no se puede. */
export function explicacion({ nombre, movimientos }: CuentaLeida, elegidos: string) {
  const pedidos = [...new Set(elegidos.match(/\d+/g) ?? [])];
  if (!pedidos.length || pedidos.length > MAXIMO || pedidos.some((n) => !movimientos.has(n)))
    return null;
  const lineas = [...movimientos].filter(([n]) => pedidos.includes(n)).map(([, linea]) => linea);
  return {
    // Entre comillas: el nombre lo escribió esa persona, no nosotros.
    entendimos: `Nos preguntas por la cuenta de «${nombre.replace(/[«»\s]+/g, ' ').trim()}».`,
    // En el orden de su cuenta, no en el que los dijo el modelo.
    hicimos: [
      'Esto es lo que se ve en sus movimientos:',
      ...lineas.map((l) => `• ${l}`),
      ...(lineas.some((l) => l.includes('le tocó a Divoox'))
        ? ['Lo que le toca a Divoox por cada viaje sale de su saldo para trabajar.']
        : []),
    ].join('\n'),
  };
}

export type ParaExplicar = {
  tema: string;
  fuente: string;
  /** Recarga y retiro son casos de un pago concreto: siempre los mira el equipo. */
  tipo: string;
  /** El resumen del caso, que puede venir cortado o escrito por otro. */
  resumen: string;
  /** Todo lo que escribió la gerencia, sin nada más. */
  mensajes: string;
  /** Una captura puede ser un pago o un reclamo: la mira el equipo. */
  capturas: boolean;
  /** Lo que se leyó de UNA cuenta, y nada más. */
  cuenta: CuentaLeida | undefined;
  /** Lo que se va a mandar, escrito por `explicacion`. */
  sale: ReturnType<typeof explicacion>;
};

/** Por qué esa respuesta de dinero NO puede salir sola. Vacío: explica y nada más. */
export function motivosDeDinero(d: ParaExplicar): string[] {
  if (
    d.tema !== TEMA_EXPLICA ||
    d.fuente !== 'cuenta' ||
    !d.cuenta ||
    d.capturas ||
    d.tipo === 'recarga' ||
    d.tipo === 'retiro'
  )
    return ['dinero'];
  const { nombre, texto } = d.cuenta;
  const resumen = plano(d.resumen).replace(/…$/, '').trim();
  const pregunta =
    soloPreguntaPorQue(d.mensajes, nombre) &&
    (plano(d.mensajes).includes(resumen) || palabras(resumen).every((w) => PALABRAS.has(w)));
  return [
    ...(pregunta ? [] : ['reclamo_dinero']),
    ...(LA_DETIENE.some((x) => texto.includes(x)) ? ['no_cuadra'] : []),
    ...(d.sale ? [] : ['cifra']),
  ];
}
