// C-APORTES-GERENTE (8 dic 2026): capturas REALES de «Aportes de Gerentes» (superadmin) y de «Tu aporte a
// la campaña» (panel del Gerente de Zona), contra el servidor LOCAL del recorrido (nunca una base de la
// nube). Arma los datos por las rutas de verdad: el Gerente, sus dos ciudades, un aporte con su captura,
// un gasto y la lista «Quién paga qué», y fotografía cada paso en español y en inglés.
//
// Datos neutros (C-DOCS-SIN-DATOS-REALES): «Gerente Ejemplo», «Ciudad Uno / Ciudad Dos», comprobantes
// dibujados aquí con la palabra «EJEMPLO». Ningún nombre, ciudad ni billetera real.
//
// Uso:
//   SIN_COMPILAR=1 CARPETA_RECORRIDO=.simulador SOLO_SERVIDOR=1 PUERTO_RECORRIDO=8798 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .simulador/wrangler.jsonc --persist-to .simulador/estado --port 8798 --local
//   (en apps/panel) PUERTO_PANEL=5181 DATOS_URL=http://localhost:8798 npx vite --port 5181
//   API=http://localhost:8798 PANEL=http://localhost:5181 node scripts/docs/capturas-aportes.mjs
// Salida:
//   - Superadmin: carpeta privada de la ayuda interna (aportes-<paso>-<es|en>.webp), nunca el repositorio.
//   - Panel del Gerente (Manual del Gerente de Zona): apps/panel/public/docs/gerente-aporte-<es|en>.webp
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
const API = process.env.API ?? 'http://localhost:8798';
const PANEL = process.env.PANEL ?? 'http://localhost:5181';
for (const h of [API, PANEL])
  if (!/^http:\/\/localhost:\d+$/.test(h)) throw new Error('Solo contra el servidor local.');
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'aportes');
const REVISAR = join(RAIZ, '.simulador', 'capturas-aportes');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ORIGINALES_PUBLICAS, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.simulador', 'datos.json'), 'utf8'));
const errores = [];

async function llamar(metodo, ruta, cuerpo, token, idioma = 'es') {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': idioma,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: await r.json().catch(() => ({})) };
}
function exigir(r, que) {
  if (r.estado >= 300) throw new Error(`${que}: ${r.estado} ${JSON.stringify(r.datos)}`);
  return r.datos;
}

async function entrarDueno() {
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: datos.correoEquipo,
    clave: datos.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  const entrar = () =>
    llamar('POST', '/datos/cuentas/entrar', { correo: datos.correoEquipo, clave: datos.clave });
  const t0 = reg.estado === 201 ? reg.datos.token : exigir(await entrar(), 'entrar').token;
  await llamar('POST', '/datos/cuentas/hacer-admin', { semilla: datos.semilla }, t0);
  return exigir(await entrar(), 'entrar dueño').token;
}
const dueno = await entrarDueno();
const ruta = exigir(await llamar('GET', '/datos/admin/ruta', undefined, dueno), 'ruta').ruta;
const BASE = `${PANEL}/panel/${ruta}`;

/** Un comprobante dibujado aquí (claramente de ejemplo), para subir como captura. */
async function comprobante(titulo, monto) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="560">
    <rect width="720" height="560" fill="#fafafa"/>
    <text x="360" y="90" font-family="Helvetica" font-size="40" font-weight="700" text-anchor="middle" fill="#101010">${titulo}</text>
    <text x="360" y="230" font-family="Helvetica" font-size="72" font-weight="700" text-anchor="middle" fill="#101010">${monto}</text>
    <rect x="80" y="320" width="560" height="160" rx="24" fill="#eeeef0"/>
    <text x="120" y="390" font-family="Helvetica" font-size="30" fill="#666b73">EJEMPLO</text>
    <text x="600" y="390" font-family="Helvetica" font-size="30" text-anchor="end" fill="#1a8a3a">OK</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}
async function subirCaptura(buffer) {
  const r = await fetch(`${API}/datos/admin/aportes-gerentes/captura`, {
    method: 'POST',
    headers: { authorization: `Bearer ${dueno}`, 'content-type': 'image/jpeg' },
    body: buffer,
  });
  const d = await r.json();
  if (r.status !== 201) throw new Error(`captura: ${r.status} ${JSON.stringify(d)}`);
  return d.captura;
}

