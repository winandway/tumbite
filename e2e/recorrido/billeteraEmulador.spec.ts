import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { expect, test, type Page } from './fixtures';

// C-DRIVER-EMULADOR. Solo el recorrido local. Ningún retiro ni cargo sale del navegador.
test.skip(Boolean(process.env.RECORRIDO_URL), 'solo local');
test.use({ viewport: { width: 375, height: 812 } });
// Antes el celular salía de los últimos cuatro dígitos del reloj: dos cuentas de esta misma corrida
// podían repetirlo y el registro respondía 409 (un mismo teléfono no abre dos cuentas de conductor).
// Va en serie y con otra central (554), para no chocar tampoco con los 555 de los demás recorridos.
let serieTelefono = Math.floor(Math.random() * 5_000);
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
  porCobrar = 0,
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
      telefono: '+1248554' + String(serieTelefono++ % 10_000).padStart(4, '0'),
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
        regalosPorCobrar: porCobrar,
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
  await boton.click();
  await expect(boton).toContainText('Comprar saldo');
  await expect(icono).toHaveText(mas!);
  await boton.click();
  await expect(boton).toContainText('Cerrar compra');
});
test('Sin datos no se inventan importes ni conteos', async ({ page, request }) => {
  await abrir(page, request, 'US', true);
  await expect(page.getByTestId('pildora-ganancias')).toContainText('—');
  await expect(page.getByTestId('resumen-dia')).toContainText('—');
  await expect(page.getByTestId('resumen-dia')).not.toContainText('0.00');
  await expect(page.getByTestId('resumen-dia')).toContainText('Actividad');
  await expect(page.getByTestId('resumen-dia')).not.toContainText(/Entregas|Viajes/);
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
  await page.getByTestId('segmento-billetera').click();
  const aviso = page.getByTestId('billetera-mes-parcial');
  await expect(aviso).toContainText('100 movimientos');
  await aviso.scrollIntoViewIfNeeded();
  await foto(page, 'mes-parcial');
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
  await page.getByTestId('cobro-abrir').click();
  await expect(page.getByTestId('cobro-formulario')).toBeVisible();
  await expect(page.getByText(/En efectivo se entregan dólares enteros/)).toHaveCount(1);
  await foto(page, 'billetes');
});

test('Efectivo: el tope por debajo del mínimo no atribuye el bloqueo a ganancias insuficientes', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  await page.route('**/datos/repartidor/cobro-efectivo', (r) =>
    r.fulfill({
      json: {
        disponible: true,
        moneda: 'USD',
        pagaEn: 'USD',
        minimo: 200,
        maximo: 100,
        ganancias: 1400,
        agentes: [],
        historial: [],
        vivo: null,
      },
    }),
  );
  await page.getByTestId('pestana-ganancias').click();
  const disponible = page.getByTestId('cobro-disponible');
  await expect(disponible).toContainText('1.00');
  await expect(page.getByText(/Necesitas al menos.*en ganancias/)).toHaveCount(0);
  await expect(
    page.getByText(/límite diario.*punto de pago.*mínimo.*2.00.*billetera/i),
  ).toBeVisible();
  await expect(page.getByTestId('cobro-abrir')).toHaveCount(0);
  await disponible.scrollIntoViewIfNeeded();
  await foto(page, 'tope-efectivo');
});

