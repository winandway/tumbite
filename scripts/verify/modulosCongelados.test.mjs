/* eslint-disable security/detect-non-literal-fs-filename -- archivos fijos del repositorio */
// C-MODULOS-CONGELADOS (15 dic 2026, Richard por Gerencia; versión 1.1 con la contrapropuesta aceptada
// por Gerencia): un módulo en VERDE no se toca sin su papel escrito, y según su riesgo, sin la revisión
// de otro puesto o la aprobación de Richard o Gerencia en un commit aparte. Arranca en modo auditoría.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import {
  coincide,
  modulosDeRuta,
  nivelesDelCommit,
  validarAutorizacion,
  modulosAflojados,
  revisar,
  deudaEmergencias,
  salida,
} from './modulosCongelados.mjs';

const MODULOS = {
  modo: 'bloqueo',
  modulos: [
    {
      id: 'billetera',
      riesgo: 'alto',
      dueño: 'tesorero',
      suplente: 'revisor-calidad',
      rutas: ['apps/servidor/src/finanzas/**', 'apps/servidor/src/{retiros,saldoBajo}.ts'],
      excluir: ['apps/servidor/src/finanzas/notas/**'],
      dependencias: {
        rutas: ['packages/compartido/src/dinero.ts'],
        tablas: ['retiros', 'saldo_*'],
      },
    },
    {
      id: 'camila',
      riesgo: 'medio',
      dueño: 'revisor-calidad',
      suplente: 'jefe-operaciones',
      rutas: ['apps/servidor/src/camila/**'],
      bajo: ['apps/servidor/src/camila/textos.ts'],
    },
    {
      id: 'candado',
      riesgo: 'alto',
      dueño: 'Gerencia',
      suplente: 'jefe-operaciones',
      rutas: ['scripts/verify/modulosCongelados.mjs'],
    },
  ],
};

const SECCIONES = `
## Qué se cambia
Se corrige el redondeo de la comisión en bolívares del retiro.

## Por qué
Un conductor de Valencia recibió un céntimo menos en su retiro.

## Riesgo y consecuencias
Si el redondeo queda mal, todos los retiros en bolívares se descuadran.

## Cómo se vuelve atrás
Se revierte este commit y se publica de nuevo por el tren.
`;

const papel = (modulo = 'billetera', { autor = 'sesión retiros', extra = '' } = {}) =>
  `# Autorización\n\nMódulo: ${modulo}\nTipo: normal\nAutor: ${autor}\nOrdenó: Richard\nCita: «arregla el retiro de Valencia»\n${extra}${SECCIONES}`;
const archivo = (modulo, apellido = '') =>
  `docs/autorizaciones/2026-12-15-${modulo}${apellido ? `-${apellido}` : ''}.md`;
const commit = (sha, archivos, mensaje = 'fix: algo', extra = {}) => ({
  sha,
  mensaje,
  archivos,
  fechaMs: 0,
  ...extra,
});
const firma = (sha, linea, cambio) =>
  commit(sha, ['docs/autorizaciones/registro.md'], `chore: firma\n\n${linea}\nCambio: ${cambio}`);

