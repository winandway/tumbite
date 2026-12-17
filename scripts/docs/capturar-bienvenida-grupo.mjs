/* global document, window */
// C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): las capturas de la bienvenida con el grupo de WhatsApp de la
// zona, sacadas de las pantallas REALES de Driver y de la app Divoox en la web, del panel del Gerente y
// de la ficha de la zona del superadmin (esta última, para la ayuda interna). Corre contra el recorrido
// local (node scripts/recorrido/preparar.mjs + wrangler dev) o una vista previa; nunca producción.
// La respuesta del grupo se fija aquí con datos neutros (C-DOCS-SIN-DATOS-REALES: «Ciudad Ejemplo»).
// Celular de 375 px a 2x; el panel, escritorio de 1366.
// Uso: [EQUIPO_TOKEN=… EQUIPO_ID=…] node scripts/docs/capturar-bienvenida-grupo.mjs <url> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-bienvenida-grupo.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

const GRUPO = 'https://chat.whatsapp.com/EJEMPLO00000000000000';
const grupo = (en, bienvenida) => ({
  zona: { id: 'XX-EJEMPLO', ciudad: en ? 'Sample City' : 'Ciudad Ejemplo' },
  grupoUrl: GRUPO,
  bienvenida,
});

const pedir = (ruta, token, cuerpo, metodo = 'POST') =>
  fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });

// La zona que trae el recorrido local (la de la captura la fija la respuesta de arriba).
const LUGAR = {
  pais: 'US',
  estado: 'FL',
  municipio: 'Miami-Dade',
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.7743,
  lng: -80.1937,
};

async function cuenta(rol, idioma, nombre, correo, claveFija) {
  const clave = claveFija ?? `Clave-${Math.random().toString(36).slice(2)}9`;
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre,
    correo: correo ?? `captura.grupo.${Date.now().toString(36)}${rol}${idioma}@recorrido.test`,
    clave,
    rol,
    idioma,
  });
  let d = await r.json();
  // La cuenta del equipo ya existe de una corrida anterior: se entra con su clave fija.
  if (!d.token && d.codigo === 'correo_con_cuenta' && claveFija)
    d = await (await pedir('/datos/cuentas/entrar', null, { correo, clave })).json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  if (rol === 'repartidor') {
    await pedir('/datos/conductor/ciudad', d.token, { zonaId: 'US-FL-MIAMI' }, 'PUT');
    await pedir('/datos/conductor/aviso-ia', d.token, {
      acepto: true,
      plataforma: 'web',
      desde: 'aviso',
    });
  }
  await pedir('/datos/cuentas/lugar', d.token, { lugar: LUGAR }, 'PUT');
  return d;
}

const navegador = await chromium.launch();
const tomar = async (d, idioma, ancho, alto) => {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: 2,
  });
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: d.token, domain: new URL(base).hostname, path: '/' },
  ]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-09T20:00:00Z'));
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
  await page.waitForTimeout(500);
};
const esperar = async (page, testId, nombre) => {
  await page
    .getByTestId(testId)
    .first()
    .waitFor({ state: 'visible', timeout: 90_000 })
    .catch(async (e) => {
      await page.screenshot({ path: join(salida, `fallo-${nombre}.png`) });
      throw e;
    });
  await quieta(page);
  // Sin el borde de foco del navegador sobre el primer botón.
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.waitForTimeout(200);
};

// La ficha de la zona (ayuda interna) necesita una sesión del equipo: EQUIPO_TOKEN y EQUIPO_ID de una
// cuenta que ya es superadmin en ese sitio (en el recorrido local, se vuelve admin en su propia base).
const equipo = process.env.EQUIPO_TOKEN
  ? { token: process.env.EQUIPO_TOKEN, usuario: { id: process.env.EQUIPO_ID ?? '' } }
  : null;