for (const pendiente of [false, true])
  test(`Retirar durante la primera lectura atiende un toque sin enviar dinero ni duplicar consultas (pendiente: ${pendiente})`, async ({
    page,
    request,
  }) => {
    await abrir(page, request, 'VE');
    let liberar!: () => void;
    const espera = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let consultas = 0;
    let envios = 0;
    await page.route('**/datos/repartidor/retiro-pago-movil', async (r) => {
      if (r.request().method() !== 'GET') {
        envios++;
        return r.abort();
      }
      consultas++;
      await espera;
      return r.fulfill({
        json: {
          disponible: true,
          conGerente: true,
          pais: 'VE',
          moneda: 'USD',
          gerente: null,
          ganancias: 1200,
          minimo: 100,
          maximo: 1200,
          tasa: null,
          guardado: null,
          pendiente: pendiente
            ? { id: 'retiro', monto: 100, bancoNombre: 'Banco', telefono: '', estado: 'pendiente' }
            : null,
          historial: [],
        },
      });
    });
    await page.getByTestId('pestana-ganancias').click();
    try {
      await expect(page.getByText('Cargando retiros…')).toBeVisible();
      await page.getByTestId('retiro-pm-abrir').click();
      await expect(page.getByTestId('retiro-pm-formulario')).toHaveCount(0);
    } finally {
      liberar();
    }
    if (pendiente) {
      await expect(page.getByTestId('retiro-pm-pendiente')).toBeVisible();
      await expect(page.getByTestId('retiro-pm-formulario')).toHaveCount(0);
    } else
      await expect(
        page.getByTestId('retiro-pm-formulario').getByTestId('retiro-pm-banco'),
      ).toBeVisible();
    expect(consultas).toBe(1);
    expect(envios).toBe(0);
    await foto(page, pendiente ? 'toque-pendiente' : 'toque-inicial');
  });

test('Pasar a saldo y Cobrar en efectivo conservan el formulario si la consulta de retiro llega tarde', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE', false, true, 'es', false, false, false, 500);
  let liberar!: () => void;
  const espera = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  let envios = 0;
  page.on('request', (r) => {
    if (r.method() !== 'GET' && /regalos\/a-saldo|cobro-efectivo|retiro-pago-movil/.test(r.url()))
      envios++;
  });
  await page.route('**/datos/repartidor/retiro-pago-movil', async (r) => {
    await espera;
    return r.fulfill({
      json: {
        disponible: true,
        conGerente: true,
        pais: 'VE',
        moneda: 'USD',
        gerente: null,
        ganancias: 1200,
        minimo: 100,
        maximo: 1200,
        tasa: null,
        guardado: null,
        pendiente: null,
        historial: [],
      },
    });
  });
  await page.route('**/datos/repartidor/cobro-efectivo', (r) =>
    r.fulfill({
      json: {
        disponible: true,
        moneda: 'USD',
        pagaEn: 'USD',
        minimo: 100,
        maximo: 1200,
        ganancias: 1200,
        agentes: [],
        historial: [],
        vivo: null,
      },
    }),
  );
  await page.getByTestId('pestana-ganancias').click();
  const confirmar = page.getByTestId('pasar-saldo-confirmar');
  const efectivo = page.getByTestId('cobro-formulario');
  try {
    await expect(page.getByText('Cargando retiros…')).toBeVisible();
    await page.getByTestId('pasar-saldo-abrir').click();
    await expect(confirmar).toBeVisible();
    await page.getByTestId('pasar-saldo-todo').click();
    await page.getByTestId('cobro-abrir').click();
    await expect(efectivo).toBeVisible();
  } finally {
    liberar();
  }
  await expect(page.getByTestId('retiro-pago-movil')).toBeVisible();
  await expect(efectivo).toBeVisible();
  await expect(confirmar).toBeVisible();
  await expect(page.getByTestId('regalos-por-cobrar').locator('input')).toHaveValue('5.00');
  await confirmar.scrollIntoViewIfNeeded();
  await foto(page, 'pasar-sin-perder');
  expect(envios).toBe(0);
});
test('Comprar saldo conserva el primer toque y se puede cerrar antes de que llegue la consulta', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  let liberar!: () => void;
  const espera = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  let consultas = 0;
  await page.route('**/datos/repartidor/recargas-pago-movil', async (r) => {
    consultas++;
    await espera;
    return r.fulfill({
      json: { disponible: false, motivo: 'sin_responsable', receptor: null, recargas: [] },
    });
  });
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('bolsillo-viajes').click();
  const boton = page.getByTestId('comprar-saldo');
  try {
    await boton.click();
    await expect(boton).toContainText('Cerrar compra');
    await expect.poll(() => consultas).toBe(1);
    await boton.click();
    await expect(boton).toContainText('Comprar saldo');
  } finally {
    liberar();
  }
  await boton.click();
  await expect(page.getByTestId('recarga-pm-no-disponible')).toBeVisible();
  await expect(boton).toContainText('Cerrar compra');
});

