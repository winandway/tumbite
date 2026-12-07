// C-CONTRATO-FIRMA (6 dic 2026): capturas REALES de los contratos de zona contra el servidor LOCAL
// del recorrido (nunca una base de la nube). Crea el contrato desde el panel, lo abre con su enlace
// privado, lo firma y lo contrafirma, y fotografía cada paso, en inglés y en español.
//
// Datos neutros de lugar (C-DOCS-SIN-DATOS-REALES): «Sample City» y «Ciudad de ejemplo», nombres de
// ejemplo, documento y correo de formato genérico y celulares de la serie 555 o de muestra.
//
// Uso:
//   SIN_COMPILAR=1 CARPETA_RECORRIDO=.simulador SOLO_SERVIDOR=1 PUERTO_RECORRIDO=8798 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .simulador/wrangler.jsonc --persist-to .simulador/estado --port 8798 --local
//   (en apps/panel) PUERTO_PANEL=5181 DATOS_URL=http://localhost:8798 npx vite --port 5181
//   API=http://localhost:8798 PANEL=http://localhost:5181 node scripts/docs/capturas-contratos.mjs
// Salida:
//   - La página para firmar (pública, la ve el Gerente de Zona): apps/panel/public/docs/contrato-<paso>-<en|es>.webp
//   - La sección «Contratos» del superadmin: carpeta privada de la ayuda interna (nunca el repositorio).
/* global window -- los evaluate() corren dentro del navegador */
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
const API = process.env.API ?? 'http://localhost:8798';
const PANEL = process.env.PANEL ?? 'http://localhost:5181';
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
// Las originales de las públicas, en buena calidad (regla de Docs): docs/capturas/contratos/.
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'contratos');
const REVISAR = join(RAIZ, '.simulador', 'capturas-contratos');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ORIGINALES_PUBLICAS, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.simulador', 'datos.json'), 'utf8'));
const errores = [];

async function llamar(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'en',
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

// La cuenta del dueño (ADMIN_CORREOS del recorrido) y su sesión.
async function entrarDueno() {
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: datos.correoEquipo,
    clave: datos.clave,
    rol: 'cliente',
    idioma: 'en',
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

const EJEMPLO = {
  en: {
    contrato: {
      gerenteNombre: 'Jordan Miller',
      ciudad: 'Sample City',
      estado: 'Sample State',
      pais: 'United States',
      paisIso: 'US',
    },
    firma: {
      cedula: 'D1234567',
      correo: 'name@example.com',
      celular: '+1 248 555 0142',
    },
  },
  es: {
    contrato: {
      gerenteNombre: 'Daniel Rojas',
      ciudad: 'Ciudad de ejemplo',
      estado: 'Estado de ejemplo',
      pais: 'Venezuela',
      paisIso: 'VE',
    },
    firma: {
      cedula: 'V-12345678',
      correo: 'correo@ejemplo.com',
      celular: '+58 412 1234567',
    },
  },
};

const navegador = await chromium.launch();
async function pagina(idioma, ancho, conSesion) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  if (conSesion)
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
    ]);
  const p = await ctx.newPage();
  p.on('dialog', (d) => void d.accept());
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}

/** Guarda la foto: pública (WebP en /public/docs) o privada (PNG original + WebP de la ayuda). */
async function guardar(buffer, nombre, idioma, publica) {
  if (publica) {
    // Las del celular van livianas (C-PAQUETE-DIETA: lo público tiene tope); la original queda aparte.
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(join(ORIGINALES_PUBLICAS, `contrato-${nombre}-${idioma}.png`), buffer);
    const webp = await sharp(buffer)
      .resize({ width: 480 })
      .webp({ quality: 55, effort: 6 })
      .toBuffer();
    const destino = join(PUBLICAS, `contrato-${nombre}-${idioma}.webp`);
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(destino, webp);
    console.log('captura pública:', destino.replace(`${RAIZ}/`, ''));
  } else {
    const webp = await sharp(buffer).webp({ quality: 82 }).toBuffer();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(join(ORIGINALES_PRIVADAS, `contratos-${nombre}-${idioma}.png`), buffer);
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(join(CAPTURAS_PRIVADAS, `contratos-${nombre}-${idioma}.webp`), webp);
    console.log('captura privada:', `contratos-${nombre}-${idioma}.webp`);
  }
}

async function dibujarFirma(p) {
  const lienzo = p.locator('canvas.contrato-lienzo');
  await lienzo.scrollIntoViewIfNeeded();
  const caja = await lienzo.boundingBox();
  if (!caja) throw new Error('sin lienzo de firma');
  const x0 = caja.x + caja.width * 0.12;
  const y0 = caja.y + caja.height * 0.6;
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  for (let i = 1; i <= 48; i++) {
    const t = i / 48;
    await p.mouse.move(
      x0 + caja.width * 0.7 * t,
      y0 - Math.sin(t * Math.PI * 3) * caja.height * 0.22 - t * caja.height * 0.1,
    );
  }
  await p.mouse.up();
  await p.mouse.move(x0 + caja.width * 0.2, y0 + caja.height * 0.12);
  await p.mouse.down();
  await p.mouse.move(x0 + caja.width * 0.62, y0 + caja.height * 0.08, { steps: 12 });
  await p.mouse.up();
}

