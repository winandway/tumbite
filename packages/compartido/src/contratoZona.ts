import { PORCENTAJES_GERENTE_FABRICA } from './gerenteZona';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Los contratos de
 * zona que el Gerente de Zona firma en línea. Aquí vive la plantilla (una sola pieza que comparten el
 * servidor, que guarda y firma el texto, y el panel, que lo muestra antes de crearlo).
 *
 * - El texto sale SOLO de la plantilla y de sus datos editables (persona, ciudad, montos y cantidades).
 *   Los valores de cada contrato van en sus datos, nunca fijos en el código.
 * - El texto final lleva marcas sencillas: «# » es el título y «## » el título de una cláusula. Lo que
 *   se firma es ese texto exacto: el servidor guarda su huella sha256.
 * - Modelo: MODELO-GERENTE-DE-ZONA (un Gerente de Zona por zona, acuerdo de fundador sin vencimiento).
 */

export const PLANTILLAS_CONTRATO = ['gerente-zona'] as const;
export type PlantillaContrato = (typeof PLANTILLAS_CONTRATO)[number];

export const ESTADOS_CONTRATO = [
  'enviado',
  'visto',
  'firmado',
  'contrafirmado',
  'alterado',
] as const;
export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];

/** Mientras el contrato esté en uno de estos estados se puede editar o borrar. */
export const ESTADOS_EDITABLES: readonly EstadoContrato[] = ['enviado', 'visto'];

export type DatosContratoZona = {
  /** Idioma en que se firma el texto. */
  idioma: 'es' | 'en';
  /** Nombre y apellido del Gerente de Zona, como irá en el contrato. */
  gerenteNombre: string;
  /** Ciudad de la zona. */
  ciudad: string;
  /** Estado o provincia de la ciudad (sin la palabra «estado»). */
  estado: string;
  /** País, en palabras. */
  pais: string;
  /** País en código de dos letras: decide el formato de la cédula y del celular al firmar. */
  paisIso: string;
  /** Moneda de los montos (código de tres letras). */
  moneda: string;
  /** Aporte semanal del Gerente a la campaña de lanzamiento (centavos). */
  aporteSemanal: number;
  /** Total estimado del aporte (centavos). */
  aporteTotal: number;
  /** Regalo de bienvenida en saldo, por persona o vehículo (centavos). */
  regalo: number;
  /** Cuántos clientes registrados reciben el regalo. */
  regaloClientes: number;
  /** Cuántas motos aprobadas reciben el regalo. */
  regaloMotos: number;
  /** Cuántos autos y camionetas aprobados reciben el regalo. */
  regaloAutos: number;
  /** % del saldo vendido que gana el Gerente. */
  pctSaldo: number;
  /** % de lo que Divoox gana con su equipo. */
  pctEquipo: number;
  /** Fecha de emisión (AAAA-MM-DD). */
  fecha: string;
  /** % de comisión de Divoox por carrera (la política del país; 0 = no se pone cifra). */
  pctComision?: number;
  /** La ciudad es grande y extensa: el contrato lo dice al explicar las ganancias. */
  ciudadGrande?: boolean;
  /** Ejemplos ilustrativos de ganancia que van en tabla (vacío = sin ejemplos). */
  ejemplos?: EjemploGanancia[];
  /** C-CONTRATO-TRASPASO: segunda ciudad de la misma zona (vacía = una sola ciudad). */
  ciudad2?: string;
  /** Estado de la segunda ciudad (vacío = el mismo de la primera). */
  estado2?: string;
  /**
   * C-CONTRATO-TRASPASO (orden de Richard, 7 dic): los derechos de operación de la zona son del
   * Gerente de Zona o de su empresa, sin plazo, y puede cederlos, traspasarlos o venderlos.
   */
  derechosTraspasables?: boolean;
};

/** Un ejemplo ilustrativo de ganancia (nunca una promesa): montos en centavos. */
export type EjemploGanancia = {
  nombre: string;
  motos: number;
  /** Recarga diaria de saldo por moto (centavos). */
  recargaMoto: number;
  autos: number;
  /** Recarga diaria de saldo por auto o camioneta (centavos). */
  recargaAuto: number;
  /** Carreras diarias por conductor. */
  carreras: number;
};