test('T8 · al perder señal se detiene el aviso de ofertas sin mover el deslizador', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  let sinRed = false;
  await page.route('**/datos/conductor/panel-servicios', (r) =>
    r.fulfill({ json: { conectadoGeneral: true, conectados: 1, servicios: [], lleva: null } }),
  );
  await page.route('**/datos/repartidor/estado', async (r) => {
    if (sinRed) return r.abort();
    const original = await r.fetch();
    await r.fulfill({ response: original, json: { ...(await original.json()), conectado: true } });
  });
  await page.route('**/datos/pregunta-corta?*', (r) =>
    sinRed ? r.abort() : r.fulfill({ json: { activa: false } }),
  );
  await page.reload();
  const estado = page.getByTestId('estado-servicios').first();
  await expect(estado).toContainText('Conectado a 1 servicio', { timeout: 15000 });
  sinRed = true;
  await expect(estado).toContainText('Sin conexión', { timeout: 16000 });
  await expect(estado).toContainText('No estás recibiendo ofertas');
  await expect(page.getByTestId('desconectarme').first()).toBeVisible();
  await foto(page, 't8-sin-red');
  sinRed = false;
  await expect(estado).toContainText('Conectado a 1 servicio', { timeout: 24000 });
  await expect(page.getByTestId('desconectarme').first()).toBeVisible();
  await foto(page, 't8-con-red');
});

test('T9 · se recuperan saldo y retiros sin tocar Reintentar ni perder el monto', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE', false, true, 'es', false, false, false, 500);
  let sinRed = true;
  let envios = 0;
  let activas = 0;
  let maximo = 0;
  await page.route('**/datos/repartidor/saldo-prepago?*', (r) =>
    sinRed ? r.abort() : r.fallback(),
  );
  await page.route('**/datos/repartidor/retiro-pago-movil', async (r) => {
    if (r.request().method() !== 'GET') {
      envios++;
      return r.abort();
    }
    if (sinRed) return r.abort();
    activas++;
    maximo = Math.max(maximo, activas);
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await r.fulfill({
        json: {
          disponible: true,
          conGerente: true,
          pais: 'VE',
          moneda: 'USD',
          gerente: null,
          ganancias: 1200,
          minimo: 100,
          maximo: 1200,
          tasa: null,
          guardado: null,
          pendiente: null,
          historial: [],
        },
      });
    } finally {
      activas--;
    }
  });
  await page.getByTestId('pestana-ganancias').click();
  await expect(page.getByTestId('fondos-reintentar')).toBeVisible();
  await expect(page.getByTestId('retiro-pm-reintentar')).toBeVisible();
  await page.getByTestId('pasar-saldo-abrir').click();
  await page.getByTestId('pasar-saldo-todo').click();
  const monto = page.getByTestId('regalos-por-cobrar').locator('input');
  await expect(monto).toHaveValue('5.00');
  await foto(page, 't9-antes');
  sinRed = false;
  await expect(page.getByTestId('fondos-reintentar')).toHaveCount(0, { timeout: 14000 });
  await expect(page.getByTestId('retiro-pago-movil')).toBeVisible({ timeout: 8000 });
  await expect(monto).toHaveValue('5.00');
  expect(maximo).toBe(1);
  expect(envios).toBe(0);
  await foto(page, 't9-despues');
});

