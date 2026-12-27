import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TABLAS_PERMITIDAS } from './fuentes';
import { estaResuelto, GRUPOS, grupoDe, tresNumeros } from './numeros';
import { cayoEn, CONDICIONES, type Prueba, puedeConfirmar, type Tri } from './puerta';
import { enObservacion, ESTADOS, MUESTRA_REVISADA, VERSION_REGLAS } from './reglas';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Una sola puerta: «Resuelto y confirmado» y «Resuelto
 * por una persona» solo salen de `puedeConfirmar`, con las seis condiciones cumplidas. Aquí no se prueban
 * casos: se prueban todas las combinaciones, y que en el código no haya otra puerta ni otra fuente.
 */
const TRES: readonly Tri[] = ['si', 'no', 'no_se_sabe'];
const todas = (): Prueba[] =>
  CONDICIONES.reduce<Partial<Prueba>[]>(
    (van, c) => van.flatMap((p) => TRES.map((x) => ({ ...p, [c]: x }))),
    [{}],
  ) as Prueba[];

const SRC = join(import.meta.dirname, '..');
const codigo = (): [string, string][] =>
  readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.startsWith('pruebas/'))
    .map((f) => [f, readFileSync(join(SRC, f), 'utf8')]);

describe('C-CAMILA-AUDITOR · la única puerta', () => {
  it('de las 729 combinaciones, solo la que cumple las seis confirma', () => {
    const casos = todas();
    expect(casos).toHaveLength(3 ** 6);
    const pasan = casos.filter((p) => puedeConfirmar(p, false) !== null);
    expect(pasan).toEqual([Object.fromEntries(CONDICIONES.map((c) => [c, 'si']))]);
    expect(casos.filter((p) => puedeConfirmar(p, true) !== null)).toEqual(pasan);
    for (const p of pasan) {
      expect(puedeConfirmar(p, false)).toBe('resuelto_confirmado');
      expect(puedeConfirmar(p, true)).toBe('resuelto_persona');
    }
    // Cada una que no pasa dice en cuál cayó.
    for (const p of casos) expect(cayoEn(p) === null).toBe(pasan.includes(p));
  });

  it('una prueba a la que le falta una condición tampoco confirma', () => {
    const completa = Object.fromEntries(CONDICIONES.map((c) => [c, 'si'])) as Prueba;
    for (const c of CONDICIONES) {
      const sin = Object.fromEntries(Object.entries(completa).filter(([k]) => k !== c));
      expect(puedeConfirmar(sin, false), c).toBeNull();
      expect(cayoEn(sin), c).toBe(c);
    }
    expect(puedeConfirmar({}, true)).toBeNull();
  });

  it('en todo el servidor, esos dos estados solo los escribe la puerta', () => {
    const donde = codigo()
      .filter(([, t]) => /resuelto_(?:confirmado|persona)/.test(t))
      .map(([f]) => f)
      .sort();
    // `reglas.ts` los define, sin dárselos a nadie.
    expect(donde).toEqual(['auditor/puerta.ts', 'auditor/reglas.ts']);
    const reglas = readFileSync(join(import.meta.dirname, 'reglas.ts'), 'utf8');
    expect(reglas.match(/resuelto_(?:confirmado|persona)/g)).toHaveLength(2);
    // Ni armados por partes.
    const armados = codigo().filter(
      ([f, t]) => f.startsWith('auditor/') && /`resuelto_|'resuelto_'/.test(t),
    );
    expect(armados.map(([f]) => f).sort()).toEqual(['auditor/numeros.ts', 'auditor/puerta.ts']);
    // Y a la puerta la llama un solo sitio.
    const llaman = codigo().filter(([, t]) =>
      /\bpuedeConfirmar\(/.test(t.replace(/function puedeConfirmar\(/, '')),
    );
    expect(llaman.map(([f]) => f)).toEqual(['auditor/estados.ts']);
  });

  it('el auditor solo lee las tablas de la lista cerrada', () => {
    const leidas = codigo()
      .filter(([f]) => f.startsWith('auditor/'))
      .flatMap(([f, t]) =>
        // Solo lo que va en mayúsculas: así se escribe el SQL de esta carpeta.
        [...t.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+(?!SET\b)([^\s(),'`]+)/g)].map((x) => [
          f,
          x[1] ?? '',
        ]),
      )
      .filter(([, tabla]) => tabla !== 'json_each');
    expect(leidas.length).toBeGreaterThan(20);
    const fuera = leidas.filter(([, tabla]) => !TABLAS_PERMITIDAS.has(tabla ?? ''));
    expect(fuera).toEqual([]);
    // Una coma en el FROM metería otra tabla sin que la vea esta prueba.
    const conComa = codigo().filter(
      ([f, t]) => f.startsWith('auditor/') && /\bFROM \w+ ?\w* ?, ?\w/.test(t),
    );
    expect(conComa.map(([f]) => f)).toEqual([]);
  });
});

describe('C-CAMILA-AUDITOR · los tres números', () => {
  it('cada estado y razón cae en uno solo, y juntos suman el total', () => {
    const filas = ESTADOS.flatMap((estado, i) =>
      ['caso_abierto', 'ticket_abierto', 'plazo_corre', 'sin_antes'].map((razon, j) => ({
        estado,
        razon,
        n: i * 4 + j + 1,
      })),
    );
    const n = tresNumeros(filas);
    expect(n.map((x) => x.clave)).toEqual([...GRUPOS]);
    expect(n.reduce((t, x) => t + x.cuantos, 0)).toBe(filas.reduce((t, f) => t + f.n, 0));
  });

  it('un caso o ticket abierto es «no resuelto»; un plazo que corre, un parcial y el silencio, «no se sabe»', () => {
    expect(ESTADOS.filter(estaResuelto)).toHaveLength(2);
    for (const e of ESTADOS.filter(estaResuelto))
      expect(grupoDe(e, 'con_constancia')).toBe('con_prueba');
    expect(grupoDe('fallido', 'dice_que_sigue')).toBe('no_resuelto');
    expect(grupoDe('reabierto', 'volvio_mismo_tema')).toBe('no_resuelto');
    expect(grupoDe('pendiente', 'caso_abierto')).toBe('no_resuelto');
    expect(grupoDe('pendiente', 'ticket_abierto')).toBe('no_resuelto');
    // La razón guardada trae pegado de quién depende.
    expect(grupoDe('pendiente', 'caso_abierto:equipo')).toBe('no_resuelto');
    expect(grupoDe('fallido', 'sigue_rechazado:persona')).toBe('no_resuelto');
    expect(grupoDe('sin_evidencia', 'escribio_despues')).toBe('no_se_sabe');
    expect(grupoDe('pendiente', 'plazo_corre')).toBe('no_se_sabe');
    expect(grupoDe('parcial', 'dice_que_ya')).toBe('no_se_sabe');
    expect(grupoDe('sin_evidencia', 'sin_antes')).toBe('no_se_sabe');
  });

  it('«en observación» se quita solo con la muestra revisada de estas reglas y sin un «resuelto» mal', () => {
    expect(enObservacion(MUESTRA_REVISADA)).toBe(true);
    const buena = { reglas: VERSION_REGLAS, revisada: '2027-02-10', asuntos: 20, resueltosMal: 0 };
    expect(enObservacion(buena)).toBe(false);
    expect(enObservacion({ ...buena, resueltosMal: 1 })).toBe(true);
    expect(enObservacion({ ...buena, asuntos: 0 })).toBe(true);
    expect(enObservacion({ ...buena, reglas: VERSION_REGLAS - 1 })).toBe(true);
  });
});
