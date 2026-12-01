import { defineConfig } from '@playwright/test';
import recorrido from './playwright.recorrido.config';

/**
 * C-CANDADO-VISUAL (30 nov 2026, paquete F del roadmap, orden de Richard): cada pantalla clave de la
 * web, Clientes, Driver, el acceso de los paneles y el superadmin tiene su captura de referencia
 * aprobada, en celular (375), celular grande (430) y escritorio (1366), en español y en inglés. Si una
 * pantalla cambia sin que se actualice su referencia, la verificación de la nube falla. Corre SOLO en
 * la nube (Linux): las letras de la Mac salen distintas y las referencias se generan allá (flujo
 * «candado-visual»). Guía en CANDADOS.md.
 *
 * El superadmin (C-CANDADO-VISUAL-PRIVADO): el repositorio es público y su panel no se muestra
 * (C-DOCS-SIN-INTERNO). Sus referencias se guardan CIFRADAS en e2e/visual/referencias-privadas y la
 * nube las descifra en e2e/visual/.privadas (fuera de git) con el secreto CANDADO_VISUAL_CLAVE
 * (scripts/candado-visual/privadas.mjs). Corren ANTES que lo público, con la base todavía limpia,
 * para que las listas (Verificaciones, Repartidores, Gerentes de Zona) salgan siempre iguales.
 * Arma el mismo sitio local que el recorrido (scripts/recorrido/preparar.mjs).
 */
const CELULARES = [
  ['chico', { width: 375, height: 812 }],
  ['grande', { width: 430, height: 932 }],
] as const;
const ESCRITORIO = { width: 1366, height: 900 };
const IDIOMAS = ['es', 'en'] as const;
const localeDe = (i: (typeof IDIOMAS)[number]) => (i === 'es' ? 'es-US' : 'en-US');
const celular = { deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const escritorio = { deviceScaleFactor: 1, isMobile: false, hasTouch: false };

/** Los proyectos del superadmin: celular de 375 y escritorio, en los dos idiomas. */
const SUPER = IDIOMAS.flatMap((idioma) => [
  {
    name: `super-chico-${idioma}`,
    metadata: { idioma },
    use: { ...celular, viewport: CELULARES[0][1], locale: localeDe(idioma) },
  },
  {
    name: `super-escritorio-${idioma}`,
    metadata: { idioma },
    use: { ...escritorio, viewport: ESCRITORIO, locale: localeDe(idioma) },
  },
]);

export default defineConfig({
  testDir: './e2e/visual',
  workers: 2,
  timeout: 240_000,
  // Un reintento: un cambio de diseño de verdad falla las dos veces; una captura tomada a media carga
  // (pasó con Driver en escritorio el 1 dic) no frena la publicación.
  retries: 1,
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
    timezoneId: 'America/New_York',
  },
  projects: [
    // Los datos del superadmin se arman UNA vez, antes que todo, en una sola máquina.
    { name: 'super-datos', testMatch: /superDatos\.setup\.ts/ },
    ...SUPER.map((p) => ({
      ...p,
      testMatch: /superadmin\.spec\.ts/,
      dependencies: ['super-datos'],
      snapshotPathTemplate: '{testDir}/.privadas/{arg}-{projectName}{ext}',
    })),
    ...[...CELULARES, ['escritorio', ESCRITORIO] as const].flatMap(([tamano, viewport]) =>
      IDIOMAS.map((idioma) => ({
        name: `${tamano}-${idioma}`,
        metadata: { idioma },
        testMatch: /candadoVisual\.spec\.ts/,
        // Después del superadmin: sus cuentas nuevas no deben entrar en las listas del panel.
        dependencies: SUPER.map((s) => s.name),
        use: {
          ...(tamano === 'escritorio' ? escritorio : celular),
          viewport,
          locale: localeDe(idioma),
        },
      })),
    ),
  ],
  webServer: recorrido.webServer,
});
