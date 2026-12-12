import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Idioma } from '@tumbite/compartido';
import { App } from '../../App';
import { RUTAS_VUELTA } from '../Vuelta';
import { buscarEnDocs, terminoParaRegistrar } from './buscar';
import { DOCS } from './guias';
import {
  type PaginaParaBuscar,
  extraerEntradas,
  extraerPagina,
  paginasParaBuscar,
} from './indicePaginas';
import {
  FUERA_DEL_BUSCADOR,
  PAGINAS_BUSCADOR,
  RUTAS_FIJAS,
  estadoEnBuscador,
} from './paginasBuscador';
import { BUSQUEDAS_SUGERIDAS } from './Docs';

/**
 * C-BUSCADOR-TODO-EL-SITIO (12 dic 2026, orden de Richard). Sus palabras: «El buscador es muy malo…
 * Oriana dijo que pone nombres de cosas que le preguntan y que no aparece lo que busca exactamente».
 *
 * Los casos de abajo son los que fallaron ese día. El índice de páginas se arma aquí igual que al
 * compilar: se dibuja la página REAL y se le pasa su HTML al extractor.
 */
function dibujar(ruta: string, idioma: Idioma): string {
  const url = idioma === 'es' ? (ruta === '/' ? '/es' : `/es${ruta}`) : ruta;
  window.history.replaceState(null, '', url);
  window.localStorage.setItem('tumbite.idioma', idioma);
  return renderToString(<App />);
}

const indices = {} as Record<Idioma, PaginaParaBuscar[]>;
const faltantes: string[] = [];

beforeAll(() => {
  const rutas = [...new Set(PAGINAS_BUSCADOR.map((p) => p.ruta))].filter(
    (r) => r !== '/docs/videos',
  );
  for (const idioma of ['es', 'en'] as const) {
    const extraidas = rutas.flatMap((ruta) => {
      const { paginas, faltan } = extraerEntradas(dibujar(ruta, idioma), ruta);
      faltantes.push(...faltan.map((f) => `${idioma}: ${f}`));
      return paginas;
    });
    indices[idioma] = paginasParaBuscar(extraidas, idioma);
  }
  window.history.replaceState(null, '', '/');
}, 60_000);

const buscar = (idioma: Idioma, q: string) => buscarEnDocs(DOCS[idioma], indices[idioma], q);
const enlaces = (idioma: Idioma, q: string, n = 3) =>
  buscar(idioma, q)
    .slice(0, n)
    .map((h) => h.enlace);

