import type { Locator, Page } from '@playwright/test';

/**
 * C-CANDADO-VISUAL-PRIVADO (6 dic 2026) — todos los países. Una pieza más alta que la pantalla del
 * celular se fotografiaba por partes, desplazándose: lo pegado arriba y las tapas de fechas y códigos
 * caían distinto en cada toma y el candado de main quedaba en rojo sin que nada cambiara («Mensajes»
 * de la ficha, unos 17 600 píxeles distintos). Aquí la pantalla de la prueba crece hasta que la pieza
 * entra entera, desde arriba, y se fotografía de una sola vez. Se usa en toda foto de una pieza que
 * pueda medir más que la pantalla; nunca se sube la tolerancia para tapar esto.
 */
export async function enteraEnPantalla(page: Page, pieza: Locator) {
  const ancho = page.viewportSize()?.width ?? 375;
  await page.evaluate(() => window.scrollTo(0, 0));
  const caja = await pieza.boundingBox();
  if (!caja) throw new Error('La pieza no está en la pantalla.');
  const alto = Math.ceil(caja.y + caja.height) + 40;
  if (alto > (page.viewportSize()?.height ?? 0))
    await page.setViewportSize({ width: ancho, height: alto });
  await page.evaluate(() => window.scrollTo(0, 0));
}
