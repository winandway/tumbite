import { expect, test } from './fixtures';

/**
 * C-ANUNCIO-NO-TAPA-CHAT (26 dic 2026, Richard) — todos los países. En la portada de verdad: con el chat
 * abierto el anuncio no sale ni cuenta; y con el anuncio puesto, el primer toque a la burbuja abre el
 * chat. El anuncio y su alcance los contesta la prueba (no escribe en la base) y la fecha va fija, para
 * que siga valiendo cuando ese anuncio termine.
 */
const ID = 'restaurantes-divoox-2027';
const VISTO = `divoox:anuncio-interno:${ID}`;
const PERSONA = 'divoox:anuncios:persona';

for (const [aparato, viewport] of [
  ['computadora', { width: 1280, height: 860 }],
  ['celular', { width: 375, height: 812 }],
] as const)
  for (const idioma of ['es', 'en'] as const)
    test(`el anuncio de la portada no tapa el chat de soporte (${aparato}, ${idioma})`, async ({
      browser,
    }) => {
      const contexto = await browser.newContext({ viewport, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.clock.setFixedTime(new Date('2026-12-27T15:00:00Z'));
      await page.addInitScript(() => {
        (globalThis as { __anuncioInternoDeVerdad?: boolean }).__anuncioInternoDeVerdad = true;
      });
      let alcances = 0;
      let soltar: () => void = () => undefined;
      let espera = new Promise<void>((r) => (soltar = r));
      await page.route('**/datos/anuncios-internos/*/alcance', async (r) => {
        alcances++;
        await r.fulfill({ json: { ok: true } });
      });
      await page.route('**/datos/anuncios-internos', async (r) => {
        await espera;
        await r.fulfill({ json: { vivos: [ID] } });
      });
      const guardado = (llave: string) => page.evaluate((k) => localStorage.getItem(k), llave);
      const anuncio = page.getByTestId('anuncio-interno');
      const burbuja = page.getByTestId('chat-soporte-burbuja');
      const chat = page.getByTestId('chat-soporte');

      // 1. El chat se abre antes de que llegue el anuncio: no sale, no cuenta y no salta al cerrarlo.
      const pedido = page.waitForRequest('**/datos/anuncios-internos');
      await page.goto(idioma === 'es' ? '/es' : '/');
      await pedido;
      await burbuja.click();
      await expect(chat).toBeVisible();
      const respuesta = page.waitForResponse('**/datos/anuncios-internos');
      soltar();
      await (await respuesta).finished();
      await page.waitForTimeout(500);
      await expect(anuncio).toHaveCount(0);
      await chat.locator('textarea').click();
      await chat
        .getByRole('button', { name: idioma === 'es' ? 'Cerrar' : 'Close', exact: true })
        .click();
      await expect(chat).toHaveCount(0);
      await page.waitForTimeout(500);
      await expect(anuncio).toHaveCount(0);
      expect(await guardado(VISTO)).toBeNull();
      expect(await guardado(PERSONA)).toBeNull();
      expect(alcances).toBe(0);

      // 2. La próxima carga: el anuncio sale, y el primer toque a la burbuja abre el chat y lo quita.
      espera = Promise.resolve();
      await page.reload();
      await expect(anuncio).toBeVisible();
      await burbuja.click({ timeout: 10_000 });
      await expect(chat).toBeVisible();
      await expect(anuncio).toHaveCount(0);
      expect(JSON.parse((await guardado(VISTO)) ?? '{}')).toMatchObject({
        veces: 1,
        cerrado: false,
      });
      expect(alcances).toBe(1);
      await contexto.close();
    });
