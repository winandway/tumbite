/* eslint-disable security/detect-non-literal-fs-filename -- archivos fijos del repositorio y una carpeta temporal propia */
// C-DUENOS-DE-MODULO (16 dic 2026, Richard por Gerencia): «quiero hacer una versión estable y tener
// dueños que me aterricen, que me frenen». Cada módulo del mapa tiene dueño y suplente; el dueño
// contesta por escrito antes de un cambio; y el candado en «bloqueo» no castiga a los demás módulos.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coincide, revisar, validarAutorizacion } from './modulosCongelados.mjs';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const leer = (ruta) => readFileSync(join(raiz, ruta), 'utf8');
const lista = JSON.parse(leer('docs/MODULOS-CONGELADOS.json'));
const mapa = [...lista.modulos, ...lista.porEstabilizar];

/** Los puestos que pueden ser dueños. «desarrollador» no: quien construye no puede frenarse solo. */
const PUESTOS = [
  'auditor-tiendas',
  'disenador',
  'guardia-produccion',
  'investigador',
  'jefe-operaciones',
  'revisor-calidad',
  'tesorero',
  'tiendas-lanzamientos',
  'Gerencia',
];

/** Lo que le falta a cada módulo del mapa en dueño y suplente. */
const sinDueno = (modulos) =>
  modulos.flatMap((m) => [
    ...(PUESTOS.includes(m.dueño) ? [] : [`${m.id}: sin dueño`]),
    ...(PUESTOS.includes(m.suplente) ? [] : [`${m.id}: sin suplente`]),
    ...(m.dueño && m.dueño === m.suplente ? [`${m.id}: el suplente es el mismo dueño`] : []),
  ]);

describe('C-DUENOS-DE-MODULO: cada módulo tiene dueño y suplente', () => {
  it('ningún módulo del mapa queda sin dueño o sin suplente', () => {
    expect(sinDueno(mapa)).toEqual([]);
  });

  it('la regla se ve en rojo: sin dueño, sin suplente, repetido o desarrollador no pasa', () => {
    expect(sinDueno([{ id: 'a', suplente: 'tesorero' }])).toEqual(['a: sin dueño']);
    expect(sinDueno([{ id: 'b', dueño: 'tesorero' }])).toEqual(['b: sin suplente']);
    expect(sinDueno([{ id: 'c', dueño: 'tesorero', suplente: 'tesorero' }])).toEqual([
      'c: el suplente es el mismo dueño',
    ]);
    expect(sinDueno([{ id: 'd', dueño: 'desarrollador', suplente: 'tesorero' }])).toEqual([
      'd: sin dueño',
    ]);
  });

  it('cada módulo está una sola vez: congelado si es VERDE, por estabilizar si no', () => {
    const ids = mapa.map((m) => m.id);
    expect(ids).toEqual([...new Set(ids)]);
    for (const m of lista.modulos) expect(m.estado, m.id).toBe('VERDE');
    for (const m of lista.porEstabilizar) {
      expect(['AMARILLO', 'ROJO'], m.id).toContain(m.estado);
      expect(m.evidencia.length, m.id).toBeGreaterThan(30);
    }
  });

  it('las dependencias de cada módulo nombran módulos y archivos que existen', () => {
    const ids = mapa.map((m) => m.id);
    for (const m of mapa) {
      expect(m.dependencias, m.id).toBeTruthy();
      for (const id of m.dependeDe) expect(ids, `${m.id} depende de ${id}`).toContain(id);
      for (const ruta of m.dependencias.rutas)
        expect(existsSync(join(raiz, ruta)), `${m.id}: ${ruta}`).toBe(true);
    }
  });

  it('están todos los módulos que pidió la orden', () => {
    const ids = mapa.map((m) => m.id);
    for (const id of [
      'despacho',
      'viajes',
      'comida',
      'flex',
      'reloj',
      'base',
      'verificaciones',
      'gerentes',
      'app-driver',
      'app-divoox',
      'app-merchant',
      'camila',
      'superadmin-armazon',
      'superadmin-pantallas',
      'web',
      'docs',
      'estado',
      'billetera',
      'avisos',
      'registro',
    ])
      expect(ids).toContain(id);
  });

  it('cada módulo apunta a archivos que existen y trae riesgo y semáforo doble', () => {
    const archivos = execFileSync('git', ['ls-files'], {
      cwd: raiz,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }).split('\n');
    for (const m of mapa) {
      expect(['medio', 'alto'], m.id).toContain(m.riesgo);
      expect(['verde', 'amarillo', 'rojo'], m.id).toContain(m.funcional);
      expect(['verde', 'pendiente', 'amarillo', 'rojo'], m.id).toContain(m.operacional);
      expect(
        archivos.some((a) => m.rutas.some((g) => coincide(g, a))),
        m.id,
      ).toBe(true);
    }
  });

  it('la carta nombra cada módulo con su dueño y su suplente, y el tablero cada módulo crítico', () => {
    const carta = leer('docs/DUENOS-DE-MODULO.md');
    for (const m of mapa) {
      const fila = carta.split('\n').find((l) => l.startsWith('|') && l.includes(`\`${m.id}\``));
      expect(fila, m.id).toBeTruthy();
      const celdas = fila.split('|').map((x) => x.trim());
      expect(celdas, m.id).toEqual(
        expect.arrayContaining([m.estado, m.dueño, m.suplente, `\`${m.id}\``]),
      );
    }
    const tablero = leer('docs/VERSION-ESTABLE-DIVOOX.md').split('## Tablero de la 1.0')[1] ?? '';
    for (const m of mapa.filter((x) => x.critico)) expect(tablero, m.id).toContain(`\`${m.id}\``);
  });
});

