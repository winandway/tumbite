import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rutaSuperadmin } from './rutaSuperadmin';
import type { Page } from '@playwright/test';
import { devices, expect, test } from './fixtures';
import { sqlLocal } from './sqlLocal';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo';

/**
 * C-AGENTE-DIVOOX (18 nov 2026): el Agente Divoox en las pantallas de verdad, de punta a punta.
 * El equipo enciende la ciudad, crea al agente y le anota el fondo; el agente crea su contraseña y
 * entra en dos pasos; el conductor pide su código en Ganancias; el agente lo paga (deslizando) y
 * después le vende saldo; el equipo ve la conciliación. Español: ciudad que paga en bolívares con
 * la tasa fijada. Inglés: ciudad que paga en dólares enteros.
 * Paquete E (30 nov 2026): el agente crea su PIN al entrar y lo escribe al pagar, al vender y al
 * cerrar el día; en Venezuela elige si le pagaron en efectivo o por pago móvil; ve «Mi caja»; el
 * conductor ve «Agentes cerca de ti»; el equipo ve la bandeja y la caja del agente.
 * C-DOCS-SIN-DATOS-REALES: las capturas van a Docs, así que la ciudad, el agente y el conductor son
 * de ejemplo y no se nombra ningún lugar. Con CAPTURAS=1 guarda las capturas
 * (docs/capturas/agente-divoox/; las del superadmin son internas y no van a Docs públicos).
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
test.skip(STAGING, 'solo en esta computadora');
const CAPTURAS = process.env.CAPTURAS === '1';
const CARPETA = join(RAIZ, 'docs', 'capturas', 'agente-divoox');
if (CAPTURAS) mkdirSync(CARPETA, { recursive: true });
const sql = sqlLocal;

const CASOS = {
  es: {
    zona: { id: 'VE-EJEMPLO', nombre: 'Ciudad Ejemplo', pais: 'VE', tz: 'America/Caracas' },
    pagaEn: 'VES',
    agente: 'María Ejemplo',
    direccion: 'Calle Principal 123, local 4',
    horario: 'Lunes a sábado, de 8 a 5',
    conductor: 'Carlos Ejemplo',
    telefono: '+584145550101',
    escrito: '0414-5550101',
    ganancias: 4_250,
    cobro: '25.50',
    entrega: 'Bs. 23.403,39',
    venta: '10',
    cobra: 'Bs. 9.177,80',
    ganTab: 'Billetera',
  },
  en: {
    zona: { id: 'US-SAMPLE', nombre: 'Sample City', pais: 'US', tz: 'America/New_York' },
    pagaEn: 'USD',
    agente: 'Mary Sample',
    direccion: '123 Main Street, Suite 4',
    horario: 'Monday to Saturday, 8 to 5',
    conductor: 'Alex Sample',
    telefono: '+12485550101',
    escrito: '(248) 555-0101',
    ganancias: 4_250,
    cobro: '25',
    entrega: '$25.00',
    venta: '10',
    cobra: '$10.00',
    ganTab: 'Wallet',
  },
} as const;

for (const idioma of ['es', 'en'] as const) {
  test(`Agente Divoox de punta a punta (${idioma})`, async ({ browser, request }) => {
    test.setTimeout(300_000);
    const C = CASOS[idioma];
    const id = `${Date.now().toString(36)}${idioma}`;
    // Los últimos cuatro números del teléfono cambian en cada corrida (el teléfono es único).
    const sufijo = String(Date.now()).slice(-4);
    const foto = async (donde: Page | ReturnType<Page['getByTestId']>, nombre: string) => {
      if (CAPTURAS) await donde.screenshot({ path: join(CARPETA, `${nombre}-${idioma}.png`) });
    };
    let ip = 0;
    const registrar = async (rol: string, nombre: string, telefono: string) => {
      const r = await request.post('/datos/cuentas/registro', {
        headers: { 'cf-connecting-ip': `10.97.${Math.floor(Math.random() * 250)}.${++ip}` },
        data: {
          nombre,
          correo: `agente.${rol}.${ip}.${id}@recorrido.test`,
          clave: DATOS!.clave,
          rol: rol === 'admin' ? 'cliente' : rol,
          telefono,
          idioma,
        },
      });
      expect(r.ok(), await r.text()).toBe(true);
      return (await r.json()) as { token: string; usuario: { id: string; correo: string } };
    };
    const h = (t: string) => ({ authorization: `Bearer ${t}` });
    const z = C.zona;
    sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, idioma)
         VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.tz}', 10, -70, 15, 1, '${idioma}')`);
    sql(`UPDATE zonas SET activa = 1 WHERE id = '${z.id}'`);
    // C-TASA-CORDURA: la tasa de ejemplo entra como la de verdad (una oficial del día); el recorrido
    // ya no cambia el modo de la tasa.
    if (C.pagaEn === 'VES') sql(SQL_TASA_EJEMPLO);
    // Cada corrida deja la ciudad apagada, sin vendedores viejos con sesión y sin Gerente de Zona.
    sql(
      `UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'recorrido' WHERE zona_id = '${z.id}' AND fin_en IS NULL`,
    );
    sql(`DELETE FROM agentes_ciudad WHERE zona_id = '${z.id}'`);
    sql(
      `UPDATE agentes SET estado = 'suspendido', nombre = 'Agente anterior ' || substr(id, 1, 6) WHERE zona_id = '${z.id}' AND nombre NOT LIKE 'Agente anterior%'`,
    );
    const admin = await registrar(
      'admin',
      idioma === 'es' ? 'Soporte Divoox' : 'Divoox Support',
      idioma === 'es' ? `+58414555${sufijo}` : `+1248555${sufijo}`,
    );
    sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
    const conductor = await registrar(
      'repartidor',
      C.conductor,
      `${C.telefono.slice(0, -4)}${sufijo}`,
    );
    const telefonoEscrito = `${C.escrito.slice(0, -4)}${sufijo}`;
    const tel = sql(`SELECT telefono FROM usuarios WHERE id = '${conductor.usuario.id}'`)[0]
      ?.telefono as string;
    sql(
      `INSERT OR IGNORE INTO repartidores (usuario_id, conectado, zona_id) VALUES ('${conductor.usuario.id}', 0, '${z.id}')`,
    );
    sql(`UPDATE repartidores SET zona_id = '${z.id}' WHERE usuario_id = '${conductor.usuario.id}'`);
    sql(
      `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES ('mov-${id}', '${conductor.usuario.id}', ${C.ganancias}, 'regalo', 'recorrido:${id}')`,
    );

    // ── El equipo: Dinero → Agentes. Enciende la ciudad y crea al agente. ──
    const ruta = await rutaSuperadmin(request, h(admin.token));
    const panel = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await panel.addCookies([
      { name: 'tumbite_sesion', value: admin.token, domain: 'localhost', path: '/' },
    ]);
    await panel.addInitScript((idi) => localStorage.setItem('tumbite.idioma', idi), idioma);
    const sp = await panel.newPage();
    await sp.goto(`/panel${ruta ? `/${ruta}` : ''}/agents`);
    await expect(sp.getByTestId('super-agentes')).toBeVisible({ timeout: 30_000 });
    const filaCiudad = sp.getByTestId('agentes-ciudades').locator('tr', { hasText: z.nombre });
    await filaCiudad.getByRole('button').click();
    const formCiudad = sp.getByTestId('agentes-ciudad-form');
    await formCiudad.getByRole('checkbox').check();
    // C-EFECTIVO-EN: la ciudad dice en qué moneda paga y, aparte, en cuál se entrega el efectivo.
    await formCiudad.getByTestId('agentes-ciudad-efectivo-en').selectOption(C.pagaEn);
    await formCiudad.getByTestId('agentes-ciudad-paga-en').selectOption(C.pagaEn);
    await foto(formCiudad, 'super-ciudad');
    await formCiudad.locator('button[type="submit"]').click();
    await expect(filaCiudad).toContainText(idioma === 'es' ? 'Encendido' : 'On');
    // C-UN-GERENTE-VENDE: vende saldo el Gerente de Zona de la ciudad, desde SU cuenta. Primero se le
    // nombra Gerente de Zona (su pantalla propia) y aquí se le nombra para vender saldo.
    const celularAgente =
      idioma === 'es'
        ? `+58414555${String(Date.now()).slice(-4)}`
        : `+1248555${String(Date.now()).slice(-4)}`;
    const gerente = await registrar('cliente', C.agente, celularAgente);
    const nombrado = await request.post('/datos/admin/gerentes-zona', {
      headers: h(admin.token),
      data: { usuarioId: gerente.usuario.id, zonaId: z.id },
    });
    expect(nombrado.ok(), await nombrado.text()).toBe(true);
    const nombrar = sp.getByTestId('agente-nombrar');
    await nombrar.locator('input').first().fill(gerente.usuario.correo);
    await nombrar.locator('button[type="submit"]').click();
    await nombrar
      .getByTestId('agente-nombrar-cuentas')
      .getByRole('button', { name: idioma === 'es' ? 'Elegir' : 'Choose' })
      .click();
    await nombrar.locator('select').selectOption(z.id);
    const camposNombrar = nombrar.locator('.formulario input');
    await camposNombrar.nth(0).fill(C.direccion);
    await camposNombrar.nth(1).fill(C.horario);
    await foto(nombrar, 'super-nombrar');
    await nombrar
      .getByRole('button', { name: idioma === 'es' ? 'Nombrar' : 'Name', exact: true })
      .click();
    // La bienvenida con el enlace del panel: enviada por WhatsApp o, si no sale sola, para mandarla a
    // mano con «Copiar mensaje para WhatsApp».
    const bienvenida = sp.getByTestId('agente-bienvenida');
    await expect(bienvenida).toBeVisible({ timeout: 30_000 });
    await expect(sp.getByTestId('agente-bienvenida-mensaje')).toContainText(
      idioma === 'es' ? 'divoox.com/es/gerente' : 'divoox.com/manager',
    );
    await expect(sp.getByTestId('agente-bienvenida-copiar')).toBeVisible();
    await foto(bienvenida, 'super-bienvenida');
    const sobra = await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    // C-CARGAR-SALDO-GERENTE: «Cargar saldo», el botón rojo de su fila, abre el formulario con «Le
    // transferí fondo» ya elegido. Le carga 200 dólares: en Venezuela pagados en bolívares (la
    // conversión con la tasa del día a la vista); en Estados Unidos, en dólares.
    await sp
      .getByTestId('agentes-tabla')
      .locator('tr', { hasText: C.agente })
      .getByRole('button', { name: idioma === 'es' ? 'Cargar saldo' : 'Load balance' })
      .click();
    const libro = sp.getByTestId('agente-libro');
    // C-GERENTE-DOS-CAJAS: donde se paga en bolívares, los dólares se ven en «Saldo para vender (USD)».
    const TARJETA_FONDO = C.pagaEn === 'VES' ? 'agente-saldo-vender' : 'agente-fondo';
    await expect(libro.locator('select').first()).toHaveValue('fondo');
    // C-SALDO-VENDER-SIN-CAPTURA: el saldo para vender es digital; su carga es una recarga directa
    // en dólares, con monto y nota, sin comprobante ni captura.
    if (idioma === 'es') await libro.getByTestId('agente-libro-caja').selectOption('vender');
    await expect(libro.getByTestId('agente-libro-recarga')).toBeVisible();
    await expect(libro.getByTestId('agente-libro-captura')).toHaveCount(0);
    await libro.getByTestId('agente-libro-monto').fill('200');
    await libro
      .getByLabel(idioma === 'es' ? 'Nota (opcional)' : 'Note (optional)')
      .fill(idioma === 'es' ? 'Recarga de la semana' : 'Weekly top-up');
    await foto(libro, 'super-cargar-saldo');
    await libro.locator('button[type="submit"]').click();
    await expect(sp.getByTestId('agente-libro-confirmar')).toBeVisible();
    await foto(libro, 'super-fondo');
    await libro.locator('button.exito').click();
    await expect(sp.getByTestId('agente-conciliacion')).toContainText('$200.00');
    // C-GERENTE-DOS-CAJAS: en Venezuela, además, 47.500 bolívares TAL CUAL al fondo para pagar
    // conductores (la caja y la moneda que vienen elegidas), sin convertir.
    if (C.pagaEn === 'VES') {
      await expect(libro.getByTestId('agente-libro-caja')).toHaveValue('pagar');
      await expect(libro.getByTestId('agente-libro-moneda')).toHaveValue('VES');
      await libro.getByTestId('agente-libro-bolivares').fill('47500');
      await expect(libro.getByTestId('agente-libro-conversion')).toHaveCount(0);
      await libro.getByLabel('Referencia del pago móvil o de la transferencia').fill('000038905');
      await libro
        .getByTestId('agente-libro-captura')
        .setInputFiles(join(RAIZ, 'e2e', 'recorrido', 'fotos', `comprobante-pago-${idioma}.jpg`));
      await foto(libro, 'super-cargar-fondo-bs');
      await libro.locator('button[type="submit"]').click();
      await expect(sp.getByTestId('agente-libro-confirmar')).toContainText(
        'Para pagar conductores',
      );
      await libro.locator('button.exito').click();
      await expect(sp.getByTestId('caja-gerente-fondo-bs')).toContainText('47.500,00', {
        timeout: 30_000,
      });
    }
    // C-PROMO-GERENTE: el equipo le carga 50 dólares de saldo promocional, aparte del fondo.
    const promoAdmin = sp.getByTestId('agente-promo-admin');
    await promoAdmin.locator('input[type="number"]').fill('50');
    await promoAdmin
      .locator('input:not([type="number"])')
      .fill(idioma === 'es' ? 'Campaña de videos de diciembre' : 'December video campaign');
    await promoAdmin.locator('button[type="submit"]').click();
    await expect(sp.getByTestId('agente-promo-confirmar-admin')).toBeVisible();
    await promoAdmin.locator('button.exito').click();
    await expect(sp.getByTestId('agente-promo-queda')).toHaveText('$50.00', { timeout: 30_000 });

    // ── El agente: entra SOLO con su celular (C-AGENTE-SOLO-CELULAR), desde un celular de 375 px. ──
    // 375 px de ancho (el celular más chico común); el deslizador se mueve con el ratón.
    // C-GUIA-GERENTE: con CAPTURAS=1, a doble densidad (750 px de ancho), como el resto de Docs.
    const ctxAgente = await browser.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: CAPTURAS ? 2 : 1,
    });
    const pa = await ctxAgente.newPage();
    await pa.goto(idioma === 'es' ? '/es/gerente' : '/manager');
    const entrar = pa.getByTestId('agente-entrar');
    await expect(entrar).toBeVisible({ timeout: 30_000 });
    // Nada de correo ni contraseña en la entrada.
    await expect(entrar.locator('input[type="email"], input[type="password"]')).toHaveCount(0);
    await entrar.locator('input[type="tel"]').fill(celularAgente);
    // La tarjeta de entrada no toca los bordes del celular (16 px a cada lado).
    const cajaEntrar = (await entrar.boundingBox())!;
    expect(cajaEntrar.x).toBeGreaterThanOrEqual(15);
    expect(375 - (cajaEntrar.x + cajaEntrar.width)).toBeGreaterThanOrEqual(15);
    expect(
      await pa.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await foto(pa, 'agente-entrar');
    const [respuesta] = await Promise.all([
      pa.waitForResponse((r) => r.url().endsWith('/datos/agent/login/phone')),
      pa.getByTestId('agente-entrar-enviar').click(),
    ]);
    const { codigoPrueba, canal, pidePin } = (await respuesta.json()) as {
      codigoPrueba: string;
      canal: string;
      pidePin: boolean;
    };
    // C-AGENTE-CODIGO-WHATSAPP: la respuesta y la pantalla dicen por dónde llegó el código.
    expect(canal).toBe('whatsapp');
    expect(pidePin).toBe(false);
    await expect(pa.getByTestId('agente-codigo-canal')).toHaveAttribute('data-canal', canal);
    // C-AGENTE-INSTALABLE: el panel enlaza su manifiesto y el manifiesto se sirve.
    const enlaceManifiesto =
      idioma === 'es' ? '/es/gerente/manifest.json' : '/manager/manifest.json';
    await expect(pa.locator('link[rel="manifest"]')).toHaveAttribute('href', enlaceManifiesto);
    const manifiesto = await pa.request.get(enlaceManifiesto);
    expect(manifiesto.ok()).toBe(true);
    expect(((await manifiesto.json()) as { start_url: string }).start_url).toBe(
      idioma === 'es' ? '/es/gerente' : '/manager',
    );
    // C-UN-SOLO-NOMBRE: la dirección de antes lleva a la nueva con un 301.
    const vieja = await pa.request.get(idioma === 'es' ? '/es/agent' : '/agent', {
      maxRedirects: 0,
    });
    expect(vieja.status()).toBe(301);
    expect(vieja.headers()['location']).toBe(idioma === 'es' ? '/es/gerente' : '/manager');
    // Nada visible dice «Agente».
    await expect(pa.locator('body')).not.toContainText(/\bAgent(e|es|s)?\b/);
    const segundo = pa.getByTestId('agente-codigo');
    await segundo.locator('input').first().fill(codigoPrueba);
    await foto(pa, 'agente-segundo-paso');
    await segundo.locator('button[type="submit"]').click();
    // C-AGENTE-PIN: la primera vez crea su PIN de 4 números antes de poder mover dinero.
    const PIN = '7391';
    await expect(pa.getByTestId('agente-crear-pin')).toBeVisible({ timeout: 30_000 });
    await pa.getByTestId('agente-pin-nuevo').fill(PIN);
    await pa.getByTestId('agente-pin-repite').fill(PIN);
    await foto(pa, 'agente-pin');
    await pa.getByTestId('agente-pin-guardar').click();
    await expect(pa.getByTestId(TARJETA_FONDO)).toContainText('$200.00', { timeout: 30_000 });
    // La dirección del selector de idioma queda en su idioma y el panel no se desborda.
    expect(new URL(pa.url()).pathname).toBe(idioma === 'es' ? '/es/gerente' : '/manager');
    await foto(pa, 'agente-inicio');

    // ── El conductor: Ganancias → «Cobrar en efectivo». ──
    const ctxRep = await browser.newContext({ ...devices['Pixel 7'], baseURL: DATOS!.url });
    await ctxRep.addInitScript(
      ([pase, idi, cuentaId]) => {
        localStorage.setItem('tumbite.idioma', idi);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${cuentaId}`, '1');
      },
      [conductor.token, idioma, conductor.usuario.id] as const,
    );
    const pr = await ctxRep.newPage();
    // C-GERENTE-VE-CON-PERMISO: con su ciudad, el conductor ya es del equipo de su Gerente y la app le
    // pregunta si comparte su ubicación; la hoja puede salir en cualquier momento: «Ahora no».
    await pr.addLocatorHandler(pr.getByTestId('permiso-ubicacion-ahora-no'), (b) => b.click());
    const abrirBilletera = async () => {
      await expect(pr.getByTestId('inicio-cuenta-cargada')).toBeAttached({ timeout: 30000 });
      await pr.getByTestId('pestana-ganancias').click();
      await expect(pr.getByTestId('cabecera-titulo')).toHaveText(C.ganTab);
    };
    await pr.goto('/driver');
    await abrirBilletera();
    await expect(pr.getByTestId('cobrar-efectivo')).toBeVisible({ timeout: 30_000 });
    if (z.pais === 'US') {
      await expect(pr.getByTestId('bolsillo-viajes')).toHaveCount(0);
      await expect(pr.getByText(/Stripe Connect/).first()).toBeVisible();
    } else {
      await expect(pr.getByTestId('bolsillo-viajes')).toBeVisible();
    }
    if (z.pais === 'VE') {
      const rutaPrepago = '**/datos/repartidor/saldo-prepago?actividad=1';
      // Sostener el corte mientras se comprueba el aviso. La recuperación automática
      // se prueba por separado en billeteraEmulador y puede retirar el aviso por sí sola.
      await pr.route(rutaPrepago, (route) =>
        route.fulfill({ status: 503, json: { error: 'offline' } }),
      );
      await pr.getByTestId('bolsillo-viajes').click();
      await expect(pr.getByTestId('fondos-reintentar')).toBeVisible({ timeout: 8000 });
      await expect(pr.getByTestId('comprar-saldo')).toBeVisible();
      const reintentar = pr.getByTestId('fondos-reintentar').getByRole('button');
      await expect(reintentar).toBeVisible();
      await pr.unroute(rutaPrepago);
      const actualizado = pr.waitForResponse(
        (r) => r.url().endsWith('/datos/repartidor/saldo-prepago?actividad=1') && r.ok(),
        { timeout: 10000 },
      );
      await reintentar.click({ timeout: 5000 });
      await actualizado;
      await expect(pr.getByTestId('fondos-reintentar')).toHaveCount(0);
      await pr.getByTestId('bolsillo-ganancias').click();
    }
    const ojo = pr.getByRole('button', { name: /^(Hide amounts|Ocultar importes)$/ });
    await ojo.click();
    await expect(pr.getByTestId('cobrar-efectivo')).toBeVisible();
    if (z.pais === 'VE') {
      await expect(pr.getByTestId('retiro-pm-abrir')).toBeVisible();
      await expect(pr.getByTestId('pasar-saldo-abrir')).toBeVisible();
    } else await expect(pr.getByTestId('banco-stripe')).toBeVisible();
    await pr.getByRole('button', { name: /^(Show amounts|Mostrar importes)$/ }).click();
    await expect(pr.getByTestId('cobrar-efectivo')).toBeVisible();
    if (process.env.CAPTURAS_BILLETERA) {
      const aviso = pr.getByText(/^(Ahora no|Not now)$/).first();
      if (await aviso.isVisible()) await aviso.click();
      await pr.setViewportSize({ width: 375, height: 812 });
      await pr.screenshot({
        path: process.env.CAPTURAS_BILLETERA + '/' + z.pais + '.png',
        scale: 'css',
      });
    }
    if (process.env.CAPTURAS_BILLETERA) {
      const extra = await ctxRep.newPage();
      const otro = idioma === 'es' ? 'en' : 'es';
      await extra.addInitScript((idi) => localStorage.setItem('tumbite.idioma', idi), otro);
      await extra.setViewportSize({ width: 375, height: 812 });
      await extra.addLocatorHandler(extra.getByTestId('permiso-ubicacion-ahora-no'), (b) =>
        b.click(),
      );
      await extra.goto('/driver');
      await extra.getByTestId('pestana-ganancias').click();
      await expect(extra.getByTestId('cobrar-efectivo')).toBeVisible();
      const aviso = extra.getByText(/^(Ahora no|Not now)$/).first();
      if (await aviso.isVisible()) await aviso.click();
      await extra.screenshot({
        path: process.env.CAPTURAS_BILLETERA + '/' + z.pais + '-otro.png',
        scale: 'css',
      });
      if (z.pais === 'VE') {
        await extra.getByTestId('bolsillo-viajes').click();
        await expect(extra.getByTestId('comprar-saldo')).toBeVisible();
        await extra.waitForLoadState('networkidle');
        await extra.screenshot({
          path: process.env.CAPTURAS_BILLETERA + '/saldo-otro.png',
          scale: 'css',
        });
      }
      await extra.close();
    }
    if (z.pais === 'VE') {
      await pr.route(
        '**/datos/repartidor/retiro-pago-movil',
        (route) => route.fulfill({ status: 503, json: { error: 'offline' } }),
        { times: 1 },
      );
      await pr.getByTestId('bolsillo-viajes').click();
      await pr.getByTestId('bolsillo-ganancias').click();
      await expect(pr.getByText('No pudimos cargar las opciones de retiro.')).toBeVisible();
      await expect(pr.getByText('Consultar estado', { exact: true })).toHaveCount(0);
      await expect(pr.getByTestId('pasar-saldo-abrir')).toBeVisible();
      await pr.getByTestId('retiro-pm-reintentar').click();
      await expect(pr.getByTestId('retiro-pago-movil')).toBeVisible();
    }
    const tarjeta = pr.getByTestId('cobrar-efectivo');
    await expect(tarjeta).toBeVisible({ timeout: 30_000 });
    await expect(tarjeta).toContainText(
      idioma === 'es' ? 'Máximo en efectivo ahora' : 'Current cash limit',
    );
    await tarjeta.scrollIntoViewIfNeeded();
    await foto(tarjeta, 'conductor-cobrar');
    await pr.getByTestId('cobro-abrir').click();
    await tarjeta.locator('input').fill(C.cobro);
    await foto(tarjeta, 'conductor-monto');
    await tarjeta.getByText(idioma === 'es' ? 'Pedir mi código' : 'Get my code').click();
    await expect(pr.getByTestId('cobro-vivo')).toBeVisible({ timeout: 30_000 });
    if (C.pagaEn === 'VES') await expect(pr.getByTestId('cobro-en-mano-bs')).toHaveText(C.entrega);
    // El monto va grande, en dólares, con los bolívares debajo (pieza única de Driver).
    await expect(pr.getByTestId('cobro-en-mano-usd')).toBeVisible();
    await expect(pr.getByTestId('cobro-agentes')).toContainText(C.agente);
    // C-DOCS-SIN-DATOS-REALES: en la captura se ve un código de ejemplo que el servidor nunca
    // genera (empieza por cero); el de verdad se usa abajo para pagar.
    if (CAPTURAS) {
      await pr.route('**/datos/repartidor/cobro-efectivo', async (ruta) => {
        if (ruta.request().method() !== 'GET') return ruta.continue();
        const r = await ruta.fetch();
        const d = (await r.json()) as { vivo: { codigo: string } | null };
        if (d.vivo) d.vivo.codigo = '012345';
        await ruta.fulfill({ response: r, json: d });
      });
      await pr.reload();
      await abrirBilletera();
      await expect(pr.getByTestId('cobrar-efectivo')).toBeVisible({ timeout: 30_000 });
      await expect(pr.getByTestId('cobro-vivo')).toBeVisible({ timeout: 30_000 });
      await pr.getByTestId('cobrar-efectivo').scrollIntoViewIfNeeded();
      await foto(pr.getByTestId('cobrar-efectivo'), 'conductor-codigo');
      await pr.unroute('**/datos/repartidor/cobro-efectivo');
    }
    const estado = (await (
      await request.get('/datos/repartidor/cobro-efectivo', { headers: h(conductor.token) })
    ).json()) as { vivo: { codigo: string; monto: number } };
    expect(estado.vivo.codigo).toMatch(/^[1-9]\d{5}$/);

    // ── El agente paga: código, ficha, «Ya le entregué el efectivo» y deslizar. ──
    await pa.getByTestId('agente-ir-pagar').click();
    const pagar = pa.getByTestId('agente-pagar');
    await pagar.locator('input.agente-codigo').fill('012345');
    await foto(pa, 'agente-pagar-codigo');
    await pagar.locator('input.agente-codigo').fill(estado.vivo.codigo);
    await pagar.locator('button[type="submit"]').click();
    await expect(pa.getByTestId('agente-cobro')).toContainText(C.conductor);
    await expect(pa.getByTestId('agente-entrega')).toHaveText(C.entrega);
    await foto(pa, 'agente-pagar-ficha');
    await pa.getByTestId('agente-ya-entregue').click();
    await expect(pa.getByTestId('agente-confirmar')).toBeVisible();
    await pa.getByTestId('agente-pin-pago').fill(PIN);
    await foto(pa, 'agente-pagar-deslizar');
    // Deslizar de verdad, con el ratón, hasta el final.
    const boton = pa.getByTestId('agente-deslizar');
    // A 375 px el deslizador queda debajo de lo visible: se lleva a la vista antes de arrastrar.
    await boton.scrollIntoViewIfNeeded();
    const caja = (await boton.boundingBox())!;
    const pista = (await boton.locator('..').boundingBox())!;
    await pa.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await pa.mouse.down();
    await pa.mouse.move(pista.x + pista.width - 10, caja.y + caja.height / 2, { steps: 12 });
    await pa.mouse.up();
    const recibo = pa.getByTestId('agente-recibo');
    await expect(recibo).toBeVisible({ timeout: 30_000 });
    await expect(recibo).toContainText(C.conductor);
    await foto(pa, 'agente-pagar-recibo');
    await recibo.getByRole('button').first().click();
    const pagado = Math.round(Number(C.cobro) * 100);
    if (C.pagaEn === 'VES') {
      // C-SALDO-PREPAGO-GERENTE: en bolívares el pago sale del fondo para pagar (47.500 − 23.403,39) y
      // su saldo para vender en dólares queda intacto.
      await expect(pa.getByTestId('agente-fondo-bs')).toContainText('24.096,61');
      await expect(pa.getByTestId(TARJETA_FONDO)).toContainText('$200.00');
    } else {
      await expect(pa.getByTestId(TARJETA_FONDO)).toContainText(
        `$${((20_000 - pagado) / 100).toFixed(2)}`,
      );
    }

    // ── El agente vende saldo: busca por teléfono, cobra y acredita. ──
    await pa.getByTestId('agente-ir-vender').click();
    const vender = pa.getByTestId('agente-vender');
    await vender.locator('input[type="tel"]').fill(telefonoEscrito);
    await foto(pa, 'agente-vender-buscar');
    await vender.locator('button[type="submit"]').click();
    await expect(pa.getByTestId('agente-venta')).toContainText(C.conductor);
    await pa.getByTestId('agente-venta').locator('input').fill(C.venta);
    await expect(pa.getByTestId('agente-cobra')).toHaveText(C.cobra);
    await foto(pa, 'agente-vender-monto');
    await pa.getByTestId('agente-venta').locator('button[type="submit"]').click();
    // C-AGENTE-CAJA: en Venezuela dice cómo le pagaron (aquí, por pago móvil).
    if (C.pagaEn === 'VES') await pa.getByTestId('agente-medio').locator('input').nth(1).check();
    else await expect(pa.getByTestId('agente-medio')).toHaveCount(0);
    await pa.getByTestId('agente-pin-venta').fill(PIN);
    await foto(pa, 'agente-vender-confirmar');
    await pa.getByTestId('agente-ya-cobre').click();
    await expect(recibo).toBeVisible({ timeout: 30_000 });
    await foto(pa, 'agente-vender-recibo');
    await foto(recibo, 'agente-vender-recibo-tarjeta');
    await recibo.getByRole('button').first().click();
    await pa.getByRole('button', { name: idioma === 'es' ? 'Historial' : 'History' }).click();
    await expect(pa.getByTestId('agente-historial').locator('tbody tr')).toHaveCount(3);
    // C-AGENTE-DESHACER: la venta recién hecha se puede anular (aquí solo se mira).
    await expect(pa.getByTestId('agente-anular')).toHaveCount(1);
    await foto(pa, 'agente-historial');
    await pa.getByTestId('agente-anular').click();
    await expect(pa.getByTestId('agente-anular-confirmar')).toBeVisible();
    await foto(pa, 'agente-anular');
    await pa
      .getByTestId('agente-anular-confirmar')
      .getByRole('button', { name: idioma === 'es' ? 'Volver' : 'Back' })
      .click();
    // C-AGENTE-CAJA y C-AGENTE-CIERRE: «Mi caja» y el cierre del día con el PIN.
    await pa.getByRole('button', { name: idioma === 'es' ? 'Mi caja' : 'My register' }).click();
    await expect(pa.getByTestId('agente-caja-hoy')).toContainText('$10.00', { timeout: 30_000 });
    // C-AGENTE-COMISION-10: el 10 % de lo vendido ($10.00 → $1.00), de fábrica.
    await expect(pa.getByTestId('agente-caja-comision')).toContainText('$1.00');
    await expect(pa.getByTestId('agente-caja-comision')).toContainText('10 %');
    await foto(pa, 'agente-caja');
    // C-GUIA-GERENTE: la comisión de la semana y lo que queda por liquidar a Divoox, a la vista.
    if (CAPTURAS) {
      await pa.getByTestId('agente-caja-liquidar').scrollIntoViewIfNeeded();
      await pa.evaluate(() => window.scrollBy(0, 160));
      await foto(pa, 'agente-caja-liquidar');
    }
    // ── C-PROMO-GERENTE: el Gerente da 5 dólares de saldo promocional al conductor, con su motivo. ──
    await pa
      .locator('.agente-pestanas')
      .getByRole('button', { name: idioma === 'es' ? 'Inicio' : 'Home' })
      .click();
    await expect(pa.getByTestId('agente-promo-disponible')).toHaveText('$50.00', {
      timeout: 30_000,
    });
    await pa.getByTestId('agente-promo').scrollIntoViewIfNeeded();
    await foto(pa, 'agente-promo-tarjeta');
    await pa.getByTestId('agente-ir-promo').click();
    const darPromo = pa.getByTestId('agente-promo-dar');
    await darPromo.locator('input[type="tel"]').fill(telefonoEscrito);
    await foto(pa, 'agente-promo-buscar');
    await pa.getByTestId('agente-promo-buscar').click();
    const fichaPromo = pa.getByTestId('agente-promo-ficha');
    await expect(fichaPromo).toContainText(C.conductor, { timeout: 30_000 });
    await fichaPromo.locator('input').first().fill('5');
    await pa.getByTestId('agente-promo-ejemplos').getByRole('button').first().click();
    await foto(pa, 'agente-promo-monto');
    await pa.getByTestId('agente-promo-revisar').click();
    await pa.getByTestId('agente-pin-promo').fill(PIN);
    await foto(pa, 'agente-promo-confirmar');
    await pa.getByTestId('agente-promo-dar-boton').click();
    await expect(pa.getByTestId('agente-promo-listo')).toContainText('$5.00', { timeout: 30_000 });
    await foto(pa, 'agente-promo-listo');
    // No cuenta para la caja ni para la comisión: «Mi caja» sigue en lo vendido.
    await pa
      .locator('.agente-pestanas')
      .getByRole('button', { name: idioma === 'es' ? 'Mi caja' : 'My register' })
      .click();
    await expect(pa.getByTestId('agente-caja-hoy')).toContainText('$10.00', { timeout: 30_000 });
    await pa.getByTestId('agente-cerrar-dia').click();
    await pa.getByTestId('agente-pin-cierre').fill(PIN);
    await foto(pa, 'agente-cierre');
    await pa.getByTestId('agente-cerrar-dia-confirmar').click();
    await expect(pa.getByTestId('agente-cierre')).toContainText(
      idioma === 'es' ? 'Día cerrado' : 'Day closed',
      { timeout: 30_000 },
    );
    await expect(pa.getByTestId('agente-cierres')).toContainText('$10.00');
    await pa.getByRole('button', { name: idioma === 'es' ? 'Ayuda' : 'Help' }).click();
    await expect(pa.getByTestId('agente-ayuda')).toBeVisible();
    // El panel cabe en un teléfono sin desbordarse.
    // Gerencia: el agente trabaja desde el celular; se mide al ancho más chico común (375 px).
    await pa.setViewportSize({ width: 375, height: 800 });
    await pa.getByRole('button', { name: idioma === 'es' ? 'Inicio' : 'Home' }).click();
    const sobraAgente = await pa.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(sobraAgente).toBeLessThanOrEqual(0);
    await foto(pa, 'agente-inicio-celular');
    // Cada pestaña cabe en el celular de 375 px (Mi caja, Historial, Ayuda).
    for (const [nombre, foto375, marca] of [
      [idioma === 'es' ? 'Mi caja' : 'My register', 'agente-caja-375', 'agente-caja-comision'],
      [idioma === 'es' ? 'Historial' : 'History', 'agente-historial-375', 'agente-historial'],
      [idioma === 'es' ? 'Ayuda' : 'Help', 'agente-ayuda-375', 'agente-ayuda'],
    ] as const) {
      await pa.locator('.agente-pestanas').getByRole('button', { name: nombre }).click();
      // Se mide y se fotografía con la pestaña ya cargada (no el «…» de mientras carga).
      await expect(pa.getByTestId(marca)).toBeVisible({ timeout: 30_000 });
      const sobra375 = await pa.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(sobra375, `${nombre} se desborda a 375 px`).toBeLessThanOrEqual(0);
      await foto(pa, foto375);
    }
    // C-CAJA-GERENTE: en «Retiros» el Gerente ve el dinero de Divoox que tiene en la mano.
    await pa
      .locator('.agente-pestanas')
      .getByRole('button', { name: idioma === 'es' ? 'Retiros' : 'Payouts' })
      .click();
    // C-GERENTE-DOS-CAJAS: en Venezuela, «Fondo para pagar (Bs.)» con sus movimientos.
    const enMano = pa.getByTestId(
      C.pagaEn === 'VES' ? 'agente-fondo-bs-retiros' : 'agente-en-mano',
    );
    await expect(enMano).toBeVisible({ timeout: 30_000 });
    await expect(enMano).toContainText(
      C.pagaEn === 'VES'
        ? 'Fondo para pagar (Bs.)'
        : idioma === 'es'
          ? 'Dinero de Divoox en tu mano'
          : 'Divoox money on hand',
    );
    if (C.pagaEn === 'VES') {
      // Los 47.500 Bs menos el retiro que ya pagó con su captura, a la tasa del día del pago.
      await expect(enMano).not.toContainText('47.500,00');
      const historialBs = pa.getByTestId('agente-historial-bs');
      await historialBs.locator('summary').click();
      await expect(historialBs).toContainText('Carga de Divoox');
      await expect(historialBs).toContainText('47.500,00');
      await expect(historialBs).toContainText('Pago a');
    }
    await foto(pa, 'agente-en-mano');
    await pa
      .locator('.agente-pestanas')
      .getByRole('button', { name: idioma === 'es' ? 'Inicio' : 'Home' })
      .click();

    // ── El dinero quedó donde debe: ganancias, saldo, fondo y deuda. ──
    const despues = (await (
      await request.get('/datos/repartidor/cobro-efectivo', { headers: h(conductor.token) })
    ).json()) as {
      vivo: unknown;
      ganancias: number;
      historial: { estado: string; monto: number }[];
    };
    expect(despues.vivo).toBeNull();
    expect(despues.ganancias).toBe(C.ganancias - pagado);
    expect(despues.historial[0]).toMatchObject({ estado: 'pagado', monto: pagado });
    const saldo = sql(
      `SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = '${conductor.usuario.id}' AND bolsillo = 'prepago'`,
    )[0]?.s;
    // 10 dólares vendidos + 5 de saldo promocional (C-PROMO-GERENTE).
    expect(Number(saldo)).toBe(1_500);
    expect(tel).toBeTruthy();
    // El conductor ve su cobro en el historial de la tarjeta.
    await pr.reload();
    await abrirBilletera();
    await expect(pr.getByTestId('cobrar-efectivo')).toBeVisible({ timeout: 30_000 });
    await expect(pr.getByTestId('cobro-historial')).toBeVisible({ timeout: 30_000 });
    await pr.getByTestId('cobrar-efectivo').scrollIntoViewIfNeeded();
    await foto(pr.getByTestId('cobrar-efectivo'), 'conductor-historial');
    // La recarga con el agente aparece en su saldo para comisiones.
    if (z.pais === 'VE') {
      await pr.getByTestId('bolsillo-viajes').click();
      await expect(pr.getByTestId('comprar-saldo')).toBeVisible();
      if (process.env.CAPTURAS_BILLETERA) await pr.waitForLoadState('networkidle');
      if (process.env.CAPTURAS_BILLETERA)
        await pr.screenshot({ path: process.env.CAPTURAS_BILLETERA + '/saldo.png', scale: 'css' });
      await expect(pr.getByTestId('cargas-saldo')).toContainText(
        idioma === 'es' ? 'Gerente de Zona' : 'Zone Manager',
      );
      await pr.getByTestId('saldo-prepago').scrollIntoViewIfNeeded();
      await foto(pr.getByTestId('saldo-prepago'), 'conductor-saldo');
    } else {
      await expect(pr.getByTestId('bolsillo-viajes')).toHaveCount(0);
      await expect(pr.getByTestId('saldo-prepago')).toHaveCount(0);
      await expect(pr.getByTestId('recarga-pm')).toHaveCount(0);
    }
    // C-AGENTES-CERCA: el agente de su ciudad, con su WhatsApp.
    const cerca = pr.getByTestId('agentes-cerca');
    await expect(cerca).toContainText(C.agente, { timeout: 30_000 });
    await expect(pr.getByTestId('agente-cerca-whatsapp-0')).toBeVisible();
    await cerca.scrollIntoViewIfNeeded();
    await foto(cerca, 'conductor-agentes-cerca');

    // ── El equipo ve la conciliación. ──
    await sp.reload();
    await sp
      .getByTestId('agentes-tabla')
      .locator('tr', { hasText: C.agente })
      .getByRole('button', { name: idioma === 'es' ? 'Abrir' : 'Open' })
      .click();
    const conc = sp.getByTestId('agente-conciliacion');
    if (C.pagaEn === 'VES') {
      // C-SALDO-PREPAGO-GERENTE: el pago salió del fondo en bolívares; su saldo en dólares bajó solo por la
      // venta prepago ($200 − $10), y lo que Divoox le envió sigue siendo $200.
      await expect(conc).toContainText('$190.00');
      await expect(conc).toContainText('$200.00');
    } else {
      await expect(conc).toContainText(`$${((20_000 - pagado) / 100).toFixed(2)}`);
    }
    await expect(conc).toContainText('$10.00');
    await foto(conc, 'super-conciliacion');
    // C-AGENTE-CAJA: la caja del agente para el equipo, con la comisión sin definir.
    const cajaEquipo = sp.getByTestId('agente-caja-equipo');
    await expect(cajaEquipo).toContainText('$1.00');
    await expect(cajaEquipo).not.toContainText(idioma === 'es' ? 'Sin definir' : 'Not set');
    await foto(cajaEquipo, 'super-caja');
    // C-CAJA-GERENTE: la caja del Gerente para el equipo: lo enviado con su captura, lo pagado y lo
    // que debe tener en la mano.
    const cajaGerente = sp.getByTestId('caja-gerente');
    await expect(cajaGerente.getByTestId('caja-gerente-envios')).toContainText('$200.00');
    // C-SALDO-VENDER-SIN-CAPTURA: la recarga del saldo para vender no lleva captura ni la pide.
    await expect(cajaGerente.getByTestId('caja-gerente-envios')).toContainText(
      idioma === 'es' ? 'Recarga directa (saldo digital)' : 'Direct top-up (digital balance)',
    );
    await expect(cajaGerente.getByTestId('caja-gerente-envios')).not.toContainText(
      idioma === 'es' ? 'Falta captura' : 'Missing screenshot',
    );
    await cajaGerente.scrollIntoViewIfNeeded();
    await foto(cajaGerente, 'super-caja-gerente');
    // C-FICHA-GERENTE-LIMPIA: la ficha entera a 1280 y a 375 px (FICHA_DIR=<carpeta privada>).
    if (process.env.FICHA_DIR) {
      for (const ancho of [1280, 375]) {
        await sp.setViewportSize({ width: ancho, height: 900 });
        await sp.addStyleTag({
          content:
            'aside, header, nav, [class*="menu-lateral"], [class*="barra-superior"] { display: none !important; }',
        });
        await sp
          .getByTestId('agente-ficha')
          .screenshot({ path: join(process.env.FICHA_DIR, `ficha-${ancho}-${idioma}.png`) });
      }
      await sp.setViewportSize({ width: 1280, height: 900 });
    }
    // C-GERENTE-OPERACIONES: el historial firmado también lista el saldo promocional que dio
    // (C-PROMO-GERENTE), con quién lo hizo: venta, promocional, pago y fondo.
    const filas = sp.getByTestId('agente-historial').locator('tbody tr');
    await expect(filas).toHaveCount(4);
    await expect(
      filas.filter({ hasText: idioma === 'es' ? 'Saldo promocional' : 'Promotional balance' }),
    ).toHaveCount(1);

    if (z.pais === 'VE') {
      // El mismo conductor y la sesión real del Gerente del recorrido local.
      await pr.reload();
      await pr.getByTestId('saldo-inicio').click({ timeout: 15000 });
      await pr.getByTestId('comprar-saldo').click();
      await expect(pr.getByTestId('recarga-pm-no-disponible')).toContainText('en persona');
      await expect(pr.getByTestId('recarga-pm-soporte')).toBeVisible();
      await expect(pr.getByTestId('recarga-pm-receptor')).toHaveCount(0);
      const rutaPm = '**/datos/repartidor/recargas-pago-movil';
      for (const [motivo, mensaje] of [
        ['sin_responsable', 'quién confirme'],
        ['sin_pago_movil', 'No transfieras'],
        ['sin_saldo', 'No le pagues'],
        ['servicio_apagado', 'todavía no está encendida'],
        ['sin_zona', 'no tiene ciudad'],
      ] as const) {
        await pr.route(
          rutaPm,
          (route) =>
            route.fulfill({ json: { disponible: false, motivo, receptor: null, recargas: [] } }),
          { times: 1 },
        );
        await pr.getByTestId('recarga-pm-revisar').click();
        await expect(pr.getByTestId('recarga-pm-no-disponible')).toContainText(mensaje);
        await expect(pr.getByTestId('recarga-pm-receptor')).toHaveCount(0);
        await expect(pr.getByTestId('recarga-pm-monto')).toHaveCount(0);
      }
      sql(
        `INSERT INTO gerente_contacto (usuario_id,pm_banco,pm_telefono,pm_documento) VALUES ('${gerente.usuario.id}','0102','04140000000','V-00000000') ON CONFLICT(usuario_id) DO UPDATE SET pm_banco='0102',pm_telefono='04140000000',pm_documento='V-00000000'`,
      );
      await pr.getByTestId('recarga-pm-revisar').click();
      await expect(pr.getByTestId('recarga-pm-receptor')).toContainText('04140000000');
      const saldo = async () =>
        (
          await (
            await request.get('/datos/repartidor/saldo-prepago', { headers: h(conductor.token) })
          ).json()
        ).disponible as number;
      const antes = await saldo();
      await pr.getByTestId('recarga-pm-monto').fill('5');
      await pr.getByTestId('recarga-pm-usd').click();
      await pr.getByTestId('recarga-pm-ya-pague').click();
      await pr.getByTestId('recarga-pm-referencia').fill('1234');
      await pr.getByTestId('recarga-pm-enviar').click();
      const avisoBanco = pr.getByText('Elige el banco desde donde pagaste.');
      await expect(avisoBanco).toBeVisible();
      await pr.getByTestId('recarga-pm-banco').click();
      await pr.getByText(/^0105 · Mercantil/).click({ timeout: 5000 });
      await expect(avisoBanco).toHaveCount(0);
      await pr.getByTestId('recarga-pm-referencia').fill('');
      const recibo = await browser.newPage({ viewport: { width: 740, height: 495 } });
      await recibo.setContent(
        '<main style="font:32px Arial;padding:40px"><b>Pago realizado</b><p>Banco origen: Mercantil</p><p>Referencia: 8745122228</p><p>Monto: USD 5.00</p><small>SIMULACION SIN VALIDEZ</small></main>',
      );
      const png = await recibo.screenshot();
      await recibo.close();
      const archivo = pr.waitForEvent('filechooser', { timeout: 10000 });
      await pr.getByTestId('recarga-pm-galeria').click();
      await (await archivo).setFiles({ name: 'prueba.png', mimeType: 'image/png', buffer: png });
      await expect(pr.getByText('Captura lista')).toBeVisible({ timeout: 32000 });
      await expect(pr.getByTestId('recarga-pm-referencia')).toHaveValue('8745122228');
      await expect(pr.getByTestId('recarga-pm-banco')).toContainText('Mercantil');
      await expect(pr.getByTestId('lectura-comprobante')).toContainText('USD 5');
      if (process.env.FICHA_DIR)
        await pr
          .getByTestId('recarga-pm-form')
          .screenshot({ path: join(process.env.FICHA_DIR, 'ocr-final.png') });
      await pr.getByTestId('recarga-pm-referencia').fill(sufijo + '1234');
      await pr.getByTestId('recarga-pm-enviar').click();
      await expect(pr.getByTestId('recarga-pm-mis')).toContainText('Enviado');
      expect(await saldo()).toBe(antes);
      const solicitudes = await (await pa.request.get('/datos/agent/recharges')).json();
      const pendiente = solicitudes.pendientes.find(
        (r: { referencia: string }) => r.referencia === sufijo + '1234',
      );
      expect(pendiente.monto).toBe(500);
      for (let i = 0; i < 2; i++) {
        const ok = await pa.request.post('/datos/agent/recharges/' + pendiente.id + '/approve', {
          data: { pin: PIN },
        });
        expect(ok.ok(), await ok.text()).toBe(true);
        expect(await saldo()).toBe(antes + 500);
      }
      await pr.getByTestId('recarga-pm-actualizar').click();
      await expect(pr.getByTestId('recarga-pm-mis')).toContainText('Aprobado');
      await expect(pr.getByText(/Te avisamos cuando lo confirme/)).toHaveCount(0);
      await expect(pr.getByTestId('saldo-fila-disponible')).toContainText(
        ((antes + 500) / 100).toFixed(2),
      );
      await pr.getByTestId('bolsillo-ganancias').click();
      await pr.getByTestId('retiro-pm-abrir').click({ timeout: 15000 });
      const forma = pr.getByTestId('retiro-pm-formulario');
      await forma.getByTestId('retiro-pm-banco').click();
      await forma.getByText(/^0102/).click();
      await forma.locator('input').nth(0).fill('V-12345678');
      await forma.locator('input').nth(1).fill('04140000001');
      await forma.locator('input').last().fill('1');
      // Se corta la respuesta después del envío en el servidor local. Consultar nunca repite el POST.
      let envios = 0;
      await pr.route('**/datos/repartidor/retiro-pago-movil', async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        envios++;
        const respuesta = await route.fetch();
        expect(respuesta.ok()).toBeTruthy();
        await route.abort();
      });
      await forma.getByTestId('retiro-pm-confirmar').click();
      await expect(pr.getByTestId('retiro-pm-reintentar')).toContainText('Consultar estado');
      await pr.getByTestId('retiro-pm-reintentar').click();
      await expect(pr.getByTestId('retiro-pm-pendiente')).toContainText('En proceso');
      expect(envios).toBe(1);
      const fondos = await (
        await request.get('/datos/billetera', { headers: h(conductor.token) })
      ).json();
      expect(fondos.saldo).toBe(despues.ganancias - 100);
      expect(await saldo()).toBe(antes + 500);
      const retiros = await (await pa.request.get('/datos/agent/withdrawals')).json();
      expect(retiros.retiros).toEqual(
        expect.arrayContaining([expect.objectContaining({ monto: 100 })]),
      );
    }
    if (z.pais === 'US') {
      // La cuenta no eligió zona, aunque el prepago histórico use USD y un país por defecto.
      await pr.route('**/datos/repartidor/saldo-prepago?actividad=1', async (route) => {
        const respuesta = await route.fetch();
        await route.fulfill({
          response: respuesta,
          json: { ...(await respuesta.json()), pais: 'US', paisCobro: 'VE', ciudadElegida: false },
        });
      });
      await pr.reload();
      await pr.getByTestId('pestana-ganancias').click();
      await expect(pr.getByTestId('billetera-sin-ciudad')).toBeVisible();
      await expect(pr.getByTestId('banco-stripe')).toHaveCount(0);
    }
    // ── Salir cierra de verdad la sesión del agente. ──
    await pa.getByRole('button', { name: idioma === 'es' ? 'Salir' : 'Sign out' }).click();
    await expect(pa.getByTestId('agente-entrar')).toBeVisible({ timeout: 30_000 });
    expect((await pa.request.get('/datos/agent/me')).status()).toBe(401);

    // Se deja como estaba: la ciudad apagada, y el agente suspendido.
    sql(`DELETE FROM agentes_ciudad WHERE zona_id = '${z.id}'`);
    sql(`UPDATE agentes SET estado = 'suspendido' WHERE zona_id = '${z.id}'`);
    // La zona de ejemplo queda apagada: ninguna otra prueba la ve en las listas de ciudades.
    sql(`UPDATE zonas SET activa = 0 WHERE id = '${z.id}'`);
    await ctxAgente.close();
    await ctxRep.close();
    await panel.close();
  });
}
