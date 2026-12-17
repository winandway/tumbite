// C-SOCIO-FLOTA (16 dic 2026): capturas REALES del Socio de Flota para Docs (guía «Socio de Flota: tu
// código QR y tu flota») y para la entrega a Richard. Contra el servidor local del recorrido
// (.recorrido, armado con scripts/recorrido/preparar.mjs y encendido en su puerto), con la web, la
// Driver web y el panel reales:
//   - la página del enlace /join/<código> del socio;
//   - «Crear cuenta» de Divoox Driver abierta desde ese enlace, con el código ya puesto;
//   - «Mi flota» del socio en el panel, con conductores de varios vehículos y estados.
// Datos neutros (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo» / «Sample City», nombres con inicial y
// códigos imposibles. Cada idioma con su pasada (C-CAPTURAS-POR-IDIOMA): en inglés, cuentas y país de
// Estados Unidos. Guarda las originales en docs/capturas/recorrido/socio-flota-<nombre>-<idioma>.png y
// las pasa a Docs (apps/panel/public/docs/recorrido-socio-flota-*.webp). Con ENTREGA=<carpeta> copia
// también ahí las originales.
// Uso: node scripts/recorrido/capturas-socio-flota.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
// C-CAPTURAS-ALMACEN: van al almacén, fuera del paquete del sitio (C-PAQUETE-DIETA).
const DOCS = join(RAIZ, 'docs', 'capturas-almacen');
const ENTREGA = process.env.ENTREGA ?? '';

const secreto = { 'x-reloj-secreto': SECRETO };
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.79.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) => pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, secreto);
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};

/** Cada idioma, su país, su ciudad neutra, su código imposible y sus nombres con inicial. */
const PASADAS = {
  es: {
    zona: 'VE-EJ-FLOTA',
    ciudad: 'Ciudad de ejemplo',
    pais: 'VE',
    moneda: 'VES',
    hora: 'America/Caracas',
    lat: 10.16,
    lng: -68.0,
    codigo: 'EJEMPLO07',
    socio: 'Ramón V.',
    telefono: (i) => `+58414555${String(1000 + i * 37 + (Date.now() % 500)).slice(-4)}`,
    conductores: [
      ['Carlos M.', 'carro', 'auto', 'aprobado', true],
      ['Ana R.', 'moto', 'motocarga', 'aprobado', false],
      ['José P.', 'carro', 'camion_cerrado', 'en_revision', false],
      ['María L.', 'moto', null, 'aprobado', true],
      ['Pedro G.', null, null, null, false],
    ],
  },
  en: {
    zona: 'US-EJ-FLOTA',
    ciudad: 'Sample City',
    pais: 'US',
    moneda: 'USD',
    hora: 'America/Detroit',
    lat: 42.48,
    lng: -83.47,
    codigo: 'SAMPLE07',
    socio: 'Robert M.',
    telefono: (i) => `+1248201${String(1000 + i * 37 + (Date.now() % 500)).slice(-4)}`,
    conductores: [
      ['Michael B.', 'carro', 'auto', 'aprobado', true],
      ['Sarah K.', 'carro', 'pickup', 'aprobado', false],
      ['David W.', 'carro', 'camion_cerrado', 'en_revision', false],
      ['Emily T.', 'moto', null, 'aprobado', true],
      ['James H.', null, null, null, false],
    ],
  },
};

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const guardadas = [];
const archivo = (nombre, idioma) => {
  const p = join(SALIDA, `socio-flota-${nombre}-${idioma}.png`);
  guardadas.push([p, idioma, nombre]);
  return p;
};

