/* global window */
// C-REGALOS-TOPE-ZONA (9 dic 2026, orden de Richard por Gerencia) — todos los países, por zona. Contra
// un servidor LOCAL propio (nunca el sitio de pruebas ni producción), PRUEBA el tope de los regalos
// por zona en el panel y toma las capturas de la ayuda interna:
//   regalos-tope-lista-<es|en>    → «Regalos encendidos por zona»: lo gastado y la suma de la zona
//   regalos-tope-sin-firma-<es|en> → alguien del equipo que no es el dueño intenta encender: se frena
//   regalos-tope-campana-<es|en>  → el aviso de la campana cuando un regalo llega al 80 %
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// En español la zona es El Vigía; en inglés, Novi (Michigan): cada idioma con sus ejemplos.
// Comprueba: el dueño enciende con su motivo, el que no es dueño recibe el 403 en palabras, el
// aviso de la campana lleva a la vista de regalos, la consola sin errores y nada crudo en pantalla.
// Antes: npm run build -w @tumbite/panel
// Uso: PUERTO_CAMPANA=8817 node scripts/recorrido/capturas-regalos-tope-zona.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection, security/detect-non-literal-regexp -- guion local: carpetas fijas del repositorio y de la carpeta privada; claves es/en propias */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8817';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

