/* global document */
// C-CREDITO-CONDUCTOR (8 dic 2026): las capturas de Docs del crédito para comisiones, sacadas de las
// pantallas REALES de Driver en la web (Inicio), con datos neutros fijos: las respuestas
// del servidor se fijan aquí (C-DOCS-SIN-DATOS-REALES). En español y en inglés, cada una con su
// pantalla en su idioma y sin bolívares ni ciudades (C-CAPTURAS-POR-IDIOMA). Celular de 375 px a 2x.
// Uso: node scripts/docs/capturar-credito-conductor.mjs <url> <carpeta-de-salida>
//   (url: un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-credito-conductor.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien corre el guion
mkdirSync(salida, { recursive: true });

const prepago = (c) => ({
  moneda: 'USD',
  disponible: -c.debe,
  reservado: 0,
  efectivoActivo: false,
  transferenciaActiva: false,
  recargasPuntoVenta: true,
  recargasStripe: false,
  comisionTipica: 50,
  carrerasAlcanzan: Math.floor(c.disponible / 50),
  saldoBajo: c.disponible < 150,
  sinSaldo: c.disponible < 50,
  recargas: [],
  cargas: [],
  regalosPorCobrar: c.ganancias,
  credito: c,
});

const pedir = (ruta, token, cuerpo, metodo = 'POST') =>
  fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(cuerpo),
  });

// El aviso se vuelve a dibujar con cada consulta del saldo: se reintenta el desplazamiento.
const mostrar = async (l) => {
  for (let i = 0; i < 5; i++) {
    try {
      await l.scrollIntoViewIfNeeded({ timeout: 5_000 });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  await l.scrollIntoViewIfNeeded();
};
const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  const foto = async (page, nombre, completa = false) => {
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(salida, `${nombre}-${idioma}.png`), fullPage: completa });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };

  // ───────── Driver: la billetera ─────────
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre: en ? 'Carlos Sample' : 'Carlos Ejemplo',
    correo: `captura.retiro.${Date.now().toString(36)}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol: 'repartidor',
    idioma,
  });
  const cuenta = await r.json();
  if (!cuenta.token) throw new Error(`registro: ${JSON.stringify(cuenta).slice(0, 200)}`);
  // Su ciudad y su lugar (si no, Driver los pide antes de todo). Datos neutros de una ciudad grande.
  await pedir(
    '/datos/conductor/ciudad',
    cuenta.token,
    { zonaId: process.env.ZONA ?? 'US-FL-MIAMI' },
    'PUT',
  );
  const lugar = await pedir(
    '/datos/cuentas/lugar',
    cuenta.token,
    {
      lugar: {
        pais: 'US',
        estado: 'MI',
        municipio: 'Wayne',
        ciudad: 'Detroit',
        lugarId: 'gn:4990729',
        lat: 42.3314,
        lng: -83.0458,
      },
    },
    'PUT',
  );
  // 429: ya cambió de ciudad hoy (una pasada anterior la dejó puesta): se sigue.
  if (!lugar.ok && lugar.status !== 429)
    throw new Error(`lugar: ${lugar.status} ${await lugar.text()}`);
  await pedir('/datos/conductor/aviso-ia', cuenta.token, {
    acepto: true,
    plataforma: 'web',
    desde: 'aviso',
  });
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  // Con deuda y ganancias: el aviso con «Pagar con mis ganancias»; después, al límite sin ganancias.
  let estado = { limite: 1_000, debe: 420, disponible: 580, ganancias: 150 };
  await page.route('**/datos/repartidor/saldo-prepago', (x) =>
    x.fulfill({ json: prepago(estado) }),
  );
  await page.route('**/datos/repartidor/credito/pagar', (x) => {
    const pagado = Math.min(estado.ganancias, estado.debe);
    estado = {
      ...estado,
      debe: estado.debe - pagado,
      disponible: estado.disponible + pagado,
      ganancias: 0,
    };
    return x.fulfill({ json: { pagado, moneda: 'USD', credito: estado } });
  });
  await page.route('**/datos/repartidor/regalos/a-saldo', (x) =>
    x.fulfill({ status: 409, json: { error: 'nada' } }),
  );
  await page.goto(`${base}/driver`);
  const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true });
  if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();
  // Si el lugar no quedó guardado (429), Driver pregunta la ciudad: «Ahora no».
  // Puede salir en cualquier momento: se cierra sola cada vez que estorba.
  await page.addLocatorHandler(page.getByTestId('pregunta-lugar-ahora-no'), (b) => b.click());
  const aviso = page.getByTestId('credito-debe');
  await aviso.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await page.screenshot({ path: join(salida, `fallo-credito-${idioma}.png`) });
    throw e;
  });
  await mostrar(aviso);
  await foto(page, 'credito-debe');
  await page.getByTestId('credito-pagar').click();
  await page.getByTestId('credito-pagado').waitFor();
  await mostrar(page.getByTestId('credito-pagado'));
  await foto(page, 'credito-pagado');
  estado = { limite: 1_000, debe: 1_000, disponible: 0, ganancias: 0 };
  await page.reload();
  if (await ahoraNo.isVisible({ timeout: 6_000 }).catch(() => false)) await ahoraNo.click();
  const limite = page.getByTestId('credito-limite');
  await limite.waitFor({ timeout: 60_000 });
  await mostrar(limite);
  await foto(page, 'credito-limite');
  await ctx.close();
}
await navegador.close();
