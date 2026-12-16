import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEO_ESTADO, datosEstado } from './estadoSeo';

/**
 * C-ESTADO-SEO: quien busca «is Divoox down», «Divoox status», «¿Divoox no funciona?» o «Divoox
 * caído» encuentra la página de estado: el título y la descripción llevan esas palabras, caben en lo
 * que Google muestra, y la página prearmada los usa con sus datos estructurados.
 */
describe('C-ESTADO-SEO', () => {
  it('el título y la descripción llevan lo que la gente busca, y caben en Google', () => {
    expect(SEO_ESTADO.en.titulo).toMatch(/Divoox Status/);
    expect(SEO_ESTADO.en.titulo).toMatch(/Is Divoox down\?/);
    expect(SEO_ESTADO.es.titulo).toMatch(/Estado de Divoox/);
    expect(SEO_ESTADO.es.titulo).toMatch(/no funciona/);
    expect(SEO_ESTADO.es.titulo).toMatch(/caído/);
    for (const s of [SEO_ESTADO.en, SEO_ESTADO.es]) {
      expect(s.titulo.length).toBeLessThanOrEqual(60);
      expect(s.descripcion.length).toBeLessThanOrEqual(155);
      // Nada de cifras prometidas ni lenguaje de empresa pequeña.
      expect(`${s.titulo} ${s.descripcion}`).not.toMatch(/%|99|beta|pronto|soon|startup/i);
    }
  });

  it('los datos estructurados dicen que es una página de Divoox sobre su estado', () => {
    const [d] = datosEstado('es', 'https://divoox.com/es/status', 'https://divoox.com');
    expect(d).toMatchObject({
      '@type': 'WebPage',
      url: 'https://divoox.com/es/status',
      inLanguage: 'es',
      about: { '@type': 'Organization', name: 'Divoox' },
    });
  });

  it('la página prearmada usa ese título, esa descripción y esos datos estructurados', () => {
    const guion = readFileSync(join(__dirname, '../../scripts/prerender.mjs'), 'utf8');
    expect(guion).toContain("vite.ssrLoadModule('/src/sitio/estadoSeo.ts')");
    expect(guion).toMatch(/ruta === '\/status' \? SEO_ESTADO\[/);
    expect(guion).toMatch(/seoEstado\?\.descripcion/);
    expect(guion).toMatch(/ruta === '\/status'\s*\?\s*datosEstado\(/);
  });
});
