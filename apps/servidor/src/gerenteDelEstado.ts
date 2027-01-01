import { baseDeLaZona } from './basesDelPais';
import { agregarZonaGerente, cargoDeUsuario } from './gerentesZona';
import { ErrorDatos } from './validar';

/**
 * C-GERENTE-DEL-ESTADO (13 dic 2026, orden de Richard por Gerencia: «todo el estado Carabobo pertenece
 * a José») — todos los países (las ciudades de Venezuela se reconocen por su estado).
 *
 * El equipo marca a un Gerente de Zona como «Gerente de todo su estado» con un botón de su ficha. Desde
 * ese momento:
 * - cada ciudad de ese estado que NO tiene Gerente pasa a él (su equipo y su código propios en ella,
 *   igual que «Agregar otra zona»);
 * - cada ciudad que se abra después en ese estado nace con él (la vuelta de cada hora del reloj).
 * Una ciudad que ya tiene su propio Gerente NO se toca. Nada de esto da permisos nuevos: es la misma
 * asignación de «Agregar otra zona». Ningún estado se asigna solo: sin la marca del equipo, nada cambia
 * (Bolívar o Mérida tienen Gerentes en una ciudad y no son de ellos el resto del estado).
 *
 * La marca vive en `config` (`gerentes_por_estado`: `{ "VE-G": { gerente, por } }`): sin columnas
 * nuevas. `por` es la cuenta del equipo que tocó el botón: firma también lo que la vuelta del reloj
 * asigna después (la auditoría exige una cuenta real).
 */
export const CLAVE_GERENTES_ESTADO = 'gerentes_por_estado';

/**
 * Los estados de Venezuela con su código oficial (ISO 3166-2:VE). Las zonas viejas guardaron códigos
 * propios (CAR, ARA, MER) o ninguno (los pueblos de Bolívar, que se reconocen por su id «VE-BOL-»).
 */
const ESTADOS_VE = new Map<string, string>(
  Object.entries({
    A: 'Distrito Capital',
    B: 'Anzoátegui',
    C: 'Apure',
    D: 'Aragua',
    E: 'Barinas',
    F: 'Bolívar',
    G: 'Carabobo',
    H: 'Cojedes',
    I: 'Falcón',
    J: 'Guárico',
    K: 'Lara',
    L: 'Mérida',
    M: 'Miranda',
    N: 'Monagas',
    O: 'Nueva Esparta',
    P: 'Portuguesa',
    R: 'Sucre',
    S: 'Táchira',
    T: 'Trujillo',
    U: 'Yaracuy',
    V: 'Zulia',
    W: 'Dependencias Federales',
    X: 'La Guaira',
    Y: 'Delta Amacuro',
    Z: 'Amazonas',
  }),
);
const VIEJOS_VE = new Map<string, string>([
  ['CAR', 'G'],
  ['ARA', 'D'],
  ['MER', 'L'],
  ['BOL', 'F'],
]);

export type ZonaConEstado = { id: string; pais: string; region: string | null };

/** El estado de una zona (`VE-G`), o null si no se sabe. */
export function estadoDeZona(z: ZonaConEstado): string | null {
  const pais = String(z.pais || '').toUpperCase();
  let region = String(z.region || '')
    .trim()
    .toUpperCase();
  if (pais === 'VE') {
    if (!region) region = /^VE-([A-Z]{3})-/.exec(String(z.id).toUpperCase())?.[1] ?? '';
    region = VIEJOS_VE.get(region) ?? region;
    return ESTADOS_VE.has(region) ? `VE-${region}` : null;
  }
  return pais && region ? `${pais}-${region}` : null;
}

/** El nombre del estado para la pantalla («Carabobo»); fuera de Venezuela, su código. */
export function nombreEstado(estado: string): string {
  const [pais, region = ''] = estado.split('-');
  return pais === 'VE' ? (ESTADOS_VE.get(region) ?? region) : region;
}

export type MarcaEstado = { gerente: string; por: string };

