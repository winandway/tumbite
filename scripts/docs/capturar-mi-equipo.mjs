/* global document, window, getComputedStyle */
// C-ESTADO-MIEMBRO (2 dic 2026): las capturas de Docs de «Mi equipo» del Gerente, sacadas de la pantalla
// REAL de Driver en la web (un sitio de pruebas o una vista previa), con datos neutros fijos (la
// respuesta del servidor se fija aquí, como en el candado visual). Celular de 375 px a 2x → 750 × 1624.
// Uso: node scripts/docs/capturar-mi-equipo.mjs <https://sitio-de-pruebas> <carpeta-de-salida>
// (con SOLO_CLIENTES=1, solo la de «Clientes de tu ciudad»; sirve con el servidor local del recorrido).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// C-AVISO-IA-UNICO: la versión vigente del aviso de IA (con otra, Driver lo vuelve a mostrar).
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(
    join(import.meta.dirname, '..', '..', 'packages', 'compartido', 'src', 'avisoIaVersion.ts'),
    'utf8',
  ),
)?.[1];

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-mi-equipo.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com(?!.*staging)/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

// C-CAPTURAS-POR-IDIOMA: en inglés, ejemplos de Estados Unidos (Novi, Michigan); en español, El Vigía.
const centro = (en) => (en ? { lat: 42.4806, lng: -83.4755 } : { lat: 8.6219, lng: -71.6506 });
const datos = (en) => {
  const c = centro(en);
  const persona = (id, extra) => ({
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
    vistoEn: '2026-12-01 18:00:00',
    ...extra,
  });
  return {
    codigo: 'EJEMPLO01',
    enlace: 'https://divoox.com/join/EJEMPLO01',
    ganado: 0,
    invitados: [],
    equipo: {
      nombre: en ? 'Sample Team' : 'Equipo Ejemplo',
      codigo: 'EJEMPLO01',
      enlace: 'https://divoox.com/join/EJEMPLO01',
      ciudad: en ? 'Sample City' : 'Ciudad Ejemplo',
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
          nombre: en ? 'Alex Example' : 'Ana Ejemplo',
          vehiculo: { tipo: 'carro', placa: 'EJE123', marca: 'Toyota', modelo: 'Corolla' },
          ubicacion: { lat: c.lat + 0.004, lng: c.lng - 0.006 },
          aprobado: true,
          conectado: true,
          puede: true,
          hechos: 6,
          carreras: 12,
          activo: true,
        }),
        persona('p-falta-on', {
          nombre: en ? 'Ben Sample' : 'Beto Muestra',
          vehiculo: {
            tipo: 'moto',
            placa: 'MOT45',
            marca: 'Motos Divoox',
            modelo: 'M150',
          },
          ubicacion: { lat: c.lat - 0.005, lng: c.lng + 0.004 },
          conectado: true,
          faltan: [
            { clave: 'documento', quien: 'conductor' },
            { clave: 'vehiculo_aprobado', quien: 'equipo' },
          ],
        }),
        persona('p-falta-off', {
          nombre: en ? 'Cleo Demo' : 'Carla Demo',
          vehiculo: {
            tipo: 'carro',
            placa: 'DEM789',
            marca: 'Chevrolet',
            modelo: en ? 'Malibu' : 'Aveo',
          },
          faltan: [{ clave: 'telefono', quien: 'conductor' }],
        }),
      ],
      comercios: [],
      // C-CLIENTES-CIUDAD-SIN-NOMBRE: quien llegó sin el código del Gerente sale con su alias.
      clientes: {
        total: 3,
        confirmaron: 1,
        conPrimerViaje: 1,
        porRecordar: { celular: 2, viaje: 2 },
        lista: [
          {
            id: 'C-48213',
            alias: 'C-48213',
            nombre: 'Cliente C-48213',
            invitadoPorTi: false,
            celularConfirmado: true,
            primerViaje: true,
            desde: '2026-12-01 10:00:00',
          },
          {
            id: 'C-30957',
            alias: 'C-30957',
            nombre: 'Cliente C-30957',
            invitadoPorTi: false,
            celularConfirmado: false,
            primerViaje: false,
            desde: '2026-12-01 11:00:00',
          },
          {
            id: 'C-71604',
            alias: 'C-71604',
            nombre: 'Cliente C-71604',
            invitadoPorTi: false,
            celularConfirmado: false,
            primerViaje: false,
            desde: '2026-12-01 12:00:00',
          },
        ],
      },
    },
  };
};

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const r = await fetch(`${base}/datos/cuentas/registro`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: idioma === 'en' ? 'Alex Turner' : 'Carlos Rivera',
      correo: `captura.equipo.${Date.now().toString(36)}@recorrido.test`,
      clave: `Clave-${Math.random().toString(36).slice(2)}9`,
      rol: 'repartidor',
      idioma,
    }),
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  // Con su ciudad (si no, Driver pide elegirla antes de todo). Ciudad de ejemplo de EE. UU.
  const ciudad = await fetch(`${base}/datos/conductor/ciudad`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({ zonaId: 'US-MI-DETROIT' }),
  });
  if (!ciudad.ok) throw new Error(`ciudad: ${ciudad.status} ${await ciudad.text()}`);
  // Y su lugar (si no, la app pregunta «¿Dónde vives?» antes de todo).
  const lugar = await fetch(`${base}/datos/cuentas/lugar`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({
      lugar: {
        pais: 'US',
        estado: 'MI',
        municipio: 'Wayne',
        ciudad: 'Detroit',
        lugarId: 'gn:4990729',
        lat: 42.3314,
        lng: -83.0458,
      },
    }),
  });
  if (!lugar.ok) throw new Error(`lugar: ${lugar.status} ${await lugar.text()}`);
  // El aviso de la revisión con IA, ya contestado (si no, Driver lo muestra antes de todo).
  const ia = await fetch(`${base}/datos/conductor/aviso-ia`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${d.token}` },
    body: JSON.stringify({
      acepto: true,
      plataforma: 'web',
      desde: 'aviso',
      aviso: VERSION_AVISO_IA,
    }),
  });
  if (!ia.ok) throw new Error(`aviso IA: ${ia.status} ${await ia.text()}`);
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  // El reloj fijo (para el «hace X») congela el fundido de los cuadros del mapa: se muestran de una.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = '.leaflet-tile{opacity:1!important}';
      document.head.appendChild(s);
    });
  });
  await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, d.token, d.usuario.id],
  );
  await page.route('**/datos/repartidor/invitaciones', (x) =>
    x.fulfill({ json: datos(idioma === 'en') }),
  );
  await page.goto(`${base}/driver/equipo`);
  // Si pide su lugar (cuenta recién creada), «Ahora no» y de vuelta a «Mi equipo».
  const ahoraNo = page.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 8_000 }).catch(() => false)) {
    await ahoraNo.click();
    await page.goto(`${base}/driver/equipo`);
  }
  await page
    .getByTestId('equipo-gente')
    .waitFor({ state: 'visible', timeout: 60_000 })
    .catch(async (e) => {
      await page.screenshot({ path: join(salida, `fallo-${idioma}.png`) });
      throw e;
    });
  // SOLO_CLIENTES=1: solo la captura de «Clientes de tu ciudad» (sin el mapa, que pide su llave).
  if (!process.env.SOLO_CLIENTES) {
    await page.getByTestId('equipo-abrir-p-falta-on').click({ force: true });
    await page.getByTestId('equipo-ficha-p-falta-on').waitFor({ state: 'visible' });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    // Las tres cifras de arriba y la lista con la ficha abierta: lo que el Gerente ve al abrir «Mi equipo».
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="equipo-con-pendientes"]');
      if (el) window.scrollBy(0, el.getBoundingClientRect().top - 16);
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(salida, `invitar-mi-equipo-${idioma}.png`) });
    // C-EQUIPO-CONTACTAR: el mapa de los conectados con la ficha de quien se tocó.
    const mapa = page.getByTestId('equipo-mapa');
    await mapa.scrollIntoViewIfNeeded();
    // Que se vean las calles (no un recuadro gris): se espera a que carguen los cuadros del mapa.
    await page
      .waitForFunction(
        () =>
          document.querySelectorAll('.leaflet-tile-loaded').length >= 4 ||
          document.querySelectorAll('[data-testid="equipo-mapa"] img[src*="googleapis"]').length >
            0,
        undefined,
        { timeout: 30_000 },
      )
      .catch(() => console.warn('el mapa no cargó sus calles'));
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="equipo-mapa"]');
      if (el) window.scrollBy(0, el.getBoundingClientRect().top - 16);
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(salida, `mi-equipo-mapa-${idioma}.png`) });
    // Los filtros y el botón «Pedirle que se conecte» de quien está desconectado.
    await page.getByTestId('equipo-filtro-carros').click({ force: true });
    // La pantalla se desplaza dentro de su propia caja (no la ventana): se sube al título «Tu gente».
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="equipo-filtro-carros"]');
      if (!el) return;
      el.scrollIntoView({ block: 'start' });
      let caja = el.parentElement;
      while (
        caja &&
        !(
          caja.scrollHeight > caja.clientHeight + 4 &&
          getComputedStyle(caja).overflowY !== 'visible'
        )
      )
        caja = caja.parentElement;
      (caja ?? window).scrollBy(0, -170);
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(salida, `mi-equipo-filtros-${idioma}.png`) });
    await page.getByTestId('equipo-filtro-todos').click({ force: true });
  }
  // Desde el título «Clientes de tu ciudad»: las cifras, los dos botones de recordatorio y la lista.
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="equipo-clientes"]');
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    let caja = el.parentElement;
    while (
      caja &&
      !(caja.scrollHeight > caja.clientHeight + 4 && getComputedStyle(caja).overflowY !== 'visible')
    )
      caja = caja.parentElement;
    (caja ?? window).scrollBy(0, -16);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(salida, `mi-equipo-clientes-${idioma}.png`) });
  await ctx.close();
  console.log(`listo: ${idioma}`);
}
await navegador.close();
