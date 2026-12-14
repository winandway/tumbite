/* global document */
// C-AVISOS-GENERALES (13 dic 2026) — todos los países. La prueba en navegador y las capturas de
// «Avisos a conductores» (el superadmin) y de la bandeja «Avisos» de Driver, a 375 px.
//
// Hace dos cosas, siempre contra el servidor LOCAL del recorrido (nunca una base de la nube):
//  1. Prueba de punta a punta con el servidor de verdad: crea un conductor de ejemplo, el superadmin
//     escribe un aviso, lo manda a la ciudad de prueba, y el conductor lo ve en «Avisos» de Driver, lo
//     abre (cuenta como abierto) y el botón lo lleva a su pantalla. Esas fotos son la guía PÚBLICA
//     (Docs): driver-avisos-<paso>-<es|en>.webp en docs/capturas-almacen, C-CAPTURAS-ALMACEN (originales en
//     docs/capturas/driver-avisos/).
//  2. Las capturas de la ayuda interna del superadmin, sobre la pantalla REAL con datos neutros fijos
//     (C-DOCS-SIN-DATOS-REALES): avisos-conductores-<paso>-<es|en>.webp en la carpeta privada.
//     Después: node scripts/docs/subir-ayuda-interna.mjs
//
// Capturas que saca (C-GUIA-CAPTURA-CON-GUION): avisos-conductores-formulario,
// avisos-conductores-vista-previa, avisos-conductores-historial, avisos-conductores-enviar,
// avisos-conductores-celular (ayuda interna) y driver-avisos-bandeja, driver-avisos-abierto (Docs).
//
// Uso:
//   node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --persist-to .recorrido/estado --port 8790 --local
//   node scripts/docs/capturas-avisos-conductores.mjs
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

/* eslint-disable security/detect-non-literal-fs-filename -- carpetas fijas de este guion */
const RAIZ = process.cwd();
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const API = datos.url;
if (!/^http:\/\/localhost:\d+$/.test(API))
  throw new Error('Este guion solo corre contra el servidor local del recorrido.');
const PUBLICAS = join(RAIZ, 'docs', 'capturas-almacen');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'driver-avisos');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-avisos');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ORIGINALES_PUBLICAS, REVISAR, PUBLICAS])
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

async function llamar(metodo, ruta, cuerpo, token, idioma = 'es') {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': idioma,
      'cf-connecting-ip': `10.91.0.${(Date.now() % 200) + 20}`,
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
  const entrar = () =>
    llamar('POST', '/datos/cuentas/entrar', { correo: datos.correoEquipo, clave: datos.clave });
  let r = await entrar();
  if (r.estado >= 300) {
    r = await llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Soporte Divoox',
      correo: datos.correoEquipo,
      clave: datos.clave,
      rol: 'cliente',
      idioma: 'es',
    });
  }
  await llamar('POST', '/datos/cuentas/hacer-admin', { semilla: datos.semilla }, r.datos.token);
  return exigir(await entrar(), 'entrar dueño').token;
}
const dueno = await entrarDueno();
const rutaSecreta = exigir(await llamar('GET', '/datos/admin/ruta', undefined, dueno), 'ruta').ruta;
const BASE = `${API}/panel${rutaSecreta ? `/${rutaSecreta}` : ''}`;
const ZONA = 'US-FL-MIAMI';

const navegador = await chromium.launch();
async function pagina(idioma, ancho, { cookie, sesionApp, cuenta } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    isMobile: ancho < 500,
    hasTouch: ancho < 500,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
    baseURL: API,
  });
  await ctx.addInitScript(
    ([i, pase, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      if (pase) localStorage.setItem('tumbite.sesion', pase);
      if (id) localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, sesionApp ?? '', cuenta ?? ''],
  );
  if (cookie)
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: cookie, domain: 'localhost', path: '/' },
    ]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  return { ctx, p };
}
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};
async function guardar(buffer, prefijo, nombre, idioma, publica) {
  const archivo = `${prefijo}-${nombre}-${idioma}`;
  if (publica) {
    fs.writeFileSync(join(ORIGINALES_PUBLICAS, `${archivo}.png`), buffer);
    const webp = await sharp(buffer)
      .resize({ width: 480 })
      .webp({ quality: 60, effort: 6 })
      .toBuffer();
    fs.writeFileSync(join(PUBLICAS, `${archivo}.webp`), webp);
    console.log('captura pública:', `${archivo}.webp`);
  } else {
    fs.writeFileSync(join(ORIGINALES_PRIVADAS, `${archivo}.png`), buffer);
    const webp = await sharp(buffer).webp({ quality: 82 }).toBuffer();
    fs.writeFileSync(join(CAPTURAS_PRIVADAS, `${archivo}.webp`), webp);
    console.log('captura privada:', `${archivo}.webp`);
  }
}

