import {
  type MotivoTelefono,
  datosPais,
  leerTelefono,
  paisUnicoDelCelular,
  telefonoCanonico,
} from '@tumbite/compartido';
import { cobertura } from './territorio';

/**
 * C-ID-DEL-PAIS y C-PAIS-DE-LA-CUENTA (21 nov 2026, caso del primer líder real de El Vigía).
 *
 * Lo que pasó: su cuenta nació sin ciudad, la fila de conductor cayó en Miami (el valor por defecto
 * de la tabla) y de ahí salieron tres fallos a la vez: su ID «US-MIA-000019», su plazo de 30 días sin
 * abrir (Estados Unidos no tiene plazo) y su celular «0424…» guardado sin el código de su país.
 *
 * La regla ahora: el país y la ciudad de un conductor salen de datos REALES (la invitación con que
 * entró, la ciudad que eligió, su primera ubicación dentro de una zona o el código de su celular),
 * nunca del valor por defecto. Sin ciudad real todavía no hay ID: se le da en cuanto se sabe.
 */

/**
 * El valor por defecto de la columna `repartidores.zona_id` (no se puede quitar en SQLite sin rehacer la
 * tabla). Para el sistema NO es una ciudad: una fila con este valor y sin ubicación ni elección es una
 * cuenta «sin zona», que el equipo ve con su aviso en el panel (C-SIN-ZONA-VISIBLE).
 */
export const ZONA_POR_DEFECTO_TABLA = 'US-FL-MIAMI';

/**
 * La zona real del conductor en SQL (alias `u` = usuarios, `r` = repartidores): la de su ficha solo
 * si salió de una ubicación o de su elección; si no, la de su cuenta (la elegida o la de su
 * invitación). NULL si todavía no se sabe.
 */
const filaConZonaReal = (r: string) =>
  `${r}.ubicacion_en IS NOT NULL OR ${r}.ciudad_elegida_en IS NOT NULL OR ${r}.zona_id <> '${ZONA_POR_DEFECTO_TABLA}'`;
export const zonaRealSql = (r = 'r', u = 'u') =>
  `COALESCE(CASE WHEN ${filaConZonaReal(r)} THEN ${r}.zona_id END, ${u}.zona_id)`;
export const ZONA_REAL_SQL = zonaRealSql();

/**
 * C-ZONA-REAL-EN-CONTEOS (6 dic 2026) — todos los países. La zona de UNA persona cuando hace falta
 * una aunque no tenga ciudad real: la real y, si no hay, la de su fila (lo que antes daba
 * `COALESCE(r.zona_id, u.zona_id)`, que con la fila en el valor por defecto decía Miami a un
 * conductor cuya cuenta es de otra ciudad).
 */
export const zonaDeLaFichaSql = (r = 'r', u = 'u') =>
  `COALESCE(${zonaRealSql(r, u)}, ${r}.zona_id)`;

/**
 * C-ZONA-REAL-EN-CONTEOS: «la zona real del conductor es `zona`», partida en sus dos mitades para
 * que cada una use su índice al contar por ciudad (un OR entre dos tablas obliga a recorrerlas):
 *  - `porFicha`: la fila tiene ciudad real (ubicación, elección o puesta por el equipo) y es esa
 *    (índice `repartidores_zona_*`);
 *  - `porCuenta`: la fila no tiene ciudad real y la cuenta es de esa ciudad (índice
 *    `usuarios_rol_zona`; por eso exige `rol = 'repartidor'`).
 * Una consulta que cuenta conductores de una zona suma (o une con OR entre EXISTS) las dos mitades:
 * nunca `r.zona_id = zona` sola (candado en `zonaRealEnConteos.test.ts`).
 */
export const conductorEnZonaSql = (zona: string, r = 'r', u = 'u') => ({
  porFicha: `${r}.zona_id = ${zona} AND (${filaConZonaReal(r)})`,
  porCuenta: `${u}.rol = 'repartidor' AND ${u}.zona_id = ${zona} AND ((${filaConZonaReal(r)}) AND ${r}.zona_id IS NOT NULL) IS NOT 1`,
});

