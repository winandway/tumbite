import { PAISES_CON_PLAZO, requisitosParaEmpezar } from '@tumbite/compartido';
import { ESQUEMA_FASE3 } from './esquemaFase3';
import { politicaDesdeConfig } from './plazoPapeles';

/**
 * C-PLAZO-PAPELES en la base (19 nov 2026, decisión de Richard) — todos los países, por configuración.
 *
 * El reparto de viajes no pregunta a TypeScript: usa la vista `conductores_elegibles` y los
 * disparadores de `habilitaciones`. Para que la base diga lo mismo que la app:
 *
 * 1. `politica_requisitos` guarda, por país, qué requisitos están exentos y cuáles se exigen «para
 *    empezar». Sale de la política del país (la de fábrica con lo que el equipo escribió encima) y se
 *    pone al día al arrancar con código nuevo y cada vez que el equipo cambia la política.
 * 2. La vista y los dos disparadores que la leen se cambian una sola vez en las bases que ya los
 *    tenían (`CREATE … IF NOT EXISTS` no reemplaza nada): se sueltan y se crean en un mismo lote.
 */

export const DISPARADORES_HABILITACION: readonly string[] = (
  [
    ['habilitaciones_exigen_requisitos', 'BEFORE UPDATE OF estado ON habilitaciones'],
    ['habilitaciones_exigen_requisitos_alta', 'BEFORE INSERT ON habilitaciones'],
  ] as const
).map(
  // C-HABILITAR-IGUAL-LETRERO (27 nov 2026, Richard): dentro de su plazo vigente, solo frena lo que
  // su país pide «para empezar»; es la misma regla de la vista y del letrero de la ficha.
  ([nombre, cuando]) => `CREATE TRIGGER IF NOT EXISTS ${nombre}
${cuando}
WHEN NEW.estado = 'aprobada' AND EXISTS (
  SELECT 1 FROM servicio_requisitos sr JOIN requisitos_def rd ON rd.requisito = sr.requisito
   WHERE sr.servicio_id = NEW.servicio_id AND sr.obligatorio = 1 AND rd.nivel = 'conductor'
     AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                       JOIN repartidores r ON r.usuario_id = NEW.conductor_id
                       JOIN zonas z ON z.id = r.zona_id
                      WHERE x.pais = z.pais AND x.requisito = sr.requisito AND x.regla = 'exento')
     AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                      WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                        AND pp.vence_en > datetime('now')
                        AND NOT EXISTS (SELECT 1 FROM politica_requisitos y
                                         WHERE y.pais = pp.pais AND y.requisito = sr.requisito
                                           AND y.regla = 'para_empezar'))
     AND NOT EXISTS (SELECT 1 FROM cumplimientos c
                      WHERE c.conductor_id = NEW.conductor_id AND c.vehiculo_id = ''
                        AND c.requisito = sr.requisito AND c.estado = 'aprobado'
                        AND (c.vence_en IS NULL OR c.vence_en > datetime('now'))))
BEGIN
  SELECT RAISE(ABORT, 'habilitacion_con_requisitos_faltantes');
END`,
);

const VISTA = ESQUEMA_FASE3.find((s) => s.includes('VIEW IF NOT EXISTS conductores_elegibles'));
const PIEZAS = [
  'conductores_elegibles',
  'habilitaciones_exigen_requisitos',
  'habilitaciones_exigen_requisitos_alta',
] as const;

