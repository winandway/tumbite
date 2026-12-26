import { AVISO_SOLO_PERSONAS, apartarSoloPersonas } from '../camila/atencionPersonas';
import { atenderPedidoSinIa } from '../camila/pedidoSinIa';
import type { Env } from '../env';
import { ErrorDatos } from '../validar';
import { CUENTA_DE_OPERACIONES, type ContactoSoporte } from './codigos';
import type { CasoPublico, NotaPublica } from './publico';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO en los casos de las gerencias (26 dic 2026) — todos los países. Un caso «C-214» no
 * es una conversación de Camila, pero lleva lo que escribió una gerencia y lo que le pasa a un tercero, y la puerta
 * de las sesiones (`/casos-soporte/puerta/*`) se la da a una IA. Así que lo de quien pidió que no se usen sus datos
 * con IA —la gerencia que pidió el caso o la cuenta afectada— no sale por esa puerta, y a esa persona no se le
 * escribe desde ahí. El superadmin y «Mis casos» no pasan por aquí: los usan personas.
 */
type Caso = Pick<CasoPublico, 'persona_id' | 'afectado_id'>;
type Cuenta = {
  id: string;
  usuario_id: string | null;
  correo: string | null;
  panel: string | null;
};

/** De estas gerencias y estas cuentas, las que pidieron personas («g:<persona>» y «u:<cuenta>»). */
async function marcadas(db: D1Database, personas: string[], cuentas: string[]) {
  const { results } = await db
    .prepare(
      `SELECT p.id, COALESCE(g.usuario_id, s.usuario_id, u.id) AS usuario_id, p.correo, a.correo AS panel
         FROM soporte_personas p
         LEFT JOIN gerentes_zona g ON p.cargo = 'gerente_zona' AND g.id = p.ref_id
         LEFT JOIN agentes a ON a.usuario_id = g.usuario_id AND a.zona_id = g.zona_id
         LEFT JOIN socios_flota s ON p.cargo = 'fleet_partner' AND s.id = p.ref_id
         LEFT JOIN gerentes_operaciones o ON p.cargo = 'gerente_operaciones' AND o.id = p.ref_id
         LEFT JOIN ${CUENTA_DE_OPERACIONES}
        WHERE p.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify([...new Set(personas)]))
    .all<Cuenta>();
  // Por su cuenta, por el correo que dejó para sus casos y por el de su panel.
  const todas = [
    ...results.flatMap((r) => [
      { clave: `g:${r.id}`, usuario_id: r.usuario_id, correo: r.correo },
      { clave: `g:${r.id}`, usuario_id: null, correo: r.panel },
    ]),
    ...[...new Set(cuentas)].map((id) => ({ clave: `u:${id}`, usuario_id: id, correo: null })),
  ];
  const quedan = new Set(await apartarSoloPersonas(db, todas, (x) => x));
  return new Set(todas.filter((x) => !quedan.has(x)).map((x) => x.clave));
}

/** De cada caso, en orden: si lo pidió alguien que pidió personas y si la cuenta afectada lo pidió. */
export async function marcasDeCasos(db: D1Database, casos: Caso[]) {
  if (!casos.length) return [];
  const m = await marcadas(
    db,
    casos.map((c) => c.persona_id),
    casos.flatMap((c) => (c.afectado_id ? [c.afectado_id] : [])),
  );
  return casos.map((c) => ({
    pidio: m.has(`g:${c.persona_id}`),
    afectado: Boolean(c.afectado_id) && m.has(`u:${c.afectado_id}`),
  }));
}

/** Los casos que se le pueden dar a una sesión. */
export async function casosSinMarcados<T extends Caso>(db: D1Database, casos: T[]) {
  const marcas = await marcasDeCasos(db, casos);
  return casos.filter((_, i) => !marcas.at(i)?.pidio && !marcas.at(i)?.afectado);
}

/** Las gerencias que se le pueden dar a una sesión. */
export async function personasSinMarcadas<T extends { id: string }>(db: D1Database, filas: T[]) {
  const m = await marcadas(
    db,
    filas.map((f) => f.id),
    [],
  );
  return filas.filter((f) => !m.has(`g:${f.id}`));
}

/** Las cuentas (por su id) que se le pueden nombrar a una sesión. */
export const cuentasSinMarcadas = <T extends { id: string }>(db: D1Database, filas: T[]) =>
  apartarSoloPersonas(db, filas, (f) => ({ usuario_id: f.id }));

/** Las notas sin lo que escribió en un caso ajeno, desde otra dirección, alguien que pidió personas. */
export const notasSinMarcados = (db: D1Database, notas: NotaPublica[]) =>
  apartarSoloPersonas(db, notas, (n) => ({
    usuario_id: null,
    correo: n.desde_otra.split(' ')[0] ?? '',
  }));

/** A quien pidió personas no se le escribe desde la puerta. Se mira antes de guardar o mandar nada. */
export function noEscribirle(pidio: boolean | undefined) {
  if (pidio) throw new ErrorDatos(AVISO_SOLO_PERSONAS, 'solo_personas', 409);
}

/** Si una gerencia lo pide escribiendo en «Mis casos», vale igual que en el chat: marca y caso para el equipo. */
export async function pedidoEnSusCasos(
  env: Env,
  db: D1Database,
  quien: ContactoSoporte & { idioma: string },
  texto: string,
) {
  if (!quien.usuarioId && !quien.correo) return;
  await atenderPedidoSinIa(
    env,
    db,
    {
      usuarioId: quien.usuarioId,
      correo: quien.correo ?? '',
      nombre: quien.nombre,
      idioma: quien.idioma,
    },
    texto,
  );
}