test('C064 · se puede escribir durante la lectura y conservar los datos al fallar', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  await page.route('**/datos/repartidor/recargas-pago-movil', (r) =>
    r.fulfill({
      json: {
        disponible: true,
        motivo: null,
        receptor: null,
        tasa: null,
        minimo: 100,
        maximo: 1000,
        recargas: [],
      },
    }),
  );
  await page.route('**/datos/repartidor/recargas-pago-movil/captura', (r) =>
    r.fulfill({ json: { captura: 'prueba-local' } }),
  );
  let liberar!: () => void;
  const bloqueo = new Promise<void>((ok) => {
    liberar = ok;
  });
  await page.route('**/lector/leer.js', async (r) => {
    await bloqueo;
    await r.abort();
  });
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('bolsillo-viajes').click();
  await page.getByTestId('comprar-saldo').click();
  // C-RECARGA-MONTO-CLARO: entra a «Ya pagué» sin escribir el monto, como pasó en El Vigía.
  await page.getByTestId('recarga-pm-usd').click({ timeout: 5000 });
  await page.getByTestId('recarga-pm-ya-pague').click();
  const png = await page.screenshot();
  const archivo = page.waitForEvent('filechooser', { timeout: 8000 });
  await page.getByTestId('recarga-pm-galeria').click();
  await (await archivo).setFiles({ name: 'ensayo.png', mimeType: 'image/png', buffer: png });
  const referencia = page.getByTestId('recarga-pm-referencia');
  try {
    await expect(page.getByTestId('recarga-pm-leyendo')).toBeVisible();
    await referencia.fill('9999');
    // Con la lectura todavía en marcha se puede tocar «Enviar», y dice qué falta en su sitio.
    await page.getByTestId('recarga-pm-enviar').click({ timeout: 3000 });
    await expect(page.getByText(/Falta el monto\. Escribe cuántos dólares/)).toBeVisible();
    await page.getByTestId('recarga-pm-monto-abajo').fill('5');
    await expect(page.getByTestId('recarga-pm-monto')).toHaveValue('5');
    await expect(page.getByText(/Falta el monto/)).toHaveCount(0);
    await foto(page, 'c064-leyendo');
  } finally {
    liberar();
  }
  await expect(page.getByTestId('lectura-comprobante')).toContainText('Completa los datos a mano');
  await expect(referencia).toHaveValue('9999');
  await foto(page, 'c064-manual');
});

test('C064 · el lector distingue tiempo, carga y procesamiento sin exhibir la excepción', async ({
  page,
}) => {
  await page.goto('/lector/movil.html');
  const codigos = await page.evaluate(async () => {
    type Motor = { crear?: unknown; createWorker: () => Promise<unknown> };
    const w = window as Window & {
      leerPagoLocal: (f: string) => Promise<string>;
      Tesseract: Motor;
    };
    const codigos: string[] = [];
    const temporizador = window.setTimeout;
    for (const fase of ['carga', 'procesamiento', 'tiempo']) {
      w.Tesseract = {
        createWorker: async () => {
          if (fase === 'carga') throw new Error('contenido-privado');
          return {
            setParameters: async () => {},
            terminate: async () => {},
            recognize: async () => {
              if (fase === 'tiempo') return new Promise(() => {});
              throw new Error('contenido-privado');
            },
          };
        },
      };
      if (fase === 'tiempo')
        window.setTimeout = ((f: () => void) => temporizador(f, 2)) as typeof window.setTimeout;
      try {
        await w.leerPagoLocal('ensayo');
      } catch (error) {
        codigos.push((error as Error).message);
      } finally {
        window.setTimeout = temporizador;
      }
    }
    return codigos;
  });
  expect(codigos).toEqual(['carga-motor', 'motor-error', 'tiempo-lectura']);
});

test('C064 · el segundo comprobante reutiliza el diccionario local', async ({ page }) => {
  let descargas = 0;
  await page.route('**/lector/eng.traineddata.gz', (r) =>
    ++descargas === 1 ? r.continue() : r.abort(),
  );
  await page.goto('/lector/movil.html');
  for (let intento = 0; intento < 2; intento++) {
    if (intento) await page.reload();
    const texto = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 620;
      c.height = 150;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'black';
      ctx.font = '42px Arial';
      ctx.fillText('USD 5.00', 50, 85);
      return (window as Window & { leerPagoLocal: (f: string) => Promise<string> }).leerPagoLocal(
        c.toDataURL(),
      );
    });
    expect(texto).toContain('5.00');
  }
  expect(descargas).toBe(1);
});

