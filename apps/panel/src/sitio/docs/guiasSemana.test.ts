import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { capturaExiste } from './capturasAlmacenPruebas';
import type { Guia } from './guias';
import { DOCS } from './guias';
import { GUIAS_CARRO } from './carro';
import { GUIAS_SEMANA } from './semana';
import { GUIAS_MOTO } from './borradores/moto';
import { buscarGuias, ideasDeBusqueda, palabrasDeBusqueda, resaltar } from './buscar';
import { SINONIMOS } from './sinonimos';
import { iconoDeGuia } from './iconosGuia';
import { TEXTOS_FLEX, imgFlex } from '../Flex';
import { TEXTOS_SITIO } from '../textos';

/**
 * C-DOCS-CARRO y C-DOCS-SEMANA (14 nov 2026) — todos los países: lo construido esta semana tiene su
 * guía pública con capturas REALES que existen, en los dos idiomas con los mismos ids y pasos, sin
 * «Pronto» ni nada interno, y el buscador de Docs la encuentra con palabras normales.
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const PROHIBIDAS = [
  'pronto',
  'coming soon',
  'tumbite',
  '/datos',
  'superadmin',
  'checkr',
  'stripe',
  'twilio',
  'precio de prueba',
  'test price',
  'caracas',
  'miami',
];

/** C-CAPTURAS-POR-IDIOMA: lo que una guía en inglés no nombra (solo se ve en las capturas de Venezuela). */
const AJENO_EN_INGLES = [
  'vigía',
  'bolívar',
  'bolivar',
  'mobile payment',
  'pago móvil',
  'venezuela',
  'zelle',
];

/**
 * Camiones existe solo en Venezuela, y su caso en inglés es el de quien está en Estados Unidos y contrata
 * un camión para su familia allá (dictado por Richard; decisión de Gerencia, 26 dic 2026). Estas dos guías
 * nombran el país, y nada más de la lista.
 */
const CAMIONES_EN_VENEZUELA = new Set(['hire-a-truck', 'offer-your-truck']);

const todas = (idioma: 'es' | 'en'): Guia[] => [
  ...GUIAS_CARRO[idioma].pasajero,
  ...GUIAS_CARRO[idioma].conductor,
  ...Object.values(GUIAS_SEMANA[idioma]).flat(),
];
const publicadas = (idioma: 'es' | 'en') =>
  new Map(DOCS[idioma].flatMap((s) => s.guias.map((g) => [g.id, s.id] as const)));

