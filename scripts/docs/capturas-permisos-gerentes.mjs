// C-PALANCAS-GERENTE (12 dic 2026): la prueba en navegador y las capturas de «Permisos de gerentes»
// (el superadmin) y de «Registros» (el panel del Gerente de Zona), a 375 px y en escritorio.
//
// Hace dos cosas, siempre contra el servidor LOCAL del recorrido (nunca una base de la nube):
//  1. La prueba de punta a punta, con el servidor de verdad: nombra a un Gerente, comprueba que NO ve
//     «Registros», enciende el interruptor desde la pantalla del superadmin y comprueba que ahora sí.
//     Sus fotos quedan en `.recorrido/capturas-permisos` (para revisar; no se publican).
//  2. Las capturas de Docs y de la ayuda interna, sobre las pantallas REALES con datos neutros fijos
//     (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo» y «Sample City», personas de ejemplo.
//
// Uso:
//   SIN_COMPILAR=1 SOLO_SERVIDOR=1 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --persist-to .recorrido/estado --port 8790 --local
//   (en apps/panel) PUERTO_PANEL=5187 DATOS_URL=http://localhost:8790 npx vite --port 5187
//   API=http://localhost:8790 PANEL=http://localhost:5187 node scripts/docs/capturas-permisos-gerentes.mjs
// Salida:
//   - Guía pública del Gerente: apps/panel/public/docs/gerente-registros-<paso>-<es|en>.webp
//     (originales en docs/capturas/gerente-registros/).
//   - «Permisos de gerentes» del superadmin: carpeta privada de la ayuda interna (nunca el repositorio).
//     Después: node scripts/docs/subir-ayuda-interna.mjs
/* global document -- los evaluate() y waitForFunction() corren dentro del navegador */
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
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'gerente-registros');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-permisos');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ORIGINALES_PUBLICAS, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

async function llamar(metodo, ruta, cuerpo, token, cookie) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return {
    estado: r.status,
    datos: await r.json().catch(() => ({})),
    cookie: (r.headers.get('set-cookie') ?? '').split(';')[0],
  };
}
function exigir(r, que) {
  if (r.estado >= 300) throw new Error(`${que}: ${r.estado} ${JSON.stringify(r.datos)}`);
  return r.datos;
}

// ───────────────────────── 1. La prueba de punta a punta, con el servidor de verdad ─────────────────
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

// La cuenta del Gerente de la prueba (celular de la serie 555, de mentira) y su nombramiento.
const CELULAR = '+1 305 555 0142';
const ZONA = 'US-FL-MIAMI';
// PIN de la cuenta de prueba local (no es de nadie: la base local se crea y se borra con el recorrido).
const PIN_DE_PRUEBA = '4826';
async function gerenteDePrueba() {
  const lista = exigir(
    await llamar('GET', '/datos/admin/permisos-gerentes', undefined, dueno),
    'lista',
  );
  const ya = lista.ciudades.flatMap((c) => c.personas).find((p) => p.tipo === 'gerente');
  if (ya) return ya;
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Gerente Ejemplo',
    correo: 'gerente.ejemplo@recorrido.test',
    clave: datos.clave,
    rol: 'repartidor',
    idioma: 'es',
    telefono: CELULAR,
  });
  const cuenta =
    reg.estado === 201
      ? reg.datos
      : exigir(
          await llamar('POST', '/datos/cuentas/entrar', {
            correo: 'gerente.ejemplo@recorrido.test',
            clave: datos.clave,
          }),
          'entrar gerente',
        );
  const usuarioId = cuenta.usuario?.id ?? cuenta.id;
  exigir(
    await llamar('POST', '/datos/admin/gerentes-zona', { usuarioId, zonaId: ZONA }, dueno),
    'nombrar gerente',
  );
  const otra = exigir(
    await llamar('GET', '/datos/admin/permisos-gerentes', undefined, dueno),
    'lista',
  );
  return otra.ciudades.flatMap((c) => c.personas).find((p) => p.tipo === 'gerente');
}
/** La sesión del panel del Gerente: su celular y el código (en local vuelve en la respuesta). */
async function sesionGerente() {
  const paso = await llamar('POST', '/datos/agent/login/phone', { telefono: CELULAR });
  const codigo = exigir(paso, 'código del gerente').codigoPrueba;
  if (!codigo) throw new Error('El servidor local no devolvió el código de prueba.');
  const v = await llamar(
    'POST',
    '/datos/agent/verify',
    { codigo, ...(paso.datos.pidePin ? { pin: PIN_DE_PRUEBA } : {}) },
    undefined,
    paso.cookie,
  );
  exigir(v, 'verificar gerente');
  const galleta = v.cookie || paso.cookie;
  // El panel pide crear el PIN antes de mostrar las pestañas: se crea uno de prueba (solo en local).
  const yo = exigir(await llamar('GET', '/datos/agent/me', undefined, undefined, galleta), 'yo');
  if (!yo.agente.tienePin)
    exigir(
      await llamar('POST', '/datos/agent/pin', { pin: PIN_DE_PRUEBA }, undefined, galleta),
      'crear el PIN de prueba',
    );
  const [nombre, valor] = galleta.split('=');
  return { nombre, valor };
}

