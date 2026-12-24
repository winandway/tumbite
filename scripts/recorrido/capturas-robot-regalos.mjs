// C-ROBOT-IDENTIDAD, C-REGALO-ARRANQUE-LOTE y C-EMBUDO-TIEMPOS (30 nov 2026) — todos los países. Toma las
// capturas de la ayuda interna con las pantallas REALES del panel compilado (apps/panel/dist) y respuestas
// de ejemplo neutras (C-DOCS-SIN-DATOS-REALES): sin servidor, sin el sitio de pruebas ni producción.
//   ~/Divoox-privado/ayuda-interna/capturas/robot-identidad-{config,lista}-<es|en>.webp
//   ~/Divoox-privado/ayuda-interna/capturas/robot-regalo-lote-<es|en>.webp
//   ~/Divoox-privado/ayuda-interna/capturas/robot-embudo-tiempos-<es|en>.webp
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-robot-regalos.mjs   (SOLO=config: solo la tarjeta de Configuración)
/* global window */
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DIST = join(RAIZ, 'apps', 'panel', 'dist');
const ORIGEN = 'http://divoox.test';
const BASE = '/panel/control-ejemplo';
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

const TIPOS = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

const hace = (h) =>
  new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
const fila = (x) => ({
  estado: 'pendiente',
  correo: 'persona@ejemplo.com',
  telefono: '',
  rol: 'repartidor',
  restaurante: null,
  enviado: hace(3),
  revisado: null,
  motivo: '',
  lejos: false,
  zonaId: 'XX-EJ-CIUDAD',
  zona: 'Ciudad de ejemplo',
  esPrueba: false,
  miniatura: null,
  comprobaciones: [
    { pieza: 'doc_frente', tono: 'hecho', motivo: 'cuadra' },
    { pieza: 'selfie', tono: 'hecho', motivo: 'cuadra' },
  ],
  cara: { resultado: 'misma', tono: 'hecho' },
  porDecidir: ['identidad'],
  enVerde: false,
  cruces: [],
  ...x,
});

// Todos los permisos del equipo (la persona de ejemplo ve todo el panel), leídos de la tabla de rutas.
const PERMISOS = [
  ...new Set(
    readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'rutasAdmin.ts'), 'utf8').match(
      /'[a-z_]+\.[a-z_]+'/g,
    ) ?? [],
  ),
].map((x) => x.slice(1, -1));

