/* global document, window -- lo que corre dentro del navegador (evaluate) */
// C-RECARGA-PAGO-MOVIL (13 dic 2026): las capturas de las guías «Cómo recargar saldo por pago móvil»
// (conductores) y «Cómo confirmar recargas» (Gerentes de Zona), sobre las pantallas REALES del panel con
// datos neutros fijos (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo», en bolívares. Solo en español
// (C-CAPTURAS-POR-IDIOMA: en Estados Unidos no hay saldo que recargar). Las respuestas del servidor se simulan en el navegador: nada toca una base.
//
// Uso:
//   (en apps/panel) npx vite --port 5187
//   PANEL=http://localhost:5187 node scripts/docs/capturas-recargas-pago-movil.mjs
// Salida: docs/capturas-almacen/recarga-pm-<paso>-<es|en>.webp (originales en
// docs/capturas/recarga-pago-movil/), y copias a 375 y 1280 en .recorrido/capturas-recargas.
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el panel local.');
// C-CAPTURAS-ALMACEN: las capturas nuevas no van al paquete del sitio sino al almacén
// (docs/capturas-almacen/), que se sube con scripts/docs/subir-capturas-almacen.mjs.
const ALMACEN = join(RAIZ, 'docs', 'capturas-almacen');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'recarga-pago-movil');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-recargas');
for (const d of [ORIGINALES, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};
const hace = (min) =>
  new Date(Date.now() - min * 60_000).toISOString().slice(0, 19).replace('T', ' ');

// Una foto neutra (un recibo gris con líneas) para la captura del pago.
const CAPTURA = await sharp({
  create: { width: 360, height: 640, channels: 3, background: '#f2f3f5' },
})
  .composite([
    {
      input: Buffer.from(
        `<svg width="360" height="640" xmlns="http://www.w3.org/2000/svg">
          <rect x="30" y="60" width="300" height="40" rx="8" fill="#d9dce1"/>
          <rect x="30" y="140" width="220" height="18" rx="6" fill="#c9cdd2"/>
          <rect x="30" y="180" width="260" height="18" rx="6" fill="#c9cdd2"/>
          <rect x="30" y="220" width="180" height="18" rx="6" fill="#c9cdd2"/>
          <circle cx="180" cy="380" r="48" fill="#2e7d32"/>
          <path d="M155 380 l18 18 l34 -36" stroke="#fff" stroke-width="10" fill="none"/>
        </svg>`,
      ),
    },
  ])
  .webp()
  .toBuffer();

function datos(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const pagadoEn = en ? 'USD' : 'VES';
  const recarga = (id, nombre, monto, ref, min) => ({
    id,
    monto,
    pagadoEn,
    tasa: en ? null : 400,
    bs: en ? null : monto * 400,
    referencia: ref,
    bancoOrigen: '0105',
    bancoOrigenNombre: 'Mercantil',
    estado: 'pendiente',
    motivo: null,
    creadoEn: hace(min),
    atendidaEn: null,
    conductor: nombre,
    conductorId: `c-${id}`,
    telefonoFinal: '0010',
  });
  const pendientes = [
    recarga('r1', en ? 'Alex Carter' : 'Ana Pérez', 1_000, 'EJEMPLO0001', 6),
    recarga('r2', en ? 'Jamie Brooks' : 'Luis Gómez', 500, 'EJEMPLO0002', 22),
  ];
  const me = {
    nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
    ciudad,
    servicioActivo: true,
    moneda: 'USD',
    pagaEn: 'USD',
    tasa: en ? null : { tasa: 400, fecha: '2026-12-13' },
    fondo: 35_000,
    fondoBajo: false,
    deuda: 0,
    pagadoHoy: 0,
    vendidoHoy: 6_000,
    topePago: 10_000,
    topeDia: 50_000,
    topeVenta: 10_000,
    ventaMinima: 200,
    topeDeuda: 50_000,
    pagosBloqueados: false,
    tienePin: true,
    pais: 'VE',
    zona: 'EJ',
    zonas: [{ id: 'EJ', nombre: ciudad }],
    permisos: { kyc: true },
  };
  const estadoConductor = {
    disponible: true,
    motivo: null,
    receptor: {
      nombre: me.nombre,
      pagoMovil: {
        banco: '0102',
        bancoNombre: 'Banco de Venezuela',
        telefono: '0414-0000000',
        documento: 'V-00000000',
      },
    },
    tasa: en ? null : { tasa: 400, fecha: '2026-12-13' },
    minimo: 200,
    maximo: 10_000,
    recargas: [],
  };
  return { me, pendientes, estadoConductor, ciudad };
}

// C-RECARGA-MONTO-RECIBIDO: pidió 10 dólares (Bs 4.000,00 a 400) y llegaron Bs 4.200,00.
const APROBADA = { estado: 'aprobada', recibido: 420_000, acreditado: 1_050 };
const navegador = await chromium.launch();
async function pagina(idioma, ancho) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};

