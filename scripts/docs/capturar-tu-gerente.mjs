/* global document, window */
// C-GERENTE-CONTACTO (6 dic 2026): las capturas de Docs de «Tu Gerente de Zona», sacadas de las
// pantallas REALES de Driver en la web y del panel del Gerente (un sitio de pruebas, una vista previa o
// el recorrido local), con datos neutros fijos (la respuesta del servidor se fija aquí, como en el
// candado visual). En español, pago móvil (Venezuela); en inglés, lo que el Gerente acepta en persona
// (Estados Unidos). Celular de 375 px a 2x; el panel, escritorio de 1366.
// Uso: node scripts/docs/capturar-tu-gerente.mjs <url> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-tu-gerente.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com(?!.*staging)/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

const gerente = (en, extra = {}) => ({
  tipo: 'gerente',
  nuevo: false,
  gerente: {
    nombre: en ? 'Megan Ross' : 'Mariana Rojas',
    iniciales: 'MR',
    esUsted: false,
    conductores: 48,
    pais: en ? 'US' : 'VE',
    telefono: en ? '(248) 555-0100' : '0412-000-0000',
    telefonoUrl: 'tel:+10000000000',
    whatsappUrl: 'https://wa.me/10000000000',
    grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
    venta: {
      direccion: en
        ? '120 Main Street, Suite 3, across from the square'
        : 'Calle Principal 120, local 3, frente a la plaza',
      lat: null,
      lng: null,
      horario: en
        ? 'Monday to Saturday, 8:00 AM to 6:00 PM'
        : 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
    },
    pagoMovil: en
      ? null
      : {
          banco: '0000',
          bancoNombre: 'Banco de ejemplo',
          telefono: '0412-000-0000',
          documento: 'V-00000000',
        },
    formasPago: en ? ['efectivo', 'tarjeta'] : [],
  },
  ...extra,
});
const miembro = (en, conEquipo = true) => ({
  codigo: 'EJEMPLO01',
  enlace: 'https://divoox.com/join/EJEMPLO01',
  ganado: 0,
  invitados: [],
  yaInvitado: conEquipo,
  miEquipo: conEquipo
    ? { nombre: en ? 'Sample Team' : 'Equipo Ejemplo', lider: en ? 'Megan' : 'Mariana' }
    : null,
  equipo: null,
});
const panel = (en) => ({
  zona: { id: 'XX-EJEMPLO', nombre: en ? 'Sample City' : 'Ciudad Ejemplo', pais: en ? 'US' : 'VE' },
  pagoMovilDelPais: !en,
  conductores: 48,
  incompleto: false,
  datos: {
    telefono: en ? '(248) 555-0100' : '0412-000-0000',
    whatsapp: en ? '(248) 555-0100' : '0412-000-0000',
    grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
    venta: gerente(en).gerente.venta,
    pagoMovil: en ? null : { banco: '0102', telefono: '0412-000-0000', documento: 'V-00000000' },
    formasPago: en ? ['efectivo', 'tarjeta'] : [],
    actualizadoEn: '2026-12-01 10:00:00',
  },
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
  const r = await pedir('/datos/cuentas/registro', null, {
    // La cuenta es la del Gerente (su nombre sale en la vista previa del panel).
    nombre: en ? 'Megan Ross' : 'Mariana Rojas',
    correo: `captura.gerente.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'repartidor',
    idioma,
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  // Su ciudad, su lugar y el aviso de la revisión ya contestado (si no, Driver los pide antes de todo).
  // En el recorrido local la ciudad puede no existir: se sigue igual (lo de abajo se fija en la página).
  await pedir(
    '/datos/conductor/ciudad',
    d.token,
    { zonaId: process.env.ZONA ?? 'US-FL-MIAMI' },
    'PUT',
  );
  await pedir('/datos/conductor/aviso-ia', d.token, {
    acepto: true,
    plataforma: 'web',
    desde: 'aviso',
  });
  const lugar = await pedir(
    '/datos/cuentas/lugar',
    d.token,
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
  const tomar = async (ancho, alto) => {
    const ctx = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      deviceScaleFactor: 2,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    // El panel web entra con la cookie de sesión (las apps, con su token).
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: d.token, domain: new URL(base).hostname, path: '/' },
    ]);
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));
    await page.addInitScript(
      ([i, t, id]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', t);
        localStorage.setItem(`divoox.permisos.${id}`, '1');
      },
      [idioma, d.token, d.usuario.id],
    );
    return { ctx, page };
  };
  const quieta = async (page) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
  };
  const ir = async (page, ruta, testId) => {
    await page.goto(`${base}${ruta}`);
    const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
    if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) {
      await ahoraNo.click();
      await page.goto(`${base}${ruta}`);
    }
    await page
      .getByTestId(testId)
      .waitFor({ state: 'visible', timeout: 60_000 })
      .catch(async (e) => {
        await page.screenshot({ path: join(salida, `fallo-${testId}-${idioma}.png`) });
        throw e;
      });
    await quieta(page);
  };

  // 1. C-WHATSAPP-EN-CUENTA (16 dic 2026): la tarjeta de su Gerente en Cuenta › «Tu zona y soporte».
  {
    const { ctx, page } = await tomar(375, 812);
    await page.route('**/datos/repartidor/mi-gerente', (x) => x.fulfill({ json: gerente(en) }));
    await ir(page, '/driver', 'inicio-driver');
    await page.getByRole('tab', { name: en ? /Account/ : /Cuenta/ }).click({ timeout: 60_000 });
    await page.getByTestId('cuenta-tu-gerente').waitFor({ state: 'visible', timeout: 60_000 });
    await quieta(page);
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="cuenta-zona-soporte"]');
      if (el) window.scrollBy(0, el.getBoundingClientRect().top - 70);
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(salida, `tu-gerente-cuenta-${idioma}.png`) });
    await ctx.close();
  }
  // 2 y 3. Mi equipo: arriba el Gerente, el grupo y dónde comprar; más abajo, cómo pagarle (con «Copiar»).
  {
    const { ctx, page } = await tomar(375, 812);
    await page.route('**/datos/repartidor/mi-gerente', (x) => x.fulfill({ json: gerente(en) }));
    await page.route('**/datos/repartidor/invitaciones', (x) => x.fulfill({ json: miembro(en) }));
    await ir(page, '/driver/equipo', 'tu-gerente');
    await page.screenshot({ path: join(salida, `tu-gerente-mi-equipo-${idioma}.png`) });
    const pago = page.getByTestId(en ? 'gerente-formas-pago' : 'gerente-pago-movil');
    if (!en) await page.getByTestId('copiar-telefono').click();
    await pago.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 160));
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(salida, `tu-gerente-pago-${idioma}.png`) });
    await ctx.close();
  }
  // 4. Sin Gerente en su ciudad: Soporte Divoox.
  {
    const { ctx, page } = await tomar(375, 812);
    await page.route('**/datos/repartidor/mi-gerente', (x) =>
      x.fulfill({ json: { tipo: 'soporte', nuevo: false, gerente: null } }),
    );
    await page.route('**/datos/repartidor/invitaciones', (x) =>
      x.fulfill({ json: miembro(en, false) }),
    );
    await ir(page, '/driver/equipo', 'tu-gerente-soporte');
    await page.screenshot({ path: join(salida, `tu-gerente-soporte-${idioma}.png`) });
    await ctx.close();
  }
  // 5. El panel del Gerente: «Datos para mi equipo» con la vista previa en vivo.
  {
    const { ctx, page } = await tomar(1366, 900);
    await page.route('**/datos/gerente-zona/datos-equipo', (x) => x.fulfill({ json: panel(en) }));
    // Es Gerente de Zona hoy: el menú muestra «Datos para mi equipo».
    await page.route('**/datos/gerente-zona/tabulador', (x) =>
      x.fulfill({
        json: {
          zonas: [
            {
              zona: { id: 'XX-EJEMPLO', nombre: 'Ejemplo', moneda: 'USD' },
              salida: { nombre: '' },
              sectores: [],
              propuestas: [],
            },
          ],
        },
      }),
    );
    await ir(page, `${en ? '' : '/es'}/panel/team-details`, 'datos-equipo-previa');
    await page.screenshot({ path: join(salida, `tu-gerente-panel-${idioma}.png`) });
    await ctx.close();
  }
  console.log(`listo: ${idioma}`);
}
await navegador.close();
