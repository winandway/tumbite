/**
 * C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1 aprobado por Richard) — Venezuela.
 *
 * Los 25 territorios de Venezuela, cada uno con su base: los 23 estados, el Distrito Capital y las
 * Dependencias Federales. La llave es el código OFICIAL (ISO 3166-2:VE, la letra que guarda
 * `zonas.region`), nunca el nombre: hay una zona «Miranda» que es un municipio de Carabobo.
 * `celda` es el código interno de la base (el prefijo de la sesión es ese código sin guion, en
 * minúsculas: «VE-MER» → «vemer.»); `alias` son los códigos largos que algunas zonas guardan todavía
 * en `region` («CAR», «MER») hasta normalizar el catálogo.
 */
export const TERRITORIOS_VE = [
  {
    iso: 'A',
    celda: 'VE-DCA',
    base: 'DB_VE_DISTRITO_CAPITAL',
    nombre: 'Distrito Capital',
    alias: ['DCA', 'DC'],
  },
  { iso: 'B', celda: 'VE-ANZ', base: 'DB_VE_ANZOATEGUI', nombre: 'Anzoátegui', alias: ['ANZ'] },
  { iso: 'C', celda: 'VE-APU', base: 'DB_VE_APURE', nombre: 'Apure', alias: ['APU'] },
  { iso: 'D', celda: 'VE-ARA', base: 'DB_VE_ARAGUA', nombre: 'Aragua', alias: ['ARA'] },
  { iso: 'E', celda: 'VE-BAR', base: 'DB_VE_BARINAS', nombre: 'Barinas', alias: ['BAR'] },
  { iso: 'F', celda: 'VE-BOL', base: 'DB_VE_BOLIVAR', nombre: 'Bolívar', alias: ['BOL'] },
  { iso: 'G', celda: 'VE-CAR', base: 'DB_VE_CARABOBO', nombre: 'Carabobo', alias: ['CAR'] },
  { iso: 'H', celda: 'VE-COJ', base: 'DB_VE_COJEDES', nombre: 'Cojedes', alias: ['COJ'] },
  { iso: 'I', celda: 'VE-FAL', base: 'DB_VE_FALCON', nombre: 'Falcón', alias: ['FAL'] },
  { iso: 'J', celda: 'VE-GUA', base: 'DB_VE_GUARICO', nombre: 'Guárico', alias: ['GUA'] },
  { iso: 'K', celda: 'VE-LAR', base: 'DB_VE_LARA', nombre: 'Lara', alias: ['LAR'] },
  { iso: 'L', celda: 'VE-MER', base: 'DB_VE_MERIDA', nombre: 'Mérida', alias: ['MER'] },
  { iso: 'M', celda: 'VE-MIR', base: 'DB_VE_MIRANDA', nombre: 'Miranda', alias: ['MIR'] },
  { iso: 'N', celda: 'VE-MON', base: 'DB_VE_MONAGAS', nombre: 'Monagas', alias: ['MON'] },
  {
    iso: 'O',
    celda: 'VE-NES',
    base: 'DB_VE_NUEVA_ESPARTA',
    nombre: 'Nueva Esparta',
    alias: ['NES', 'NE'],
  },
  { iso: 'P', celda: 'VE-POR', base: 'DB_VE_PORTUGUESA', nombre: 'Portuguesa', alias: ['POR'] },
  { iso: 'R', celda: 'VE-SUC', base: 'DB_VE_SUCRE', nombre: 'Sucre', alias: ['SUC'] },
  { iso: 'S', celda: 'VE-TAC', base: 'DB_VE_TACHIRA', nombre: 'Táchira', alias: ['TAC'] },
  { iso: 'T', celda: 'VE-TRU', base: 'DB_VE_TRUJILLO', nombre: 'Trujillo', alias: ['TRU'] },
  { iso: 'U', celda: 'VE-YAR', base: 'DB_VE_YARACUY', nombre: 'Yaracuy', alias: ['YAR'] },
  { iso: 'V', celda: 'VE-ZUL', base: 'DB_VE_ZULIA', nombre: 'Zulia', alias: ['ZUL'] },
  {
    iso: 'W',
    celda: 'VE-DFE',
    base: 'DB_VE_DEPENDENCIAS_FEDERALES',
    nombre: 'Dependencias Federales',
    alias: ['DFE'],
  },
  {
    iso: 'X',
    celda: 'VE-LGU',
    base: 'DB_VE_LA_GUAIRA',
    nombre: 'La Guaira',
    alias: ['LGU', 'VAR'],
  },
  {
    iso: 'Y',
    celda: 'VE-DEL',
    base: 'DB_VE_DELTA_AMACURO',
    nombre: 'Delta Amacuro',
    alias: ['DEL', 'DAM'],
  },
  { iso: 'Z', celda: 'VE-AMA', base: 'DB_VE_AMAZONAS', nombre: 'Amazonas', alias: ['AMA'] },
] as const;

export type TerritorioVE = (typeof TERRITORIOS_VE)[number];
export type CeldaVE = TerritorioVE['celda'];

const POR_CODIGO = new Map<string, TerritorioVE>();
for (const t of TERRITORIOS_VE) {
  POR_CODIGO.set(t.iso, t);
  for (const a of t.alias) POR_CODIGO.set(a, t);
}

/** El territorio de un valor de `zonas.region` (letra oficial o código largo). Desconocido: null. */
export function territorioDeRegion(region: string | null | undefined): TerritorioVE | null {
  const r = (region ?? '').trim().toUpperCase().replace(/^VE-/, '');
  return r ? (POR_CODIGO.get(r) ?? null) : null;
}
