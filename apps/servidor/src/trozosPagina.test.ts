// C-TROZOS-UNA-VEZ (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países.
// El pie y la barra de Docs viajan una vez y el servidor arma cada página al entregarla. Estas pruebas
// exigen que la persona y Google reciban EXACTAMENTE los mismos bytes que antes de la dieta, con la
// guía activa y la sección abierta de cada página (la barra de Docs no se pierde), y que los trozos
// sueltos no se sirvan como página.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { app } from './app';
import { CARPETA_PAGINAS } from './dominio';
import { crearBasePruebas } from './pruebas/d1';

const RAIZ = join(__dirname, '..', '..', '..');
const GUION = join(RAIZ, 'scripts', 'trozos-una-vez.mjs');

const guias = { ordering: ['place-order', 'cancel-order', 'track-order'], account: ['sign-in'] };
function barra(idioma: string, activa: string) {
  const pre = idioma === 'es' ? '/es' : '';
  const secciones = Object.entries(guias)
    .map(([sec, gs]) => {
      const abierta = activa.startsWith(`${pre}/docs/${sec}/`);
      const items = gs
        .map((g) => {
          const href = `${pre}/docs/${sec}/${g}`;
          const activo = href === activa ? ' class="activo"' : '';
          return `<li><a href="${href}"${activo}><svg aria-hidden="true" class="icono"></svg><span>${g}</span></a></li>`;
        })
        .join('');
      return `<details${abierta ? ' open' : ''}><summary><svg></svg> <!-- -->${sec}</summary><ul>${items}</ul></details>`;
    })
    .join('');
  return `<aside class="docs-barra"><nav>${secciones}</nav></aside>`;
}
const pie = (idioma: string) =>
  `<footer class="pie"><p>${idioma === 'es' ? 'Divoox, la app' : 'Divoox, the app'}</p><a href="/privacy">x</a></footer>`;
const pagina = (idioma: string, ruta: string, cuerpo: string) =>
  `<!DOCTYPE html><html lang="${idioma}"><head><title>${ruta}</title><link rel="canonical" href="https://divoox.com${ruta}" /></head><body><main>${cuerpo}</main>${pie(idioma)}</body></html>`;

/** Unas páginas como las del paquete: guías en los dos idiomas, una portada y una suelta. */
function muestra() {
  const paginas = new Map<string, string>();
  for (const idioma of ['en', 'es']) {
    const pre = idioma === 'es' ? '/es' : '';
    for (const [sec, gs] of Object.entries(guias))
      for (const g of gs) {
        const ruta = `${pre}/docs/${sec}/${g}`;
        paginas.set(ruta, pagina(idioma, ruta, `${barra(idioma, ruta)}<article>${g}</article>`));
      }
    paginas.set(`${pre}/docs`, pagina(idioma, `${pre}/docs`, barra(idioma, `${pre}/docs`)));
    paginas.set(pre || '/', pagina(idioma, pre || '/', '<h1>Divoox</h1>'));
  }
  paginas.set('/brand', '<!DOCTYPE html><html><body>sin pie</body></html>');
  return paginas;
}

async function paqueteCompactado() {
  const { compactar } = (await import(GUION)) as {
    compactar: (p: Map<string, string>) => {
      nuevas: Map<string, string>;
      trozos: Map<string, string>;
      ahorro: number;
    };
  };
  const originales = muestra();
  const { nuevas, trozos, ahorro } = compactar(originales);
  const archivos = new Map<string, string>();
  for (const [ruta, html] of originales) archivos.set(ruta, nuevas.get(ruta) ?? html);
  for (const [nombre, bloque] of trozos) archivos.set(`/_trozos/${nombre}`, bloque);
  const pedidas: string[] = [];
  const ASSETS = {
    async fetch(req: Request) {
      const p = new URL(req.url).pathname;
      pedidas.push(p);
      const ruta = p.startsWith(`${CARPETA_PAGINAS}/`) ? p.slice(CARPETA_PAGINAS.length) : null;
      const html = ruta === null ? undefined : archivos.get(ruta);
      if (html === undefined) return new Response('no', { status: 404 });
      return new Response(html, {
        headers: { 'content-type': 'text/html; charset=utf-8', etag: '"x"' },
      });
    },
  };
  return { originales, nuevas, trozos, ahorro, ASSETS, pedidas };
}

const DB = crearBasePruebas();
const ESPERA = 60_000;