async function armar(idioma) {
  const P = idioma === 'en' ? PASADAS.en : PASADAS.es;
  const n = Date.now().toString(36);
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${P.zona}', '${P.ciudad}', '${P.pais}', '${P.moneda}', '${P.hora}', ${P.lat}, ${P.lng}, 30, 1)`,
  );
  await sql(`DELETE FROM flota_socio WHERE socio_id = 'zz-socio-${idioma}'`);
  await sql(`DELETE FROM socios_flota WHERE id = 'zz-socio-${idioma}'`);
  // La cuenta del socio: una cuenta de Divoox cualquiera, unida a su flota.
  const cuenta = await pedir('POST', '/datos/cuentas/registro', {
    nombre: `${P.socio.split(' ')[0]} Ejemplo`,
    correo: `socio-${idioma}-${n}@recorrido.test`,
    clave: DATOS.clave,
    rol: 'cliente',
  });
  // Su cuenta ya tiene ciudad (como cualquier persona que entró antes al panel).
  await sql(
    `UPDATE usuarios SET zona_id = '${P.zona}', lugar_pais = '${P.pais}', lugar_estado = 'EJ',
       lugar_ciudad = '${P.ciudad}', lugar_id = '${P.zona.toLowerCase()}', lugar_lat = ${P.lat},
       lugar_lng = ${P.lng}, lugar_en = datetime('now') WHERE id = '${cuenta.usuario.id}'`,
  );
  await sql(
    `INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id) VALUES ('zz-socio-${idioma}', '${P.socio}', '${P.zona}', '${P.codigo}', '${cuenta.usuario.id}')`,
  );
  // Los conductores entran con el código del socio, por el registro de verdad.
  let i = 0;
  for (const [nombre, tipo, carroceria, estado, conectado] of P.conductores) {
    i++;
    const r = await pedir('POST', '/datos/cuentas/registro', {
      nombre: `${nombre.split(' ')[0]} Ejemplo`,
      correo: `flota-${idioma}-${i}-${n}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'repartidor',
      telefono: P.telefono(i),
      invitacion: P.codigo,
    });
    const id = r.usuario.id;
    await sql(`UPDATE usuarios SET nombre = '${nombre}' WHERE id = '${id}'`);
    if (tipo)
      await sql(
        `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, color, placa, placa_estado, estado)
         VALUES ('zz-vf-${idioma}-${i}-${n}', '${id}', '${tipo}', '${carroceria ?? 'auto'}', 'Marca', 'Modelo', 'Blanco', 'EJ${i}${n.slice(-3)}', 'ZZ', 'registrado')`,
      );
    if (estado === 'en_revision') {
      await sql(`UPDATE vehiculos SET estado = 'en_revision' WHERE conductor_id = '${id}'`).catch(
        () => null,
      );
    }
    if (estado === 'aprobado') {
      await sql(
        `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
         VALUES ('${id}', 'comida', 'aprobada', NULL, datetime('now'))
         ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
      );
    }
    if (conectado) await sql(`UPDATE repartidores SET conectado = 1 WHERE usuario_id = '${id}'`);
    await espera(150);
  }
  return { P, token: await sesion(cuenta.usuario.id) };
}