/**
 * C-ZONA-REAL-EN-CONTEOS: cuántos conductores tiene `zona` por su zona real (cada mitad con su
 * índice). `extra` se suma a las dos mitades (empieza con « AND »; alias `d` y `u`).
 */
export const contarConductoresEnZonaSql = (zona: string, extra = '') => {
  const m = conductorEnZonaSql(zona, 'd', 'u');
  return `((SELECT COUNT(*) FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id WHERE ${m.porFicha}${extra})
    + (SELECT COUNT(*) FROM usuarios u JOIN repartidores d ON d.usuario_id = u.id WHERE ${m.porCuenta}${extra}))`;
};

/**
 * C-ZONA-REAL-EN-CONTEOS: los ids de los conductores cuya zona real es `zona`, como subconsulta para
 * `x.usuario_id IN (…)` (cada mitad con su índice; nunca recorre todos los conductores). Con `?`
 * sin número, `zona` se enlaza DOS veces.
 */
export const idsConductoresEnZonaSql = (zona: string) => {
  const m = conductorEnZonaSql(zona, 'rz', 'uz');
  return `SELECT rz.usuario_id FROM repartidores rz WHERE ${m.porFicha}
    UNION ALL SELECT uz.id FROM usuarios uz JOIN repartidores rz ON rz.usuario_id = uz.id WHERE ${m.porCuenta}`;
};

/** Las dos mitades unidas en una sola condición (para filtrar UNA fila ya elegida por otro índice). */
export const conductorEnZonaUnaSql = (zona: string, r = 'r', u = 'u') => {
  const { porFicha, porCuenta } = conductorEnZonaSql(zona, r, u);
  return `((${porFicha}) OR (${porCuenta}))`;
};

/**
 * La zona con que se decide algo del conductor (su país, sus papeles, sus servicios): la real, y si
 * todavía no hay, la de su fila (y la ciudad por defecto solo como último recurso de una consulta).
 */
export const ZONA_CONDUCTOR_SQL = `COALESCE(${ZONA_REAL_SQL}, r.zona_id, 'US-FL-MIAMI')`;

/**
 * C-REGISTRO-TODO-EL-PAIS (25 nov 2026; Venezuela y Estados Unidos): el PAÍS con que se decide algo
 * del conductor (sus papeles, su perfil de pasajeros, su edad mínima, su plazo). El de su zona real; si
 * todavía no tiene (cuenta en espera de su ciudad), el país donde vive (`usuarios.lugar_pais`); y solo
 * sin ninguna de las dos, el de su fila (lo de siempre). `z` es el alias de la zona ya unida con
 * ZONA_CONDUCTOR_SQL. Así al de Maracaibo se le piden los papeles de Venezuela aunque Maracaibo no
 * tenga zona, sin inventarle una ciudad: sigue sin ID y sin viajes hasta que abra su ciudad.
 */
export const paisConLugarSql = (z = 'z', r = 'r', u = 'u') =>
  `COALESCE(CASE WHEN ${zonaRealSql(r, u)} IS NULL THEN ${u}.lugar_pais END, ${z}.pais)`;
export const PAIS_CONDUCTOR_SQL = paisConLugarSql();

export type ZonaReal = {
  zonaId: string;
  pais: string;
  nombre: string;
  codigoCiudad: string | null;
};

export async function zonaRealDe(db: D1Database, usuarioId: string): Promise<ZonaReal | null> {
  const f = await db
    .prepare(
      `SELECT z.id, z.pais, z.nombre, z.codigo_ciudad FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         JOIN zonas z ON z.id = ${ZONA_REAL_SQL}
        WHERE u.id = ?`,
    )
    .bind(usuarioId)
    .first<{ id: string; pais: string; nombre: string; codigo_ciudad: string | null }>();
  return f
    ? { zonaId: f.id, pais: f.pais.toUpperCase(), nombre: f.nombre, codigoCiudad: f.codigo_ciudad }
    : null;
}

