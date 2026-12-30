import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from '../recorrido/fixtures';
import { enteraEnPantalla } from './enteraEnPantalla';
import { redQuieta, sinMedicionDeStripe } from './redQuieta';
import { irAPestanaDriver, menuDriverCargado } from '../recorrido/deslizar';

/**
 * C-CANDADO-VISUAL (30 nov 2026, paquete F del roadmap). Una captura de referencia por pantalla clave,
 * en celular de 375, celular grande de 430 y escritorio de 1366, en español y en inglés (los proyectos
 * de playwright.visual.config.ts). Si una pantalla cambia y su referencia no, esta prueba falla y no se
 * publica. Para cambiar una pantalla A PROPÓSITO: se regeneran sus referencias en la nube (flujo
 * «candado-visual» con «[referencias-visuales: motivo]» en el commit) y van en el mismo cambio.
 *
 * Aquí, las pantallas que ve el público o un tercero (web, Clientes, Driver, el acceso de los paneles de
 * negocios). El superadmin va en superadmin.spec.ts, con sus referencias cifradas
 * (C-CANDADO-VISUAL-PRIVADO): el repositorio es público y su panel no se muestra (C-DOCS-SIN-INTERNO).
 * Las cuentas se crean nuevas en cada corrida con nombres fijos; la hora del navegador va fija.
 */
const RAIZ = join(__dirname, '..', '..');
/** La clave de las cuentas de esta corrida (la arma scripts/recorrido/preparar.mjs). */
const clave = () =>
  (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as { clave: string })
    .clave;
const HORA_FIJA = new Date('2026-12-01T15:00:00-05:00');

const idiomaDe = () => test.info().project.metadata.idioma as 'es' | 'en';
const en = () => idiomaDe() === 'en';

/** Fija el idioma, la hora y (si hay) la sesión ANTES de que cargue la página. */
async function preparar(p: Page, sesion?: { token: string; id: string }) {
  await p.clock.setFixedTime(HORA_FIJA);
  await sinMedicionDeStripe(p);
  await p.addInitScript(
    ([idioma, pase, id]) => {
      localStorage.setItem('tumbite.idioma', idioma);
      if (pase) localStorage.setItem('tumbite.sesion', pase);
      // C-PERMISOS-EXPLICADOS: esta cuenta ya vio la pantalla que explica los permisos.
      if (id) localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idiomaDe(), sesion?.token ?? '', sesion?.id ?? ''] as const,
  );
}

let ip = 0;
async function cuenta(
  request: import('@playwright/test').APIRequestContext,
  rol: 'cliente' | 'repartidor',
) {
  const nombre = en()
    ? rol === 'cliente'
      ? 'Emma Wilson'
      : 'Alex Turner'
    : rol === 'cliente'
      ? 'Ana García'
      : 'Carlos Rivera';
  const r = await request.post('/datos/cuentas/registro', {
    headers: { 'cf-connecting-ip': `10.77.${Math.floor(Math.random() * 250)}.${++ip % 250}` },
    data: {
      nombre,
      correo: `${rol}.visual.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@recorrido.test`,
      clave: clave(),
      rol,
      idioma: idiomaDe(),
    },
  });
  expect(r.ok(), await r.text()).toBe(true);
  const d = (await r.json()) as { token: string; usuario: { id: string } };
  if (rol === 'repartidor') {
    // C-GERENTE-VE-CON-PERMISO: el conductor que cae en un equipo ve una sola vez la pregunta «¿Tu
    // Gerente de Zona puede ver dónde estás?», encima de todo. Aquí ya la respondió, para que la hoja
    // no tape las pantallas que este candado compara (la hoja se cuida en permisoUbicacion.test.ts).
    // Sin equipo el servidor responde 404 y no hay pregunta: se ignora.
    await request.put('/datos/repartidor/mi-gerente/ubicacion', {
      headers: { authorization: `Bearer ${d.token}` },
      data: { permitir: true },
    });
  }
  return { token: d.token, id: d.usuario.id };
}

/** Espera a que la pantalla esté quieta: sin peticiones y con las letras cargadas. */
async function quieta(p: Page) {
  await redQuieta(p);
  // Letras y TODAS las imágenes terminadas (las «lazy» se piden ya): el 1 dic la foto de la moto y la
  // del carro de «Agrega tu vehículo» salían a medio cargar y frenaban main sin cambio de diseño.
  await p.evaluate(async () => {
    await document.fonts.ready;
    const imgs = [...document.images];
    for (const i of imgs) i.loading = 'eager';
    await Promise.race([
      Promise.all(
        imgs.map((i) =>
          i.complete && i.naturalWidth > 0
            ? null
            : new Promise((r) => {
                i.addEventListener('load', r, { once: true });
                i.addEventListener('error', r, { once: true });
              }),
        ),
      ),
      new Promise((r) => setTimeout(r, 10_000)),
    ]);
    // Y que el navegador las haya pintado.
    // (con tope: una imagen de un mapa de terceros que nunca termina no puede colgar la prueba).
    await Promise.race([
      Promise.all(imgs.map((i) => i.decode().catch(() => undefined))),
      new Promise((r) => setTimeout(r, 10_000)),
    ]);
  });
}

/** Lo que cambia solo (mapas de terceros) se tapa: no es diseño nuestro. */
const tapar = (p: Page) => [
  p.locator('.leaflet-container'),
  p.locator('.gm-style'),
  // La carretera animada de la portada web (los vehículos se mueven sin parar).
  p.locator('.ld-carretera'),
];
/** En Clientes, además, la portada de arriba se elige al azar en cada visita (C-CABECERA-SOLO-ABIERTOS). */
const taparCliente = (p: Page) => [...tapar(p), p.locator('[data-testid^="portada-"]')];

/**
 * C-BURBUJA-NO-TAPA (1 dic 2026, Gerencia): la burbuja de ayuda flota sobre la página; al bajar pasa por
 * encima de lo que haya, como en todas las webs con chat. Pero al FINAL de cada página pública no puede
 * quedar texto debajo de ella: eso ya no se podría leer. En celular (375 y 430), cada página se baja hasta
 * el final y ningún texto puede cruzarse con la burbuja.
 */
test.describe('C-BURBUJA-NO-TAPA · la burbuja de ayuda no tapa texto al final de la página', () => {
  for (const ruta of [
    '',
    '/how-it-works',
    '/download',
    '/docs',
    '/zone-managers',
    '/drivers',
    '/restaurants',
    '/privacy',
  ])
    test(`fin de ${ruta || '/'}`, async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) > 600, 'solo en celular');
      await preparar(page);
      await page.goto(`${en() ? '' : '/es'}${ruta}` || '/');
      const burbuja = page.getByTestId('chat-soporte-burbuja');
      await expect(burbuja).toBeVisible({ timeout: 30_000 });
      // El final de verdad: la página crece mientras cargan sus imágenes. Bajar antes de que termine
      // deja la burbuja a media página, encima de un texto que no es el último (así tembló /drivers).
      // Se espera a que carguen y se baja hasta que el alto deje de cambiar y la página esté abajo.
      await quieta(page);
      let altoAntes = -1;
      await expect
        .poll(
          async () => {
            const { alto, abajo } = await page.evaluate(() => {
              const d = document.documentElement;
              window.scrollTo(0, d.scrollHeight);
              return {
                alto: d.scrollHeight,
                abajo: Math.ceil(window.scrollY + window.innerHeight) >= d.scrollHeight - 1,
              };
            });
            const firme = abajo && alto === altoAntes;
            altoAntes = alto;
            return firme;
          },
          { timeout: 30_000 },
        )
        .toBe(true);
      const tapados = await page.evaluate(() => {
        const bb = document.querySelector('[data-testid="chat-soporte-burbuja"]');
        if (!bb) return ['sin burbuja'];
        const B = bb.getBoundingClientRect();
        const fuera: string[] = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (!n.textContent?.trim() || bb.contains(n)) continue;
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const q of rg.getClientRects())
            if (
              q.width >= 1 &&
              q.right > B.left &&
              q.left < B.right &&
              q.bottom > B.top &&
              q.top < B.bottom
            )
              fuera.push(n.textContent.trim().slice(0, 40));
        }
        return fuera;
      });
      expect(tapados).toEqual([]);
    });
});

