import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rutaSuperadmin } from './rutaSuperadmin';
import { expect, test } from './fixtures';
import { sqlLocal as sql } from './sqlLocal';

/**
 * C-PANEL-CELULAR (30 nov 2026, orden de Richard por Gerencia: «el panel del superadmin tiene que
 * verse perfecto en el celular», él revisa y aprueba documentos desde el teléfono). Abre CADA pantalla
 * del superadmin a 375 px (el ancho de un iPhone) y falla si:
 * - la página se sale a lo ancho (barra horizontal), o
 * - un texto queda partido casi letra por letra (una columna tan angosta que caben menos de seis
 *   letras por renglón: el nombre en dos líneas, el código en tres…).
 * Las tablas anchas pueden deslizarse DENTRO de su caja; lo que no puede es moverse la página entera.
 * Con CAPTURAS=<carpeta> guarda la captura de cada pantalla.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
test.skip(STAGING, 'solo en esta computadora');
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as { clave: string });
const CAPTURAS = process.env.CAPTURAS && process.env.CAPTURAS !== '1' ? process.env.CAPTURAS : null;

/** Todas las pantallas del menú del superadmin (ORDEN_MENU_ADMIN), más la ficha de una verificación. */
export const PANTALLAS_SUPERADMIN = [
  '',
  'verifications',
  'live',
  'orders',
  'tickets',
  'camila',
  'rides',
  'moderation',
  'signup-reminders',
  'drivers',
  'customers',
  'restaurants',
  'zone-managers',
  'zone-manager-applications',
  'signups',
  'city-waitlist',
  'money',
  'cash',
  'driver-balance',
  'customer-balance',
  'agents',
  'referrals',
  'gift-codes',
  'flexfinance',
  'reports',
  'rewards',
  'pilot',
  'test-city',
  'banners',
  'configuration',
  'moto',
  'cities',
  'zones',
  'franchises',
  'waitlist',
  'team',
  'approvals',
] as const;

/**
 * Lo que se mide en la página abierta: desborde de la página, palabras cortadas entre dos renglones
 * y textos aplastados (menos de seis letras por renglón). Se cuentan los renglones del TEXTO mismo
 * (sus rectángulos), no la altura de la caja: una etiqueta con su casilla adentro no es un texto alto.
 */
async function medir(p: import('@playwright/test').Page) {
  return p.evaluate(() => {
    const sobra = document.documentElement.scrollWidth - window.innerWidth;
    const malos: string[] = [];
    const deslizable = (el: Element | null) => {
      for (let x = el; x; x = x.parentElement) {
        const o = getComputedStyle(x).overflowX;
        if (o === 'auto' || o === 'scroll') return true;
      }
      return false;
    };
    const renglones = (r: Range) =>
      new Set([...r.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top)))
        .size;
    const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = recorrido.nextNode(); n; n = recorrido.nextNode()) {
      const texto = n.textContent ?? '';
      if (texto.trim().length < 4) continue;
      const el = n.parentElement;
      if (
        !el ||
        deslizable(el) ||
        el.closest('header, nav, [aria-hidden="true"], script, style, option')
      )
        continue;
      const estilo = getComputedStyle(el);
      if (
        estilo.visibility === 'hidden' ||
        estilo.display === 'none' ||
        estilo.textOverflow === 'ellipsis'
      )
        continue;
      const todo = document.createRange();
      todo.selectNodeContents(n);
      const lineas = renglones(todo);
      if (!lineas) continue;
      // Una palabra de 4 letras o más cortada entre dos renglones (cortar después de un guion vale).
      for (const m of texto.matchAll(/[^\s-]{4,}/g)) {
        const r = document.createRange();
        r.setStart(n, m.index ?? 0);
        r.setEnd(n, (m.index ?? 0) + m[0].length);
        if (renglones(r) > 1)
          malos.push(
            `palabra cortada «${m[0].slice(0, 30)}» en .${String(el.className).split(' ')[0]}`,
          );
      }
      if (lineas >= 3 && texto.trim().length / lineas < 6)
        malos.push(`texto aplastado «${texto.trim().slice(0, 30)}» (${lineas} renglones)`);
    }
    // Si la página se sale, quién la empuja: los elementos más profundos que pasan del borde derecho.
    const culpables: string[] = [];
    if (sobra > 0)
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        const r = el.getBoundingClientRect();
        if (r.right <= window.innerWidth + 1 || !r.width || deslizable(el.parentElement)) continue;
        // La caja que EMPIEZA a salirse: ella pasa del borde y su madre no.
        const madre = el.parentElement?.getBoundingClientRect();
        const suelto = ['absolute', 'fixed'].includes(getComputedStyle(el).position);
        if (!suelto && madre && madre.right > window.innerWidth + 1) continue;
        const clase = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
        culpables.push(
          `${el.tagName.toLowerCase()}${clase ? `.${clase}` : ''} (${Math.round(r.right)} px)`,
        );
        if (culpables.length >= 3) break;
      }
    if (culpables.length) malos.push(`se sale: ${culpables.join(', ')}`);
    return { sobra, malos: [...new Set(malos)].slice(0, 10) };
  });
}

