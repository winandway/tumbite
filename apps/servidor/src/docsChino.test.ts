import { describe, expect, it } from 'vitest';
import { app, esDocsEnChino, esRutaDeDocs, esRutaPublica, portadaDeDocs } from './app';

/**
 * C-FLEX-DOCS-CHINO (22 dic 2026, Richard por Gerencia) — todos los países. Las guías públicas de
 * Divoox Flex salen también en chino, bajo /zh/docs/... con las mismas palabras en inglés. El servidor
 * las sirve como cualquier página de Docs prearmada; una guía que no existe en chino da 404 con la
 * portada de Docs en chino (C-DOCS-404). /zh solo existe para Docs.
 */
describe('Docs en chino', () => {
  it('reconoce /zh/docs como Docs y como página pública; /zh fuera de Docs no', () => {
    expect(esDocsEnChino('/zh/docs')).toBe(true);
    expect(esDocsEnChino('/zh/docs/business/flex-api')).toBe(true);
    expect(esDocsEnChino('/zh/how-it-works')).toBe(false);
    expect(esRutaDeDocs('/zh/docs/business/flex-api')).toBe(true);
    expect(esRutaPublica('/zh/docs/business/flex-api')).toBe(true);
    expect(esRutaPublica('/zh/flex')).toBe(false);
    expect(portadaDeDocs('/zh/docs/business/nope')).toBe('/zh/docs');
    expect(portadaDeDocs('/es/docs/business/nope')).toBe('/es/docs');
    expect(portadaDeDocs('/docs/business/nope')).toBe('/docs');
  });

  it('sirve la guía prearmada en chino y da 404 con la portada china a la que no existe', async () => {
    const paginas: Record<string, string> = {
      '/': '<html>portada</html>',
      '/_paginas/zh/docs/business/flex-api': '<html lang="zh-CN">guia en chino</html>',
      '/_paginas/zh/docs': '<html lang="zh-CN">docs en chino</html>',
      '/_paginas/docs': '<html>docs en ingles</html>',
    };
    const ASSETS = {
      fetch: async (req: Request) => {
        const cuerpo = paginas[new URL(req.url).pathname];
        return cuerpo ? new Response(cuerpo, { status: 200 }) : new Response('no', { status: 404 });
      },
    };
    const guia = await app.request('/zh/docs/business/flex-api', {}, { ASSETS });
    expect(guia.status).toBe(200);
    expect(await guia.text()).toContain('guia en chino');
    // Una guía que no es de Flex no existe en chino.
    const otra = await app.request('/zh/docs/ordering/first-order', {}, { ASSETS });
    expect(otra.status).toBe(404);
    expect(await otra.text()).toContain('docs en chino');
    expect(otra.headers.get('X-Robots-Tag')).toContain('noindex');
  });
});
