/* global document */
// C-AYUDA-PARA-RECARGAR (26 dic 2026): las capturas de Docs de «Cómo recargar tu saldo», sacadas del
// inicio REAL de Driver en la web, con datos neutros fijos: las respuestas del servidor se fijan aquí
// (C-DOCS-SIN-DATOS-REALES). Solo en español, con el Gerente y el pago móvil activo: en Estados Unidos
// no hay saldo prepago, así que la guía en inglés no lleva esta foto (C-CAPTURAS-POR-IDIOMA).
// Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-ayuda-recarga.mjs <url> <carpeta-de-salida>
//   (url: un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-ayuda-recarga.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien corre el guion
mkdirSync(salida, { recursive: true });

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
// Solo en español: en Estados Unidos no hay saldo prepago ni recargas, así que esa pantalla no existe
// allá y la guía en inglés no lleva esta captura (C-CAPTURAS-POR-IDIOMA).
for (const idioma of ['es']) {
  const en = idioma === 'en';
  const foto = async (page, nombre, completa = false) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(salida, `${nombre}-${idioma}.png`), fullPage: completa });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };

  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Carlos Sample' : 'Carlos Ejemplo',
    correo: `captura.ayuda.${Date.now().toString(36)}${idioma}@recorrido.test`,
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
    // C-CAPTURAS-POR-IDIOMA: en español una ciudad de habla hispana; en inglés, una de Estados Unidos.
    { zonaId: process.env.ZONA ?? (en ? 'US-FL-MIAMI' : 'VE-MER-ELVIGIA') },
    'PUT',
  );
  const lugar = await pedir(
    '/datos/cuentas/lugar',
    cuenta.token,
    {
      lugar: en
        ? {
            pais: 'US',
            estado: 'MI',
            municipio: 'Wayne',
            ciudad: 'Detroit',
            lugarId: 'gn:4990729',
            lat: 42.3314,
            lng: -83.0458,
          }
        : {
            pais: 'VE',
            estado: 'L',
            municipio: 'Alberto Adriani',
            ciudad: 'El Vigía',
            lugarId: 'gn:3641099',
            lat: 8.614,
            lng: -71.657,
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
    viewport: { width: 375, height: 900 },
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
  const saldoFijo = {
    moneda: 'USD',
    disponible: 0,
    reservado: 0,
    efectivoActivo: false,
    transferenciaActiva: false,
    recargasPuntoVenta: true,
    recargasStripe: false,
    comisionTipica: 50,
    carrerasAlcanzan: 0,
    saldoBajo: true,
    sinSaldo: true,
    recargas: [],
    cargas: [],
    regalosPorCobrar: 0,
  };
  const gerenteFijo = {
    tipo: 'gerente',
    nuevo: false,
    gerente: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      cargo: 'zona',
      iniciales: en ? 'SM' : 'GE',
      esUsted: false,
      conductores: 12,
      // En español, un país con pago móvil; en inglés, uno sin él (no sale en la foto).
      pais: en ? 'XX' : 'VE',
      telefono: null,
      telefonoUrl: null,
      whatsappUrl: null,
      grupoUrl: null,
      venta: null,
      pagoMovil: en
        ? null
        : { banco: '0000', bancoNombre: 'Banco Ejemplo', telefono: null, documento: null },
      formasPago: [],
    },
  };
  await page.route('**/datos/repartidor/saldo-prepago*', (x) => x.fulfill({ json: saldoFijo }));
  await page.route('**/datos/repartidor/mi-gerente', (x) => x.fulfill({ json: gerenteFijo }));
  // Driver pide varias rutas juntas al abrir: lo fijo también se pone dentro de esa respuesta.
  await page.route('**/datos/conductor/arranque*', async (x) => {
    const r = await x.fetch();
    const cuerpo = await r.json().catch(() => null);
    const rutas = new Map(Object.entries(cuerpo?.rutas ?? {}));
    for (const [ruta, datos] of [
      ['/datos/repartidor/saldo-prepago', saldoFijo],
      ['/datos/repartidor/mi-gerente', gerenteFijo],
    ])
      if (rutas.has(ruta)) rutas.set(ruta, { estado: 200, datos });
    await x.fulfill({ response: r, json: { ...cuerpo, rutas: Object.fromEntries(rutas) } });
  });
  await page.route('**/datos/repartidor/recargas-pago-movil', (x) =>
    x.fulfill({
      json: {
        disponible: !en,
        motivo: en ? 'servicio_apagado' : null,
        receptor: en
          ? null
          : {
              nombre: 'Gerente Ejemplo',
              pagoMovil: {
                banco: '0000',
                bancoNombre: 'Banco Ejemplo',
                telefono: null,
                documento: null,
              },
            },
        tasa: null,
        minimo: 100,
        maximo: 5_000,
        recargas: [],
      },
    }),
  );
  await page.goto(`${base}/driver`);
  const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();
  await page.addLocatorHandler(page.getByTestId('pregunta-lugar-ahora-no'), (b) => b.click());
  // El aviso de la revisión de documentos sale antes del inicio en algunos países: se pasa sin aceptar.
  await page.addLocatorHandler(
    page.getByText(
      en ? 'I’d rather have a person review it' : 'Prefiero que lo revise una persona',
      {
        exact: true,
      },
    ),
    (b) => b.click(),
  );
  const ayuda = page.getByTestId('ayuda-recarga');
  await ayuda.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await page.screenshot({ path: join(salida, `fallo-inicio-${idioma}.png`), fullPage: true });
    throw e;
  });
  await page.getByTestId('saldo-inicio').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="saldo-inicio"]');
    el?.scrollIntoView({ block: 'start' });
  });
  await foto(page, 'driver-ayuda-recarga');
  await ctx.close();
}
await navegador.close();
