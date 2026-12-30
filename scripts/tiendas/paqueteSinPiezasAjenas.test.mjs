// C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): el paquete de iPhone de la app de clientes lleva solo lo
// suyo. Prueba la poda de verdad (transforma código), el revisor por lista permitida y que las demás
// compilaciones (Android, la web, Driver, Merchant) no pasan por la poda.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { literales } from './literalesAjenos.mjs';
import { faltasDeEntrada, faltasNativas, piezasAjenas } from './revisar-paquete-viajes.mjs';

// Recorre todo el código de la app: dos segundos en la Mac, hasta veinticinco en la nube con cobertura.
vi.setConfig({ testTimeout: 120_000 });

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

  /** Poda un código inventado con los nombres que se quedan. */
  const podado = (codigo, vivos) => {
    const ast = poda.leer(codigo);
    babel.traverse(ast, {
      Program(p) {
        poda.podar(p, new Set(vivos));
        p.stop();
      },
    });
    return requerir('@babel/generator').default(ast).code;
  };

  it('un «export default» que nadie pide se va con lo suyo; la función con nombre se queda si se usa', () => {
    const wallet = `import { conCuenta } from './ConCuenta';
      export function WalletPantalla() { return 1; }
      function Wallet() { return WalletPantalla(); }
      export default conCuenta(Wallet);`;
    const solo = podado(wallet, ['→WalletPantalla', 'WalletPantalla']);
    expect(solo).toContain('WalletPantalla');
    expect(solo).not.toMatch(/conCuenta|default/);
    const conNombre = podado(`export default function A() {} export const b = () => A();`, [
      '→b',
      'b',
      'A',
    ]);
    expect(conNombre).toContain('function A()');
    expect(conNombre).not.toContain('default');
  });

  it('si algo que queda nombra una pieza borrada, la compilación se para', () => {
    expect(() => podado(`const a = 1; export const b = () => a;`, ['→b', 'b'])).toThrow(
      /todavía se usa: a/,
    );
  });

  it('un `enum` cuenta como cualquier pieza: en uso se queda; borrado y nombrado, la compilación se para', () => {
    const codigo = `export enum E { A } export const b = () => E.A;`;
    expect(podado(codigo, ['→E', 'E', '→b', 'b'])).toMatch(/enum E/);
    expect(podado(codigo, ['→E', 'E'])).not.toMatch(/const b/);
    expect(() => podado(codigo, ['→b', 'b'])).toThrow(/todavía se usa: E/);
  });

  it('ningún archivo del paquete queda nombrando una pieza borrada (Wallet reventaba, 30 dic 2026)', () => {
    // `podar` se para sola si pasa: aquí corre sobre todos los archivos que viajan de verdad.
    const { vivos } = poda.analizar('ios');
    expect(vivos.size).toBeGreaterThan(250);
    const rotos = [];
    // Sin el control de `podar`, este recorrido saldría en verde con todo roto.
    expect(() => podado(`const a = 1; export const b = () => a;`, ['→b', 'b'])).toThrow();
    for (const [archivo, nombres] of vivos)
      try {
        babel.traverse(poda.leer(readFileSync(archivo, 'utf8')), {
          Program(p) {
            poda.plegar(p);
            poda.podar(p, nombres);
            p.stop();
          },
        });
      } catch (e) {
        rotos.push(`${archivo}: ${e.message}`);
      }
    expect(rotos).toEqual([]);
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
    expect(faltasNativas(info, 'ExpoLocation\0ExpoSpeechless')).toEqual([]);
    expect(faltasNativas(info, 'sin nombres')).toEqual([
      'no se leen los módulos nativos en el ejecutable',
    ]);
    expect(
      faltasNativas(
        { ...info, NSSpeechRecognitionUsageDescription: 'x' },
        'ExpoLocation\0ExpoCamera\0b',
      ),
    ).toEqual([
      'pide el permiso NSSpeechRecognitionUsageDescription',
      'lleva el módulo nativo ExpoCamera',
    ]);
    expect(
      faltasNativas({ ...info, NSCameraUsageDescription: 'scan a package label' }, 'ExpoLocation'),
    ).toEqual(['el permiso NSCameraUsageDescription habla de otro servicio']);
  });

  it('una .app sin su Info.plist no se da por buena', () => {
    const app = join(mkdtempSync(join(tmpdir(), 'viajes-')), 'Divoox.app');
    mkdirSync(app);
    writeFileSync(join(app, 'main.jsbundle'), 'portada-viajes');
    expect(() => faltasDeEntrada(app)).toThrow(/parte nativa/);
    expect(() => faltasDeEntrada(`${app}/`)).toThrow(/parte nativa/);
    expect(() => faltasDeEntrada(`${app}/.`)).toThrow(/parte nativa/);
  });
});
