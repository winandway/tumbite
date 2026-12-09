/* global document */
// C-GANANCIAS-A-SALDO (8 dic 2026): las capturas de Docs de «Pasar a mi saldo», sacadas de las
// pantallas REALES de Driver en la web (Inicio y Billetera), con datos neutros fijos: las respuestas
// del servidor se fijan aquí (C-DOCS-SIN-DATOS-REALES). En español y en inglés, cada una con su
// pantalla en su idioma y sin bolívares ni ciudades (C-CAPTURAS-POR-IDIOMA). Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-ganancias-a-saldo.mjs <url> <carpeta-de-salida>
//   (url: un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-ganancias-a-saldo.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien corre el guion
mkdirSync(salida, { recursive: true });

const GANANCIAS = 2_500;
const prepago = (porCobrar) => ({
  moneda: 'USD',
  disponible: porCobrar === GANANCIAS ? 300 : 300 + GANANCIAS,
  reservado: 0,
  efectivoActivo: false,
  transferenciaActiva: false,
  recargasPuntoVenta: true,
  recargasStripe: false,
  comisionTipica: 50,
  carrerasAlcanzan: porCobrar === GANANCIAS ? 6 : 56,
  saldoBajo: false,
  sinSaldo: false,
  recargas: [],
  cargas: [],
  regalosPorCobrar: porCobrar,
});
const billetera = (porCobrar) => ({
  saldo: porCobrar,
  cuentaConectada: false,
  pagosActivos: false,
  retirosActivos: true,
  retirosEnProceso: [],
  retiroPorGerente: true,
  movimientos: [],
});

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
  const foto = async (page, nombre, completa = false) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(salida, `${nombre}-${idioma}.png`), fullPage: completa });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };

  // ───────── Driver: la billetera ─────────
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Carlos Sample' : 'Carlos Ejemplo',
    correo: `captura.retiro.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'repartidor',
    idioma,
  });
  const cuenta = await r.json();
  if (!cuenta.token) throw new Error(`registro: ${JSON.stringify(cuenta).slice(0, 200)}`);
  // Su ciudad y su lugar (si no, Driver los pide antes de todo). Datos neutros de una ciudad grande.
  await pedir(
    '/datos/conductor/ciudad',
    cuenta.token,
    { zonaId: process.env.ZONA ?? 'US-FL-MIAMI' },
    'PUT',
  );
  const lugar = await pedir(
    '/datos/cuentas/lugar',
    cuenta.token,
    {
      lugar: {
        pais: 'US',
        estado: 'MI',
        municipio: 'Wayne',
        ciudad: 'Detroit',
        lugarId: 'gn:4990729',
        lat: 42.3314,
        lng: -83.0458,
      },
    },
    'PUT',
  );
  // 429: ya cambió de ciudad hoy (una pasada anterior la dejó puesta): se sigue.
  if (!lugar.ok && lugar.status !== 429)
    throw new Error(`lugar: ${lugar.status} ${await lugar.text()}`);
  await pedir('/datos/conductor/aviso-ia', cuenta.token, {
    acepto: true,
    plataforma: 'web',
    desde: 'aviso',
  });
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  let porCobrar = GANANCIAS;
  await page.route('**/datos/repartidor/saldo-prepago', (x) =>
    x.fulfill({ json: prepago(porCobrar) }),
  );
  await page.route('**/datos/repartidor/regalos/a-saldo', (x) => {
    const monto = x.request().postDataJSON()?.monto ?? porCobrar;
    porCobrar -= monto;
    return x.fulfill({ json: { monto, moneda: 'USD', saldo: 300 + monto } });
  });
  await page.route('**/datos/billetera', (x) => x.fulfill({ json: billetera(porCobrar) }));
  await page.route('**/datos/repartidor/cobro-efectivo', (x) =>
    x.fulfill({ json: { disponible: false, vivo: null, historial: [] } }),
  );
  await page.route('**/datos/repartidor/retiro-pago-movil', (x) =>
    x.fulfill({
      json: {
        disponible: true,
        conGerente: true,
        pais: 'XX',
        moneda: 'USD',
        gerente: en ? 'Sample Manager' : 'Gerente Ejemplo',
        ganancias: porCobrar,
        minimo: 100,
        maximo: porCobrar,
        horas: 72,
        tasa: null,
        guardado: null,
        pendiente: null,
        historial: [],
      },
    }),
  );
  await page.goto(`${base}/driver`);
  const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();
  // Si el lugar no quedó guardado (429), Driver pregunta la ciudad: «Ahora no».
  // Puede salir en cualquier momento: se cierra sola cada vez que estorba.
  await page.addLocatorHandler(page.getByTestId('pregunta-lugar-ahora-no'), (b) => b.click());
  // Inicio: la tarjeta arriba del saldo.
  const tarjeta = page.getByTestId('pasar-saldo-inicio');
  await tarjeta.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await page.screenshot({ path: join(salida, `fallo-inicio-${idioma}.png`) });
    throw e;
  });
  await tarjeta.scrollIntoViewIfNeeded();
  await foto(page, 'ganancias-a-saldo-inicio');
  // Billetera: el botón principal, arriba de «Retirar».
  await page
    .getByText(en ? 'Earnings' : 'Ganancias', { exact: true })
    .last()
    .click({ timeout: 10_000 });
  await page
    .getByText(en ? 'Wallet' : 'Billetera', { exact: true })
    .first()
    .click({ timeout: 10_000 });
  const bloque = page.getByTestId('regalos-por-cobrar');
  await bloque.waitFor({ timeout: 60_000 });
  await page.evaluate(() => document.scrollingElement?.scrollTo(0, 0));
  await foto(page, 'ganancias-a-saldo-billetera');
  await page.getByTestId('pasar-saldo-abrir').click();
  await page.getByTestId('pasar-saldo-todo').click();
  await page.evaluate(() => document.activeElement?.blur());
  await bloque.scrollIntoViewIfNeeded();
  await foto(page, 'ganancias-a-saldo-monto');
  // Tras pasar, la app vuelve a pedir la billetera: la foto espera a que «Disponible para retirar» baje.
  const billeteraNueva = page.waitForResponse((x) => x.url().includes('/datos/billetera'), {
    timeout: 30_000,
  });
  await page.getByTestId('pasar-saldo-confirmar').click();
  await billeteraNueva;
  await page.waitForTimeout(800);
  await page.getByTestId('pasar-saldo-listo').waitFor();
  await page.getByTestId('pasar-saldo-listo').scrollIntoViewIfNeeded();
  await foto(page, 'ganancias-a-saldo-listo');
  await ctx.close();
}
await navegador.close();
