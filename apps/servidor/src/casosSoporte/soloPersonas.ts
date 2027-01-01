import { AVISO_SOLO_PERSONAS, apartarSoloPersonas } from '../camila/atencionPersonas';
import { AVISO_ESCRITO_EN_LA_APP, cuentaConPermisoSql } from '../camila/escritoEnLaApp';
import { atenderPedidoSinIa } from '../camila/pedidoSinIa';
import { baseDeLaCuenta, todasLasBases } from '../basesDelPais';
import type { Env } from '../env';
import { ErrorDatos } from '../validar';
import { casosQueVinieronDeLaApp } from './casos';
import { type ContactoSoporte, type PersonaSoporte, cuentasDeGerencias } from './codigos';
import type { CasoPublico, NotaPublica } from './publico';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO en los casos de las gerencias (26 dic 2026) — todos los países. Un caso «C-214» no
 * es una conversación de Camila, pero lleva lo que escribió una gerencia y lo que le pasa a un tercero, y la puerta
 * de las sesiones (`/casos-soporte/puerta/*`) se la da a una IA. Así que lo de quien pidió que no se usen sus datos
 * con IA —la gerencia que pidió el caso o la cuenta afectada— no sale por esa puerta, y a esa persona no se le
 * escribe desde ahí. Tampoco sale el caso donde la gerencia escribió dentro de una app (el panel se abre también
 * por dentro de Driver) sin el permiso de la app. El superadmin y «Mis casos» no pasan por aquí: los usan personas.
 */
type Caso = Pick<CasoPublico, 'id' | 'persona_id' | 'afectado_id'>;

