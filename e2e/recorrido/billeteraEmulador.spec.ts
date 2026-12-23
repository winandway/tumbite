import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { expect, test, type Page } from './fixtures';

// C-DRIVER-EMULADOR. Solo el recorrido local. Ningún retiro ni cargo sale del navegador.
test.skip(Boolean(process.env.RECORRIDO_URL), 'solo local');
test.use({ viewport: { width: 375, height: 812 } });
async function abrir(
  page: Page,
  request: APIRequestContext,
  pais: 'US' | 'VE',
  sinDatos = false,
  ciudad = true,
  idioma = 'es',
  mixto = false,
  reintento = false,
  tope = false,
) {
  const { clave, url } = JSON.parse(
    readFileSync(join(__dirname, '../../.recorrido/datos.json'), 'utf8'),
  );
  expect(new URL(url).hostname).toBe('localhost');
  const id = Date.now();
  const registro = await request.post(url + '/datos/cuentas/registro', {
    headers: { 'cf-connecting-ip': '10.82.1.' + Math.floor(Math.random() * 200 + 1) },
    data: {
      rol: 'repartidor',
      nombre: 'Conductor de prueba',
      correo: 'pantalla' + id + '@recorrido.test',
      clave,
      idioma,
      telefono: '+1248555' + String(id).slice(-4),
    },
  });
  expect(registro.ok()).toBeTruthy();
  const { token, usuario } = await registro.json();
  await page.addInitScript(
    ([pase, cuenta, idiomaApp]) => {
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem('tumbite.idioma', idiomaApp);
      localStorage.setItem('divoox.permisos.' + cuenta, '1');
    },
    [token, usuario.id, idioma],
  );
  const ve = pais === 'VE';
  const fecha = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const mercado = { ciudadElegida: ciudad, paisCobro: ciudad ? pais : null };
  const cero = { entregas: 0, base: 0, bonos: 0, propinas: 0, total: 0 };
  await page.route('**/datos/repartidor/saldo-prepago*', (r) =>
    r.fulfill({
      json: {
        pais,
        moneda: 'USD',
        disponible: 1000,
        reservado: 0,
        ...(r.request().url().includes('?') ? mercado : {}),
      },
    }),
  );
  await page.route('**/datos/billetera', (r) =>
    sinDatos
      ? r.abort()
      : r.fulfill({
          json: {
            saldo: 1200,
            pagosActivos: true,
            cuentaConectada: true,
            retirosActivos: true,
            retiroPorGerente: ve,
            movimientos: tope
              ? Array.from({ length: 100 }, (_, n) => ({
                  id: String(n),
                  operacionId: String(n),
                  monto: 300,
                  concepto: 'entrega',
                  fecha,
                  pedidoId: null,
                }))
              : mixto
                ? [
                    {
                      id: 'carrera',
                      operacionId: 'app',
                      fecha,
                      monto: 800,
                      concepto: 'entrega',
                      pedidoId: null,
                    },
                    { id: 'pago', pedidoId: 'pedido', fecha, monto: 450, concepto: 'entrega' },
                    { id: 'propina', pedidoId: 'pedido', fecha, monto: 100, concepto: 'propina' },
                  ]
                : ve
                  ? []
                  : [
                      {
                        id: 'carrera',
                        operacionId: 'viaje',
                        fecha,
                        monto: 800,
                        concepto: 'entrega',
                        pedidoId: null,
                      },
                    ],
          },
        }),
  );
  await page.route('**/datos/billetera/retirar', (r) =>
    r.fulfill({ json: { retiro: { estado: 'pagado' } } }),
  );
  await page.route('**/datos/repartidor/ganancias?*', (r) =>
    r.fulfill({
      json: {
        pedidos: mixto
          ? [
              {
                pedidoId: 'pedido',
                codigo: 'TEST',
                restaurante: '',
                entregadoEn: fecha,
                base: 450,
                bono: 0,
                propina: 100,
                propinaPosterior: 0,
                total: 550,
                moneda: 'USD',
              },
            ]
          : [],
        totales: cero,
        totalesPorMoneda: [],
        viajesEnMano: ve
          ? [
              {
                viajeId: 'viaje',
                codigo: 'ABCD',
                terminadoEn: fecha,
                monto: 350,
                moneda: 'USD',
                montoLocal: null,
              },
            ]
          : [],
      },
    }),
  );
  await page.route('**/datos/repartidor/retiro-pago-movil', (r) => r.abort());
  if (reintento) {
    let hasta = 0;
    await page.route('**/datos/repartidor/ganancias?*', (r) => {
      if (!hasta) hasta = Date.now() + 2300;
      return Date.now() < hasta ? r.abort() : r.fallback();
    });
  }
  await page.goto('/driver');
  await expect(page.getByTestId('inicio-cuenta-cargada')).toBeAttached({ timeout: 20000 });
  return mercado;
}
async function foto(page: Page, nombre: string) {
  if (process.env.CAPTURAS_BILLETERA) {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({
      path: join(process.env.CAPTURAS_BILLETERA, nombre + '.png'),
      scale: 'css',
    });
  }
}
test('La carrera acreditada figura también en el desglose', async ({ page, request }) => {
  await abrir(page, request, 'US');
  await page.getByTestId('pildora-ganancias').click();
  await expect(page.getByTestId('ganancias-total')).toContainText('8.00');
  const d = page.getByTestId('ganancias-desglose');
  await expect(d).toBeVisible();
  await expect(d).toContainText('8.00');
  await expect(d).not.toContainText('0 entregas');
  await expect(d).not.toContainText('Todavía no hay entregas');
  await foto(page, 'credito-us');
});
test('Una lectura sin señal no sugiere un retiro', async ({ page, request }) => {
  await abrir(page, request, 'VE');
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('retiro-pm-abrir')).toBeVisible();
  await expect(page.getByText(/Consultar estado|Reintentar/).first()).toBeVisible();
  await expect(page.getByText('Consultar estado', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/antes de volver a solicitarlo/)).toHaveCount(0);
});
test('El comprobante bancario no persiste en Inicio', async ({ page, request }) => {
  await abrir(page, request, 'US');
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('retiro-stripe').click();
  await page.getByText('Confirmar retiro', { exact: true }).click();
  const aviso = page.getByText('Retiro en camino a tu banco.');
  await expect(aviso).toBeVisible();
  await page.getByTestId('pestana-inicio').click();
  await expect(page.getByTestId('pildora-ganancias')).toBeVisible();
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('retiro-stripe')).toBeVisible();
  await expect(aviso).toHaveCount(0);
});
test('Cerrar compra cambia el signo de comprar', async ({ page, request }) => {
  await abrir(page, request, 'VE');
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('bolsillo-viajes').click();
  const boton = page.getByTestId('comprar-saldo');
  await expect(boton).toContainText('Comprar saldo');
  const icono = boton.locator('xpath=./*').first();
  const mas = await icono.textContent();
  expect(mas).toBeTruthy();
  await boton.click();
  await expect(boton).toContainText('Cerrar compra');
  await expect(icono).not.toHaveText(mas!);
  await foto(page, 'cerrar-ve');
});
test('Sin datos no se inventan importes ni conteos', async ({ page, request }) => {
  await abrir(page, request, 'US', true);
  await expect(page.getByTestId('pildora-ganancias')).toContainText('—');
  await expect(page.getByTestId('resumen-dia')).toContainText('—');
  await expect(page.getByTestId('resumen-dia')).not.toContainText('0.00');
  await foto(page, 'sin-datos');
});
test('En efectivo se distingue el bruto de las comisiones', async ({ page, request }) => {
  await abrir(page, request, 'VE');
  const p = page.getByTestId('pildora-ganancias');
  await expect(p).toContainText('3.50');
  await expect(p).toContainText(/bruto/i);
  await foto(page, 'bruto-ve');
  await p.click();
  await expect(page.getByTestId('ganancias-total')).toContainText('3.50');
  await expect(page.getByTestId('ganancias-tarjeta-total')).toContainText(/comisiones/i);
});
test('Regresar a Inicio vuelve a verificar ciudad aunque el país siga siendo US', async ({
  page,
  request,
}) => {
  const mercado = await abrir(page, request, 'US', false, false);
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('billetera-sin-ciudad')).toBeVisible();
  mercado.ciudadElegida = true;
  mercado.paisCobro = 'US';
  const leida = page.waitForResponse(
    (r) => r.url().includes('/datos/repartidor/saldo-prepago?') && r.ok(),
    { timeout: 6500 },
  );
  await page.getByTestId('pestana-inicio').click();
  await leida;
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('retiro-stripe')).toBeVisible();
});