// ───────────────────── 1. De punta a punta: el aviso sale y el conductor lo ve en Driver ─────────
const TEXTOS = {
  tituloEs: 'Ya puedes cambiar tu foto de perfil',
  cuerpoEs:
    'Si tu foto no se ve bien, entra a «Cuenta», luego a «Mis datos y vehículo», y toca «Tomar una foto nueva»: de frente, con buena luz y con camisa.',
  tituloEn: 'You can now change your profile photo',
  cuerpoEn:
    'If your photo does not look right, go to “Account,” then “My details and vehicle,” and tap “Take a new photo”: facing forward, in good light, wearing a shirt.',
  boton: 'foto',
};

async function conductorDeEjemplo(idioma) {
  const es = idioma === 'es';
  const sello = `${Date.now()}`.slice(-6);
  const r = exigir(
    await llamar('POST', '/datos/cuentas/registro', {
      nombre: es ? 'Rafael Ejemplo' : 'Ralph Sample',
      correo: `conductor-avisos-${idioma}-${sello}@recorrido.test`,
      clave: datos.clave,
      telefono: es ? `+58414${sello}0` : `+124855${sello.slice(-5)}`,
      rol: 'repartidor',
      zonaId: ZONA,
      idioma,
    }),
    'conductor',
  );
  await llamar('PUT', '/datos/cuentas/idioma', { idioma }, r.token);
  return { token: r.token, id: r.usuario.id };
}