describe('C-TROZOS-UNA-VEZ: lo repetido de las páginas viaja una vez y la página sale idéntica', () => {
  it(
    'cada página llega con los mismos bytes que antes de la dieta, barra y pie incluidos',
    async () => {
      const { originales, nuevas, trozos, ahorro, ASSETS } = await paqueteCompactado();
      // La dieta de verdad pasó: las guías viajan sin su barra ni su pie, y se ahorra peso.
      expect(nuevas.size).toBeGreaterThanOrEqual(10);
      // Un pie y una barra por idioma.
      expect(trozos.size).toBe(4);
      expect(ahorro).toBeGreaterThan(0);
      for (const html of nuevas.values()) {
        expect(html).not.toContain('<footer');
        expect(html).toContain('<!--divoox-trozo:');
      }
      // Lo de la plataforma que no cambia en el borde (canónica, medición) se compara igual: la
      // misma página sin dieta pasa por el mismo servidor.
      const sinDieta = {
        async fetch(req: Request) {
          const p = new URL(req.url).pathname.slice(CARPETA_PAGINAS.length);
          const html = originales.get(p);
          return html === undefined
            ? new Response('no', { status: 404 })
            : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
        },
      };
      for (const ruta of originales.keys()) {
        const url = `https://divoox.com${ruta}`;
        const r = await app.request(url, {}, { DB, ASSETS });
        const antes = await app.request(url, {}, { DB, ASSETS: sinDieta });
        expect(r.status, ruta).toBe(200);
        const cuerpo = await r.text();
        expect(cuerpo, ruta).toBe(await antes.text());
        expect(cuerpo, ruta).not.toContain('divoox-trozo');
        expect(r.headers.get('content-length'), ruta).toBeNull();
      }
      // La guía activa y su sección abierta siguen en su sitio.
      const guia = await (
        await app.request('https://divoox.com/es/docs/ordering/cancel-order', {}, { DB, ASSETS })
      ).text();
      expect(guia).toContain('<a href="/es/docs/ordering/cancel-order" class="activo">');
      expect(guia).toContain('<details open><summary><svg></svg> <!-- -->ordering');
      expect(guia).toContain('<details><summary><svg></svg> <!-- -->account');
    },
    ESPERA,
  );

  it(
    'la página de Docs que no existe (404 con la portada de Docs) también sale armada',
    async () => {
      const { originales, ASSETS } = await paqueteCompactado();
      const sinDieta = {
        async fetch(req: Request) {
          const p = new URL(req.url).pathname.slice(CARPETA_PAGINAS.length);
          const html = originales.get(p);
          return html === undefined
            ? new Response('no', { status: 404 })
            : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
        },
      };
      for (const ruta of ['/docs/zzzz-no-existe', '/es/docs/ordering/no-existe']) {
        const url = `https://divoox.com${ruta}`;
        const r = await app.request(url, {}, { DB, ASSETS });
        const antes = await app.request(url, {}, { DB, ASSETS: sinDieta });
        expect(r.status, ruta).toBe(404);
        const cuerpo = await r.text();
        expect(cuerpo, ruta).not.toContain('divoox-trozo');
        expect(cuerpo, ruta).toBe(await antes.text());
        expect(cuerpo, ruta).toContain('<aside class="docs-barra">');
      }
    },
    ESPERA,
  );

  it(
    'los trozos sueltos no se sirven como página',
    async () => {
      const { trozos, ASSETS } = await paqueteCompactado();
      const nombre = [...trozos.keys()][0]!;
      const r = await app.request(`https://divoox.com/_trozos/${nombre}`, {}, { DB, ASSETS });
      expect(r.status).toBe(404);
    },
    ESPERA,
  );

  it(
    'si falta un trozo, la página no sale a medias',
    async () => {
      const ASSETS = {
        fetch: (req: Request) =>
          Promise.resolve(
            new URL(req.url).pathname === `${CARPETA_PAGINAS}/docs/huerfana`
              ? new Response('<html><body><!--divoox-trozo:pie-000000000000--></body></html>', {
                  headers: { 'content-type': 'text/html' },
                })
              : new Response('no', { status: 404 }),
          ),
      };
      const r = await app.request('https://divoox.com/docs/huerfana', {}, { DB, ASSETS });
      expect(r.status).toBe(503);
      expect(await r.text()).not.toContain('divoox-trozo');
    },
    ESPERA,
  );
});