/**
 * La comisión de Divoox por carrera con la que nace un contrato: la de las políticas de prepago de
 * conductores (C-PREPAGO-MERCADOS, 10 % en Moto, Carro y Envíos). Se cambia en cada contrato.
 */
export const COMISION_CARRERA_FABRICA = 10;

/** Los datos con los que nace un contrato nuevo en el panel: sin persona ni montos inventados. */
export function datosContratoNuevo(hoy: Date = new Date()): DatosContratoZona {
  return {
    idioma: 'es',
    gerenteNombre: '',
    ciudad: '',
    estado: '',
    pais: '',
    paisIso: 'VE',
    moneda: 'USD',
    aporteSemanal: 0,
    aporteTotal: 0,
    regalo: 0,
    regaloClientes: 0,
    regaloMotos: 0,
    regaloAutos: 0,
    pctSaldo: PORCENTAJES_GERENTE_FABRICA.saldo,
    pctEquipo: PORCENTAJES_GERENTE_FABRICA.equipo,
    fecha: hoy.toISOString().slice(0, 10),
    pctComision: COMISION_CARRERA_FABRICA,
    ciudadGrande: false,
    ejemplos: [],
    ciudad2: '',
    estado2: '',
    derechosTraspasables: false,
  };
}

/** Miles con punto en español y con coma en inglés; decimales solo si los hay. */
function numero(n: number, idioma: 'es' | 'en'): string {
  const [entero = '0', dec] = (Math.round(n * 100) / 100).toFixed(2).split('.');
  const sep = idioma === 'es' ? '.' : ',';
  let miles = '';
  for (let i = 0; i < entero.length; i++) {
    if (i > 0 && (entero.length - i) % 3 === 0) miles += sep;
    miles += entero.charAt(i);
  }
  return dec && dec !== '00' ? `${miles}${idioma === 'es' ? ',' : '.'}${dec}` : miles;
}

/** Un monto en centavos como se escribe en el contrato: «1.000 USD» o «1,000 USD». */
export function montoContrato(centavos: number, moneda: string, idioma: 'es' | 'en'): string {
  return `${numero(centavos / 100, idioma)} ${moneda}`;
}

const MESES = {
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
} as const;

/** «6 de diciembre de 2026» o «December 6, 2026». */
export function fechaContrato(iso: string, idioma: 'es' | 'en'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, a, mes, d] = m;
  const nombre = (idioma === 'es' ? MESES.es : MESES.en).at(Number(mes) - 1) ?? mes;
  return idioma === 'es' ? `${Number(d)} de ${nombre} de ${a}` : `${nombre} ${Number(d)}, ${a}`;
}

/** Un porcentaje sin ceros de sobra: «10», «1,5». */
function pctTexto(x: number, idioma: 'es' | 'en'): string {
  return numero(x, idioma).replace(/([,.]\d)0$/, '$1');
}

const LETRAS = 'ABCDEFGH';

/**
 * C-CONTRATO-TRASPASO: las ciudades y los estados del contrato. Con una segunda ciudad, el alcance,
 * la región de la campaña y la de la marca las nombran a las dos (y a los dos estados si son distintos).
 */
export function lugaresContrato(d: DatosContratoZona) {
  const c1 = d.ciudad.trim();
  const e1 = d.estado.trim();
  const c2 = (d.ciudad2 ?? '').trim();
  const e2 = (d.estado2 ?? '').trim() || e1;
  const dos = c2 !== '';
  const dosEstados = dos && e2.toLowerCase() !== e1.toLowerCase();
  const p = d.pais;
  if (d.idioma === 'en')
    return {
      alcance: !dos
        ? `the entire city of ${c1}, in the state of ${e1}, ${p}`
        : dosEstados
          ? `the entire city of ${c1}, in the state of ${e1}, and the entire city of ${c2}, in the state of ${e2}, ${p}`
          : `all of the cities of ${c1} and ${c2}, in the state of ${e1}, ${p}`,
      region: dosEstados ? `the states of ${e1} and ${e2}` : `the state of ${e1}`,
      regionToda: dosEstados ? `the states of ${e1} and ${e2}` : `the state of ${e1}`,
      ciudades: dos ? `${c1} and ${c2}` : c1,
      c1,
      c2,
      dos,
    };
  return {
    alcance: !dos
      ? `toda la ciudad de ${c1}, estado ${e1}, ${p}`
      : dosEstados
        ? `toda la ciudad de ${c1}, estado ${e1}, y en toda la ciudad de ${c2}, estado ${e2}, ${p}`
        : `todas las ciudades de ${c1} y ${c2}, estado ${e1}, ${p}`,
    region: dosEstados ? `los estados ${e1} y ${e2}` : `el estado ${e1}`,
    regionToda: dosEstados
      ? `todo el territorio de los estados ${e1} y ${e2}`
      : `todo el estado ${e1}`,
    ciudades: dos ? `${c1} y ${c2}` : c1,
    c1,
    c2,
    dos,
  };
}