const navegador = await chromium.launch();
async function capturas(idioma) {
  const en = idioma === 'en';
  const { P, token } = await armar(idioma);
  const locale = en ? 'en-US' : 'es-VE';
  // ───────── La página del enlace /join/<código> (celular).
  const ctxW = await navegador.newContext({ ...devices['Pixel 7'], baseURL: URL, locale });
  await ctxW.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const w = await ctxW.newPage();
  await w.goto(`${en ? '' : '/es'}/join/${P.codigo}`);
  await w.getByTestId('invitacion-flota').waitFor({ timeout: 60_000 });
  await espera(1_200);
  await w.screenshot({ path: archivo('invitacion', idioma), fullPage: false });
  await ctxW.close();

  // ───────── «Crear cuenta» de Driver abierta desde el enlace, con el código ya puesto (celular).
  // SIN_DRIVER=1 la salta (deja la captura que ya está) cuando la web de Driver no está armada en
  // .recorrido/sitio: sirve para rehacer solo el enlace y el panel (C-FLEET-PARTNER-NOMBRE).
  if (process.env.SIN_DRIVER !== '1') {
    const ctxD = await navegador.newContext({ ...devices['Pixel 7'], baseURL: URL, locale });
    await ctxD.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    // Quien llega del enlace ya llenó los primeros pasos: se abre en el último, el del código. El código
    // NO va en el borrador: lo pone el enlace (es lo que se comprueba).
    await ctxD.addInitScript(
      ([correo, telefono, pais]) =>
        localStorage.setItem(
          'tumbite.borrador.app-registro.anonimo',
          JSON.stringify({
            nombre: correo.startsWith('carlos') ? 'Carlos Ejemplo' : 'Michael Sample',
            correo,
            telefono,
            fechaNacimiento: '',
            sms: false,
            invitacion: '',
            paisTelefono: pais,
            pasoRegistro: 'final',
            lugar: '',
            __campos: {
              declarados: [
                'nombre',
                'correo',
                'telefono',
                'fechaNacimiento',
                'clave',
                'sms',
                'invitacion',
                'paisTelefono',
                'pasoRegistro',
                'lugar',
              ],
              libres: [],
            },
          }),
        ),
      [en ? 'michael@example.com' : 'carlos@ejemplo.com', P.telefono(9), P.pais],
    );
    const d = await ctxD.newPage();
    await d.goto(`/driver/?equipo=${P.codigo}`);
    const campo = d.getByTestId('registro-invitacion');
    await campo.waitFor({ timeout: 60_000 });
    await d.waitForFunction(
      (c) => globalThis.document.querySelector('[data-testid="registro-invitacion"]')?.value === c,
      P.codigo,
      { timeout: 30_000 },
    );
    // El aviso de borrador recuperado sale solo porque el guion abre el último paso: no es parte de lo
    // que ve quien llega del enlace.
    await d
      .getByTestId('empezar-de-nuevo')
      .evaluate((x) => x.parentElement?.remove())
      .catch(() => null);
    await campo.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await espera(900);
    await d.screenshot({ path: archivo('registro', idioma) });
    await ctxD.close();
  }

  // ───────── «Mi flota» del socio en el panel (computadora).
  const ctxP = await navegador.newContext({
    baseURL: URL,
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
    locale,
  });
  await ctxP.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  await ctxP.addCookies([
    { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
  ]);
  const p = await ctxP.newPage();
  // En producción el enlace y el QR dicen https://divoox.com/join/<código>; en este servidor local, su
  // dirección local. Se muestra el de producción, que es el que ve el socio.
  await p.route('**/datos/socio-flota/mi-flota', async (ruta) => {
    const r = await ruta.fetch();
    const cuerpo = await r.json();
    cuerpo.socio.enlace = `https://divoox.com/join/${cuerpo.socio.codigo}`;
    await ruta.fulfill({ response: r, json: cuerpo });
  });
  await p.goto('/panel/fleet');
  await p
    .getByTestId('mi-flota-tabla')
    .waitFor({ timeout: 60_000 })
    .catch(async (x) => {
      await p.screenshot({ path: join(RAIZ, '.recorrido', `fallo-socio-flota-${idioma}.png`) });
      throw x;
    });
  await espera(1_500);
  await p.screenshot({ path: archivo('mi-flota', idioma), fullPage: true });
  await ctxP.close();
}

try {
  if (process.env.SOLO_IDIOMA !== 'en') await capturas('es');
  if (process.env.SOLO_IDIOMA !== 'es') await capturas('en');
} finally {
  await navegador.close();
}
for (const [p, , nombre] of guardadas) {
  const celular = nombre !== 'mi-flota';
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    ...(celular ? ['-resize', '540', '0'] : []),
    p,
    '-o',
    join(
      DOCS,
      `recorrido-${p
        .split('/')
        .pop()
        .replace(/\.png$/, '.webp')}`,
    ),
  ]);
}
if (ENTREGA) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entregas elegida por quien corre el guion
  mkdirSync(ENTREGA, { recursive: true });
  for (const [p, idioma, nombre] of guardadas)
    copyFileSync(p, join(ENTREGA, `socio-flota-${nombre}-${idioma}.png`));
}
console.log('capturas del Socio de Flota listas en docs/capturas/recorrido/socio-flota-*.png');