test.describe('C-CANDADO-VISUAL · web pública', () => {
  for (const [nombre, ruta] of [
    ['web-portada', ''],
    ['web-flex', '/flex'],
    ['web-inversionistas', '/investor-relations'],
    ['web-como-funciona', '/how-it-works'],
    // C-DESCARGAS-TRES-FORMAS: la página de descargas con las formas de cada app.
    ['web-descargas', '/download'],
    ['web-docs', '/docs'],
  ] as const)
    test(nombre, async ({ page }) => {
      await preparar(page);
      await page.goto(`${en() ? '' : '/es'}${ruta}` || '/');
      await expect(
        page.locator('header').getByRole('img', { name: 'Divoox', exact: true }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('Divoox').filter({ visible: true }).first()).toBeVisible({
        timeout: 30_000,
      });
      // Los accesos principales deben funcionar sin abrir la hamburguesa.
      const cabecera = page.locator('header.cabecera');
      const panel = cabecera.locator('.boton-panel');
      const descargas = cabecera.locator('.cabecera-tienda');
      await expect(panel).toBeInViewport({ ratio: 1 });
      await expect(panel).toHaveAttribute('href', '/panel');
      await expect(descargas).toBeInViewport({ ratio: 1 });
      await expect(descargas).toHaveAttribute('href', en() ? '/download' : '/es/download');
      await expect(descargas.locator('svg path[fill^="#"]')).toHaveCount(4);
      await quieta(page);
      await expect(page).toHaveScreenshot(`${nombre}.png`, { mask: tapar(page) });
    });

  test('panel-acceso', async ({ page }) => {
    await preparar(page);
    await page.goto('/panel');
    await expect(page.locator('input[type=password]').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('panel-acceso.png');
  });
});

test.describe('C-CANDADO-VISUAL · Clientes', () => {
  // Sin cuenta, Clientes abre el inicio con «Entra para pedir» y el botón «Entrar».
  test('cliente-acceso', async ({ page }) => {
    await preparar(page);
    await page.goto('/app');
    await expect(page.getByTestId('entrar-invitado')).toBeVisible({
      timeout: 30_000,
    });
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-acceso.png', { mask: taparCliente(page) });
  });

  test('cliente-inicio', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    await page.goto('/app');
    await expect(page.getByRole('tablist')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('entrar-invitado')).toHaveCount(0);
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-inicio.png', { mask: taparCliente(page) });
  });
  // C-BANNERS (26 dic 2026): el título blanco de la oferta se montaba sobre una foto clara.
  test('cliente-oferta-no-pisa-la-foto', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    const blanca =
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="white"/></svg>';
    await page.route('**/datos/banners?*', (r) =>
      r.request().url().includes('lugar=promociones')
        ? r.fulfill({
            json: {
              lugar: 'promociones',
              banners: [
                {
                  id: 'oferta-ejemplo',
                  lugar: 'promociones',
                  titulo: lugar(
                    '3 dólares de regalo en tu pedido',
                    'A 3 dollar gift on your next order',
                  ),
                  texto: '',
                  imagen: blanca,
                  destino: { tipo: 'servicio', valor: 'comida' },
                  codigo: 'EJEMPLO19',
                  peso: 1,
                },
              ],
            },
          })
        : r.continue(),
    );
    await page.goto('/app');
    const promos = page.getByTestId('inicio-promos');
    await expect(promos).toBeVisible({ timeout: 45_000 });
    await promos.scrollIntoViewIfNeeded();
    await quieta(page);
    const { texto, foto } = await promos.evaluate((el) => {
      const hojas = [...el.querySelectorAll('div[dir]')];
      const caja = (n: Element) => {
        const g = document.createRange();
        g.selectNodeContents(n);
        return g.getBoundingClientRect().right;
      };
      return {
        texto: Math.max(...hojas.map(caja)),
        foto: el.querySelector('img')?.parentElement?.getBoundingClientRect().left ?? 0,
      };
    });
    expect(texto).toBeGreaterThan(0);
    expect(texto).toBeLessThanOrEqual(foto);
  });
  // C-REGALO-TODAS (Richard, 1 dic 2026): la tarjeta regalo del cliente. La respuesta del servidor se
  // fija aquí (la regla nace apagada en la base de pruebas).
  test('cliente-tarjeta-regalo', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    await page.route('**/datos/cuentas/yo/regalo', (r) =>
      r.fulfill({ json: { regalo: { monto: 500, moneda: 'USD', estado: 'listo', falta: [] } } }),
    );
    await page.goto('/app');
    const tarjeta = page.getByTestId('tarjeta-regalo');
    await expect(tarjeta).toBeVisible({ timeout: 30_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-tarjeta-regalo.png');
  });
});

test.describe('C-CANDADO-VISUAL · Driver', () => {
  test('driver-acceso', async ({ page }) => {
    await preparar(page);
    await page.goto('/driver');
    await expect(page.locator('input[type=password]').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('driver-acceso.png');
  });

  // C-REGALO-TODAS: la tarjeta regalo de Driver, con lo que le falta para usarlo.
  test('driver-tarjeta-regalo', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/cuentas/yo/regalo', (r) =>
      r.fulfill({
        json: {
          regalo: {
            monto: 500,
            moneda: 'USD',
            estado: 'por_usar',
            falta: ['vehiculo_aprobado', 'documento'],
          },
        },
      }),
    );
    await page.goto('/driver');
    // En Inicio de Driver la tarjeta se vuelve a leer cuando llega el saldo: se espera la pantalla
    // quieta y recién entonces se busca (la de antes ya no está en la página).
    await expect(page.getByTestId('tarjeta-regalo').first()).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    const tarjeta = page.getByTestId('tarjeta-regalo').first();
    await expect(tarjeta).toBeVisible();
    // Si la tarjeta se vuelve a dibujar justo en este paso (23 dic 2026, rojo en la nube), se busca de
    // nuevo. La comparación de la foto no cambia.
    await expect(() => tarjeta.scrollIntoViewIfNeeded({ timeout: 2_000 })).toPass({
      timeout: 15_000,
    });
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('driver-tarjeta-regalo.png');
  });

  // C-MIS-COMERCIOS (1 dic 2026): «Mis comercios» del Gerente de Zona en «Mi equipo», con dos comercios
  // de ejemplo (uno en revisión y sin productos, otro ya vendiendo). Los datos van fijos: la pantalla
  // es lo que se cuida aquí; los datos reales los cuida comerciosEquipo.test.ts.
  test('driver-mis-comercios', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    const ejemplo = (id: string, extra: Record<string, unknown>) => ({
      usuarioId: id,
      telefonoVerificado: true,
      origen: 'codigo',
      desde: '2026-12-01 10:00:00',
      ...extra,
    });
    await page.route('**/datos/repartidor/invitaciones', (r) =>
      r.fulfill({
        json: {
          codigo: 'EJEMPLO01',
          enlace: 'https://divoox.com/join/EJEMPLO01',
          ganado: 0,
          invitados: [],
          equipo: {
            nombre: en() ? 'Sample Team' : 'Equipo Ejemplo',
            codigo: 'EJEMPLO01',
            enlace: 'https://divoox.com/join/EJEMPLO01',
            personas: [],
            comercios: [
              ejemplo('c-ejemplo-1', {
                nombre: en() ? 'Corner Market' : 'Mercadito Ejemplo',
                telefono: '+12485550101',
                tienda: {
                  id: 't1',
                  nombre: en() ? 'Corner Market' : 'Mercadito Ejemplo',
                  estado: 'pendiente',
                  tipo: 'supermercado',
                },
                productos: 0,
                pedidos: 0,
                saldo: null,
                faltan: [
                  { clave: 'en_revision', quien: 'divoox' },
                  { clave: 'sin_productos', quien: 'comercio' },
                ],
              }),
              ejemplo('c-ejemplo-2', {
                nombre: en() ? 'Pizza Example' : 'Pizzería Ejemplo',
                telefono: '+12485550102',
                telefonoVerificado: false,
                tienda: {
                  id: 't2',
                  nombre: en() ? 'Pizza Example' : 'Pizzería Ejemplo',
                  estado: 'aprobado',
                  tipo: 'restaurante',
                },
                productos: 24,
                pedidos: 3,
                saldo: { disponible: 1500, moneda: 'USD', sinSaldo: false },
                faltan: [],
              }),
            ],
          },
        },
      }),
    );
    await page.goto('/driver/equipo');
    const seccion = page.getByTestId('mis-comercios');
    await expect(seccion).toBeVisible({ timeout: 45_000 });
    await seccion.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(seccion).toHaveScreenshot('driver-mis-comercios.png');
  });

  // C-ESTADO-MIEMBRO y C-CLIENTES-GERENTE-OFICIAL (2 dic 2026): «Mi equipo» del Gerente con la lista
  // única (primero los pendientes), chulito o X, bombillo y la ficha abierta de quien tiene pendientes;
  // y los clientes que llegaron sin código a su ciudad. Datos fijos y neutros; la persona desconectada
  // va sin hora («hace X» cambiaría con el reloj). Los datos reales los cuida clientesGerente.test.ts.
  test('driver-mi-equipo-gerente', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    const persona = (id: string, extra: Record<string, unknown>) => ({
      id,
      telefono: '+12485550111',
      estado: 'miembro',
      desde: '2026-12-01 10:00:00',
      aprobado: false,
      conectado: false,
      trabajando: false,
      directo: true,
      puede: false,
      enEspera: false,
      faltan: [],
      hechos: 3,
      total: 6,
      carreras: 0,
      activo: false,
      vistoEn: null,
      // C-EQUIPO-CONTACTAR: sin ubicación (el mapa de calles cambiaría la captura en cada corrida).
      vehiculo: null,
      ubicacion: null,
      ...extra,
    });
    await page.route('**/datos/repartidor/invitaciones', (r) =>
      r.fulfill({
        json: {
          codigo: 'EJEMPLO01',
          enlace: 'https://divoox.com/join/EJEMPLO01',
          ganado: 0,
          invitados: [],
          equipo: {
            nombre: en() ? 'Sample Team' : 'Equipo Ejemplo',
            codigo: 'EJEMPLO01',
            enlace: 'https://divoox.com/join/EJEMPLO01',
            ciudad: en() ? 'Sample City' : 'Ciudad Ejemplo',
            contadores: {
              registrados: 3,
              aprobados: 1,
              listos: 1,
              conectados: 2,
              trabajando: 0,
              directos: 3,
              lesFalta: 2,
              solicitudes: 0,
              activos: 1,
              carreras: 12,
            },
            personas: [
              persona('p-listo', {
                nombre: en() ? 'Alex Example' : 'Ana Ejemplo',
                vehiculo: { tipo: 'carro', placa: 'EJE123', marca: 'Toyota', modelo: 'Corolla' },
                aprobado: true,
                conectado: true,
                puede: true,
                hechos: 6,
                carreras: 12,
                activo: true,
              }),
              persona('p-falta-on', {
                nombre: en() ? 'Ben Sample' : 'Beto Muestra',
                vehiculo: { tipo: 'moto', placa: 'MOT45', marca: 'Motos Divoox', modelo: 'M150' },
                conectado: true,
                faltan: [
                  { clave: 'documento', quien: 'conductor' },
                  { clave: 'vehiculo_aprobado', quien: 'equipo' },
                ],
              }),
              persona('p-falta-off', {
                nombre: en() ? 'Cleo Demo' : 'Carla Demo',
                telefono: null,
                faltan: [{ clave: 'telefono', quien: 'conductor' }],
              }),
            ],
            comercios: [],
            clientes: {
              total: 2,
              confirmaron: 1,
              conPrimerViaje: 1,
              lista: [
                {
                  id: 'cl-1',
                  nombre: en() ? 'Dana Example' : 'Dora Ejemplo',
                  celularConfirmado: true,
                  primerViaje: true,
                  desde: '2026-12-01 10:00:00',
                },
                {
                  id: 'cl-2',
                  nombre: en() ? 'Eli Sample' : 'Eva Muestra',
                  celularConfirmado: false,
                  primerViaje: false,
                  desde: '2026-12-01 11:00:00',
                },
              ],
            },
          },
        },
      }),
    );
    await page.goto('/driver/equipo');
    const gente = page.getByTestId('equipo-gente');
    await expect(gente).toBeVisible({ timeout: 45_000 });
    await page.getByTestId('equipo-abrir-p-falta-on').click();
    await expect(page.getByTestId('equipo-ficha-p-falta-on')).toBeVisible();
    // Pantalla alta para que no haga falta desplazar nada al capturar.
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 375, height: 2000 });
    await gente.scrollIntoViewIfNeeded();
    // La lista entera tiene que caber: capturada a pedazos, la imagen dependía de dónde quedaba el
    // desplazamiento (salía con franjas en blanco y fallaba sola en la nube, 7 dic 2026).
    await expect(gente).toBeInViewport({ ratio: 1 });
    await quieta(page);
    await expect(gente).toHaveScreenshot('driver-mi-equipo-gente.png');
    const clientes = page.getByTestId('equipo-clientes');
    await clientes.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(clientes).toHaveScreenshot('driver-mi-equipo-clientes.png');
  });

  // C-MI-EQUIPO-A-LA-VISTA (2 dic 2026): para el Gerente, «Mi equipo» arriba de todo en «Cuenta». El
  // estado de Driver se pide al servidor de verdad y solo se le suma que es Gerente.
  test('driver-cuenta-gerente', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/repartidor/estado', async (r) => {
      const res = await r.fetch();
      r.fulfill({ response: res, json: { ...(await res.json()), lideraEquipo: true } });
    });
    await page.goto('/driver');
    await page.getByRole('tab', { name: en() ? /Account/ : /Cuenta/ }).click({ timeout: 45_000 });
    const lista = page.getByTestId('cuenta-lista-gerente');
    await expect(lista).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(lista).toHaveScreenshot('driver-cuenta-gerente.png');
  });

  // C-TABULADOR-SERVIDOR (2 dic 2026): el tabulador del Gerente de Zona en el panel web (datos neutros).
  test('panel-tabulador-gerente', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    // El panel web entra con la cookie de sesión (las apps, con su token).
    await page
      .context()
      .addCookies([{ name: 'tumbite_sesion', value: c.token, domain: 'localhost', path: '/' }]);
    await page.route('**/datos/gerente-zona/tabulador', (r) =>
      r.fulfill({
        json: {
          zonas: [
            {
              zona: {
                id: 'US-XX-EJEMPLO',
                nombre: en() ? 'Sample City' : 'Ciudad Ejemplo',
                moneda: 'USD',
              },
              salida: { nombre: en() ? 'Downtown' : 'Centro' },
              rango: { minimo: 0.5, maximo: 2 },
              sectores: [
                {
                  lugar: en() ? 'North Area' : 'Sector Norte',
                  grupo: 'Zona 1',
                  moto: 200,
                  carro: 400,
                  revisar: false,
                },
                {
                  lugar: en() ? 'River Area' : 'Sector Río',
                  grupo: 'Zona 2',
                  moto: 300,
                  carro: 500,
                  revisar: false,
                },
              ],
              propuestas: [
                {
                  id: 'p1',
                  servicio: 'moto',
                  lugar: en() ? 'North Area' : 'Sector Norte',
                  precio: 200,
                  moneda: 'USD',
                  estado: 'aplicada',
                  calculado: 180,
                  creadaEn: '2026-12-01 10:00:00',
                },
              ],
            },
          ],
        },
      }),
    );
    await page.goto(`${en() ? '' : '/es'}/panel/zone-prices`);
    const seccion = page.getByTestId('tabulador-gerente');
    await expect(page.getByTestId('tabulador-sectores')).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await enteraEnPantalla(page, seccion);
    await quieta(page);
    await expect(seccion).toHaveScreenshot('panel-tabulador-gerente.png');
  });

  // C-GERENTE-CONTACTO (6 dic 2026): «Tu Gerente de Zona» en Driver (Mi equipo y el inicio del conductor
  // nuevo), Soporte Divoox sin Gerente y «Datos para mi equipo» en el panel. Datos fijos y neutros: en
  // español, pago móvil (Venezuela); en inglés, lo que el Gerente acepta en persona (Estados Unidos).
  const miGerenteEjemplo = (nuevo: boolean) => ({
    tipo: 'gerente',
    nuevo,
    gerente: {
      nombre: en() ? 'Megan Ross' : 'Mariana Rojas',
      iniciales: 'MR',
      esUsted: false,
      conductores: 48,
      pais: en() ? 'US' : 'VE',
      telefono: en() ? '(248) 555-0100' : '0412-000-0000',
      telefonoUrl: 'tel:+10000000000',
      whatsappUrl: 'https://wa.me/10000000000',
      grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
      venta: {
        direccion: en()
          ? '120 Main Street, Suite 3, across from the square'
          : 'Calle Principal 120, local 3, frente a la plaza',
        lat: null,
        lng: null,
        horario: en()
          ? 'Monday to Saturday, 8:00 AM to 6:00 PM'
          : 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
      },
      pagoMovil: en()
        ? null
        : {
            banco: '0000',
            bancoNombre: 'Banco de ejemplo',
            telefono: '0412-000-0000',
            documento: 'V-00000000',
          },
      formasPago: en() ? ['efectivo', 'tarjeta'] : [],
    },
  });
  const miembroEjemplo = () => ({
    codigo: 'EJEMPLO01',
    enlace: 'https://divoox.com/join/EJEMPLO01',
    ganado: 0,
    invitados: [],
    yaInvitado: true,
    miEquipo: {
      nombre: en() ? 'Sample Team' : 'Equipo Ejemplo',
      lider: en() ? 'Megan' : 'Mariana',
    },
    equipo: null,
  });

  test('driver-tu-gerente', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/repartidor/mi-gerente', (r) =>
      r.fulfill({ json: miGerenteEjemplo(false) }),
    );
    await page.route('**/datos/repartidor/invitaciones', (r) =>
      r.fulfill({ json: miembroEjemplo() }),
    );
    await page.goto('/driver/equipo');
    const tarjeta = page.getByTestId('tu-gerente');
    await expect(tarjeta).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('driver-tu-gerente.png');
  });

  // C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard): quien lo atiende, con Llamar y WhatsApp, vive en
  // Cuenta › «Tu zona y soporte» (antes, arriba del inicio los primeros días). Se ve siempre.
  test('driver-cuenta-tu-gerente', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/repartidor/mi-gerente', (r) =>
      r.fulfill({ json: miGerenteEjemplo(false) }),
    );
    await page.goto('/driver');
    await expect(page.getByTestId('inicio-driver')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('cuenta-tu-gerente')).toHaveCount(0);
    await page.getByRole('tab', { name: en() ? /Account/ : /Cuenta/ }).click({ timeout: 45_000 });
    const tarjeta = page.getByTestId('cuenta-tu-gerente');
    await expect(tarjeta).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('driver-cuenta-tu-gerente.png');
  });

  test('driver-tu-gerente-soporte', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/repartidor/mi-gerente', (r) =>
      r.fulfill({ json: { tipo: 'soporte', nuevo: false, gerente: null } }),
    );
    await page.route('**/datos/repartidor/invitaciones', (r) =>
      r.fulfill({ json: { ...miembroEjemplo(), miEquipo: null, yaInvitado: false } }),
    );
    await page.goto('/driver/equipo');
    const tarjeta = page.getByTestId('tu-gerente-soporte');
    await expect(tarjeta).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('driver-tu-gerente-soporte.png');
  });

  // C-BIENVENIDA-GRUPO-ZONA: la bienvenida con el grupo de WhatsApp de la zona (Driver y la app Divoox).
  for (const [app, rol, ruta] of [
    ['driver', 'repartidor', '/driver'],
    ['cliente', 'cliente', '/app'],
  ] as const)
    test(`${app}-bienvenida-grupo`, async ({ page, request }) => {
      const c = await cuenta(request, rol);
      // Con su ciudad ya elegida (si no, la pregunta «¿Dónde vives?» va primero).
      await request.put('/datos/cuentas/lugar', {
        headers: { authorization: `Bearer ${c.token}` },
        data: {
          lugar: {
            pais: 'US',
            estado: 'FL',
            municipio: 'Miami-Dade',
            ciudad: 'Miami',
            lugarId: 'gn:4164138',
            lat: 25.7743,
            lng: -80.1937,
          },
        },
      });
      await preparar(page, c);
      await page.route('**/datos/cuentas/grupo-zona', (r) =>
        r.fulfill({
          json: {
            zona: { id: 'XX-EJEMPLO', ciudad: en() ? 'Sample City' : 'Ciudad Ejemplo' },
            grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
            bienvenida: true,
          },
        }),
      );
      await page.goto(ruta);
      // C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard): en Driver la bienvenida sale en Cuenta, nunca
      // encima del inicio.
      if (app === 'driver') {
        await expect(page.getByTestId('inicio-driver')).toBeVisible({ timeout: 45_000 });
        await expect(page.getByTestId('bienvenida-grupo-hoja')).toHaveCount(0);
        await page
          .getByRole('tab', { name: en() ? /Account/ : /Cuenta/ })
          .click({ timeout: 45_000 });
      }
      const hoja = page.getByTestId('bienvenida-grupo-hoja');
      await expect(hoja).toBeVisible({ timeout: 45_000 });
      await quieta(page);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
      await expect(hoja).toHaveScreenshot(`${app}-bienvenida-grupo.png`);
    });

  test('panel-datos-equipo', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page
      .context()
      .addCookies([{ name: 'tumbite_sesion', value: c.token, domain: 'localhost', path: '/' }]);
    await page.route('**/datos/gerente-zona/datos-equipo', (r) =>
      r.fulfill({
        json: {
          zona: {
            id: 'XX-EJEMPLO',
            nombre: en() ? 'Sample City' : 'Ciudad Ejemplo',
            pais: en() ? 'US' : 'VE',
          },
          pagoMovilDelPais: !en(),
          conductores: 48,
          incompleto: false,
          datos: {
            telefono: en() ? '(248) 555-0100' : '0412-000-0000',
            whatsapp: en() ? '(248) 555-0100' : '0412-000-0000',
            grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
            venta: {
              direccion: en()
                ? '120 Main Street, Suite 3, across from the square'
                : 'Calle Principal 120, local 3, frente a la plaza',
              lat: null,
              lng: null,
              horario: en()
                ? 'Monday to Saturday, 8:00 AM to 6:00 PM'
                : 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
            },
            pagoMovil: en()
              ? null
              : { banco: '0102', telefono: '0412-000-0000', documento: 'V-00000000' },
            formasPago: en() ? ['efectivo', 'tarjeta'] : [],
            actualizadoEn: '2026-12-01 10:00:00',
          },
        },
      }),
    );
    await page.route('**/datos/gerente-zona/tabulador', (r) =>
      r.fulfill({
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
    await page.goto(`${en() ? '' : '/es'}/panel/team-details`);
    const seccion = page.getByTestId('datos-equipo');
    await expect(page.getByTestId('datos-equipo-previa')).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(seccion).toHaveScreenshot('panel-datos-equipo.png');
  });

  test('driver-inicio y «Agrega tu vehículo»', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    // C-CANDADO-VISUAL (17 dic 2026): la barra «Activa tu cuenta» sale cuando el servidor contesta qué
    // le falta. Con la nube cargada esa respuesta pasó de los 10 s de `quieta` y la foto salió sin la
    // barra (sin cambio de diseño) en dos trenes: se espera la respuesta antes de la foto.
    const queTeFalta = page.waitForResponse(
      (r) => r.url().includes('/datos/conductor/que-te-falta'),
      {
        timeout: 45_000,
      },
    );
    await page.goto('/driver');
    await expect(page.getByTestId('inicio-driver')).toBeVisible({ timeout: 45_000 });
    await queTeFalta;
    await quieta(page);
    await expect(page).toHaveScreenshot('driver-inicio.png', { mask: tapar(page) });

    // C-AGREGA-TU-VEHICULO: los cinco vehículos, en tarjetas de tamaño normal.
    await page.getByTestId('nav-cuenta').click();
    await page.getByTestId('cuenta-vehiculo').click();
    await page.getByTestId('seccion-vehiculo').click();
    await page.getByTestId('agregar-vehiculo-boton').click();
    const tipos = page.getByTestId('vehiculo-tipos');
    await expect(tipos.locator('[data-testid^="vehiculo-tipo-"]')).toHaveCount(5, {
      timeout: 30_000,
    });
    await tipos.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tipos).toHaveScreenshot('driver-agrega-tu-vehiculo.png');
  });
});