for (const idioma of ['es', 'en']) {
  test(
    'Día mixto con viaje en mano, tarjeta, entrega y propina en ' + idioma,
    async ({ page, request }) => {
      await abrir(page, request, 'VE', false, true, idioma, true);
      const p = page.getByTestId('pildora-ganancias');
      await expect(p).toContainText('17.00');
      await expect(p).toContainText(/bruto|gross/i);
      await p.click();
      await expect(page.getByTestId('ganancias-total')).toContainText('17.00');
      const detalle = page.getByTestId('ganancias-partidas');
      await expect(detalle).toContainText(
        idioma === 'en' ? 'Rides paid through the app' : 'Carreras pagadas por la app',
      );
      for (const cifra of ['8.00', '3.50', '4.50', '1.00', '17.00'])
        await expect(detalle).toContainText(cifra);
      await expect(page.getByTestId('ganancias-tarjeta-total')).toContainText(
        idioma === 'en' ? 'Trip fees' : 'comisiones',
      );
      await foto(page, 'mixto-' + idioma);
      await page.getByTestId('segmento-billetera').click();
      await expect(page.getByText(/Gross amount collected|Cobrado bruto/)).toBeVisible();
    },
  );
}

test('Si falla solamente la lectura de ganancias, Inicio se recupera sin tocar nada', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'US', false, true, 'es', false, true);
  const p = page.getByTestId('pildora-ganancias');
  await expect(p).toContainText('—');
  await expect(p).toContainText('8.00', { timeout: 15000 });
});

