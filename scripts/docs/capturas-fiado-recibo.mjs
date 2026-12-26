// C-FIADO-RECIBO (26 dic 2026, caso C-6): la prueba en navegador y las capturas de la ayuda interna de
// «Saldo de conductores» para el recibo, «Abono», «Fiado» y los pagos del fiado.
//
// Corre SIEMPRE contra el servidor LOCAL del recorrido (nunca una base de la nube), con el servidor de
// verdad: fía saldo desde la pantalla, comprueba el recibo y su página pública, intenta un pago sin
// captura (no se anota), lo registra con captura y comprueba que la deuda baja. Las personas son de
// ejemplo y los celulares de la serie 555. En español con El Vigía y en inglés con Novi
// (C-CAPTURAS-POR-IDIOMA).
//
// Uso (PUERTO_RECORRIDO y los puertos, los que estén libres):
//   SIN_COMPILAR=1 SOLO_SERVIDOR=1 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --persist-to .recorrido/estado --port 8790 --local
//   (en apps/panel) PUERTO_PANEL=5187 DATOS_URL=http://localhost:8790 npx vite --port 5187
//   API=http://localhost:8790 PANEL=http://localhost:5187 node scripts/docs/capturas-fiado-recibo.mjs
// Salida (carpeta privada de la ayuda interna, nunca el repositorio):
//   saldo-conductores-super-saldo, saldo-conductores-super-saldo-carga, saldo-conductores-fiado-carga,
//   saldo-conductores-recibo, saldo-conductores-quien-debe y saldo-conductores-fiado-cuenta, cada una
//   en -es y -en. Después: node scripts/docs/subir-ayuda-interna.mjs
/* global document, window -- los evaluate() corren dentro del navegador */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
const API = process.env.API ?? 'http://localhost:8790';
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(API) || !/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el servidor y el panel locales.');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-fiado');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

function sql(comando) {
  const r = spawnSync(
    'npx',
    [
      'wrangler',
      'd1',
      'execute',
      'tumbite-local',
      '--local',
      '--persist-to',
      '.recorrido/estado',
      '-c',
      '.recorrido/wrangler.jsonc',
      '--json',
      '--command',
      comando,
    ],
    { cwd: RAIZ, encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`consulta local: ${comando}\n${r.stdout}\n${r.stderr}`);
  return JSON.parse(r.stdout)[0]?.results ?? [];
}

async function llamar(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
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
const rutaSecreta = exigir(await llamar('GET', '/datos/admin/ruta', undefined, dueno), 'ruta').ruta;
const BASE = `${PANEL}/panel/${rutaSecreta}`;

const CIUDADES = {
  es: {
    zona: { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', tz: 'America/Caracas' },
    lat: 8.6219,
    lng: -71.6506,
    pais: /Venezuela/,
    estado: /Mérida/,
    personas: [
      { nombre: 'José Ejemplo', telefono: '+584145550101' },
      { nombre: 'María Muestra', telefono: '+584145550102' },
      { nombre: 'Luis Prueba', telefono: '+584145550103' },
    ],
  },
  en: {
    zona: { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US', tz: 'America/Detroit' },
    lat: 42.4806,
    lng: -83.4755,
    pais: /United States|Estados Unidos/,
    estado: /Michigan/,
    personas: [
      { nombre: 'John Sample', telefono: '+12485550101' },
      { nombre: 'Mary Example', telefono: '+12485550102' },
      { nombre: 'Lewis Tester', telefono: '+12485550103' },
    ],
  },
};

/** Un conductor de ejemplo en la ciudad (si ya existe de una pasada anterior, se reusa). */
async function conductor(idioma, c, p, i) {
  const correo = `fiado.${idioma}.${i}@recorrido.test`;
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: p.nombre,
    correo,
    clave: datos.clave,
    rol: 'repartidor',
    telefono: p.telefono,
    idioma,
  });
  const cuenta =
    reg.estado === 201
      ? reg.datos
      : exigir(
          await llamar('POST', '/datos/cuentas/entrar', { correo, clave: datos.clave }),
          correo,
        );
  const id = cuenta.usuario.id;
  sql(`INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id)
       VALUES ('${id}', 0, ${c.lat}, ${c.lng}, datetime('now'), '${c.zona.id}')
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`);
  return { ...p, id };
}

/** La foto de una pieza, recortada de la página entera (así la barra fija de arriba no la tapa). */
async function foto(p, pieza) {
  await pieza.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const caja = await pieza.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: r.height };
  });
  return p.screenshot({ fullPage: true, clip: caja });
}