/**
 * C-CAMBIAR-DESTINO (2 dic 2026): «Cambiar destino» del pasajero con el precio nuevo antes de
 * confirmar, y la franja «El pasajero cambió el destino» del conductor. Los datos del viaje van fijos y
 * neutros (sin ciudad ni datos reales): aquí se cuida la pantalla; el servidor lo cuida
 * cambiarDestino.test.ts. Estas mismas capturas son las de la guía de Docs.
 */
const VIAJE_EJEMPLO = 'viaje-ejemplo-0001';
const lugar = (es: string, en_: string) => (en() ? en_ : es);
function viajeEjemplo() {
  return {
    id: VIAJE_EJEMPLO,
    servicio: 'carro',
    categoria: 'estandar',
    estado: 'en_curso',
    pin: null,
    metodoPago: 'efectivo',
    origen: {
      direccion: lugar('Calle Ejemplo 100', '100 Sample Street'),
      lat: 25.7617,
      lng: -80.1918,
    },
    destino: {
      direccion: lugar('Avenida Ejemplo 200', '200 Example Avenue'),
      lat: 25.79,
      lng: -80.13,
    },
    total: 1450,
    tarifaServicio: 0,
    moneda: 'USD',
    regalo: null,
    saldoDivoox: 0,
    conductor: {
      nombre: lugar('Carlos', 'Alex'),
      ubicacion: null,
      vehiculo: {
        tipo: 'carro',
        marca: 'Toyota',
        modelo: 'Corolla',
        color: lugar('Gris', 'Gray'),
        placa: 'EJM0001',
      },
      llegadaMin: 9,
      foto: false,
    },
    cancelacion: null,
    paradas: [],
    paradasMaximas: 3,
    precioZona: false,
    multiplicadorPb: 10_000,
  };
}