const SECCIONES = `
## Qué se cambia
Se cambia el texto de la portada para una campaña nueva.

## Por qué
Richard quiere probar otro titular esta semana.

## Riesgo y consecuencias
Puede romper la portada en celulares angostos.

## Cómo se vuelve atrás
Se revierte este commit y se publica por el tren.
`;
const respuesta = (quien, espera) =>
  `\n## Respuesta del dueño\nContesta: ${quien}\nQué gana: un titular más claro para la campaña.\nQué puede romper: la portada en celulares angostos.\n¿Puede esperar a la 1.0?: ${espera}\n`;
const papel = ({ cita = 'cambia el titular', contesta = '', ordeno = 'Richard' } = {}) =>
  `Módulo: web\nTipo: normal\nAutor: sesión portada\nOrdenó: ${ordeno}\nCita: «${cita}»\n${SECCIONES}${contesta}`;
const WEB = {
  modulos: [
    {
      id: 'web',
      riesgo: 'medio',
      dueño: 'revisor-calidad',
      suplente: 'disenador',
      rutas: ['web/**'],
    },
  ],
};
const probar = (texto, fecha = '2026-12-19', fechaMs = 0) =>
  revisar({
    modulos: WEB,
    commits: [
      {
        sha: 'fff9999',
        mensaje: 'chore: firma\n\nRevisado-por: revisor-calidad\nCambio: aaa1111',
        archivos: ['docs/autorizaciones/firma.md'],
      },
      { sha: 'aaa1111', mensaje: 'feat: titular', archivos: ['web/portada.tsx'], fechaMs },
    ],
    autorizaciones: [{ archivo: `docs/autorizaciones/${fecha}-web.md`, texto }],
  }).join(' ');

