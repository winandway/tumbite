import { formatearFechaHora } from '@tumbite/compartido';

export type Cuando = (utc: string | null | undefined) => string;

/**
 * La hora como la vive la gente de esa ciudad — todos los países. La base guarda la hora universal: dicha tal
 * cual, un viaje de las 9:42 a. m. salía «a las 13:42» en lo que lee un Gerente (visto el 31 dic 2026).
 */
export async function horaDe(
  db: D1Database,
  zonaId: string,
  idioma: 'es' | 'en' = 'es',
  estilo: 'fecha_hora' | 'fecha_hora_larga' = 'fecha_hora',
): Promise<Cuando> {
  const zona = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<string>('zona_horaria');
  return (utc) =>
    utc
      ? `${formatearFechaHora(Date.parse(`${utc.replace(' ', 'T').slice(0, 19)}Z`), {
          idioma,
          estilo,
          formato: '12',
          zona: zona ?? 'UTC',
        })}${zona ? '' : ' (UTC)'}`
      : '';
}