test.describe('C-CANDADO-VISUAL · Cambiar el destino (C-CAMBIAR-DESTINO)', () => {
  test('cliente-cambiar-destino', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    const NUEVO = {
      lat: 25.8,
      lng: -80.125,
      direccion: lugar('Plaza Ejemplo 300', '300 Sample Plaza'),
    };
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({ json: { viaje: viajeEjemplo(), deudaPendiente: null, alerta: null } });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/destino`))
        return r.fulfill({
          json: {
            cambio: {
              totalActual: 1450,
              totalNuevo: 1780,
              diferencia: 330,
              moneda: 'USD',
              permitido: true,
              motivo: null,
              aplicado: false,
            },
            destino: null,
            referencia: null,
          },
        });
      // Lo demás (programados, historial, chat del viaje de ejemplo) lo responde el servidor local.
      return r.continue();
    });
    await page.route('**/datos/lugares/sugerencias*', (r) =>
      r.fulfill({ json: { sugerencias: [{ id: 'ejemplo-1', texto: NUEVO.direccion }] } }),
    );
    await page.route('**/datos/lugares/punto/*', (r) =>
      r.fulfill({
        json: { punto: { lat: NUEVO.lat, lng: NUEVO.lng }, direccion: NUEVO.direccion },
      }),
    );
    await page.goto('/app/ride?servicio=carro');
    const boton = page.getByTestId('viaje-destino-cambiar');
    await expect(boton).toBeVisible({ timeout: 45_000 });
    const tarjeta = page.getByTestId('viaje-destino').locator('xpath=..');
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-destino-boton.png', { mask: tapar(page) });
    await boton.click();
    await page.getByTestId('viaje-destino-nuevo').fill(NUEVO.direccion.slice(0, 6));
    await page.getByTestId('sugerencia-direccion-0').click({ timeout: 30_000 });
    await page.getByTestId('viaje-destino-ver-precio').click();
    await expect(page.getByTestId('viaje-destino-precio')).toBeVisible({ timeout: 30_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-cambiar-destino.png', { mask: tapar(page) });
  });

  test('driver-destino-cambiado', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    const v = viajeEjemplo();
    await page.route('**/datos/conductor/operaciones/actual', (r) =>
      r.fulfill({
        json: {
          operacion: {
            id: VIAJE_EJEMPLO,
            servicio_id: 'carro',
            version: 3,
            estado: 'en_curso',
            origen_direccion: v.origen.direccion,
            destino_direccion: lugar('Plaza Ejemplo 300', '300 Sample Plaza'),
            origen_lat: v.origen.lat,
            origen_lng: v.origen.lng,
            destino_lat: 25.8,
            destino_lng: -80.125,
            pasajeros: 1,
            metodo_pago: 'efectivo',
            intentos_pin: 0,
            pin_requerido: 0,
            llego_en: null,
            segundos_esperando: null,
            espera_gratis_s: 120,
            intentos_pin_quedan: 3,
            total: 1780,
            moneda: 'USD',
            pasajero: lugar('Ana', 'Emma'),
            cobrar_en_mano: 1780,
            regalo_divoox: 0,
            saldo_divoox: 0,
            tarifa_servicio: 0,
            comision_divoox: 0,
            referencia: null,
            en_mano: null,
            partes: null,
            efectivo_confirmado: null,
            precio_zona: 0,
            paradas: [],
            espera_parada_gratis_s: 120,
            menor_nombre: null,
            viaje_fijo: 0,
            mensajesSinLeer: 0,
            ultimoMensaje: null,
            destino_cambiado: {
              id: 'cambio-ejemplo-1',
              antes: v.destino.direccion,
              despues: lugar('Plaza Ejemplo 300', '300 Sample Plaza'),
              totalAntes: 1450,
              totalDespues: 1780,
              en: '2026-12-01 20:00:00',
            },
          },
        },
      }),
    );
    await page.goto('/driver');
    const franja = page.getByTestId('viaje-destino-cambiado');
    await expect(franja).toBeVisible({ timeout: 45_000 });
    await franja.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(franja).toHaveScreenshot('driver-destino-cambiado.png');
  });
});

/**
 * C-MOVER-RECOGIDA (9 dic 2026): «Mover el punto de recogida» del pasajero (una vez, dentro del
 * círculo, antes de «Llegué») y la franja «Tu pasajero movió el punto de recogida» del conductor.
 * Datos fijos y neutros; el servidor lo cuida moverRecogida.test.ts. Son las capturas de la guía de
 * Docs (scripts/docs/capturas-mover-recogida.mjs).
 */
test.describe('C-CANDADO-VISUAL · Mover la recogida (C-MOVER-RECOGIDA)', () => {
  test('cliente-mover-recogida', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    let movida = false;
    const NUEVA = lugar('Puerta Ejemplo 120', '120 Sample Gate');
    const viaje = () => {
      const v = viajeEjemplo();
      return {
        ...v,
        estado: 'asignado',
        origen: movida ? { ...v.origen, direccion: NUEVA } : v.origen,
        recogida: {
          movible: !movida,
          centro: { lat: v.origen.lat, lng: v.origen.lng },
          radioM: 500,
        },
        llamadaOculta: false,
      };
    };
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({ json: { viaje: viaje(), deudaPendiente: null, alerta: null } });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/recogida`)) {
        movida = true;
        return r.fulfill({ json: { recogida: { direccion: NUEVA }, movida: true } });
      }
      return r.continue();
    });
    await page.goto('/app/ride?servicio=carro');
    const boton = page.getByTestId('viaje-recogida-mover');
    await expect(boton).toBeVisible({ timeout: 45_000 });
    const tarjeta = page.getByTestId('viaje-recogida').locator('xpath=..');
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-recogida-boton.png', { mask: tapar(page) });
    await boton.click();
    await page.getByTestId('punto-exacto-confirmar').click({ timeout: 30_000 });
    const listo = page.getByTestId('viaje-recogida-lista');
    await expect(listo).toBeVisible({ timeout: 30_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-recogida-movida.png', { mask: tapar(page) });
  });

  test('driver-recogida-cambiada', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    const v = viajeEjemplo();
    const nueva = lugar('Puerta Ejemplo 120', '120 Sample Gate');
    await page.route('**/datos/conductor/operaciones/actual', (r) =>
      r.fulfill({
        json: {
          operacion: {
            id: VIAJE_EJEMPLO,
            servicio_id: 'carro',
            version: 2,
            estado: 'asignado',
            origen_direccion: nueva,
            destino_direccion: v.destino.direccion,
            origen_lat: 25.76575,
            origen_lng: v.origen.lng,
            destino_lat: v.destino.lat,
            destino_lng: v.destino.lng,
            pasajeros: 1,
            metodo_pago: 'efectivo',
            intentos_pin: 0,
            pin_requerido: 0,
            llego_en: null,
            segundos_esperando: null,
            espera_gratis_s: 120,
            intentos_pin_quedan: 3,
            total: 1450,
            moneda: 'USD',
            pasajero: lugar('Ana', 'Emma'),
            cobrar_en_mano: 1450,
            regalo_divoox: 0,
            saldo_divoox: 0,
            tarifa_servicio: 0,
            comision_divoox: 0,
            referencia: null,
            en_mano: null,
            partes: null,
            efectivo_confirmado: null,
            precio_zona: 0,
            paradas: [],
            espera_parada_gratis_s: 120,
            menor_nombre: null,
            viaje_fijo: 0,
            mensajesSinLeer: 0,
            ultimoMensaje: null,
            destino_cambiado: null,
            recogida_cambiada: {
              id: 'recogida-ejemplo-1',
              antes: v.origen.direccion,
              despues: nueva,
              en: '2026-12-01 20:00:00',
            },
            llamada_oculta: false,
          },
        },
      }),
    );
    await page.goto('/driver');
    const franja = page.getByTestId('viaje-recogida-cambiada');
    await expect(franja).toBeVisible({ timeout: 45_000 });
    await franja.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(franja).toHaveScreenshot('driver-recogida-cambiada.png');
  });
});

