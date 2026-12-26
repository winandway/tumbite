import { type Idioma, idiomaDeCiudad } from '@tumbite/compartido';

/**
 * C-ZONA-IDIOMA (26 dic 2026, Gerencia) — todos los países. En qué idioma se le escribe a una persona de
 * esa ciudad que NO tiene idioma propio: no tiene cuenta todavía, o la registró el equipo y ella no ha
 * elegido. Es la ÚNICA puerta del servidor para eso (regla en `idiomaDeCiudad`, compartido): nadie pone
 * `'es'` fijo ni lee `zonas.idioma` por su lado. El idioma de la persona siempre manda.
 */
export async function idiomaDeZona(
  db: D1Database,
  zonaId: string | null | undefined,
): Promise<Idioma> {
  const z = zonaId
    ? await db
        .prepare('SELECT pais, idioma FROM zonas WHERE id = ?')
        .bind(zonaId)
        .first<{ pais: string; idioma: string | null }>()
    : null;
  // Una ciudad que no está en esta base: el país va en las dos primeras letras de su código.
  return idiomaDeCiudad(z ?? { pais: (zonaId ?? '').slice(0, 2) });
}

/** El idioma propio si lo tiene; si no, el de su ciudad. */
export async function idiomaPropioODeZona(
  db: D1Database,
  propio: string | null | undefined,
  zonaId: string | null | undefined,
): Promise<Idioma> {
  return propio === 'en' || propio === 'es' ? propio : idiomaDeZona(db, zonaId);
}
