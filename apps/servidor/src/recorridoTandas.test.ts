import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-RECORRIDO-TANDAS (16 nov 2026) — todos los países. El recorrido completo en un solo carril pasó
 * de su límite de 20 minutos tres veces seguidas y frenó la publicación (76 pruebas, ~15,5 min de
 * pruebas más la compilación). Ahora corre en tres tandas en paralelo, armadas por tiempo medido.
 * Candado: ninguna prueba se queda sin correr ni corre dos veces, cada tanda tiene su límite y su
 * aviso al 70 % con el mismo número, y el aviso sale justo al pasar ese umbral.
 * 21 nov 2026: la tanda 3 («todo lo demás») ya rozaba los 20 minutos (19 min 39 s en una corrida verde)
 * y se cortó tres veces seguidas, frenando toda publicación: «todo lo demás» se parte en dos (3 y 4).
 * 26 dic 2026 (tren 29): la 3 se cortó otra vez, por la 76 de 88 y sin una prueba rota. Los tiempos eran
 * del 1 dic y lo nuevo pesaba 6 s. Ahora TODO se reparte por la medición de la nube, con margen exigido.
 */
const raiz = (f: string) => fileURLToPath(new URL(`../../../${f}`, import.meta.url).href);

type Peso = (unidad: string) => number;
type Tandas = {
  NUMERO_DE_TANDAS: number;
  MARGEN_SEGUNDOS: number;
  PESO_SIN_MEDIR: number;
  PARTIDOS: Map<string, Map<string, string>>;
  TIEMPOS: { corridas: number[]; segundos: Record<string, number> };
  archivosDeRecorrido: () => string[];
  unidadesDe: (archivos: string[]) => string[];
  unidadDe: (archivo: string, titulo: string) => string;
  pesoDe: Peso;
  sinMedir: (unidades: string[]) => string[];
  repartir: (unidades: string[], peso: Peso, cuantas: number) => string[][];
  tandasPasadas: (tandas: string[][], peso: Peso) => { tanda: number; segundos: number }[];
  reparto: () => string[][];
  argumentos: (unidades: string[]) => string[];
  pruebasRepetidas: (fuente: string, repartida: string) => string[];
};
type ConTiempo = {
  UMBRAL: number;
  CORTE: number;
  avisoDeTiempo: (nombre: string, segundos: number, limiteMin: number) => string | null;
};
type Medir = {
  medirRegistro: (texto: string) => Map<string, number> | null;
  juntar: (m: Map<string, number>[]) => Map<string, number>;
};
const tandas = async () => (await import(raiz('scripts/recorrido/tandas.mjs'))) as Tandas;

