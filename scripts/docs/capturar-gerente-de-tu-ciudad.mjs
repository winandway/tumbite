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
  await page.getByTestId('candidato-areas-ventas').click();
  await page.getByTestId('candidato-areas-equipos').click();
  // C-CANDIDATO-CAPITAL: arriba, qué es el cargo y qué prepara para el lanzamiento.
  await page.evaluate(() =>
    document
      .querySelector('[data-testid="candidato-encabezado"]')
      ?.scrollIntoView({ block: 'start' }),
  );
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-formulario-${idioma}.png`) });
  await page.getByTestId('candidato-conoce-si').click();
  await page
    .getByTestId('candidato-conoce-detalle')
    .fill(en ? 'I know a group of about 20 drivers.' : 'Conozco un grupo de unos 20 mototaxistas.');
  await page.getByTestId('candidato-horas-3-4').click();
  await page.getByTestId('candidato-inversion-100_500').click();
  await page
    .getByTestId('candidato-porque')
    .fill(
      en
        ? 'I want my city to have a reliable delivery and ride app.'
        : 'Quiero que mi ciudad tenga una app de viajes y pedidos confiable.',
    );
  // C-CANDIDATO-CAPITAL: el perfil de emprendedor y el capital de lanzamiento.
  for (const id of [
    'candidato-residencia-mas_5',
    'candidato-ocupacion-negocio_propio',
    'candidato-equipo-6_20',
    'candidato-negocio-no',
    'candidato-comercios-6_20',
    'candidato-punto-si',
    'candidato-vehiculo-si',
  ])
    await page.getByTestId(id).click();
  await page.getByTestId('candidato-ocupacion').scrollIntoViewIfNeeded();
  await quieta();
  await page.screenshot({ path: join(salida, `lleva-divoox-formulario-2-${idioma}.png`) });
  for (const id of [
    'candidato-capital-3000_5000',
    'candidato-origenCapital-propio',
    'candidato-inicio-un_mes',
    'candidato-aceptaCapital',
    'candidato-horario-tarde',
  ])
    await page.getByTestId(id).click();
  await page.evaluate(() =>
    document.querySelector('[data-testid="candidato-capital"]')?.scrollIntoView({ block: 'start' }),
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