describe('C-DOCS-SEMANA: guías nuevas publicadas con capturas reales', () => {
  it('están publicadas en Docs, en su sección, en español y en inglés con los mismos ids', () => {
    const es = todas('es');
    const en = todas('en');
    expect(en.map((g) => g.id)).toEqual(es.map((g) => g.id));
    for (const idioma of ['es', 'en'] as const) {
      const mapa = publicadas(idioma);
      for (const g of todas(idioma)) expect(mapa.has(g.id), g.id).toBe(true);
    }
    expect(publicadas('es').get('ride-car')).toBe('ordering');
    expect(publicadas('es').get('drive-car')).toBe('drivers');
    expect(publicadas('es').get('drive-car-signup')).toBe('drivers');
  });

  it('cada guía lleva sus capturas (tres o más si tiene varios pasos) y existen', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const g of todas(idioma)) {
        const minimo = g.pasos.length > 2 ? 3 : 1;
        expect(g.capturas?.length ?? 0, g.id).toBeGreaterThanOrEqual(minimo);
        for (const c of g.capturas ?? []) {
          expect(c.src).toMatch(/^\/docs\/recorrido-[a-z0-9-]+\.webp$/);
          expect(c.src.endsWith(`-${idioma}.webp`), c.src).toBe(true);
          expect(capturaExiste(c.src), c.src).toBe(true);
          expect(c.alt.length).toBeGreaterThan(10);
        }
      }
  });

  it('los dos idiomas van completos: mismos pasos, explicación y capturas', () => {
    const es = todas('es');
    const en = todas('en');
    es.forEach((g, i) => {
      const otra = en.at(i);
      expect(otra?.pasos.length, g.id).toBe(g.pasos.length);
      expect(otra?.explicacion?.length, g.id).toBe(g.explicacion?.length);
      expect(otra?.capturas?.length, g.id).toBe(g.capturas?.length);
    });
  });

  it('sin «Pronto», sin nada interno y sin ciudades que no son las de las capturas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const texto = JSON.stringify(todas(idioma)).toLowerCase();
      for (const p of PROHIBIDAS) expect(texto, p).not.toContain(p);
    }
  });

  it('C-CAPTURAS-POR-IDIOMA: en inglés, Carro se enseña con ejemplos de Estados Unidos', () => {
    // Regla de Richard (15 nov 2026): al cambiar el idioma cambia la captura Y sus ejemplos. Las guías
    // en inglés no hablan de lo que solo se ve en las capturas de Venezuela…
    const ingles = JSON.stringify(GUIAS_CARRO.en).toLowerCase();
    for (const ajeno of AJENO_EN_INGLES) expect(ingles, ajeno).not.toContain(ajeno);
    // C-DOCS-SIN-DATOS-REALES (18 nov 2026): los ejemplos son del país del idioma, pero sin ciudad.
    expect(ingles).not.toMatch(/novi|michigan/);
    // …y el guion toma cada idioma en su ciudad: español en El Vigía, inglés en Novi, Michigan.
    const guion = readFileSync(
      join(__dirname, '..', '..', '..', '..', '..', 'scripts', 'recorrido', 'capturas-carro.mjs'),
      'utf8',
    );
    expect(guion).toMatch(/correr\(LUGARES\.ve, \['es'\]\)/);
    expect(guion).toMatch(/correr\(LUGARES\.us, \['en'\]\)/);
    expect(guion).toContain("id: 'US-MI-NOVI'");
  });

  it('C-CAPTURAS-POR-IDIOMA: en inglés, Moto, Comida, Envíos y Flex se enseñan con ejemplos de Estados Unidos', () => {
    // 15 nov 2026 (segunda parte): lo mismo que Carro para el resto de las guías con capturas del
    // recorrido. El inglés no habla de lo que solo existe en Venezuela (pago móvil, bolívares, El Vigía)…
    const moto = [...GUIAS_MOTO.en.pasajero, ...GUIAS_MOTO.en.conductor];
    const semana = Object.values(GUIAS_SEMANA.en).flat();
    for (const [nombre, guias] of [
      ['moto', moto],
      ['semana', semana],
    ] as const) {
      const ingles = JSON.stringify(guias.map((g) => ({ ...g, id: '' }))).toLowerCase();
      for (const ajeno of AJENO_EN_INGLES)
        expect(ingles, `${nombre}: ${ajeno}`).not.toContain(ajeno);
      // …y ninguna captura en inglés sale de una pasada de Venezuela.
      for (const g of guias)
        for (const c of g.capturas ?? []) expect(c.src, g.id).not.toMatch(/-ve-/);
    }
    // C-DOCS-SIN-DATOS-REALES (18 nov 2026): con ejemplos de Estados Unidos, pero sin nombrar la ciudad.
    expect(JSON.stringify(moto)).not.toMatch(/Novi|Michigan/);
    expect(JSON.stringify(semana)).not.toMatch(/Novi|Michigan/);
    // Las guías cuyo tema es propio de los países donde se cobra en mano dicen en inglés, con
    // honestidad, que eso no se usa en Estados Unidos (no enseñan una pantalla de otro país).
    const porId = new Map([...moto, ...semana].map((g) => [g.id, JSON.stringify(g)]));
    for (const id of [
      'pay-on-delivery-venezuela',
      'driver-cash-mobile-payment-venezuela',
      'driver-commission-balance-top-up',
      'drive-moto-saldo',
    ])
      expect(porId.get(id), id).toMatch(/in the United States/);
    // Cada guion toma el español en su ciudad y el inglés en Novi, Michigan.
    const guion = (nombre: string) =>
      readFileSync(
        join(__dirname, '..', '..', '..', '..', '..', 'scripts', 'recorrido', nombre),
        'utf8',
      );
    const motoGuion = guion('capturas-moto-venezuela.mjs');
    expect(motoGuion).toMatch(/correr\(LUGARES\.ve, \['es'\]\)/);
    expect(motoGuion).toMatch(/correr\(LUGARES\.us, \['en'\]\)/);
    expect(motoGuion).toContain("id: 'US-MI-NOVI'");
    const comidaGuion = guion('capturas-comida-venezuela.mjs');
    expect(comidaGuion).toMatch(/correrVe\(\['es'\]\)/);
    expect(comidaGuion).toMatch(/correrUs\(\['en'\]\)/);
    expect(comidaGuion).toContain("id: 'US-MI-NOVI'");
    // Y TODAS las guías públicas en inglés (también las de Flex y las que solo citan a otra): ni el
    // texto ni el `alt` o el pie de una captura nombran lo que es de Venezuela.
    const todasEn = DOCS.en.flatMap((sec) => sec.guias);
    expect(todasEn.length).toBeGreaterThan(100);
    for (const g of todasEn) {
      const texto = JSON.stringify({ ...g, id: '' }).toLowerCase();
      for (const ajeno of [...AJENO_EN_INGLES, 'caracas', 'bcv', 'cédula', 'national id']) {
        if (ajeno === 'venezuela' && CAMIONES_EN_VENEZUELA.has(g.id)) continue;
        expect(texto, `${g.id}: ${ajeno}`).not.toContain(ajeno);
      }
      for (const c of g.capturas ?? []) expect(c.src, g.id).not.toMatch(/-ve-/);
    }
    expect(JSON.stringify(todasEn.find((g) => g.id === 'hire-a-truck'))).toMatch(
      /If you are in the United States/,
    );
    expect(guion('capturas-flex.mjs')).toMatch(
      /idiomaPasada === 'en' \? NOMBRES\.en : NOMBRES\.es/,
    );
    const flexGuion = (nombre: string) =>
      readFileSync(
        join(__dirname, '..', '..', '..', '..', '..', 'scripts', 'flex', nombre),
        'utf8',
      );
    expect(flexGuion('capturas.mjs')).toMatch(/correr\(LUGARES\.us, \['en'\]\)/);
    expect(flexGuion('capturas.mjs')).toContain('Novi, MI 48375');
    expect(flexGuion('capturas-cobro.mjs')).toMatch(/correrUs\(\['en'\]\)/);
    // C-DOCS-SIN-DATOS-REALES (18 nov 2026): el guion del cobro ya no escribe direcciones de una ciudad.
    expect(flexGuion('capturas-cobro.mjs')).toContain("'123 Main Street'");
    const enviosGuion = guion('capturas-envios.mjs');
    expect(enviosGuion).toContain("id: 'US-MI-NOVI'");
    expect(enviosGuion).not.toMatch(/'Test (Driver|Sender|recipient)'/);
  });

  it('C-CAPTURAS-POR-IDIOMA: la web pública en inglés se enseña con ejemplos de Estados Unidos', () => {
    // 15 nov 2026 (tercera parte, EE. UU.): la regla vale también para la web. La página de Flex en
    // inglés no enseña el cobro contra entrega (allá no existe): dice que no se usa y muestra la
    // recarga con tarjeta y la parada sin nada que cobrar, con capturas de Novi.
    const { paises, ...resto } = TEXTOS_FLEX.en;
    const ingles = JSON.stringify(resto).toLowerCase();
    for (const ajeno of [...AJENO_EN_INGLES, 'caracas', 'bcv', 'cédula', 'national id'])
      expect(ingles, `flex: ${ajeno}`).not.toContain(ajeno);
    expect(TEXTOS_FLEX.en.cobro.texto).toMatch(
      /In the United States .* doesn’t use cash on delivery/,
    );
    expect(TEXTOS_FLEX.en.cobro.texto).toMatch(/by card/);
    // C-DOCS-SIN-DATOS-REALES (18 nov 2026): con ejemplos de Estados Unidos, sin nombrar la ciudad.
    expect(JSON.stringify(TEXTOS_FLEX.en.cobro)).not.toMatch(/Novi|Michigan/);
    // La tarjeta del país sí nombra a Venezuela (es dónde funciona el producto, no un ejemplo), sin
    // sus monedas ni sus formas de pago.
    const tarjetas = JSON.stringify(paises).toLowerCase();
    for (const ajeno of ['bolívar', 'bolivar', 'pago móvil', 'zelle', 'vigía', 'caracas'])
      expect(tarjetas, `flex, países: ${ajeno}`).not.toContain(ajeno);
    // Las capturas del pago en inglés no son las del cobro contra entrega (tomadas en Venezuela)…
    expect(TEXTOS_FLEX.en.cobro.img1).toBe('panel-recarga');
    expect(TEXTOS_FLEX.en.cobro.img2).toBe('driver-entrega');
    expect(TEXTOS_FLEX.es.cobro.img1).toBe('panel-caja');
    // El español sigue enseñando el cobro contra entrega de Venezuela, con sus capturas.
    expect(TEXTOS_FLEX.es.cobro.img2).toBe('driver-cobrar');
    expect(TEXTOS_FLEX.es.cobro.texto).toMatch(/En Venezuela el cliente paga al recibir/);
    // C-PAQUETE-DIETA (10 dic): esas dos salen de la carpeta de las guías, ya no copiadas.
    for (const n of ['panel-caja', 'driver-cobrar'])
      expect(existsSync(join(PUBLICO, imgFlex(n, 'es'))), n).toBe(true);
    // …y esas no existen en inglés en la carpeta de la web: nadie las puede volver a enlazar.
    const flex = readdirSync(join(PUBLICO, 'flex'));
    for (const vieja of [
      'driver-cobrar',
      'panel-caja',
      'panel-cobro-envio',
      'panel-etiqueta-cobro',
      'panel-retiro',
    ])
      expect(flex, vieja).not.toContain(`${vieja}-en.webp`);
    // C-PAQUETE-DIETA (9 dic 2026): ni en español las que la página de Flex no enseña (viven en Docs).
    for (const sobra of ['panel-cobro-envio', 'panel-etiqueta-cobro', 'panel-retiro'])
      expect(flex, sobra).not.toContain(`${sobra}-es.webp`);
    // Cada imagen que la página de Flex muestra en inglés existe.
    const en = TEXTOS_FLEX.en;
    for (const n of [
      ...en.punta.pasos.map((p) => p.img),
      en.ubicacion.img1,
      en.ubicacion.img2,
      en.cobro.img1,
      en.cobro.img2,
      en.sinTecnologia.panel,
    ])
      // C-PAQUETE-DIETA (7 dic 2026): las que comparte con Docs se leen de public/docs (imgFlex).
      expect(existsSync(join(PUBLICO, imgFlex(n, 'en'))), n).toBe(true);
    // El guion que toma la recarga y la parada en Novi deja también las de la web.
    const raiz = join(__dirname, '..', '..', '..', '..', '..', 'scripts');
    expect(readFileSync(join(raiz, 'recorrido', 'capturas-flex.mjs'), 'utf8')).toContain(
      "'panel-recarga-en.webp'",
    );
    expect(readFileSync(join(raiz, 'flex', 'capturas-cobro.mjs'), 'utf8')).toContain(
      "'driver-entrega-en.webp'",
    );
    // El resto de la web en inglés (portada, «How it works», restaurantes, repartidores, franquicias):
    // sus textos no nombran lo que es de Venezuela y sus capturas no salen de una pasada de allá.
    const sitio = JSON.stringify(TEXTOS_SITIO.en).toLowerCase();
    for (const ajeno of [...AJENO_EN_INGLES.filter((a) => a !== 'venezuela'), 'caracas', 'bcv'])
      expect(sitio, `web: ${ajeno}`).not.toContain(ajeno);
    for (const pagina of ['ComoFunciona.tsx', 'Landing.tsx', 'Flex.tsx']) {
      const fuente = readFileSync(join(__dirname, '..', pagina), 'utf8');
      for (const [src] of fuente.matchAll(/\/docs\/[a-z0-9-]+-en\.webp/g))
        expect(src, pagina).not.toMatch(/-ve-/);
      expect(fuente, pagina).not.toMatch(/-ve-[a-z0-9-]*\$\{idioma\}/);
    }
  });

  it('C-CAPTURAS-POR-IDIOMA: en español, Envíos se enseña en una ciudad de habla hispana', () => {
    // 15 nov 2026 (Venezuela): la pasada en español de Envíos ya no se toma en Novi, Michigan.
    const guion = readFileSync(
      join(__dirname, '..', '..', '..', '..', '..', 'scripts', 'recorrido', 'capturas-envios.mjs'),
      'utf8',
    );
    expect(guion).toMatch(/correr\(LUGARES\.ve, \['es'\]\)/);
    expect(guion).toMatch(/correr\(LUGARES\.us, \['en'\]\)/);
    expect(guion).toContain("id: 'VE-MER-ELVIGIA'");
    expect(guion).not.toMatch(/'es-US'/);
    // El texto en español describe lo que muestra SU captura: El Vigía, bolívares y pago móvil.
    const es = Object.values(GUIAS_SEMANA.es).flat();
    const envios = ['send-package', 'receive-package', 'drive-delivery'].map((id) =>
      JSON.stringify(es.find((g) => g.id === id)),
    );
    for (const g of envios) expect(g).not.toMatch(/Novi|Michigan|Walled Lake/);
    // C-DOCS-SIN-DATOS-REALES (18 nov 2026): lo propio del país se queda; la ciudad ya no se nombra.
    for (const g of envios) expect(g).not.toMatch(/El Vigía|Plaza Bolívar/);
    expect(envios.at(0)).toContain('pago móvil');
    expect(envios.at(0)).toContain('bolívares');
    expect(envios.at(0)).not.toMatch(/18,27|con tarjeta/);
  });

  it('Carro dice que se abre por ciudad', () => {
    expect(JSON.stringify(GUIAS_CARRO.es)).toContain('donde Divoox Carro esté abierto');
    expect(JSON.stringify(GUIAS_CARRO.en)).toContain('where Divoox Car is open');
  });

  it('cada guía nueva tiene su propio ícono, no la hoja genérica', () => {
    const hoja = iconoDeGuia('zz-nada');
    for (const g of todas('es')) expect(iconoDeGuia(g.id), g.id).not.toBe(hoja);
  });
});