export async function leerGerentesPorEstado(db: D1Database): Promise<Record<string, MarcaEstado>> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_GERENTES_ESTADO)
    .first<{ valor: string }>();
  try {
    const v = JSON.parse(f?.valor ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, MarcaEstado>) : {};
  } catch {
    // Un valor roto no se adivina: se lee como «sin marcas» y queda en el registro.
    console.error('gerente del estado: la marca guardada no se pudo leer', f?.valor);
    return {};
  }
}

/** Las ciudades del estado que todavía no tienen Gerente pasan a esta persona. */
async function sumarCiudadesLibres(
  db: D1Database,
  estado: string,
  usuarioId: string,
  actorId: string,
): Promise<string[]> {
  const principal = await cargoDeUsuario(db, usuarioId);
  if (!principal) return [];
  const pais = estado.split('-')[0];
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, z.region FROM zonas z
        WHERE z.pais = ? AND NOT EXISTS (
          SELECT 1 FROM gerentes_zona g WHERE g.zona_id = z.id AND g.fin_en IS NULL)
        ORDER BY z.nombre`,
    )
    .bind(pais)
    .all<{ id: string; nombre: string; pais: string; region: string }>();
  const sumadas: string[] = [];
  for (const z of results) {
    if (estadoDeZona(z) !== estado) continue;
    // C-RELOJ-CENTRAL-O-ESTADO: con el estado en su propia base, la ciudad nueva se suma allá y no aquí.
    if ((await baseDeLaZona(db, z.id)) !== db) continue;
    try {
      await agregarZonaGerente(db, principal.id, z.id, actorId);
      sumadas.push(z.nombre);
    } catch (e) {
      // Otra persona la tomó en el mismo momento: esa ciudad ya tiene Gerente y se respeta.
      if (e instanceof ErrorDatos && e.estado === 409) continue;
      throw e;
    }
  }
  return sumadas;
}

/** El botón de la ficha: este Gerente pasa a ser el de todo su estado. */
export async function darleElEstado(db: D1Database, cargoId: string, actorId: string) {
  const g = await db
    .prepare(
      `SELECT g.usuario_id, z.id, z.pais, z.region FROM gerentes_zona g JOIN zonas z ON z.id = g.zona_id
        WHERE g.id = ? AND g.fin_en IS NULL`,
    )
    .bind(cargoId)
    .first<{ usuario_id: string; id: string; pais: string; region: string }>();
  if (!g) throw new ErrorDatos('Ese Gerente de Zona ya no tiene el cargo.', undefined, 404);
  const estado = estadoDeZona(g);
  if (!estado)
    throw new ErrorDatos(
      'Su ciudad no tiene el estado anotado. Anótalo en Zonas y vuelve a intentarlo.',
      undefined,
      409,
      'sin_estado',
    );
  const marcas = await leerGerentesPorEstado(db);
  const otro = new Map(Object.entries(marcas)).get(estado)?.gerente;
  if (otro && otro !== g.usuario_id && (await cargoDeUsuario(db, otro)))
    throw new ErrorDatos(
      `${nombreEstado(estado)} ya tiene su Gerente de todo el estado.`,
      undefined,
      409,
      'estado_ocupado',
    );
  const nuevas = { ...marcas, [estado]: { gerente: g.usuario_id, por: actorId } };
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_GERENTES_ESTADO, JSON.stringify(nuevas))
    .run();
  const sumadas = await sumarCiudadesLibres(db, estado, g.usuario_id, actorId);
  return { estado: nombreEstado(estado), sumadas };
}

/**
 * La vuelta de cada hora: las ciudades nuevas de un estado con Gerente de todo el estado nacen con él.
 * Sin marcas, una lectura y nada más.
 */
export async function asignarCiudadesPorEstado(db: D1Database): Promise<{ sumadas: number }> {
  const marcas = await leerGerentesPorEstado(db);
  let sumadas = 0;
  for (const [estado, m] of Object.entries(marcas))
    sumadas += (await sumarCiudadesLibres(db, estado, m.gerente, m.por)).length;
  return { sumadas };
}

/** Para la ficha del panel: de qué estado entero es Gerente cada persona. */
export async function estadosPorGerente(db: D1Database): Promise<Record<string, string>> {
  const marcas = await leerGerentesPorEstado(db);
  return Object.fromEntries(
    Object.entries(marcas).map(([estado, m]) => [m.gerente, nombreEstado(estado)]),
  );
}
