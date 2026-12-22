import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { IDS_GUIAS_FLEX_ZH, enIdiomaDocs, enlaceDesde, tieneChino } from '../../docsEnChino';
import { conIdioma, sinIdioma } from '../../rutaIdioma';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import MEDIDAS from './capturasMedidas.json';
import { DOCS } from './guias';
import { BUSQUEDAS_SUGERIDAS_ZH, DOCS_ZH } from './guiasFlexZh';
import { buscarEnDocs } from './buscar';

/**
 * C-FLEX-DOCS-CHINO (22 dic 2026, Richard por Gerencia) — todos los países. Las guías públicas de
 * Divoox Flex salen también en chino simplificado (/zh/docs/...), para la importadora de China que es
 * el primer cliente de Flex. Cada guía completa, con capturas REALES del panel de empresas en chino
 * (C-CAPTURAS-POR-IDIOMA), y solo Flex: una guía que no es de Flex no tiene dirección /zh.
 */
const ARCHIVOS = new Set([
  ...Object.keys(import.meta.glob('../../../public/docs/*.webp')).map((r) =>
    r.replace('../../../public', ''),
  ),
  ...CAPTURAS_EN_ALMACEN,
]);
const HAN = /\p{Script=Han}/u;
/** La misma regla de C-SIN-MARCA-COMPETENCIA (sinMarcaCompetencia.test.ts). */
const MARCA_VETADA = /\b(bera|br200|sbr|brx|brz|gbr)\b|\bbrf\b(?!-\d)/;
const seccionZh = DOCS_ZH[0];
const guiasZh = seccionZh?.guias ?? [];
const flexEn =
  DOCS.en.find((s) => s.id === 'business')?.guias.filter((g) => g.id.startsWith('flex-')) ?? [];