function datos(idioma, ruta, metodo) {
  const es = idioma === 'es';
  if (ruta.startsWith('/datos/admin/equipo/yo'))
    return {
      id: 'equipo',
      permisos: PERMISOS,
      fuentes: {},
      alcance: { tipo: 'todo' },
      dueno: true,
      origen: 'dueno',
      segundoFactor: { activo: true, vigente: true },
    };
  if (ruta.startsWith('/datos/cuentas/yo'))
    return {
      usuario: {
        id: 'equipo',
        nombre: 'Soporte Divoox',
        correo: 'equipo@ejemplo.com',
        rol: 'admin',
        idioma,
      },
    };
  if (ruta.startsWith('/datos/admin/ruta')) return { ruta: BASE.replace('/panel/', '') };
  if (ruta.startsWith('/datos/admin/accesos'))
    return { conFallos: false, resumen: [], intentos: [] };
  if (ruta.startsWith('/datos/admin/panico')) return { cantidad: 0, ultimo: null };
  if (ruta.startsWith('/datos/admin/robot-identidad'))
    return {
      // C-KYC-AUTO: el interruptor por país y por ciudad, los topes y lo que hace sola. Cada idioma
      // con su país de ejemplo (C-CAPTURAS-POR-IDIOMA).
      config: {
        activo: true,
        topeHora: 20,
        topeDia: 100,
        muestraDia: 5,
        paises: es ? { VE: true, CO: false } : { US: true, CA: false },
        zonas: {},
        vehiculo: true,
        pedirFotos: true,
        avisosVencimiento: true,
        recordatorios: true,
        segundaMirada: 'observar',
      },
      segundaMirada: {
        modo: 'observar',
        dias: 30,
        miradas: 41,
        habriaAprobado: {
          total: 34,
          equipoAprobo: 31,
          equipoRechazo: 1,
          otraFoto: 0,
          aproboSola: 0,
          sinDecidir: 2,
        },
        noHabriaAprobado: {
          total: 7,
          equipoAprobo: 5,
          equipoRechazo: 1,
          otraFoto: 1,
          aproboSola: 0,
          sinDecidir: 0,
        },
        sinRespuesta: 0,
        costoPorMiradaMicro: 1100,
        rechazadas: [{ id: 'd', nombre: es ? 'Dora Ejemplo' : 'Dora Sample', mirada: hace(30) }],
        puedeActivar: true,
      },
      zonas: es
        ? [
            { id: 'XX-EJ-CIUDAD', nombre: 'Ciudad de ejemplo', pais: 'VE' },
            { id: 'XX-EJ-OTRA', nombre: 'Otra ciudad de ejemplo', pais: 'CO' },
          ]
        : [
            { id: 'XX-EJ-CIUDAD', nombre: 'Sample city', pais: 'US' },
            { id: 'XX-EJ-OTRA', nombre: 'Another sample city', pais: 'CA' },
          ],
      ia: 'ok',
      aprobadas24h: 12,
      aprobadasUltimaHora: 3,
      pedidas24h: 4,
      muestra: [
        {
          id: 'a',
          nombre: es ? 'Ana Ejemplo' : 'Ana Sample',
          aprobada: hace(2),
          ciudad: es ? 'Ciudad de ejemplo' : 'Sample city',
        },
        {
          id: 'b',
          nombre: es ? 'Bruno Ejemplo' : 'Bruno Sample',
          aprobada: hace(5),
          ciudad: es ? 'Ciudad de ejemplo' : 'Sample city',
        },
        {
          id: 'c',
          nombre: es ? 'Carla Ejemplo' : 'Carla Sample',
          aprobada: hace(9),
          ciudad: es ? 'Ciudad de ejemplo' : 'Sample city',
        },
      ],
    };
  if (ruta.startsWith('/datos/admin/kyc?')) {
    const aprobadas = ruta.includes('estado=aprobado');
    const n = (s, e) => (es ? s : e);
    return {
      solicitudes: aprobadas
        ? [
            fila({
              id: 'a',
              nombre: n('Ana Ejemplo', 'Ana Sample'),
              codigo: 'XX-EJ-000101',
              estado: 'aprobado',
              revisado: hace(2),
              porDecidir: [],
              porRobot: true,
            }),
            fila({
              id: 'd',
              nombre: n('Diego Ejemplo', 'Diego Sample'),
              codigo: 'XX-EJ-000102',
              estado: 'aprobado',
              revisado: hace(4),
              porDecidir: [],
            }),
          ]
        : [
            fila({ id: 'e', nombre: n('Elena Ejemplo', 'Elena Sample'), codigo: 'XX-EJ-000103' }),
            fila({
              id: 'f',
              nombre: n('Fabián Ejemplo', 'Fabian Sample'),
              codigo: 'XX-EJ-000104',
              porDecidir: ['vehiculo'],
              estado: 'aprobado',
            }),
            fila({
              id: 'g',
              nombre: n('Gabriela Ejemplo', 'Gabriela Sample'),
              codigo: 'XX-EJ-000105',
            }),
          ],
      siguiente: null,
      totales: { pendiente: 3, aprobado: 2 },
    };
  }
  if (ruta.startsWith('/datos/admin/regalo-arranque/lote') && metodo === 'POST')
    return {
      resultados: [
        { id: 'e', motivo: 'dado', monto: 500 },
        { id: 'g', motivo: 'dado', monto: 500 },
      ],
      dados: 2,
    };
  if (ruta.startsWith('/datos/admin/embudo'))
    return {
      app: 'cliente',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      pasos: [
        { paso: 'abrio', personas: 120, seQuedan: 18 },
        { paso: 'formulario', personas: 102, seQuedan: 12 },
        { paso: 'revisar', personas: 90, seQuedan: 6 },
        { paso: 'cuenta', personas: 84, seQuedan: 14 },
        { paso: 'telefono', personas: 70, seQuedan: null },
        { paso: 'correo', personas: 41, seQuedan: null },
      ],
      porPais: [],
      resumen: {
        empiezan: 120,
        terminan: 70,
        pasoFin: 'telefono',
        minutosMediana: 4,
        minutosP90: 35,
      },
    };
  if (ruta.includes('/preferencias/')) return { valor: {}, guardada: false };
  if (ruta.includes('/zonas')) return { zonas: [], ciudades: [] };
  return {};
}

