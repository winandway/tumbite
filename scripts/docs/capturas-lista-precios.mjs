/* global document */
// C-LISTA-PRECIOS (14 dic 2026): las capturas de Docs y del video de «Subir lista de precios», sacadas
// de la pantalla REAL del panel del Gerente de Zona («Tabulador de mi zona»). Corre contra el recorrido
// local (node scripts/recorrido/preparar.mjs + wrangler dev) o una vista previa; nunca producción.
// Lo que responde el servidor se fija aquí con datos neutros (C-DOCS-SIN-DATOS-REALES): en español,
// «Ciudad Ejemplo» y lugares genéricos; en inglés, Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Escritorio de 1366 a 2x.
// Uso: node scripts/docs/capturas-lista-precios.mjs <url> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturas-lista-precios.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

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

async function cuenta(idioma, nombre) {
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre,
    correo: `captura.lista.${Date.now().toString(36)}${idioma}@recorrido.test`,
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
  });
  await pedir('/datos/cuentas/lugar', d.token, { lugar: LUGAR }, 'PUT');
  return d;
}

/** Los datos neutros de cada idioma: la ciudad, los lugares de hoy y lo que trae la hoja. */
function datos(en) {
  const zona = en
    ? { id: 'US-MI-NOVI', nombre: 'Novi', moneda: 'USD' }
    : { id: 'XX-EJEMPLO', nombre: 'Ciudad Ejemplo', moneda: 'USD' };
  const lugares = en
    ? [
        ['Twelve Oaks Mall', 600, null, 650, 850, false],
        ['Novi Town Center', 550, null, 550, 700, false],
        ['Main Street', 500, null, 500, null, false],
        ['Providence Park Hospital', 800, null, 1300, 1600, false],
        ['Suburban Collection', 700, null, 750, 950, true],
      ]
    : [
        ['Centro Comercial Ejemplo', 300, null, 250, 325, false],
        ['Hospital Central', 350, null, 300, 390, false],
        ['Terminal de Pasajeros', 400, null, 400, null, false],
        ['Urbanización Los Pinos', 500, null, 900, 1170, false],
        ['Plaza Mayor', 280, null, 260, 340, true],
      ];
  const filas = lugares.map(([lugar, dia, noche, nuevoDia, nuevaNoche, dudoso], i) => ({
    lugar: dudoso ? `${lugar.slice(0, -2)}${lugar.slice(-1)}` : lugar,
    dia: nuevoDia,
    noche: nuevaNoche,
    dudoso,
    ruta: { id: `r${i}`, lugar, dia, noche, parecido: dudoso ? 88 : 100 },
  }));
  filas.push({
    lugar: en ? 'Novi Civic Center' : 'Estadio Municipal',
    dia: en ? 900 : 450,
    noche: en ? 1150 : 585,
    dudoso: false,
    ruta: null,
  });
  const grande = lugares[3];
  return {
    zona,
    leida: {
      zona,
      servicio: 'carro',
      filas,
      tarifa: {
        hoy: { id: 't', base: 150, porKm: 45, porMinuto: 6, minimo: 350, nochePct: 0 },
        leida: { base: 80, porKm: 45, porMinuto: 5, minimo: 217, nochePct: 30 },
      },
    },
    grandes: { lugar: grande[0], hoy: grande[1], nuevo: grande[3] },
    historial: [
      {
        id: 'k2',
        servicio: 'carro',
        archivo: en ? 'novi-car-prices.pdf' : 'lista-carro-diciembre.pdf',
        quien: en ? 'Megan Ross' : 'Mariana Rojas',
        creadaEn: '2026-12-14 21:10:00',
        estado: 'aplicada',
        tarifa: true,
        cambios: filas.map((f) => ({ lugar: f.lugar, nueva: !f.ruta })),
      },
      {
        id: 'k1',
        servicio: 'moto',
        archivo: en ? 'moto-sheet.jpg' : 'hoja-moto.jpg',
        quien: en ? 'Megan Ross' : 'Mariana Rojas',
        creadaEn: '2026-12-10 15:30:00',
        estado: 'revertida',
        tarifa: false,
        cambios: [
          { lugar: 'x', nueva: false },
          { lugar: 'y', nueva: false },
        ],
      },
    ],
  };
}

