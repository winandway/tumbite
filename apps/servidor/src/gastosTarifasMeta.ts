/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia) — todos los países. La tabla OFICIAL de Meta de lo
 * que cuesta cada mensaje de WhatsApp entregado, en dólares, por mercado y categoría, vigente desde el
 * 1 de octubre de 2026 («Cost per message in USD on the WhatsApp Business Platform, effective October
 * 1, 2026», enlazada como «USD list rates» en https://developers.facebook.com/docs/whatsapp/pricing).
 * Copiada tal cual el 2 dic 2026; la de fábrica. El equipo la cambia en «Gastos» (se guarda en config
 * con su fecha) cuando Meta publique otra. Generada con el guion de la ficha
 * docs/investigaciones-rea/2026-12-02-gastos-envios.md.
 *
 * Reglas oficiales de esa misma página (vigentes desde el 1 oct 2026):
 * - Se cobra por mensaje ENTREGADO, según su categoría y el país del que lo recibe.
 * - Lo que la persona nos escribe nunca se cobra.
 * - Servicio (respuestas de texto libre dentro de la ventana de 24 horas): las primeras 1.000 de cada
 *   mes por número son gratis; desde la 1.001 se cobran a la tarifa de servicio.
 * - Utilidad dentro de una ventana abierta: era gratis desde el 1 jul 2025 y se cobra desde el 1 oct
 *   2026 (su tipo de precio pasó de «free_customer_service» a «regular»).
 * - Dentro de una ventana de entrada gratis (anuncios que abren WhatsApp) nada se cobra.
 */
export const TARIFAS_META_VIGENTES_DESDE = '2026-10-01';
export const TARIFAS_META_FUENTE = 'https://developers.facebook.com/docs/whatsapp/pricing';
export const SERVICIO_GRATIS_MES = 1000;

export type CategoriaMeta =
  'marketing' | 'utilidad' | 'autenticacion' | 'autenticacion_internacional' | 'servicio';
/** [marketing, utilidad, autenticación, autenticación internacional (o null), servicio], en dólares. */
export type FilaMeta = [number, number, number, number | null, number];

export const TARIFAS_META_USD: Record<string, FilaMeta> = {
  Argentina: [0.0618, 0.026, 0.026, null, 0.026],
  Bangladesh: [0.0732, 0.0037, 0.0037, 0.096, 0.0037],
  Brazil: [0.0625, 0.0068, 0.0068, null, 0.0068],
  Chile: [0.0889, 0.02, 0.02, null, 0.02],
  Colombia: [0.0125, 0.0008, 0.0008, null, 0.0008],
  Egypt: [0.0644, 0.0036, 0.0036, 0.065, 0.0036],
  France: [0.0859, 0.03, 0.03, null, 0.03],
  Germany: [0.1365, 0.055, 0.055, null, 0.055],
  'Hong Kong': [0.0732, 0.026, 0.026, null, 0.026],
  Hungary: [0.086, 0.035, 0.035, null, 0.035],
  India: [0.0118, 0.0014, 0.0014, 0.0304, 0.0014],
  Indonesia: [0.0411, 0.025, 0.025, 0.136, 0.025],
  Iraq: [0.0341, 0.0079, 0.0079, 0.128, 0.0079],
  Israel: [0.0353, 0.0053, 0.0053, null, 0.0053],
  Italy: [0.0795, 0.03, 0.03, null, 0.03],
  Kazakhstan: [0.0604, 0.018, 0.018, 0.16, 0.018],
  Kuwait: [0.0792, 0.044, 0.044, 0.12, 0.044],
  Malaysia: [0.086, 0.014, 0.014, 0.0418, 0.014],
  Mexico: [0.0397, 0.0085, 0.0085, null, 0.0085],
  Morocco: [0.0414, 0.023, 0.023, 0.0811, 0.023],
  Netherlands: [0.1597, 0.05, 0.05, null, 0.05],
  Nepal: [0.0732, 0.0034, 0.0034, 0.112, 0.0034],
  Nigeria: [0.0516, 0.0067, 0.0067, 0.075, 0.0067],
  Oman: [0.0341, 0.0247, 0.0247, 0.06, 0.0247],
  Pakistan: [0.0473, 0.015, 0.015, 0.075, 0.015],
  Peru: [0.0703, 0.03, 0.03, null, 0.03],
  Poland: [0.0366, 0.0122, 0.0122, null, 0.0122],
  Qatar: [0.0341, 0.012, 0.012, null, 0.012],
  Romania: [0.086, 0.029, 0.029, null, 0.029],
  Russia: [0.0802, 0.04, 0.04, null, 0.04],
  'Saudi Arabia': [0.0576, 0.0107, 0.0107, 0.0598, 0.0107],
  Singapore: [0.0732, 0.016, 0.016, null, 0.016],
  'South Africa': [0.0379, 0.0095, 0.0095, 0.02, 0.0095],
  Spain: [0.0707, 0.02, 0.02, null, 0.02],
  'Sri Lanka': [0.0732, 0.002, 0.002, 0.144, 0.002],
  Turkey: [0.0109, 0.0009, 0.0009, null, 0.0009],
  Ukraine: [0.086, 0.0298, 0.0298, 0.0746, 0.0298],
  'United Arab Emirates': [0.0576, 0.0157, 0.0157, 0.051, 0.0157],
  'United Kingdom': [0.0635, 0.022, 0.022, null, 0.022],
  'North America': [0.025, 0.0034, 0.0034, null, 0.0034],
  'Rest of Africa': [0.0225, 0.004, 0.004, null, 0.004],
  'Rest of Asia Pacific': [0.0842, 0.0113, 0.0113, null, 0.0113],
  'Rest of Central & Eastern Europe': [0.086, 0.0212, 0.0212, null, 0.0212],
  'Rest of Latin America': [0.074, 0.0113, 0.0113, null, 0.0113],
  'Rest of Middle East': [0.0392, 0.0091, 0.0091, null, 0.0091],
  'Rest of Western Europe': [0.0592, 0.0171, 0.0171, null, 0.0171],
  Other: [0.0604, 0.0077, 0.0077, null, 0.0077],
};

/**
 * El mercado de Meta de cada código de país (de la tabla «country calling codes» de la misma página). Se
 * busca por el prefijo más largo: «1809» (República Dominicana) va a «Rest of Latin America» y «1» a
 * «North America». Lo que no está aquí va a «Other».
 */
export const PREFIJOS_META: Record<string, string> = {
  '1': 'North America',
  '7': 'Russia',
  '20': 'Egypt',
  '27': 'South Africa',
  '30': 'Rest of Central & Eastern Europe',
  '31': 'Netherlands',
  '32': 'Rest of Western Europe',
  '33': 'France',
  '34': 'Spain',
  '36': 'Hungary',
  '39': 'Italy',
  '40': 'Romania',
  '41': 'Rest of Western Europe',
  '43': 'Rest of Western Europe',
  '44': 'United Kingdom',
  '45': 'Rest of Western Europe',
  '46': 'Rest of Western Europe',
  '47': 'Rest of Western Europe',
  '48': 'Poland',
  '49': 'Germany',
  '51': 'Peru',
  '52': 'Mexico',
  '54': 'Argentina',
  '55': 'Brazil',
  '56': 'Chile',
  '57': 'Colombia',
  '58': 'Rest of Latin America',
  '60': 'Malaysia',
  '61': 'Rest of Asia Pacific',
  '62': 'Indonesia',
  '63': 'Rest of Asia Pacific',
  '64': 'Rest of Asia Pacific',
  '65': 'Singapore',
  '66': 'Rest of Asia Pacific',
  '76': 'Kazakhstan',
  '77': 'Kazakhstan',
  '81': 'Rest of Asia Pacific',
  '84': 'Rest of Asia Pacific',
  '86': 'Rest of Asia Pacific',
  '90': 'Turkey',
  '91': 'India',
  '92': 'Pakistan',
  '93': 'Rest of Asia Pacific',
  '94': 'Sri Lanka',
  '211': 'Rest of Africa',
  '212': 'Morocco',
  '213': 'Rest of Africa',
  '216': 'Rest of Africa',
  '218': 'Rest of Africa',
  '220': 'Rest of Africa',
  '221': 'Rest of Africa',
  '222': 'Rest of Africa',
  '223': 'Rest of Africa',
  '225': 'Rest of Africa',
  '226': 'Rest of Africa',
  '227': 'Rest of Africa',
  '228': 'Rest of Africa',
  '229': 'Rest of Africa',
  '231': 'Rest of Africa',
  '232': 'Rest of Africa',
  '233': 'Rest of Africa',
  '234': 'Nigeria',
  '235': 'Rest of Africa',
  '237': 'Rest of Africa',
  '241': 'Rest of Africa',
  '242': 'Rest of Africa',
  '244': 'Rest of Africa',
  '245': 'Rest of Africa',
  '249': 'Rest of Africa',
  '250': 'Rest of Africa',
  '251': 'Rest of Africa',
  '252': 'Rest of Africa',
  '254': 'Rest of Africa',
  '255': 'Rest of Africa',
  '256': 'Rest of Africa',
  '257': 'Rest of Africa',
  '258': 'Rest of Africa',
  '260': 'Rest of Africa',
  '261': 'Rest of Africa',
  '263': 'Rest of Africa',
  '264': 'Rest of Africa',
  '265': 'Rest of Africa',
  '266': 'Rest of Africa',
  '267': 'Rest of Africa',
  '268': 'Rest of Africa',
  '291': 'Rest of Africa',
  '351': 'Rest of Western Europe',
  '353': 'Rest of Western Europe',
  '355': 'Rest of Central & Eastern Europe',
  '358': 'Rest of Western Europe',
  '359': 'Rest of Central & Eastern Europe',
  '370': 'Rest of Central & Eastern Europe',
  '371': 'Rest of Central & Eastern Europe',
  '373': 'Rest of Central & Eastern Europe',
  '374': 'Rest of Central & Eastern Europe',
  '375': 'Rest of Central & Eastern Europe',
  '380': 'Ukraine',
  '381': 'Rest of Central & Eastern Europe',
  '385': 'Rest of Central & Eastern Europe',
  '386': 'Rest of Central & Eastern Europe',
  '389': 'Rest of Central & Eastern Europe',
  '420': 'Rest of Central & Eastern Europe',
  '421': 'Rest of Central & Eastern Europe',
  '502': 'Rest of Latin America',
  '503': 'Rest of Latin America',
  '504': 'Rest of Latin America',
  '505': 'Rest of Latin America',
  '506': 'Rest of Latin America',
  '507': 'Rest of Latin America',
  '509': 'Rest of Latin America',
  '591': 'Rest of Latin America',
  '593': 'Rest of Latin America',
  '595': 'Rest of Latin America',
  '598': 'Rest of Latin America',
  '675': 'Rest of Asia Pacific',
  '852': 'Hong Kong',
  '855': 'Rest of Asia Pacific',
  '856': 'Rest of Asia Pacific',
  '880': 'Bangladesh',
  '886': 'Rest of Asia Pacific',
  '961': 'Rest of Middle East',
  '962': 'Rest of Middle East',
  '964': 'Iraq',
  '965': 'Kuwait',
  '966': 'Saudi Arabia',
  '967': 'Rest of Middle East',
  '968': 'Oman',
  '971': 'United Arab Emirates',
  '972': 'Israel',
  '973': 'Rest of Middle East',
  '974': 'Qatar',
  '976': 'Rest of Asia Pacific',
  '977': 'Nepal',
  '992': 'Rest of Asia Pacific',
  '993': 'Rest of Asia Pacific',
  '994': 'Rest of Central & Eastern Europe',
  '995': 'Rest of Central & Eastern Europe',
  '998': 'Rest of Asia Pacific',
  '1658': 'Rest of Latin America',
  '1787': 'Rest of Latin America',
  '1809': 'Rest of Latin America',
  '1829': 'Rest of Latin America',
  '1849': 'Rest of Latin America',
  '1876': 'Rest of Latin America',
  '1939': 'Rest of Latin America',
};

/** El mercado de Meta de un número en dígitos con su código de país («584141234567» → Rest of Latin America). */
export function mercadoMeta(digitos: string | null | undefined): string {
  const d = String(digitos ?? '').replace(/\D/g, '');
  if (!d) return 'Other';
  const prefijos = new Map(Object.entries(PREFIJOS_META));
  for (let largo = 4; largo >= 1; largo--) {
    const m = prefijos.get(d.slice(0, largo));
    if (m) return m;
  }
  return 'Other';
}
