import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { contarFilas } from '../presupuestoFilas';
import { AHORA, escenario } from '../pruebas/auditor';
import { type AsuntoSeco, medirEnSeco, totalesEnSeco } from './enSeco';
import { elegirMuestra, tapar } from './muestra';
import { baseQueSoloLee, conValores, literal } from './soloLeer';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Medir en seco: las mismas funciones de la vuelta de cada
 * hora, solo leyendo. Y la muestra que se revisa a mano, con los datos tapados. Todo es inventado.
 */
const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
const GUION = join(RAIZ, 'scripts', 'camila', 'auditor-en-seco.mjs');
const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'No me cae la recarga';
const LICENCIA = 'No me han aprobado la licencia';

/** Personas con cada final posible, incluida una cuenta de prueba, que no cuenta. */
async function deTodo() {
  const e = await escenario();
  const con = () => e.persona({ rol: 'repartidor' });
  const bien = await con();
  await e.conexion(bien.cuenta, 101, 'rechazado');
  await e.pregunta(bien, NO_CONECTA, 100);
  await e.conexion(bien.cuenta, 95);
  const vuelve = await con();
  await e.conexion(vuelve.cuenta, 301, 'rechazado');
  await e.pregunta(vuelve, NO_CONECTA, 300);
  await e.conexion(vuelve.cuenta, 295);
  await e.pregunta(vuelve, NO_CONECTA, 100);
  const mal = await con();
  await e.pregunta(mal, RECARGA, 100);
  await e.recarga(mal.cuenta, 101, 90, 'rechazada');
  const deEquipo = await con();
  const queja = await e.dice(deEquipo, 'persona', LICENCIA, 100);
  await e.dice(deEquipo, 'equipo', "Ya lo revisé, d'accord.", 99, { autorId: 'equipo-1' });
  await e.aprobarLicencia(deEquipo.cuenta, 200, [{ horas: 90, antes: 'pendiente' }]);
  const conCaso = await con();
  await e.pregunta(conCaso, NO_CONECTA, 100);
  await e.caso(conCaso, 99, null);
  const dice = await con();
  await e.pregunta(dice, NO_CONECTA, 100);
  await e.dice(dice, 'persona', 'ya pude', 98);
  const callada = await e.persona();
  await e.pregunta(callada, 'Me llamo Ficticia Inventada, mi número es 0400 000 0000', 50);
  const reciente = await con();
  await e.conexion(reciente.cuenta, 11, 'rechazado');
  await e.pregunta(reciente, NO_CONECTA, 10);
  const prueba = await e.persona({ rol: 'repartidor', prueba: true });
  await e.pregunta(prueba, NO_CONECTA, 100);
  return { ...e, queja, prueba };
}

/** El lector de mentira: contesta desde la misma base y guarda cada consulta que recibió. */
const lectorDe = (db: D1Database, vistas: string[]) => async (sql: string) => {
  vistas.push(sql);
  return (await db.prepare(sql).all<Record<string, unknown>>()).results;
};
const PROHIBIDAS = /\b(?:insert|update|delete|drop|alter|create|replace)\b/i;

