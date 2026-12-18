import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nombreVistaPrevia as nombreCompartido } from '@tumbite/compartido';
import { EVENTOS_PRINCIPAL } from './rutas/stripeAvisos';
import { CELDAS } from './celdas';
// @ts-expect-error módulo .mjs sin tipos (lo usa el guion de vistas previas)
import * as reglas from '../../../scripts/vista-previa/reglas.mjs';

/**
 * C-VISTA-PREVIA-RAMA (26 nov 2026): el guion que abre y cierra las vistas previas por rama nunca
 * toca la base de producción ni la del sitio de pruebas compartido, y cada rama tiene la suya.
 */
const r = reglas as {
  sqlSemillaConfig: (s: Record<string, unknown>) => string;
  EVENTOS_STRIPE: string[];
  urlAvisoStripe: (nombre: string) => string;
  BASES_PROHIBIDAS: { nombre: string; id: string }[];
  nombreVistaPrevia: (rama: string) => string;
  validarBaseVistaPrevia: (b: { nombre: string; id?: string }) => true;
  CELDAS_VISTA_PREVIA: Map<string, string>;
  celdasEncendidas: (v: string | undefined) => string[];
  nombreBaseCelda: (nombre: string, pais: string) => string;
  configWorker: (p: {
    nombre: string;
    idBase: string;
    paquete: string;
    commit: string;
    celdas?: Record<string, string>;
  }) => {
    d1_databases: { binding?: string; database_name: string; database_id: string }[];
    vars: Record<string, string>;
    name: string;
    account_id: string;
  };
};

describe('C-BASE-POR-PAIS: la celda de EE. UU. en la vista previa', () => {
  it('apagada por defecto: sin VISTA_PREVIA_CELDAS=si, una sola base, como siempre', () => {
    expect(r.celdasEncendidas(undefined)).toEqual([]);
    expect(r.celdasEncendidas('')).toEqual([]);
    // C-TERRITORIOS-VE: «si» abre las 26; una lista abre solo esas (sin repetir ni inventar).
    expect(r.celdasEncendidas('si')).toHaveLength(26);
    expect(r.celdasEncendidas('si')).toEqual(expect.arrayContaining(['US', 'VE-MER', 'VE-DFE']));
    expect(r.celdasEncendidas('VE-MER, ve-car,VE-MER,VE-XXX')).toEqual(['VE-MER', 'VE-CAR']);
    expect(r.celdasEncendidas('no')).toEqual([]);
  });

  it('las celdas del guion son las mismas del servidor, con el mismo sufijo de su marca', () => {
    expect(Object.fromEntries(r.CELDAS_VISTA_PREVIA)).toEqual(CELDAS);
    expect(r.nombreBaseCelda('divoox-preview-x', 'VE-MER')).toBe('divoox-preview-x-vemer');
    expect(r.nombreBaseCelda('divoox-preview-x', 'US')).toBe('divoox-preview-x-us');
  });

  it('con la celda, el worker lleva DB_US atada a «<nombre>-us» y la enciende', () => {
    const c = r.configWorker({
      nombre: 'divoox-preview-base-por-pais',
      idBase: '11111111-2222-3333-4444-555555555555',
      paquete: '/tmp/x',
      commit: 'abc1234',
      celdas: { US: '66666666-7777-8888-9999-000000000000' },
    });
    expect(c.d1_databases).toEqual([
      expect.objectContaining({ binding: 'DB', database_name: 'divoox-preview-base-por-pais' }),
      expect.objectContaining({
        binding: 'DB_US',
        database_name: 'divoox-preview-base-por-pais-us',
      }),
    ]);
    expect(c.vars.CELDAS_ENCENDIDAS).toBe('US');
    expect(r.nombreBaseCelda('divoox-preview-x', 'US')).toBe('divoox-preview-x-us');
  });

  it('la celda tampoco puede ser la base de producción ni la del sitio compartido', () => {
    expect(() =>
      r.configWorker({
        nombre: 'divoox-preview-base-por-pais',
        idBase: '11111111-2222-3333-4444-555555555555',
        paquete: '/tmp/x',
        commit: 'abc1234',
        celdas: { US: r.BASES_PROHIBIDAS[0]?.id ?? '' },
      }),
    ).toThrow(/PROHIBIDO/);
  });
});