/**
 * C-VIAJE-TERCERO (6 dic 2026, borrador aprobado por Richard): «Viaje para otra persona». Quien pide
 * elige para quién es el viaje, dónde la recogen y cómo paga; lo sigue con el código de la persona; la
 * persona sin app abre su enlace; y Driver ve la franja en la oferta y cobra antes de que suba. Datos
 * neutros (sin ciudades). Estas mismas capturas son las de la guía de Docs
 * (scripts/docs/capturas-viaje-tercero.mjs). El servidor lo cuida viajeTercero.test.ts.
 */
const ROSA = () => lugar('Rosa Pérez', 'Rose Miller');
const CODIGO_ENLACE = 'enlaceEjemploViajeParaOtraPersona0000000001';

function cotizacionEjemplo() {
  return {
    id: 'cotizacion-ejemplo-0001',
    servicio: 'carro',
    categoria: 'estandar',
    zona: { id: 'zona-ejemplo', nombre: lugar('Zona Ejemplo', 'Sample Zone') },
    moneda: 'USD',
    distanciaM: 5200,
    duracionS: 840,
    desglose: {
      base: 250,
      distancia: 150,
      tiempo: 50,
      ajusteMinimo: 0,
      dinamico: 0,
      cargoFijo: 0,
      redondeo: 0,
      total: 450,
    },
    total: 450,
    tarifaServicio: 0,
    venceEn: '2026-12-01 21:00:00',
    dePrueba: false,
    metodosPago: ['efectivo', 'tarjeta'],
    disponibles: { efectivo: true, tarjeta: true },
    opciones: [{ categoria: 'estandar', total: 450 }],
    saldoDivoox: null,
    regalo: null,
    multiplicadorPb: 10_000,
    paradasMaximas: 3,
  };
}

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard): las cuatro pantallas de «Motos y
 * carros cerca de ti», con la ubicación, los libres y los precios fijos. El mapa va tapado: lo que dice
 * su píldora se comprueba con palabras.
 */
test.describe('C-CANDADO-VISUAL · Motos y carros cerca de ti (C-CERCA-ANTES-DE-PEDIR)', () => {
  const PUNTO = { latitude: 25.7617, longitude: -80.1918 };
  const libres = (motos: number) => ({
    activo: true,
    moto: {
      abierto: true,
      cuantos: motos,
      minutos: motos ? 2 : null,
      puntos: motos ? [{ lat: 25.76325, lng: -80.19065 }] : [],
    },
    carro: {
      abierto: true,
      cuantos: 1,
      minutos: 5,
      puntos: [{ lat: 25.76975, lng: -80.18565 }],
    },
  });
  const precio = (servicio: string) => {
    const total = servicio === 'carro' ? 280 : 150;
    const e = cotizacionEjemplo();
    return {
      ...e,
      id: `cotizacion-ejemplo-${servicio}`,
      servicio,
      total,
      desglose: { ...e.desglose, distancia: 0, tiempo: 0, base: total, total },
      opciones: [{ categoria: 'estandar', total }],
    };
  };
  /** La cuenta, la ubicación y las respuestas fijas; con `destino`, el viaje ya escrito. */
  async function abrir(
    page: Page,
    request: import('@playwright/test').APIRequestContext,
    p: { motos: number; destino: boolean; ruta: string },
  ) {
    const c = await cuenta(request, 'cliente');
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation(PUNTO);
    await preparar(page, c);
    await page.addInitScript(
      ([id, borrador]) => localStorage.setItem(`tumbite.borrador.moto.${id}`, borrador),
      [
        c.id,
        JSON.stringify({
          recogida: lugar('Calle Ejemplo 100', '100 Sample Street'),
          recogidaLat: '25.7617',
          recogidaLng: '-80.1918',
          recogidaOrigen: 'manual',
          ...(p.destino
            ? {
                destino: lugar('Avenida Ejemplo 200', '200 Example Avenue'),
                destinoLat: '25.79',
                destinoLng: '-80.13',
              }
            : {}),
          metodo: 'efectivo',
        }),
      ] as const,
    );
    await page.route('**/datos/viajes/cerca**', (r) => r.fulfill({ json: libres(p.motos) }));
    await page.route('**/datos/viajes/cotizar', (r) =>
      r.fulfill({
        json: { cotizacion: precio((r.request().postDataJSON() as { servicio: string }).servicio) },
      }),
    );
    await page.goto(p.ruta);
  }

  test('cliente-cerca-portada', async ({ page, request }) => {
    await abrir(page, request, { motos: 4, destino: false, ruta: '/app' });
    const bloque = page.getByTestId('cerca-inicio');
    await expect(bloque).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('cerca-inicio-libres')).toContainText(
      lugar('4 motos y 1 carro', '4 motos and 1 car'),
    );
    await expect(page.getByTestId('mapa-cerca')).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(bloque).toHaveScreenshot('cliente-cerca-portada.png', {
      // Solo el mapa: `taparCliente` tapa el contenedor entero de la portada y no se compararía nada.
      mask: [...tapar(page), page.getByTestId('mapa-cerca')],
    });
  });

  test('cliente-cerca-moto', async ({ page, request }) => {
    await abrir(page, request, { motos: 4, destino: false, ruta: '/app/ride?servicio=moto' });
    await expect(page.getByTestId('cerca-pastilla')).toContainText('2 min', { timeout: 45_000 });
    await expect(page.getByTestId('cerca-selector')).toBeVisible();
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-cerca-moto.png', {
      mask: [...taparCliente(page), page.getByTestId('mapa-cerca')],
    });
  });

  test('cliente-cerca-elige', async ({ page, request }) => {
    await abrir(page, request, { motos: 4, destino: true, ruta: '/app/ride?servicio=moto' });
    await expect(page.getByTestId('como-ir-moto-precio')).toContainText('1', { timeout: 45_000 });
    await expect(page.getByTestId('como-ir-carro-precio')).toContainText('2', { timeout: 45_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-cerca-elige.png', {
      mask: [...taparCliente(page), page.getByTestId('mapa-cerca')],
    });
  });

  test('cliente-cerca-sin-motos', async ({ page, request }) => {
    await abrir(page, request, { motos: 0, destino: true, ruta: '/app/ride?servicio=moto' });
    await expect(page.getByTestId('cerca-ver-otro')).toContainText('2', { timeout: 45_000 });
    await expect(page.getByTestId('cerca-avisame')).toBeVisible();
    // Nunca cambia solo de servicio.
    await expect(page.getByTestId('como-ir-moto')).toHaveAttribute('aria-checked', 'true');
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-cerca-sin-motos.png', {
      mask: [...taparCliente(page), page.getByTestId('mapa-cerca')],
    });
  });
});