async function guardar(buffer, nombre, idioma, ancho) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(join(REVISAR, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ancho !== 375) return;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ORIGINALES, `recarga-pm-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ALMACEN, `recarga-pm-${nombre}-${idioma}.webp`), webp);
  console.log('captura al almacén:', `recarga-pm-${nombre}-${idioma}.webp`);
}

async function gerente(idioma, ancho) {
  const en = idioma === 'en';
  const d = datos(en);
  const { ctx, p } = await pagina(idioma, ancho);
  let aprobada = false;
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
      if (ruta === '/datos/agent/recharges')
        return responder(r, {
          pendientes: aprobada ? d.pendientes.slice(1) : d.pendientes,
          atendidas: aprobada ? [{ ...d.pendientes[0], ...APROBADA, atendidaEn: hace(0) }] : [],
        });
      if (ruta.endsWith('/photo'))
        return r.fulfill({ status: 200, contentType: 'image/webp', body: CAPTURA });
      if (ruta === '/datos/agent/recharges/r1/approve') {
        aprobada = true;
        return responder(r, { recarga: { ...d.pendientes[0], ...APROBADA } });
      }
      if (ruta === '/datos/agent/team')
        return responder(r, { esGerente: true, puedeKyc: true, equipo: null, zona: null });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}?vista=recargas`, {
    waitUntil: 'networkidle',
  });
  const pestana = p
    .locator('.agente-pestanas')
    .getByRole('button', { name: en ? /Top-ups/ : /Recargas/ });
  await pestana.waitFor();
  afirmar((await pestana.textContent())?.includes('2'), `${idioma} ${ancho}: la pestaña dice 2`);
  await p.getByTestId('agente-recargas').waitFor();
  await p.locator('.agente-recarga-captura img').first().waitFor();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  await sinDesborde(p, `bandeja ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'bandeja', idioma, ancho);
  await p.getByTestId('recarga-si').first().click();
  await p.getByTestId('recarga-recibido').fill('4.200,00');
  afirmar(
    (await p.getByTestId('recarga-a-acreditar').textContent())?.includes('10.50') ||
      (await p.getByTestId('recarga-a-acreditar').textContent())?.includes('10,50'),
    `${idioma} ${ancho}: dice que se acreditan 10,50`,
  );
  await p.locator('.agente-pin input').first().fill('1234');
  await p.getByTestId('recarga-acreditar').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'confirmar', idioma, ancho);
  await p.getByTestId('recarga-acreditar').click();
  // «Últimas atendidas», al final: la recarga aprobada con lo pedido y lo que llegó.
  await p.locator('.agente-aviso.exito').waitFor();
  await p.locator('.agente-recargas-hechas').waitFor();
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'aprobada', idioma, ancho);
  await p.getByTestId('recarga-no').first().click();
  await p.getByTestId('recarga-enviar-motivo').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'no-llego', idioma, ancho);
  await ctx.close();
}

async function conductor(idioma, ancho) {
  const en = idioma === 'en';
  const d = datos(en);
  const { ctx, p } = await pagina(idioma, ancho);
  let enviada = false;
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/cuentas/yo')
        return responder(r, {
          usuario: {
            id: 'c-ejemplo',
            nombre: en ? 'Alex Carter' : 'Ana Pérez',
            correo: 'conductor@ejemplo.com',
            rol: 'repartidor',
            idioma,
          },
        });
      if (ruta === '/datos/repartidor/recargas-pago-movil/captura')
        return responder(r, { captura: 'recarga-pm/c-ejemplo/x' }, 201);
      if (ruta === '/datos/repartidor/recargas-pago-movil' && r.request().method() === 'POST') {
        enviada = true;
        return responder(r, { recarga: {} }, 201);
      }
      if (ruta === '/datos/repartidor/recargas-pago-movil')
        return responder(r, {
          ...d.estadoConductor,
          recargas: enviada
            ? [
                {
                  id: 'r9',
                  monto: 1_000,
                  pagadoEn: en ? 'USD' : 'VES',
                  bs: en ? null : 400_000,
                  referencia: 'EJEMPLO0001',
                  bancoOrigenNombre: 'Mercantil',
                  estado: 'pendiente',
                  motivo: null,
                  creadoEn: hace(0),
                },
              ]
            : [],
        });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '' : '/es'}/panel/top-up`, { waitUntil: 'networkidle' });
  await p.getByTestId('recargar-pago-movil-datos').waitFor();
  await sinDesborde(p, `pago móvil ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'pagar', idioma, ancho);
  await p.getByTestId('recargar-ya-pague').click();
  await p.getByTestId('recargar-monto').fill('10');
  if (en) await p.getByTestId('recargar-moneda-USD').check();
  await p.getByTestId('recargar-referencia').fill('EJEMPLO0001');
  await p.getByTestId('recargar-banco').selectOption('0105');
  const foto = join(REVISAR, 'captura-ejemplo.webp');
  fs.writeFileSync(foto, CAPTURA);
  await p.getByTestId('recargar-captura').setInputFiles(foto);
  await p.waitForTimeout(400);
  if (!en)
    afirmar(
      (await p.getByTestId('recargar-bs').textContent())?.includes('4.000,00'),
      `${idioma} ${ancho}: muestra los bolívares exactos`,
    );
  await p.getByTestId('recargar-enviar').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await sinDesborde(p, `formulario ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'ya-pague', idioma, ancho);
  await p.getByTestId('recargar-enviar').click();
  await p.getByTestId('recargar-mis').waitFor();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'enviada', idioma, ancho);
  await ctx.close();
}

try {
  // Solo español: en Estados Unidos no hay saldo que recargar (la guía en inglés lo dice).
  for (const idioma of ['es'])
    for (const ancho of [375, 1280]) {
      await gerente(idioma, ancho);
      await conductor(idioma, ancho);
    }
} finally {
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de consola o de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien: sin errores de consola.');