/** El Gerente de ejemplo, con su zona, sus dos ciudades, un aporte, un gasto y la lista del contrato. */
async function armar(idioma) {
  const es = idioma === 'es';
  const nombre = es ? 'Gerente Ejemplo' : 'Sample Manager';
  const correo = `aportes-${idioma}-${Date.now()}@ejemplo.com`;
  const cuenta = exigir(
    await llamar('POST', '/datos/cuentas/registro', {
      nombre,
      correo,
      clave: datos.clave,
      rol: 'cliente',
      idioma,
    }),
    'cuenta del gerente',
  );
  const usuarioId = cuenta.usuario?.id ?? cuenta.id;
  const zonas = exigir(await llamar('GET', '/datos/admin/zonas', undefined, dueno), 'zonas').zonas;
  const zona = zonas.find((z) => z.activa) ?? zonas[0];
  exigir(
    await llamar('POST', '/datos/admin/gerentes-zona', { usuarioId, zonaId: zona.id }, dueno),
    'nombrar gerente',
  );
  const ciudades = es ? ['Ciudad Uno', 'Ciudad Dos'] : ['City One', 'City Two'];
  for (const ciudad of ciudades)
    exigir(
      await llamar(
        'POST',
        `/datos/admin/aportes-gerentes/${usuarioId}/metas`,
        { ciudad, meta: 500_000, cuota: 100_000, cadaDias: 7, desde: '2026-12-07' },
        dueno,
      ),
      'meta',
    );
  exigir(
    await llamar(
      'POST',
      `/datos/admin/aportes-gerentes/${usuarioId}/aportes`,
      {
        fecha: '2026-12-08 16:08',
        monto: 200_000,
        medio: 'usdt',
        montoOriginal: es ? '2.000 USDT' : '2,000 USDT',
        referencia: es ? 'Billetera de ejemplo' : 'Sample wallet',
        captura: await subirCaptura(await comprobante(es ? 'Enviado' : 'Sent', '-2,000 USDT')),
      },
      dueno,
    ),
    'aporte',
  );
  return { usuarioId, nombre, ciudades };
}

const navegador = await chromium.launch();
async function pagina(idioma, ancho) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
  ]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}