/** Cambia la vista y los disparadores viejos por los que conocen el plazo. Devuelve si cambió algo. */
export async function rehacerElegibilidad(db: D1Database): Promise<boolean> {
  if (!VISTA) throw new Error('esquemaPlazo: falta la vista conductores_elegibles');
  const { results } = await db
    .prepare(
      `SELECT name, sql FROM sqlite_master WHERE name IN (${PIEZAS.map(() => '?').join(',')})`,
    )
    .bind(...PIEZAS)
    .all<{ name: string; sql: string | null }>();
  // C-CUENTA-PRUEBA (21 nov 2026): la vista sin «servicios_prueba» también se rehace.
  const viejas = results.filter(
    (r) =>
      !String(r.sql).includes('politica_requisitos') ||
      (r.name === 'conductores_elegibles' && !String(r.sql).includes('servicios_prueba')) ||
      // C-CARA-PARA-TRABAJAR (12 dic 2026): la vista que no exige la cara también se rehace.
      (r.name === 'conductores_elegibles' && !String(r.sql).includes('k.selfie')) ||
      // C-CEDULA-PARA-EMPEZAR (12 dic 2026): y la que no conoce la fecha de corte del documento.
      (r.name === 'conductores_elegibles' && !String(r.sql).includes('documento@')) ||
      // C-FOTO-VEHICULO-PARA-EMPEZAR (12 dic 2026): y la que no pide la foto del frente del vehículo.
      (r.name === 'conductores_elegibles' && !String(r.sql).includes('foto_vehiculo@')) ||
      // C-SEGURO-UNICO (12 dic 2026): y la que todavía pide el seguro de pasajeros como papel aparte.
      (r.name === 'conductores_elegibles' && !String(r.sql).includes('C-SEGURO-UNICO')) ||
      // C-HABILITAR-IGUAL-LETRERO (27 nov 2026): los disparadores sin el plazo también se rehacen.
      (r.name !== 'conductores_elegibles' && !String(r.sql).includes('plazo_papeles')),
  );
  // Lo que todavía no existe lo crea el arranque de siempre (schema.sql y asegurarFase3).
  if (!viejas.length) return false;
  await db.batch([
    db.prepare('DROP VIEW IF EXISTS conductores_elegibles'),
    db.prepare(VISTA),
    ...PIEZAS.slice(1).map((n) => db.prepare(`DROP TRIGGER IF EXISTS ${n}`)),
    ...DISPARADORES_HABILITACION.map((sql) => db.prepare(sql)),
  ]);
  console.warn('esquema: elegibilidad rehecha con el plazo de papeles (C-PLAZO-PAPELES)');
  return true;
}

/**
 * C-SEGURO-EN-PLAZO (23 nov 2026, Richard). El disparador que no deja aprobar un vehículo sin sus
 * papeles. C-PLAZO-SIN-TITULO (30 nov 2026, Richard): dentro del plazo vigente el registro no frena, y
 * el seguro tampoco si su país no lo pide para empezar; la moto se aprueba con el frente y la placa.
 * Es el mismo texto de schema.sql; las bases con el viejo lo cambian una sola vez al arrancar.
 */
export const DISPARADOR_APROBAR_VEHICULO = `CREATE TRIGGER IF NOT EXISTS vehiculos_aprobar_exige_documentos
BEFORE UPDATE OF estado ON vehiculos
WHEN NEW.estado = 'aprobado' AND OLD.estado = 'en_revision'
  AND NEW.tipo IN ('carro', 'moto', 'scooter')
  AND ((NOT EXISTS (SELECT 1 FROM vehiculo_documentos
                     WHERE vehiculo_id = NEW.id AND estado = 'aprobado' AND tipo = 'registro'
                       AND (vence_en IS NULL OR vence_en > datetime('now')))
        AND NOT EXISTS (SELECT 1 FROM plazo_papeles pr
                         WHERE pr.conductor_id = NEW.conductor_id AND pr.estado = 'en_plazo'
                           AND pr.vence_en > datetime('now')))
       OR (NOT EXISTS (SELECT 1 FROM vehiculo_documentos
                        WHERE vehiculo_id = NEW.id AND estado = 'aprobado' AND tipo = 'seguro'
                          AND (vence_en IS NULL OR vence_en > datetime('now')))
           AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                            WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                              AND pp.vence_en > datetime('now')
                              AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                                               WHERE x.pais = pp.pais AND x.requisito = 'seguro_vehiculo'
                                                 AND x.regla = 'para_empezar'))
           -- C-SEGURO-NO-FRENA-MOTO: país con plazo que no pide el seguro para empezar: va aparte.
           AND NOT EXISTS (SELECT 1 FROM repartidores rs JOIN zonas zs ON zs.id = rs.zona_id
                            WHERE rs.usuario_id = NEW.conductor_id
                              AND EXISTS (SELECT 1 FROM politica_requisitos y
                                           WHERE y.pais = zs.pais AND y.regla = 'para_empezar')
                              AND NOT EXISTS (SELECT 1 FROM politica_requisitos y
                                               WHERE y.pais = zs.pais AND y.requisito = 'seguro_vehiculo'
                                                 AND y.regla = 'para_empezar'))))
  AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                    JOIN repartidores r ON r.usuario_id = pp.conductor_id
                    JOIN ciudades_piloto cp ON cp.zona_id = r.zona_id
                   WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                     AND pp.vence_en > datetime('now'))
BEGIN
  SELECT RAISE(ABORT, 'vehiculo_sin_documentos_aprobados');
END`;

