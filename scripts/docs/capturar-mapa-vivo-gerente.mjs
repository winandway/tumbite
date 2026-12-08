/* eslint-disable security/detect-non-literal-fs-filename -- guion local: lee solo apps/panel/dist y escribe en la carpeta que da quien lo corre */
/* global document, window */
// C-MAPA-VIVO-GERENTE (8 dic 2026): las capturas de Docs de «Mapa en vivo» del panel del Gerente de Zona,
// sacadas de la pantalla REAL del panel compilado de esta rama (apps/panel/dist) con datos neutros fijos:
// nombres de ejemplo, teléfonos 555, ninguna persona ni equipo real (C-DOCS-SIN-DATOS-REALES). En español,
// teléfonos de Venezuela y el mapa de una zona de Venezuela; en inglés, de Estados Unidos
// (C-CAPTURAS-POR-IDIOMA). 375 px a 2x, más una vista de escritorio para revisar.
//
// La llave del mapa de Google solo funciona en los dominios de Divoox: el navegador de captura sirve la
// compilación LOCAL bajo la dirección del sitio de pruebas (nada sale hacia ese sitio: cada petición se
// responde aquí mismo; /datos/* con los datos de ejemplo). No toca el sitio de pruebas ni producción.
//
// Antes: VITE_GOOGLE_MAPS_WEB_KEY=… VITE_GOOGLE_MAPS_WEB_MAP_ID=… npm run build -w @tumbite/panel
// Uso: node scripts/docs/capturar-mapa-vivo-gerente.mjs <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const [salida] = process.argv.slice(2);
if (!salida) {
  console.error('Uso: node scripts/docs/capturar-mapa-vivo-gerente.mjs <carpeta>');
  process.exit(2);
}
mkdirSync(salida, { recursive: true });
const DIST = join(import.meta.dirname, '..', '..', 'apps', 'panel', 'dist');
const BASE = 'https://staging.tumbite.com';
const TIPOS = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
/** El archivo de la compilación para una ruta (o el index.html de la app de una sola página). */
function archivo(ruta) {
  for (const c of [ruta, `${ruta}/index.html`, `${ruta}.html`]) {
    const f = join(DIST, c);
    if (f.startsWith(DIST) && existsSync(f) && statSync(f).isFile()) return f;
  }
  return join(DIST, 'index.html');
}

/** Un conductor de ejemplo como lo manda `/datos/agent/live-map`. */
const conductor = (id, nombre, telefono, o) => ({
  id,
  nombre,
  telefono,
  vehiculo: { tipo: 'moto', detalle: '', placa: '' },
  puedeTrabajar: true,
  estado: 'desconectado',
  haceMin: 180,
  avisos: true,
  campana: 'entregado',
  campanaError: '',
  ubicacion: null,
  ...o,
});

function datos(en) {
  const tel = (n) => (en ? `+1248555${1000 + n}` : `+58414555${1000 + n}`);
  // Un centro de ejemplo (sin nombre en ninguna parte de la pantalla) y puntos alrededor.
  const [lat, lng] = en ? [42.5255, -83.7505] : [10.3585, -68.7135];
  const p = (dlat, dlng) => ({ lat: lat + dlat, lng: lng + dlng });
  const moto = en ? 'Sample 150 red' : 'Ejemplo 150 roja';
  const carro = en ? 'Sample sedan gray' : 'Ejemplo sedán gris';
  const conductores = [
    conductor('p1', en ? 'Andrew Sample' : 'Andrés Ejemplo', tel(1), {
      vehiculo: { tipo: 'moto', detalle: moto, placa: '' },
      estado: 'en_viaje',
      haceMin: 0,
    }),
    conductor('p2', en ? 'Brenda Sample' : 'Brenda Muestra', tel(2), {
      vehiculo: { tipo: 'moto', detalle: moto, placa: '' },
      estado: 'libre',
      haceMin: 1,
      ubicacion: p(0.006, -0.011),
    }),
    conductor('p3', en ? 'Carlos Sample' : 'Carlos Ejemplo', tel(3), {
      vehiculo: { tipo: 'carro', detalle: carro, placa: '' },
      estado: 'libre',
      haceMin: 2,
      ubicacion: p(-0.009, 0.007),
    }),
    conductor('p4', en ? 'Diana Sample' : 'Diana Muestra', tel(4), {
      estado: 'desconectado',
      haceMin: 95,
      vehiculo: { tipo: 'moto', detalle: moto, placa: '' },
    }),
    conductor('p5', en ? 'Edward Sample' : 'Eduardo Ejemplo', tel(5), {
      estado: 'desconectado',
      haceMin: 60 * 26,
      avisos: false,
      campana: 'no_enviado',
      vehiculo: { tipo: 'moto', detalle: moto, placa: '' },
    }),
  ];
  return {
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad: en ? 'Sample City' : 'Ciudad Ejemplo',
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 0,
      pagadoHoy: 0,
      vendidoHoy: 0,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: en ? 'US' : 'VE',
    },
    team: {
      esGerente: true,
      zona: {
        id: 'ZONA-EJEMPLO',
        nombre: en ? 'Sample City' : 'Ciudad Ejemplo',
        pais: en ? 'US' : 'VE',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: en ? 'SAMPLE001' : 'EJEMPLO01',
        contadores: {
          registrados: 5,
          aprobados: 5,
          listos: 5,
          conectados: 3,
          trabajando: 1,
          directos: 5,
          lesFalta: 0,
          solicitudes: 0,
          activos: 4,
          carreras: 80,
        },
        personas: [],
      },
    },
    mapa: {
      zona: { id: 'ZONA-EJEMPLO', nombre: en ? 'Sample City' : 'Ciudad Ejemplo', pais: 'XX' },
      generadoEn: '2026-12-08T15:00:00.000Z',
      conUbicacion: true,
      resumen: {
        conectados: 3,
        carros: 1,
        motos: 2,
        libres: 2,
        enViaje: 1,
        enPausa: 0,
        sinSenal: 0,
        desconectados: 2,
        registrados: 5,
        puedenTrabajar: 5,
        conAvisos: 4,
        sinAvisos: 1,
      },
      hoy: {
        pedidos: 14,
        aceptados: 12,
        completados: 11,
        sinConductor: 1,
        cancelados: 1,
        buscando: 0,
      },
      pedidosMapa: [
        { ...p(0.004, 0.003), tipo: 'atendido', cantidad: 3 },
        { ...p(-0.003, -0.006), tipo: 'atendido', cantidad: 2 },
        { ...p(0.011, 0.009), tipo: 'atendido', cantidad: 1 },
        { ...p(-0.012, -0.002), tipo: 'sin_conductor', cantidad: 1 },
        { ...p(0.001, 0.014), tipo: 'cancelado', cantidad: 1 },
      ],
      ultimaCampana: {
        nombre: en ? 'Rides going out now' : 'Viajes saliendo ahora',
        en: '2026-12-08 13:00:00',
        entregados: 4,
        fallidos: 0,
        pendientes: 0,
      },
      conductores,
    },
  };
}