describe('C-BUSCADOR-TODO-EL-SITIO: los casos reales que fallaron el 12 dic', () => {
  it('cada página del buscador se pudo leer de la página real, en los dos idiomas', () => {
    expect(faltantes).toEqual([]);
    const marca = indices.es.find((p) => p.ruta === '/brand');
    expect(marca?.titulo).toBe('La marca Divoox');
    expect(marca?.bloques.length).toBeGreaterThan(3);
  });

  it('«logo» lleva primero a la página de marca (antes: «Tu Saldo Divoox»)', () => {
    expect(enlaces('es', 'logo')[0]).toBe('/brand');
    expect(enlaces('en', 'logo')[0]).toBe('/brand');
    expect(buscar('es', 'logo')[0]?.titulo).toBe('La marca Divoox');
  });

  it('«bran» y «brand» llevan a la marca (antes: «Reportar una reseña», por «gran»)', () => {
    for (const q of ['bran', 'brand', 'Brand', 'BRAND'])
      for (const idioma of ['es', 'en'] as const)
        expect(enlaces(idioma, q)[0], `${idioma}: ${q}`).toBe('/brand');
    // Ninguna guía sale por parecerse a otra palabra («gran», «abran»).
    for (const h of buscar('es', 'bran'))
      for (const t of h.terminos) expect(['gran', 'abran'], h.titulo).not.toContain(t);
  });

  it('marca, logotipo, colores, descargar logo y kit de marca llevan a la marca', () => {
    for (const q of [
      'marca',
      'logotipo',
      'logotípo',
      'isotipo',
      'colores',
      'descargar logo',
      'kit de marca',
      'brand kit',
      'emblemas',
      'LOGOTIPO',
    ])
      expect(enlaces('es', q)[0], q).toBe('/brand');
    for (const q of ['brand', 'logo', 'colors', 'download logo', 'press kit'])
      expect(enlaces('en', q)[0], q).toBe('/brand');
  });

  it('«marketing» trae la página de marca y los materiales para anunciar', () => {
    const es = enlaces('es', 'marketing', 4);
    expect(es).toContain('/brand');
    expect(es).toContain('/docs/marketing');
    expect(enlaces('en', 'marketing', 4)).toEqual(expect.arrayContaining(['/brand']));
  });

  it('un error de escritura sigue encontrando, pero nunca le gana a lo exacto', () => {
    expect(enlaces('es', 'logotpo')[0]).toBe('/brand');
    expect(enlaces('es', 'tipografa')[0]).toBe('/brand');
    expect(buscar('es', 'tipografa')[0]?.aproximado).toBe(true);
    expect(buscar('es', 'logo')[0]?.aproximado).toBe(false);
    // «descargar» no se confunde con «recargar» (el error nunca va en la primera letra).
    for (const h of buscar('es', 'descargar logo').slice(0, 5))
      expect(h.terminos, h.titulo).not.toContain('recargar');
  });

  it('las demás páginas públicas también se encuentran', () => {
    expect(enlaces('es', 'calculadora')).toContain('/calculator');
    expect(enlaces('en', 'calculator')).toContain('/calculator');
    expect(enlaces('es', 'como funciona')).toContain('/how-it-works');
    expect(enlaces('es', 'gerente de zona', 6)).toContain('/zone-managers');
    expect(enlaces('es', 'descargar app')).toContain('/download');
    expect(enlaces('es', 'privacidad')).toContain('/privacy');
    expect(enlaces('es', 'soporte', 5)).toContain('/support');
    expect(enlaces('es', 'flex', 8)).toContain('/flex');
    expect(enlaces('es', 'comercio', 8)).toContain('/#restaurants');
    expect(enlaces('es', 'motorizado', 8)).toContain('/#drivers');
    expect(enlaces('es', 'chofer', 8)).toContain('/#drivers');
  });

  it('sinónimos en los dos idiomas: conductor, repartidor, chofer, motorizado; comercio, negocio', () => {
    const guias = (q: string) =>
      buscar('es', q)
        .filter((h) => h.tipo === 'guia')
        .slice(0, 30)
        .map((h) => h.enlace);
    const conductor = guias('conductor');
    for (const q of ['chofer', 'motorizado', 'driver'])
      expect(
        guias(q).filter((e) => conductor.includes(e)).length,
        `${q} comparte guías con «conductor»`,
      ).toBeGreaterThan(5);
    expect(guias('negocio').length).toBeGreaterThan(3);
    expect(buscar('es', 'recargar saldo').length).toBeGreaterThan(2);
  });

  it('cada resultado trae el fragmento donde aparece la palabra, resaltada, y su sección', () => {
    const [marca] = buscar('es', 'isotipo');
    expect(marca?.etiqueta).toBe('Marca');
    const resaltadas = marca?.fragmento?.trozos.filter((t) => t.marca).map((t) => t.texto) ?? [];
    expect(resaltadas.join(' ').toLowerCase()).toContain('isotipo');
    const guia = buscar('es', 'propina').find((h) => h.tipo === 'guia');
    expect(guia?.fragmento?.trozos.some((t) => t.marca)).toBe(true);
    expect(guia?.etiqueta.length).toBeGreaterThan(2);
  });

  it('lo que no existe no trae resultados sin relación', () => {
    for (const q of ['zzzz', 'xilofono', 'qwertyuiop', 'asdfgh'])
      expect(buscar('es', q), q).toEqual([]);
  });

  it('las búsquedas que se sugieren cuando no hay resultados sí encuentran', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const q of BUSQUEDAS_SUGERIDAS[idioma])
        expect(buscar(idioma, q).length, `${idioma}: ${q}`).toBeGreaterThan(0);
  });
});