test.describe('C-CANDADO-VISUAL · Viaje para otra persona (C-VIAJE-TERCERO)', () => {
  test('cliente-tercero-elegir', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    await page.addInitScript(
      ([id, guardadas]) => localStorage.setItem(`divoox:viaje-para:${id}`, guardadas),
      [c.id, JSON.stringify([{ nombre: ROSA(), telefono: '' }])] as const,
    );
    await page.goto('/app/ride?servicio=carro');
    const chip = page.getByTestId('viaje-para-quien');
    await expect(chip).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-chip.png', { mask: taparCliente(page) });
    await chip.click();
    await expect(page.getByTestId('para-quien-persona-0')).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-hoja.png', { mask: taparCliente(page) });
    await page.getByTestId('para-quien-otra').click();
    await page.getByTestId('para-quien-nombre').fill(lugar('Luis Gómez', 'Liam Carter'));
    await page.getByTestId('para-quien-celular').fill(lugar('3055550199', '3055550199'));
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-formulario.png', {
      mask: taparCliente(page),
    });
  });

  test('cliente-tercero-pedir-y-pagar', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    await page.addInitScript(
      ([id, borrador]) => localStorage.setItem(`tumbite.borrador.carro.${id}`, borrador),
      [
        c.id,
        JSON.stringify({
          tercero: JSON.stringify({ nombre: ROSA(), telefono: '3055550123' }),
          recogida: lugar('Calle Ejemplo 100', '100 Sample Street'),
          recogidaLat: '25.7617',
          recogidaLng: '-80.1918',
          destino: lugar('Avenida Ejemplo 200', '200 Example Avenue'),
          destinoLat: '25.79',
          destinoLng: '-80.13',
          metodo: 'efectivo',
        }),
      ] as const,
    );
    await page.route('**/datos/viajes/cotizar', (r) =>
      r.fulfill({ json: { cotizacion: cotizacionEjemplo() } }),
    );
    await page.goto('/app/ride?servicio=carro');
    await expect(page.getByTestId('moto-precio')).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-pedir.png', { mask: taparCliente(page) });
    await page.getByTestId('pedir-boton').first().click();
    // C-MOVER-RECOGIDA: antes de pagar se confirma el pin de la recogida en el mapa.
    await page
      .getByTestId('punto-exacto-confirmar')
      .click({ timeout: 8_000 })
      .catch(() => undefined);
    await expect(page.getByTestId('pago-tercero-con-quien')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('pago-tercero-con-quien').click();
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-pago.png', { mask: taparCliente(page) });
  });

  test('cliente-tercero-en-curso', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    const viaje = {
      ...viajeEjemplo(),
      estado: 'en_curso',
      // C-INICIO-IMPOSIBLE-DE-OLVIDAR: sin código; quien pidió avisa si la persona no va.
      pin: null,
      pinRequerido: false,
      noAbordo: { puede: true, reportado: false },
      paraOtro: { nombre: ROSA(), conCelular: true },
    };
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({ json: { viaje, deudaPendiente: null, alerta: null } });
      return r.continue();
    });
    await page.goto('/app/ride?servicio=carro');
    const noAbordo = page.getByTestId('viaje-no-abordo');
    await expect(noAbordo).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('viaje-codigo')).toHaveCount(0);
    await noAbordo.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(page).toHaveScreenshot('cliente-tercero-en-curso.png', {
      mask: taparCliente(page),
    });
  });

  test('persona-tercero-enlace', async ({ page }) => {
    await preparar(page);
    await page.route(`**/datos/publico/viaje/${CODIGO_ENLACE}`, (r) =>
      r.fulfill({
        json: {
          viaje: {
            estado: 'asignado',
            servicio: 'carro',
            terminado: false,
            origen: lugar('Calle Ejemplo 100', '100 Sample Street'),
            destino: lugar('Avenida Ejemplo 200', '200 Example Avenue'),
            conductor: lugar('Carlos', 'Alex'),
            vehiculo: {
              marca: 'Toyota',
              modelo: 'Corolla',
              color: lugar('Gris', 'Gray'),
              placa: 'EJM0001',
            },
            ubicacion: null,
            paradas: [],
            paraTi: {
              nombre: ROSA().split(' ')[0],
              pidio: lugar('Ana', 'Emma'),
              pin: null,
              pagado: true,
              conductorFoto: false,
            },
          },
        },
      }),
    );
    await page.goto(`${en() ? '' : '/es'}/ride/${CODIGO_ENLACE}`);
    await expect(page.getByTestId('compartido-para-ti')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('compartido-codigo')).toHaveCount(0);
    await quieta(page);
    await expect(page).toHaveScreenshot('persona-tercero-enlace.png', { mask: tapar(page) });
  });

  /** Driver «conectado» con el estado real de la cuenta; solo la oferta y el viaje son de ejemplo. */
  async function driverConectado(page: Page) {
    await page.route('**/datos/repartidor/estado', async (r) => {
      const real = await r.fetch();
      const json = (await real.json()) as Record<string, unknown>;
      return r.fulfill({ json: { ...json, conectado: true, activo: null } });
    });
    await page.route('**/datos/repartidor/ofertas', (r) => r.fulfill({ json: { ofertas: [] } }));
  }

  test('driver-tercero-oferta', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await driverConectado(page);
    await page.route('**/datos/conductor/operaciones/actual', (r) =>
      r.fulfill({ json: { operacion: null } }),
    );
    await page.route('**/datos/conductor/operaciones/ofertas', (r) =>
      r.fulfill({
        json: {
          ofertas: [
            {
              operacionId: VIAJE_EJEMPLO,
              gananciaCentavos: 450,
              comisionDivoox: 0,
              moneda: 'USD',
              expiraEn: '2026-12-01T20:10:00.000Z',
              segundosRestantes: 30,
              origen: lugar('Calle Ejemplo 100', '100 Sample Street'),
              destino: lugar('Avenida Ejemplo 200', '200 Example Avenue'),
              recogidaM: 1100,
              viajeM: 5200,
              viajeS: 840,
              metodoPago: 'efectivo',
              servicioId: 'carro',
              categoria: 'estandar',
              regaloDivoox: 0,
              saldoDivoox: 0,
              enMano: null,
              partes: null,
              paraOtro: {
                nombre: ROSA().split(' ')[0],
                pagado: false,
                cobrarEfectivo: true,
                pide: lugar('Ana', 'Emma'),
              },
            },
          ],
        },
      }),
    );
    await page.goto('/driver');
    const franja = page.getByTestId('oferta-viaje-tercero');
    await expect(franja).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    await expect(page.getByTestId('oferta-viaje')).toHaveScreenshot('driver-tercero-oferta.png', {
      mask: tapar(page),
    });
  });

  test('driver-tercero-recogida', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await driverConectado(page);
    const v = viajeEjemplo();
    await page.route('**/datos/conductor/operaciones/actual', (r) =>
      r.fulfill({
        json: {
          operacion: {
            id: VIAJE_EJEMPLO,
            servicio_id: 'carro',
            version: 3,
            estado: 'conductor_llego',
            origen_direccion: v.origen.direccion,
            destino_direccion: v.destino.direccion,
            origen_lat: v.origen.lat,
            origen_lng: v.origen.lng,
            destino_lat: v.destino.lat,
            destino_lng: v.destino.lng,
            pasajeros: 1,
            metodo_pago: 'efectivo',
            intentos_pin: 0,
            pin_requerido: 0,
            abordaje_confirmado: true,
            llegada: { lat: v.origen.lat, lng: v.origen.lng, lejos: false, enPunto: true },
            llego_en: '2026-12-01 20:00:00',
            segundos_esperando: 30,
            espera_gratis_s: 300,
            intentos_pin_quedan: 3,
            total: 450,
            moneda: 'USD',
            pasajero: ROSA().split(' ')[0],
            cobrar_en_mano: 450,
            regalo_divoox: 0,
            saldo_divoox: 0,
            tarifa_servicio: 0,
            comision_divoox: 0,
            referencia: null,
            en_mano: null,
            partes: null,
            efectivo_confirmado: null,
            precio_zona: 0,
            paradas: [],
            espera_parada_gratis_s: 120,
            menor_nombre: null,
            viaje_fijo: 0,
            mensajesSinLeer: 0,
            ultimoMensaje: null,
            destino_cambiado: null,
            paraOtro: { nombre: ROSA().split(' ')[0], pagado: false, cobrarEfectivo: true },
            pide_nombre: lugar('Ana', 'Emma'),
            efectivo_cobrado: false,
            pago_movil_estado: null,
          },
        },
      }),
    );
    await page.goto('/driver');
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: sin código y sin mapa; quién viaja y cómo paga, en los detalles.
    await expect(page.getByTestId('viaje-sin-iniciar')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('viaje-escribir-codigo')).toHaveCount(0);
    await page.getByTestId('viaje-pendiente').click();
    const caja = page.getByTestId('viaje-tercero');
    await expect(caja).toBeVisible({ timeout: 45_000 });
    await page.getByTestId('viaje-tercero-cobre').click();
    await caja.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(page).toHaveScreenshot('driver-tercero-recogida.png', { mask: tapar(page) });
  });
});

/**
 * C-MAPA-SIN-SENAL (6 dic 2026): la tarjeta «Descarga el mapa de tu zona para no perderte sin señal»
 * del inicio de Driver al conectarse, y los mismos pasos en Ayuda → «Mapa sin señal». Sin ciudades:
 * la zona la marca el conductor en Google Maps. De estas referencias salen las capturas de Docs
 * (scripts/docs/capturas-mapa-sin-senal.mjs).
 */
/**
 * Una cuenta recién creada no tiene ciudad ni contestó el aviso de IA: «¿Dónde vives?» y «Cómo
 * revisamos tus documentos» taparían el inicio (como en neutro.mjs y capturas-tarifa-servicio.mjs).
 */
async function conCiudad(
  p: Page,
  request: import('@playwright/test').APIRequestContext,
  c: { token: string },
) {
  const r = await request.post('/datos/conductor/aviso-ia', {
    headers: { authorization: `Bearer ${c.token}` },
    data: { acepto: true, plataforma: 'web', desde: 'aviso' },
  });
  expect(r.ok(), await r.text()).toBe(true);
  await p.addInitScript(() => {
    const leer = Storage.prototype.getItem;
    Storage.prototype.getItem = function (llave: string) {
      if (String(llave).startsWith('divoox.lugar-preguntado.')) return '1';
      return leer.call(this, llave);
    };
  });
  await p.route('**/datos/cuentas/lugar', async (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const real = await r.fetch();
    const d = (await real.json()) as Record<string, unknown>;
    return r.fulfill({ response: real, json: { ...d, falta: false } });
  });
}