const navegador = await chromium.launch();
async function pagina(idioma, ancho, cookies = []) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  if (cookies.length)
    await ctx.addCookies(
      cookies.map((k) => ({ ...k, domain: 'localhost', path: '/', httpOnly: true })),
    );
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};

async function pruebaReal() {
  console.log('Prueba de punta a punta (servidor local de verdad)');
  const g = await gerenteDePrueba();
  afirmar(Boolean(g), 'el Gerente de la prueba aparece en la pantalla del superadmin');
  // Se deja apagado para empezar (por si una pasada anterior lo dejó encendido).
  exigir(
    await llamar(
      'PUT',
      '/datos/admin/permisos-gerentes',
      { tipo: 'gerente', id: g.id, permiso: 'registros.ver', activo: false },
      dueno,
    ),
    'apagar',
  );
  const galleta = await sesionGerente();
  const directo = await llamar(
    'GET',
    '/datos/agent/signups',
    undefined,
    undefined,
    `${galleta.nombre}=${galleta.valor}`,
  );
  afirmar(directo.estado === 403, 'sin el permiso, la ruta de registros responde 403');

  for (const ancho of [375, 1280]) {
    // El Gerente, sin permiso: no hay pestaña.
    const a = await pagina('es', ancho, [{ name: galleta.nombre, value: galleta.valor }]);
    await a.p.goto(`${PANEL}/es/gerente`, { waitUntil: 'networkidle' });
    await a.p.locator('.agente-pestanas').waitFor();
    afirmar(
      (await a.p.locator('.agente-pestanas').getByRole('button', { name: 'Registros' }).count()) ===
        0,
      `${ancho} px: sin el permiso, el Gerente no ve la pestaña «Registros»`,
    );
    await a.p.screenshot({ path: join(REVISAR, `gerente-sin-permiso-${ancho}.png`) });
    await a.ctx.close();
  }

  // El superadmin lo enciende desde la pantalla, en el celular.
  const s = await pagina('es', 375, [{ name: 'tumbite_sesion', value: dueno }]);
  await s.p.goto(`${BASE}/manager-permissions`, { waitUntil: 'networkidle' });
  const palanca = s.p.getByTestId(`palanca-${g.id}-registros.ver`);
  await palanca.waitFor();
  afirmar(
    (await palanca.getAttribute('aria-checked')) === 'false',
    'superadmin: el permiso nace apagado',
  );
  await sinDesborde(s.p, 'superadmin a 375 px');
  await s.p.screenshot({ path: join(REVISAR, 'super-apagado-375.png'), fullPage: true });
  await palanca.click();
  await s.p.waitForFunction(
    (id) =>
      document.querySelector(`[data-testid="${id}"]`)?.getAttribute('aria-checked') === 'true',
    `palanca-${g.id}-registros.ver`,
  );
  await s.p.screenshot({ path: join(REVISAR, 'super-encendido-375.png'), fullPage: true });
  await s.ctx.close();
  const e = await pagina('es', 1280, [{ name: 'tumbite_sesion', value: dueno }]);
  await e.p.goto(`${BASE}/manager-permissions`, { waitUntil: 'networkidle' });
  await e.p.getByTestId(`palanca-${g.id}-registros.ver`).waitFor();
  afirmar(
    (await e.p.getByTestId(`palanca-${g.id}-registros.ver`).getAttribute('aria-checked')) ===
      'true',
    'superadmin en escritorio: el cambio quedó guardado',
  );
  await sinDesborde(e.p, 'superadmin en escritorio');
  await e.p.screenshot({ path: join(REVISAR, 'super-encendido-1280.png'), fullPage: true });
  await e.ctx.close();

  // El Gerente, ya con el permiso: ve la pestaña y sus cifras.
  for (const ancho of [375, 1280]) {
    const b = await pagina('es', ancho, [{ name: galleta.nombre, value: galleta.valor }]);
    await b.p.goto(`${PANEL}/es/gerente`, { waitUntil: 'networkidle' });
    await b.p.locator('.agente-pestanas').getByRole('button', { name: 'Registros' }).click();
    await b.p.getByTestId('registros-curva').waitFor();
    afirmar(true, `${ancho} px: con el permiso, el Gerente abre «Registros»`);
    await sinDesborde(b.p, `Registros a ${ancho} px`);
    await b.p.screenshot({
      path: join(REVISAR, `gerente-registros-${ancho}.png`),
      fullPage: true,
    });
    await b.ctx.close();
  }
  // Se deja como nació: apagado.
  exigir(
    await llamar(
      'PUT',
      '/datos/admin/permisos-gerentes',
      { tipo: 'gerente', id: g.id, permiso: 'registros.ver', activo: false },
      dueno,
    ),
    'apagar al terminar',
  );
}