test('el panel del superadmin se ve bien a 375 px en cada pantalla', async ({
  browser,
  request,
}) => {
  test.setTimeout(600_000);
  const id = Date.now().toString(36);
  let ip = 0;
  const registrar = async (rol: string, nombre: string, correo: string, telefono: string) => {
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.98.${Math.floor(Math.random() * 250)}.${++ip}` },
      data: { nombre, correo, clave: DATOS!.clave, rol, telefono, idioma: 'es' },
    });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()) as { token: string; usuario: { id: string } };
  };
  const sufijo = String(Date.now()).slice(-4);
  const admin = await registrar(
    'cliente',
    'Soporte Divoox',
    `soporte.celular.${id}@recorrido.test`,
    `+1248555${sufijo}`,
  );
  sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
  // Conductores con nombre y correo largos: los que se partían en la tarjeta de Verificaciones.
  for (const [i, nombre] of [
    'María Alejandra Fernández Rodríguez',
    'Juan Carlos Contreras Villalobos',
    'Ana Gabriela Montilla',
  ].entries())
    await registrar(
      'repartidor',
      nombre,
      `conductor.verificaciones.largo.${i}.${id}@recorrido.test`,
      `+1248556${sufijo.slice(0, 3)}${i}`,
    );
  const ruta = await rutaSuperadmin(request, { authorization: `Bearer ${admin.token}` });
  // Un restaurante con dueño de nombre y correo largos (en la nube Restaurantes se aplastaba).
  const dueno = await registrar(
    'restaurante',
    'Restaurant owner Fernández Rodríguez',
    `dueno.restaurante.largo.${id}@recorrido.test`,
    `+1248557${sufijo}`,
  );
  sql(`INSERT OR IGNORE INTO restaurantes (id, dueno_id, nombre, direccion, lat, lng, plan, estado, abierto, zona_id)
       VALUES ('rest-celular-${id}', '${dueno.usuario.id}', 'Casa de Pizza Celular ${id}', '100 Biscayne Blvd, Miami, FL 33132', 25.77, -80.19, 'inicial', 'pendiente', 0, 'US-FL-MIAMI')`);
  // Y uno aprobado: con solo «Pausar» todo cabe en una fila y el texto era el que se aplastaba.
  const duenoOk = await registrar(
    'restaurante',
    'Restaurant owner',
    `dueno.aprobado.${id}@recorrido.test`,
    `+1248558${sufijo}`,
  );
  sql(`INSERT OR IGNORE INTO restaurantes (id, dueno_id, nombre, direccion, lat, lng, plan, estado, abierto, zona_id)
       VALUES ('rest-celular-ok-${id}', '${duenoOk.usuario.id}', 'Pizza House ${id}', '100 Biscayne Blvd, Miami, FL 33132', 25.77, -80.19, 'inicial', 'aprobado', 1, 'US-FL-MIAMI')`);
  // Ciudades en varios estados de dos países: así País queda en «Todos» y Estado trae una lista
  // (el caso que vio Richard: Bolívar, Florida, Mérida, Michigan…).
  // C-RECORRIDO-TANDAS: en su sitio de verdad. La base es de toda la tanda: con un punto falso, la prueba
  // que después pedía un viaje en Novi recibía «Todavía no llegamos a esa dirección».
  for (const [zid, nombre, pais, tz, lat, lng] of [
    ['VE-BOL-CIUDADBOLIVAR', 'Ciudad Bolívar', 'VE', 'America/Caracas', 8.1292, -63.5409],
    ['VE-MER-ELVIGIA', 'El Vigía', 'VE', 'America/Caracas', 8.6219, -71.6506],
    ['US-MI-NOVI', 'Novi', 'US', 'America/Detroit', 42.4806, -83.4755],
  ])
    sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
         VALUES ('${zid}', '${nombre}', '${pais}', 'USD', '${tz}', ${lat}, ${lng}, 15, 1)`);
  const fallasEstado: string[] = [];
  for (const ancho of [375, 700]) {
    const c = await browser.newContext({
      viewport: { width: ancho, height: 900 },
      deviceScaleFactor: 2,
    });
    await c.addCookies([
      { name: 'tumbite_sesion', value: admin.token, domain: 'localhost', path: '/' },
    ]);
    await c.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
    const q = await c.newPage();
    await q.goto(`/panel${ruta ? `/${ruta}` : ''}/verifications`);
    // C-VERIFICACIONES-FLOTA: en el celular los filtros van plegados detrás de «Filtros»; se abren
    // con un toque, como lo hace la persona, y ahí se mide el selector.
    const filtros = q.getByTestId('kyc-filtros-boton');
    await expect(filtros).toBeAttached({ timeout: 30_000 });
    if (await filtros.isVisible()) {
      await filtros.click();
      await expect(filtros).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(q.getByTestId('selector-ciudad-estado').first()).toBeVisible({ timeout: 30_000 });
    await expect(q.getByTestId('selector-ciudad-pais').first()).toContainText('Todos');
    await q.getByTestId('selector-ciudad-estado').first().click();
    await expect(q.getByRole('option')).not.toHaveCount(0);
    const caja = q.locator('.selector-ciudad-pop input').first();
    const alto = await caja.evaluate((e) => e.getBoundingClientRect().height);
    const estados = await q.getByRole('option').count();
    if (alto > 48)
      fallasEstado.push(`a ${ancho} px el buscador de Estado mide ${Math.round(alto)} px de alto`);
    if (estados < 4) fallasEstado.push(`a ${ancho} px la lista de Estado trae ${estados} opciones`);
    if (CAPTURAS)
      await q.screenshot({ path: join(CAPTURAS, `verifications-estado-abierto-${ancho}.png`) });
    await c.close();
  }
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  });
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: admin.token, domain: 'localhost', path: '/' },
  ]);
  await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
  const p = await ctx.newPage();
  if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });

  const fallas: string[] = [];
  const revisar = async (nombre: string) => {
    await p.waitForLoadState('networkidle').catch(() => undefined);
    await p.waitForTimeout(400);
    const m = await medir(p);
    if (m.sobra > 0) fallas.push(`${nombre}: la página se sale ${m.sobra} px a lo ancho`);
    for (const a of m.malos) fallas.push(`${nombre}: ${a}`);
    if (CAPTURAS)
      await p.screenshot({ path: join(CAPTURAS, `${nombre || 'resumen'}.png`), fullPage: true });
  };

  for (const pantalla of PANTALLAS_SUPERADMIN) {
    await p.goto(`/panel${ruta ? `/${ruta}` : ''}${pantalla ? `/${pantalla}` : ''}`);
    await revisar(pantalla || 'resumen');
    if (pantalla === 'verifications') {
      // El selector de ciudad abierto: su buscador es una caja de una línea.
      const ciudad = p.getByTestId('selector-ciudad-ciudad');
      if (await ciudad.count()) {
        // C-VERIFICACIONES-FLOTA: a este ancho los filtros van plegados; se abren con un toque y se
        // mide también la pantalla con la franja abierta.
        const plegados = p.getByTestId('kyc-filtros-boton');
        if (await plegados.isVisible()) {
          await plegados.click({ timeout: 15_000 });
          await revisar('verifications-filtros-abiertos');
        }
        await ciudad.first().click({ timeout: 15_000 });
        const alto = await p
          .locator('.selector-ciudad-pop input')
          .first()
          .evaluate((e) => e.getBoundingClientRect().height);
        if (alto > 48)
          fallas.push(
            `verifications: el buscador del selector de ciudad mide ${Math.round(alto)} px de alto`,
          );
        await revisar('verifications-selector-abierto');
        await p.keyboard.press('Escape');
      }
      // Las tarjetas (los conductores de nombre y correo largos están en «Sin enviar») y su ficha.
      await p
        .locator('button, [role="tab"]', { hasText: /^Sin enviar/ })
        .first()
        .click({ timeout: 15_000 });
      await expect(p.getByTestId('kyc-fila').first()).toBeVisible({ timeout: 20_000 });
      await revisar('verifications-tarjetas');
      await p
        .getByTestId('kyc-fila')
        .first()
        .locator('.kyc-fila-nombre a')
        .click({ timeout: 15_000 });
      await revisar('verifications-ficha');
      // C-KYC-UN-SOLO-LUGAR: cada pestaña nueva (con su nombre largo y su explicación) cabe a 375 px.
      for (const estado of ['cuentas_nuevas', 'por_revisar', 'pueden_trabajar', 'no_pueden']) {
        await p.goto(`/panel${ruta ? `/${ruta}` : ''}/verifications`);
        await p.getByTestId(`pestana-${estado}`).click({ timeout: 15_000 });
        await expect(p.getByTestId(`pestana-${estado}`)).toHaveAttribute('aria-selected', 'true');
        await revisar(`verifications-${estado}`);
      }
    }
  }
  await ctx.close();
  expect([...fallasEstado, ...fallas]).toEqual([]);
});