test('T9 · la consulta al cambiar de bolsillo también se recupera sin pulsar el aviso', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE');
  const actividad = page.waitForResponse(
    (r) => r.url().includes('saldo-prepago?actividad=1') && r.ok(),
    { timeout: 12000 },
  );
  await page.getByTestId('pestana-ganancias').click();
  await actividad;
  await expect(page.getByTestId('bolsillo-viajes')).toBeVisible();
  let sinRed = true;
  let intentos = 0;
  await page.route('**/datos/repartidor/saldo-prepago?actividad=1', (r) => {
    intentos++;
    return sinRed ? r.abort() : r.fallback();
  });
  await page.getByTestId('bolsillo-viajes').click();
  await expect(page.getByTestId('fondos-reintentar')).toBeVisible();
  await expect(page.getByTestId('comprar-saldo')).toBeVisible();
  // La API reintenta una vez cada GET sin respuesta. Ambas peticiones ocurrieron
  // sin red. La recuperación debe añadir una sola petición al regresar la señal.
  expect(intentos).toBe(2);
  sinRed = false;
  await expect(page.getByTestId('fondos-reintentar')).toHaveCount(0, { timeout: 14000 });
  expect(intentos).toBe(3);
  await expect(page.getByTestId('comprar-saldo')).toBeVisible();
});

for (const retiro of [true, false]) {
  const operacion = retiro ? 'retiro' : 'traspaso';
  test(`Una lectura anterior al ${operacion} no deja el importe anterior en Mis ganancias`, async ({
    page,
    request,
  }) => {
    const inicial = page.waitForResponse('**/datos/billetera');
    await abrir(page, request, retiro ? 'US' : 'VE', false, true, 'es', false, false, false, 500);
    await inicial;
    let envios = 0;
    let nuevas = 0;
    let soltar!: () => void;
    const demora = new Promise<void>((ok) => {
      soltar = ok;
    });
    if (!retiro) {
      await page.route('**/datos/repartidor/retiro-pago-movil', (r) =>
        r.fulfill({
          json: {
            disponible: true,
            conGerente: true,
            pais: 'VE',
            moneda: 'USD',
            gerente: null,
            ganancias: envios ? 700 : 1200,
            minimo: 100,
            maximo: 1200,
            tasa: null,
            guardado: null,
            pendiente: null,
            historial: [],
          },
        }),
      );
    }
    const ruta = retiro ? '**/datos/billetera/retirar' : '**/datos/repartidor/regalos/a-saldo';
    await page.route(ruta, (r) => {
      envios++;
      return r.fulfill({ json: retiro ? { retiro: { estado: 'pagado' } } : { monto: 500 } });
    });
    await page.route('**/datos/billetera', async (r) => {
      if (!envios) {
        await demora;
        return r.fallback();
      }
      nuevas++;
      return r.fulfill({
        json: {
          saldo: retiro ? 0 : 700,
          pagosActivos: true,
          cuentaConectada: true,
          retirosActivos: true,
          retiroPorGerente: !retiro,
          movimientos: [],
        },
      });
    });
    const anterior = page.waitForRequest('**/datos/billetera');
    const tarjeta = page
      .getByText('Disponible para retirar', { exact: true })
      .first()
      .locator('..');
    try {
      await page.getByTestId('pestana-ganancias').click();
      await anterior;
      await expect(tarjeta).toContainText('12.00');
      const respuesta = page.waitForResponse(ruta);
      if (retiro) {
        await page.getByTestId('retiro-stripe').click();
        await page.getByText('Confirmar retiro', { exact: true }).click();
      } else {
        await page.getByTestId('pasar-saldo-abrir').click();
        await page.getByTestId('pasar-saldo-todo').click();
        await page.getByTestId('pasar-saldo-confirmar').click();
      }
      await respuesta;
      // El GET anterior queda detenido mientras la pantalla procesa el envío confirmado.
      await new Promise((ok) => setTimeout(ok, 800));
    } finally {
      soltar();
    }
    await expect(tarjeta).toContainText(retiro ? '0.00' : '7.00');
    expect(nuevas).toBeGreaterThan(0);
    expect(envios).toBe(1);
    await page.getByTestId('cabecera-titulo').scrollIntoViewIfNeeded();
    await foto(page, 'saldo-tras-' + operacion);
  });
}