async function guardar(buffer, nombre, idioma) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(ORIGINALES_PRIVADAS, `saldo-conductores-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer).webp({ quality: 82 }).toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(CAPTURAS_PRIVADAS, `saldo-conductores-${nombre}-${idioma}.webp`), webp);
  console.log('captura privada:', `saldo-conductores-${nombre}-${idioma}.webp`);
}

/** La ciudad en el selector País → Estado → Ciudad (si la pantalla ya la trae elegida, se deja). */
async function elegirCiudad(p, c) {
  // Las opciones se buscan dentro del selector: el filtro de «Quién debe fiado» también lista ciudades.
  const lista = p.getByTestId('selector-ciudad');
  const ciudad = p.getByTestId('selector-ciudad-ciudad');
  await ciudad.waitFor({ timeout: 30_000 });
  await p.waitForTimeout(800);
  // El primer toque en el panel solo activa la alarma de avisos: se da en el título.
  await p.getByRole('heading', { level: 2 }).first().click();
  await p.waitForTimeout(400);
  if ((await ciudad.innerText()).includes(c.zona.nombre)) return;
  await p.getByTestId('selector-ciudad-pais').click();
  await lista.getByRole('option', { name: c.pais }).first().click();
  await p.getByTestId('selector-ciudad-estado').click();
  await lista.getByRole('option', { name: c.estado }).first().click();
  await ciudad.click();
  await lista.getByRole('option', { name: c.zona.nombre, exact: true }).click();
}

const navegador = await chromium.launch();
const errores = [];
// Una imagen cualquiera hace de captura del pago (un rectángulo gris: no es el pago de nadie).
const capturaDePago = await sharp({
  create: { width: 360, height: 640, channels: 3, background: '#dfe3e8' },
})
  .png()
  .toBuffer();

// SOLO=es o SOLO=en repite un solo idioma (la cuenta local tiene límite diario de cargas).
const idiomas = ['es', 'en'].filter((i) => !process.env.SOLO || process.env.SOLO === i);
for (const idioma of idiomas) {
  const en = idioma === 'en';
  const c = en ? CIUDADES.en : CIUDADES.es;
  console.log(`\n── ${idioma} · ${c.zona.nombre}`);
  sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, idioma)
       VALUES ('${c.zona.id}', '${c.zona.nombre}', '${c.zona.pais}', 'USD', '${c.zona.tz}', ${c.lat}, ${c.lng}, 15, 1, '${idioma}')`);
  // Base local del guion: el freno de registros seguidos se vacía para poder crear las seis cuentas.
  sql('DELETE FROM intentos_limite');
  // Y lo que la cuenta local lleva cargado hoy: si no, al repetir la pasada el mismo día la carga
  // queda esperando la segunda firma (el límite diario del equipo, que aquí no es lo que se prueba).
  sql('DELETE FROM dinero_manual');
  const personas = [];
  for (const [i, p] of c.personas.entries()) personas.push(await conductor(idioma, c, p, i));
  const [uno, dos, tres] = personas;
  const sello = Date.now().toString(36);
  // La pasada se puede repetir: lo que quedó debiendo de una anterior se anula con su motivo.
  for (const p of personas) {
    const cuenta = exigir(
      await llamar('GET', `/datos/admin/conductores-ciudad/${p.id}/fiado`, undefined, dueno),
      'cuenta de fiado',
    );
    for (const m of cuenta.movimientos ?? [])
      if (m.que === 'pago' && !m.anulado)
        await llamar(
          'POST',
          `/datos/admin/conductores-ciudad/pagos-fiado/${m.id}/anular`,
          { motivo: 'Pasada anterior del guion de capturas' },
          dueno,
        );
    for (const m of cuenta.movimientos ?? [])
      if (m.que === 'fiado' && !m.anulado)
        await llamar(
          'POST',
          `/datos/admin/conductores-ciudad/fiados/${m.id}/anular`,
          { motivo: 'Pasada anterior del guion de capturas' },
          dueno,
        );
  }
  // Dos personas ya deben fiado (cargado por la misma ruta que usa la pantalla).
  for (const [p, monto] of [
    [dos, 2500],
    [tres, 800],
  ]) {
    const hecha = exigir(
      await llamar(
        'POST',
        `/datos/admin/conductores-ciudad/${p.id}/saldo`,
        { monto, clase: 'fiado', clave: `guion-${sello}-${p.id.slice(0, 8)}` },
        dueno,
      ),
      `fiado de ${p.nombre}`,
    );
    // Tras varias pasadas el mismo día, la cuenta local pasa su límite diario y la carga queda
    // esperando la segunda firma (como debe). Se arregla preparando el servidor de nuevo (base nueva).
    if (!hecha.id)
      throw new Error(
        'La carga quedó esperando segunda firma: la cuenta local pasó su límite del día. Vuelve a correr scripts/recorrido/preparar.mjs y arranca el servidor otra vez.',
      );
  }

  const ctx = await navegador.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
  ]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}: ${e.message}`));
  const fallo = async (e) => {
    await p.screenshot({ path: join(REVISAR, `fallo-${idioma}.png`), fullPage: true });
    throw e;
  };
  try {
    await p.goto(`${BASE}/driver-balance`, { waitUntil: 'networkidle' });
    await elegirCiudad(p, c);
    const tabla = p.getByTestId('saldo-tabla');
    await tabla.getByText(uno.nombre).waitFor({ timeout: 30_000 });

    // La deuda sale en rojo en la fila de quien debe.
    const fila = tabla.locator('tr', { hasText: dos.nombre });
    const debe = fila.getByTestId('saldo-debe');
    afirmar((await debe.innerText()).includes('25'), 'la fila de quien debe dice cuánto');
    afirmar(
      /peligro/.test((await debe.getAttribute('class')) ?? ''),
      'lo que debe va en rojo en la lista',
    );

    const sobra = await p
      .locator('.tabla-ancha', { has: tabla })
      .evaluate((d) => d.scrollWidth - d.clientWidth);
    afirmar(sobra <= 1, 'los botones de cada fila caben sin desplazar la tabla');

    // La pantalla entera, de arriba hasta el final de la tabla.
    {
      const arriba = await p.getByTestId('super-saldo-conductores').boundingBox();
      const abajo = await p.locator('.tabla-ancha', { has: tabla }).boundingBox();
      const y = arriba.y + (await p.evaluate(() => window.scrollY));
      await guardar(
        await p.screenshot({
          fullPage: true,
          clip: {
            x: arriba.x,
            y,
            width: arriba.width,
            height: abajo.y + abajo.height - arriba.y + 8,
          },
        }),
        'super-saldo',
        idioma,
      );
    }

    // El buscador encuentra por celular.
    const buscador = p.getByRole('searchbox').first();
    await buscador.fill(uno.telefono.slice(-7));
    await p.waitForTimeout(300);
    afirmar(
      (await tabla.locator('tbody tr').count()) === 1,
      'buscar por celular deja una sola fila',
    );

    // Fiar desde la pantalla: motivo de la lista, aviso de cuánto queda debiendo, resumen y recibo.
    await tabla.getByRole('button', { name: en ? 'Top up' : 'Cargar', exact: true }).click();
    const carga = p.getByTestId('saldo-carga');
    await carga.locator('input[type="number"]').fill('10');
    await p.getByTestId('saldo-motivo').selectOption('fiado');
    await p.getByTestId('saldo-aviso-fiado').waitFor();
    await p.waitForTimeout(300);
    await guardar(await foto(p, carga), 'fiado-carga', idioma);
    await p.getByRole('button', { name: en ? 'Review the top-up' : 'Revisar la carga' }).click();
    await p.getByTestId('saldo-confirmar-texto').waitFor();
    await guardar(await foto(p, carga), 'super-saldo-carga', idioma);
    await p.getByRole('button', { name: en ? 'Confirm the top-up' : 'Confirmar la carga' }).click();
    const recibo = p.getByTestId('recibo-saldo');
    await recibo.getByTestId('recibo-saldo-monto').waitFor({ timeout: 30_000 });
    afirmar(/R-\d{6}/.test(await recibo.innerText()), 'el recibo sale al confirmar, con su número');
    afirmar(
      (await recibo.getByTestId('recibo-saldo-debe').innerText()).includes('10'),
      'el recibo dice cuánto queda debiendo',
    );
    const whatsapp = await recibo.getByTestId('recibo-saldo-whatsapp').getAttribute('href');
    const mensaje = decodeURIComponent(whatsapp ?? '');
    const [pila, apellido] = uno.nombre.split(' ');
    afirmar(
      mensaje.startsWith('https://wa.me/?text='),
      'el botón abre WhatsApp con el mensaje listo',
    );
    afirmar(
      mensaje.includes(pila) && !mensaje.includes(apellido) && /balance-receipt\//.test(mensaje),
      'el mensaje lleva el nombre de pila y el enlace, sin el apellido',
    );
    await p.waitForTimeout(300);
    await guardar(await foto(p, recibo), 'recibo', idioma);

    // La página pública del recibo: lo mínimo, y nada del equipo.
    const enlace = /https?:\/\/\S+balance-receipt\/[A-Za-z0-9_-]+/.exec(mensaje)?.[0] ?? '';
    const publica = await ctx.newPage();
    await publica.goto(`${PANEL}${new URL(enlace).pathname}`, { waitUntil: 'networkidle' });
    const hoja = publica.getByTestId('recibo-publico');
    await hoja.waitFor({ timeout: 20_000 });
    const texto = await hoja.innerText();
    afirmar(
      texto.includes(pila) && !texto.includes(apellido) && !texto.includes('Soporte'),
      'la página pública solo dice el nombre de pila, sin apellido ni quién cargó',
    );
    await publica.screenshot({ path: join(REVISAR, `recibo-publico-${idioma}.png`) });
    await publica.close();

    // Quién debe fiado: una tarjeta por persona, con su ciudad y sus botones con nombre.
    await p.reload({ waitUntil: 'networkidle' });
    await elegirCiudad(p, c);
    const quien = p.getByTestId('quien-debe-fiado');
    await quien.getByText(dos.nombre).first().waitFor({ timeout: 30_000 });
    afirmar((await quien.innerText()).includes(c.zona.nombre), 'cada tarjeta dice su ciudad');
    const otra = (en ? CIUDADES.es : CIUDADES.en).zona.nombre;
    afirmar(
      !(await quien.getByTestId('fiado-deudores').innerText()).includes(otra),
      'la lista empieza solo con la ciudad elegida arriba',
    );
    await quien.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await guardar(await foto(p, quien), 'quien-debe', idioma);

    // El pago: sin captura no se anota; con captura baja la deuda y deja su recibo.
    await quien
      .getByRole('button', {
        name: en ? `Record payment from ${dos.nombre}` : `Registrar pago de ${dos.nombre}`,
      })
      .click();
    const cuenta = p.getByTestId('cuenta-fiado');
    const pago = cuenta.getByTestId('fiado-pago');
    await pago.locator('input[type="number"]').fill('10');
    await pago.locator('button[type="submit"]').click();
    await p.waitForTimeout(600);
    const antes = exigir(
      await llamar('GET', `/datos/admin/conductores-ciudad/${dos.id}/fiado`, undefined, dueno),
      'cuenta',
    );
    afirmar(antes.debe === 2500, 'sin captura el pago no se anota: sigue debiendo lo mismo');
    await cuenta.getByTestId('fiado-captura').setInputFiles({
      name: 'pago.png',
      mimeType: 'image/png',
      buffer: capturaDePago,
    });
    await cuenta.getByTestId('fiado-captura-lista').waitFor({ timeout: 30_000 });
    await p.waitForTimeout(300);
    await guardar(await foto(p, cuenta), 'fiado-cuenta', idioma);
    await pago.locator('button[type="submit"]').click();
    await p
      .getByTestId('recibo-saldo')
      .getByTestId('recibo-saldo-monto')
      .waitFor({ timeout: 30_000 });
    const despues = exigir(
      await llamar('GET', `/datos/admin/conductores-ciudad/${dos.id}/fiado`, undefined, dueno),
      'cuenta',
    );
    afirmar(despues.debe === 1500, 'con captura el pago baja la deuda: de 25 a 15');
    afirmar(
      (await p.getByTestId('recibo-saldo').getByTestId('recibo-saldo-debe').innerText()).includes(
        '15',
      ),
      'el recibo del pago dice lo que queda debiendo',
    );
    const desborde = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    afirmar(desborde <= 1, 'nada se sale de la pantalla a lo ancho');
  } catch (e) {
    await fallo(e);
  }
  await ctx.close();
}
await navegador.close();
if (errores.length) throw new Error(`Errores de la página:\n${errores.join('\n')}`);
console.log('\nListo: la prueba pasó y las capturas quedaron en la carpeta privada.');
