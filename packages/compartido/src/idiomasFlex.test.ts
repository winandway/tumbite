import { describe, expect, it } from 'vitest';
import {
  IDIOMAS_FLEX,
  enIdiomaFlex,
  esIdiomaFlex,
  idiomaBase,
  langHtmlFlex,
  localeFlex,
} from './idiomasFlex';
import { textoAccionFlex, textoPermisoClave, fechaHoraLocal } from './flexTextos';
import { readFileSync } from 'node:fs';

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex lleva
 * un tercer idioma, el chino mandarín simplificado, porque el primer cliente es una importadora de China.
 */
describe('idiomas del panel de empresas (C-FLEX-IDIOMA-CHINO)', () => {
  it('ofrece inglés, español y chino, en ese orden y con su bandera', () => {
    expect(IDIOMAS_FLEX.map((i) => i.codigo)).toEqual(['en', 'es', 'zh']);
    expect(IDIOMAS_FLEX.map((i) => i.bandera)).toEqual(['🇺🇸', '🇪🇸', '🇨🇳']);
    expect(IDIOMAS_FLEX.map((i) => i.etiqueta)).toEqual([
      'English - EN',
      'español - ES',
      '中文 (简体) - ZH',
    ]);
  });

  it('elige el valor de cada idioma', () => {
    const v = { es: 'Hola', en: 'Hello', zh: '你好' };
    expect(enIdiomaFlex(v, 'es')).toBe('Hola');
    expect(enIdiomaFlex(v, 'en')).toBe('Hello');
    expect(enIdiomaFlex(v, 'zh')).toBe('你好');
  });

  it('el chino habla con el servidor y con las piezas de dos idiomas en inglés', () => {
    expect(idiomaBase('zh')).toBe('en');
    expect(idiomaBase('en')).toBe('en');
    expect(idiomaBase('es')).toBe('es');
  });

  it('la página dice zh-CN y las fechas y cifras usan el formato de China', () => {
    expect(langHtmlFlex('zh')).toBe('zh-CN');
    expect(langHtmlFlex('es')).toBe('es');
    expect(langHtmlFlex('en')).toBe('en');
    expect(localeFlex('zh')).toBe('zh-CN');
    expect(localeFlex('en')).toBe('en-US');
  });

  it('reconoce solo los tres códigos', () => {
    expect(esIdiomaFlex('zh')).toBe(true);
    expect(esIdiomaFlex('es')).toBe(true);
    expect(esIdiomaFlex('zh-CN')).toBe(false);
    expect(esIdiomaFlex(null)).toBe(false);
  });

  it('cada frase de la actividad y cada permiso de la API tiene su chino', () => {
    const fuente = readFileSync(new URL('./flexTextos.ts', import.meta.url), 'utf8');
    const acciones = [...fuente.matchAll(/^\s*\[\s*'([a-z_]+\.[a-z_]+)',\s*\n?\s*'[^']*',/gm)].map(
      (m) => m[1] ?? '',
    );
    expect(acciones.length).toBeGreaterThan(50);
    for (const a of acciones) expect(textoAccionFlex(a, 'zh'), a).toMatch(/[\u4e00-\u9fff]/);
    expect(textoAccionFlex('desconocida', 'zh')).toMatch(/[\u4e00-\u9fff]/);
    expect(textoPermisoClave('envios.ver', 'zh')).toBe('查看运单');
    expect(textoAccionFlex('envio.crear', 'es')).toBe('Creó un envío');
    expect(fechaHoraLocal('2026-12-22 12:00:00', 'zh', 'Asia/Shanghai')).toMatch(/2026/);
  });
});