for (const idioma of ['en', 'es']) {
  const t = idioma === 'es';
  const ej = idioma === 'es' ? EJEMPLO.es : EJEMPLO.en;

  // 1. El superadmin crea el contrato desde la plantilla.
  const panel = await pagina(idioma, 1280, true);
  await panel.p.goto(`${BASE}/contracts`);
  await panel.p.getByTestId('contratos').waitFor();
  await panel.p.locator('select[name="idioma"]').selectOption(idioma);
  for (const [clave, valor] of Object.entries(ej.contrato))
    await panel.p.locator(`input[name="${clave}"]`).fill(valor);
  for (const [clave, valor] of Object.entries({
    moneda: 'USD',
    aporteSemanal: '1000',
    aporteTotal: '5000',
    regalo: '5',
    regaloClientes: '200',
    regaloMotos: '500',
    regaloAutos: '500',
  }))
    await panel.p.locator(`input[name="${clave}"]`).fill(valor);
  await panel.p.waitForTimeout(700);
  await guardar(await panel.p.screenshot(), 'nuevo', idioma, false);
  await panel.p.getByRole('button', { name: t ? 'Crear contrato' : 'Create agreement' }).click();
  const codigo = panel.p.locator('.contratos-enlace code');
  await codigo.waitFor();
  const enlace = new URL((await codigo.textContent()) ?? '');
  await panel.p.evaluate(() => window.scrollTo(0, 0));
  await panel.p.waitForTimeout(500);
  await guardar(await panel.p.screenshot(), 'enlace', idioma, false);

  // 2. El Gerente de Zona abre su enlace en el celular, lo lee y lo firma.
  const cel = await pagina(idioma, 375, false);
  await cel.p.goto(`${PANEL}${enlace.pathname}`);
  await cel.p.locator('.contrato-texto').waitFor();
  await cel.p.waitForTimeout(900);
  // Solo lo de arriba (la cabecera y el comienzo del contrato): lo público pesa poco (C-PAQUETE-DIETA).
  await guardar(
    await cel.p.screenshot({ clip: { x: 0, y: 0, width: 375, height: 600 } }),
    'leer',
    idioma,
    true,
  );
  await cel.p.locator('input[name="nombre"]').fill(ej.contrato.gerenteNombre);
  await cel.p.locator('input[name="cedula"]').fill(ej.firma.cedula);
  await cel.p.locator('input[name="correo"]').fill(ej.firma.correo);
  await cel.p.locator('input[name="celular"]').fill(ej.firma.celular);
  await dibujarFirma(cel.p);
  await cel.p.locator('.contrato-acepta input[type="checkbox"]').check();
  await cel.p.waitForTimeout(400);
  await guardar(await cel.p.locator('form.contrato-form').screenshot(), 'firmar', idioma, true);
  await cel.p.getByRole('button', { name: t ? 'Firmar' : 'Sign', exact: true }).click();
  await cel.p
    .locator('.contrato-listo')
    .waitFor({ timeout: 15_000 })
    .catch(async (e) => {
      const avisos = await cel.p.locator('[role="alert"], [aria-invalid="true"]').allTextContents();
      await cel.p.screenshot({ path: join(REVISAR, `fallo-${idioma}.png`), fullPage: true });
      throw new Error(`no firmó: ${JSON.stringify(avisos)} ${e.message}`);
    });
  await cel.p.evaluate(() => window.scrollTo(0, 0));
  await cel.p.waitForTimeout(600);
  await guardar(
    await cel.p.screenshot({ clip: { x: 0, y: 0, width: 375, height: 520 } }),
    'firmado',
    idioma,
    true,
  );
  // Para revisar a ojo: la misma página en computadora.
  const pc = await pagina(idioma, 1280, false);
  await pc.p.goto(`${PANEL}${enlace.pathname}`);
  await pc.p.locator('.contrato-texto').waitFor();
  await pc.p.waitForTimeout(700);
  await pc.p.screenshot({ path: join(REVISAR, `firmado-pc-${idioma}.png`), fullPage: true });
  await pc.ctx.close();
  await cel.ctx.close();

  // 3. El superadmin ve la firma y contrafirma.
  await panel.p.reload();
  await panel.p.getByTestId('contratos').waitFor();
  await panel.p
    .locator('.contratos-lista li', { hasText: ej.contrato.gerenteNombre })
    .first()
    .getByRole('button', { name: t ? 'Abrir' : 'Open' })
    .click();
  const detalle = panel.p.locator('.contratos-detalle');
  await detalle.getByRole('button', { name: t ? 'Contrafirmar' : 'Countersign' }).waitFor();
  await detalle.scrollIntoViewIfNeeded();
  await panel.p.waitForTimeout(500);
  await guardar(await detalle.screenshot(), 'detalle', idioma, false);
  await detalle.getByRole('button', { name: t ? 'Contrafirmar' : 'Countersign' }).click();
  await detalle.locator('.contratos-estado-contrafirmado').waitFor();
  await panel.p.evaluate(() => window.scrollTo(0, 0));
  await panel.p.waitForTimeout(500);
  await guardar(await panel.p.screenshot(), 'contrafirmado', idioma, false);
  await panel.p.screenshot({ path: join(REVISAR, `panel-${idioma}.png`), fullPage: true });
  await panel.ctx.close();
}

await navegador.close();
if (errores.length) {
  console.error('errores en las páginas:\n' + errores.join('\n'));
  process.exitCode = 1;
}