describe('C-DOCS-BUSCADOR: el buscador encuentra con palabras normales', () => {
  const buscar = (idioma: 'es' | 'en', q: string) =>
    buscarGuias(DOCS[idioma], q).map((r) => r.guia.id);

  it('sin acentos, sin mayúsculas y por palabras sueltas', () => {
    expect(palabrasDeBusqueda('¿Cómo pago con Pago Móvil?')).toEqual(['pago', 'pago', 'movil']);
    expect(buscar('es', 'taxi')).toEqual(expect.arrayContaining(['ride-car', 'drive-car']));
    expect(buscar('es', 'carro')).toEqual(expect.arrayContaining(['ride-car', 'drive-car-signup']));
    expect(buscar('es', 'pago movil')).toEqual(expect.arrayContaining(['ride-car-pay']));
    expect(buscar('en', 'taxi')).toEqual(expect.arrayContaining(['ride-car', 'drive-car']));
    // C-CAPTURAS-POR-IDIOMA: en inglés la guía de pagos de Carro habla de tarjeta y efectivo.
    expect(buscar('en', 'pay cash')).toEqual(expect.arrayContaining(['ride-car-pay']));
    expect(buscar('es', 'recarga')).toEqual(
      expect.arrayContaining(['driver-commission-balance-top-up', 'flex-wallet-local-topup']),
    );
    expect(buscar('es', 'Excel')).toEqual(expect.arrayContaining(['flex-import-excel']));
    expect(buscar('es', 'exportar')).toEqual(expect.arrayContaining(['flex-export-spreadsheet']));
    expect(buscar('es', 'Zelle')).toEqual(expect.arrayContaining(['flex-wallet-local-topup']));
    expect(buscar('es', 'rastrear paquete')).toEqual(
      expect.arrayContaining(['flex-tracking-page']),
    );
    expect(buscar('es', 'enviar un paquete')).toEqual(expect.arrayContaining(['send-package']));
    expect(buscar('es', 'cliente no aparece')).toEqual(
      expect.arrayContaining(['driver-cash-mobile-payment-venezuela', 'order-not-delivered']),
    );
    expect(buscar('en', 'track package')).toEqual(expect.arrayContaining(['flex-tracking-page']));
  });

  it('C-CAMISA-OFICIAL: camisa, camiseta, franela, uniforme y shirt llevan a la camisa oficial', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const q of ['camisa', 'camiseta', 'franela', 'uniforme', 'shirt', 'camisas', 'T-shirt'])
        expect(buscar(idioma, q).slice(0, 3), `${idioma}: ${q}`).toContain('official-shirt');
  });
});