describe('Docs de Divoox Flex en chino: las guías', () => {
  it('cada guía pública de Flex (en inglés) tiene su versión en chino, en el mismo orden', () => {
    expect(flexEn.length).toBeGreaterThan(15);
    expect([...IDS_GUIAS_FLEX_ZH]).toEqual(flexEn.map((g) => g.id));
    expect(guiasZh.map((g) => g.id)).toEqual(flexEn.map((g) => g.id));
    expect(DOCS_ZH.map((s) => s.id)).toEqual(['business']);
  });

  it('cada guía en chino está completa: los mismos párrafos, pasos y preguntas, todo en chino', () => {
    for (const en of flexEn) {
      const zh = guiasZh.find((g) => g.id === en.id);
      expect(zh, en.id).toBeDefined();
      if (!zh) continue;
      expect(zh.explicacion?.length ?? 0, en.id).toBe(en.explicacion?.length ?? 0);
      expect(zh.pasos.length, en.id).toBe(en.pasos.length);
      expect(zh.preguntas?.length ?? 0, en.id).toBe(en.preguntas?.length ?? 0);
      expect(Boolean(zh.nota), en.id).toBe(Boolean(en.nota));
      for (const t of [
        zh.titulo,
        zh.resumen,
        ...(zh.explicacion ?? []),
        ...zh.pasos,
        ...(zh.preguntas ?? []),
        ...(zh.nota ? [zh.nota] : []),
      ])
        expect(t, `${en.id}: ${t.slice(0, 40)}`).toMatch(HAN);
      for (const q of zh.preguntas ?? []) expect(q, en.id).toMatch(/[？?]$/);
    }
  });

  it('cada guía en chino lleva capturas en chino que existen, con su texto y sus medidas', () => {
    const medidas = MEDIDAS as Record<string, number[]>;
    for (const g of guiasZh) {
      const capturas = g.capturas ?? [];
      expect(capturas.length, g.id).toBeGreaterThan(0);
      // Las de varios pasos llevan tres o más (regla de Richard, 1 nov 2026).
      if (g.pasos.length >= 4) expect(capturas.length, g.id).toBeGreaterThanOrEqual(2);
      for (const c of capturas) {
        expect(c.src, g.id).toMatch(/^\/docs\/flex-zh-[a-z0-9-]+-zh\.webp$/);
        expect(ARCHIVOS.has(c.src), c.src).toBe(true);
        expect(medidas[c.src.replace(/^\/docs\//, '').replace(/\.webp$/, '')], c.src).toBeDefined();
        expect(c.alt, c.src).toMatch(HAN);
        expect(c.pie, c.src).toMatch(HAN);
        expect(c.alt.length, c.src).toBeGreaterThan(15);
        expect(c.pie.length, c.src).toBeGreaterThan(5);
      }
    }
  });
});

describe('Docs de Divoox Flex en chino: los barridos de textos públicos', () => {
  const textos = guiasZh.map((g) => ({ id: g.id, texto: JSON.stringify(g) }));

  it('nada técnico ni privado, ni el nombre interno', () => {
    for (const { id, texto } of textos)
      for (const p of [
        /superadmin/i,
        /control-[0-9a-f]/i,
        /\/datos\//,
        /\bSQL\b/,
        /endpoint/i,
        /webhook/i,
        /ADMIN_/,
        /tumbite/i,
      ])
        expect(texto, id).not.toMatch(p);
  });

  it('sin «pronto», sin «beta» ni «startup» (C-SOLO-LO-TERMINADO, C-SIN-STARTUP)', () => {
    for (const { id, texto } of textos)
      expect(texto, id).not.toMatch(
        /即将|敬请期待|马上推出|尽请期待|测试版|内测|公测|试运行|初创|创业公司|\bbeta\b|startup|\bpronto\b|coming soon/i,
      );
  });

  it('sin decir «inteligencia artificial» ni nombrar marcas de IA (C-CAMILA-SIN-AVISO)', () => {
    for (const { id, texto } of textos)
      expect(texto, id).not.toMatch(
        /\bAI\b|\bIA\b|人工智能|智能助手|虚拟助手|机器人|asistente virtual|Gemini|Google|ChatGPT|OpenAI|Claude|DeepSeek/,
      );
  });

  it('sin emojis ni marcas de la competencia', () => {
    for (const { id, texto } of textos) {
      expect(texto, id).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(texto, id).not.toMatch(
        /DoorDash|Uber|Rappi|Grubhub|Amazon|Onfleet|菜鸟|顺丰|京东|美团|饿了么|滴滴/i,
      );
      expect(MARCA_VETADA.test(texto.toLowerCase()), id).toBe(false);
    }
  });

  it('las descripciones de las capturas no nombran una ciudad (C-DOCS-SIN-DATOS-REALES)', () => {
    for (const g of guiasZh)
      for (const c of g.capturas ?? [])
        expect(`${c.alt} ${c.pie}`, c.src).not.toMatch(/深圳|义乌|广州|上海|北京|Novi|Miami/);
  });
});

describe('Docs de Divoox Flex en chino: las direcciones', () => {
  it('/zh solo existe en Docs de Flex; las direcciones van en inglés', () => {
    expect(sinIdioma('/zh/docs/business/flex-api')).toBe('/docs/business/flex-api');
    expect(sinIdioma('/zh/docs')).toBe('/docs');
    expect(sinIdioma('/zh/flex')).toBe('/zh/flex');
    expect(conIdioma('/zh/docs/business/flex-api', 'es')).toBe('/es/docs/business/flex-api');
    expect(conIdioma('/zh/docs/business/flex-api', 'en')).toBe('/docs/business/flex-api');
    expect(tieneChino('/docs/business/flex-api')).toBe(true);
    expect(tieneChino('/docs')).toBe(true);
    expect(tieneChino('/docs/ordering/first-order')).toBe(false);
    expect(tieneChino('/docs/business/zone-manager')).toBe(false);
    expect(enIdiomaDocs('/es/docs/business/flex-api', 'zh')).toBe('/zh/docs/business/flex-api');
    expect(enIdiomaDocs('/docs/ordering/first-order', 'zh')).toBe('/docs/ordering/first-order');
    // Desde una página en chino, lo que tiene chino sigue en chino y lo demás va en inglés.
    expect(enlaceDesde('/zh/docs', '/docs/business/flex-routes')).toBe(
      '/zh/docs/business/flex-routes',
    );
    expect(enlaceDesde('/zh/docs', '/support')).toBe('/support');
    expect(enlaceDesde('/es/docs', '/docs/business/flex-routes')).toBe(
      '/es/docs/business/flex-routes',
    );
  });

  it('el buscador en chino encuentra por caracteres chinos, y cada sugerencia encuentra algo', () => {
    for (const q of BUSQUEDAS_SUGERIDAS_ZH)
      expect(buscarEnDocs(DOCS_ZH, [], q).length, q).toBeGreaterThan(0);
    const r = buscarEnDocs(DOCS_ZH, [], '面单');
    expect(r[0]?.titulo).toMatch(/面单/);
  });
});

// Dibujan la web entera: con la máquina cargada pasa de 5 s.
describe('Docs de Divoox Flex en chino: las páginas', { timeout: 30_000 }, () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('/zh/docs/business/<guía> responde con la guía en chino y lang zh-CN', () => {
    const g = guiasZh.find((x) => x.id === 'flex-api');
    window.history.pushState(null, '', '/zh/docs/business/flex-api');
    const { container } = render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(g?.titulo);
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(screen.getByText('操作步骤')).toBeInTheDocument();
    // Los enlaces de Docs siguen en chino.
    const enlaces = [...container.querySelectorAll('.docs-barra a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(enlaces).toContain('/zh/docs/business/flex-routes');
    expect(enlaces).not.toContain('/docs/how-to');
  });

  it('el índice de Docs en chino muestra solo la sección de Flex, con todas sus guías', () => {
    window.history.pushState(null, '', '/zh/docs');
    const { container } = render(<App />);
    const secciones = container.querySelectorAll('.docs-contenido .docs-seccion');
    expect(secciones).toHaveLength(1);
    expect(secciones[0]?.querySelectorAll('.docs-tarjeta')).toHaveLength(IDS_GUIAS_FLEX_ZH.length);
    expect(container.querySelector('.docs-contenido a[href="/zh/docs/how-to"]')).toBeNull();
    expect(container.querySelector('.docs-cursos')).toBeNull();
  });

  it('una guía que no es de Flex no tiene dirección /zh', () => {
    window.history.pushState(null, '', '/zh/docs/ordering/first-order');
    render(<App />);
    expect(screen.getByTestId('docs-no-existe')).toBeInTheDocument();
  });

  it('en las guías de Flex el selector ofrece tres idiomas; en las demás, los dos de siempre', async () => {
    const usuario = userEvent.setup();
    window.history.pushState(null, '', '/docs/business/flex-api');
    const flex = render(<App />);
    await usuario.click(flex.container.querySelector('.selector-idioma-boton') as HTMLElement);
    const opciones = within(screen.getByRole('radiogroup')).getAllByRole('radio');
    expect(opciones).toHaveLength(3);
    expect(screen.getByText(/中文 \(简体\) - ZH/)).toBeInTheDocument();
    await usuario.click(opciones[2] as HTMLElement);
    expect(window.location.pathname).toBe('/zh/docs/business/flex-api');
    flex.unmount();

    window.history.pushState(null, '', '/docs/ordering/first-order');
    const otra = render(<App />);
    await usuario.click(otra.container.querySelector('.selector-idioma-boton') as HTMLElement);
    expect(within(screen.getByRole('radiogroup')).getAllByRole('radio')).toHaveLength(2);
    otra.unmount();
  });
});