const navegador = await chromium.launch();
const foto = async (pagina, nombre, completa = false) => {
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: join(salida, `${nombre}.png`), fullPage: completa });
  console.log(`listo: ${nombre}.png`);
};
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  const d = datos(en);
  const ruta = en ? '/manager' : '/es/gerente';
  for (const [ancho, alto, sufijo] of [
    [375, 812, ''],
    [1280, 900, '-escritorio'],
  ]) {
    const ctx = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      deviceScaleFactor: 2,
      locale: en ? 'en-US' : 'es-VE',
    });
    const pagina = await ctx.newPage();
    await pagina.route(`${BASE}/**`, async (r) => {
      const u = new URL(r.request().url());
      const json = (cuerpo, status = 200) =>
        r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
      if (u.pathname.startsWith('/datos/')) {
        if (u.pathname === '/datos/agent/me') return json({ agente: d.me });
        if (u.pathname === '/datos/agent/team') return json(d.team);
        if (u.pathname === '/datos/agent/live-map') return json(d.mapa);
        if (u.pathname === '/datos/agent/promo')
          return json({ disponible: 0, moneda: 'USD', soloConductores: false, movimientos: [] });
        return json({});
      }
      const f = archivo(decodeURIComponent(u.pathname));
      return r.fulfill({
        status: 200,
        contentType: TIPOS[extname(f)] ?? 'application/octet-stream',
        body: readFileSync(f),
      });
    });
    await pagina.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
    await pagina.getByRole('button', { name: en ? 'Map' : 'Mapa', exact: true }).click();
    await pagina.getByTestId('gerente-mapa-vivo').waitFor();
    await pagina.getByText(en ? 'Every driver' : 'Cada conductor').waitFor();
    // El mapa de Google: que terminen de llegar sus cuadros.
    await pagina.waitForTimeout(5000);
    if (sufijo) {
      await foto(pagina, `gerente-mapa-vivo${sufijo}-${idioma}`, true);
    } else {
      await pagina.evaluate(() => window.scrollTo(0, 0));
      await foto(pagina, `gerente-mapa-vivo-${idioma}`);
      /** Lleva el título de una sección arriba de la pantalla. */
      const subir = async (texto) => {
        const y = await pagina
          .getByRole('heading', { name: texto, exact: true })
          .evaluate((h) => h.getBoundingClientRect().top + window.scrollY);
        await pagina.mouse.wheel(0, 0);
        await pagina.evaluate((top) => document.scrollingElement?.scrollTo(0, top - 12), y);
      };
      await subir(en ? 'Drivers right now' : 'Conductores ahora');
      await foto(pagina, `gerente-mapa-vivo-numeros-${idioma}`);
      await subir(en ? 'Every driver' : 'Cada conductor');
      await foto(pagina, `gerente-mapa-vivo-lista-${idioma}`);
      await foto(pagina, `gerente-mapa-vivo-completo-${idioma}`, true);
    }
    await ctx.close();
  }
}
await navegador.close();
