import { ESTADOS_US } from './lugarCuenta';
import { zonaDeFabrica } from './zonaPorPais';

/**
 * C-ZONA-HORA-ESTADO (26 dic 2026) — Estados Unidos. La hora con que NACE una ciudad: la de su estado, no
 * la de fábrica del país (Huntsville, Alabama, nació con la de Nueva York y va con hora central). Es la
 * única tabla estado → zona horaria, y la usan todas las puertas por las que nace una ciudad.
 *
 * Los estados de dos horas se resuelven con el punto de la ciudad y unos recuadros sencillos que siguen,
 * a grandes rasgos, la línea oficial. Un pueblo pegado a la línea puede quedar mal: por eso en esos
 * estados se pide siempre que el equipo la confirme. Sin servicios de pago ni mapas pesados.
 */
const ESTE = 'America/New_York';
const CENTRO = 'America/Chicago';
const MONTANA = 'America/Denver';
const PACIFICO = 'America/Los_Angeles';
const INDIANA = 'America/Indiana/Indianapolis';

const HORA_POR_ESTADO = new Map<string, string>([
  ...'CT DC DE FL GA KY MA MD ME NC NH NJ NY OH PA RI SC VA VT WV'
    .split(' ')
    .map((e) => [e, ESTE] as const),
  ...'AL AR IA IL KS LA MN MO MS ND NE OK SD TN TX WI'.split(' ').map((e) => [e, CENTRO] as const),
  ...'CO MT NM UT WY'.split(' ').map((e) => [e, MONTANA] as const),
  ...'CA NV OR WA'.split(' ').map((e) => [e, PACIFICO] as const),
  ['MI', 'America/Detroit'],
  ['IN', INDIANA],
  ['ID', 'America/Boise'],
  ['AZ', 'America/Phoenix'],
  ['AK', 'America/Anchorage'],
  ['HI', 'Pacific/Honolulu'],
  ['PR', 'America/Puerto_Rico'],
]);

/** Un recuadro del estado que va con la OTRA hora: latitud y longitud, de menor a mayor. */
interface Recuadro {
  hora: string;
  lat: readonly [number, number];
  lng: readonly [number, number];
}
const TODO = [-90, 90] as const;
const LA_OTRA_HORA = new Map<string, readonly Recuadro[]>([
  ['FL', [{ hora: CENTRO, lat: [29.95, 90], lng: [-180, -85] }]],
  ['TX', [{ hora: MONTANA, lat: TODO, lng: [-180, -104.95] }]],
  ['TN', [{ hora: ESTE, lat: TODO, lng: [-85.5, 0] }]],
  ['KY', [{ hora: CENTRO, lat: TODO, lng: [-180, -86.2] }]],
  [
    'IN',
    [
      { hora: CENTRO, lat: [40.9, 90], lng: [-180, -86.68] },
      { hora: CENTRO, lat: [-90, 38.45], lng: [-180, -87.25] },
      { hora: CENTRO, lat: [-90, 38.1], lng: [-180, -86.6] },
    ],
  ],
  [
    'MI',
    [
      { hora: CENTRO, lat: [45, 46.25], lng: [-180, -87.4] },
      { hora: CENTRO, lat: [46.25, 46.55], lng: [-180, -89.6] },
    ],
  ],
  ['ND', [{ hora: MONTANA, lat: [-90, 47.5], lng: [-180, -102] }]],
  ['SD', [{ hora: MONTANA, lat: TODO, lng: [-180, -101] }]],
  ['NE', [{ hora: MONTANA, lat: TODO, lng: [-180, -101.3] }]],
  ['KS', [{ hora: MONTANA, lat: [37.75, 39.57], lng: [-180, -101.5] }]],
  ['ID', [{ hora: PACIFICO, lat: [45.3, 90], lng: [-180, -114.4] }]],
  ['OR', [{ hora: 'America/Boise', lat: [-90, 44.3], lng: [-118.2, 0] }]],
]);

/** Sin estado: la franja aproximada de la longitud. Siempre se pide confirmarla. */
function porLongitud(lat: number, lng: number): string {
  if (lat > 51) return 'America/Anchorage';
  if (lng < -150) return 'Pacific/Honolulu';
  if (lng < -114.5) return PACIFICO;
  if (lng < -101.5) return MONTANA;
  return lng < -85.2 ? CENTRO : ESTE;
}

/** Estados Unidos: el código de dos letras, del estado escrito (AL o Alabama) o del código de la ciudad (US-AL-…). */
export function siglaDelEstado(id: string, region: string): string | null {
  const escrito = region.trim().toUpperCase();
  const porNombre = ESTADOS_US.find((e) => e.nombre.toUpperCase() === escrito)?.codigo;
  const partes = id.toUpperCase().split('-');
  const delCodigo = partes.length >= 3 ? (partes[1] ?? '') : '';
  return [porNombre ?? escrito, delCodigo].find((e) => HORA_POR_ESTADO.has(e)) ?? null;
}

export interface CiudadParaHora {
  id: string;
  pais: string;
  region?: string | null;
  lat?: number;
  lng?: number;
}

/**
 * La zona horaria con que nace una ciudad. `confirmar`: su estado tiene dos horas (o no sabemos el
 * estado), y una persona del equipo tiene que comprobar que es la suya.
 */
export function horaDeCiudadNueva(z: CiudadParaHora): { zonaHoraria: string; confirmar: boolean } {
  const pais = z.pais.toUpperCase();
  const delPais = zonaDeFabrica(pais).zonaHoraria;
  if (pais !== 'US') return { zonaHoraria: delPais, confirmar: false };
  const { lat, lng } = z;
  const conPunto = lat !== undefined && lng !== undefined;
  const estado = siglaDelEstado(z.id, z.region ?? '');
  if (!estado) return { zonaHoraria: conPunto ? porLongitud(lat, lng) : delPais, confirmar: true };
  const otras = LA_OTRA_HORA.get(estado) ?? [];
  const otra = conPunto
    ? otras.find((r) => lat >= r.lat[0] && lat <= r.lat[1] && lng >= r.lng[0] && lng <= r.lng[1])
    : undefined;
  return {
    zonaHoraria: otra?.hora ?? HORA_POR_ESTADO.get(estado) ?? delPais,
    confirmar: otras.length > 0,
  };
}

/**
 * La zona horaria escrita, si es una real de la lista IANA (región/ciudad, como America/Chicago), con sus
 * mayúsculas; si no, null. «CST» o «-06:00» no valen: no saben del horario de verano.
 */
export function zonaHorariaReal(escrita: string): string | null {
  const zona = escrita.trim();
  if (!zona.includes('/') || /^etc\//i.test(zona)) return null;
  try {
    const real = new Intl.DateTimeFormat('en-US', { timeZone: zona }).resolvedOptions().timeZone;
    // Un nombre viejo se resuelve al nuevo: solo se toman sus mayúsculas si es el mismo nombre.
    return real.toLowerCase() === zona.toLowerCase() ? real : zona;
  } catch {
    return null; // Intl lanza cuando la zona no existe: es la respuesta, no un fallo.
  }
}

/** Si dos zonas marcan la misma hora todo el año (Nueva York y Detroit sí; Denver y Phoenix no). */
export function mismaHoraTodoElAno(a: string, b: string): boolean {
  if (a === b) return true;
  const en = (zona: string, mes: number) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(Date.UTC(new Date().getUTCFullYear(), mes, 15, 12)));
  try {
    return [0, 6].every((mes) => en(a, mes) === en(b, mes));
  } catch {
    return false; // Una de las dos no es una zona real: no se puede decir que sea la misma.
  }
}
