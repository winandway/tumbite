/**
 * C-SELECTOR-CIUDAD-PANEL (30 nov 2026, orden de Richard por Gerencia, roadmap 0.47) — todos los
 * países. La lógica de la pieza única del panel para elegir País → Estado → Ciudad entre las ciudades
 * (zonas) de Divoox. El estado sale del código de la ciudad, que ya lo trae en su segunda parte
 * («VE-MER-ELVIGIA» → Mérida, «US-MI-NOVI» → Michigan). Un código que no está en la lista se muestra
 * tal cual: nunca se pierde una ciudad.
 */
import type { Idioma } from './idiomas';

export type ZonaLugar = { id: string; nombre: string; pais: string };

const ESTADOS = new Map<string, string>(
  Object.entries({
    // Estados Unidos (código postal de cada estado).
    'US-AL': 'Alabama',
    'US-AK': 'Alaska',
    'US-AZ': 'Arizona',
    'US-AR': 'Arkansas',
    'US-CA': 'California',
    'US-CO': 'Colorado',
    'US-CT': 'Connecticut',
    'US-DE': 'Delaware',
    'US-DC': 'District of Columbia',
    'US-FL': 'Florida',
    'US-GA': 'Georgia',
    'US-HI': 'Hawaii',
    'US-ID': 'Idaho',
    'US-IL': 'Illinois',
    'US-IN': 'Indiana',
    'US-IA': 'Iowa',
    'US-KS': 'Kansas',
    'US-KY': 'Kentucky',
    'US-LA': 'Louisiana',
    'US-ME': 'Maine',
    'US-MD': 'Maryland',
    'US-MA': 'Massachusetts',
    'US-MI': 'Michigan',
    'US-MN': 'Minnesota',
    'US-MS': 'Mississippi',
    'US-MO': 'Missouri',
    'US-MT': 'Montana',
    'US-NE': 'Nebraska',
    'US-NV': 'Nevada',
    'US-NH': 'New Hampshire',
    'US-NJ': 'New Jersey',
    'US-NM': 'New Mexico',
    'US-NY': 'New York',
    'US-NC': 'North Carolina',
    'US-ND': 'North Dakota',
    'US-OH': 'Ohio',
    'US-OK': 'Oklahoma',
    'US-OR': 'Oregon',
    'US-PA': 'Pennsylvania',
    'US-RI': 'Rhode Island',
    'US-SC': 'South Carolina',
    'US-SD': 'South Dakota',
    'US-TN': 'Tennessee',
    'US-TX': 'Texas',
    'US-UT': 'Utah',
    'US-VT': 'Vermont',
    'US-VA': 'Virginia',
    'US-WA': 'Washington',
    'US-WV': 'West Virginia',
    'US-WI': 'Wisconsin',
    'US-WY': 'Wyoming',
    'US-PR': 'Puerto Rico',
    // Venezuela (los códigos que usa Divoox para cada entidad).
    'VE-AMA': 'Amazonas',
    'VE-ANZ': 'Anzoátegui',
    'VE-APU': 'Apure',
    'VE-ARA': 'Aragua',
    'VE-BAR': 'Barinas',
    'VE-BOL': 'Bolívar',
    'VE-CAR': 'Carabobo',
    'VE-COJ': 'Cojedes',
    'VE-DEL': 'Delta Amacuro',
    'VE-DC': 'Distrito Capital',
    'VE-CCS': 'Distrito Capital',
    'VE-FAL': 'Falcón',
    'VE-GUA': 'Guárico',
    'VE-LGU': 'La Guaira',
    'VE-LAR': 'Lara',
    'VE-MER': 'Mérida',
    'VE-MIR': 'Miranda',
    'VE-MON': 'Monagas',
    'VE-NES': 'Nueva Esparta',
    'VE-POR': 'Portuguesa',
    'VE-SUC': 'Sucre',
    'VE-TAC': 'Táchira',
    'VE-TRU': 'Trujillo',
    'VE-YAR': 'Yaracuy',
    'VE-ZUL': 'Zulia',
    // Colombia y Perú (las que ya usa Divoox).
    'CO-BOG': 'Bogotá D. C.',
    'CO-ANT': 'Antioquia',
    'CO-VAL': 'Valle del Cauca',
    'CO-ATL': 'Atlántico',
    'CO-SAN': 'Santander',
    'PE-ICA': 'Ica',
    'PE-LIM': 'Lima',
  }),
);

/** El estado (o provincia) de una ciudad de Divoox, por su código. */
export function estadoDeCiudad(
  z: ZonaLugar,
  idioma: Idioma = 'es',
): { clave: string; nombre: string } {
  const partes = z.id.split('-');
  const codigo = (partes.length >= 3 ? (partes[1] ?? '') : '').toUpperCase();
  const pais = (z.pais || partes[0] || '').toUpperCase();
  if (!codigo) return { clave: `${pais}-`, nombre: idioma === 'en' ? 'No state' : 'Sin estado' };
  if (codigo === 'ZZ')
    return { clave: `${pais}-ZZ`, nombre: idioma === 'en' ? 'Internal zones' : 'Zonas internas' };
  return { clave: `${pais}-${codigo}`, nombre: ESTADOS.get(`${pais}-${codigo}`) ?? codigo };
}

/** Texto llano para buscar: sin acentos y en minúsculas («Mérida» = «merida»). */
export const textoBuscable = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export type OpcionLugar = { clave: string; nombre: string };

/** Los países, los estados de un país y las ciudades de un estado, cada lista en orden alfabético. */
export function opcionesLugar(
  zonas: readonly ZonaLugar[],
  elegido: { pais?: string | null; estado?: string | null },
  idioma: Idioma,
  nombrePais: (iso: string) => string,
) {
  const orden = (a: OpcionLugar, b: OpcionLugar) => a.nombre.localeCompare(b.nombre, idioma);
  const unicos = (lista: OpcionLugar[]) =>
    [...new Map(lista.map((o) => [o.clave, o])).values()].sort(orden);
  const paises = unicos(zonas.map((z) => ({ clave: z.pais, nombre: nombrePais(z.pais) })));
  const delPais = zonas.filter((z) => !elegido.pais || z.pais === elegido.pais);
  const estados = unicos(delPais.map((z) => estadoDeCiudad(z, idioma)));
  const ciudades = delPais
    .filter((z) => !elegido.estado || estadoDeCiudad(z, idioma).clave === elegido.estado)
    .map((z) => ({ clave: z.id, nombre: z.nombre }))
    .sort(orden);
  return { paises, estados, ciudades };
}

/** «Mis ciudades»: las últimas que eligió esta persona, la más reciente primero, sin repetir. */
export function sumarReciente(lista: readonly string[], id: string, tope = 6): string[] {
  return [id, ...lista.filter((x) => x !== id)].slice(0, tope);
}