describe('C-DUENOS-DE-MODULO: el dueño contesta antes de que se toque lo congelado', () => {
  it('sin su respuesta, el papel no vale', () => {
    expect(probar(papel())).toContain('Respuesta del dueño');
  });

  it('con «no puede esperar» del dueño o del suplente, pasa', () => {
    expect(probar(papel({ contesta: respuesta('revisor-calidad', 'no, afecta hoy') }))).toBe('');
    expect(probar(papel({ contesta: respuesta('disenador', 'No') }))).toBe('');
  });

  it('si puede esperar, se frena y va a la lista de después de la 1.0', () => {
    const r = probar(
      papel({ contesta: respuesta('revisor-calidad', 'sí, es una idea'), ordeno: 'Gerencia' }),
    );
    expect(r).toContain('DESPUES-DE-LA-1.0');
  });

  it('Richard lo pasa con sus palabras exactas, nombrando el módulo', () => {
    const contesta = respuesta('revisor-calidad', 'sí');
    expect(probar(papel({ cita: 'autorizo romper el congelamiento de web', contesta }))).toBe('');
    expect(
      probar(papel({ cita: 'autorizo romper el congelamiento de billetera', contesta })),
    ).toContain('DESPUES-DE-LA-1.0');
    expect(
      probar(
        papel({ cita: 'autorizo romper el congelamiento de web', contesta, ordeno: 'Gerencia' }),
      ),
    ).toContain('DESPUES-DE-LA-1.0');
  });

  it('solo contesta el dueño o el suplente, nunca el autor', () => {
    expect(probar(papel({ contesta: respuesta('tesorero', 'no') }))).toContain('Contesta');
    expect(probar(papel({ contesta: respuesta('sesión portada', 'no') }))).toContain('Contesta');
  });

  it('las tres preguntas se contestan de verdad', () => {
    const vacia =
      '\n## Respuesta del dueño\nContesta: revisor-calidad\nQué gana:\nQué puede romper:\n¿Puede esperar a la 1.0?:\n';
    expect(probar(papel({ contesta: vacia }))).toContain('Respuesta del dueño');
  });

  it('fechar el papel hacia atrás no libra un cambio hecho desde el 18', () => {
    const r = probar(papel(), '2026-12-15', Date.parse('2026-12-19T12:00:00Z'));
    expect(r).toContain('Respuesta del dueño');
  });

  it('un campo vacío no toma la línea siguiente como respuesta', () => {
    const sinAutor = papel().replace('Autor: sesión portada', 'Autor:');
    expect(validarAutorizacion(sinAutor).faltan.join(' ')).toContain('Autor');
  });

  it('los papeles de antes del 18 dic no la piden', () => {
    expect(probar(papel(), '2026-12-17')).toBe('');
  });
});

describe('C-DUENOS-DE-MODULO: en bloqueo, una deuda ajena no frena a los demás', () => {
  /** Un repositorio de mentira: una emergencia vieja sin papel sobre «dinero» y un cambio aparte. */
  const correr = (archivoDelCambio) => {
    const dir = mkdtempSync(join(tmpdir(), 'duenos-'));
    try {
      // Dentro de un gancho, GIT_DIR y compañía apuntan al repositorio real: aquí no se heredan.
      const limpio = Object.fromEntries(
        Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
      );
      const git = (args, env = {}) =>
        execFileSync('git', args, {
          cwd: dir,
          encoding: 'utf8',
          env: { ...limpio, ...env },
          stdio: ['ignore', 'pipe', 'pipe'],
        }).trim();
      const guardar = (ruta, texto, mensaje, fecha) => {
        mkdirSync(dirname(join(dir, ruta)), { recursive: true });
        writeFileSync(join(dir, ruta), texto);
        git(['add', '-A']);
        git(
          [
            '-c',
            'user.name=p',
            '-c',
            'user.email=p@ejemplo.com',
            '-c',
            'commit.gpgsign=false',
            'commit',
            '-q',
            '-m',
            mensaje,
          ],
          fecha ? { GIT_AUTHOR_DATE: fecha, GIT_COMMITTER_DATE: fecha } : {},
        );
        return git(['rev-parse', 'HEAD']);
      };
      git(['init', '-q']);
      const modulos = {
        modo: 'bloqueo',
        modulos: [{ id: 'dinero', riesgo: 'alto', rutas: ['dinero/**'] }],
      };
      guardar('docs/MODULOS-CONGELADOS.json', JSON.stringify(modulos), 'chore: lista');
      const hace = new Date(Date.now() - 3 * 24 * 3600_000).toISOString();
      guardar('dinero/a.ts', '1', 'fix: urgente [emergencia: cobro doble en vivo]', hace);
      const desde = git(['rev-parse', 'HEAD']);
      guardar(archivoDelCambio, '2', 'fix: otra cosa');
      try {
        execFileSync(
          process.execPath,
          [join(raiz, 'scripts/verify/modulosCongelados.mjs'), desde, 'HEAD'],
          { cwd: dir, encoding: 'utf8', env: limpio, stdio: ['ignore', 'pipe', 'pipe'] },
        );
        return 0;
      } catch (e) {
        return e.status;
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('un cambio a otra cosa pasa aunque «dinero» deba un papel de emergencia', () => {
    expect(correr('otra/b.ts')).toBe(0);
  });

  it('el cambio ordinario sobre el módulo en deuda sí se frena', () => {
    expect(correr('dinero/b.ts')).toBe(1);
  });
});