async function guardarPrivada(buffer, nombre, idioma) {
  const webp = await sharp(buffer).webp({ quality: 82 }).toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(ORIGINALES_PRIVADAS, `aportes-${nombre}-${idioma}.png`), buffer);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(CAPTURAS_PRIVADAS, `aportes-${nombre}-${idioma}.webp`), webp);
  console.log('captura privada:', `aportes-${nombre}-${idioma}.webp`);
}
async function guardarPublica(buffer, nombre, idioma) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(ORIGINALES_PUBLICAS, `${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  const destino = join(PUBLICAS, `${nombre}-${idioma}.webp`);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(destino, webp);
  console.log('captura pública:', destino.replace(`${RAIZ}/`, ''));
}

for (const idioma of ['es', 'en']) {
  const es = idioma === 'es';
  const g = await armar(idioma);

  // 1. La ficha del Gerente: totales, sus ciudades con la barra y si va al día.
  const panel = await pagina(idioma, 1280);
  await panel.p.goto(`${BASE}/manager-contributions`);
  await panel.p.getByTestId('super-aportes-gerentes').waitFor();
  await panel.p.locator('.aportes-elegir select').selectOption(g.usuarioId);
  await panel.p.getByTestId(`aporte-ciudad-${g.ciudades[0]}`).waitFor();
  await panel.p.waitForTimeout(600);
  await guardarPrivada(await panel.p.screenshot(), 'resumen', idioma);

  // 2. «Anotar aporte» con su captura (el botón se habilita solo con la captura).
  await panel.p.getByRole('button', { name: es ? 'Anotar aporte' : 'Record contribution' }).click();
  const forma = panel.p.getByTestId('form-aporte');
  await forma.getByLabel(es ? 'Monto en dólares' : 'Amount in dollars').fill('1000');
  await forma
    .getByLabel(es ? 'Lo que pagó en su moneda' : 'What they paid in their currency')
    .fill(es ? '1.000 USDT' : '1,000 USDT');
  await forma
    .getByLabel(es ? 'Referencia o destinatario' : 'Reference or recipient')
    .fill(es ? 'Billetera de ejemplo' : 'Sample wallet');
  const archivo = join(REVISAR, `comprobante-${idioma}.jpg`);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(archivo, await comprobante(es ? 'Enviado' : 'Sent', '-1,000 USDT'));
  await forma.getByTestId('aporte-subir-captura').setInputFiles(archivo);
  await forma.locator('img.super-rpm-captura').waitFor();
  await forma.scrollIntoViewIfNeeded();
  await panel.p.waitForTimeout(500);
  await guardarPrivada(await forma.screenshot(), 'anotar', idioma);
  await forma.getByTestId('aporte-guardar').click();
  await panel.p.getByTestId('tabla-aportes').locator('tbody tr').nth(1).waitFor();

  // 3. Los aportes anotados, con «Ver captura».
  const tabla = panel.p.getByTestId('tabla-aportes');
  await tabla
    .getByRole('button', { name: es ? 'Ver captura' : 'See screenshot' })
    .first()
    .click();
  await tabla.locator('img.super-rpm-captura').waitFor();
  await tabla.scrollIntoViewIfNeeded();
  await panel.p.waitForTimeout(500);
  await guardarPrivada(await tabla.screenshot(), 'tabla', idioma);

  // 4. «Quién paga qué», cargado del contrato.
  await panel.p
    .getByRole('button', { name: es ? 'Cargar la lista del contrato' : 'Load the agreement list' })
    .click();
  const quien = panel.p.getByTestId('tabla-quien-paga');
  await quien.waitFor();
  await panel.p.setViewportSize({ width: 1440, height: 2200 });
  await quien.scrollIntoViewIfNeeded();
  await panel.p.waitForTimeout(500);
  await guardarPrivada(await quien.screenshot(), 'quien-paga', idioma);
  await panel.p.screenshot({ path: join(REVISAR, `panel-${idioma}.png`), fullPage: true });

  // 5. Lo que ve el Gerente en su panel (mismo dato, por su ruta): la misma pieza del panel, en el
  //    celular. La sesión del Gerente se entra por celular y PIN; aquí se fija su respuesta, que es la
  //    del servidor de verdad para este Gerente.
  const suyo = exigir(
    await llamar('GET', `/datos/admin/aportes-gerentes/${g.usuarioId}`, undefined, dueno),
    'ficha',
  );
  const cel = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: es ? 'es-VE' : 'en-US',
  });
  const p = await cel.newPage();
  const sumas = {
    vendido: 0,
    ventas: 0,
    anulado: 0,
    pagoMovil: 0,
    efectivo: 0,
    pagado: 0,
    pagos: 0,
  };
  const respuestas = {
    '/datos/agent/promo': { disponible: 0, moneda: 'USD', soloConductores: false, movimientos: [] },
    '/datos/agent/withdrawals': { horas: 72, tasa: null, retiros: [] },
    '/datos/agent/team': { esGerente: false },
    '/datos/agent/cash': {
      caja: {
        dia: '2026-12-08',
        cerradoHoy: false,
        fondo: 0,
        deuda: 0,
        hoy: sumas,
        semana: sumas,
        mes: sumas,
        comision: { definida: false, bp: 0, semana: 0 },
        porLiquidar: 0,
      },
      liquidaciones: [],
      cierres: [],
    },
    '/datos/agent/me': {
      agente: {
        nombre: g.nombre,
        ciudad: es ? 'Ciudad Uno' : 'City One',
        servicioActivo: true,
        moneda: 'USD',
        pagaEn: 'USD',
        tasa: null,
        fondo: 0,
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
        pais: 'US',
      },
    },
    '/datos/agent/contributions': {
      aportes: {
        resumen: {
          ...suyo.resumen,
          ciudades: suyo.resumen.ciudades.map((c) => ({ ...c, nota: '' })),
        },
        aportes: suyo.aportes
          .filter((a) => !a.anulado)
          .map(({ id, metaId, fecha, monto, medio, montoOriginal }) => ({
            id,
            metaId,
            fecha,
            monto,
            medio,
            montoOriginal,
          })),
        gastos: [],
      },
    },
  };
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const camino = new URL(r.request().url()).pathname;
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(new Map(Object.entries(respuestas)).get(camino) ?? {}),
      });
    },
  );
  await p.goto(`${PANEL}${es ? '/es/gerente' : '/manager'}`, { waitUntil: 'networkidle' });
  await p
    .getByRole('button', { name: /caja|cash|register/i })
    .first()
    .click();
  const aporte = p.getByTestId('agente-aporte');
  await aporte.waitFor();
  await aporte.scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  await guardarPublica(await aporte.screenshot(), 'gerente-aporte', idioma);
  await cel.close();
  await panel.ctx.close();
}

await navegador.close();
if (errores.length) {
  console.error('errores en las páginas:\n' + errores.join('\n'));
  process.exitCode = 1;
}