/** C-CONTRATO-FIRMA (orden de Richard, 6 dic): la cláusula de las ganancias, con ejemplos en tabla. */
function clausulaGanancias(d: DatosContratoZona, numeroClausula: number): string[] {
  const i = d.idioma;
  const es = i === 'es';
  const $ = (c: number) => montoContrato(Math.round(c), d.moneda, i);
  const n = (x: number) => numero(x, i);
  const ps = pctTexto(d.pctSaldo, i);
  const pe = pctTexto(d.pctEquipo, i);
  const com = d.pctComision ?? 0;
  const gerentePorCarrera = (d.pctEquipo * com) / 100;
  const b: string[] = [
    es
      ? `## ${numeroClausula}. Cuánto gana el Gerente de Zona y cómo`
      : `## ${numeroClausula}. How much the Zone Manager earns, and how`,
    es
      ? 'El Gerente de Zona gana de dos formas. Las dos se calculan solas y se liquidan cada semana. Lo que gana es suyo y siempre se le paga.'
      : 'The Zone Manager earns in two ways. Both are calculated automatically and settled every week. What the Zone Manager earns is his or hers and is always paid.',
    es
      ? `a) El ${ps} % de todo el saldo Divoox que se vende en su zona. Los conductores recargan saldo para trabajar, y de cada recarga el ${ps} % es del Gerente de Zona.`
      : `a) ${ps}% of all the Divoox balance sold in the zone. Drivers top up their balance to work, and ${ps}% of every top-up goes to the Zone Manager.`,
    com > 0
      ? es
        ? `b) El ${pe} % de lo que Divoox gana con los conductores de su equipo. Divoox gana una comisión en cada carrera, hoy del ${pctTexto(com, i)} % de su precio: por cada ${$(10000)} en carreras de su equipo, Divoox gana ${$(100 * com)} y el Gerente de Zona ${$(100 * gerentePorCarrera)}.`
        : `b) ${pe}% of what Divoox earns from the drivers on the team. Divoox earns a commission on every ride, currently ${pctTexto(com, i)}% of its price: for every ${$(10000)} in rides by the team, Divoox earns ${$(100 * com)} and the Zone Manager ${$(100 * gerentePorCarrera)}.`
      : es
        ? `b) El ${pe} % de lo que Divoox gana con los conductores de su equipo, es decir, el ${pe} % de la comisión de Divoox en cada carrera de su equipo.`
        : `b) ${pe}% of what Divoox earns from the drivers on the team, that is, ${pe}% of the Divoox commission on every ride by the team.`,
  ];
  if (d.ciudadGrande) {
    const l = lugaresContrato(d);
    b.push(
      es
        ? l.dos
          ? `${l.ciudades} son ciudades grandes y de mucha extensión: los recorridos son más largos y por eso hay más consumo de saldo.`
          : `${l.ciudades} es una ciudad grande y de mucha extensión: los recorridos son más largos y por eso hay más consumo de saldo.`
        : l.dos
          ? `${l.ciudades} are large cities that cover a wide area: trips are longer, so more balance is used.`
          : `${l.ciudades} is a large city that covers a wide area: trips are longer, so more balance is used.`,
    );
  }
  const ejemplos = d.ejemplos ?? [];
  ejemplos.forEach((e, k) => {
    const motos = e.motos * e.recargaMoto;
    const autos = e.autos * e.recargaAuto;
    const total = motos + autos;
    const carreras = (e.motos + e.autos) * e.carreras;
    const ganSaldo = (total * d.pctSaldo) / 100;
    const ganCarrera =
      com > 0
        ? es
          ? `${pctTexto(gerentePorCarrera, i)} % del precio de esas carreras`
          : `${pctTexto(gerentePorCarrera, i)}% of the price of those rides`
        : es
          ? `${pe} % de la comisión de Divoox en esas carreras`
          : `${pe}% of the Divoox commission on those rides`;
    b.push(
      es
        ? `Ejemplo ${LETRAS.charAt(k)}: ${e.nombre}.`
        : `Example ${LETRAS.charAt(k)}: ${e.nombre}.`,
    );
    b.push(
      [
        es
          ? '| Concepto | Al día | Al mes (30 días) |'
          : '| Item | Per day | Per month (30 days) |',
        es
          ? `| ${n(e.motos)} motos que recargan ${$(e.recargaMoto)} al día | ${$(motos)} | ${$(motos * 30)} |`
          : `| ${n(e.motos)} motorcycles topping up ${$(e.recargaMoto)} a day | ${$(motos)} | ${$(motos * 30)} |`,
        es
          ? `| ${n(e.autos)} autos y camionetas que recargan ${$(e.recargaAuto)} al día | ${$(autos)} | ${$(autos * 30)} |`
          : `| ${n(e.autos)} cars and SUVs topping up ${$(e.recargaAuto)} a day | ${$(autos)} | ${$(autos * 30)} |`,
        es
          ? `| Saldo vendido en la zona | ${$(total)} | ${$(total * 30)} |`
          : `| Balance sold in the zone | ${$(total)} | ${$(total * 30)} |`,
        es
          ? `| Ganancia del Gerente de Zona: ${ps} % del saldo | ${$(ganSaldo)} | ${$(ganSaldo * 30)} |`
          : `| Zone Manager earnings: ${ps}% of the balance | ${$(ganSaldo)} | ${$(ganSaldo * 30)} |`,
        es
          ? `| Carreras del equipo (${n(e.carreras)} por conductor al día) | ${n(carreras)} | ${n(carreras * 30)} |`
          : `| Rides by the team (${n(e.carreras)} per driver a day) | ${n(carreras)} | ${n(carreras * 30)} |`,
        es
          ? `| Ganancia del Gerente de Zona: ${pe} % de lo que gana Divoox | ${ganCarrera} | ${ganCarrera} |`
          : `| Zone Manager earnings: ${pe}% of what Divoox earns | ${ganCarrera} | ${ganCarrera} |`,
      ].join('\n'),
    );
  });
  if (ejemplos.length)
    b.push(
      es
        ? 'Estas cifras son ejemplos ilustrativos para explicar cómo se calcula la ganancia. No son una garantía ni una promesa de ingresos: lo que el Gerente de Zona gane depende de lo que de verdad se venda y se recorra en su zona.'
        : 'These figures are illustrative examples that explain how earnings are calculated. They are not a guarantee or a promise of income: what the Zone Manager earns depends on what is actually sold and driven in the zone.',
    );
  return b;
}

