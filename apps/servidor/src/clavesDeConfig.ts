/**
 * C-CONFIG-CON-DESTINO (1 ene 2027, antes de mudar Carabobo) — Venezuela. Qué le pasa a cada clave de
 * `config` cuando un estado atiende desde su base. Cada clave del código está en UNA de estas listas o en
 * `CONFIG_GLOBAL` (lo que el equipo decide: la réplica lo copia siempre). Una clave nueva sin apuntar
 * pone en rojo `clavesDeConfig.test.ts`.
 */

/**
 * Trabajos de una sola vez que ya corrieron en la central sobre las cuentas de hoy. El estado recibe la
 * marca ANTES que las cuentas: sin ella, su reloj repetiría la reparación (o el regalo) sobre gente a la
 * que ya se le hizo.
 */
export const CONFIG_MARCAS: readonly RegExp[] = [
  /^reparacion:/,
  /^semilla:/,
  /^migracion:/,
  /^ciudades_catalogo:semilla:/,
  /^relectura_(atrasadas|placas):/,
  /^(puntos_migrados|puntos_tarifa_servicio_al_dia|saldo_lotes_migracion|resumen_catalogo)$/,
  /^(rastro:relleno|reparto_por_ciudad_hecho|corte_reservas_colgadas)$/,
  /^(bienvenida_rescate_8dic|regalo_conductor_ve_un_dolar)$/,
  /^verificacion:(destrabe_pedidos_corte|pedidas_expediente_anotadas)$/,
  /^gerentes:ultima_semana_liquidada$/,
  /^avisos_generales_novedades$/,
  // Lo que Camila aprendió hasta hoy: el estado arranca con eso y sigue aprendiendo con lo suyo.
  /^camila2?$/,
];

/** Ajustes atados a UNA fila que se muda (su última parte es el id): viajan con ella, ida y vuelta. */
export const CONFIG_DE_UNA_FILA: readonly RegExp[] = [
  /^tabulador_(flota|operaciones):/,
  /^flex_(ubicacion_auto|bloques_abiertos):/,
  /^connect_enlace:/,
];

/**
 * Pedidos que el equipo (o un guion) deja por ciudad y el reloj atiende. Los tiene que atender el reloj de
 * la base donde vive esa ciudad: la entrada los pasa a su estado antes de la vuelta.
 */
export const CONFIG_COLA_DE_ZONA: readonly RegExp[] = [/^zona_activar:/, /^espera_pedida:/];

/** Marcas y memorias de la base que las escribió: cada base lleva la suya y ninguna viaja. */
export const CONFIG_DE_CADA_BASE: readonly RegExp[] = [
  /_marca$|_periodicas$/,
  /_cursor(_|$)/,
  /^puntos_cursor_libro$/,
  /^respaldo_/,
  /^aserto_de_la_vuelta$/,
  /^esquema_huella$/,
  /^populares:/,
  /^avisos_fallos:/,
  /^celdas_en_/,
  /^mudanza_generacion$/,
  /^vista_previa_base$/,
  /^espera_ultimo_paso$/,
  /^camila_(driver_turno|problemas)$/,
  /^estado_(avisos|publicaciones)$/,
  /^(fin|retiros)_conciliacion$/,
  /^whatsapp_calidad$/,
  /^comida_abierta_avisada:/,
  /^camiones_sin_comision:/,
  /^ia_/,
  /^retiro:/,
  /^buscador-/,
];

/** El id de la fila a la que pertenece una clave de `CONFIG_DE_UNA_FILA`. */
export const filaDeLaClave = (clave: string) => clave.slice(clave.indexOf(':') + 1);

type Par = { clave: string; valor: string };
const leerTodas = async (db: D1Database) =>
  (await db.prepare('SELECT clave, valor FROM config').all<Par>()).results;
const poner = (db: D1Database, filas: Par[]) =>
  db
    .prepare(
      `INSERT INTO config (clave, valor) SELECT json_extract(value, '$.clave'), json_extract(value, '$.valor')
         FROM json_each(?) WHERE true ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(JSON.stringify(filas));

/** Las marcas de una sola vez, de la central al estado que se va a mudar. */
export async function copiarMarcasDeConfig(central: D1Database, celda: D1Database) {
  const filas = (await leerTodas(central)).filter((f) =>
    CONFIG_MARCAS.some((r) => r.test(f.clave)),
  );
  if (filas.length) await poner(celda, filas).run();
  return filas.length;
}

/** Los ajustes atados a las filas que se mudan (`ids`), del origen al destino. */
export async function copiarConfigDeFilas(
  origen: D1Database,
  destino: D1Database,
  ids: ReadonlySet<string>,
) {
  const filas = (await leerTodas(origen)).filter(
    (f) => CONFIG_DE_UNA_FILA.some((r) => r.test(f.clave)) && ids.has(filaDeLaClave(f.clave)),
  );
  if (filas.length) await poner(destino, filas).run();
  return filas.length;
}

/**
 * Pasa a cada estado encendido los pedidos por ciudad que esperan en la central. Primero se escribe en el
 * estado y después se quita de la central: si se corta en medio, el pedido se repite (es idempotente),
 * nunca se pierde. Sin pedidos, una lectura por el índice de la llave.
 */
export async function pasarColasDeZona(
  central: D1Database,
  baseDe: (zonaId: string) => Promise<D1Database | null>,
): Promise<number> {
  const { results } = await central
    .prepare(
      `SELECT clave, valor FROM config WHERE (clave >= 'zona_activar:' AND clave < 'zona_activar;')
          OR (clave >= 'espera_pedida:' AND clave < 'espera_pedida;')`,
    )
    .all<Par>();
  let pasadas = 0;
  for (const f of results) {
    const destino = await baseDe(filaDeLaClave(f.clave));
    if (!destino) continue;
    await poner(destino, [f]).run();
    await central
      .prepare('DELETE FROM config WHERE clave = ? AND valor = ?')
      .bind(f.clave, f.valor)
      .run();
    pasadas++;
  }
  return pasadas;
}
