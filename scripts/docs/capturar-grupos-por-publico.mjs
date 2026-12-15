/* global document, window */
// C-GRUPOS-POR-PUBLICO (14 dic 2026): las capturas de los grupos de clientes y de comercios, sacadas
// de las pantallas REALES de la app Divoox en la web, de Divoox Merchant en la web, del panel del
// comercio y del panel del Gerente (sus tres grupos). Corre contra el recorrido
// local (node scripts/recorrido/preparar.mjs + wrangler dev) o una vista previa; nunca producción.
// La respuesta del grupo se fija aquí con datos neutros (C-DOCS-SIN-DATOS-REALES: «Ciudad Ejemplo»).
// Celular de 375 px a 2x; el panel, escritorio de 1366.
// Uso: node scripts/docs/capturar-grupos-por-publico.mjs <url> <carpeta-de-salida>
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
const GRUPO_CLIENTES = 'https://chat.whatsapp.com/EJEMPLOCLIENTES0000000';
const GRUPO_COMERCIOS = 'https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000';
const grupo = (en, bienvenida, publico) => ({
  publico,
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

const fijarGrupo = async (page, en, bienvenida, publico) => {
  await page.route('**/datos/cuentas/grupo-zona', (x) =>
    x.fulfill({ json: grupo(en, bienvenida, publico) }),
  );
  await page.route('**/datos/cuentas/grupo-zona/vista', (x) => x.fulfill({ json: { ok: true } }));
};
// El anuncio interno de camiones (C-ANUNCIO-INTERNO) se cierra: la captura es del grupo.
const sinAnuncio = async (page, en) => {
  await page.waitForTimeout(1500);
  const a = page.locator('[data-testid^="anuncio-interno-"]').first();
  if (await a.isVisible().catch(() => false)) {
    await a
      .getByText(en ? 'Close' : 'Cerrar', { exact: true })
      .first()
      .click();
    await page.waitForTimeout(600);
  }
};
const correoEjemplo = (page, correo) =>
  page.evaluate((c) => {
    for (const n of document.querySelectorAll('div, span'))
      if (n.childElementCount === 0 && /@recorrido\.test$/.test(n.textContent ?? ''))
        n.textContent = c;
  }, correo);

try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    // 1 y 2. La app Divoox (en la web): la invitación al grupo de clientes y «Grupo de clientes».
    {
      const d = await cuenta('cliente', idioma, en ? 'Emma Clark' : 'Ana Gómez');
      const { ctx, page } = await tomar(d, idioma, 375, 812);
      await fijarGrupo(page, en, true, 'clientes');
      await page.goto(`${base}/app`);
      // C-UNA-HOJA-A-LA-VEZ: la bienvenida sale debajo del anuncio del día, al cerrarlo.
      await sinAnuncio(page, en);
      await esperar(page, 'bienvenida-grupo-entrar', `app-bienvenida-${idioma}`);
      await page.screenshot({ path: join(salida, `grupo-clientes-app-${idioma}.png`) });
      await ctx.close();
      const s = await tomar(d, idioma, 375, 812);
      await fijarGrupo(s.page, en, false, 'clientes');
      await s.page.goto(`${base}/app/account`);
      await esperar(s.page, 'ir-grupo-zona', `app-cuenta-${idioma}`);
      await sinAnuncio(s.page, en);
      await correoEjemplo(s.page, en ? 'emma@example.com' : 'ana@ejemplo.com');
      await s.page.getByTestId('ir-grupo-zona').scrollIntoViewIfNeeded();
      await s.page.evaluate(() => window.scrollBy(0, -260));
      await s.page.waitForTimeout(300);
      await s.page.screenshot({ path: join(salida, `grupo-clientes-app-cuenta-${idioma}.png`) });
      await s.ctx.close();
    }
    // 3. Divoox Merchant (en la web): la invitación al grupo de restaurantes y comercios.
    {
      const d = await cuenta('restaurante', idioma, en ? 'Luca Romano' : 'Luis Romero');
      const { ctx, page } = await tomar(d, idioma, 375, 812);
      await fijarGrupo(page, en, true, 'comercios');
      await page.goto(`${base}/restaurant`);
      await esperar(page, 'bienvenida-grupo-entrar', `merchant-bienvenida-${idioma}`);
      await page.screenshot({ path: join(salida, `grupo-comercios-merchant-${idioma}.png`) });
      await ctx.close();
    }
    // 4. El panel del comercio, en la computadora: la tarjeta «Grupo de comercios» en el Inicio.
    {
      const d = await cuenta('restaurante', idioma, en ? 'Luca Romano' : 'Luis Romero');
      const { ctx, page } = await tomar(d, idioma, 1366, 900);
      await fijarGrupo(page, en, false, 'comercios');
      await page.goto(`${base}${en ? '' : '/es'}/panel`);
      await esperar(page, 'grupo-comercio', `panel-comercio-${idioma}`);
      await page.screenshot({ path: join(salida, `grupo-comercios-panel-${idioma}.png`) });
      await ctx.close();
    }
    // 5. El panel del Gerente: sus tres grupos en «Datos para mi equipo».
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
            gruposPublico: { clientes: GRUPO_CLIENTES, comercios: GRUPO_COMERCIOS },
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
      await esperar(page, 'datos-equipo-grupo-clientes', `panel-gerente-${idioma}`);
      await page.getByTestId('datos-equipo-grupo').scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -140));
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(salida, `grupos-gerente-panel-${idioma}.png`) });
      await ctx.close();
    }
    console.log(`listo: ${idioma}`);
  }
} finally {
  await navegador.close();
}
