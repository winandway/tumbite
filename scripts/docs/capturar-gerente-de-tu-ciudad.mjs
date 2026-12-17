/* global document */
// C-CANDIDATO-GERENTE (15 dic 2026): las capturas de Docs de «Lleva Divoox a tu ciudad: sé su Gerente
// de Zona», sacadas de las pantallas REALES de la app de clientes en la web (/app), con datos neutros
// fijos (la respuesta de su ciudad se fija aquí). Sin ciudades reales (C-DOCS-SIN-DATOS-REALES): «Ciudad
// de ejemplo» con datos de Venezuela en español y «Sample City» con datos de Estados Unidos en inglés
// (regla de capturas por idioma). Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-gerente-de-tu-ciudad.mjs <url> <carpeta-de-salida>
// Las WebP de esta guía viven en docs/capturas-almacen/ (C-CAPTURAS-ALMACEN, fuera del paquete por
// C-PAQUETE-DIETA) y se suben con scripts/docs/subir-capturas-almacen.mjs antes de publicar.
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-gerente-de-tu-ciudad.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com(?!.*staging)/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

const pedir = (ruta, token, cuerpo, metodo = 'POST') =>
  fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(cuerpo),
  });

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Megan Ross' : 'Mariana Rojas',
    correo: `captura.candidato.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'cliente',
    idioma,
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  const lugar = en
    ? { pais: 'US', estado: 'MI', municipio: 'Ejemplo', ciudad }
    : { pais: 'VE', estado: 'ZU', municipio: 'Ejemplo', ciudad };
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
      localStorage.setItem(`divoox.lugar-espera-visto.${id}`, '1');
    },
    [idioma, d.token, d.usuario.id],
  );
  await page.route('**/datos/cuentas/lugar', (x) =>
    x.fulfill({
      json: {
        lugar,
        zona: null,
        enEspera: true,
        lugarEscrito: ciudad,
        falta: false,
        invitarGerente: { motivo: 'sin_servicio', zona: ciudad },
      },
    }),
  );
  const quieta = async () => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
  };
  // El anuncio interno del día (camiones, etc.) se cierra: no es parte de esta guía.
  const cerrarAnuncio = async () => {
    const fondo = page.getByTestId('anuncio-interno-fondo');
    if (await fondo.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await fondo.click({ position: { x: 10, y: 10 } });
      await fondo.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
    }
  };
  await page.goto(`${base}/app`);
  const tarjeta = page.getByTestId('invitacion-gerente');
  await tarjeta.waitFor({ state: 'visible', timeout: 90_000 }).catch(async (e) => {
    await page.screenshot({ path: join(salida, `fallo-invitacion-${idioma}.png`) });
    throw e;
  });
  await cerrarAnuncio();
  await tarjeta.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="invitacion-gerente"]');
    if (el) el.scrollIntoView({ block: 'center' });
  });
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-invitacion-${idioma}.png`) });

  // El formulario corto, con datos de ejemplo.
  await page.getByTestId('invitacion-gerente-abrir').click();
  await page.getByTestId('formulario-candidato').waitFor({ state: 'visible' });
  // Datos de ejemplo neutros (nunca el correo de la cuenta de prueba).
  await page.getByTestId('candidato-celular').fill(en ? '(248) 555-0100' : '0412-555-0100');
  await page.getByTestId('candidato-correo').fill(en ? 'megan@example.com' : 'mariana@ejemplo.com');
  // C-CANDIDATO-CAPITAL: arriba, qué es el cargo y qué prepara para el lanzamiento.
  await page.evaluate(() =>
    document
      .querySelector('[data-testid="candidato-encabezado"]')
      ?.scrollIntoView({ block: 'start' }),
  );
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-formulario-${idioma}.png`) });
  // C-CANDIDATO-CAPITAL v2: experiencia, lanzamiento, red, presencia y arranque.
  for (const id of [
    'candidato-cargo-dueno_empleados',
    'candidato-aCargo-11_50',
    'candidato-anios-mas_3',
    'candidato-estimado-25000',
    'candidato-publicidad-ambas',
    'candidato-publicidadMes-300_1000',
  ])
    await page.getByTestId(id).click();
  await page.evaluate(() =>
    document.querySelector('[data-testid="candidato-cargo"]')?.scrollIntoView({ block: 'start' }),
  );
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-formulario-2-${idioma}.png`) });
  for (const id of [
    'candidato-conductores-20_100',
    'candidato-comercios-10_30',
    'candidato-lineas-conozco',
    'candidato-empresa-si',
    'candidato-local-si',
    'candidato-lanzar-este_mes',
    'candidato-horas-3-4',
    'candidato-horario-tarde',
  ])
    await page.getByTestId(id).click();
  await page
    .getByTestId('candidato-plan')
    .fill(
      en
        ? 'I start with the driver groups I already know and ten restaurants in my area. In the first month I run ads on social media and on the street, with uniforms for the team and a launch event downtown. After that I add the supermarkets.'
        : 'Arranco con los grupos de conductores que ya conozco y con diez comercios de mi zona. El primer mes hago publicidad en redes y en la calle, con uniformes para el equipo y un evento de lanzamiento en el centro.',
    );
  await page.getByTestId('candidato-aceptaCapital').click();
  await page.evaluate(() =>
    document.querySelector('[data-testid="candidato-plan"]')?.scrollIntoView({ block: 'center' }),
  );
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-capital-${idioma}.png`) });
  await page.getByTestId('candidato-enviar').click();
  await page
    .getByTestId('candidato-listo-cerrar')
    .waitFor({ state: 'visible', timeout: 30_000 })
    .catch(async (e) => {
      await page.screenshot({ path: join(salida, `fallo-enviar-${idioma}.png`), fullPage: true });
      throw e;
    });
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-listo-${idioma}.png`) });
  await ctx.close();
}
await navegador.close();
console.log('listo');
