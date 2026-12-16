/* global document, window */
// C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard por Gerencia): capturas del inicio y de Cuenta de Divoox
// Driver con todo lo de WhatsApp (grupo de la zona con su bienvenida, quien atiende y los Agentes
// Divoox cerca). Sirve para el antes (contra el sitio de pruebas con main) y el después (contra la
// vista previa de la rama). Datos de prueba fijados aquí: un conductor aprobado; en español, El
// Vigía; en inglés, Novi (C-CAPTURAS-POR-IDIOMA). Con NEUTRO=1, ciudad de ejemplo para Docs
// públicos (C-DOCS-SIN-DATOS-REALES). Celular de 375 px a 2x.
// Uso: [NEUTRO=1] node scripts/docs/capturar-whatsapp-en-cuenta.mjs <url> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// La versión del texto del aviso de IA que trae hoy la app (packages/compartido/src/avisoIaVersion.ts).
const VERSION_AVISO_IA = 'aviso-2026-12-10';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-whatsapp-en-cuenta.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien lo corre
mkdirSync(salida, { recursive: true });

// NEUTRO=1: para Docs públicos, ciudad y direcciones de ejemplo (C-DOCS-SIN-DATOS-REALES). Sin él,
// El Vigía y Novi, para que Gerencia revise como lo vería un conductor de verdad.
const NEUTRO = process.env.NEUTRO === '1';
const ciudad = (en) =>
  NEUTRO ? (en ? 'Sample City' : 'Ciudad Ejemplo') : en ? 'Novi' : 'El Vigía';
const calle = (en) =>
  NEUTRO
    ? en
      ? '120 Main Street, Sample City'
      : 'Avenida Principal 120, Ciudad Ejemplo'
    : en
      ? '120 Main Street, Novi'
      : 'Avenida Principal 120, El Vigía';