/**
 * C-CIUDAD-PILOTO (29 nov 2026, prueba piloto de Richard): las ciudades donde, dentro del plazo de
 * papeles, la moto se aprueba sin el título ni la póliza (basta la cédula, la cara y la moto con su
 * placa). La enciende y la apaga el equipo en Ciudades, con motivo y auditoría. Al vencer el plazo
 * rige lo de siempre. Es la misma tabla de schema.sql; aquí va por si el arranque llega antes.
 */
export const TABLA_CIUDADES_PILOTO = `CREATE TABLE IF NOT EXISTS ciudades_piloto (
  zona_id TEXT PRIMARY KEY REFERENCES zonas(id),
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  motivo TEXT NOT NULL,
  por TEXT NOT NULL
)`;

/** Cambia el disparador viejo de aprobar vehículos por el que conoce el plazo y la ciudad piloto. */
export async function rehacerAprobarVehiculo(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?")
    .bind('vehiculos_aprobar_exige_documentos')
    .first<{ sql: string | null }>();
  // C-CIUDAD-PILOTO: el que no conoce la ciudad piloto también se rehace (una sola vez).
  // C-PLAZO-SIN-TITULO: y el que todavía pide el título dentro del plazo (sin «plazo_papeles pr»).
  // C-SEGURO-NO-FRENA-MOTO: y el que todavía mira el seguro donde va aparte.
  if (
    f &&
    ['ciudades_piloto', 'plazo_papeles pr', 'C-SEGURO-NO-FRENA-MOTO'].every((x) =>
      String(f.sql).includes(x),
    )
  )
    return false;
  await db.batch([
    db.prepare(TABLA_CIUDADES_PILOTO),
    db.prepare('DROP TRIGGER IF EXISTS vehiculos_aprobar_exige_documentos'),
    db.prepare(DISPARADOR_APROBAR_VEHICULO),
  ]);
  console.warn('esquema: aprobar vehículos con el seguro dentro del plazo (C-SEGURO-EN-PLAZO)');
  return true;
}

type Regla = 'exento' | 'para_empezar';

/** C-CEDULA-PARA-EMPEZAR: la fila de `politica_requisitos` que lleva la fecha de corte del documento. */
export const PREFIJO_DOCUMENTO = 'documento@';
/** C-FOTO-VEHICULO-PARA-EMPEZAR: la fila que lleva la fecha de corte de la foto del vehículo. */
export const PREFIJO_FOTO_VEHICULO = 'foto_vehiculo@';

/** Las filas que la política de un país deja en `politica_requisitos`. */
export function reglasDePolitica(pais: string, valorConfig: string | null): [string, Regla][] {
  const p = politicaDesdeConfig(pais, valorConfig);
  const filas: [string, Regla][] = p.exentos.map((r) => [r, 'exento']);
  // Sin plazo no hay «para empezar»: todo se exige antes, como siempre.
  if (p.dias > 0) for (const r of requisitosParaEmpezar(p)) filas.push([r, 'para_empezar']);
  // C-CARA-PARA-TRABAJAR: la cara no es un requisito del catálogo (no la aprueba nadie: es una foto),
  // pero la vista del reparto tiene que saber que ese país la pide para empezar.
  if (p.dias > 0 && p.paraEmpezar.includes('cara')) filas.push(['cara', 'para_empezar']);
  // C-CEDULA-PARA-EMPEZAR: el documento subido, solo para los plazos que empiezan desde la fecha de
  // corte. La fecha viaja en el nombre («documento@AAAA-MM-DD HH:MM:SS») para que la vista la lea sin
  // cambiar la forma de la tabla.
  if (p.dias > 0 && p.documentoDesde)
    filas.push([`${PREFIJO_DOCUMENTO}${p.documentoDesde}`, 'para_empezar']);
  // C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente del vehículo, con su fecha de corte en el nombre.
  if (p.dias > 0 && p.fotoVehiculoDesde)
    filas.push([`${PREFIJO_FOTO_VEHICULO}${p.fotoVehiculoDesde}`, 'para_empezar']);
  return filas;
}

/**
 * Pone `politica_requisitos` igual a la política de cada país. Lee poco (la configuración de los
 * países y la tabla, que tiene un puñado de filas) y escribe SOLO la diferencia: cero filas si nada
 * cambió. `soloPais`: después de guardar la política de ese país.
 */