describe('C-MODULOS-CONGELADOS: rutas y dependencias', () => {
  it('reconoce * dentro de una carpeta, ** en todo el árbol y las llaves', () => {
    expect(coincide('apps/servidor/src/finanzas/**', 'apps/servidor/src/finanzas/a/b.ts')).toBe(
      true,
    );
    expect(coincide('apps/servidor/src/*.ts', 'apps/servidor/src/a/b.ts')).toBe(false);
    expect(
      coincide('apps/servidor/src/{retiros,saldoBajo}.ts', 'apps/servidor/src/saldoBajo.ts'),
    ).toBe(true);
  });

  it('una ruta pertenece a su módulo salvo que esté excluida', () => {
    expect(modulosDeRuta(MODULOS, 'apps/servidor/src/retiros.ts')).toEqual(['billetera']);
    expect(modulosDeRuta(MODULOS, 'apps/servidor/src/finanzas/notas/x.md')).toEqual([]);
  });

  it('tocar una librería de la que depende el módulo cuenta como tocar el módulo', () => {
    expect(nivelesDelCommit(MODULOS, commit('a1', ['packages/compartido/src/dinero.ts']))).toEqual({
      billetera: 'alto',
    });
  });

  it('una migración que nombra una tabla del módulo cuenta, y es de riesgo alto', () => {
    const migracion = commit('a1', ['schema.sql'], 'feat: columna', {
      parche: ['+ALTER TABLE saldo_cliente_lotes ADD COLUMN nota TEXT;'],
    });
    expect(nivelesDelCommit(MODULOS, migracion)).toEqual({ billetera: 'alto' });
    const ajena = commit('a2', ['schema.sql'], 'feat: columna', {
      parche: ['+CREATE TABLE IF NOT EXISTS viajes_nuevos (id TEXT);', '+-- otra cosa'],
    });
    expect(nivelesDelCommit(MODULOS, ajena)).toEqual({});
  });

  it('los textos marcados como de riesgo bajo no piden nada; la lógica sí', () => {
    expect(nivelesDelCommit(MODULOS, commit('a1', ['apps/servidor/src/camila/textos.ts']))).toEqual(
      { camila: 'bajo' },
    );
    expect(
      nivelesDelCommit(
        MODULOS,
        commit('a1', ['apps/servidor/src/camila/textos.ts', 'apps/servidor/src/camila/cerebro.ts']),
      ),
    ).toEqual({ camila: 'medio' });
  });
});

