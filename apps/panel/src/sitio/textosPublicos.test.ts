import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { presentacionDivoox } from '@tumbite/compartido';
import { DOCS } from './docs/guias';
import { DOCS_ZH } from './docs/guiasFlexZh';
import { TEXTOS_SITIO } from './textos';
import comoFunciona from './ComoFunciona.tsx?raw';
import flex from './Flex.tsx?raw';
import banner from './BannerCarretera.tsx?raw';
import landing from './Landing.tsx?raw';

/**
 * C-TEXTOS-PUBLICOS (13 nov 2026, orden de Richard) — todos los países. Lo que lee el público en la
 * web y en Docs: sin «Tumbite» (es el nombre interno), sin «Pronto / Muy pronto / En construcción»
 * fuera del aviso real de cobertura de una ciudad o zona (C-SOLO-LO-TERMINADO), sin anunciar Viajes
 * mientras está apagado, y sin nombrar Miami como si ya se lanzara (se prueba en Michigan y ninguna
 * ciudad está abierta al público). Las guías de Moto son de otro paquete y quedan fuera.
 */
const sinComentarios = (fuente: string) =>
  fuente
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
    .join('\n');

// C-FLEX-DOCS-CHINO: las guías de Flex en chino pasan por los mismos barridos.
const docs = [
  ...(['es', 'en'] as const).flatMap((i) =>
    DOCS[i].flatMap((s) =>
      s.guias
        .filter((g) => !/moto/.test(g.id))
        .map((g) => ({ id: `${i} ${s.id}/${g.id}`, texto: JSON.stringify(g) })),
    ),
  ),
  ...DOCS_ZH.flatMap((s) =>
    s.guias.map((g) => ({ id: `zh ${s.id}/${g.id}`, texto: JSON.stringify(g) })),
  ),
];