let servidor = null;
const encender = () => {
  servidor = spawn(
    'npx',
    [
      'wrangler',
      'dev',
      '-c',
      '.recorrido/wrangler.jsonc',
      '--port',
      PUERTO,
      '--persist-to',
      '.recorrido/estado',
    ],
    { cwd: RAIZ, stdio: 'ignore', detached: true },
  );
};
const apagar = () => {
  try {
    if (servidor) process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarServidor() {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
}

let ip = 0;
async function llamar(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.93.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d };
}
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const { estado, d } = await llamar(metodo, ruta, cuerpo, token, extra);
  if (estado >= 400) throw new Error(`${metodo} ${ruta}: ${estado} ${d.error ?? ''}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
function guardar(png, nombre) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`captura: ${nombre}`);
}

const ZONAS = {
  es: { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', lat: 8.6219, lng: -71.6509 },
  en: { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US', lat: 42.4806, lng: -83.4755 },
};
const L = {
  es: {
    locale: 'es-US',
    titulo: 'Regalos encendidos por zona',
    noDueno: 'pídeselo al dueño',
    firma: 'lo firma solo el dueño',
    tipo: 'Tipo',
    porViajes: 'Por viajes',
    monto: 'Regalo por cliente (dólares)',
    presupuesto: 'Presupuesto del mes (dólares)',
    cadaViajes: 'Cada cuántos viajes',
    topePersona: 'Regalos por persona al mes',
    aviso: 'Regalos de una zona: revisa el presupuesto',
    llego: 'Llegó al 80 %',
  },
  en: {
    locale: 'en-US',
    titulo: 'Gifts turned on by zone',
    noDueno: 'ask the owner',
    firma: 'can only be signed by the Divoox owner',
    tipo: 'Type',
    porViajes: 'For rides',
    monto: 'Gift per customer (dollars)',
    presupuesto: 'Monthly budget (dollars)',
    cadaViajes: 'Every how many rides',
    topePersona: 'Gifts per person each month',
    aviso: 'Zone gifts: check the budget',
    llego: 'Reached 80%',
  },
};
const CRUDO =
  /\b(firma_dueno|motivo_dueno|regalo_80|conductor_nuevo|clientes_bienvenida|comercio_nuevo|dinero\.ver)\b/;

let navegador;
const fallos = [];
const comprobar = (ok, msg) => {
  if (!ok) fallos.push(msg);
};
try {
  encender();
  await esperarServidor();
  for (const z of Object.values(ZONAS))
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.pais === 'US' ? 'America/Detroit' : 'America/Caracas'}', ${z.lat}, ${z.lng}, 15, 1)`,
    );

  // El dueño (el correo del equipo está en ADMIN_CORREOS del servidor local).
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  if (reg.estado < 400)
    await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.d.token);
  const dueno = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, dueno)).ruta;
  // Alguien del equipo que NO es el dueño.
  const correoEquipo2 = 'equipo2@recorrido.test';
  const reg2 = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte equipo',
    correo: correoEquipo2,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  if (reg2.estado < 400)
    await sql(`UPDATE usuarios SET rol = 'admin' WHERE lower(correo) = '${correoEquipo2}'`);
  const comun = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: correoEquipo2, clave: DATOS.clave })
  ).token;
  // Un conductor real de cada zona, para lo gastado del regalo de arranque.
  const conductor = {};
  for (const [idioma, z] of Object.entries(ZONAS)) {
    const correo = `conductor.${idioma}@recorrido.test`;
    const r = await llamar('POST', '/datos/cuentas/registro', {
      nombre: idioma === 'es' ? 'Conductor El Vigía' : 'Novi Driver',
      correo,
      clave: DATOS.clave,
      rol: 'repartidor',
      idioma,
    });
    conductor[idioma] =
      r.d?.usuario?.id ??
      (await sql(`SELECT id FROM usuarios WHERE correo = '${correo}'`)).resultados?.[0]?.id;
    await sql(`UPDATE usuarios SET es_prueba = 0, zona_id = '${z.id}' WHERE correo = '${correo}'`);
  }

  // El servidor de verdad: el que no es dueño NO enciende (403 en palabras).
  const intento = await llamar(
    'PUT',
    `/datos/admin/regalo-conductor-nuevo/${ZONAS.es.id}`,
    { monto: 500, presupuesto: 30000, topeDiario: 5000, vigenciaDias: 30, activo: true },
    comun,
  );
  comprobar(intento.estado === 403, `el que no es dueño encendió (${intento.estado})`);
  // El dueño sin motivo: se le pide.
  const sinMotivo = await llamar(
    'PUT',
    `/datos/admin/regalo-conductor-nuevo/${ZONAS.es.id}`,
    { monto: 500, presupuesto: 4000, topeDiario: 1000, vigenciaDias: 30, activo: true },
    dueno,
  );
  comprobar(sinMotivo.d?.codigo === 'motivo_dueno', 'al dueño sin motivo no se le pidió');

  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    const z = ZONAS[idioma];
    const otra = ZONAS[idioma === 'es' ? 'en' : 'es'];
    // Solo la zona de este idioma tiene regalos encendidos.
    for (const [zona, activo] of [
      [otra.id, false],
      [z.id, true],
    ]) {
      const motivo = activo ? { motivo: 'Campaña de apertura de la zona' } : {};
      await pedir(
        'PUT',
        `/datos/admin/regalo-conductor-nuevo/${zona}`,
        { monto: 500, presupuesto: 4000, topeDiario: 1000, vigenciaDias: 30, activo, ...motivo },
        dueno,
      );
      await pedir(
        'PUT',
        '/datos/admin/saldo-regalos/reglas',
        {
          tipo: 'bienvenida',
          zonaId: zona,
          monto: 500,
          vigenciaDias: 30,
          encendida: activo,
          presupuesto: 4000,
          topeDiario: 1000,
          ...motivo,
        },
        dueno,
      );
      await pedir(
        'PUT',
        `/datos/admin/regalo-comercio-nuevo/${zona}`,
        { monto: 500, presupuesto: 2000, topeDiario: 500, vigenciaDias: 30, activo, ...motivo },
        dueno,
      );
    }
    // El regalo de arranque ya gastó 33 USD de 40 (82 %): la campana avisa.
    await sql("DELETE FROM alertas_regalo WHERE tipo IN ('regalo_80', 'regalo_firma')");
    await sql(`DELETE FROM cargas_saldo_conductor WHERE conductor_id = '${conductor[idioma]}'`);
    await sql(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, autor_id)
       VALUES ('tope-${idioma}', '${conductor[idioma]}', '${z.id}', '${z.pais}', 'USD', 3300, 'regalo_nuevo', 'Regalo de arranque de Divoox', NULL)`,
    );
    await sql(
      `INSERT INTO alertas_regalo (id, tipo, codigo, detalle)
       VALUES ('tope80-${idioma}', 'regalo_80', 'conductor_nuevo:${z.id}:4000', '${z.id} · Arranque de conductores: gastó 83 % de su presupuesto.')`,
    );
    const vista = await pedir('GET', '/datos/admin/regalos-zona', undefined, dueno);
    const arranque = vista.programas.find(
      (p) => p.programa === 'conductor_nuevo' && p.zonaId === z.id,
    );
    comprobar(arranque?.activo && arranque.gastado === 3300, `${idioma}: lo gastado no es 33 USD`);

    const contexto = async (token) => {
      const ctx = await navegador.newContext({
        baseURL: URL,
        viewport: { width: 1600, height: 1100 },
        deviceScaleFactor: 1,
        locale: T.locale,
      });
      await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
      await ctx.addCookies([
        { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
      ]);
      return ctx;
    };
    const vigilar = (s) => {
      s.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource|status of 403/.test(m.text()))
          fallos.push(`${idioma} consola: ${m.text()}`);
      });
      s.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
    };

    // 1) La lista del dueño.
    let ctx = await contexto(dueno);
    let s = await ctx.newPage();
    vigilar(s);
    await s.goto(`/panel/${ruta}/configuration`);
    const seccion = s.getByTestId('regalos-por-zona');
    await seccion.getByTestId(`regalos-zona-${z.id}`).waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.mouse.click(2, 2);
    await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await espera(500);
    let texto = await seccion.innerText();
    comprobar(texto.includes(T.titulo), `${idioma}: no sale «${T.titulo}»`);
    comprobar(texto.includes(T.llego), `${idioma}: no sale «${T.llego}»`);
    comprobar(!texto.includes(otra.nombre), `${idioma}: sale la zona del otro idioma`);
    let crudo = CRUDO.exec(texto);
    if (crudo) fallos.push(`${idioma}: código crudo en la lista: ${crudo[0]}`);
    let png = join(ORIGINALES_PRIVADAS, `regalos-tope-lista-${idioma}.png`);
    await seccion.screenshot({ path: png });
    guardar(png, `regalos-tope-lista-${idioma}`);

    // 3) La campana: el aviso del 80 %, que lleva a la vista de regalos.
    await s.evaluate(() => window.scrollTo(0, 0));
    await s.getByTestId('campana').click();
    const aviso = s.getByRole('link', { name: new RegExp(T.aviso) }).first();
    await aviso.waitFor({ timeout: 20_000 });
    comprobar(
      ((await aviso.getAttribute('href')) ?? '').endsWith('/configuration#regalos-zona'),
      `${idioma}: el aviso no lleva a la vista de regalos`,
    );
    comprobar((await aviso.innerText()).includes(z.nombre), `${idioma}: el aviso no dice la zona`);
    await espera(500);
    png = join(ORIGINALES_PRIVADAS, `regalos-tope-campana-${idioma}.png`);
    // De la campana hasta el final de su lista abierta, con aire alrededor.
    const boton = await s.getByTestId('campana').boundingBox();
    const fila = await aviso.boundingBox();
    const x = Math.max(0, Math.min(boton.x, fila.x) - 260);
    const derecha = Math.min(1600, Math.max(boton.x + boton.width, fila.x + fila.width) + 40);
    await s.screenshot({
      path: png,
      clip: { x, y: 0, width: derecha - x, height: Math.min(1100, fila.y + fila.height + 140) },
    });
    guardar(png, `regalos-tope-campana-${idioma}`);
    await ctx.close();

    // 2) Alguien del equipo que no es el dueño intenta encender «Por viajes»: se frena en palabras.
    ctx = await contexto(comun);
    s = await ctx.newPage();
    vigilar(s);
    await s.goto(`/panel/${ruta}/configuration`);
    const form = s.getByTestId('saldo-regla-form');
    await form.waitFor({ timeout: 60_000 });
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.mouse.click(2, 2);
    await form.getByLabel(T.tipo).selectOption('fidelidad');
    await form.getByTestId('regla-ciudad').selectOption(z.id);
    await form.getByLabel(T.monto).fill('2');
    await form.getByLabel(T.presupuesto).fill('20');
    await form.getByLabel(T.cadaViajes).fill('10');
    await form.getByLabel(T.topePersona).fill('1');
    await form.getByTestId('regla-encendida').check();
    await form.getByTestId('regla-guardar').click();
    const error = form.getByRole('alert');
    await error.waitFor({ timeout: 20_000 });
    texto = await error.innerText();
    comprobar(texto.includes(T.firma), `${idioma}: el error no dice que lo firma el dueño`);
    crudo = CRUDO.exec(await form.innerText());
    if (crudo) fallos.push(`${idioma}: código crudo en el formulario: ${crudo[0]}`);
    await form.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await espera(400);
    png = join(ORIGINALES_PRIVADAS, `regalos-tope-sin-firma-${idioma}.png`);
    await form.screenshot({ path: png });
    guardar(png, `regalos-tope-sin-firma-${idioma}`);
    const quedo = (
      await pedir('GET', '/datos/admin/saldo-regalos/reglas', undefined, dueno)
    ).reglas.find((r) => r.tipo === 'fidelidad' && r.zonaId === z.id);
    comprobar(!quedo?.encendida, `${idioma}: el que no es dueño dejó encendida «Por viajes»`);
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('Tope de regalos por zona probado en el panel; capturas en la carpeta privada');
