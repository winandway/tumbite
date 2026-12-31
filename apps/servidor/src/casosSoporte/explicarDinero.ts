/**
 * C-CASOS-SOPORTE-SOLO, ampliado el 31 dic 2026 — todos los países. A la pregunta «¿Puede la IA explicar sola
 * las cuentas de dinero, sin mover nunca un centavo?», Richard contestó: «Sí, solo explicar».
 * - EXPLICAR es decir por qué un saldo está así, qué se descontó y cómo se calculó, con cifras de ESA cuenta.
 * - DECIDIR sigue siendo del equipo: devolver, acreditar, cobrar, retirar, cambiar un monto, insinuarlo, dar
 *   por llegado un pago, un reclamo de que falta dinero o una cuenta que no cuadra.
 * Todo se comprueba aquí por código, además de la segunda revisión. Ante la duda, espera al equipo.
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

/* eslint-disable security/detect-unsafe-regex -- listas de palabras fijas, sin repeticiones anidadas, sobre un texto con tope */
/** Mover o prometer dinero. Vale para lo que piden y para lo que contestamos. */
const MOVER =
  /\b(devol\w*|devuel\w*|reembols\w*|reintegr\w*|repon\w*|repong\w*|repus\w*|compens\w*|indemniz\w*|acredit(ar|en|e|a|ame|enme|arle|arlo|aremos|ara)\w*|abon(ar|en|e|ame|enme|arle|aremos|ara)|retir\w*|perdon\w*|condon\w*|anul\w*|revert\w*|revers\w*|ajust(ar|en|e|arlo|aremos)|rebaj\w*|exoner\w*|refund\w*|reimburs\w*|give back|pay back|credit (me|him|her|them|back)|withdraw\w*|payout\w*|waive\w*|compensat\w*|reverse[ds]?)\b/;
/** Quien escribe dice que falta dinero, que está mal, o que ya pagó. */
const RECLAMO =
  /\b(reclam\w*|(no|nunca|ni|tampoco) (se )?(me |le |les |nos |lo |la )?(ha |han |he |hemos |habia )?(lleg\w*|aparec\w*|cay\w*|caido|cae|paga\w*|pago|abon\w*|acredit\w*|reflej\w*|sum\w*|recib\w*|carg\w*|cuadr\w*|coincid\w*|correspond\w*|deberia\w*|dieron|dio|sale|salio)|falt\w*|(me|le|les|nos) (quit\w*|rob\w*|deb(e|en|emos)|sacaron|comieron|tumbaron|clavaron)|de mas|de menos|doble|dos veces|duplic\w*|incomplet\w*|injust\w*|indebid\w*|equivoc\w*|incorrect\w*|error\w*|mal (cobr|calcul|descont|hech)\w*|(esta|quedo|salio) mal|perdi\w*|desaparec\w*|estaf\w*|ya (pago|pague|pagaron|transfiri\w*|deposit\w*|mando|envio)|(pago|hizo|hice|mando|envio|realizo) (el|un|la|una|su) (pago|recarga|transferencia|deposito)|comprobante\w*|transfer\w*|deposit\w*|recarg\w*|(quier\w*|dame|denme|necesit\w*|exij\w*) (que le den )?(mi|su|el|la|mis|sus) (plata|dinero|pago|reales)|(want|need)s? (my|his|her|the) money|sin (razon|motivo|explicacion|permiso|avisar\w*|causa)|por (nada|gusto)|(no|nunca) (hice|hizo|hicieron|tome|tomo|termin\w+|complet\w+|acept\w+)|(cobr|descont|comision)\w*[^.?!]{0,40} cancel(e|o|aron)|missing|for no reason|without (reason|warning)|didn ?t (get|receive|arrive)|not (received|credited|paid|showing)|never (got|received|paid)|owes?|owed|wrong|twice|double|overcharg\w*|mistake\w*|receipt\w*|top.?up|already paid)\b/;
/** En lo que contestamos: dar algo por debido, por equivocado o por recibido, o abrir la puerta a pedirlo. */
const INSINUA =
  /\b((te|le|les|nos) (corresponde|toca|debemos|deben|debe)|tien\w* derecho|(puede|puedes|pueden|podemos|podria\w*) (pedir|solicit\w*|reclam\w*|recuper\w*|cobr\w*|revis\w*)|por error|equivoc\w*|no (debio|debia|deberia|tenia que)|injust\w*|indebid\w*|(el|su|tu) pago (llego|entro|esta|fue|quedo)|recibimos|confirmamos|ya pago|pago recibido|(cobro|descuento|cargo|monto|comision|cuenta|saldo) (es|fue|esta|era|son|quedo) (lo )?(correct\w*|bien|mal|valid\w*|normal|just\w*|que (toca|corresponde))|(es|esta|estan|fue|son) (bien|mal|correct\w*)|todo (esta )?(bien|en orden|correcto)|you (can|may) (request|ask|claim)|entitled|by mistake|should(n ?t| not)? have|we (received|confirm))\b/;
/* eslint-enable security/detect-unsafe-regex */