async function pruebaYGuiaPublica(idioma) {
  const es = idioma === 'es';
  console.log(`Prueba de punta a punta (${idioma})`);
  const c = await conductorDeEjemplo(idioma);
  const creado = exigir(
    await llamar('POST', '/datos/admin/avisos-conductores', { ...TEXTOS }, dueno),
    'crear el aviso',
  );
  const alcance = exigir(
    await llamar('GET', '/datos/admin/avisos-conductores/alcance', undefined, dueno),
    'alcance',
  );
  afirmar(alcance.conductores >= 1, 'el alcance cuenta al conductor de ejemplo');
  const enviado = exigir(
    await llamar(
      'POST',
      `/datos/admin/avisos-conductores/${creado.id}/enviar`,
      { confirmados: alcance.conductores },
      dueno,
    ),
    'enviar',
  );
  afirmar(Boolean(enviado), 'el superadmin manda el aviso a los conductores (base local)');
  const bandeja = exigir(
    await llamar('GET', '/datos/repartidor/avisos', undefined, c.token, idioma),
    'bandeja',
  );
  const suyo = bandeja.avisos.find((a) => a.tipo === 'aviso_general');
  afirmar(Boolean(suyo), 'el aviso está en la bandeja del conductor');
  afirmar(
    suyo.general.titulo === (es ? TEXTOS.tituloEs : TEXTOS.tituloEn),
    'llega en el idioma del conductor',
  );

  const { ctx, p } = await pagina(idioma, 375, { sesionApp: c.token, cuenta: c.id });
  // La cuenta de ejemplo no vive en ninguna ciudad real: la pregunta «¿Dónde vives?» no sale.
  await p.route('**/datos/cuentas/lugar', (r) =>
    r.fulfill({ json: { falta: false, lugar: {}, enEspera: false, lugarEscrito: '' } }),
  );
  await p.goto('/driver');
  await p.waitForTimeout(8_000);
  const permiso = p.getByText(es ? /^Doy mi permiso/ : /^I give my permission|^I agree|^I allow/);
  if (await permiso.count()) {
    await permiso.first().click();
    await p
      .getByText(es ? 'Aceptar y continuar' : 'Accept and continue', { exact: true })
      .click({ timeout: 5_000 })
      .catch(() => undefined);
    await p.waitForTimeout(4_000);
  }
  // El aviso de la revisión automática de primera vez: la cuenta de ejemplo elige la revisión humana.
  const persona = p.getByText(
    es ? 'Prefiero que lo revise una persona' : 'I’d rather have a person review it',
    {
      exact: true,
    },
  );
  if (await persona.count()) {
    await persona.first().click();
    await p.waitForTimeout(3_000);
  }
  for (const aviso of [es ? 'Cerrar' : 'Close', es ? 'Ahora no' : 'Not now', '×']) {
    const x = p.getByText(aviso, { exact: true });
    if (await x.count()) await x.last().click();
  }
  await p.screenshot({ path: join(REVISAR, `inicio-${idioma}.png`) });
  await p
    .getByText(es ? 'Avisos' : 'Inbox', { exact: true })
    .last()
    .click({ timeout: 40_000 });
  const fila = p.getByTestId('aviso-general');
  await fila.first().waitFor({ timeout: 30_000 });
  await p.waitForTimeout(1_500);
  await sinDesborde(p, `Avisos de Driver (${idioma})`);
  await guardar(await p.screenshot(), 'driver-avisos', 'bandeja', idioma, true);
  await fila.first().click();
  await p.getByTestId('aviso-general-abierto').waitFor();
  await p.waitForTimeout(1_500);
  await guardar(await p.screenshot(), 'driver-avisos', 'abierto', idioma, true);
  const lista = exigir(
    await llamar('GET', '/datos/admin/avisos-conductores', undefined, dueno),
    'lista',
  );
  const mio = lista.avisos.find((a) => a.id === creado.id);
  afirmar((mio?.cifras?.abrieron ?? 0) >= 1, 'el panel cuenta que el conductor lo abrió');
  await p.getByTestId('aviso-general-boton').click();
  await p
    .getByText(es ? 'Mis datos y vehículo' : 'My details and vehicle', { exact: true })
    .first()
    .waitFor({ timeout: 30_000 });
  afirmar(true, 'el botón «Cambiar mi foto» abre «Mis datos y vehículo»');
  await p.screenshot({ path: join(REVISAR, `boton-${idioma}.png`) });
  await ctx.close();
}