test('Respuesta perdida al pasar a saldo: relee los fondos y el reintento no duplica el traspaso', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'VE', false, true, 'es', false, false, false, 500);
  await page.route('**/datos/repartidor/retiro-pago-movil', (r) =>
    r.fulfill({
      json: {
        disponible: true,
        conGerente: true,
        pais: 'VE',
        moneda: 'USD',
        gerente: null,
        ganancias: 1200,
        minimo: 100,
        maximo: 1200,
        tasa: null,
        guardado: null,
        pendiente: null,
        historial: [],
      },
    }),
  );
  const intentos: string[] = [];
  let lecturas = 0;
  let transferidos = 0;
  await page.route('**/datos/billetera', (r) => {
    if (intentos.length) lecturas++;
    return r.fallback();
  });
  await page.route('**/datos/repartidor/regalos/a-saldo', (r) => {
    const k = r.request().headers()['idempotency-key'] ?? '';
    if (!k || !intentos.includes(k)) transferidos += r.request().postDataJSON().monto;
    intentos.push(k);
    // El servidor ya aceptó el primer envío. El teléfono no recibe el resultado.
    return intentos.length === 1
      ? r.abort()
      : r.fulfill({ json: { monto: 500, repetido: intentos.length === 2 } });
  });
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('pasar-saldo-abrir').click();
  await page.getByTestId('pasar-saldo-todo').click();
  const boton = page.getByTestId('pasar-saldo-confirmar');
  await boton.click();
  await expect.poll(() => intentos.length).toBe(1);
  await expect(page.getByTestId('pasar-saldo-incierto')).toBeVisible();
  await expect.poll(() => lecturas).toBeGreaterThan(0);
  await foto(page, 'traspaso-incierto');
  expect(intentos).toHaveLength(1);
  await boton.click();
  await expect(page.getByTestId('pasar-saldo-listo')).toBeVisible();
  await expect(page.getByTestId('pasar-saldo-listo')).toContainText('ya se había completado');
  expect(intentos).toHaveLength(2);
  expect(intentos[0]).toMatch(/^[a-zA-Z0-9_-]{8,80}$/);
  expect(intentos[1]).toBe(intentos[0]);
  expect(transferidos).toBe(500);
  // Otra confirmación ya resuelta sí es una operación nueva, aunque el importe coincida.
  await page.getByTestId('pasar-saldo-abrir').click();
  await page.getByTestId('pasar-saldo-todo').click();
  await boton.click();
  await expect.poll(() => intentos.length).toBe(3);
  expect(intentos[2]).not.toBe(intentos[1]);
  expect(transferidos).toBe(1000);
});

test('Fallo de lectura tras retirar: avisa que el saldo anterior no está actualizado', async ({
  page,
  request,
}) => {
  await abrir(page, request, 'US');
  let envios = 0;
  await page.route('**/datos/billetera/retirar', (r) => {
    envios++;
    return r.fulfill({ json: { retiro: { estado: 'pagado' } } });
  });
  await page.route('**/datos/billetera', (r) =>
    envios ? r.fulfill({ status: 500, json: { error: 'lectura interrumpida' } }) : r.fallback(),
  );
  await page.getByTestId('pestana-ganancias').click();
  await page.getByTestId('retiro-stripe').click();
  await page.getByText('Confirmar retiro', { exact: true }).click();
  await expect(page.getByTestId('fondos-reintentar')).toContainText('último saldo recibido');
  await foto(page, 'lectura-no-confirmada');
  expect(envios).toBe(1);
});
