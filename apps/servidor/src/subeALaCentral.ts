/* eslint-disable security/detect-unsafe-regex -- anclada al inicio; el SQL es del propio código */
/**
 * C-ESTADO-ESCRIBE-GLOBAL-SUBE (1 ene 2027, antes de mudar Carabobo) — Venezuela. Lo que es de toda la
 * plataforma (zonas, rutas con precio, tarifas, regalos por ciudad…) lo MANDA la central y la réplica lo
 * copia a cada estado. Pero a veces lo escribe alguien que trabaja en la base de su estado: el Gerente
 * cambia su lista de precios, el reloj del estado apaga un regalo que llenó su cupo. Escrito solo en el
 * estado, la réplica siguiente lo devolvía a como estaba: el precio aprobado dejaba de cobrarse y el
 * regalo lleno volvía a encenderse.
 *
 * Aquí: la escritura se hace en el estado en un solo lote con la foto de la tabla antes y después, y lo
 * que cambió (solo eso, columna por columna) se escribe en la central en el acto. Una columna solo se
 * pisa si la central todavía tenía el valor de antes: nunca se deshace algo que el equipo cambió a la vez.
 * Si la central no lo acepta, la persona ve el error y la réplica deja el estado como estaba.
 */

/** Las tablas globales que también se escriben desde un estado. De los padres a los hijos. */
export const SUBEN_A_LA_CENTRAL = [
  'zonas',
  'tarifas_viaje',
  'rutas_precio_zona',
  'rutas_precio_noche',
  'rutas_precio_madrugada',
  'lugares_propios',
  'tabulador_salidas',
  'tabulador_nucleo',
  'tabulador_exacto_servicio',
  'metodos_pago_zona',
  'agentes_ciudad',
  'campana_cupos',
  'fundador_zonas',
  'fundador_convocatorias',
  'metas_bono',
  'regalo_comercio_nuevo',
  'regalo_conductor_nuevo',
  'rewards_presupuesto',
  'saldo_reglas_regalo',
] as const;

