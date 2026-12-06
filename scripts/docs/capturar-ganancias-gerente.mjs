/* global document, window */
// C-GUIA-GERENTE (6 dic 2026): la captura de Docs de «Mis ganancias de Gerente de Zona» en «Mi equipo» de
// Driver, sacada de la pantalla REAL en la web (sitio de pruebas o vista previa), con datos neutros fijos:
// la respuesta del servidor se fija aquí, sin nombres de ciudades ni datos reales. 375 px a 2x → 750 × 1624.
// Uso: node scripts/docs/capturar-ganancias-gerente.mjs <https://sitio-de-pruebas> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-ganancias-gerente.mjs <url> <carpeta>');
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

// El cargo de Gerente de Zona con su acuerdo ya aceptado, la semana en curso y dos liquidaciones.
const gerente = (en) => {
  const moneda = 'USD';
  const semana = (montoEquipo) => ({
    moneda,
    saldoVendido: 0,
    comisionEquipo: Math.round(montoEquipo / 0.15),
    pctSaldo: 10,
    pctEquipo: 15,
    montoSaldo: 0,
    montoEquipo,
    total: montoEquipo,
  });
  return {
    id: 'g-ejemplo',
    cargo: 'gerente',
    zona: { id: 'EJEMPLO', nombre: en ? 'Sample City' : 'Ciudad Ejemplo' },
    inicioEn: '2026-11-02 10:00:00',
    venceEn: null,
    pctSaldo: 10,
    pctEquipo: 15,
    acuerdo: { version: '2026-12-01', aceptadoEn: '2026-12-01 12:00:00' },
    ganancias: {
      semanaEnCurso: [semana(4_275)],
      liquidaciones: [
        { ...semana(6_150), id: 'l-2', semana: '2026-11-23', estado: 'por_pagar' },
        {
          ...semana(5_520),
          id: 'l-1',
          semana: '2026-11-16',
          estado: 'pagada',
          pagadaEn: '2026-11-24',
        },
      ],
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
  await page.route('**/datos/repartidor/mi-equipo?acuerdo=2', (x) =>
    x.fulfill({ json: { gerente: gerente(idioma === 'en') } }),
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
  const tarjeta = page.getByTestId('gerente-ganancias');
  await tarjeta.waitFor({ state: 'visible', timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  // La tarjeta arriba de la pantalla, con lo que hay alrededor (la pantalla se desplaza en su propia caja).
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="gerente-ganancias"]');
    if (el) el.scrollIntoView({ block: 'start' });
    let caja = el?.parentElement;
    while (caja && !(caja.scrollHeight > caja.clientHeight + 4)) caja = caja.parentElement;
    (caja ?? window).scrollBy(0, -90);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(salida, `gerente-manual-ganancias-${idioma}.png`) });
  await ctx.close();
  console.log(`listo: ${idioma}`);
}
await navegador.close();