test.describe('C-CANDADO-VISUAL · Mapa sin señal (C-MAPA-SIN-SENAL)', () => {
  test('driver-mapa-sin-senal', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await conCiudad(page, request, c);
    // Conectado, como queda al tocar «Conectarse»: se toma el estado real y solo se enciende.
    await page.route('**/datos/repartidor/estado', async (r) => {
      const real = await r.fetch();
      const d = (await real.json()) as Record<string, unknown>;
      await r.fulfill({ response: real, json: { ...d, conectado: true } });
    });
    await page.goto('/driver');
    await expect(page.getByTestId('mapa-sin-senal')).toBeVisible({ timeout: 45_000 });
    await quieta(page);
    const tarjeta = page.getByTestId('mapa-sin-senal');
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('driver-mapa-sin-senal.png');
    // Se cierra con la X y no vuelve al recargar.
    await page.getByTestId('mapa-sin-senal-cerrar').click();
    await expect(page.getByTestId('mapa-sin-senal')).toHaveCount(0);
    await page.reload();
    await menuDriverCargado(page);
    await quieta(page);
    await expect(page.getByTestId('mapa-sin-senal')).toHaveCount(0);
  });

  test('driver-ayuda-mapa-sin-senal', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await conCiudad(page, request, c);
    await page.goto('/driver');
    await irAPestanaDriver(page, 'cuenta');
    await page.getByText(en() ? 'Help' : 'Ayuda', { exact: true }).click();
    await page.getByTestId('ayuda-mapa-sin-senal').click({ timeout: 30_000 });
    const pasos = page.getByTestId('ayuda-mapa-sin-senal-pasos');
    await expect(pasos).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(pasos).toHaveScreenshot('driver-ayuda-mapa-sin-senal.png');
  });
});

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard): el conductor empieza aunque no lo dejen entrar hasta
 * el punto del mapa (universidades, residencias, conjuntos). El pasajero avisa con «Voy a la entrada» y
 * «Estoy afuera», y ve el precio desde el punto real si empieza a más de 1 km. Desde
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) no hay código: Driver marca «Llegué» en la entrada y ve
 * «Viaje sin iniciar», sin mapa, hasta que inicia. Datos neutros (sin ciudades). Estas mismas capturas son
 * las de la guía de Docs (scripts/docs/capturas-pin-mata-mapa.mjs). El servidor lo cuida
 * pinMataMapa.test.ts.
 */
function viajeEnLaEntrada(recogidaReal: object | null = null) {
  return {
    ...viajeEjemplo(),
    // C-DISTANCIA-POR-PAIS: en inglés, Estados Unidos (millas); en español, kilómetros.
    pais: lugar('VE', 'US'),
    servicio: 'moto',
    categoria: 'estandar',
    estado: 'asignado',
    pin: null,
    pinRequerido: false,
    recogidaReal,
    origen: {
      direccion: lugar('Universidad Ejemplo, salón 12', 'Sample University, room 12'),
      lat: 25.7617,
      lng: -80.1918,
    },
    conductor: {
      ...viajeEjemplo().conductor,
      vehiculo: {
        tipo: 'moto',
        marca: 'Yamaha',
        modelo: 'NMAX',
        color: lugar('Negro', 'Black'),
        placa: 'EJM0002',
      },
      llegadaMin: 2,
    },
  };
}