// Una semilla (`INSERT OR IGNORE`) corre en cada base y nunca sube: la central ya tiene la suya.
const ESCRIBE =
  /^\s*(?:INSERT\s+(?:OR\s+(?!IGNORE)\w+\s+)?INTO|REPLACE\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+["`]?([a-z_0-9]+)/i;

/** La tabla global que escribe esta sentencia, si es de las que suben. */
export function tablaQueSube(sql: string): string | null {
  const t = ESCRIBE.exec(sql)?.[1]?.toLowerCase() ?? '';
  return (SUBEN_A_LA_CENTRAL as readonly string[]).includes(t) ? t : null;
}

type Fila = Record<string, unknown>;
const leer = (f: Fila, k: string): unknown => Reflect.get(f, k) ?? null;

async function escribirEnLaCentral(
  central: D1Database,
  tabla: string,
  antes: Fila[],
  despues: Fila[],
): Promise<D1PreparedStatement[]> {
  const [info, fks] = await central.batch([
    central.prepare('SELECT name, pk, "notnull" AS nn FROM pragma_table_info(?)').bind(tabla),
    central
      .prepare(
        `SELECT "from" AS col, COALESCE("to", 'id') AS hacia FROM pragma_foreign_key_list(?) WHERE "table" = 'usuarios'`,
      )
      .bind(tabla),
  ]);
  const cols = (info?.results ?? []) as { name: string; pk: number; nn: number }[];
  const llave = cols.filter((c) => c.pk > 0).map((c) => c.name);
  if (!llave.length) throw new Error(`C-ESTADO-ESCRIBE-GLOBAL-SUBE: ${tabla} no tiene llave`);
  const clave = (f: Fila) => JSON.stringify(llave.map((k) => leer(f, k)));
  const previas = new Map(antes.map((f) => [clave(f), f]));
  const nuevas = new Map(despues.map((f) => [clave(f), f]));
  const columnas = cols.map((c) => c.name);

  const cambios = [...nuevas].flatMap(([k, f]) => {
    const vieja = previas.get(k);
    const distintas = vieja
      ? columnas.filter((c) => c in f && leer(f, c) !== leer(vieja, c))
      : columnas.filter((c) => c in f);
    return distintas.length ? [{ f, vieja, distintas }] : [];
  });
  const quitadas = [...previas].filter(([k]) => !nuevas.has(k)).map(([, f]) => f);

  // Quién lo hizo (una cuenta que vive solo en el estado) no viaja: en la central su llave fallaría.
  const deCuenta = ((fks?.results ?? []) as { col: string }[]).map((x) => x.col);
  const nombradas = [
    ...new Set(
      cambios.flatMap(({ f, distintas }) =>
        distintas.filter((c) => deCuenta.includes(c)).map((c) => leer(f, c)),
      ),
    ),
  ].filter((v) => v !== null);
  const conocidas = new Set(
    nombradas.length
      ? (
          await central
            .prepare('SELECT id FROM usuarios WHERE id IN (SELECT value FROM json_each(?))')
            .bind(JSON.stringify(nombradas))
            .all<{ id: string }>()
        ).results.map((x) => x.id)
      : [],
  );
  const obligatoria = new Set(cols.filter((c) => c.nn).map((c) => c.name));
  const valor = (f: Fila, c: string) => {
    const v = leer(f, c);
    return deCuenta.includes(c) && !obligatoria.has(c) && !conocidas.has(v as string) ? null : v;
  };

  const sentencias: D1PreparedStatement[] = quitadas.map((f) =>
    central
      .prepare(`DELETE FROM "${tabla}" WHERE ${llave.map((k) => `"${k}" IS ?`).join(' AND ')}`)
      .bind(...llave.map((k) => leer(f, k))),
  );
  // Lo que cambió va antes que lo nuevo: cerrar la tarifa vieja antes de abrir la otra (una sola activa).
  const enOrden = [...cambios.filter((x) => x.vieja), ...cambios.filter((x) => !x.vieja)];
  for (const { f, vieja, distintas } of enOrden) {
    if (!vieja) {
      sentencias.push(
        central
          .prepare(
            `INSERT INTO "${tabla}" (${distintas.map((c) => `"${c}"`).join(', ')})
             VALUES (${distintas.map(() => '?').join(', ')})
             ON CONFLICT (${llave.map((k) => `"${k}"`).join(', ')}) DO NOTHING`,
          )
          .bind(...distintas.map((c) => valor(f, c))),
      );
      continue;
    }
    for (const c of distintas)
      sentencias.push(
        central
          .prepare(
            `UPDATE "${tabla}" SET "${c}" = ? WHERE ${llave.map((k) => `"${k}" IS ?`).join(' AND ')}${
              deCuenta.includes(c) ? '' : ` AND "${c}" IS ?`
            }`,
          )
          .bind(
            valor(f, c),
            ...llave.map((k) => leer(f, k)),
            ...(deCuenta.includes(c) ? [] : [leer(vieja, c)]),
          ),
      );
  }
  return sentencias;
}

/**
 * Corre las sentencias en el estado (un solo lote, como siempre) y sube lo que cambió de las tablas
 * globales. Devuelve los resultados de las sentencias, en su orden.
 */
export async function escribirYSubir(
  estado: D1Database,
  central: D1Database,
  sentencias: D1PreparedStatement[],
  tablas: ReadonlySet<string>,
): Promise<D1Result[]> {
  const suben = SUBEN_A_LA_CENTRAL.filter((t) => tablas.has(t));
  const foto = () => suben.map((t) => estado.prepare(`SELECT * FROM "${t}"`));
  const r = await estado.batch([...foto(), ...sentencias, ...foto()]);
  const n = suben.length;
  const aCentral: D1PreparedStatement[] = [];
  for (const [i, t] of suben.entries())
    aCentral.push(
      ...(await escribirEnLaCentral(
        central,
        t,
        (r.at(i)?.results ?? []) as Fila[],
        (r.at(n + sentencias.length + i)?.results ?? []) as Fila[],
      )),
    );
  if (aCentral.length) await central.batch(aCentral);
  return r.slice(n, n + sentencias.length);
}