/** Estas gerencias (de la central), cada una con su cuenta (de la base de su ciudad). */
async function conSuCuenta(db: D1Database, personas: string[]) {
  const { results } = await db
    .prepare(
      `SELECT id, cargo, ref_id, zona_id, correo FROM soporte_personas
        WHERE id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify([...new Set(personas)]))
    .all<Pick<PersonaSoporte, 'id' | 'cargo' | 'ref_id' | 'zona_id' | 'correo'>>();
  const cuentas = await cuentasDeGerencias(db, results);
  return results.map((p) => ({
    id: p.id,
    correo: p.correo,
    usuario_id: cuentas.get(p.id)?.usuarioId ?? null,
    panel: cuentas.get(p.id)?.panel ?? null,
  }));
}

/**
 * C-CASOS-DESDE-EL-ESTADO: la ficha donde alguien pidió personas puede estar en la base de su estado o, si
 * escribió sin cuenta, en la central. Basta una: se miran todas, también por el correo de su cuenta.
 */
async function apartar<T>(
  db: D1Database,
  filas: T[],
  quien: (fila: T) => { usuario_id: string | null; correo?: string | null },
) {
  const bases = await todasLasBases(db);
  if (bases.length === 1 || !filas.length) return apartarSoloPersonas(db, filas, quien);
  const ids = JSON.stringify(filas.flatMap((f) => quien(f).usuario_id ?? []));
  const correos = new Map<string, string>();
  for (const b of bases)
    for (const u of (
      await b
        .prepare(
          `SELECT id, correo FROM usuarios WHERE id IN (SELECT value FROM json_each(?))
              AND correo_confirmado_en IS NOT NULL AND clave_hash <> '!reflejo'`,
        )
        .bind(ids)
        .all<{ id: string; correo: string }>()
    ).results)
      correos.set(u.id, u.correo);
  let quedan = filas;
  for (const b of bases) {
    quedan = await apartarSoloPersonas(b, quedan, quien);
    quedan = await apartarSoloPersonas(b, quedan, (f) => ({
      usuario_id: null,
      correo: correos.get(quien(f).usuario_id ?? '') ?? null,
    }));
  }
  return quedan;
}

/** De estos casos, los que se escribieron dentro de una app sin el permiso de la app de quien los pidió. */
async function escritosEnLaApp(db: D1Database, casos: Caso[]) {
  const suyos = new Set(
    await casosQueVinieronDeLaApp(
      db,
      casos.map((c) => c.id),
    ),
  );
  if (!suyos.size) return new Set<string>();
  const enApp = casos.filter((c) => suyos.has(c.id));
  const cuentas = new Map(
    (
      await conSuCuenta(
        db,
        enApp.map((c) => c.persona_id),
      )
    ).map((p) => [p.id, p.usuario_id]),
  );
  // El permiso de la app se guarda en la base donde vive la cuenta.
  const ids = JSON.stringify([...cuentas.values()].filter(Boolean));
  const conPermiso = new Set<string | null | undefined>();
  for (const b of await todasLasBases(db))
    for (const f of (
      await b
        .prepare(`SELECT j.value AS id FROM json_each(?) j WHERE ${cuentaConPermisoSql('j.value')}`)
        .bind(ids)
        .all<{ id: string }>()
    ).results)
      conPermiso.add(f.id);
  return new Set(enApp.filter((c) => !conPermiso.has(cuentas.get(c.persona_id))).map((c) => c.id));
}

/** De estas gerencias y estas cuentas, las que pidieron personas («g:<persona>» y «u:<cuenta>»). */
async function marcadas(db: D1Database, personas: string[], cuentas: string[]) {
  const results = await conSuCuenta(db, personas);
  // Por su cuenta, por el correo que dejó para sus casos y por el de su panel.
  const todas = [
    ...results.flatMap((r) => [
      { clave: `g:${r.id}`, usuario_id: r.usuario_id, correo: r.correo },
      { clave: `g:${r.id}`, usuario_id: null, correo: r.panel },
    ]),
    ...[...new Set(cuentas)].map((id) => ({ clave: `u:${id}`, usuario_id: id, correo: null })),
  ];
  const quedan = new Set(await apartar(db, todas, (x) => x));
  return new Set(todas.filter((x) => !quedan.has(x)).map((x) => x.clave));
}

/** De cada caso: si quien lo pidió o la cuenta afectada pidieron personas, y si se escribió dentro de una app. */
export async function marcasDeCasos(db: D1Database, casos: Caso[]) {
  if (!casos.length) return [];
  const enLaApp = await escritosEnLaApp(db, casos);
  const m = await marcadas(
    db,
    casos.map((c) => c.persona_id),
    casos.flatMap((c) => (c.afectado_id ? [c.afectado_id] : [])),
  );
  return casos.map((c) => ({
    pidio: m.has(`g:${c.persona_id}`),
    afectado: Boolean(c.afectado_id) && m.has(`u:${c.afectado_id}`),
    enLaApp: enLaApp.has(c.id),
  }));
}

/** Los casos que se le pueden dar a una sesión. */
export async function casosSinMarcados<T extends Caso>(db: D1Database, casos: T[]) {
  const marcas = await marcasDeCasos(db, casos);
  return casos.filter((_, i) => {
    const m = marcas.at(i);
    return !m?.pidio && !m?.afectado && !m?.enLaApp;
  });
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
  apartar(db, filas, (f) => ({ usuario_id: f.id }));

/** Las notas sin lo que escribió en un caso ajeno, desde otra dirección, alguien que pidió personas. */
export const notasSinMarcados = (db: D1Database, notas: NotaPublica[]) =>
  apartar(db, notas, (n) => ({
    usuario_id: null,
    correo: n.desde_otra.split(' ')[0] ?? '',
  }));

/** A quien pidió personas no se le escribe desde la puerta. Se mira antes de guardar o mandar nada. */
export function noEscribirle(pidio: boolean | undefined) {
  if (pidio) throw new ErrorDatos(AVISO_SOLO_PERSONAS, 'solo_personas', 409);
}
/** Ni en un caso que se escribió dentro de una app: por esa puerta no se lee, así que tampoco se contesta. */
export function noContestarLoDeLaApp(enLaApp: boolean | undefined) {
  if (enLaApp) throw new ErrorDatos(AVISO_ESCRITO_EN_LA_APP, 'escrito_en_la_app', 409);
}

/** Si una gerencia lo pide escribiendo en «Mis casos», vale igual que en el chat: marca y caso para el equipo. */
export async function pedidoEnSusCasos(
  env: Env,
  db: D1Database,
  quien: ContactoSoporte & { idioma: string },
  texto: string,
) {
  if (!quien.usuarioId && !quien.correo) return;
  // Su marca y su caso para el equipo van donde está su cuenta, como lo que escribe en el chat.
  const suya = quien.usuarioId ? await baseDeLaCuenta(db, quien.usuarioId) : db;
  await atenderPedidoSinIa(
    env,
    suya,
    {
      usuarioId: quien.usuarioId,
      correo: quien.correo ?? '',
      nombre: quien.nombre,
      idioma: quien.idioma,
    },
    texto,
  );
}