export async function sincronizarPoliticaRequisitos(
  db: D1Database,
  soloPais?: string,
): Promise<number> {
  const [cfg, hay, zonas] = await db.batch<{ a: string; b: string; c: string }>([
    db.prepare(
      "SELECT substr(clave, 6) AS a, valor AS b, '' AS c FROM config WHERE clave LIKE 'pais:%'",
    ),
    db.prepare('SELECT pais AS a, requisito AS b, regla AS c FROM politica_requisitos'),
    // C-CASCO-POR-HECHO: todo país con una zona queda con sus exentos escritos, aunque nunca haya
    // tenido política ni configuración (el casco del pasajero se da por hecho en todos).
    db.prepare("SELECT DISTINCT pais AS a, '' AS b, '' AS c FROM zonas WHERE pais IS NOT NULL"),
  ]);
  const guardado = new Map((cfg?.results ?? []).map((f) => [f.a.toUpperCase(), f.b]));
  const paises = soloPais
    ? [soloPais.toUpperCase()]
    : [
        ...new Set([
          ...PAISES_CON_PLAZO,
          ...guardado.keys(),
          ...(zonas?.results ?? []).map((f) => String(f.a).toUpperCase()),
        ]),
      ];
  const quiero = new Set<string>();
  for (const pais of paises)
    for (const [req, regla] of reglasDePolitica(pais, guardado.get(pais) ?? null))
      quiero.add(`${pais}|${req}|${regla}`);
  const tengo = new Set(
    (hay?.results ?? []).filter((f) => paises.includes(f.a)).map((f) => `${f.a}|${f.b}|${f.c}`),
  );
  const cambios = [
    ...[...quiero]
      .filter((k) => !tengo.has(k))
      .map((k) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO politica_requisitos (pais, requisito, regla) VALUES (?, ?, ?)',
          )
          .bind(...k.split('|')),
      ),
    ...[...tengo]
      .filter((k) => !quiero.has(k))
      .map((k) =>
        db
          .prepare('DELETE FROM politica_requisitos WHERE pais = ? AND requisito = ? AND regla = ?')
          .bind(...k.split('|')),
      ),
  ];
  if (cambios.length) await db.batch(cambios);
  return cambios.length;
}

/**
 * C-CEDULA-PARA-EMPEZAR (12 dic 2026, Richard: «de aquí para adelante podemos pedirle la cédula a los
 * nuevos… no quiero que se tumbe nada») — Venezuela. La fecha de corte NO va escrita en el código: se
 * pone UNA vez, al arrancar con este código, en la configuración del país («plazoPapeles.documentoDesde»),
 * con el momento de la publicación. Desde ahí el equipo la cambia o la quita en Configuración.
 *
 * - Solo en los países de la lista y solo si el país ya tiene su configuración guardada (una base
 *   recién creada no tiene nada que cortar: ahí la pone el equipo).
 * - No pisa una fecha ya escrita ni toca una configuración dañada.
 * - Los plazos que empezaron antes del corte no cambian: cero conductores en pausa por esto.
 */
export const PAISES_DOCUMENTO_PARA_NUEVOS: readonly string[] = ['VE'];
export const CLAVE_CORTE_DOCUMENTO = 'cedula-para-empezar:corte:1';

export async function sembrarCorteDocumento(db: D1Database, ahora = new Date()): Promise<boolean> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_CORTE_DOCUMENTO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return false;
  const corte = ahora.toISOString().slice(0, 19).replace('T', ' ');
  const puestos: string[] = [];
  for (const pais of PAISES_DOCUMENTO_PARA_NUEVOS) {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(`pais:${pais}`)
      .first<{ valor: string }>();
    if (!f) continue;
    let guardado: Record<string, unknown>;
    try {
      guardado = JSON.parse(f.valor) as Record<string, unknown>;
    } catch {
      continue;
    }
    const politica = politicaDesdeConfig(pais, f.valor);
    if (politica.dias <= 0 || (politica.documentoDesde && politica.fotoVehiculoDesde)) continue;
    await db
      .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
      .bind(
        JSON.stringify({
          ...guardado,
          plazoPapeles: {
            ...politica,
            documentoDesde: politica.documentoDesde ?? corte,
            // C-FOTO-VEHICULO-PARA-EMPEZAR: la misma fecha de la publicación, con la misma siembra.
            fotoVehiculoDesde: politica.fotoVehiculoDesde ?? corte,
          },
        }),
        `pais:${pais}`,
      )
      .run();
    await sincronizarPoliticaRequisitos(db, pais);
    puestos.push(pais);
  }
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(JSON.stringify({ hecha: true, corte, paises: puestos }), CLAVE_CORTE_DOCUMENTO)
    .run();
  return puestos.length > 0;
}