describe('C-MODULOS-CONGELADOS: el papel escrito', () => {
  it('uno completo vale', () => {
    expect(validarAutorizacion(papel())).toMatchObject({
      ok: true,
      modulo: 'billetera',
      tipo: 'normal',
      autor: 'sesión retiros',
    });
  });

  it('sin autor, sin riesgo, sin cómo volver atrás, sin quién lo ordenó o sin cita no vale', () => {
    expect(validarAutorizacion(papel().replace(/^Autor:.*\n/m, '')).ok).toBe(false);
    expect(validarAutorizacion(papel().replace(/## Riesgo y consecuencias\n.*\n/, '')).ok).toBe(
      false,
    );
    expect(validarAutorizacion(papel().replace(/## Cómo se vuelve atrás\n.*\n/, '')).ok).toBe(
      false,
    );
    expect(validarAutorizacion(papel().replace('Ordenó: Richard', 'Ordenó: yo')).ok).toBe(false);
    expect(validarAutorizacion(papel().replace('«arregla el retiro de Valencia»', '«»')).ok).toBe(
      false,
    );
  });

  it('una sección de relleno («ok») no cuenta', () => {
    const relleno = papel().replace(
      'Se revierte este commit y se publica de nuevo por el tren.',
      'ok',
    );
    expect(validarAutorizacion(relleno).ok).toBe(false);
  });

  it('la de emergencia nombra su commit', () => {
    const sin = papel().replace('Tipo: normal', 'Tipo: emergencia');
    expect(validarAutorizacion(sin).ok).toBe(false);
    const con = papel('billetera', { extra: 'Commit: 0a51851bc8\n' }).replace(
      'Tipo: normal',
      'Tipo: emergencia',
    );
    expect(validarAutorizacion(con)).toMatchObject({ ok: true, commit: '0a51851bc8' });
  });
});

describe('C-MODULOS-CONGELADOS: riesgo medio — papel y revisión de otro puesto', () => {
  const cambio = commit('bbb2222', ['apps/servidor/src/camila/cerebro.ts']);
  const conPapel = [{ archivo: archivo('camila'), texto: papel('camila') }];

  it('sin papel no pasa', () => {
    const e = revisar({ modulos: MODULOS, commits: [cambio], autorizaciones: [] });
    expect(e.join('\n')).toMatch(/camila/);
  });

  it('con papel pero sin revisión, no pasa', () => {
    const e = revisar({ modulos: MODULOS, commits: [cambio], autorizaciones: conPapel });
    expect(e.join('\n')).toMatch(/Revisado-por/);
  });

  it('con papel y la revisión del dueño en un commit aparte que nombra el cambio, pasa', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Revisado-por: revisor-calidad', 'bbb2222'), cambio],
      autorizaciones: conPapel,
    });
    expect(e).toEqual([]);
  });

  it('nadie se revisa a sí mismo', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Revisado-por: revisor-calidad', 'bbb2222'), cambio],
      autorizaciones: [
        { archivo: archivo('camila'), texto: papel('camila', { autor: 'revisor-calidad' }) },
      ],
    });
    expect(e.join('\n')).toMatch(/autor/i);
  });

  it('la revisión dentro del mismo commit que cambia el módulo no vale', () => {
    const mismo = commit(
      'bbb2222',
      ['apps/servidor/src/camila/cerebro.ts'],
      'fix: algo\n\nRevisado-por: revisor-calidad\nCambio: bbb2222',
    );
    const e = revisar({ modulos: MODULOS, commits: [mismo], autorizaciones: conPapel });
    expect(e.join('\n')).toMatch(/Revisado-por/);
  });

  it('solo revisa el dueño, su suplente, Gerencia o Richard', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Revisado-por: un-amigo', 'bbb2222'), cambio],
      autorizaciones: conPapel,
    });
    expect(e.length).toBeGreaterThan(0);
  });

  it('un cambio hecho DESPUÉS de la revisión la deja vencida', () => {
    const despues = commit('ddd4444', ['apps/servidor/src/camila/memoria.ts']);
    const e = revisar({
      modulos: MODULOS,
      // Del más nuevo al más viejo, como los da git: el cambio nuevo llega después de la firma.
      commits: [despues, firma('ccc3333', 'Revisado-por: revisor-calidad', 'bbb2222'), cambio],
      autorizaciones: conPapel,
    });
    expect(e.join('\n')).toMatch(/ddd4444/);
  });

  it('lo de riesgo bajo pasa sin papel', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [commit('a1', ['apps/servidor/src/camila/textos.ts'])],
      autorizaciones: [],
    });
    expect(e).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: riesgo alto — aprobación de Richard o Gerencia', () => {
  const cambio = commit('aaa1111', ['apps/servidor/src/retiros.ts']);
  const conPapel = [{ archivo: archivo('billetera'), texto: papel() }];

  it('la revisión de un puesto no basta', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Revisado-por: tesorero', 'aaa1111'), cambio],
      autorizaciones: conPapel,
    });
    expect(e.join('\n')).toMatch(/Aprobado-por/);
  });

  it('con «Aprobado-por: Gerencia» en un commit aparte que nombra el cambio, pasa', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Aprobado-por: Gerencia', 'aaa1111'), cambio],
      autorizaciones: conPapel,
    });
    expect(e).toEqual([]);
  });

  it('Gerencia no aprueba un papel que escribió ella misma', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Aprobado-por: Gerencia', 'aaa1111'), cambio],
      autorizaciones: [
        { archivo: archivo('billetera'), texto: papel('billetera', { autor: 'Gerencia' }) },
      ],
    });
    expect(e.join('\n')).toMatch(/autor/i);
  });

  it('una aprobación que nombra otro commit no sirve', () => {
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Aprobado-por: Gerencia', 'fff9999'), cambio],
      autorizaciones: conPapel,
    });
    expect(e.join('\n')).toMatch(/aaa1111/);
  });

  it('descongelar (quitar un módulo, una ruta o sumar una exclusión) es de riesgo alto', () => {
    const despues = { ...MODULOS, modulos: MODULOS.modulos.filter((m) => m.id !== 'billetera') };
    expect(modulosAflojados(MODULOS, despues)).toEqual(['billetera']);
    const e = revisar({
      modulos: despues,
      modulosAntes: MODULOS,
      commits: [commit('aaa1111', ['docs/MODULOS-CONGELADOS.json'])],
      autorizaciones: [],
    });
    expect(e.join('\n')).toMatch(/billetera/);
  });

  it('pasar de bloqueo a auditoría afloja el candado', () => {
    expect(modulosAflojados(MODULOS, { ...MODULOS, modo: 'auditoria' })).toEqual(['candado']);
    expect(modulosAflojados({ ...MODULOS, modo: 'auditoria' }, MODULOS)).toEqual([]);
  });

  it('congelar un módulo nuevo no pide nada, y cuenta desde el cambio siguiente', () => {
    const antes = { ...MODULOS, modulos: MODULOS.modulos.filter((m) => m.id !== 'camila') };
    expect(modulosAflojados(antes, MODULOS)).toEqual([]);
    const e = revisar({
      modulos: MODULOS,
      modulosAntes: antes,
      commits: [
        commit('a1', ['apps/servidor/src/camila/cerebro.ts', 'docs/MODULOS-CONGELADOS.json']),
      ],
      autorizaciones: [],
    });
    expect(e).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: emergencias — nunca se impide restaurar el servicio', () => {
  const HORA = 3600_000;
  const emergencia = commit(
    '0a51851bc8ffff',
    ['apps/servidor/src/retiros.ts'],
    'fix: retiros [emergencia: cobro doble en vivo]',
  );

  it('una emergencia pasa sin papel, aunque el módulo sea de riesgo alto', () => {
    expect(revisar({ modulos: MODULOS, commits: [emergencia], autorizaciones: [] })).toEqual([]);
  });

  it('dentro de las 24 horas no hay deuda', () => {
    expect(
      deudaEmergencias({
        modulos: MODULOS,
        commits: [emergencia],
        autorizaciones: [],
        ahoraMs: 23 * HORA,
      }),
    ).toEqual([]);
  });

  it('pasadas 24 horas sin papel, el módulo queda en deuda y lo dice con el commit', () => {
    const deuda = deudaEmergencias({
      modulos: MODULOS,
      commits: [emergencia],
      autorizaciones: [],
      ahoraMs: 25 * HORA,
    });
    expect(deuda).toEqual([
      expect.objectContaining({ modulo: 'billetera', sha: '0a51851bc8ffff' }),
    ]);
  });

  it('con su papel de emergencia que cita el commit, la deuda queda saldada', () => {
    const p = papel('billetera', { extra: 'Commit: 0a51851bc8\n' }).replace(
      'Tipo: normal',
      'Tipo: emergencia',
    );
    expect(
      deudaEmergencias({
        modulos: MODULOS,
        commits: [emergencia],
        autorizaciones: [{ archivo: 'docs/autorizaciones/2026-12-16-billetera.md', texto: p }],
        ahoraMs: 99 * HORA,
      }),
    ).toEqual([]);
  });

  it('con deuda se frenan solo los cambios ordinarios de ESE módulo, no los demás ni otra emergencia', () => {
    const deuda = [{ modulo: 'billetera', sha: '0a51851bc8ffff' }];
    const ordinario = commit('aaa1111', ['apps/servidor/src/retiros.ts']);
    const e = revisar({
      modulos: MODULOS,
      commits: [firma('ccc3333', 'Aprobado-por: Gerencia', 'aaa1111'), ordinario],
      autorizaciones: [{ archivo: archivo('billetera'), texto: papel() }],
      deuda,
    });
    expect(e.join('\n')).toMatch(/0a51851bc8/);
    const otraEmergencia = commit(
      'eee5555',
      ['apps/servidor/src/retiros.ts'],
      'fix: [emergencia: sigue el doble cobro]',
    );
    expect(
      revisar({ modulos: MODULOS, commits: [otraEmergencia], autorizaciones: [], deuda }),
    ).toEqual([]);
    const camila = commit('a1', ['apps/servidor/src/camila/textos.ts']);
    expect(revisar({ modulos: MODULOS, commits: [camila], autorizaciones: [], deuda })).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: modo auditoría', () => {
  it('en auditoría avisa y no frena', () => {
    expect(salida(['falta el papel'], 'auditoria')).toEqual({
      codigo: 0,
      lineas: [expect.stringMatching(/^::warning::.*auditoría.*falta el papel/)],
    });
  });

  it('en bloqueo frena', () => {
    expect(salida(['falta el papel'], 'bloqueo')).toMatchObject({ codigo: 1 });
    expect(salida(['falta el papel'], 'bloqueo').lineas[0]).toMatch(/^::error::/);
  });

  it('sin nada que decir, pasa en los dos modos', () => {
    expect(salida([], 'bloqueo').codigo).toBe(0);
    expect(salida([], 'auditoria').codigo).toBe(0);
  });
});

describe('C-MODULOS-CONGELADOS: la lista real del repositorio', () => {
  const real = JSON.parse(
    readFileSync(new URL('../../docs/MODULOS-CONGELADOS.json', import.meta.url), 'utf8'),
  );
  const raiz = new URL('../../', import.meta.url);

  it('arranca en modo auditoría', () => {
    expect(real.modo).toBe('auditoria');
  });

  it('cada módulo tiene dueño, suplente, riesgo, semáforo doble, dependencias, candados y pruebas reales', () => {
    expect(real.modulos.length).toBeGreaterThan(0);
    for (const m of real.modulos) {
      expect(m.id).toMatch(/^[a-z0-9-]+$/);
      expect(m.nombre).toBeTruthy();
      expect(['medio', 'alto']).toContain(m.riesgo);
      expect(m.dueño).toBeTruthy();
      expect(m.suplente).toBeTruthy();
      expect(m.suplente).not.toBe(m.dueño);
      expect(['verde', 'amarillo', 'rojo']).toContain(m.funcional);
      expect(['verde', 'pendiente', 'amarillo', 'rojo']).toContain(m.operacional);
      expect(m.rutas.length).toBeGreaterThan(0);
      expect(m.dependencias).toBeTruthy();
      expect(m.candados.length).toBeGreaterThan(0);
      expect(m.pruebas.length).toBeGreaterThan(0);
      for (const p of m.pruebas) expect(existsSync(new URL(p, raiz)), p).toBe(true);
      for (const p of m.dependencias.rutas ?? [])
        expect(existsSync(new URL(p, raiz)), p).toBe(true);
    }
  });

  it('la billetera es de riesgo alto, y ella y Camila esperan su parte operacional por la base', () => {
    const por = Object.fromEntries(real.modulos.map((m) => [m.id, m]));
    expect(por.billetera.riesgo).toBe('alto');
    expect(por.billetera.operacional).toBe('pendiente');
    expect(por.camila.operacional).toBe('pendiente');
    expect(por.candado.riesgo).toBe('alto');
  });

  it('la plantilla vacía no vale, y los papeles del 15 de diciembre sí', () => {
    const plantilla = readFileSync(
      new URL('../../docs/autorizaciones/PLANTILLA.md', import.meta.url),
      'utf8',
    );
    expect(plantilla).toMatch(/^Autor:/m);
    expect(validarAutorizacion(plantilla).ok).toBe(false);
    const carpeta = new URL('../../docs/autorizaciones/', import.meta.url);
    for (const f of readdirSync(carpeta).filter((x) => x.startsWith('2026-12-15-'))) {
      const v = validarAutorizacion(readFileSync(new URL(f, carpeta), 'utf8'));
      expect(v.faltan, f).toEqual([]);
    }
  });
});
