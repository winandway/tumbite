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
};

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

/** El texto completo del contrato de Gerente de Zona, listo para mostrar, firmar y guardar. */
export function textoContratoZona(d: DatosContratoZona): string {
  const i = d.idioma;
  const $ = (c: number) => montoContrato(c, d.moneda, i);
  const n = (x: number) => numero(x, i);
  const g = d.gerenteNombre.trim();
  if (i === 'en') {
    const lugar = `${d.ciudad}, in the state of ${d.estado}, ${d.pais}`;
    const region = `the state of ${d.estado}`;
    return [
      '# ZONE MANAGER AGREEMENT',
      `This agreement is entered into by WINDOCE LLC, a limited liability company organized in the United States of America that operates the Divoox platform ("Divoox"), and ${g} and/or the company he or she designates, whose name and tax ID (RIF) appear in the signature block of this agreement, who signs as Zone Manager (the "Zone Manager"), under the following clauses. The identification and contact details of the Zone Manager and of the designated company are the ones he or she enters when signing, and they are part of this agreement.`,
      '## 1. Purpose and scope',
      `Divoox appoints ${g} as the Divoox Zone Manager for the entire city of ${lugar}. The Zone Manager welcomes the drivers, motorcycle and car owners, merchants and customers who join the Divoox team in the zone, organizes the team, runs the local office and handles on site whatever is needed, with a single team code: the Zone Manager's own.`,
      '## 2. Zone Manager contribution to the launch campaign',
      `The Zone Manager contributes ${$(d.aporteSemanal)} each week to the Divoox launch campaign in ${region}, for an estimated total of ${$(d.aporteTotal)} or more, depending on how the campaign performs. The contribution covers advertising, the welcome gift described in clause 3 and the campaign's operating expenses. Divoox-branded merchandise (apparel, caps, uniforms and other items) is not part of the contribution: the Zone Manager buys and produces it directly, with his or her own money, and that money does not go through Divoox, nor does Divoox account for it. The parties agree in writing on the final campaign amount based on each week's results.`,
      '## 3. Welcome gift',
      `The Zone Manager's contribution funds a welcome gift of ${$(d.regalo)} in Divoox balance for: (a) the first ${n(d.regaloClientes)} customers who register in ${region}; (b) the first ${n(d.regaloMotos)} motorcycles approved in ${region}; and (c) the first ${n(d.regaloAutos)} cars and SUVs approved in ${region}. Each person and each vehicle receives the gift only once.`,
      '## 4. What Divoox does',
      'Divoox runs the campaign: it produces and publishes the videos, manages the advertising and gives the Zone Manager a zone control panel to see the team, sales and earnings. Divoox keeps the platform and the apps running and provides support to customers, drivers and merchants.',
      '## 5. Zone Manager earnings',
      `The Zone Manager earns ${n(d.pctSaldo)}% of all the Divoox balance sold and ${n(d.pctEquipo)}% of what Divoox earns from the drivers on the Zone Manager's team. Earnings are calculated automatically and settled every week. What the Zone Manager earns is his or hers and is always paid.`,
      '## 6. Term and handover',
      `This agreement has no end date: it remains in effect for as long as ${g} is the Zone Manager. If the Zone Manager ever decides to step down, the parties will agree together on an orderly handover of the team, with a fair arrangement for both sides. Earnings already accrued are always paid.`,
      '## 7. Weekly contribution report',
      'Every week Divoox gives the Zone Manager a report on how the contribution was used: how much went to advertising, how much to welcome gifts and how much to operating expenses (servers, databases, app maintenance, operations, marketing and miscellaneous expenses), and the balance still available.',
      '## 8. How the contribution is paid',
      'The Zone Manager pays the contribution according to the payment details that Divoox shares in writing. No payment is made to accounts or people that are not listed in that written communication from Divoox.',
      '## 9. License to use the Divoox brand',
      `Windoce LLC, owner of the Divoox brand, grants ${g} and the company he or she designates the right to use the Divoox brand throughout ${region}, including the entire city of ${d.ciudad}. This is a license to use: ownership of the brand remains with Windoce LLC, and this right stays in effect for as long as ${g} is the Zone Manager.`,
      'Under this right, the Zone Manager and the designated company may use the Divoox brand on: T-shirts, caps and uniforms; motorcycle delivery boxes; signage and vinyl wraps on motorcycles, cars and SUVs; signs, storefront signs and billboards; ads and flyers; and the materials of the local office.',
      `The Zone Manager and the designated company lead the image of the Divoox brand in ${region}, following the Divoox brand guidelines. Divoox provides the official logos and the brand guidelines so that everything produced carries the quality of the brand.`,
      `Divoox stands behind this right of use for as long as ${g} is the Zone Manager. The right of use ends only when he or she stops being the Zone Manager; in that case, as part of the orderly handover described in clause 6, the parties agree together on a reasonable period to remove the brand from the materials in use. The Divoox platform and apps belong to Windoce LLC.`,
      '## 10. Confidentiality and personal data',
      'The parties keep confidential the business information they learn through this agreement. Personal data of customers, drivers and merchants is used only to operate Divoox and under its privacy policy.',
      '## 11. Electronic signature',
      'The parties agree to sign this agreement electronically. The electronic signature has the same validity as a handwritten signature. When signing, the date and time, the internet address and the device used are recorded, together with the digital fingerprint (SHA-256) of the exact text signed, which proves it did not change afterwards. The agreement may also be signed by hand on paper using the print-and-sign version.',
      '## 12. Changes',
      'Any change to this agreement is made in writing and signed by both parties.',
      `Issued on ${fechaContrato(d.fecha, i)}.`,
    ].join('\n\n');
  }
  const lugar = `${d.ciudad}, estado ${d.estado}, ${d.pais}`;
  const region = `el estado ${d.estado}`;
  return [
    '# CONTRATO DE GERENTE DE ZONA',
    `Entre WINDOCE LLC, sociedad de responsabilidad limitada constituida en los Estados Unidos de América, que opera la plataforma Divoox («Divoox»), y ${g} y/o la empresa que él designe, cuyo nombre y RIF constan en el bloque de firmas de este contrato, quien firma como Gerente de Zona («el Gerente de Zona»), se celebra el presente contrato, sujeto a las cláusulas siguientes. Los datos de identificación y de contacto del Gerente de Zona y de la empresa que designe son los que él mismo escribe al firmar y forman parte de este contrato.`,
    '## 1. Objeto y alcance',
    `Divoox designa a ${g} como Gerente de Zona de Divoox en toda la ciudad de ${lugar}. El Gerente de Zona recibe a los conductores, dueños de motos y autos, comercios y clientes que se unen al equipo de Divoox en su zona, organiza su equipo, atiende su oficina y resuelve en sitio lo que haga falta, con un solo código de equipo: el suyo.`,
    '## 2. Aporte del Gerente de Zona a la campaña de lanzamiento',
    `El Gerente de Zona aporta ${$(d.aporteSemanal)} cada semana a la campaña de lanzamiento de Divoox en ${region}, por un total estimado de ${$(d.aporteTotal)} o más, según la marcha de la campaña. El aporte cubre la publicidad, el regalo de bienvenida de la cláusula 3 y los gastos de operación de la campaña. El merchandising con la marca Divoox (ropa, gorras, uniformes y demás artículos) no forma parte del aporte: lo compra y lo produce directamente el Gerente de Zona, con su propio dinero, y ese dinero no pasa por Divoox ni Divoox rinde cuentas de él. Las partes acuerdan por escrito el monto final de la campaña según los resultados de cada semana.`,
    '## 3. Regalo de bienvenida',
    `Con el aporte del Gerente de Zona se paga un regalo de bienvenida de ${$(d.regalo)} en saldo Divoox a: a) los primeros ${n(d.regaloClientes)} clientes que se registren en ${region}; b) las primeras ${n(d.regaloMotos)} motos aprobadas en ${region}; y c) los primeros ${n(d.regaloAutos)} autos y camionetas aprobados en ${region}. Cada persona y cada vehículo recibe el regalo una sola vez.`,
    '## 4. Lo que hace Divoox',
    'Divoox se encarga de la campaña: hace y publica los videos, lleva la publicidad y le da al Gerente de Zona su panel de control de zona para ver su equipo, sus ventas y sus ganancias. Divoox mantiene la plataforma y las apps funcionando y atiende el soporte de clientes, conductores y comercios.',
    '## 5. Ganancias del Gerente de Zona',
    `El Gerente de Zona gana el ${n(d.pctSaldo)} % de todo el saldo Divoox que vende y el ${n(d.pctEquipo)} % de lo que Divoox gana con los conductores de su equipo. Se calcula solo y se liquida cada semana. Lo que gana es suyo y siempre se le paga.`,
    '## 6. Duración y traspaso',
    `Este contrato no tiene fecha de vencimiento: rige mientras ${g} sea Gerente de Zona. Si algún día decide dejar el cargo, las partes acuerdan juntas un traspaso ordenado de su equipo, con un arreglo justo para ambas. Lo ya ganado siempre se paga.`,
    '## 7. Reporte semanal del aporte',
    'Cada semana Divoox le entrega al Gerente de Zona un reporte del uso del aporte: cuánto se invirtió en publicidad, cuánto en regalos de bienvenida y cuánto en gastos de operación (servidores, bases de datos, mantenimiento de las apps, operaciones, marketing y gastos varios), y lo que queda disponible.',
    '## 8. Forma de pago del aporte',
    'El Gerente de Zona entrega su aporte según los datos que Divoox comparta por escrito. Ningún pago se hace a cuentas o personas que no figuren en esa comunicación escrita de Divoox.',
    '## 9. Derecho de uso de la marca Divoox',
    `Windoce LLC, dueña de la marca Divoox, le cede a ${g} y a la empresa que él designe el derecho de uso de la marca Divoox en todo ${region}, incluida toda la ciudad de ${d.ciudad}. Es una licencia de uso: la propiedad de la marca sigue siendo de Windoce LLC, y este derecho se mantiene vigente durante todo el tiempo que ${g} sea Gerente de Zona.`,
    'Con este derecho, el Gerente de Zona y su empresa pueden usar la marca Divoox en: camisetas, gorras y uniformes; cajas de moto; rotulado y ploteo de motos, carros y camionetas; avisos, letreros y vallas; anuncios y volantes; y el material de su oficina.',
    `El Gerente de Zona y su empresa dirigen la imagen de la marca Divoox en ${region}, siguiendo las guías de marca de Divoox. Divoox le entrega los logos oficiales y las guías de marca para que todo lo que se produzca lleve la calidad de la marca.`,
    `Divoox respalda este derecho de uso durante todo el tiempo que ${g} sea Gerente de Zona. El derecho de uso termina únicamente cuando deje de ser Gerente de Zona; en ese caso, dentro del traspaso ordenado de la cláusula 6, las partes acuerdan juntas un plazo razonable para retirar la marca del material en uso. La plataforma y las apps de Divoox son de Windoce LLC.`,
    '## 10. Confidencialidad y datos personales',
    'Las partes guardan reserva sobre la información del negocio que conozcan por este contrato. Los datos personales de clientes, conductores y comercios se usan solo para operar Divoox y según su política de privacidad.',
    '## 11. Firma electrónica',
    'Las partes aceptan firmar este contrato por medios electrónicos. La firma electrónica tiene la misma validez que la firma escrita a mano. Al firmar se guardan la fecha y la hora, la dirección de internet y el aparato desde el que se firmó, junto con la huella digital (SHA-256) del texto exacto firmado, que permite comprobar que no cambió después. El contrato también puede firmarse a mano en papel con la versión para firmar a mano.',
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
export type BloqueContrato = { tipo: 'titulo' | 'clausula' | 'parrafo'; texto: string };

export function bloquesContrato(texto: string): BloqueContrato[] {
  return texto
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) =>
      b.startsWith('## ')
        ? { tipo: 'clausula' as const, texto: b.slice(3) }
        : b.startsWith('# ')
          ? { tipo: 'titulo' as const, texto: b.slice(2) }
          : { tipo: 'parrafo' as const, texto: b },
    );
}