// ───────────────────────── 2. Las capturas de Docs y de la ayuda interna (datos neutros) ────────────
const NOMBRES = {
  es: ['Ana Pérez', 'Luis Gómez', 'María Torres', 'José Rivas', 'Carla Díaz', 'Pedro Luna'],
  en: ['Alex Carter', 'Jamie Brooks', 'Taylor Reed', 'Morgan Hayes', 'Casey Lane', 'Riley Stone'],
};
function registrosDeEjemplo(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const hoy = new Date();
  const dia = (n) => new Date(hoy.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  const serieC = [3, 5, 4, 6, 8, 7, 5, 9, 11, 8, 10, 12, 9, 13, 15, 12, 14, 17, 13, 16, 19, 15, 18];
  const cola = [22, 17, 20, 24, 21, 26, 14];
  const clientesDia = [...serieC, ...cola];
  const porDia = clientesDia.map((c, i) => ({
    dia: dia(29 - i),
    clientes: c,
    conductores: Math.max(1, Math.round(c / 4)),
    comercios: i % 6 === 0 ? 1 : 0,
  }));
  // eslint-disable-next-line security/detect-object-injection -- k es una de las tres llaves fijas de este guion
  const suma = (k, dias) => porDia.slice(-dias).reduce((s, d) => s + d[k], 0);
  const papel = (k, total, confirmados, extra = {}) => ({
    // eslint-disable-next-line security/detect-object-injection -- llave fija de este guion
    hoy: porDia.at(-1)[k],
    // eslint-disable-next-line security/detect-object-injection -- llave fija de este guion
    ayer: porDia.at(-2)[k],
    dias7: suma(k, 7),
    dias30: suma(k, 30),
    total,
    celular: confirmados,
    ...extra,
  });
  const totales = {
    clientes: papel('clientes', 1_284, 1_102),
    conductores: papel('conductores', 196, 181, { aprobados: 143 }),
    comercios: papel('comercios', 27, 24),
  };
  const papeles = ['cliente', 'cliente', 'conductor', 'cliente', 'comercio', 'cliente'];
  const recientes = NOMBRES[en ? 'en' : 'es'].map((nombre, i) => ({
    nombre,
    papel: papeles.at(i),
    ciudad,
    // Como lo manda el servidor: fecha y hora de la base, en UTC.
    cuando: new Date(hoy.getTime() - (i * 47 + 12) * 60_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' '),
    celularConfirmado: i !== 3,
  }));
  return {
    alcance: 'zonas',
    zonas: [{ id: 'EJ', nombre: ciudad }],
    hoy: dia(0),
    totales,
    porCiudad: [{ zonaId: 'EJ', ciudad, ...totales }],
    porDia,
    conContacto: false,
    recientes,
  };
}
function panelDeEjemplo(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  return {
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad,
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 0,
      pagadoHoy: 4_500,
      vendidoHoy: 6_000,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: en ? 'US' : 'VE',
      zona: 'EJ',
      zonas: [{ id: 'EJ', nombre: ciudad }],
      permisos: { kyc: true, 'registros.ver': true, 'registros.contacto': false },
    },
    team: {
      esGerente: true,
      zona: {
        id: 'EJ',
        nombre: ciudad,
        pais: 'US',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 18,
          aprobados: 18,
          listos: 18,
          conectados: 7,
          trabajando: 3,
          directos: 18,
          lesFalta: 0,
          solicitudes: 0,
          activos: 7,
          carreras: 40,
        },
        personas: [],
      },
    },
  };
}
function gerenciaDeEjemplo(en, encendido, permisos) {
  const n = NOMBRES[en ? 'en' : 'es'];
  const persona = (id, tipo, nombre, suyos, gerente = null) => ({
    tipo,
    id,
    agenteId: tipo === 'gerente' ? id : 'g1',
    nombre,
    esGerenteDeZona: tipo === 'gerente',
    gerente,
    estado: 'activo',
    otrasCiudades: [],
    permisos: { kyc: false, 'registros.ver': false, 'registros.contacto': false, ...suyos },
    alcances: { 'registros.ver': 'zonas' },
  });
  return {
    permisos,
    ciudades: [
      {
        zonaId: 'EJ1',
        ciudad: en ? 'Sample City' : 'Ciudad de ejemplo',
        pais: en ? 'US' : 'VE',
        personas: [
          persona('g1', 'gerente', n[0], { kyc: true, 'registros.ver': encendido }),
          persona('o1', 'operaciones', n[1], { kyc: true }, n[0]),
          persona('o2', 'operaciones', n[2], {}, n[0]),
        ],
      },
      {
        zonaId: 'EJ2',
        ciudad: en ? 'Example Town' : 'Pueblo de ejemplo',
        pais: en ? 'US' : 'VE',
        personas: [persona('g2', 'gerente', n[3], { kyc: true })],
      },
    ],
  };
}