describe('textos públicos (C-TEXTOS-PUBLICOS)', () => {
  it('ninguna página pública ni guía dice «Tumbite»', () => {
    expect(JSON.stringify(TEXTOS_SITIO)).not.toMatch(/tumbite/i);
    for (const g of docs) expect(g.texto, g.id).not.toMatch(/tumbite/i);
  });

  it('Docs no promete con «pronto»: solo el aviso real de zonas sin cobertura', () => {
    for (const g of docs) {
      const texto = g.texto.replace(/qué zonas abren pronto/g, '');
      expect(texto, g.id).not.toMatch(
        /\bpronto\b|coming soon|en construcción|under construction|We’re coming to more soon/i,
      );
    }
  });

  it('«Cómo funciona», Flex y el banner no prometen lo que viene ni anuncian Viajes', () => {
    for (const fuente of [comoFunciona, flex, landing].map(sinComentarios))
      expect(fuente).not.toMatch(/muy pronto|coming soon|Lo que viene|What’s next/i);
    // El banner sí dice «Muy pronto en <ciudad>» en la página de una ciudad: es el aviso de cobertura.
    for (const fuente of [comoFunciona, flex, banner, landing].map(sinComentarios))
      expect(fuente).not.toMatch(/Comida · Viajes · Envíos|Food · Rides · Delivery/);
  });

  it('la portada y «Cómo funciona» no nombran Miami como lanzamiento', () => {
    const portada = JSON.stringify([
      TEXTOS_SITIO.es.hero,
      TEXTOS_SITIO.en.hero,
      TEXTOS_SITIO.es.preguntas,
      TEXTOS_SITIO.en.preguntas,
    ]);
    expect(portada).not.toMatch(/Miami/);
    expect(sinComentarios(comoFunciona)).not.toMatch(/Empezamos en Miami|We start in Miami/);
    expect(sinComentarios(banner)).not.toMatch(/lugar = 'Miami'/);
  });

  /**
   * C-STARTUP-DONDE-HACE-FALTA (16 dic 2026, Richard; reemplaza C-SIN-STARTUP del 30 nov). Divoox dice
   * con orgullo que es una startup de Estados Unidos, pero solo donde hace falta (candidatos, Gerentes
   * de Zona, socios, prensa) y siempre con la frase única `presentacionDivoox`, que vive en compartido.
   * Las pantallas de uso diario, la portada, el texto para buscadores y lo que sabe Camila de Docs no
   * escriben «startup» por su cuenta; y la frase nunca va con «beta», «estamos empezando» ni capital
   * semilla. «Prueba piloto» SÍ se dice donde hace falta (autoridades, socios, Camila cuando preguntan
   * quiénes somos, en los países sin filial constituida): se frena solo en el marketing público (la
   * web) y en las pantallas de uso diario (los textos de las apps: pedir, pagar, conducir). «Beta»,
   * «estamos empezando» y «capital semilla» se frenan siempre en todo lo público.
   */
  it('C-STARTUP-DONDE-HACE-FALTA: «startup» solo en la frase aprobada, nunca suelta en lo público', () => {
    for (const idioma of ['es', 'en'] as const)
      expect(presentacionDivoox(idioma)).not.toMatch(
        /\bbeta\b|empezando|getting started|semilla|seed/i,
      );
    expect(presentacionDivoox('es')).toBe(
      'Divoox es una startup de tecnología de delivery y logística de Estados Unidos, en pleno lanzamiento.',
    );
    // C-PORTADA-CAMPANA (30 nov 2026): el lema dice los servicios de hoy.
    expect(TEXTOS_SITIO.es.hero.etiqueta).toBe('Viajes, envíos y comida');
    expect(TEXTOS_SITIO.en.hero.etiqueta).toBe('Rides, delivery and food');
    const raiz = join(__dirname, '..', '..', '..', '..');
    const archivos = (d: string): string[] =>
      readdirSync(join(raiz, d)).flatMap((n) => {
        const r = `${d}/${n}`;
        if (statSync(join(raiz, r)).isDirectory()) return archivos(r);
        return /\.(tsx?|mjs|html)$/.test(n) && !n.includes('.test.') ? [r] : [];
      });
    const publicos = [
      ...archivos('apps/panel/src/sitio'),
      ...archivos('apps/panel/scripts'),
      'apps/panel/index.html',
      'apps/servidor/src/camila/cerebro.ts',
      'apps/servidor/src/camila/docsPublicos.ts',
    ];
    const conStartup = publicos.filter((f) =>
      /\bstartup\b/i.test(readFileSync(join(raiz, f), 'utf8')),
    );
    expect(conStartup).toEqual([]);
    // Nunca en lo público: «beta», «estamos empezando», capital semilla.
    const siempre =
      /\bbeta\b|estamos empezando|we(?:'|’)re just getting started|capital semilla|seed (?:round|capital)/i;
    const conSiempre = [...publicos, 'packages/compartido/src/idiomas.ts'].filter((f) =>
      siempre.test(readFileSync(join(raiz, f), 'utf8')),
    );
    expect(conSiempre).toEqual([]);
    // «Piloto» frenado solo en el marketing (la web) y en los textos de uso diario de las apps.
    const piloto = /prueba(?:s)? piloto|plan piloto|en piloto|pilot (?:program|test|phase)/i;
    const conPiloto = [
      ...archivos('apps/panel/src/sitio'),
      'apps/panel/index.html',
      'packages/compartido/src/idiomas.ts',
    ].filter((f) => piloto.test(readFileSync(join(raiz, f), 'utf8')));
    expect(conPiloto).toEqual([]);
  });
  /**
   * C-MOTODRIVER (30 nov 2026, orden de Richard por Gerencia, roadmap 1e): los que trabajan en moto se
   * ofenden con «mototaxista». En todo lo visible (apps, web, panel, Camila, Docs y guías) al que
   * maneja una moto se le dice «Motodriver» y al que maneja un carro, «Autodriver». Se revisa todo el
   * código de las apps, el servidor y las piezas comunes, fuera de los comentarios. Solo se exceptúan
   * los reconocedores de lo que ESCRIBE la persona (Camila y el buscador de Docs entienden la palabra
   * vieja, pero nunca la dicen).
   */
  it('C-MOTODRIVER: nada visible dice «mototaxista» ni «taxista»; se dice Motodriver y Autodriver', () => {
    const raiz = join(__dirname, '..', '..', '..', '..');
    const fuentes = (d: string): string[] =>
      readdirSync(join(raiz, d)).flatMap((n) => {
        const r = `${d}/${n}`;
        if (['node_modules', 'dist', 'dist-web', '.dist-worker'].includes(n)) return [];
        if (statSync(join(raiz, r)).isDirectory()) return fuentes(r);
        return /\.(tsx?|mjs|json)$/.test(n) && !/\.(test|spec)\./.test(n) ? [r] : [];
      });
    const reconocedores = [
      'apps/panel/src/sitio/docs/sinonimos.ts',
      'apps/servidor/src/camila/papeles.ts',
      'apps/servidor/src/camila/herramientas.ts',
      'apps/servidor/src/camila/frecuentes.ts',
    ];
    const prohibido =
      /mototaxistas?|\btaxistas?\b|\bconductor(es)? de (moto|carro)\b|\bmoto drivers?\b|\btaxi drivers?\b/i;
    const todas = [
      'apps/cliente/src',
      'apps/repartidor/src',
      'apps/restaurante/src',
      'apps/panel/src',
      // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex vive aparte.
      'apps/flex/src',
      'apps/servidor/src',
      'packages/compartido/src',
      'packages/movil/src',
    ].flatMap(fuentes);
    expect(todas.length).toBeGreaterThan(500);
    const malos = todas
      .filter((f) => !reconocedores.includes(f))
      .flatMap((f) =>
        sinComentarios(readFileSync(join(raiz, f), 'utf8'))
          .split('\n')
          .filter((l) => prohibido.test(l))
          .map((l) => `${f}: ${l.trim().slice(0, 120)}`),
      );
    expect(malos).toEqual([]);
    // Y se dice el nombre nuevo donde se habla del alta y de la espera del pasajero.
    expect(JSON.stringify(DOCS)).toMatch(/Autodriver/);
    expect(JSON.stringify(DOCS)).toMatch(/Motodriver/);
  });
});

/**
 * C-COMISION-10-13 (7 dic 2026, orden de Richard) — todos los países. La web y Docs dicen un solo
 * modelo para los comercios (10 % los tres primeros meses, 13 % desde el cuarto, con 3 puntos para
 * publicidad). Nada de los planes viejos, del 5 % de la recogida ni de «la mitad de comisión».
 */
describe('C-COMISION-10-13 · la comisión de los comercios en la web y Docs', () => {
  const PLANES_VIEJOS =
    /plan (Inicial|Crece|Élite)|Inicial, Crece|Starter plan|Starter, Growth|\b7[.,]5 ?%|\b12[.,]5 ?%|mitad de (la )?comisi|half the commission|5 ?% de comisión|5% commission/i;

  it('ni la portada, ni «Cómo funciona», ni las guías nombran los planes viejos', () => {
    expect(JSON.stringify(TEXTOS_SITIO)).not.toMatch(PLANES_VIEJOS);
    expect(sinComentarios(comoFunciona)).not.toMatch(PLANES_VIEJOS);
    for (const g of docs) expect(g.texto, g.id).not.toMatch(PLANES_VIEJOS);
  });

  it('la sección de comercios de la portada muestra el 10 %, el 13 % y la publicidad, en los dos idiomas', () => {
    const es = JSON.stringify(TEXTOS_SITIO.es.restaurantes);
    const en = JSON.stringify(TEXTOS_SITIO.en.restaurantes);
    expect(es).toMatch(/10 %.*13 %.*publicidad.*prioridad.*banner/);
    expect(en).toMatch(/10%.*13%.*advertising.*priority.*banner/);
    expect(es).toMatch(/tres primeros meses/);
    expect(en).toMatch(/first three months/);
  });

  it('«Cómo funciona» explica las dos etapas y la publicidad, y su ejemplo cuadra con el 10 %', () => {
    const f = sinComentarios(comoFunciona);
    expect(f).toMatch(/10 % tus tres primeros meses.*13 % desde el cuarto mes/);
    expect(f).toMatch(/10% for your first three months.*13% from month four/);
    expect(f).toMatch(
      /se invierten completos en tres cosas para ti: publicidad.*prioridad en el posicionamiento.*banner de tu negocio/,
    );
    expect(f).toMatch(
      /go entirely into three things for you: advertising.*priority placement.*banner for your business/,
    );
    // 30 de comida al 10 %: 27,00 al restaurante; 9,00 al repartidor; 3,98 a Divoox = 39,98.
    expect(f).toContain("'27,00 USD'");
    expect(f).toContain("'3,98 USD'");
    expect(f).toContain("'$27.00'");
    expect(f).toContain("'$3.98'");
  });
});