/** El texto completo del contrato de Gerente de Zona, listo para mostrar, firmar y guardar. */
export function textoContratoZona(d: DatosContratoZona): string {
  const i = d.idioma;
  const $ = (c: number) => montoContrato(c, d.moneda, i);
  const n = (x: number) => numero(x, i);
  const g = d.gerenteNombre.trim();
  const l = lugaresContrato(d);
  const traspaso = d.derechosTraspasables === true;
  if (i === 'en') {
    const { region } = l;
    return [
      '# ZONE MANAGER AGREEMENT',
      `This agreement is entered into by WINDOCE LLC, a company organized in the United States of America that operates the Divoox platform ("Divoox"), and ${g} and/or the company he or she designates (name and tax ID, RIF, in the signature block), who signs as Zone Manager (the "Zone Manager"). The details of the Zone Manager and of the company are the ones entered when signing.`,
      '## 1. Purpose and scope',
      `Divoox appoints ${g} as the Divoox Zone Manager for ${l.alcance}. The Zone Manager welcomes the drivers, motorcycle and car owners, merchants and customers who join the Divoox team in the zone, organizes the team, runs the local office and handles on site whatever is needed, with a single team code: the Zone Manager's own.`,
      '## 2. Zone Manager contribution to the launch campaign',
      `${
        l.dos
          ? `This agreement works as two agreements in one: one for ${l.c1} and another for ${l.c2}, with the same terms for each city. That is why there is one contribution for each city. The Zone Manager contributes ${$(d.aporteSemanal)} each week for ${l.c1} and ${$(d.aporteSemanal)} each week for ${l.c2}, that is, ${$(d.aporteSemanal * 2)} a week for the two cities. The estimated total is ${$(d.aporteTotal)} or more for ${l.c1} and ${$(d.aporteTotal)} or more for ${l.c2}, that is, ${$(d.aporteTotal * 2)} or more for the two, depending on how the campaign performs.`
          : `The Zone Manager contributes ${$(d.aporteSemanal)} each week to the Divoox launch campaign in ${region}, for an estimated total of ${$(d.aporteTotal)} or more, depending on how the campaign performs.`
      } The contribution covers advertising, the welcome gift described in clause 3 and the campaign's operating expenses. Divoox-branded merchandise (apparel, caps, uniforms and other items) is not part of the contribution: the Zone Manager buys and produces it directly, with his or her own money, and that money does not go through Divoox, nor does Divoox account for it. The parties agree in writing on the final campaign amount based on each week's results.`,
      '## 3. Welcome gift',
      l.dos
        ? `The Zone Manager's contribution funds a welcome gift of ${$(d.regalo)} in Divoox balance, in each city separately. In ${l.c1}, for: (a) the first ${n(d.regaloClientes)} customers who register; (b) the first ${n(d.regaloMotos)} motorcycles approved; and (c) the first ${n(d.regaloAutos)} cars and SUVs approved. In ${l.c2}, the same: (a) the first ${n(d.regaloClientes)} customers who register; (b) the first ${n(d.regaloMotos)} motorcycles approved; and (c) the first ${n(d.regaloAutos)} cars and SUVs approved. Each person and each vehicle receives the gift only once.`
        : `The Zone Manager's contribution funds a welcome gift of ${$(d.regalo)} in Divoox balance for: (a) the first ${n(d.regaloClientes)} customers who register in ${region}; (b) the first ${n(d.regaloMotos)} motorcycles approved in ${region}; and (c) the first ${n(d.regaloAutos)} cars and SUVs approved in ${region}. Each person and each vehicle receives the gift only once.`,
      '## 4. What Divoox does',
      l.dos
        ? `Divoox runs the campaign in both cities at the same time: it produces and publishes the videos and manages the advertising for ${l.c1} and for ${l.c2} in parallel, and provides support in both cities in parallel. It also gives the Zone Manager a zone control panel to see the team, sales and earnings. Divoox keeps the platform and the apps running and provides support to customers, drivers and merchants.`
        : 'Divoox runs the campaign: it produces and publishes the videos, manages the advertising and gives the Zone Manager a zone control panel to see the team, sales and earnings. Divoox keeps the platform and the apps running and provides support to customers, drivers and merchants.',
      ...clausulaGanancias(d, 5),
      ...(traspaso
        ? [
            '## 6. Term and zone operating rights',
            `This agreement has no end date. The Divoox operating rights for the zone covered by this agreement belong to ${g} or to the company he or she designates, with no time limit. ${g} or that company may assign, transfer or sell them to another person or company, just as a business premises is transferred, on two conditions: Divoox is notified in writing, and the new holder accepts this same agreement and passes the Divoox identity verification. The new holder continues under the same terms of this agreement. Earnings accrued up to the transfer are always paid to whoever earned them.`,
          ]
        : [
            '## 6. Term and handover',
            `This agreement has no end date: it remains in effect for as long as ${g} is the Zone Manager. If the Zone Manager ever decides to step down, the parties will agree together on an orderly handover of the team, with a fair arrangement for both sides. Earnings already accrued are always paid.`,
          ]),
      '## 7. Weekly contribution report',
      `Every week Divoox gives the Zone Manager a report on how the contribution was used${l.dos ? `, separated by city (${l.c1} and ${l.c2})` : ''}: how much went to advertising, how much to welcome gifts and how much to operating expenses (servers, databases, app maintenance, operations, marketing and miscellaneous expenses), and the balance still available.`,
      '## 8. How the contribution is paid',
      'The Zone Manager pays the contribution according to the payment details that Divoox shares in writing. No payment is made to accounts or people that are not listed in that written communication from Divoox.',
      '## 9. Right to use the Divoox brand',
      traspaso
        ? `Windoce LLC, owner of the Divoox brand, grants ${g} and his or her company the right to use the Divoox brand throughout ${l.regionToda}: T-shirts, caps, motorcycle delivery boxes, vehicle wraps, signs and ads. They lead the image of the brand in ${region}. This right lasts for as long as ${g} or that company holds the zone operating rights, and passes to whoever receives them by transfer, on the same terms. This is a license to use: the brand remains the property of Windoce LLC.`
        : `Windoce LLC, owner of the Divoox brand, grants ${g} and his or her company the right to use the Divoox brand throughout ${region} for as long as he or she is the Zone Manager: T-shirts, caps, motorcycle delivery boxes, vehicle wraps, signs and ads. They lead the image of the brand in ${region}. This is a license to use: the brand remains the property of Windoce LLC.`,
      '## 10. Confidentiality and personal data',
      'The parties keep the business information confidential. Personal data is used only to operate Divoox, under its privacy policy.',
      '## 11. Electronic signature',
      'The parties sign electronically, with the same validity as a handwritten signature. The date and time, internet address, device and the SHA-256 fingerprint of the signed text are recorded, which proves the text did not change. It may also be signed by hand on paper.',
      '## 12. Changes',
      'Any change to this agreement is made in writing and signed by both parties.',
      `Issued on ${fechaContrato(d.fecha, i)}.`,
    ].join('\n\n');
  }
  const { region } = l;
  return [
    '# CONTRATO DE GERENTE DE ZONA',
    `Entre WINDOCE LLC, sociedad constituida en los Estados Unidos de América que opera la plataforma Divoox («Divoox»), y ${g} y/o la empresa que él designe (nombre y RIF en las firmas), quien firma como Gerente de Zona («el Gerente de Zona»), se celebra este contrato. Los datos del Gerente de Zona y de su empresa son los que se escriben al firmar.`,
    '## 1. Objeto y alcance',
    `Divoox designa a ${g} como Gerente de Zona de Divoox en ${l.alcance}. El Gerente de Zona recibe a los conductores, dueños de motos y autos, comercios y clientes que se unen al equipo de Divoox en su zona, organiza su equipo, atiende su oficina y resuelve en sitio lo que haga falta, con un solo código de equipo: el suyo.`,
    '## 2. Aporte del Gerente de Zona a la campaña de lanzamiento',
    `${
      l.dos
        ? `Este contrato vale como dos contratos en uno: uno por ${l.c1} y otro por ${l.c2}, con las mismas condiciones para cada ciudad. Por eso el aporte es uno por cada ciudad. El Gerente de Zona aporta ${$(d.aporteSemanal)} cada semana por ${l.c1} y ${$(d.aporteSemanal)} cada semana por ${l.c2}, es decir, ${$(d.aporteSemanal * 2)} por semana entre las dos ciudades. El total estimado es de ${$(d.aporteTotal)} o más por ${l.c1} y ${$(d.aporteTotal)} o más por ${l.c2}, es decir, ${$(d.aporteTotal * 2)} o más entre las dos, según la marcha de la campaña.`
        : `El Gerente de Zona aporta ${$(d.aporteSemanal)} cada semana a la campaña de lanzamiento de Divoox en ${region}, por un total estimado de ${$(d.aporteTotal)} o más, según la marcha de la campaña.`
    } El aporte cubre la publicidad, el regalo de bienvenida de la cláusula 3 y los gastos de operación de la campaña. El merchandising con la marca Divoox (ropa, gorras, uniformes y demás artículos) no forma parte del aporte: lo compra y lo produce directamente el Gerente de Zona, con su propio dinero, y ese dinero no pasa por Divoox ni Divoox rinde cuentas de él. Las partes acuerdan por escrito el monto final de la campaña según los resultados de cada semana.`,
    '## 3. Regalo de bienvenida',
    l.dos
      ? `Con el aporte del Gerente de Zona se paga un regalo de bienvenida de ${$(d.regalo)} en saldo Divoox, en cada ciudad por separado. En ${l.c1}, a: a) los primeros ${n(d.regaloClientes)} clientes que se registren; b) las primeras ${n(d.regaloMotos)} motos aprobadas; y c) los primeros ${n(d.regaloAutos)} autos y camionetas aprobados. En ${l.c2}, lo mismo: a) los primeros ${n(d.regaloClientes)} clientes que se registren; b) las primeras ${n(d.regaloMotos)} motos aprobadas; y c) los primeros ${n(d.regaloAutos)} autos y camionetas aprobados. Cada persona y cada vehículo recibe el regalo una sola vez.`
      : `Con el aporte del Gerente de Zona se paga un regalo de bienvenida de ${$(d.regalo)} en saldo Divoox a: a) los primeros ${n(d.regaloClientes)} clientes que se registren en ${region}; b) las primeras ${n(d.regaloMotos)} motos aprobadas en ${region}; y c) los primeros ${n(d.regaloAutos)} autos y camionetas aprobados en ${region}. Cada persona y cada vehículo recibe el regalo una sola vez.`,
    '## 4. Lo que hace Divoox',
    l.dos
      ? `Divoox se encarga de la campaña en las dos ciudades al mismo tiempo: hace y publica los videos y lleva la publicidad de ${l.c1} y de ${l.c2} en paralelo, y da el soporte en paralelo en las dos ciudades. También le da al Gerente de Zona su panel de control de zona para ver su equipo, sus ventas y sus ganancias. Divoox mantiene la plataforma y las apps funcionando y atiende el soporte de clientes, conductores y comercios.`
      : 'Divoox se encarga de la campaña: hace y publica los videos, lleva la publicidad y le da al Gerente de Zona su panel de control de zona para ver su equipo, sus ventas y sus ganancias. Divoox mantiene la plataforma y las apps funcionando y atiende el soporte de clientes, conductores y comercios.',
    ...clausulaGanancias(d, 5),
    ...(traspaso
      ? [
          '## 6. Duración y derechos de operación de la zona',
          `Este contrato no tiene fecha de vencimiento. Los derechos de operación de Divoox en la zona de este contrato son de ${g} o de la empresa que él designe, sin plazo. ${g} o esa empresa pueden cederlos, traspasarlos o venderlos a otra persona o empresa, como se traspasa un local comercial, con dos condiciones: avisarle a Divoox por escrito, y que el nuevo titular acepte este mismo contrato y pase la verificación de identidad de Divoox. El nuevo titular sigue con las mismas condiciones de este contrato. Lo ganado hasta el traspaso siempre se le paga a quien lo ganó.`,
        ]
      : [
          '## 6. Duración y traspaso',
          `Este contrato no tiene fecha de vencimiento: rige mientras ${g} sea Gerente de Zona. Si algún día decide dejar el cargo, las partes acuerdan juntas un traspaso ordenado de su equipo, con un arreglo justo para ambas. Lo ya ganado siempre se paga.`,
        ]),
    '## 7. Reporte semanal del aporte',
    `Cada semana Divoox le entrega al Gerente de Zona un reporte del uso del aporte${l.dos ? `, separado por ciudad (${l.c1} y ${l.c2})` : ''}: cuánto se invirtió en publicidad, cuánto en regalos de bienvenida y cuánto en gastos de operación (servidores, bases de datos, mantenimiento de las apps, operaciones, marketing y gastos varios), y lo que queda disponible.`,
    '## 8. Forma de pago del aporte',
    'El Gerente de Zona entrega su aporte según los datos que Divoox comparta por escrito. Ningún pago se hace a cuentas o personas que no figuren en esa comunicación escrita de Divoox.',
    '## 9. Derecho de uso de la marca Divoox',
    traspaso
      ? `Windoce LLC, dueña de la marca Divoox, le cede a ${g} y a su empresa el derecho de uso de la marca Divoox en ${l.regionToda}: camisetas, gorras, cajas de moto, ploteo de vehículos, avisos y anuncios. Ellos dirigen la imagen de la marca en ${region}. Este derecho dura mientras ${g} o esa empresa tengan los derechos de operación de la zona, y pasa a quien los reciba por traspaso, en las mismas condiciones. Es una licencia de uso: la marca sigue siendo de Windoce LLC.`
      : `Windoce LLC, dueña de la marca Divoox, le cede a ${g} y a su empresa el derecho de uso de la marca Divoox en todo ${region} mientras sea Gerente de Zona: camisetas, gorras, cajas de moto, ploteo de vehículos, avisos y anuncios. Ellos dirigen la imagen de la marca en ${region}. Es una licencia de uso: la marca sigue siendo de Windoce LLC.`,
    '## 10. Confidencialidad y datos personales',
    'Las partes guardan reserva sobre la información del negocio. Los datos personales se usan solo para operar Divoox, según su política de privacidad.',
    '## 11. Firma electrónica',
    'Las partes firman por medios electrónicos, con la misma validez que la firma a mano. Se guardan la fecha y la hora, la dirección de internet, el aparato y la huella (SHA-256) del texto firmado, que prueba que no cambió. También puede firmarse a mano en papel.',
    '## 12. Cambios',
    'Cualquier cambio a este contrato se hace por escrito y firmado por ambas partes.',
    `Emitido el ${fechaContrato(d.fecha, i)}.`,
  ].join('\n\n');
}

