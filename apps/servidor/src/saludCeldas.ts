import { type Celda, baseDeCelda, celdaDeZona, envDeDestino, listaEncendidas } from './celdas';
import type { Env } from './env';
import { almacenDeCopias, estadoCopia, ultimaCopiaCompleta } from './copiaBase';

/**
 * C-BASE-POR-PAIS (fase 2, 15 dic 2026): la salud de CADA base encendida, en `/datos/salud`. Por base:
 * si responde, cuántas tablas tiene frente a la central (el esquema llegó entero), su último respaldo,
 * cuántas cuentas viven allí y cuántas de ellas tienen su zona en OTRO estado. Eso último es un aviso,
 * no un error: una persona que se mudó de Carabobo a Aragua sigue en su base de origen (como en los
 * grandes, la cuenta no se muda sola); un número alto pide revisar la mudanza. El catálogo de zonas
 * viene entero en cada base y no cuenta. Solo conteos y códigos de celda: nada de personas.
 */
export type SaludCelda = {
  celda: Celda;
  responde: boolean;
  tablas: number;
  cuentas: number;
  ultimoRespaldo: string | null;
  respaldo: 'ok' | 'atrasado' | 'pendiente';
  cuentasDeOtroEstado: number;
};

export async function saludDeCeldas(
  env: Env,
): Promise<{ estado: 'ok' | 'error'; celdas: SaludCelda[] } | null> {
  const lista = listaEncendidas(env);
  if (!lista.length) return null;
  const central = env.DB_CENTRAL ?? env.DB;
  const tablasCentral = central
    ? ((
        await central
          .prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'")
          .first<{ n: number }>()
          .catch(() => null)
      )?.n ?? 0)
    : 0;
  const celdas = await Promise.all(
    lista.map(async (celda): Promise<SaludCelda> => {
      const db = baseDeCelda(env, celda);
      const vacia: SaludCelda = {
        celda,
        responde: false,
        tablas: 0,
        cuentas: 0,
        ultimoRespaldo: null,
        respaldo: 'pendiente',
        cuentasDeOtroEstado: 0,
      };
      if (!db) return vacia;
      try {
        const [t, u, z] = await db.batch([
          db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'"),
          db.prepare("SELECT count(*) AS n FROM usuarios WHERE clave_hash <> '!reflejo'"),
          db.prepare(
            `SELECT u.zona_id AS id, z.region AS region, count(*) AS n FROM usuarios u
               LEFT JOIN zonas z ON z.id = u.zona_id
              WHERE u.clave_hash <> '!reflejo' AND u.zona_id IS NOT NULL GROUP BY u.zona_id LIMIT 500`,
          ),
        ]);
        // C-COPIA-A-SU-HORA por estado: la última copia COMPLETA en la carpeta del estado (la decide
        // `almacenDeCopias`). Sin ninguna todavía (recién mudado) es «pendiente», no rojo; más de 25
        // horas sin una, «atrasado».
        const destino = envDeDestino(env, { sesion: null, datos: celda });
        const almacen = 'env' in destino ? almacenDeCopias(destino.env) : undefined;
        const copia = almacen ? await ultimaCopiaCompleta(almacen).catch(() => null) : null;
        const ultimo = copia?.terminada ?? null;
        const respaldo: SaludCelda['respaldo'] =
          !almacen || !copia ? 'pendiente' : estadoCopia(copia) === 'ok' ? 'ok' : 'atrasado';
        const zonas = (z?.results ?? []) as { id: string; region: string | null; n: number }[];
        return {
          celda,
          responde: true,
          tablas: Number((t?.results?.[0] as { n?: number } | undefined)?.n ?? 0),
          cuentas: Number((u?.results?.[0] as { n?: number } | undefined)?.n ?? 0),
          ultimoRespaldo: ultimo,
          respaldo,
          cuentasDeOtroEstado: zonas
            .filter((x) => celdaDeZona(x.id, x.region) !== celda)
            .reduce((s, x) => s + Number(x.n), 0),
        };
      } catch (e) {
        console.error(`salud: la base de ${celda} no responde`, e);
        return vacia;
      }
    }),
  );
  const mal = celdas.some(
    (x) =>
      !x.responde || (tablasCentral > 0 && x.tablas < tablasCentral) || x.respaldo === 'atrasado',
  );
  return { estado: mal ? 'error' : 'ok', celdas };
}