async function guardar(buffer, nombre, idioma, publica) {
  if (publica) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(
      join(ORIGINALES_PUBLICAS, `gerente-registros-${nombre}-${idioma}.png`),
      buffer,
    );
    const webp = await sharp(buffer)
      .resize({ width: 480 })
      .webp({ quality: 55, effort: 6 })
      .toBuffer();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(join(PUBLICAS, `gerente-registros-${nombre}-${idioma}.webp`), webp);
    console.log('captura pública:', `gerente-registros-${nombre}-${idioma}.webp`);
  } else {
    const webp = await sharp(buffer).webp({ quality: 82 }).toBuffer();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(
      join(ORIGINALES_PRIVADAS, `permisos-gerentes-${nombre}-${idioma}.png`),
      buffer,
    );
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
    fs.writeFileSync(join(CAPTURAS_PRIVADAS, `permisos-gerentes-${nombre}-${idioma}.webp`), webp);
    console.log('captura privada:', `permisos-gerentes-${nombre}-${idioma}.webp`);
  }
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

async function capturasDelGerente(idioma) {
  const en = idioma === 'en';
  const d = panelDeEjemplo(en);
  const { ctx, p } = await pagina(idioma, 375);
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
      if (ruta === '/datos/agent/team') return responder(r, d.team);
      if (ruta === '/datos/agent/signups') return responder(r, registrosDeEjemplo(en));
      if (ruta === '/datos/agent/promo')
        return responder(r, {
          disponible: 0,
          moneda: 'USD',
          soloConductores: false,
          movimientos: [],
        });
      if (ruta === '/datos/agent/withdrawals')
        return responder(r, {
          horas: 24,
          tasa: null,
          retiros: [],
          caja: { enMano: 0, enRevision: 0 },
        });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
  const pestana = p
    .locator('.agente-pestanas')
    .getByRole('button', { name: en ? 'Sign-ups' : 'Registros' });
  await pestana.waitFor();
  await pestana.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'pestana', idioma, true);
  await pestana.click();
  await p.getByTestId('registros-curva').waitFor();
  await p.evaluate(() => document.activeElement?.blur());
  await p.waitForTimeout(400);
  await guardar(await p.screenshot(), 'cifras', idioma, true);
  await p.getByTestId('registros-curva').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'curva', idioma, true);
  await p.getByTestId('registros-recientes').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'lista', idioma, true);
  await sinDesborde(p, `Registros de ejemplo (${idioma})`);
  await ctx.close();
}