describe('C-CAMILA-AUDITOR · en seco', () => {
  it('mide exactamente lo mismo que la vuelta real, sin escribir una fila', async () => {
    const e = await deTodo();
    const vistas: string[] = [];
    const { db, cuenta } = contarFilas(e.DB);
    const seco = await medirEnSeco(baseQueSoloLee(lectorDe(db, vistas)), { ahora: AHORA });
    expect(cuenta.escritas).toBe(0);
    expect(await e.DB.prepare('SELECT COUNT(*) AS n FROM auditor_asuntos').first<number>('n')).toBe(
      0,
    );
    await e.vuelta();
    const { results } = await e.DB.prepare(
      `SELECT id, estado, razon, temas, evidencia, contesto, comprobable, inicio_en, fin_en, respuesta_en
         FROM auditor_asuntos WHERE persona_id <> ? ORDER BY id`,
    )
      .bind(e.prueba.id)
      .all<Record<string, unknown>>();
    const enSeco = [...seco.asuntos]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((a) => ({
        id: a.id,
        estado: a.estado,
        razon: a.razon,
        temas: a.temas,
        evidencia: JSON.stringify(a.evidencia),
        contesto: a.contesto,
        comprobable: a.comprobable,
        inicio_en: a.inicio_en,
        fin_en: a.fin_en,
        respuesta_en: a.respuesta_en,
      }));
    expect(enSeco).toEqual(results);
    expect(new Set(seco.asuntos.map((a) => a.estado)).size).toBe(7);
    // Cada consulta es un texto suelto que solo lee, sin parámetros aparte.
    expect(vistas.length).toBeGreaterThan(5);
    for (const sql of vistas) {
      expect(sql).toMatch(/^(?:SELECT|WITH)\b/);
      expect(sql).not.toMatch(PROHIBIDAS);
      expect(sql.replace(/'[^']*'/g, '')).not.toContain('?');
    }
  });

  it('los totales: tres números que suman, siete estados, por tema y en qué condición cayó cada uno', async () => {
    const e = await deTodo();
    const t = totalesEnSeco(await medirEnSeco(e.DB, { ahora: AHORA }));
    const suma = (xs: readonly { cuantos: number }[]) => xs.reduce((n, x) => n + x.cuantos, 0);
    expect(t.numeros.map((x) => x.clave)).toEqual(['con_prueba', 'no_resuelto', 'no_se_sabe']);
    expect(suma(t.numeros)).toBe(t.total);
    expect(suma(t.estados)).toBe(t.total);
    expect(t.estados).toHaveLength(7);
    expect(t.porTema.reduce((n, x) => n + x.total, 0)).toBe(t.total);
    for (const x of t.porTema) expect(suma(x.numeros), x.tema).toBe(x.total);
    // Todos los que no confirmaron, y solo ellos.
    expect(suma(t.cayeron)).toBe(t.total - (t.numeros[0]?.cuantos ?? 0));
    // El único que cumplía las seis y no cuenta es el que volvió.
    expect(t.cayeron.at(-1)).toEqual({ condicion: null, cuantos: 1 });
  });

  it('no sabe escribir, y un valor con comillas o con una palabra prohibida llega entero', async () => {
    const e = await escenario();
    const db = baseQueSoloLee(lectorDe(e.DB, []));
    for (const sql of [
      'DELETE FROM config',
      "SELECT 1; UPDATE config SET valor = '1'",
      'WITH x AS (SELECT 1) INSERT INTO config SELECT * FROM x',
      'PRAGMA table_info(config)',
    ])
      await expect(db.prepare(sql).all(), sql).rejects.toThrow('solo se puede leer');
    await expect(db.prepare('SELECT 1').run()).rejects.toThrow('solo se puede leer');
    for (const valor of [
      "d'accord",
      "'; DELETE FROM config; --",
      'update@ejemplo.com',
      'Replace ¿?',
      '',
    ]) {
      expect(literal(valor)).not.toMatch(PROHIBIDAS);
      expect(await db.prepare('SELECT ?1 AS x').bind(valor).first<string>('x')).toBe(valor);
    }
    expect(conValores("SELECT '?' AS a, ? AS b, ?1 AS c, ?2 AS d", [7, null])).toBe(
      "SELECT '?' AS a, 7 AS b, 7 AS c, NULL AS d",
    );
  });
});

describe('C-CAMILA-AUDITOR · la muestra que se revisa a mano', () => {
  const deGrupo = (grupo: AsuntoSeco['grupo'], n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: `${grupo}-${i}`, grupo }) as AsuntoSeco);

  it('siete, siete y seis; la misma semilla da la misma; si falta de uno se completa y se dice', () => {
    const muchos = [
      ...deGrupo('con_prueba', 50),
      ...deGrupo('no_resuelto', 50),
      ...deGrupo('no_se_sabe', 50),
    ];
    const m = elegirMuestra(muchos, 20, 1);
    expect(m.reparto.map((r) => r.salieron)).toEqual([7, 7, 6]);
    expect(new Set(m.elegidos).size).toBe(20);
    expect(elegirMuestra([...muchos].reverse(), 20, 1)).toEqual(m);
    expect(elegirMuestra(muchos, 20, 2).elegidos).not.toEqual(m.elegidos);
    const pocos = elegirMuestra([...deGrupo('con_prueba', 2), ...deGrupo('no_se_sabe', 50)], 20, 1);
    expect(pocos.elegidos).toHaveLength(20);
    expect(pocos.reparto).toEqual([
      { grupo: 'con_prueba', tocaban: 7, salieron: 2 },
      { grupo: 'no_resuelto', tocaban: 7, salieron: 0 },
      { grupo: 'no_se_sabe', tocaban: 6, salieron: 18 },
    ]);
    expect(elegirMuestra(deGrupo('no_se_sabe', 3), 20, 1).elegidos).toHaveLength(3);
  });

  it('tapa nombres, teléfonos, correos, placas, cédulas y direcciones, y deja leer el problema', () => {
    const texto =
      'Hola, soy ficticia inventada, no me puedo conectar. Mi cédula es V-00.000.000 o V00000000, ' +
      'mi placa AA000AA o AB 123 CD, escribe a persona@ejemplo.com o al +58 400-000.0000. ' +
      'Vivo en la calle 0 con avenida Inventada, casa 12. Me atendió Fulano, mira https://ejemplo.com/x';
    const tapado = tapar(texto, ['Zutana Inventada']);
    for (const dato of [
      /ficticia|inventada|fulano/i,
      /ejemplo/,
      /\d{3}/,
      /AA0|AB 1/,
      /avenida/,
      /https/,
    ])
      expect(tapado).not.toMatch(dato);
    expect(tapado).toContain('no me puedo conectar');
    expect(tapar('zutana no puede entrar', ['Zútana Inventada'])).toBe('[nombre] no puede entrar');
    expect(tapar(`${RECARGA}. ${LICENCIA}`)).toBe(`${RECARGA}. ${LICENCIA}`);
  });
});

