/* global document, window */
// C-ESTADO-MIEMBRO (2 dic 2026): las capturas de Docs de «Mi equipo» del Gerente, sacadas de la pantalla
// REAL de Driver en la web (un sitio de pruebas o una vista previa), con datos neutros fijos (la
// respuesta del servidor se fija aquí, como en el candado visual). Celular de 375 px a 2x → 750 × 1624.
// Uso: node scripts/docs/capturar-mi-equipo.mjs <https://sitio-de-pruebas> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-mi-equipo.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com(?!.*staging)/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

const datos = (en) => {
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
          aprobado: true,
          conectado: true,
          puede: true,
          hechos: 6,
          carreras: 12,
          activo: true,
        }),
        persona('p-falta-on', {
          nombre: en ? 'Ben Sample' : 'Beto Muestra',
          conectado: true,
          faltan: [
            { clave: 'documento', quien: 'conductor' },
            { clave: 'vehiculo_aprobado', quien: 'equipo' },
          ],
        }),
        persona('p-falta-off', {
          nombre: en ? 'Cleo Demo' : 'Carla Demo',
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
            nombre: en ? 'Dana Example' : 'Dora Ejemplo',
            celularConfirmado: true,
            primerViaje: true,
            desde: '2026-12-01 10:00:00',
          },
          {
            id: 'cl-2',
            nombre: en ? 'Eli Sample' : 'Eva Muestra',
            celularConfirmado: false,
            primerViaje: false,
            desde: '2026-12-01 11:00:00',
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
    body: JSON.stringify({ acepto: true, plataforma: 'web', desde: 'aviso' }),
  });
  if (!ia.ok) throw new Error(`aviso IA: ${ia.status} ${await ia.text()}`);
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  });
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
  await page.getByTestId('equipo-abrir-p-falta-on').click();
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
  await page.getByTestId('equipo-clientes').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(salida, `mi-equipo-clientes-${idioma}.png`) });
  await ctx.close();
  console.log(`listo: ${idioma}`);
}
await navegador.close();