describe('C-VISTA-PREVIA-RAMA: reglas del guion', () => {
  it('se niega con la base de producción y con la del sitio compartido (por nombre o por id)', () => {
    for (const p of r.BASES_PROHIBIDAS) {
      expect(() => r.validarBaseVistaPrevia({ nombre: p.nombre })).toThrow();
      expect(() =>
        r.validarBaseVistaPrevia({ nombre: 'divoox-preview-x', id: p.id.toUpperCase() }),
      ).toThrow(/PROHIBIDO/);
    }
    expect(() => r.validarBaseVistaPrevia({ nombre: 'site-tumbite-db' })).toThrow();
    expect(() => r.validarBaseVistaPrevia({ nombre: 'otra-base' })).toThrow();
    expect(r.validarBaseVistaPrevia({ nombre: 'divoox-preview-textos', id: 'abc' })).toBe(true);
  });

  it('las dos bases prohibidas son las de verdad (producción y el sitio compartido)', () => {
    expect(r.BASES_PROHIBIDAS.map((b) => b.nombre).sort()).toEqual([
      'site-tumbite-db',
      'site-tumbite-pruebas-db',
    ]);
  });

  it('el worker queda atado a SU base y sin variables de producción', () => {
    const c = r.configWorker({
      nombre: 'divoox-preview-textos',
      idBase: '11111111-2222-3333-4444-555555555555',
      paquete: '/tmp/x',
      commit: 'abc1234',
    });
    expect(c.name).toBe('divoox-preview-textos');
    expect(c.account_id).toBe('4d9e131f2c18bc10ac4700d689d5556c');
    expect(c.d1_databases).toEqual([
      expect.objectContaining({ database_name: 'divoox-preview-textos' }),
    ]);
    expect(c.vars.VISTA_PREVIA_BASE).toBe('divoox-preview-textos');
    expect(c.vars.SITIO_URL).toBe('https://divoox-preview-textos.windoce1.workers.dev');
    expect(JSON.stringify(c)).not.toMatch(/sk_live|pk_live|divoox\.com|staging\.tumbite/);
    expect(() =>
      r.configWorker({
        nombre: 'divoox-preview-textos',
        idBase: r.BASES_PROHIBIDAS[0]?.id ?? '',
        paquete: '/tmp/x',
        commit: 'abc1234',
      }),
    ).toThrow(/PROHIBIDO/);
  });

  it('el aviso de Stripe de la vista previa escucha lo mismo que el principal y apunta a SU sitio', () => {
    expect([...r.EVENTOS_STRIPE].sort()).toEqual([...EVENTOS_PRINCIPAL].sort());
    expect(r.urlAvisoStripe('divoox-preview-textos')).toBe(
      'https://divoox-preview-textos.windoce1.workers.dev/datos/stripe/aviso',
    );
  });

  it('la siembra de ajustes solo agrega lo que falta y no lleva llaves ni dinero real', () => {
    const semilla = JSON.parse(
      readFileSync(
        fileURLToPath(
          new URL('../../../scripts/vista-previa/semilla-config.json', import.meta.url).href,
        ),
        'utf8',
      ),
    ) as Record<string, unknown>;
    expect(semilla.promociones_restaurante).toEqual({ encendidas: true });
    const sql = r.sqlSemillaConfig(semilla);
    expect(sql.split('\n').every((l) => l.startsWith('INSERT OR IGNORE INTO config'))).toBe(true);
    expect(JSON.stringify(semilla)).not.toMatch(/sk_|pk_|whsec_|ydk_|vista_previa_base/);
    expect(r.sqlSemillaConfig({ "a'b": "x'y" })).toContain("'a''b'");
  });

  it('el nombre del guion y el del servidor salen iguales de la misma rama', () => {
    for (const rama of [
      'fase-licencia-una-cara',
      'fase-A_B',
      `fase-${'x'.repeat(70)}`,
      'fase-tres--guiones-',
    ])
      expect(r.nombreVistaPrevia(rama)).toBe(nombreCompartido(rama));
  });

  it('el flujo de ramas apaga la fila compartida y no empuja a ningún sitio publicado', () => {
    const y = readFileSync(
      fileURLToPath(
        new URL('../../../.github/workflows/vista-previa-rama.yml', import.meta.url).href,
      ),
      'utf8',
    );
    expect(y).toContain('group: vista-previa-${{ github.ref_name }}');
    const sinComentarios = y
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');
    expect(sinComentarios).not.toMatch(/yapanel-pruebas|yapanel-build|group: publicar/);
    const viejo = readFileSync(
      fileURLToPath(new URL('../../../.github/workflows/pruebas-rama.yml', import.meta.url).href),
      'utf8',
    );
    expect(viejo).toContain("if: ${{ vars.VISTA_PREVIA_POR_RAMA != 'si' }}");
  });
  it('C-VISTA-PREVIA-TIEMPO: una rama de viajes cabe entera en el tiempo del trabajo', () => {
    // El 7 dic una rama de viajes corrió Perú, Carro y las pruebas S además del recorrido
    // de Comida y se cortó dos veces a los 90 minutos sin ninguna prueba fallida.
    const y = readFileSync(
      fileURLToPath(
        new URL('../../../.github/workflows/vista-previa-rama.yml', import.meta.url).href,
      ),
      'utf8',
    );
    const m = y.match(/timeout-minutes: \$\{\{ contains\([^)]*\) && (\d+) \|\| (\d+) \}\}/);
    expect(m).not.toBeNull();
    expect(Number(m![2])).toBeGreaterThanOrEqual(120);
  });
});