describe(
  'C-CAMILA-AUDITOR · el guion en seco, con un lector de mentira',
  { timeout: 120_000 },
  () => {
    const correr = (args: string[]) =>
      promisify(execFile)(process.execPath, [GUION, ...args], { cwd: RAIZ }).then(
        (r) => ({ codigo: 0, ...r }),
        (x: { code: number; stdout: string; stderr: string }) => ({
          codigo: x.code,
          stdout: x.stdout,
          stderr: x.stderr,
        }),
      );
    async function preparar() {
      const e = await deTodo();
      const carpeta = mkdtempSync(join(tmpdir(), 'auditor-'));
      const base = join(carpeta, 'base.sqlite');
      await e.DB.prepare(`VACUUM INTO '${base}'`).run();
      const lector = join(carpeta, 'lector.mjs');
      writeFileSync(
        lector,
        `import { DatabaseSync } from 'node:sqlite';
const sql = process.argv.at(-1);
if (!/^\\s*(SELECT|WITH|EXPLAIN)/i.test(sql) || ${String(PROHIBIDAS)}.test(sql)) process.exit(2);
const db = new DatabaseSync(process.argv[2], { readOnly: true });
console.log(JSON.stringify(db.prepare(sql).all()).replaceAll('},{', '},\\n{'));
console.error('meta', '{}');
`,
      );
      return { e, carpeta, leer: `${process.execPath} ${lector} ${base}` };
    }
    const COMUN = ['--ahora', new Date(AHORA).toISOString()];

    it('en pantalla solo totales; el detalle y la muestra tapada, en el archivo de fuera', async () => {
      const { e, carpeta, leer } = await preparar();
      const salida = join(carpeta, 'detalle.json');
      const r = await correr(['--leer', leer, '--salida', salida, '--muestra', '20', ...COMUN]);
      expect(r.codigo, r.stderr).toBe(0);
      const seco = await medirEnSeco(e.DB, { ahora: AHORA });
      const detalle = JSON.parse(readFileSync(salida, 'utf8')) as { asuntos: AsuntoSeco[] };
      expect(detalle.asuntos).toEqual(JSON.parse(JSON.stringify(seco.asuntos)));
      for (const { clave, cuantos } of totalesEnSeco(seco).numeros)
        expect(r.stdout).toContain(`${clave} ${cuantos}`);
      expect(r.stdout).toContain('NO CUBRE');
      expect(r.stdout).toContain('VE-CAR');
      // Ni un identificador ni un texto en la pantalla.
      expect(r.stdout + r.stderr).not.toMatch(/mensaje-|ficha-|cuenta-\d|conectar\b|Ficticia/);
      const muestra = readFileSync(`${salida}.muestra.md`, 'utf8');
      expect(muestra).toContain(NO_CONECTA);
      expect(muestra).not.toMatch(/Ficticia|0400|mensaje-|ficha-|cuenta-\d/);
      for (const f of [salida, `${salida}.muestra.md`])
        expect(statSync(f).mode & 0o777).toBe(0o600);
    });

    it('se niega si el detalle cae dentro del repositorio, también por un enlace, y no lee nada', async () => {
      const { carpeta, leer } = await preparar();
      symlinkSync(join(RAIZ, 'docs'), join(carpeta, 'enlace'));
      for (const salida of [
        join(RAIZ, 'docs', 'detalle.json'),
        join(carpeta, 'enlace', 'd.json'),
      ]) {
        const r = await correr(['--leer', leer, '--salida', salida, ...COMUN]);
        expect(r.codigo).toBe(2);
        expect(r.stderr).toContain('dentro de un repositorio');
        expect(r.stderr).not.toContain('personas');
      }
      expect((await correr(['--leer', leer, ...COMUN])).codigo).toBe(2);
    });
  },
);