/** MIA, NOV, ELV… Si la zona no tiene código, se arma con las 3 primeras letras del nombre. */
export function codigoCiudad(z: { codigo_ciudad?: string | null; nombre: string }): string {
  if (z.codigo_ciudad) return z.codigo_ciudad.toUpperCase();
  const limpio = z.nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  return (limpio + 'XXX').slice(0, 3);
}

/** «VE-ELV»: el comienzo del ID de los conductores de una zona. */
export function prefijoCodigo(z: { pais: string; nombre: string; codigoCiudad: string | null }) {
  return `${z.pais.toUpperCase().slice(0, 2)}-${codigoCiudad({ codigo_ciudad: z.codigoCiudad, nombre: z.nombre })}`;
}

/** Pide el siguiente número de la zona (sube de uno en uno, sin choques) y arma el ID. */
export async function siguienteCodigo(db: D1Database, prefijo: string): Promise<string | null> {
  const c = await db
    .prepare(
      'INSERT INTO contadores (clave, n) VALUES (?, 1) ON CONFLICT(clave) DO UPDATE SET n = n + 1 RETURNING n',
    )
    .bind(`repartidor:${prefijo}`)
    .first<{ n: number }>();
  return c?.n ? `${prefijo}-${String(c.n).padStart(6, '0')}` : null;
}

/**
 * Le da al conductor su ID si todavía no lo tiene, o se lo corrige si quedó con el país equivocado.
 * - Sin zona real: no hay ID todavía (nunca uno de Miami por defecto).
 * - Con un ID de otro país (US-MIA… siendo de Venezuela): ID nuevo de su país y ciudad; el viejo
 *   queda en `codigos_repartidor_anteriores` y sigue encontrándose en el buscador.
 * Un cambio de ciudad dentro del mismo país no toca el ID (lo cambia el equipo, con su registro).
 */