/**
 * C-DOCS-BUSCADOR-BILINGUE y C-DOCS-BUSCADOR-MOTOR (15 nov 2026), pedido de Richard: «wallet» en
 * español no encontraba nada. Ahora el buscador busca también las palabras del otro idioma, tolera
 * errores de escritura, encuentra por el comienzo de la palabra y pone primero lo del título.
 */
describe('C-DOCS-BUSCADOR-BILINGUE: palabras del otro idioma, errores y comienzo de palabra', () => {
  const ids = (idioma: 'es' | 'en', q: string) =>
    buscarGuias(DOCS[idioma], q).map((r) => r.guia.id);
  const primeros = (idioma: 'es' | 'en', q: string, n = 5) => ids(idioma, q).slice(0, n);

  it('«wallet» en español y «billetera» en inglés dan la billetera de Flex arriba', () => {
    expect(primeros('es', 'wallet')).toContain('flex-wallet');
    // La guía de cómo buscar cita «wallet» como ejemplo, pero no sale primero.
    expect(ids('es', 'wallet')[0]).not.toBe('search-docs-and-zoom');
    expect(ids('en', 'billetera')[0]).not.toBe('search-docs-and-zoom');
    expect(primeros('en', 'billetera')).toContain('flex-wallet');
    expect(primeros('es', 'billetera')).toContain('flex-wallet');
    expect(primeros('en', 'wallet')).toContain('flex-wallet');
  });

  it('un error de escritura («biletera», «wallett») también la encuentra', () => {
    expect(primeros('es', 'biletera')).toContain('flex-wallet');
    expect(primeros('en', 'wallett')).toContain('flex-wallet');
    expect(primeros('en', 'biletera')).toContain('flex-wallet');
    expect(primeros('en', 'walet')).toContain('flex-wallet');
  });

  it('tracking ↔ rastreo, top up ↔ recargar, en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      for (const q of ['tracking', 'rastreo', 'seguimiento']) {
        expect(ids(idioma, q), `${idioma}: ${q}`).toContain('flex-tracking-page');
      }
      for (const q of ['recargar', 'top up', 'topup']) {
        expect(ids(idioma, q), `${idioma}: ${q}`).toEqual(
          expect.arrayContaining(['driver-commission-balance-top-up', 'flex-wallet']),
        );
      }
    }
  });

  it('moto, pago móvil, Zelle y propina dan guías útiles en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      expect(ids(idioma, 'moto').length, `${idioma}: moto`).toBeGreaterThan(3);
      expect(ids(idioma, 'Zelle'), `${idioma}: Zelle`).toContain('flex-wallet-local-topup');
      expect(ids(idioma, 'propina').length, `${idioma}: propina`).toBeGreaterThan(2);
      expect(ids(idioma, 'tip').length, `${idioma}: tip`).toBeGreaterThan(2);
    }
    expect(ids('es', 'pago móvil').length).toBeGreaterThan(2);
    expect(ids('en', 'pago movil').length).toBeGreaterThan(0);
  });

  it('da sugerencias desde la primera letra y con la palabra a medio escribir', () => {
    expect(ids('es', 'b').length).toBeGreaterThan(10);
    expect(primeros('es', 'billet')).toContain('flex-wallet');
    // A medio escribir en inglés, en la versión en español: «walle» ya trae la billetera.
    expect(primeros('es', 'walle')).toContain('flex-wallet');
  });

  it('el título pesa más: «billetera» pone primero guías con billetera en el título', () => {
    const [primera] = buscarGuias(DOCS.es, 'billetera');
    expect(primera?.guia.titulo.toLowerCase()).toContain('billetera');
  });

  it('junta las frases del diccionario y resalta lo que coincidió', () => {
    expect(ideasDeBusqueda('como hago top up').map((x) => x.escrito)).toEqual(['hago', 'top up']);
    const [r] = buscarGuias(DOCS.es, 'wallet');
    expect(r?.terminos.length).toBeGreaterThan(0);
    const marcados = resaltar('Tu billetera y tu saldo', ['billetera']).filter((t) => t.marca);
    expect(marcados.map((t) => t.texto)).toEqual(['billetera']);
  });

  it('el diccionario no repite una palabra en dos grupos (sería ambiguo)', () => {
    const todas = SINONIMOS.flat();
    expect(todas.filter((p, i) => todas.indexOf(p) !== i)).toEqual([]);
    for (const p of todas)
      expect(p).toBe(
        p
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase(),
      );
  });
});