async function capturasDelSuperadmin(idioma) {
  const en = idioma === 'en';
  let encendido = false;
  // El catálogo de permisos es el de verdad (el del servidor); las personas y las ciudades, de ejemplo.
  const { permisos } = exigir(
    await llamar('GET', '/datos/admin/permisos-gerentes', undefined, dueno),
    'catálogo',
  );
  const poner = async (p) =>
    p.route(
      (u) => u.pathname.startsWith('/datos/admin/permisos-gerentes'),
      (r) => {
        if (r.request().method() !== 'GET') {
          console.log('  simulado:', r.request().method(), new URL(r.request().url()).pathname);
          encendido = true;
          return responder(r, { ok: true, cambiados: 2, personas: 2 });
        }
        return responder(r, gerenciaDeEjemplo(en, encendido, permisos));
      },
    );
  const escritorio = await pagina(idioma, 1280, [{ name: 'tumbite_sesion', value: dueno }]);
  await poner(escritorio.p);
  await escritorio.p.goto(`${BASE}/manager-permissions`, { waitUntil: 'networkidle' });
  await escritorio.p.getByTestId('palanca-g1-registros.ver').waitFor();
  // El primer toque en el panel solo activa la alarma de avisos (y mueve la página): se da en el título.
  await escritorio.p.getByRole('heading', { level: 1 }).click();
  await escritorio.p.waitForTimeout(400);
  await guardar(await escritorio.p.screenshot(), 'lista', idioma, false);
  await escritorio.p.getByTestId('palanca-g1-registros.ver').click();
  await escritorio.p
    .locator('[data-testid="palanca-g1-registros.ver"][aria-checked="true"]')
    .waitFor({ timeout: 8000 })
    .catch(async (e) => {
      await escritorio.p.screenshot({ path: join(REVISAR, 'fallo-super.png') });
      throw e;
    });
  await escritorio.p.waitForTimeout(400);
  await guardar(await escritorio.p.screenshot(), 'encendido', idioma, false);
  await escritorio.p.getByTestId('varios-permiso').selectOption('registros.ver');
  await escritorio.p.getByTestId('varios-quienes').selectOption({ index: 1 });
  await escritorio.p
    .locator('.pg-varios-botones')
    .first()
    .getByRole('button', { name: en ? 'Turn on' : 'Encender' })
    .click();
  await escritorio.p.getByTestId('varios-confirmar').waitFor();
  await escritorio.p.waitForTimeout(300);
  await guardar(await escritorio.p.screenshot(), 'varios', idioma, false);
  await escritorio.ctx.close();

  const celular = await pagina(idioma, 375, [{ name: 'tumbite_sesion', value: dueno }]);
  await poner(celular.p);
  await celular.p.goto(`${BASE}/manager-permissions`, { waitUntil: 'networkidle' });
  await celular.p.getByTestId('palanca-g1-registros.ver').waitFor();
  await celular.p.getByRole('heading', { level: 1 }).click();
  await celular.p.getByTestId('palanca-g1-registros.ver').scrollIntoViewIfNeeded();
  await celular.p.waitForTimeout(400);
  await guardar(await celular.p.screenshot(), 'celular', idioma, false);
  await sinDesborde(celular.p, `Permisos de gerentes de ejemplo a 375 px (${idioma})`);
  await celular.ctx.close();
}

try {
  if (process.env.SOLO !== 'capturas') await pruebaReal();
  if (process.env.SOLO !== 'prueba')
    for (const idioma of ['es', 'en']) {
      await capturasDelGerente(idioma);
      await capturasDelSuperadmin(idioma);
    }
} finally {
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de consola o de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien: sin errores de consola.');
