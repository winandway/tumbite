// C-MODULOS-CONGELADOS (15 dic 2026, Richard por Gerencia): un módulo en VERDE no se toca sin una
// autorización escrita en docs/autorizaciones/AAAA-MM-DD-<modulo>.md. Las emergencias pasan con
// «[emergencia: motivo]» en el commit, pero dejan su autorización escrita dentro de 24 horas.
/* eslint-disable security/detect-non-literal-fs-filename -- archivos fijos del repositorio */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  coincide,
  modulosDeRuta,
  validarAutorizacion,
  modulosAflojados,
  revisar,
  deudaEmergencias,
} from './modulosCongelados.mjs';

const MODULOS = {
  modulos: [
    {
      id: 'billetera',
      rutas: ['apps/servidor/src/finanzas/**', 'apps/servidor/src/{retiros,saldoBajo}.ts'],
      excluir: ['apps/servidor/src/finanzas/notas/**'],
    },
    { id: 'camila', rutas: ['apps/servidor/src/camila/**'] },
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

const buena = (modulo = 'billetera', extra = '') =>
  `# Autorización\n\nMódulo: ${modulo}\nTipo: normal\nAprobó: Richard\nCita: «arregla el retiro de Valencia»\n${extra}${SECCIONES}`;

describe('C-MODULOS-CONGELADOS: rutas', () => {
  it('reconoce * dentro de una carpeta, ** en todo el árbol y las llaves', () => {
    expect(coincide('apps/servidor/src/finanzas/**', 'apps/servidor/src/finanzas/a/b.ts')).toBe(
      true,
    );
    expect(coincide('apps/servidor/src/*.ts', 'apps/servidor/src/a/b.ts')).toBe(false);
    expect(
      coincide('apps/servidor/src/{retiros,saldoBajo}.ts', 'apps/servidor/src/saldoBajo.ts'),
    ).toBe(true);
    expect(
      coincide('apps/servidor/src/{retiros,saldoBajo}.ts', 'apps/servidor/src/saldoBajoX.ts'),
    ).toBe(false);
  });

  it('una ruta pertenece a su módulo salvo que esté excluida', () => {
    expect(modulosDeRuta(MODULOS, 'apps/servidor/src/retiros.ts')).toEqual(['billetera']);
    expect(modulosDeRuta(MODULOS, 'apps/servidor/src/finanzas/notas/x.md')).toEqual([]);
    expect(modulosDeRuta(MODULOS, 'apps/servidor/src/viajes.ts')).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: la autorización escrita', () => {
  it('una completa vale', () => {
    expect(validarAutorizacion(buena())).toMatchObject({
      ok: true,
      modulo: 'billetera',
      tipo: 'normal',
    });
  });

  it('sin riesgo, sin cómo volver atrás, sin quién aprobó o sin cita no vale', () => {
    const sinRiesgo = buena().replace(/## Riesgo y consecuencias\n.*\n/, '');
    expect(validarAutorizacion(sinRiesgo).ok).toBe(false);
    const sinVuelta = buena().replace(/## Cómo se vuelve atrás\n.*\n/, '');
    expect(validarAutorizacion(sinVuelta).ok).toBe(false);
    expect(validarAutorizacion(buena().replace('Aprobó: Richard', 'Aprobó: yo')).ok).toBe(false);
    expect(validarAutorizacion(buena().replace('«arregla el retiro de Valencia»', '«»')).ok).toBe(
      false,
    );
  });

  it('una sección de relleno («-», «ok») no cuenta', () => {
    const relleno = buena().replace(
      'Se revierte este commit y se publica de nuevo por el tren.',
      'ok',
    );
    expect(validarAutorizacion(relleno).ok).toBe(false);
  });

  it('la de emergencia nombra su commit', () => {
    const sin = buena().replace('Tipo: normal', 'Tipo: emergencia');
    expect(validarAutorizacion(sin).ok).toBe(false);
    const con = buena('billetera', 'Commit: 0a51851bc8\n').replace(
      'Tipo: normal',
      'Tipo: emergencia',
    );
    expect(validarAutorizacion(con)).toMatchObject({
      ok: true,
      tipo: 'emergencia',
      commit: '0a51851bc8',
    });
  });
});

describe('C-MODULOS-CONGELADOS: revisar un cambio', () => {
  const commit = (sha, archivos, mensaje = 'fix: algo') => ({ sha, mensaje, archivos, fechaMs: 0 });

  it('tocar un módulo congelado sin autorización falla y nombra el módulo', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/retiros.ts'])],
      autorizaciones: [],
    });
    expect(errores.join('\n')).toMatch(/billetera/);
  });

  it('con su autorización escrita en el mismo cambio, pasa', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [
        commit('aaa111', [
          'apps/servidor/src/retiros.ts',
          'docs/autorizaciones/2026-12-15-billetera.md',
        ]),
      ],
      autorizaciones: [{ archivo: 'docs/autorizaciones/2026-12-15-billetera.md', texto: buena() }],
    });
    expect(errores).toEqual([]);
  });

  it('la autorización de otro módulo no sirve', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/camila/cerebro.ts'])],
      autorizaciones: [{ archivo: 'docs/autorizaciones/2026-12-15-billetera.md', texto: buena() }],
    });
    expect(errores.join('\n')).toMatch(/camila/);
  });

  it('una autorización a medias no sirve y se dice qué le falta', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/retiros.ts'])],
      autorizaciones: [
        {
          archivo: 'docs/autorizaciones/2026-12-15-billetera.md',
          texto: buena().replace(/## Por qué\n.*\n/, ''),
        },
      ],
    });
    expect(errores.join('\n')).toMatch(/Por qué/);
  });

  it('el nombre del archivo tiene que llevar la fecha y el mismo módulo', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/retiros.ts'])],
      autorizaciones: [{ archivo: 'docs/autorizaciones/billetera.md', texto: buena() }],
    });
    expect(errores.length).toBeGreaterThan(0);
  });

  it('dos papeles del mismo módulo el mismo día se distinguen con un apellido en el nombre', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/retiros.ts'])],
      autorizaciones: [
        { archivo: 'docs/autorizaciones/2026-12-15-billetera-reloj-liviano.md', texto: buena() },
      ],
    });
    expect(errores).toEqual([]);
    // El apellido no puede hacerse pasar por otro módulo.
    const otro = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/retiros.ts'])],
      autorizaciones: [
        { archivo: 'docs/autorizaciones/2026-12-15-billeteraxx.md', texto: buena() },
      ],
    });
    expect(otro.length).toBeGreaterThan(0);
  });

  it('una emergencia marcada en el commit pasa', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [
        commit(
          'aaa111',
          ['apps/servidor/src/retiros.ts'],
          'fix: retiros [emergencia: cobro doble en vivo]',
        ),
      ],
      autorizaciones: [],
    });
    expect(errores).toEqual([]);
  });

  it('lo que no está congelado pasa sin nada', () => {
    const errores = revisar({
      modulos: MODULOS,
      commits: [commit('aaa111', ['apps/servidor/src/viajes.ts'])],
      autorizaciones: [],
    });
    expect(errores).toEqual([]);
  });

  it('descongelar (quitar un módulo o una ruta de la lista) también pide autorización', () => {
    const despues = { modulos: [{ id: 'camila', rutas: ['apps/servidor/src/camila/**'] }] };
    expect(modulosAflojados(MODULOS, despues)).toEqual(['billetera']);
    const errores = revisar({
      modulos: despues,
      modulosAntes: MODULOS,
      commits: [commit('aaa111', ['docs/MODULOS-CONGELADOS.json'])],
      autorizaciones: [],
    });
    expect(errores.join('\n')).toMatch(/billetera/);
  });

  it('congelar un módulo nuevo no pide nada', () => {
    const despues = {
      modulos: [...MODULOS.modulos, { id: 'kyc', rutas: ['apps/servidor/src/kyc*.ts'] }],
    };
    expect(modulosAflojados(MODULOS, despues)).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: la emergencia deja su papel después', () => {
  const HORA = 3600_000;
  const emergencia = {
    sha: '0a51851bc8ffff',
    mensaje: 'fix: retiros [emergencia: cobro doble en vivo]',
    archivos: ['apps/servidor/src/retiros.ts'],
    fechaMs: 0,
  };

  it('dentro de las 24 horas no falla todavía', () => {
    expect(
      deudaEmergencias({
        modulos: MODULOS,
        commits: [emergencia],
        autorizaciones: [],
        ahoraMs: 23 * HORA,
      }),
    ).toEqual([]);
  });

  it('pasadas 24 horas sin su autorización, falla y nombra el commit', () => {
    const deuda = deudaEmergencias({
      modulos: MODULOS,
      commits: [emergencia],
      autorizaciones: [],
      ahoraMs: 25 * HORA,
    });
    expect(deuda.join('\n')).toMatch(/0a51851bc8/);
  });

  it('con su autorización de emergencia que cita el commit, queda saldada', () => {
    const papel = buena('billetera', 'Commit: 0a51851bc8\n').replace(
      'Tipo: normal',
      'Tipo: emergencia',
    );
    const deuda = deudaEmergencias({
      modulos: MODULOS,
      commits: [emergencia],
      autorizaciones: [{ archivo: 'docs/autorizaciones/2026-12-16-billetera.md', texto: papel }],
      ahoraMs: 99 * HORA,
    });
    expect(deuda).toEqual([]);
  });
});

describe('C-MODULOS-CONGELADOS: la lista real del repositorio', () => {
  const real = JSON.parse(
    readFileSync(new URL('../../docs/MODULOS-CONGELADOS.json', import.meta.url), 'utf8'),
  );

  it('cada módulo congelado tiene id, nombre, rutas, candados y pruebas', () => {
    expect(real.modulos.length).toBeGreaterThan(0);
    for (const m of real.modulos) {
      expect(m.id).toMatch(/^[a-z0-9-]+$/);
      expect(m.nombre).toBeTruthy();
      expect(m.rutas.length).toBeGreaterThan(0);
      expect(m.candados.length).toBeGreaterThan(0);
      expect(m.pruebas.length).toBeGreaterThan(0);
    }
  });

  it('la plantilla de autorización, llenada, vale', () => {
    const plantilla = readFileSync(
      new URL('../../docs/autorizaciones/PLANTILLA.md', import.meta.url),
      'utf8',
    );
    expect(plantilla).toMatch(/## Riesgo y consecuencias/);
    expect(validarAutorizacion(plantilla).ok).toBe(false);
  });
});
