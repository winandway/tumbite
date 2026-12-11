/* global document */
// C-AJUSTE-CON-NOMBRE (10 dic 2026): las capturas de la guía «Entiende tus movimientos de Ganancias»,
// sacadas de las pantallas REALES de Driver en la web, con datos neutros fijos: las respuestas del
// servidor se fijan aquí (C-DOCS-SIN-DATOS-REALES). En español y en inglés, cada una en su idioma y en
// dólares, sin ciudades (C-CAPTURAS-POR-IDIOMA). Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-movimientos.mjs <url> <carpeta-de-salida>
//   (url: el sitio local del recorrido, un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-movimientos.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(new URL(base).host))
  throw new Error('Solo contra un sitio local, de pruebas o una vista previa, nunca producción.');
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

const billetera = {
  saldo: -143,
  cuentaConectada: false,
  pagosActivos: false,
  retirosActivos: true,
  retirosEnProceso: [],
  retiroPorGerente: true,
  movimientos: [
    {
      id: 'm1',
      pedidoId: null,
      monto: -143,
      concepto: 'ajuste',
      origen: 'cancelacion_cobrada',
      fecha: '2026-12-01 18:40:00',
      viajeFecha: '2026-12-01 18:40:00',
      metodoViaje: 'efectivo',
    },
  ],
};

const viaje = (en) => ({
  id: 'op-captura',
  estado: 'en_curso',
  servicio_id: 'carro',
  origen_direccion: en ? '100 Main Street' : 'Avenida Principal 100',
  destino_direccion: en ? '200 Park Avenue' : 'Calle del Parque 200',
  origen_lat: 42.3314,
  origen_lng: -83.0458,
  destino_lat: 42.34,
  destino_lng: -83.05,
  metodo_pago: 'efectivo',
  segundos_esperando: null,
  llego_en: null,
  espera_gratis_s: 300,
  intentos_pin_quedan: 5,
  pin_requerido: 0,
  total: 600,
  moneda: 'USD',
  pasajero: 'Alex',
});

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Carlos Sample' : 'Carlos Ejemplo',
    correo: `captura.movimientos.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'repartidor',
    idioma,
  });
  const cuenta = await r.json();
  if (!cuenta.token) throw new Error(`registro: ${JSON.stringify(cuenta).slice(0, 200)}`);
  await pedir(
    '/datos/conductor/ciudad',
    cuenta.token,
    { zonaId: process.env.ZONA ?? 'US-FL-MIAMI' },
    'PUT',
  );
  await pedir(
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
  await pedir('/datos/conductor/aviso-ia', cuenta.token, {
    acepto: true,
    plataforma: 'web',
    desde: 'aviso',
  });
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
    timezoneId: 'America/New_York',
    permissions: ['geolocation'],
    geolocation: { latitude: 42.34, longitude: -83.05 },
  });
  const page = await ctx.newPage();
  // Sin reloj fijo: con la hora congelada, la animación del deslizador nunca termina.
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  let enCurso = viaje(en);
  await page.route('**/datos/conductor/operaciones/actual', (x) =>
    x.fulfill({ json: { operacion: enCurso, perdido: null } }),
  );
  await page.route('**/datos/conductor/operaciones/op-captura/terminar', (x) => {
    enCurso = null;
    return x.fulfill({
      json: {
        ok: true,
        estado: 'terminado',
        totalFinal: 743,
        deudaAnterior: 143,
        cobrarEnMano: 743,
        regaloDivoox: 0,
        saldoDivoox: 0,
      },
    });
  });
  await page.route('**/datos/billetera', (x) => x.fulfill({ json: billetera }));
  // Con Gerente en la zona y nada que retirar: la tarjeta de arriba ya explica el saldo.
  await page.route('**/datos/repartidor/retiro-pago-movil', (x) =>
    x.fulfill({
      json: {
        disponible: true,
        conGerente: true,
        pais: 'XX',
        moneda: 'USD',
        gerente: en ? 'Sample Manager' : 'Gerente Ejemplo',
        ganancias: 0,
        minimo: 100,
        maximo: 0,
        horas: 72,
        tasa: null,
        guardado: null,
        pendiente: null,
        historial: [],
      },
    }),
  );
  const foto = async (nombre) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(salida, `${nombre}-${idioma}.png`) });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };
  const fallar = (nombre) => async (e) => {
    await page.screenshot({ path: join(salida, `fallo-${nombre}-${idioma}.png`) });
    throw e;
  };
  await page.goto(`${base}/driver`);
  const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();

  // ───────── El cierre del viaje, con el desglose (deslizar hasta el final) ─────────
  const riel = page.getByTestId('viaje-terminar');
  const pulgar = page.getByTestId('viaje-terminar-pulgar');
  await pulgar.waitFor({ timeout: 60_000 }).catch(fallar('viaje'));
  await page.waitForTimeout(2_000);
  await riel.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_500);
  const caja = await riel.boundingBox();
  const ini = await pulgar.boundingBox();
  const y = ini.y + ini.height / 2;
  const x0 = ini.x + ini.width / 2;
  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++)
    await page.mouse.move(x0 + ((caja.width - ini.width - 12) * i) / 14 + 8, y);
  await page.mouse.up();
  const desglose = page.getByTestId('viaje-cierre-cancelacion');
  await desglose.waitFor({ timeout: 30_000 }).catch(fallar('cierre'));
  await desglose.scrollIntoViewIfNeeded();
  await foto('movimientos-cierre');

  // ───────── La billetera: el saldo en palabras y el movimiento con nombre ─────────
  await page.goto(`${base}/driver`);
  if (await ahoraNo.isVisible({ timeout: 3_000 }).catch(() => false)) await ahoraNo.click();
  await page
    .getByText(en ? 'Earnings' : 'Ganancias', { exact: true })
    .last()
    .click({ timeout: 30_000 });
  await page
    .getByText(en ? 'Wallet' : 'Billetera', { exact: true })
    .first()
    .click({ timeout: 10_000 });
  const negativo = page.getByTestId('billetera-negativo');
  await negativo.waitFor({ timeout: 30_000 }).catch(fallar('billetera'));
  // La tarjeta y el movimiento en la misma foto: abajo del todo.
  await negativo.evaluate((n) => {
    let p = n.parentElement;
    while (p && p.scrollHeight <= p.clientHeight + 1) p = p.parentElement;
    (p ?? document.scrollingElement).scrollTop = 1e6;
  });
  await foto('movimientos-billetera');
  await ctx.close();
}
await navegador.close();