describe('C-BUSCADOR-TODO-EL-SITIO: ninguna página pública se queda sin decidir', () => {
  it('cada página fija entra al buscador o queda fuera con su motivo', () => {
    for (const ruta of RUTAS_FIJAS) expect(estadoEnBuscador(ruta), ruta).not.toBe('sin-decidir');
    for (const motivo of Object.values(FUERA_DEL_BUSCADOR))
      expect(motivo.length).toBeGreaterThan(10);
  });

  it('una página nueva en el enrutador tiene que decidir (falla si alguien la agrega y la olvida)', () => {
    const app = readFileSync(join(__dirname, '..', '..', 'App.tsx'), 'utf8');
    const delEnrutador = new Set([
      ...[...app.matchAll(/ruta === '(\/[a-z/-]*)'/g)].map((m) => m[1] as string),
      // Las páginas legales (el mapa LEGALES).
      ...[...app.matchAll(/\['(\/[a-z-]+)', [A-Z_]+\]/g)].map((m) => m[1] as string),
    ]);
    expect(delEnrutador.size).toBeGreaterThan(20);
    const vueltas = new Set<string>(RUTAS_VUELTA);
    const sinDecidir = [...delEnrutador].filter(
      (r) => !vueltas.has(r) && estadoEnBuscador(r) === 'sin-decidir',
    );
    expect(sinDecidir).toEqual([]);
    // Y cada una que entra se prearma (si no, su texto nunca llegaría al índice).
    const fijas = new Set<string>(RUTAS_FIJAS);
    const sinPrearmar = [...delEnrutador].filter(
      (r) => estadoEnBuscador(r) === 'entra' && !fijas.has(r),
    );
    expect(sinPrearmar).toEqual([]);
  });

  it('una dirección desconocida queda «sin decidir» y las privadas quedan fuera', () => {
    expect(estadoEnBuscador('/pagina-nueva')).toBe('sin-decidir');
    expect(estadoEnBuscador('/reset-password')).toBe('fuera');
    expect(estadoEnBuscador('/docs/ordering/ride-moto')).toBe('fuera');
    expect(estadoEnBuscador('/city/valencia/prices')).toBe('entra');
  });

  it('el extractor lee título, resumen y bloques, y no se lleva menús ni botones', () => {
    const p = extraerPagina(
      '<header><h1>Menú</h1></header><main><h1>La <b>marca</b></h1><p>Todo &amp; listo.</p>' +
        '<button>Descargar</button><h2>Colores</h2><p>Rojo y negro.</p><svg><text>x</text></svg></main>',
      '/brand',
    );
    expect(p).toEqual({
      ruta: '/brand',
      titulo: 'La marca',
      resumen: 'Todo & listo.',
      bloques: [
        { encabezado: '', texto: 'Todo & listo.' },
        { encabezado: 'Colores', texto: 'Rojo y negro.' },
      ],
    });
    expect(extraerPagina('<main><p>sin título</p></main>', '/x')).toBeNull();
  });
});

describe('C-BUSCADOR-SIN-RESULTADO: lo que se registra no lleva datos personales', () => {
  it('se guarda sin acentos ni mayúsculas, y nunca un correo, un teléfono ni un enlace', () => {
    expect(terminoParaRegistrar('  Cómo   Facturar ')).toBe('como facturar');
    expect(terminoParaRegistrar('ab')).toBeNull();
    expect(terminoParaRegistrar('ana@ejemplo.com')).toBeNull();
    expect(terminoParaRegistrar('0414 5551234')).toBeNull();
    expect(terminoParaRegistrar('pedido 123456')).toBeNull();
    expect(terminoParaRegistrar('https://x.y')).toBeNull();
    expect(terminoParaRegistrar('x'.repeat(61))).toBeNull();
  });
});
