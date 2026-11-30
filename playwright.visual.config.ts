import { defineConfig } from '@playwright/test';
import recorrido from './playwright.recorrido.config';

/**
 * C-CANDADO-VISUAL (30 nov 2026, paquete F del roadmap, orden de Richard): cada pantalla clave de la
 * web, Clientes, Driver y el panel de terceros tiene su captura de referencia aprobada, en celular
 * chico y grande, en español y en inglés. Si una pantalla cambia sin que se actualice su referencia,
 * la verificación de la nube falla. Corre SOLO en la nube (Linux): las letras de la Mac salen distintas
 * y las referencias se generan allá (flujo «candado-visual»). Guía en CANDADOS.md.
 * Arma el mismo sitio local que el recorrido (scripts/recorrido/preparar.mjs).
 */
const TAMANOS = [
  ['chico', { width: 360, height: 740 }],
  ['grande', { width: 430, height: 932 }],
] as const;

export default defineConfig({
  testDir: './e2e/visual',
  workers: 2,
  timeout: 180_000,
  retries: 0,
  reporter: [['list']],
  snapshotPathTemplate: '{testDir}/referencias/{arg}-{projectName}{ext}',
  expect: {
    toHaveScreenshot: {
      // Un 1 % de píxeles de tolerancia para el suavizado de letras; un cambio de diseño es mucho más.
      maxDiffPixelRatio: 0.01,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
  use: {
    ...recorrido.use,
    trace: 'retain-on-failure',
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    timezoneId: 'America/New_York',
  },
  projects: TAMANOS.flatMap(([tamano, viewport]) =>
    (['es', 'en'] as const).map((idioma) => ({
      name: `${tamano}-${idioma}`,
      metadata: { idioma },
      use: { viewport, locale: idioma === 'es' ? 'es-US' : 'en-US' },
    })),
  ),
  webServer: recorrido.webServer,
});