test.describe('C-CANDADO-VISUAL · El PIN mata el mapa (C-PIN-MATA-MAPA)', () => {
  test('cliente-pin-entrada', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    let recogida: object | null = null;
    let enCurso: object = {};
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({
          json: {
            viaje: { ...viajeEnLaEntrada(recogida), ...enCurso },
            deudaPendiente: null,
            alerta: null,
          },
        });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/aviso-conductor`))
        return r.fulfill({ json: { ok: true } });
      return r.continue();
    });
    await page.goto('/app/ride?servicio=moto');
    const avisar = page.getByTestId('viaje-avisar-conductor');
    await expect(avisar).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('viaje-codigo')).toHaveCount(0);
    await page.getByTestId('viaje-estoy-afuera').click();
    await expect(page.getByTestId('viaje-aviso-enviado')).toBeVisible({ timeout: 30_000 });
    const tarjeta = avisar.locator('xpath=..');
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-pin-entrada.png', { mask: tapar(page) });
    // Lejos del punto (más de 1 km): el precio desde aquí, antes de empezar.
    recogida = { totalActual: 1450, totalNuevo: 1690, distanciaM: 1400 };
    await page.reload();
    const real = page.getByTestId('viaje-recogida-real');
    await expect(real).toBeVisible({ timeout: 45_000 });
    await real.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(real.locator('xpath=..')).toHaveScreenshot('cliente-recogida-real.png', {
      mask: tapar(page),
    });
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: el conductor inició lejos: «¿Ya vas en el viaje?».
    recogida = null;
    enCurso = {
      estado: 'en_curso',
      confirmarViaje: { distanciaM: 1400 },
      noAbordo: { puede: true, reportado: false },
    };
    await page.reload();
    const confirmar = page.getByTestId('viaje-confirmar-viaje');
    await expect(confirmar).toBeVisible({ timeout: 45_000 });
    await expect(confirmar).toContainText(lugar('1,4 km', '0.9 mi'));
    await expect(page.getByTestId('viaje-no-abordo')).toHaveCount(0);
    // Fija arriba: a la vista sin deslizar, con sus dos botones.
    await expect(page.getByTestId('viaje-confirmar-viaje-no')).toBeInViewport({ ratio: 1 });
    await quieta(page);
    await expect(confirmar.locator('xpath=..')).toHaveScreenshot('cliente-confirmar-viaje.png', {
      mask: tapar(page),
    });
    // Letra del sistema al doble (con el tope de cada texto, como en el teléfono) en un celular pequeño:
    // los dos botones enteros, uno debajo del otro, sin texto cortado.
    await page.setViewportSize({ width: 320, height: 480 });
    await page.evaluate(() => {
      const textos = [...document.querySelectorAll<HTMLElement>('[data-tope-letra]')].map((el) => {
        const cs = getComputedStyle(el);
        const crece = Math.min(2, Number(el.dataset.topeLetra));
        return [el, parseFloat(cs.fontSize) * crece, parseFloat(cs.lineHeight) * crece] as const;
      });
      for (const [el, letra, linea] of textos) {
        el.style.fontSize = `${letra}px`;
        if (linea) el.style.lineHeight = `${linea}px`;
      }
    });
    const si = page.getByTestId('viaje-confirmar-viaje-si');
    const no = page.getByTestId('viaje-confirmar-viaje-no');
    for (const b of [si, no]) {
      await expect(b).toBeInViewport({ ratio: 1 });
      expect(
        await b.evaluate((el) =>
          [el, ...el.querySelectorAll('*')].every(
            (x) => x.scrollWidth <= x.clientWidth + 1 || !x.clientWidth,
          ),
        ),
      ).toBe(true);
    }
    const [cajaSi, cajaNo] = [await si.boundingBox(), await no.boundingBox()];
    expect(cajaNo!.y).toBeGreaterThanOrEqual(cajaSi!.y + cajaSi!.height);
  });

  test('driver-pin-lejos', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    const v = viajeEnLaEntrada();
    await page.route('**/datos/conductor/operaciones/actual', (r) =>
      r.fulfill({
        json: {
          operacion: {
            id: VIAJE_EJEMPLO,
            servicio_id: 'moto',
            version: 2,
            estado: 'conductor_llego',
            origen_direccion: v.origen.direccion,
            destino_direccion: v.destino.direccion,
            origen_lat: v.origen.lat,
            origen_lng: v.origen.lng,
            destino_lat: v.destino.lat,
            destino_lng: v.destino.lng,
            pasajeros: 1,
            metodo_pago: 'efectivo',
            intentos_pin: 0,
            pin_requerido: 0,
            llegada: { lat: 25.7655, lng: v.origen.lng, lejos: true, enPunto: false },
            llego_en: '2026-12-01 20:00:00',
            segundos_esperando: 30,
            espera_gratis_s: 300,
            intentos_pin_quedan: 5,
            total: 1450,
            moneda: 'USD',
            pasajero: lugar('Ana', 'Emma'),
            cobrar_en_mano: 1450,
            regalo_divoox: 0,
            saldo_divoox: 0,
            tarifa_servicio: 0,
            comision_divoox: 0,
            referencia: null,
            en_mano: null,
            partes: null,
            efectivo_confirmado: null,
            precio_zona: 0,
            paradas: [],
            espera_parada_gratis_s: 120,
            menor_nombre: null,
            viaje_fijo: 0,
            mensajesSinLeer: 1,
            ultimoMensaje: null,
            destino_cambiado: null,
          },
        },
      }),
    );
    await page.goto('/driver');
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: sin mapa ni ruta, con el punto de recogida a un toque.
    await expect(page.getByTestId('viaje-sin-iniciar')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('viaje-mapa')).toHaveCount(0);
    await expect(page.getByTestId('viaje-ver-punto')).toBeVisible();
    await expect(page.getByTestId('viaje-iniciar')).toBeVisible();
    await quieta(page);
    await expect(page).toHaveScreenshot('driver-pin-lejos.png', { mask: tapar(page) });
  });
});

// C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): sin código, con el viaje en curso, el pasajero
// puede avisar «No estoy en el vehículo».
test.describe('C-CANDADO-VISUAL · Viaje sin código (C-VIAJE-SIN-PIN)', () => {
  test('cliente-no-abordo', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    const viaje = {
      ...viajeEjemplo(),
      servicio: 'moto',
      estado: 'en_curso',
      pin: null,
      pinRequerido: false,
      noAbordo: { puede: true, reportado: false },
    };
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({ json: { viaje, deudaPendiente: null, alerta: null } });
      return r.continue();
    });
    await page.goto('/app/ride?servicio=moto');
    const tarjeta = page.getByTestId('viaje-no-abordo');
    await expect(tarjeta).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('viaje-codigo')).toHaveCount(0);
    await tarjeta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(tarjeta).toHaveScreenshot('cliente-no-abordo.png', { mask: tapar(page) });
  });
});

test('C-ESPERA-CON-TOPE · un marco que nunca calla la red no cuelga la captura', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'chico-es', 'es de la herramienta: basta una vez');
  test.setTimeout(30_000);
  await page.route('http://prueba.test/**', (r) => {
    const url = r.request().url();
    if (url.endsWith('/pagina'))
      return r.fulfill({
        contentType: 'text/html',
        body: `<button onclick="const f=document.createElement('iframe');f.src='/marco';document.body.append(f)">x</button>`,
      });
    if (url.endsWith('/marco'))
      return r.fulfill({ contentType: 'text/html', body: `<script>fetch('/nunca')</script>` });
    return undefined; // «/nunca» jamás se contesta.
  });
  await page.goto('http://prueba.test/pagina');
  await redQuieta(page);
  await page.getByRole('button').click();
  await expect(page.locator('iframe')).toHaveCount(1);
  await redQuieta(page, 2_000);
  // Y ninguna prueba visual puede volver a esperar el silencio sin tope.
  for (const f of ['candadoVisual.spec.ts', 'superadmin.spec.ts'])
    expect(readFileSync(join(__dirname, f), 'utf8')).not.toMatch(/\.waitForLoadState\(/);
});

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes): el «Recibo de viaje» que se entrega al
 * pasajero. La pregunta «¿Quieres tu recibo?» al terminar, los botones del recibo en «Mis viajes», el
 * código QR de «Entregar recibo» en Driver y la página pública del recibo. Datos fijos y neutros (sin
 * ciudad ni datos reales): el servidor lo cuida reciboViaje.test.ts. Estas mismas capturas son las de
 * las guías de Docs (scripts/docs/capturas-recibo-viaje.mjs).
 */
const CODIGO_RECIBO = 'reciboEjemplo0000000000000000000000000000001';
function reciboEjemplo() {
  const v = viajeEjemplo();
  return {
    id: VIAJE_EJEMPLO,
    servicio: 'carro',
    categoria: 'estandar',
    estado: 'terminado',
    metodoPago: 'efectivo',
    origen: v.origen.direccion,
    destino: v.destino.direccion,
    fecha: '2026-12-01 19:40:00',
    zonaHoraria: 'America/New_York',
    pais: en() ? 'US' : 'CO',
    total: 1450,
    moneda: 'USD',
    regalo: { codigo: 'EJEMPLO', monto: 200 },
    saldoDivoox: 0,
    desglose: { base: 300, distancia: 780, tiempo: 370, total: 1450 },
    enManoLocal: null,
    propina: 0,
    distanciaM: 9000,
    duracionS: 780,
    conductor: {
      nombre: v.conductor.nombre,
      deConfianza: false,
      vehiculo: v.conductor.vehiculo,
    },
    puntos: null,
    paradas: [],
  };
}
const entregaEjemplo = (mas: Record<string, unknown> = {}) => ({
  terminado: true,
  canal: null,
  siempre: false,
  enviado: false,
  tieneCorreo: true,
  correo: en() ? 'e***@example.com' : 'a***@ejemplo.com',
  preguntar: true,
  ...mas,
});

test.describe('C-CANDADO-VISUAL · Recibo de viaje (C-RECIBO-VIAJE)', () => {
  test('cliente-recibo-pregunta', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}`))
        return r.fulfill({
          json: {
            viaje: { ...viajeEjemplo(), estado: 'terminado' },
            deudaPendiente: null,
            alerta: null,
          },
        });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/recibo/entrega`))
        return r.fulfill({ json: entregaEjemplo() });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/recibo/enviar`))
        return r.fulfill({
          json: { enviado: true, correo: entregaEjemplo().correo, recordado: false },
        });
      return r.continue();
    });
    await page.goto('/app/ride?servicio=carro');
    const pregunta = page.getByTestId('recibo-pregunta');
    await expect(pregunta).toBeVisible({ timeout: 45_000 });
    await pregunta.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(pregunta).toHaveScreenshot('cliente-recibo-pregunta.png');
    await page.getByTestId('recibo-por-correo').click();
    const enviado = page.getByTestId('recibo-enviado');
    await expect(enviado).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(enviado).toHaveScreenshot('cliente-recibo-enviado.png');
  });

  test('cliente-recibo-acciones', async ({ page, request }) => {
    const c = await cuenta(request, 'cliente');
    await preparar(page, c);
    const r0 = reciboEjemplo();
    await page.route('**/datos/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/viajes/historial'))
        return r.fulfill({
          json: {
            viajes: [
              {
                id: r0.id,
                servicio: r0.servicio,
                categoria: r0.categoria,
                estado: r0.estado,
                origen: r0.origen,
                destino: r0.destino,
                total: r0.total,
                moneda: r0.moneda,
                metodoPago: r0.metodoPago,
                saldoDivoox: 0,
                creadoEn: r0.fecha,
                puntos: null,
                conductor: r0.conductor.nombre,
                deConfianza: false,
                regalo: r0.regalo,
              },
            ],
            siguiente: null,
          },
        });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/recibo`))
        return r.fulfill({ json: { recibo: r0, ayuda: [] } });
      if (u.endsWith(`/datos/viajes/${VIAJE_EJEMPLO}/recibo/entrega`))
        return r.fulfill({ json: entregaEjemplo({ preguntar: false }) });
      return r.continue();
    });
    await page.goto('/app/rides');
    await page.getByTestId(`viaje-opciones-${VIAJE_EJEMPLO}`).click({ timeout: 45_000 });
    await page.getByTestId('viaje-opcion-recibo').click();
    const acciones = page.getByTestId('recibo-acciones');
    await expect(acciones).toBeVisible({ timeout: 30_000 });
    const recibo = page.getByTestId('recibo-viaje');
    await acciones.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(recibo).toHaveScreenshot('cliente-recibo-acciones.png', { mask: tapar(page) });
  });

  test('driver-entregar-recibo', async ({ page, request }) => {
    const c = await cuenta(request, 'repartidor');
    await preparar(page, c);
    await page.route('**/datos/conductor/viajes/**', (r) => {
      const u = r.request().url();
      if (u.includes('/datos/conductor/viajes/historial'))
        return r.fulfill({
          json: {
            viajes: [
              {
                id: VIAJE_EJEMPLO,
                servicio: 'carro',
                categoria: 'estandar',
                estado: 'terminado',
                destino: viajeEjemplo().destino.direccion,
                total: 1450,
                moneda: 'USD',
                metodoPago: 'efectivo',
                creadoEn: '2026-12-01 19:40:00',
              },
            ],
            siguiente: null,
            objetosOlvidados: [],
          },
        });
      if (u.endsWith(`/datos/conductor/viajes/${VIAJE_EJEMPLO}/recibo`))
        return r.fulfill({
          json: {
            recibo: {
              total: 1450,
              moneda: 'USD',
              propina: 0,
              metodoPago: 'efectivo',
              distanciaM: 9000,
              duracionS: 780,
              origen: viajeEjemplo().origen.direccion,
              destino: viajeEjemplo().destino.direccion,
              saldoEnRevision: null,
            },
          },
        });
      if (u.endsWith(`/datos/conductor/viajes/${VIAJE_EJEMPLO}/recibo/enlace`))
        return r.fulfill({
          json: {
            url: `https://divoox.com/${en() ? '' : 'es/'}receipt/${CODIGO_RECIBO}`,
            pdf: `https://divoox.com/datos/recibos/${CODIGO_RECIBO}/pdf`,
          },
        });
      return r.continue();
    });
    // La cuenta de esta prueba es nueva y su registro está sin terminar. Driver pinta «Mis viajes» a la
    // vista y, cuando llega «qué te falta», lo pliega en «Más opciones»: la fila se quita de la pantalla
    // justo cuando la prueba la toca (así falló en el tren 17). Esta prueba es del recibo, no del
    // registro: se le contesta que no falta nada y la fila se queda en su sitio desde el principio.
    await page.route('**/datos/conductor/que-te-falta', (r) =>
      r.fulfill({ json: { faltas: [], enEspera: false } }),
    );
    const historial = page.waitForResponse((r) =>
      r.url().includes('/datos/conductor/viajes/historial'),
    );
    await page.goto('/driver');
    await irAPestanaDriver(page, 'cuenta');
    await page
      .getByText(en() ? 'My details and vehicle' : 'Mis datos y vehículo', { exact: true })
      .first()
      .click({ timeout: 30_000 });
    await page
      .getByText(en() ? 'My rides' : 'Mis viajes', { exact: true })
      .first()
      .click({ timeout: 30_000 });
    // La lista ya pidió sus viajes y trae el de ejemplo antes de tocarlo.
    await historial;
    const lista = page.getByTestId('mis-viajes-conductor');
    const fila = lista.getByText(viajeEjemplo().destino.direccion);
    await expect(fila).toBeVisible({ timeout: 30_000 });
    await fila.click();
    await page.getByTestId('entregar-recibo-abrir').click({ timeout: 30_000 });
    const qr = page.getByTestId('entregar-recibo-qr');
    await expect(qr).toBeVisible({ timeout: 30_000 });
    await qr.scrollIntoViewIfNeeded();
    await quieta(page);
    await expect(qr).toHaveScreenshot('driver-entregar-recibo.png');
  });

  test('sitio-recibo-viaje', async ({ page }) => {
    await preparar(page);
    await page.route(`**/datos/recibos/${CODIGO_RECIBO}`, (r) =>
      r.fulfill({ json: { recibo: reciboEjemplo() } }),
    );
    await page.goto(`${en() ? '' : '/es'}/receipt/${CODIGO_RECIBO}`);
    await expect(page.getByTestId('recibo-viaje')).toBeVisible({ timeout: 45_000 });
    // La página entera del recibo (con «Descargar PDF» e «Imprimir»), de una sola vez.
    const pagina = page.locator('main.recibo-viaje');
    await enteraEnPantalla(page, pagina);
    await quieta(page);
    await expect(pagina).toHaveScreenshot('sitio-recibo-viaje.png');
  });
});
