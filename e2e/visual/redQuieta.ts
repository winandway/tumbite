import type { Page } from '@playwright/test';

/**
 * C-ESPERA-CON-TOPE (7 dic 2026): «la red en silencio» puede no llegar nunca. Si después de un toque la
 * pantalla mete un marco de terceros (la medición invisible de Stripe), `networkidle` vuelve a empezar y,
 * sin tope, la prueba se quedaba colgada sus cuatro minutos y frenaba la publicación.
 */
export const TOPE_RED_MS = 10_000;

export async function redQuieta(p: Page, tope = TOPE_RED_MS) {
  await p.waitForLoadState('networkidle', { timeout: tope }).catch(() => undefined);
}

/** La medición antifraude de Stripe no se ve y no es diseño nuestro: en las capturas no se carga. */
export async function sinMedicionDeStripe(p: Page) {
  await p.route(
    /^https:\/\/(m\.stripe\.network\/|m\.stripe\.com\/|js\.stripe\.com\/v3\/m-outer)/,
    (r) => r.fulfill({ contentType: 'text/html', body: '' }),
  );
}