describe('C-RECORRIDO-TANDAS', () => {
  it('todo archivo del recorrido corre en exactamente una tanda', async () => {
    const t = await tandas();
    const todas = t.archivosDeRecorrido();
    expect(todas.length).toBeGreaterThan(30);
    const reparto = t.reparto();
    expect(reparto).toHaveLength(t.NUMERO_DE_TANDAS);
    expect(reparto.flat().sort()).toEqual(t.unidadesDe(todas).sort());
    for (const [i, us] of reparto.entries()) expect(us.length, `tanda ${i + 1}`).toBeGreaterThan(0);
    // Y es lo que de verdad recibe Playwright: solo un archivo partido por idioma se repite, y cada
    // mitad deja fuera justo la prueba del otro idioma.
    const recibidos = reparto.flatMap((us) => t.argumentos(us)).filter((a) => a.startsWith('e2e/'));
    expect([...new Set(recibidos)].sort()).toEqual(todas.map((f) => `e2e/recorrido/${f}`));
    expect(recibidos).toHaveLength(t.unidadesDe(todas).length);
  });

  it('el pedido de punta a punta se parte por idioma sin perder ni repetir ninguno', async () => {
    const t = await tandas();
    const fuente = readFileSync(raiz('e2e/recorrido/recorrido.spec.ts'), 'utf8');
    expect(fuente).toContain("for (const idioma of ['en', 'es'] as const) {");
    expect(fuente).toContain('test(`recorrido completo de un pedido (${idioma})`');
    const titulo = (i: string) => `recorrido completo de un pedido (${i})`;
    const partes = t.PARTIDOS.get('recorrido.spec.ts')!;
    expect([...partes.keys()]).toEqual(['en', 'es']);
    for (const [idioma, fuera] of partes) {
      // eslint-disable-next-line security/detect-non-literal-regexp -- patrones fijos de tandas.mjs
      const corren = ['en', 'es'].filter((i) => !new RegExp(fuera).test(titulo(i)));
      expect(corren).toEqual([idioma]);
      expect(t.unidadDe('recorrido.spec.ts', titulo(idioma))).toBe(`recorrido.spec.ts#${idioma}`);
      // Pasa sin comillas por dos consolas: nada que ellas interpreten.
      expect(fuera).toMatch(/^[\w.]+$/);
      expect(t.argumentos([`recorrido.spec.ts#${idioma}`])).toEqual([
        'e2e/recorrido/recorrido.spec.ts',
        '--grep-invert',
        fuera,
      ]);
    }
    // Si los dos idiomas cayeran juntos, el archivo va entero.
    expect(t.argumentos(['recorrido.spec.ts#en', 'recorrido.spec.ts#es'])).toEqual([
      'e2e/recorrido/recorrido.spec.ts',
    ]);
  });

  it('una prueba nueva en recorrido.spec.ts no puede correr en las dos mitades', async () => {
    const t = await tandas();
    const fuente = readFileSync(raiz('e2e/recorrido/recorrido.spec.ts'), 'utf8');
    const repartida = 'recorrido completo de un pedido (${idioma})';
    expect(
      t.pruebasRepetidas(fuente, repartida),
      'recorrido.spec.ts se parte por idioma: pon la prueba nueva en su propio archivo .spec.ts',
    ).toEqual([]);
    // El control la ve: sin sufijo de idioma, con sufijo, saltada, o la misma repetida.
    const con = (linea: string) => t.pruebasRepetidas(`${fuente}\n${linea}`, repartida);
    expect(con("test('algo nuevo', async () => {});")).toEqual(['algo nuevo']);
    expect(con("test('algo nuevo (es)', async () => {});")).toEqual(['algo nuevo (es)']);
    expect(con("test.skip(\n  'algo saltado', async () => {});")).toEqual(['algo saltado']);
    expect(con(`test(\`${repartida}\`, async () => {});`)).toEqual([repartida]);
    // Lo que no es una prueba aparte no cuenta.
    expect(con("await test.step('un paso', async () => {}); test.setTimeout(5);")).toEqual([]);
  });

  it('una prueba no deja una ciudad real en un punto falso para las que comparten su tanda', () => {
    // 26 dic 2026: panelCelular sembraba Novi en (10, -70) y el regalo en inglés, al caer en su misma
    // tanda, recibía «Todavía no llegamos a esa dirección» (verify 51975918948).
    const panel = readFileSync(raiz('e2e/recorrido/panelCelular.spec.ts'), 'utf8');
    expect(panel).toContain("['US-MI-NOVI', 'Novi', 'US', 'America/Detroit', 42.4806, -83.4755]");
    expect(panel).toContain("'VE', 'America/Caracas', 8.6219, -71.6506]");
    expect(panel).not.toMatch(/'\$\{tz\}', -?\d/);
  });

  it('ninguna tanda pasa del margen con los tiempos medidos en la nube', async () => {
    const t = await tandas();
    expect(t.MARGEN_SEGUNDOS).toBeLessThanOrEqual(600);
    expect(t.TIEMPOS.corridas.length).toBeGreaterThan(0);
    const sinMedir = t.sinMedir(t.unidadesDe(t.archivosDeRecorrido()));
    expect(
      t.tandasPasadas(t.reparto(), t.pesoDe),
      `Refresca con scripts/recorrido/medir-tandas.mjs o suma una tanda. Sin medir: ${sinMedir.join(', ') || 'ninguna'}`,
    ).toEqual([]);
  });

  it('26 dic 2026: el reparto viejo (cinco tandas, tabla del 1 dic) no pasa este control', async () => {
    const t = await tandas();
    const viejos = new Map([
      ['redisenoDriver', 266],
      ['regresoPasajero', 115],
      ['conectarDeslizando', 101],
      ['panelCelular', 96],
      ['accesibilidad', 80],
      ['recogerCompleto', 48],
      ['referidosEquipos', 48],
      ['formularioPorPasos', 39],
      ['envios', 34],
      ['tiendas', 32],
      ['carro', 30],
      ['tasaBolivar', 29],
      ['fichasSinCortes', 24],
      ['cambiarCiudadAdmin', 18],
      ['sesion', 16],
      ['pantallasDeEntrada', 14],
      ['corregirCorreoAdmin', 12],
      ['versionVisible', 11],
      ['notaPlato', 10],
    ]);
    const pesoViejo = (u: string) => viejos.get(u.replace('.spec.ts', '')) ?? 6;
    const fijas = [
      ['recorrido.spec.ts#en', 'recorrido.spec.ts#es'],
      [
        'serviciosConectados.spec.ts',
        'internacional.spec.ts',
        'ciudadJuego.spec.ts',
        'flexBloque.spec.ts',
        'regalosDivoox.spec.ts',
        'agenteDivoox.spec.ts',
      ],
      ['camila.spec.ts', 'correoObligatorio.spec.ts'],
    ];
    const resto = t
      .unidadesDe(t.archivosDeRecorrido())
      .filter((u) => u in t.TIEMPOS.segundos && !fijas.flat().includes(u));
    const [tres, cuatro] = t.repartir(resto, pesoViejo, 2) as [string[], string[]];
    const pasadas = t.tandasPasadas([fijas[0]!, fijas[1]!, tres, cuatro, fijas[2]!], t.pesoDe);
    expect(pasadas.map((p) => p.tanda)).toContain(3);
    // Con la tabla vieja la 3 y la 4 se veían parejas: por eso nadie lo notó.
    const suma = (us: string[], peso: Peso) => us.reduce((s, u) => s + peso(u), 0);
    expect(Math.abs(suma(tres, pesoViejo) - suma(cuatro, pesoViejo))).toBeLessThan(60);
  });

  it('lo que nadie ha medido pesa como una prueba de verdad', async () => {
    const t = await tandas();
    expect(t.pesoDe('algoNuevo.spec.ts')).toBe(t.PESO_SIN_MEDIR);
    expect(t.PESO_SIN_MEDIR).toBeGreaterThanOrEqual(30);
    expect(t.sinMedir(['algoNuevo.spec.ts', 'camila.spec.ts'])).toEqual(['algoNuevo.spec.ts']);
  });

  it('la medición sale del registro de la nube, y una tanda cortada o con fallos no cuenta', async () => {
    const m = (await import(raiz('scripts/recorrido/medir-tandas.mjs'))) as Medir;
    const linea = (seg: number, texto: string) =>
      `${new Date(Date.UTC(2026, 11, 26, 16, 0, seg)).toISOString()} ${texto}`;
    const verde = [
      linea(0, 'Running 4 tests using 1 worker'),
      linea(10, '  ✓   1 e2e/recorrido/carro.spec.ts:5:7 › un viaje (es) (6.0s)'),
      linea(30, '  ✓   2 e2e/recorrido/carro.spec.ts:5:7 › un viaje (en) (20.0s)'),
      linea(30, '  -   3 e2e/recorrido/soloStaging.spec.ts:9:5 › se salta aquí'),
      linea(
        50,
        '  ✓   4 e2e/recorrido/recorrido.spec.ts:140:3 › recorrido completo de un pedido (es) (20s)',
      ),
    ];
    // Entra también lo que se prepara antes del archivo (los 4 s de más de la primera).
    expect(m.medirRegistro(verde.join('\n'))).toEqual(
      new Map([
        ['carro.spec.ts', 30],
        ['soloStaging.spec.ts', 0],
        ['recorrido.spec.ts#es', 20],
      ]),
    );
    expect(m.medirRegistro(verde.slice(0, 4).join('\n'))).toBeNull();
    expect(m.medirRegistro(verde.join('\n').replace('✓   2', '✘   2'))).toBeNull();
    expect(
      m.juntar([
        new Map([['a', 10.4]]),
        new Map([
          ['a', 30.6],
          ['b', 0],
        ]),
      ]),
    ).toEqual(
      new Map([
        ['a', 31],
        ['b', 1],
      ]),
    );
  });

  it('la corrida tiene todas las tandas en paralelo, cada una con su aviso al 70 % de su límite', async () => {
    const t = await tandas();
    const y = readFileSync(raiz('.github/workflows/verify.yml'), 'utf8');
    expect(y).toMatch(/recorrido:\n\s+runs-on: ubuntu-latest\n\s+strategy:/);
    const lista = Array.from({ length: t.NUMERO_DE_TANDAS }, (_, i) => i + 1).join(', ');
    expect(y).toContain(`tanda: [${lista}]\n`);
    expect(y).not.toMatch(/needs: verify/);
    const limite = /con-tiempo\.mjs (\d+) /.exec(y)?.[1];
    const corte =
      /npm run recorrido -- \$\(node scripts\/recorrido\/tandas\.mjs[^\n]*\n\s+timeout-minutes: (\d+)/.exec(
        y,
      )?.[1];
    expect(limite).toBeTruthy();
    expect(corte).toBe(limite);
    // El recorrido ya no corre entero en un solo carril.
    expect(y.match(/npm run recorrido/g)).toHaveLength(1);
  });

  it('avisa al pasar el 70 % del límite, y no antes', async () => {
    const c = (await import(raiz('scripts/recorrido/con-tiempo.mjs'))) as ConTiempo;
    expect(c.UMBRAL).toBe(0.7);
    expect(c.avisoDeTiempo('Recorrido, tanda 3', 14 * 60, 20)).toBeNull();
    const aviso = c.avisoDeTiempo('Recorrido, tanda 3', 14 * 60 + 30, 20);
    expect(aviso).toContain('Recorrido, tanda 3');
    expect(aviso).toContain('73 %');
  });

  it('si no alcanza el tiempo, la tanda lo dice antes de que GitHub la corte en silencio', async () => {
    const c = (await import(raiz('scripts/recorrido/con-tiempo.mjs'))) as ConTiempo;
    expect(c.CORTE).toBeLessThan(1);
    // Una tanda de mentira que dice «1 de 3» y se queda pegada; límite de 3 segundos.
    const falsa =
      "echo 'Running 3 tests using 1 worker'; echo '  ✓  1 e2e/recorrido/a.spec.ts:1:1 › uno (1.0s)'; sleep 60";
    const r = spawnSync(
      process.execPath,
      [raiz('scripts/recorrido/con-tiempo.mjs'), '0.05', 'Recorrido, tanda 9', '--', falsa],
      { encoding: 'utf8', env: { PATH: process.env.PATH }, timeout: 20_000 },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(
      '::warning title=Tiempo del recorrido::Recorrido, tanda 9 pasó del 70 %',
    );
    expect(r.stdout).toMatch(
      /::error title=Tiempo del recorrido::Recorrido, tanda 9 NO ALCANZÓ A TERMINAR.*iba por la 1 de 3 pruebas \(faltaban 2\); ninguna falló\. Reparte de nuevo/,
    );
  }, 25_000);

  it('el resultado de la tanda es el de sus pruebas', () => {
    const correr = (comando: string) =>
      spawnSync(
        process.execPath,
        [raiz('scripts/recorrido/con-tiempo.mjs'), '1', 'Recorrido, tanda 9', '--', comando],
        { encoding: 'utf8', env: { PATH: process.env.PATH }, timeout: 20_000 },
      ).status;
    expect(correr('exit 0')).toBe(0);
    expect(correr('exit 3')).toBe(3);
  }, 25_000);
});
