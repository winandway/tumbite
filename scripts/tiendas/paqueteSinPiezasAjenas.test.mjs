// C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): el paquete de iPhone de la app de clientes lleva solo lo
// suyo. Prueba la poda de verdad (transforma código), el revisor por lista permitida y que las demás
// compilaciones (Android, la web, Driver, Merchant) no pasan por la poda.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { literales } from './literalesAjenos.mjs';
import { faltasNativas, piezasAjenas } from './revisar-paquete-viajes.mjs';

const requerir = createRequire(import.meta.url);
const babel = requerir('@babel/core');
const poda = requerir('../../plugins/poda-variante.cjs');
const importes = requerir('../../plugins/importes-directos.cjs');
const { complementos } = requerir('../../plugins/metro-divoox.cjs');
const { PERMISOS_VIAJES } = requerir('../../apps/cliente/variante-viajes.cjs');
const RAIZ = join(import.meta.dirname, '..', '..');

const transformar = (codigo, plugins) =>
  babel.transformSync(codigo, {
    babelrc: false,
    configFile: false,
    filename: join(RAIZ, 'apps', 'cliente', 'src', 'inventado.tsx'),
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins,
  }).code;

afterEach(() => vi.unstubAllEnvs());

describe('C-PAQUETE-SIN-PIEZAS-AJENAS: la poda quita, no esconde', () => {
  it('borra la rama que ya no se puede dar y deja la otra', () => {
    const codigo = transformar(
      `import { SOLO_VIAJES } from './variante';
       export const a = SOLO_VIAJES ? 'viaje' : 'comida';
       export function b(x) { if (!SOLO_VIAJES && x === 'envios') return 'paquete'; return 'moto'; }
       export const c = { uno: 1, ...(SOLO_VIAJES ? {} : { dos: 'regalo' }) };`,
      [poda],
    );
    expect(codigo).toContain("'viaje'");
    expect(codigo).toContain("'moto'");
    expect(codigo).not.toMatch(/comida|paquete|envios|regalo|SOLO_VIAJES/);
  });

  it('no toca lo que no depende de la bandera', () => {
    const codigo = transformar(
      `export const a = globalThis.x ? 'uno' : 'dos'; export const b = globalThis.y ?? 'tres';`,
      [poda],
    );
    for (const x of ['uno', 'dos', 'tres']) expect(codigo).toContain(x);
  });

  it('la importación del índice va al archivo que define el nombre, y un nombre que no existe la para', () => {
    expect(transformar(`import { Boton } from '@tumbite/movil'; Boton();`, [importes])).toMatch(
      /@tumbite\/movil\/src\/ui/,
    );
    expect(() =>
      transformar(`import { NoExisteJamas } from '@tumbite/movil'; NoExisteJamas();`, [importes]),
    ).toThrow(/C-PAQUETE-SIN-PIEZAS-AJENAS/);
    expect(() => transformar(`export * from '@tumbite/compartido';`, [importes])).toThrow(
      /C-PAQUETE-SIN-PIEZAS-AJENAS/,
    );
  });

  it('la completa (Android y la web) se arma con la configuración de Expo, sin ningún complemento', () => {
    vi.stubEnv('EXPO_PUBLIC_DIVOOX_VARIANTE', '');
    expect(complementos()).toEqual([]);
    vi.stubEnv('EXPO_PUBLIC_DIVOOX_VARIANTE', 'viajes');
    expect(complementos().map((x) => basename(x))).toEqual([
      'poda-variante.cjs',
      'importes-directos.cjs',
    ]);
    // Driver y Merchant no lo usan: cada una lo recibe en su propio turno, con su revisión.
    for (const app of ['repartidor', 'restaurante'])
      expect(existsSync(join(RAIZ, 'apps', app, 'babel.config.js'))).toBe(false);
  });
});

describe('C-PAQUETE-SIN-PIEZAS-AJENAS: el revisor va por lista permitida', () => {
  it('lo ajeno sale del código: comida, tiendas, Divoox One, Driver y Merchant, sin anotarlo a mano', () => {
    const { propios, ajenos } = literales();
    expect(propios.size).toBeGreaterThan(3000);
    expect(ajenos.length).toBeGreaterThan(8000);
    for (const x of ['lista-restaurantes', 'one-pantalla', '/datos/one/mensaje', 'ir-divoox-plus'])
      expect(ajenos, x).toContain(x);
    expect(ajenos).not.toContain('portada-viajes');
  });

  it('encuentra un texto ajeno guardado en UTF-8 o, con acentos, en UTF-16 como lo guarda Hermes', () => {
    const ajenos = ['Guardar mi casa', 'Código de regalo'];
    expect(piezasAjenas([Buffer.from('…Guardar mi casa…')], ajenos)).toEqual(['Guardar mi casa']);
    expect(piezasAjenas([Buffer.from('Código de regalo', 'utf16le')], ajenos)).toEqual([
      'Código de regalo',
    ]);
    expect(piezasAjenas([Buffer.from('portada-viajes')], ajenos)).toEqual([]);
  });

  it('la parte nativa: un permiso de más, un texto de otro servicio o una librería sacada son faltas', () => {
    const info = {
      NSMicrophoneUsageDescription: PERMISOS_VIAJES.microfono,
      NSCameraUsageDescription: PERMISOS_VIAJES.camara,
    };
    expect(faltasNativas(info, 'ExpoImagePicker\0ExpoSpeechless')).toEqual([]);
    expect(
      faltasNativas({ ...info, NSSpeechRecognitionUsageDescription: 'x' }, 'a\0ExpoCamera\0b'),
    ).toEqual([
      'pide el permiso NSSpeechRecognitionUsageDescription',
      'lleva el módulo nativo ExpoCamera',
    ]);
    expect(
      faltasNativas({ ...info, NSCameraUsageDescription: 'scan a package label' }, ''),
    ).toEqual(['el permiso NSCameraUsageDescription habla de otro servicio']);
  });
});