const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const d = datos(en);
    const c = await cuenta(idioma, en ? 'Megan Ross' : 'Mariana Rojas');
    const ctx = await navegador.newContext({
      viewport: { width: 1366, height: 1900 },
      deviceScaleFactor: 2,
    });
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: c.token, domain: new URL(base).hostname, path: '/' },
    ]);
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-12-14T22:00:00Z'));
    await page.addInitScript(
      ([i, t, id]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', t);
        localStorage.setItem(`divoox.permisos.${id}`, '1');
      },
      [idioma, c.token, c.usuario.id],
    );
    let aplicado = false;
    await page.route('**/datos/gerente-zona/tabulador', (x) =>
      x.fulfill({
        json: {
          zonas: [
            {
              zona: d.zona,
              salida: { nombre: en ? 'Downtown Novi' : 'Plaza principal' },
              rango: { minimo: 0.5, maximo: 2 },
              sectores: [],
              propuestas: [],
            },
          ],
        },
      }),
    );
    await page.route('**/datos/gerente-zona/tabulador/encuestas**', (x) =>
      x.fulfill({ json: { encuestas: [] } }),
    );
    await page.route('**/datos/gerente-zona/tabulador/lista/historial**', (x) =>
      x.fulfill({ json: { cargas: aplicado ? d.historial : d.historial.slice(1) } }),
    );
    await page.route('**/datos/gerente-zona/tabulador/lista/leer', (x) =>
      x.fulfill({ json: d.leida }),
    );
    const nombreNuevo = en ? 'Novi Civic Center' : 'Estadio Municipal';
    await page.route('**/datos/lugares/sugerencias**', (x) =>
      x.fulfill({
        json: { sugerencias: [{ id: 'lugar-1', principal: nombreNuevo, texto: nombreNuevo }] },
      }),
    );
    await page.route('**/datos/lugares/punto/**', (x) =>
      x.fulfill({ json: { punto: { lat: 25.79, lng: -80.2 }, direccion: nombreNuevo } }),
    );
    await page.route('**/datos/gerente-zona/tabulador/lista/aplicar', (x) => {
      const cuerpo = JSON.parse(x.request().postData() ?? '{}');
      if (!cuerpo.confirmarGrandes)
        return x.fulfill({
          status: 409,
          json: {
            error: 'confirmar',
            confirmar: true,
            grandes: [d.grandes],
            tarifaGrande: true,
          },
        });
      aplicado = true;
      return x.fulfill({ status: 201, json: { cambiados: 5, nuevos: 1, tarifa: true } });
    });
    await page.goto(`${base}${en ? '' : '/es'}/panel/zone-prices`);
    const caja = page.getByTestId('subir-lista-precios');
    await caja.waitFor({ state: 'visible', timeout: 90_000 });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await caja.scrollIntoViewIfNeeded();
    const foto = async (nombre, objetivo = caja) => {
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.waitForTimeout(400);
      await objetivo.screenshot({ path: join(salida, `${nombre}-${idioma}.png`) });
    };
    // 1. La tarjeta, lista para subir la hoja.
    await foto('lista-precios-subir');
    // 2. La tabla de revisión, con lo que cambia, lo dudoso y el lugar nuevo.
    await page.locator('input[type=file][multiple]').setInputFiles({
      name: 'hoja.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await page.getByTestId('lp-revision').waitFor({ state: 'visible' });
    await page.getByTestId('lp-revision').scrollIntoViewIfNeeded();
    await foto('lista-precios-revision', page.getByTestId('lp-revision'));
    // El lugar nuevo se ubica con el buscador de direcciones (la respuesta del mapa, fija y neutra).
    const nuevo = page.getByLabel(en ? 'Find the place on the map' : 'Ubica el lugar en el mapa');
    await nuevo.fill('');
    await nuevo.pressSequentially(en ? 'Novi Civic' : 'Estadio Mun', { delay: 30 });
    await page.getByRole('option').first().waitFor({ state: 'visible' });
    await nuevo.press('ArrowDown');
    await nuevo.press('Enter');
    await page.getByText(en ? 'Located' : 'Ubicado').waitFor({ state: 'visible' });
    // 3. La segunda confirmación de un cambio grande.
    await page.getByTestId('lp-aplicar').click();
    await page.getByTestId('lp-grandes').waitFor({ state: 'visible' });
    await page.getByTestId('lp-grandes').scrollIntoViewIfNeeded();
    await foto('lista-precios-confirmar', page.getByTestId('lp-grandes'));
    // 4. En vivo, con el historial y «Volver a la anterior».
    await page.getByTestId('lp-confirmar').click();
    await page.getByTestId('lp-aviso').waitFor({ state: 'visible' });
    await page.getByTestId('lp-volver').waitFor({ state: 'visible' });
    await foto('lista-precios-historial');
    await ctx.close();
    console.log(`listo: ${idioma}`);
  }
} finally {
  await navegador.close();
}