/** El texto del contrato según su plantilla. */
export function textoContrato(plantilla: PlantillaContrato, d: DatosContratoZona): string {
  switch (plantilla) {
    case 'gerente-zona':
      return textoContratoZona(d);
  }
}

/**
 * Palabras que NUNCA van en un contrato de Divoox (MODELO-GERENTE-DE-ZONA y regla de empresa grande):
 * nada de «startup», «beta» ni «piloto», ninguna marca de inteligencia artificial y nunca «Agente»
 * (se dice «Gerente de Zona» y «equipo»).
 */
const PROHIBIDAS: readonly [string, RegExp][] = [
  ['startup', /\bstart-?ups?\b/i],
  ['beta', /\bbeta\b/i],
  ['piloto', /\bpilot(o|os|a|as|s)?\b/i],
  ['agente', /\bagent(e|es|s)?\b/i],
  ['inteligencia artificial', /inteligencia artificial|artificial intelligence/i],
  [
    'marca de IA',
    /\b(chat ?gpt|openai|gemini|claude|anthropic|copilot|llama|mistral|deepseek|grok|perplexity|bard)\b/i,
  ],
];

/** Las palabras prohibidas que aparecen en un texto (vacío = limpio). */
export function prohibidasEnContrato(texto: string): string[] {
  return PROHIBIDAS.filter(([, re]) => re.test(texto)).map(([nombre]) => nombre);
}

/** Las partes del texto para pintarlo: título, cláusulas y párrafos. */
export type BloqueContrato =
  | { tipo: 'titulo' | 'clausula' | 'parrafo'; texto: string }
  | { tipo: 'tabla'; texto: string; filas: string[][] };

/** Las filas de una tabla escrita con «| celda | celda |» (la primera fila es el encabezado). */
function filasTabla(b: string): string[][] {
  return b.split('\n').map((linea) =>
    linea
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim()),
  );
}

export function bloquesContrato(texto: string): BloqueContrato[] {
  return texto
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b): BloqueContrato =>
      b.split('\n').every((linea) => linea.trim().startsWith('|'))
        ? { tipo: 'tabla' as const, texto: b, filas: filasTabla(b) }
        : b.startsWith('## ')
          ? { tipo: 'clausula' as const, texto: b.slice(3) }
          : b.startsWith('# ')
            ? { tipo: 'titulo' as const, texto: b.slice(2) }
            : { tipo: 'parrafo' as const, texto: b },
    );
}