test('El tope de movimientos deja visible que la cifra es parcial', async ({ page, request }) => {
  await abrir(page, request, 'US', false, true, 'es', false, false, true);
  const p = page.getByTestId('pildora-ganancias');
  await expect(p).toContainText('parcial');
  await p.click();
  await expect(page.getByTestId('ganancias-total')).toContainText('300.00');
  await expect(page.getByTestId('ganancias-parcial')).toContainText('100 movimientos');
  await expect(page.getByTestId('ganancias-partidas')).toContainText('100 carreras');
  await foto(page, 'parcial');
});
test('Traspasos, retiros pendientes y límite de billetes enteros se distinguen de las ganancias', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  const fecha = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await page.route('**/datos/billetera', (r) =>
    r.fulfill({
      json: {
        saldo: 150,
        cuentaConectada: false,
        pagosActivos: false,
        retiroPorGerente: true,
        movimientos: [
          { id: 'traslado', concepto: 'ajuste', monto: -150, origen: 'regalo_a_saldo', fecha },
          { id: 'retiro', concepto: 'retiro', monto: -200, origen: 'pago_movil', fecha },
          { id: 'ingreso', concepto: 'regalo', monto: 500, origen: 'saldo_divoox', fecha },
        ],
      },
    }),
  );
  await page.route('**/datos/repartidor/cobro-efectivo', (r) =>
    r.fulfill({
      json: {
        disponible: true,
        moneda: 'USD',
        pagaEn: 'USD',
        minimo: 100,
        maximo: 100,
        ganancias: 150,
        agentes: [],
        historial: [],
        vivo: null,
      },
    }),
  );
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('billetera-regla-promo')).toContainText('1.50');
  await expect(
    page.getByText('De tus ganancias al saldo para comisiones', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/promoción de Divoox|Pagado con promoción/i)).toHaveCount(0);
  await expect(page.getByText('Retiros del mes, incluidos los pendientes')).toBeVisible();
  await expect(page.getByText('Ganado menos traspasos')).toBeVisible();
  await expect(page.getByTestId('cobro-disponible')).toContainText('1.00');
  await expect(page.getByText(/En efectivo se entregan dólares enteros/)).toBeVisible();
  await page.getByTestId('cobro-disponible').scrollIntoViewIfNeeded();
  await foto(page, 'traspaso');
});