// ───────────────────── 2. La ayuda interna: la pantalla real con datos neutros ────────────────────
function datosDeEjemplo(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const hace = (min) =>
    new Date(Date.now() - min * 60_000).toISOString().slice(0, 19).replace('T', ' ');
  const base = {
    imagen: '',
    urgente: false,
    pais: '',
    zonaId: '',
    versionOp: '',
    version: '',
    programadoPara: null,
    programadoLocal: null,
    zonaHoraria: '',
    terminadoEn: null,
  };
  return {
    avisos: [
      {
        ...base,
        id: 'ej-1',
        estado: 'borrador',
        origen: 'tren',
        desde: en ? 'Profile photo change (Dec 10)' : 'Cambiar la foto de perfil (10 dic)',
        ...TEXTOS,
        creadoEn: hace(30),
        enviadoEn: null,
        cifras: null,
      },
      {
        ...base,
        id: 'ej-2',
        estado: 'programado',
        origen: 'panel',
        desde: null,
        tituloEs: 'Mañana hay más demanda en el centro',
        cuerpoEs: 'Conéctate temprano: el sábado se esperan más pedidos en el centro de la ciudad.',
        tituloEn: 'Busier downtown tomorrow',
        cuerpoEn: 'Go online early: more orders are expected downtown on Saturday.',
        boton: 'inicio',
        zonaId: 'EJ',
        programadoPara: hace(-600),
        programadoLocal: '2026-12-19T08:00',
        zonaHoraria: 'America/New_York',
        creadoEn: hace(90),
        enviadoEn: null,
        cifras: null,
      },
      {
        ...base,
        id: 'ej-3',
        estado: 'enviado',
        origen: 'panel',
        desde: null,
        tituloEs: 'Si estás conectado y no te entran viajes',
        cuerpoEs:
          'Toca «Desconectarme» y después «Conectarme». Así la app vuelve a mandar tu ubicación.',
        tituloEn: 'Online but not getting rides?',
        cuerpoEn: 'Tap “Go offline” and then “Go online.” The app sends your location again.',
        boton: 'actualizar',
        creadoEn: hace(1500),
        enviadoEn: hace(1440),
        terminadoEn: hace(1438),
        cifras: {
          destinatarios: 1240,
          enviados: 1172,
          llegaron: 1131,
          abrieron: 684,
          fallidos: 9,
          soloBandeja: 59,
          pendientes: 0,
        },
      },
    ],
    zonas: [
      { id: 'EJ', nombre: ciudad, pais: en ? 'US' : 'VE', zonaHoraria: 'America/New_York' },
      {
        id: 'EJ2',
        nombre: en ? 'Example Town' : 'Pueblo de ejemplo',
        pais: en ? 'US' : 'VE',
        zonaHoraria: 'America/New_York',
      },
    ],
    paises: [en ? 'US' : 'VE'],
    soloSuCiudad: false,
  };
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

async function capturasDelSuperadmin(idioma) {
  const en = idioma === 'en';
  const d = datosDeEjemplo(en);
  const poner = (p) =>
    p.route(
      (u) => u.pathname.startsWith('/datos/admin/avisos-conductores'),
      (r) => {
        const ruta = new URL(r.request().url()).pathname;
        if (ruta.endsWith('/alcance'))
          return responder(r, { conductores: 1240, conCelular: 1172, celulares: 1302 });
        if (r.request().method() !== 'GET') {
          console.log('  simulado:', r.request().method(), ruta);
          return responder(r, { ok: true, id: 'ej-1', destinatarios: 1240 });
        }
        return responder(r, d);
      },
    );
  for (const ancho of [1280, 375]) {
    const { ctx, p } = await pagina(idioma, ancho, { cookie: dueno });
    await poner(p);
    await p.goto(`${BASE}/driver-notices`, { waitUntil: 'networkidle' });
    await p.getByTestId('avisos-conductores').waitFor({ timeout: 30_000 });
    await p.getByRole('heading', { level: 1 }).click();
    await p.getByLabel(en ? 'Título en español' : 'Título en español').fill(TEXTOS.tituloEs);
    await p.getByLabel('Mensaje en español').fill(TEXTOS.cuerpoEs);
    await p.getByLabel('Title in English').fill(TEXTOS.tituloEn);
    await p.getByLabel('Message in English').fill(TEXTOS.cuerpoEn);
    await p.getByTestId('avc-alcance').waitFor();
    await p.waitForTimeout(900);
    await sinDesborde(p, `Avisos a conductores a ${ancho} px (${idioma})`);
    if (ancho === 375) {
      await guardar(await p.screenshot(), 'avisos-conductores', 'celular', idioma, false);
      await ctx.close();
      continue;
    }
    await guardar(await p.screenshot(), 'avisos-conductores', 'formulario', idioma, false);
    await p.getByTestId('avc-previo-celular').scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await guardar(await p.screenshot(), 'avisos-conductores', 'vista-previa', idioma, false);
    await p.getByTestId('avc-enviado').first().scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await guardar(await p.screenshot(), 'avisos-conductores', 'historial', idioma, false);
    await p
      .getByTestId('avc-borrador')
      .first()
      .getByRole('button', { name: en ? 'Send…' : 'Enviar…' })
      .click();
    await p.getByRole('dialog').waitFor();
    await p.waitForTimeout(600);
    await guardar(await p.screenshot(), 'avisos-conductores', 'enviar', idioma, false);
    await ctx.close();
  }
}

try {
  if (process.env.SOLO !== 'ayuda')
    for (const idioma of ['es', 'en']) await pruebaYGuiaPublica(idioma);
  if (process.env.SOLO !== 'publica')
    for (const idioma of ['es', 'en']) await capturasDelSuperadmin(idioma);
} finally {
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien.');