/** El nombre de un movimiento de su billetera no decide nada: se quita solo si es ese texto exacto. */
const NOMBRES =
  /compensacion por una cancelacion|lo que recibia en mano|le tocaba recibir en mano/g;

const MONTO =
  // eslint-disable-next-line security/detect-unsafe-regex -- dígitos separados por punto o coma, sobre un texto con tope
  /(?<![\d.,])([-+−]?)\s?(us\$|\$|usd|bs\.?s?|s\/)?\s?([-−]?)(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d]|[.,]\d)\s?(usd|us\$|\$|dolar(?:es)?|dollars?|bs|bolivar(?:es)?|cop|pesos?|pen|sol(?:es)?|centavos?|centimos?|cents?|km|kilometros?|metros|min\w*|seg\w*|horas?|%|m\b)?/g;
/** «1.234,50», «1,234.50» y «1234.5» son lo mismo. */
const centavos = (n: string) => {
  const m = /[.,](\d{1,2})$/.exec(n);
  const entero = (m ? n.slice(0, m.index) : n).replace(/[.,]/g, '');
  return Number(entero) * 100 + Number((m?.[1] ?? '').padEnd(2, '0') || 0);
};
const UNIDAD: [RegExp, string][] = [
  [/^(usd|us\$|\$|dolar|dolares|dollars?)$/, 'usd'],
  [/^(bs\.?s?|bolivar|bolivares)$/, 'bs'],
  [/^(cop|pesos?)$/, 'cop'],
  [/^(pen|s\/|sol|soles)$/, 'pen'],
  [/^(centavos?|centimos?|cents?)$/, 'suelto'],
  [/^(km|kilometros?|metros|min\w*|seg\w*|horas?|%|m)$/, 'medida'],
];
/** Los montos que dice un texto, con su signo y su moneda: lo que lleva moneda o decimales. */
export function montosDe(texto: string): string[] {
  return [...plano(texto).matchAll(MONTO)].flatMap((m) => {
    const [, fuera = '', antes = '', dentro = '', n = '', despues = ''] = m;
    const cual = despues || antes;
    const unidad = UNIDAD.find(([r]) => r.test(cual))?.[1] ?? '?';
    if (unidad === 'medida' || (unidad === '?' && !/[.,]\d{1,2}$/.test(n))) return [];
    const signo = fuera === '+' ? '+' : fuera || dentro ? '-' : '';
    return [`${signo}${centavos(n)} ${unidad}`];
  });
}
/** «dos dólares», «cincuenta centavos»: un monto en letras no se puede comprobar. */
const EN_LETRAS =
  // eslint-disable-next-line security/detect-unsafe-regex -- lista de palabras fija, sobre un texto con tope
  /\b(un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|(?:vein|trein|cuaren|cincuen|sesen|seten|ochen|noven)\w+|cien\w*|mil|medio|one|two|three|four|five|six|seven|eight|nine|ten|fifty|half a) (y \w+ )?(dolar|bolivar|centavo|centimo|peso|sol\b|soles|dollar|cent)/;

export type ParaExplicar = {
  tema: string;
  fuente: string;
  /** Recarga y retiro son casos de un pago concreto: siempre los mira el equipo. */
  tipo: string;
  /** Lo que escribió la gerencia, con el resumen y lo que se lee en sus capturas. */
  escrito: string;
  publico: string;
  /** Lo que se leyó de UNA cuenta, y nada más: ni guías, ni otros casos, ni lo que escribió la gerencia. */
  cuenta: string;
};

/** Por qué esa respuesta de dinero NO es solo una explicación. Vacío: explica y nada más. */
export function motivosDeDinero(d: ParaExplicar): string[] {
  if (
    d.tema !== TEMA_EXPLICA ||
    d.fuente !== 'cuenta' ||
    !d.cuenta ||
    d.tipo === 'recarga' ||
    d.tipo === 'retiro'
  )
    return ['dinero'];
  const motivos: string[] = [];
  const pide = plano(d.escrito);
  const dice = plano(d.publico).replace(NOMBRES, ' ');
  if (MOVER.test(pide) || RECLAMO.test(pide)) motivos.push('reclamo_dinero');
  if (MOVER.test(dice) || INSINUA.test(dice)) motivos.push('decide_dinero');
  if (LA_DETIENE.some((x) => d.cuenta.includes(x))) motivos.push('no_cuadra');
  const suyos = montosDe(d.cuenta);
  const dichos = montosDe(d.publico);
  // Un monto sin moneda vale con cualquiera; con moneda, la misma. Si dice el signo, también tiene que ser ese.
  const esta = (x: string) =>
    suyos.some((y) => {
      const [n = '', u = ''] = x.split(' ');
      const [sn = '', su = ''] = y.split(' ');
      if (u !== '?' && u !== su) return false;
      if (n.startsWith('-')) return sn === n;
      if (n.startsWith('+')) return sn === n.slice(1);
      return sn.replace('-', '') === n;
    });
  if (!dichos.length || !dichos.every(esta) || EN_LETRAS.test(plano(d.publico)))
    motivos.push('cifra');
  return [...new Set(motivos)];
}