try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    // 1 y 2. Divoox Driver: la bienvenida al terminar el registro y «Grupo de tu zona» en Cuenta.
    {
      const d = await cuenta('repartidor', idioma, en ? 'Chris Miller' : 'Carlos Pérez');
      const { ctx, page } = await tomar(d, idioma, 375, 812);
      await page.route('**/datos/cuentas/grupo-zona', (x) => x.fulfill({ json: grupo(en, true) }));
      await page.route('**/datos/cuentas/grupo-zona/vista', (x) =>
        x.fulfill({ json: { ok: true } }),
      );
      await page.goto(`${base}/driver`);
      // C-WHATSAPP-EN-CUENTA (16 dic 2026): en Driver la bienvenida sale al abrir Cuenta.
      await page.getByRole('tab', { name: en ? /Account/ : /Cuenta/ }).click({ timeout: 90_000 });
      await esperar(page, 'bienvenida-grupo-entrar', `driver-bienvenida-${idioma}`);
      await page.screenshot({ path: join(salida, `bienvenida-grupo-driver-${idioma}.png`) });
      await ctx.close();
      const s = await tomar(d, idioma, 375, 812);
      await s.page.route('**/datos/cuentas/grupo-zona', (x) =>
        x.fulfill({ json: grupo(en, false) }),
      );
      await s.page.goto(`${base}/driver`);
      await s.page
        .getByText(en ? 'Account' : 'Cuenta', { exact: true })
        .last()
        .click({ timeout: 90_000 });
      const fila = s.page.getByText(en ? 'Your zone group' : 'Grupo de tu zona', { exact: true });
      await fila.waitFor({ state: 'visible', timeout: 60_000 }).catch(async (e) => {
        await s.page.screenshot({ path: join(salida, `fallo-driver-cuenta-${idioma}.png`) });
        throw e;
      });
      await quieta(s.page);
      await fila.scrollIntoViewIfNeeded();
      await s.page.evaluate(() => window.scrollBy(0, -220));
      await s.page.waitForTimeout(300);
      await s.page.screenshot({
        path: join(salida, `bienvenida-grupo-driver-cuenta-${idioma}.png`),
      });
      await s.ctx.close();
    }
    // 3 y 4. La app Divoox (cliente, en la web): la bienvenida y «Grupo de tu zona» en Mi cuenta.
    {
      const d = await cuenta('cliente', idioma, en ? 'Emma Clark' : 'Ana Gómez');
      const { ctx, page } = await tomar(d, idioma, 375, 812);
      await page.route('**/datos/cuentas/grupo-zona', (x) => x.fulfill({ json: grupo(en, true) }));
      await page.route('**/datos/cuentas/grupo-zona/vista', (x) =>
        x.fulfill({ json: { ok: true } }),
      );
      await page.goto(`${base}/app`);
      await esperar(page, 'bienvenida-grupo-entrar', `app-bienvenida-${idioma}`);
      await page.screenshot({ path: join(salida, `bienvenida-grupo-app-${idioma}.png`) });
      await ctx.close();
      const s = await tomar(d, idioma, 375, 812);
      await s.page.route('**/datos/cuentas/grupo-zona', (x) =>
        x.fulfill({ json: grupo(en, false) }),
      );
      await s.page.goto(`${base}/app/account`);
      await esperar(s.page, 'ir-grupo-zona', `app-cuenta-${idioma}`);
      // El correo de la cuenta de la captura es de prueba: se muestra uno de ejemplo.
      await s.page.evaluate(
        (correo) => {
          for (const n of document.querySelectorAll('div'))
            if (n.childElementCount === 0 && /@recorrido\.test$/.test(n.textContent ?? ''))
              n.textContent = correo;
        },
        en ? 'emma@example.com' : 'ana@ejemplo.com',
      );
      await s.page.screenshot({ path: join(salida, `bienvenida-grupo-app-cuenta-${idioma}.png`) });
      await s.ctx.close();
    }
    // 5. El panel del Gerente: la casilla «Grupo de WhatsApp de la zona».
    {
      const d = await cuenta('repartidor', idioma, en ? 'Megan Ross' : 'Mariana Rojas');
      const { ctx, page } = await tomar(d, idioma, 1366, 900);
      await page.route('**/datos/gerente-zona/datos-equipo', (x) =>
        x.fulfill({
          json: {
            zona: {
              id: 'XX-EJEMPLO',
              nombre: en ? 'Sample City' : 'Ciudad Ejemplo',
              pais: en ? 'US' : 'VE',
            },
            pagoMovilDelPais: !en,
            conductores: 48,
            incompleto: false,
            datos: {
              telefono: en ? '(248) 555-0100' : '0412-000-0000',
              whatsapp: en ? '(248) 555-0100' : '0412-000-0000',
              grupoUrl: GRUPO,
              venta: null,
              pagoMovil: null,
              formasPago: [],
              actualizadoEn: '2026-12-09 10:00:00',
            },
          },
        }),
      );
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
      await page.goto(`${base}${en ? '' : '/es'}/panel/team-details`);
      await esperar(page, 'datos-equipo-grupo', `panel-gerente-${idioma}`);
      await page.getByTestId('datos-equipo-grupo').scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -260));
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(salida, `bienvenida-grupo-panel-gerente-${idioma}.png`) });
      await ctx.close();
    }
    // 6. Ayuda interna: la ficha de la zona del superadmin (con EQUIPO_TOKEN).
    if (equipo) {
      const d = equipo;
      // La ayuda interna no es pública: la zona del recorrido local sirve tal cual.
      const zona = 'US-FL-MIAMI';
      const g = await pedir(
        `/datos/admin/zonas/${zona}/grupo-whatsapp`,
        d.token,
        { grupoUrl: GRUPO },
        'PUT',
      );
      if (!g.ok) throw new Error(`grupo: ${g.status} ${await g.text()}`);
      const ruta = (await (await pedir('/datos/admin/ruta', d.token, undefined, 'GET')).json())
        .ruta;
      const { ctx, page } = await tomar(d, idioma, 1366, 900);
      await page.goto(`${base}${en ? '' : '/es'}/panel/${ruta}/zones`);
      await esperar(page, `grupo-zona-${zona}`, `superadmin-${idioma}`);
      await page.getByTestId(`grupo-zona-casilla-${zona}`).fill(`${GRUPO}?mode=ems_copy_t`);
      // El aviso «Toca aquí para activar la alarma de avisos» se contesta (tapa la cabecera).
      const alarma = page.getByText(en ? /Tap here to turn on/ : /Toca aquí para activar/).first();
      if (await alarma.isVisible().catch(() => false)) await alarma.click();
      await page.evaluate((id) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (el) window.scrollBy(0, el.getBoundingClientRect().top - 120);
      }, `grupo-zona-${zona}`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(salida, `ayuda-grupo-zona-superadmin-${idioma}.png`) });
      await ctx.close();
    }
    console.log(`listo: ${idioma}`);
  }
} finally {
  await navegador.close();
}
