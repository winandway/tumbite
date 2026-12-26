/* global document, window */
// C-RETIRO-PAGO-MOVIL (7 dic 2026): las capturas de Docs del retiro por pago móvil, sacadas de las
// pantallas REALES de Driver en la web (billetera) y del panel del Gerente («Retiros por pagar»), con
// datos neutros fijos: las respuestas del servidor se fijan aquí (C-DOCS-SIN-DATOS-REALES). En
// español, pago móvil con bolívares; en inglés, la misma pantalla en inglés con datos neutros y sin
// bolívares (C-CAPTURAS-POR-IDIOMA). Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-retiro-pago-movil.mjs <url> <carpeta-de-salida> [--solo-gerente]
//   (url: un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION_AVISO_IA } from '../../packages/compartido/src/avisoIaVersion.ts';

// --solo-gerente: solo el panel del Gerente (todo su servidor se fija aquí, sirve contra el panel local).
const SOLO_GERENTE = process.argv.includes('--solo-gerente');
const [base, salida] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-retiro-pago-movil.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien corre el guion
mkdirSync(salida, { recursive: true });

// Una captura de pago de ejemplo (un recuadro gris con texto): nunca un comprobante real.
const CAPTURA_EJEMPLO =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

function datos(en) {
  const ve = !en;
  const retiro = (id, extra) => ({
    id,
    monto: 2_000,
    moneda: 'USD',
    pais: ve ? 'VE' : 'XX',
    banco: ve ? '0102' : 'Sample Bank',
    bancoNombre: ve ? 'Banco de Venezuela' : 'Sample Bank',
    cedula: ve ? 'V-12345678' : '123456789',
    telefono: ve ? '0414-0000000' : '(248) 555-0100',
    estado: 'pendiente',
    conCaptura: false,
    referencia: '',
    pagoTasa: null,
    pagoMontoLocal: null,
    motivo: '',
    pagadoEn: null,
    creadoEn: '2026-12-01 14:00:00',
    horas: 5,
    atrasado: false,
    ...extra,
  });
  const tasa = ve ? { tasa: 500, fecha: '2026-12-01' } : null;
  return {
    estado: (paso) => ({
      disponible: true,
      conGerente: true,
      pais: ve ? 'VE' : 'XX',
      moneda: 'USD',
      gerente: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ganancias: 4_500,
      minimo: 100,
      maximo: 4_500,
      horas: 72,
      tasa,
      guardado: {
        banco: ve ? '0102' : 'Sample Bank',
        cedula: ve ? 'V-12345678' : '123456789',
        telefono: ve ? '0414-0000000' : '2485550100',
      },
      pendiente: paso === 'pendiente' ? retiro('r1') : null,
      historial:
        paso === 'devuelto'
          ? [
              retiro('r1', {
                estado: 'anulado',
                devuelto: true,
                motivo: ve
                  ? 'La cédula tiene un número de más'
                  : 'The ID number has one digit too many',
              }),
            ]
          : paso === 'pagado'
            ? [
                retiro('r1', {
                  estado: 'pagado',
                  conCaptura: true,
                  pagadoEn: '2026-12-01 18:30:00',
                  pagoMontoLocal: ve ? 1_000_000 : null,
                }),
              ]
            : [],
    }),
    billetera: (paso) => ({
      saldo: paso === 'antes' ? 4_500 : 2_500,
      cuentaConectada: false,
      pagosActivos: false,
      retirosActivos: true,
      retirosEnProceso: [],
      retiroPorGerente: true,
      movimientos: [],
    }),
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad: en ? 'Sample City' : 'Ciudad Ejemplo',
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 12_400,
      pagadoHoy: 4_500,
      vendidoHoy: 6_000,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: ve ? 'VE' : 'US',
    },
    retiros: (pagado) => ({
      horas: 72,
      tasa,
      // C-CAJA-GERENTE: el dinero de Divoox que tiene en la mano (ejemplo neutro).
      caja: {
        enMano: pagado ? 13_000 : 15_000,
        enRevision: 0,
        // C-GERENTE-DOS-CAJAS: en español (Venezuela), el fondo para pagar en bolívares (ejemplo neutro).
        ...(ve
          ? {
              fondoBs: {
                cargado: 4_750_000,
                disponible: pagado ? 4_050_000 : 4_750_000,
                enRevision: 0,
                bajo: false,
                movimientos: [
                  ...(pagado
                    ? [
                        {
                          id: 'm2',
                          fecha: '2026-12-01 18:30:00',
                          tipo: 'pago_retiro',
                          bs: -700_000,
                          usd: 700,
                          tasa: 1_000,
                          conductor: 'Conductor Ejemplo',
                          estado: 'coincide',
                        },
                      ]
                    : []),
                  {
                    id: 'm1',
                    fecha: '2026-12-01 09:00:00',
                    tipo: 'carga',
                    bs: 4_750_000,
                    usd: null,
                    tasa: null,
                    conductor: null,
                    estado: 'coincide',
                  },
                ],
              },
            }
          : {}),
      },
      retiros: pagado
        ? [
            {
              ...retiro('r1', {
                estado: 'pagado',
                conCaptura: true,
                pagadoEn: '2026-12-01 18:30:00',
              }),
              conductor: en ? 'Carlos Sample' : 'Carlos Ejemplo',
              conductorTelefono: null,
              gerente: en ? 'Sample Manager' : 'Gerente Ejemplo',
              montoLocal: null,
            },
          ]
        : [
            {
              ...retiro('r1'),
              conductor: en ? 'Carlos Sample' : 'Carlos Ejemplo',
              conductorTelefono: null,
              gerente: null,
              montoLocal: ve ? 1_000_000 : null,
            },
            {
              ...retiro('r2', { monto: 1_500, horas: 30, creadoEn: '2026-11-30 13:00:00' }),
              conductor: en ? 'Brenda Sample' : 'Brenda Muestra',
              conductorTelefono: null,
              gerente: null,
              montoLocal: ve ? 750_000 : null,
            },
          ],
    }),
  };
}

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
  const d = datos(en);
  const foto = async (page, nombre, completa = false) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(salida, `${nombre}-${idioma}.png`), fullPage: completa });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };

  // ───────── Driver: la billetera ─────────
  if (!SOLO_GERENTE) {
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
    if (!lugar.ok) throw new Error(`lugar: ${lugar.status} ${await lugar.text()}`);
    await pedir('/datos/conductor/aviso-ia', cuenta.token, {
      acepto: true,
      plataforma: 'web',
      desde: 'aviso',
      aviso: VERSION_AVISO_IA,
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
    let paso = 'antes';
    await page.route('**/datos/repartidor/retiro-pago-movil', (x) =>
      x.request().method() === 'POST'
        ? ((paso = 'pendiente'),
          x.fulfill({ status: 201, json: { retiro: d.estado('pendiente').pendiente } }))
        : x.fulfill({ json: d.estado(paso) }),
    );
    await page.route('**/datos/repartidor/retiro-pago-movil/*/captura', (x) =>
      x.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(CAPTURA_EJEMPLO, 'base64'),
      }),
    );
    await page.route('**/datos/billetera', (x) => x.fulfill({ json: d.billetera(paso) }));
    // La billetera se arma según el país de la cuenta: aquí, uno donde paga el Gerente (nunca EE. UU.).
    await page.route('**/datos/repartidor/saldo-prepago*', async (x) => {
      const r = await x.fetch();
      const pais = en ? 'XX' : 'VE';
      await x.fulfill({ response: r, json: { ...(await r.json()), pais, paisCobro: pais } });
    });
    await page.route('**/datos/repartidor/cobro-efectivo', (x) =>
      x.fulfill({ json: { disponible: false, vivo: null, historial: [] } }),
    );
    await page.goto(`${base}/driver`);
    const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
    const irABilletera = async () => {
      await page.waitForTimeout(2_500);
      await page.getByTestId('pestana-ganancias').click({ timeout: 20_000 });
    };
    if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();
    const abrir = page.getByTestId('retiro-pm-abrir');
    await irABilletera()
      .then(() => abrir.waitFor({ timeout: 60_000 }))
      .catch(async (e) => {
        await page.screenshot({ path: join(salida, `fallo-driver-${idioma}.png`) });
        throw e;
      });
    await abrir.scrollIntoViewIfNeeded();
    await foto(page, 'retiro-pm-boton');
    await abrir.click();
    await page.getByTestId('retiro-pm-formulario').waitFor();
    const forma = page.getByTestId('retiro-pm-formulario');
    await forma.locator('input').last().fill('20');
    await forma.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.activeElement?.blur());
    await foto(page, 'retiro-pm-formulario');
    await page.getByTestId('retiro-pm-confirmar').click();
    await page.getByTestId('retiro-pm-pendiente').waitFor();
    await page.getByTestId('retiro-pm-pendiente').scrollIntoViewIfNeeded();
    await foto(page, 'retiro-pm-pendiente');
    // C-RETIRO-CORREGIR-DATOS: corregir el retiro en proceso y verlo devuelto con su motivo.
    await page.getByTestId('retiro-pm-corregir').click();
    await page.getByTestId('retiro-pm-corregir-formulario').scrollIntoViewIfNeeded();
    await foto(page, 'retiro-pm-corregir');
    paso = 'devuelto';
    await page.reload();
    if (await ahoraNo.isVisible({ timeout: 4_000 }).catch(() => false)) await ahoraNo.click();
    await irABilletera();
    await page.getByTestId('retiro-pm-motivo').waitFor({ timeout: 60_000 });
    await page.getByTestId('retiro-pm-historial').scrollIntoViewIfNeeded();
    await foto(page, 'retiro-pm-devuelto');
    paso = 'pagado';
    await page.reload();
    if (await ahoraNo.isVisible({ timeout: 4_000 }).catch(() => false)) await ahoraNo.click();
    await irABilletera();
    await page.getByTestId('retiro-pm-historial').waitFor({ timeout: 60_000 });
    await page.getByTestId('retiro-pm-historial').scrollIntoViewIfNeeded();
    await foto(page, 'retiro-pm-pagado');
    await ctx.close();
  }

  // ───────── Panel del Gerente: «Retiros por pagar» ─────────
  const ctx2 = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
  });
  const p2 = await ctx2.newPage();
  let pagado = false;
  await p2.route(
    (u) => u.pathname.startsWith('/datos/'),
    async (x) => {
      const u = new URL(x.request().url());
      const json = (cuerpo, status = 200) =>
        x.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
      if (u.pathname === '/datos/agent/me') return json({ agente: d.me });
      if (u.pathname === '/datos/agent/promo')
        return json({ disponible: 0, moneda: 'USD', soloConductores: false, movimientos: [] });
      if (u.pathname === '/datos/agent/team') return json({ esGerente: false });
      if (u.pathname === '/datos/agent/withdrawals') return json(d.retiros(pagado));
      if (u.pathname.endsWith('/proof') && x.request().method() === 'POST')
        return json({ captura: 'foto:retiro-pm/r1/ejemplo' }, 201);
      if (u.pathname.endsWith('/pay')) {
        pagado = true;
        return json({ retiro: { estadoCaptura: 'coincide' } });
      }
      return json({});
    },
  );
  await p2.goto(`${base}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
  await p2
    .getByRole('button', { name: en ? /Payouts/ : /Retiros/ })
    .first()
    .click();
  await p2.getByTestId('agente-retiros').waitFor();
  await foto(p2, 'gerente-retiros-lista');
  // C-CAJA-GERENTE: arriba, «Dinero de Divoox en tu mano» (en Venezuela, C-GERENTE-DOS-CAJAS: «Fondo
  // para pagar (Bs.)»).
  await p2.getByTestId(en ? 'agente-en-mano' : 'agente-fondo-bs-retiros').screenshot({
    path: join(salida, `gerente-en-mano-${idioma}.png`),
  });
  console.log(`listo: gerente-en-mano-${idioma}.png`);
  const tarjeta = p2.getByTestId('agente-retiro').first();
  await tarjeta.getByTestId('agente-retiro-pagar').scrollIntoViewIfNeeded();
  await foto(p2, 'gerente-retiros-sin-captura');
  // C-RETIRO-CORREGIR-DATOS: las dos acciones de un retiro por pagar, con su PIN de ejemplo.
  for (const [accion, nombre] of [
    ['corregir', 'gerente-retiros-corregir'],
    ['devolver', 'gerente-retiros-devolver'],
  ]) {
    await tarjeta.getByTestId(`retiro-${accion}`).click();
    const forma = tarjeta.getByTestId(`retiro-${accion}-formulario`);
    if (accion === 'devolver')
      await forma
        .locator('input')
        .first()
        .fill(en ? 'The ID number has one digit too many' : 'La cédula tiene un número de más');
    // Con un dato cambiado, como cuando se corrige de verdad: «Guardar los datos» queda habilitado.
    else
      await forma
        .locator('input')
        .first()
        .fill(en ? 'Example Bank' : 'V-12345670');
    await forma.locator('input').last().fill('0000');
    await forma.locator('input').last().blur();
    await forma.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await foto(p2, nombre);
    await forma.getByRole('button', { name: en ? 'Back' : 'Volver', exact: true }).click();
  }
  await tarjeta.getByTestId('agente-retiro-subir').setInputFiles({
    name: 'pago.png',
    mimeType: 'image/png',
    buffer: Buffer.from(CAPTURA_EJEMPLO, 'base64'),
  });
  await p2.waitForTimeout(600);
  // C-CAJA-GERENTE: el monto que dice la captura (obligatorio).
  await tarjeta.getByTestId('agente-retiro-monto').fill(en ? '15.00' : '7.500,00');
  await tarjeta.locator('input[inputmode="numeric"]').fill('00123456');
  // Sin el borde del foco: en una guía se leería como un error.
  await tarjeta.locator('input[inputmode="numeric"]').blur();
  await tarjeta.getByTestId('agente-retiro-pagar').scrollIntoViewIfNeeded();
  await foto(p2, 'gerente-retiros-con-captura');
  await tarjeta.getByTestId('agente-retiro-pagar').click();
  await p2.getByText(en ? /was notified/ : /le llegó el aviso/).waitFor();
  await p2.evaluate(() => window.scrollTo(0, 0));
  await foto(p2, 'gerente-retiros-pagado');
  await ctx2.close();
}
await navegador.close();