const webp = (png, nombre) => {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`ayuda interna: ${nombre}`);
};

const navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
const fallos = [];
try {
  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 1,
      locale: idioma === 'es' ? 'es-US' : 'en-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.route(`${ORIGEN}/**`, async (r) => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/datos/'))
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(datos(idioma, u.pathname + u.search, r.request().method())),
        });
      let archivo = join(DIST, u.pathname);
      if (!extname(u.pathname) || !existsSync(archivo)) archivo = join(DIST, 'index.html');
      return r.fulfill({
        status: 200,
        contentType: TIPOS[extname(archivo)] ?? 'application/octet-stream',
        body: readFileSync(archivo),
      });
    });
    const p = await ctx.newPage();
    if (process.env.VER) p.on('console', (m) => console.log('consola', m.text().slice(0, 200)));
    p.on('pageerror', (e) =>
      fallos.push(
        `${idioma}: ${e.message} @ ${p.url()} ${(e.stack ?? '').split('\n').slice(1, 3).join(' ')}`,
      ),
    );
    p.on('dialog', (d) => void d.accept());

    // 1. El robot en Configuración.
    await p.goto(`${ORIGEN}${BASE}/verifications/settings`);
    await p.getByTestId('robot-identidad').waitFor();
    await p.getByTestId('robot-muestra').waitFor();
    // La tarjeta es más alta que la pantalla: se agranda para que la barra fija no tape el título.
    const antes = p.viewportSize();
    await p.setViewportSize({ width: antes?.width ?? 1280, height: 1700 });
    await p.evaluate(() => window.scrollTo(0, 0));
    let png = join(ORIGINALES_PRIVADAS, `robot-identidad-config-${idioma}.png`);
    await p.getByTestId('robot-identidad').screenshot({ path: png });
    webp(png, `robot-identidad-config-${idioma}`);
    if (antes) await p.setViewportSize(antes);
    // SOLO=config rehace nada más la tarjeta de Configuración (C-KYC-AUTO, 11 dic 2026).
    if (process.env.SOLO === 'config') {
      await ctx.close();
      continue;
    }

    // 2. «Aprobada por el robot» en la pestaña Aprobadas.
    await p.goto(`${ORIGEN}${BASE}/verifications`);
    await p.getByTestId('kyc-lista').waitFor();
    await p.getByRole('tab', { name: idioma === 'es' ? /Aprobadas/ : /Approved/ }).click();
    await p
      .getByText(idioma === 'es' ? 'Aprobada por el robot' : 'Approved by the robot')
      .waitFor();
    png = join(ORIGINALES_PRIVADAS, `robot-identidad-lista-${idioma}.png`);
    await p.screenshot({ path: png });
    webp(png, `robot-identidad-lista-${idioma}`);

    // 3. El regalo de arranque en lote: dos marcados y el aviso del resultado.
    await p.getByRole('tab', { name: idioma === 'es' ? /Pendientes/ : /Pending/ }).click();
    await p.getByTestId('kyc-fila').first().waitFor();
    const filas = p.getByTestId('kyc-fila');
    await filas.nth(0).getByRole('checkbox').check();
    await filas.nth(2).getByRole('checkbox').check();
    await p.getByTestId('regalo-lote').click();
    await p
      .getByText(idioma === 'es' ? 'Regalo dado a 2 conductores.' : 'Gift given to 2 drivers.')
      .waitFor();
    await p.evaluate(() => window.scrollTo(0, 0));
    png = join(ORIGINALES_PRIVADAS, `robot-regalo-lote-${idioma}.png`);
    await p.screenshot({ path: png });
    webp(png, `robot-regalo-lote-${idioma}`);

    // 4. El embudo: cuántos empiezan, terminan y cuánto tardan.
    await p.goto(`${ORIGEN}${BASE}/signups`);
    await p.getByLabel('App').selectOption('cliente');
    await p.getByTestId('embudo-resumen').waitFor();
    await p.waitForTimeout(500);
    png = join(ORIGINALES_PRIVADAS, `robot-embudo-tiempos-${idioma}.png`);
    await p.screenshot({ path: png });
    webp(png, `robot-embudo-tiempos-${idioma}`);
    await ctx.close();
  }
} finally {
  await navegador.close();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