export async function asegurarCodigoRepartidor(
  db: D1Database,
  usuarioId: string,
): Promise<string | null> {
  const ficha = await db
    .prepare('SELECT codigo FROM repartidores WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ codigo: string | null }>();
  if (!ficha) return null;
  const zona = await zonaRealDe(db, usuarioId);
  if (!zona) return ficha.codigo;
  if (ficha.codigo && ficha.codigo.slice(0, 2).toUpperCase() === zona.pais) return ficha.codigo;
  const prefijo = prefijoCodigo(zona);
  for (let intento = 0; intento < 3; intento++) {
    const codigo = await siguienteCodigo(db, prefijo);
    if (!codigo) return ficha.codigo;
    const anterior = ficha.codigo;
    const sentencias = [
      db
        .prepare('UPDATE repartidores SET codigo = ?1 WHERE usuario_id = ?2 AND codigo IS ?3')
        .bind(codigo, usuarioId, anterior),
    ];
    if (anterior)
      sentencias.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO codigos_repartidor_anteriores (codigo, usuario_id, motivo)
             SELECT ?1, ?2, 'pais_equivocado' WHERE EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?2 AND codigo = ?3)`,
          )
          .bind(anterior, usuarioId, codigo),
      );
    const ok = await db
      .batch(sentencias)
      .then((r) => Boolean(r[0]?.meta.changes))
      .catch(() => false); // otro ya tomó ese número: se pide el siguiente
    if (ok) {
      if (anterior) console.warn('id-del-pais: ID corregido', anterior, '→', codigo);
      return codigo;
    }
  }
  return null;
}

/**
 * El país con que se lee el celular de una cuenta nueva: la zona de su invitación, el código que la
 * persona escribió («+58…») o el país desde donde se registra. Null si no hay ninguna señal.
 */
export function paisParaTelefono(
  telefono: string | null | undefined,
  zonaPais: string | null,
  ipPais: string | null | undefined,
): string | null {
  if (zonaPais) return zonaPais;
  // El «+» escrito, o un celular que solo existe en uno de nuestros países («0414…» = Venezuela).
  const delNumero = paisUnicoDelCelular(telefono);
  if (delNumero) return delNumero;
  const ip = String(ipPais ?? '').toUpperCase();
  return datosPais(ip) ? ip : null;
}

/** La invitación de línea que espera a este correo o celular (la ciudad de la cuenta sale de ahí). */
export async function invitacionQueEspera(
  db: D1Database,
  correo: string,
  telefonoCanonico: string | null,
): Promise<{ id: string; zonaId: string; pais: string } | null> {
  const f = await db
    .prepare(
      `SELECT i.id, i.zona_id, z.pais FROM invitaciones_lider i JOIN zonas z ON z.id = i.zona_id
        WHERE i.estado = 'pendiente' AND ((?1 <> '' AND i.lider_telefono_canonico = ?1) OR i.lider_correo = ?2)
        ORDER BY i.creado_en LIMIT 1`,
    )
    .bind(telefonoCanonico ?? '', correo.trim().toLowerCase())
    .first<{ id: string; zona_id: string; pais: string }>();
  return f ? { id: f.id, zonaId: f.zona_id, pais: f.pais.toUpperCase() } : null;
}

/**
 * El país de la cuenta (su zona real; si no tiene, el país donde vive según su lugar), o null si
 * todavía no se sabe.
 */
export async function paisDeCuenta(db: D1Database, usuarioId: string): Promise<string | null> {
  const real = (await zonaRealDe(db, usuarioId))?.pais;
  if (real) return real;
  const f = await db
    .prepare('SELECT lugar_pais FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ lugar_pais: string | null }>();
  return f?.lugar_pais ? f.lugar_pais.toUpperCase() : null;
}

export class TelefonoInvalido extends Error {
  constructor(public readonly motivo: MotivoTelefono) {
    super(motivo);
  }
}

/**
 * C-TELEFONO-E164: el celular que se guarda en una cuenta. Con país (el de la cuenta o el código
 * escrito) sale en E.164 y validado por país y operadora; un número que no existe en ese país, o un
 * fijo, se rechaza con su motivo. Sin ninguna señal de país, se guarda como lo escribió (lo de siempre)
 * y la reparación lo completa cuando se sepa su ciudad.
 */
export function telefonoParaGuardar(
  texto: string | null | undefined,
  pais: string | null,
): { telefono: string | null; canonico: string | null } {
  const crudo = String(texto ?? '').trim();
  if (!crudo) return { telefono: null, canonico: null };
  const r = leerTelefono(crudo, pais, { soloCelular: true });
  if (r.ok) return { telefono: r.telefono.e164, canonico: r.telefono.digitos };
  if (r.motivo === 'sin_pais') return { telefono: crudo, canonico: telefonoCanonico(crudo) };
  throw new TelefonoInvalido(r.motivo);
}

/**
 * C-SIN-ZONA-VISIBLE (21 nov 2026, Gerencia): la ciudad de una cuenta nueva por la ubicación desde
 * donde se registra (la que da la red al servidor, aproximada). Solo si cae DENTRO de una zona de
 * Divoox; si no, la cuenta queda «sin zona» hasta que la app mande su ubicación o el equipo la elija.
 */
export async function zonaPorUbicacionDelRegistro(
  db: D1Database,
  cf: { latitude?: unknown; longitude?: unknown } | undefined,
): Promise<string | null> {
  const lat = Number(cf?.latitude);
  const lng = Number(cf?.longitude);
  if (!cf?.latitude || !cf?.longitude || !Number.isFinite(lat) || !Number.isFinite(lng))
    return null;
  const aqui = await cobertura(db, lat, lng);
  return aqui.estado === 'dentro' ? (aqui.zona?.id ?? null) : null;
}