const gerente = (en) => ({
  tipo: 'gerente',
  nuevo: true,
  gerente: {
    nombre: en ? 'Megan Ross' : 'Mariana Rojas',
    cargo: 'zona',
    iniciales: 'MR',
    esUsted: false,
    conductores: 48,
    pais: en ? 'US' : 'VE',
    telefono: en ? '(248) 555-0100' : '0412-000-0000',
    telefonoUrl: 'tel:+10000000000',
    whatsappUrl: 'https://wa.me/10000000000',
    grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
    venta: {
      direccion: calle(en),
      lat: null,
      lng: null,
      horario: en ? 'Mon to Sat, 8:00 AM to 6:00 PM' : 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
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
});
const grupo = (en, bienvenida) => ({
  zona: { id: 'XX-EJEMPLO', ciudad: ciudad(en) },
  grupoUrl: 'https://chat.whatsapp.com/EJEMPLO00000000000000',
  bienvenida,
});
const agentes = (en) => ({
  disponible: true,
  agentes: [
    {
      nombre: en ? 'Downtown Point' : 'Punto Centro',
      direccion: calle(en),
      horario: en ? 'Mon to Sat, 8:00 AM to 6:00 PM' : 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
      whatsapp: 'https://wa.me/10000000000',
      distanciaKm: 1.2,
    },
  ],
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

const LUGAR = {
  pais: 'US',
  estado: 'FL',
  municipio: 'Miami-Dade',
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.7743,
  lng: -80.1937,
};

async function cuenta(idioma) {
  const en = idioma === 'en';
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Chris Miller' : 'Carlos Pérez',
    correo: `captura.wa.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'repartidor',
    idioma,
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  await pedir('/datos/conductor/ciudad', d.token, { zonaId: 'US-FL-MIAMI' }, 'PUT');
  await pedir('/datos/conductor/aviso-ia', d.token, {
    acepto: true,
    plataforma: 'web',
    desde: 'aviso',
    // C-AVISO-IA-ROBOT: con la versión del texto de hoy, para que el aviso no tape el inicio.
    aviso: VERSION_AVISO_IA,
  });
  await pedir('/datos/cuentas/lugar', d.token, { lugar: LUGAR }, 'PUT');
  return d;
}

const navegador = await chromium.launch();
const tomar = async (d, idioma) => {
  const en = idioma === 'en';
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
  });
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: d.token, domain: new URL(base).hostname, path: '/' },
  ]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-16T20:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, d.token, d.usuario.id],
  );
  await page.route('**/datos/repartidor/mi-gerente', (x) => x.fulfill({ json: gerente(en) }));
  await page.route('**/datos/repartidor/agentes-cerca', (x) => x.fulfill({ json: agentes(en) }));
  await page.route('**/datos/cuentas/grupo-zona/vista', (x) => x.fulfill({ json: { ok: true } }));
  // Un conductor ya APROBADO (sin pasos pendientes) y, en español, de la zona de El Vigía (con su
  // Gerente de Zona). Todo de prueba: la cuenta es nueva y las respuestas se fijan aquí.
  await page.route('**/datos/conductor/que-te-falta', (x) =>
    x.fulfill({ json: { faltas: [], enEspera: false } }),
  );
  // Su ciudad tiene Gerente de Zona: no ve la invitación a ser Gerente (C-REGISTRO-FUERA-DE-ZONA).
  await page.route('**/datos/cuentas/lugar', async (x) => {
    if (x.request().method() !== 'GET') return x.continue();
    const r = await x.fetch();
    const j = await r.json();
    x.fulfill({ response: r, json: { ...j, invitarGerente: null } });
  });
  await page.route('**/datos/repartidor/estado', async (x) => {
    const r = await x.fetch();
    const j = await r.json();
    x.fulfill({ response: r, json: en ? j : { ...j, zonaId: 'VE-MER-ELVIGIA' } });
  });
  return { ctx, page };
};
const quieta = async (page) => {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
};
const foto = (page, nombre) => page.screenshot({ path: join(salida, `${nombre}.png`) });

try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const d = await cuenta(idioma);
    // 1. El inicio de un conductor recién registrado (con la bienvenida pendiente).
    {
      const { ctx, page } = await tomar(d, idioma);
      await page.route('**/datos/cuentas/grupo-zona', (x) => x.fulfill({ json: grupo(en, true) }));
      await page.goto(`${base}/driver`);
      await page.getByTestId('inicio-driver').waitFor({ state: 'visible', timeout: 90_000 });
      await quieta(page);
      await page.waitForTimeout(1500);
      await foto(page, `inicio-${idioma}`);
      // Lo de arriba del inicio (sin la hoja, si la hubo).
      const ahoraNo = page.getByTestId('bienvenida-grupo-ahora-no');
      if (await ahoraNo.isVisible().catch(() => false)) await ahoraNo.click();
      await page.waitForTimeout(600);
      await foto(page, `inicio-sin-hoja-${idioma}`);
      // 2. Cuenta: la bienvenida (si sale aquí) y el bloque «Tu zona y soporte».
      await page.getByRole('tab', { name: en ? /Account/ : /Cuenta/ }).click({ timeout: 60_000 });
      await page.getByTestId('cuenta-driver').waitFor({ state: 'visible', timeout: 60_000 });
      await quieta(page);
      const hoja = page.getByTestId('bienvenida-grupo-hoja');
      if (await hoja.isVisible().catch(() => false)) {
        await foto(page, `cuenta-bienvenida-${idioma}`);
        await page.getByTestId('bienvenida-grupo-ahora-no').click();
        await page.waitForTimeout(600);
      }
      await foto(page, `cuenta-${idioma}`);
      const bloque = page.getByTestId('cuenta-zona-soporte');
      if (await bloque.isVisible().catch(() => false)) {
        await page.evaluate(() => {
          const el = document.querySelector('[data-testid="cuenta-zona-soporte"]');
          if (el) window.scrollBy(0, el.getBoundingClientRect().top - 70);
        });
        await page.waitForTimeout(500);
        await foto(page, `cuenta-zona-soporte-${idioma}`);
      }
      await ctx.close();
    }
  }
} finally {
  await navegador.close();
}
console.log(`Capturas en ${salida}`);
