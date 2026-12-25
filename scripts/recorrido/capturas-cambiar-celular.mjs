/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection, security/detect-non-literal-regexp -- guion local: carpetas fijas del repositorio y llaves de idioma fijas «es» y «en» */
// C-CAMBIAR-CELULAR (24 dic 2026, Richard) — todos los países. Prueba EN PANTALLA, con el panel web
// real (/panel/settings, la misma página que abren por dentro la app de Divoox y Driver) contra el
// servidor LOCAL del recorrido (.recorrido; antes:
// PUERTO_RECORRIDO=8797 PUERTO_TWILIO=12127 node scripts/recorrido/preparar.mjs), del cambio de número
// de celular. No solo captura: cada paso lleva su comprobación y, si falla, el guion se para.
//   1. Cuenta con el celular YA confirmado: en «Mis datos» el número sale fijo, con «Celular confirmado».
//   2. Con la contraseña equivocada no cambia nada y lo dice debajo de la casilla.
//   3. Con la contraseña buena: el número nuevo queda guardado y la pantalla del código lo pide.
//   4. El código llega al número NUEVO (WhatsApp simulado), se escribe y la cuenta queda confirmada.
// Español con celulares de Venezuela; inglés con celulares de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
// Nombres neutros y números de ejemplo (555).
//   → docs/capturas/cambiar-celular/<nombre>-<es|en>.png
//   → apps/panel/public/docs/recorrido-celular-<nombre>-<es|en>.webp (Docs públicos, «Confirma tu celular»)
// Uso: node scripts/recorrido/capturas-cambiar-celular.mjs
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'cambiar-celular');
const DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const PUERTO_SMS = 12127;
const PUERTO_META = 12128;
for (const d of [SALIDA, DOCS]) mkdirSync(d, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// El SMS simulado y la cuenta oficial de WhatsApp simulada: guardan cada código enviado.
const mensajes = [];
const simulador = createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (d) => (cuerpo += d));
  req.on('end', () => {
    const b = new URLSearchParams(cuerpo);
    mensajes.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ sid: `SIM${mensajes.length}`, status: 'queued' }));
  });
}).listen(PUERTO_SMS);
const whatsapps = [];
const simuladorMeta = createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (d) => (cuerpo += d));
  req.on('end', () => {
    const b = JSON.parse(cuerpo || '{}');
    whatsapps.push({
      para: `+${b.to ?? ''}`,
      codigo: b.template?.components?.[0]?.parameters?.[0]?.text ?? '',
    });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ messages: [{ id: `wamid.sim${whatsapps.length}` }] }));
  });
}).listen(PUERTO_META);

const ARCHIVO_VARS = join(RAIZ, '.recorrido', '.dev.vars');
const VARS_LOCALES = {
  SMS_PREFIJOS: '+1,+58',
  WHATSAPP_ENCENDIDO: 'si',
  WHATSAPP_PREFIJOS: '+1,+58',
  META_WHATSAPP_TOKEN: 'token-del-simulador-local',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_WHATSAPP_API_URL: `http://localhost:${PUERTO_META}`,
};
for (const [k, v] of Object.entries(VARS_LOCALES))
  if (!new RegExp(`^${k}=`, 'm').test(readFileSync(ARCHIVO_VARS, 'utf8')))
    appendFileSync(ARCHIVO_VARS, `\n${k}=${v}\n`);
const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    new globalThis.URL(URL).port,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.87.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const filas = (r) => r.filas ?? r.results ?? r;
function comprobar(cond, paso, evidencia) {
  if (!cond) throw new Error(`FALLA ${paso}: ${evidencia}`);
  console.log(`  ✓ ${paso}: ${evidencia}`);
}

const L = {
  es: {
    locale: 'es-US',
    nombre: 'Laura Pérez',
    correo: 'laura.perez@ejemplo.com',
    lugar: ['VE', 'Mérida', 'El Vigía'],
    viejo: '+584145550177',
    nuevo: '04145550142',
    confirmado: 'Celular confirmado',
    tarjeta: 'Cambiar número de celular',
    numero: 'Número nuevo',
    clave: 'Tu contraseña, para confirmar',
    boton: 'Cambiar número',
    claveMala: 'La contraseña no es correcta.',
    titulo: 'Confirma tu celular',
    listo: 'Tu celular quedó confirmado',
  },
  en: {
    locale: 'en-US',
    nombre: 'Jamie Lee',
    correo: 'jamie.lee@example.com',
    lugar: ['US', 'Michigan', 'Novi'],
    viejo: '+12485550177',
    nuevo: '2485550142',
    confirmado: 'Mobile confirmed',
    tarjeta: 'Change mobile number',
    numero: 'New number',
    clave: 'Your password, to confirm',
    boton: 'Change number',
    claveMala: 'That password isn’t correct.',
    titulo: 'Confirm your cell phone',
    listo: 'Your cell phone is confirmed',
  },
};

function webp(nombre, idioma) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    '-resize',
    '540',
    '0',
    join(SALIDA, `${nombre}-${idioma}.png`),
    '-o',
    join(DOCS, `recorrido-celular-${nombre}-${idioma}.webp`),
  ]);
  console.log(`  → recorrido-celular-${nombre}-${idioma}.webp`);
}

let navegador;
// La página a la vista, para decir qué mostraba si un paso falla.
let pagina;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${URL}/datos/salud`).then(
        () => true,
        () => false,
      )
    )
      break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2_000);
  }
  await sql("DELETE FROM config WHERE clave = 'telefono_codigo_paises'");
  // Los números y correos de ejemplo de una pasada anterior quedan libres.
  await sql(
    "UPDATE usuarios SET telefono = NULL, telefono_canonico = NULL, correo = id || '@apartado.test', correo_canonico = NULL WHERE correo IN ('laura.perez@ejemplo.com', 'jamie.lee@example.com') OR correo LIKE 'cambio.%'",
  );
  await sql('DELETE FROM envios_codigo_telefono');
  navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    console.log(`— ${idioma}`);
    const r = await pedir('POST', '/datos/cuentas/registro', {
      nombre: T.nombre,
      correo: `cambio.${idioma}${randomBytes(4).toString('hex')}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'cliente',
      idioma,
      telefono: T.viejo,
      verificaTelefono: true,
    });
    const id = r.usuario.id;
    // Con su ciudad ya elegida (la del idioma), para que el panel no la pregunte antes.
    await sql(
      `UPDATE usuarios SET lugar_pais = '${T.lugar[0]}', lugar_estado = '${T.lugar[1]}', lugar_ciudad = '${T.lugar[2]}',
         lugar_id = 'ej:${T.lugar[2]}', lugar_lat = 0, lugar_lng = 0, lugar_en = datetime('now') WHERE id = '${id}'`,
    );
    // La cuenta ya tiene su celular y su correo confirmados (es el caso de quien cambia de número).
    await sql(
      `UPDATE usuarios SET correo = '${T.correo}', correo_confirmado_en = datetime('now'), telefono_verificado_en = datetime('now'), fecha_nacimiento = '1990-03-15' WHERE id = '${id}'`,
    );
    const ctx = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      baseURL: URL,
      locale: T.locale,
      timezoneId: idioma === 'en' ? 'America/Detroit' : 'America/Caracas',
    });
    await ctx.addInitScript((i) => {
      localStorage.setItem('tumbite.idioma', i);
    }, idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: r.token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const p = await ctx.newPage();
    pagina = p;
    const foto = async (nombre, donde) => {
      await espera(500);
      await (donde ?? p).screenshot({ path: join(SALIDA, `${nombre}-${idioma}.png`) });
      webp(nombre, idioma);
    };

    // 1. El celular confirmado sale fijo en «Mis datos» y tiene su tarjeta para cambiarlo.
    await p.goto('/panel/settings');
    const tarjeta = p.getByTestId('config-cambiar-celular');
    await tarjeta.waitFor({ timeout: 60_000 });
    await p.getByTestId('config-celular-fijo').getByText(T.confirmado).waitFor();
    comprobar(
      (await p.getByTestId('config-celular-fijo').locator('input').count()) === 0,
      'el celular confirmado no se edita en «Mis datos»',
      T.confirmado,
    );
    await tarjeta.getByRole('heading', { name: T.tarjeta }).waitFor();

    // 2. Con la contraseña equivocada no cambia nada.
    await tarjeta.getByLabel(T.numero).fill(T.nuevo);
    await tarjeta.getByLabel(T.clave, { exact: true }).fill('otra-clave-que-no-es');
    await tarjeta.getByTestId('config-cambiar-celular-boton').click();
    await tarjeta.getByText(T.claveMala).waitFor({ timeout: 30_000 });
    const sigue = filas(await sql(`SELECT telefono AS t FROM usuarios WHERE id = '${id}'`))[0]?.t;
    comprobar(sigue === T.viejo, 'con la contraseña equivocada el número no cambia', sigue);

    // 3. Con la contraseña buena: la foto de la tarjeta llena, y el cambio.
    await tarjeta.getByLabel(T.clave, { exact: true }).fill(DATOS.clave);
    comprobar(
      (await tarjeta.getByText(T.claveMala).count()) === 0,
      'al corregir la contraseña, el aviso de antes se va',
      'sin aviso',
    );
    await tarjeta.scrollIntoViewIfNeeded();
    await tarjeta.getByRole('heading', { name: T.tarjeta }).click();
    await foto('ajustes', tarjeta);
    const antesWa = whatsapps.length;
    const antesSms = mensajes.length;
    await tarjeta.getByTestId('config-cambiar-celular-boton').click();
    await p.getByTestId('puerta-celular').waitFor({ timeout: 60_000 });
    await p.getByText(T.titulo).first().waitFor();
    const f = filas(
      await sql(
        `SELECT telefono AS t, telefono_verificado_en AS v, sms_consentido_en AS s FROM usuarios WHERE id = '${id}'`,
      ),
    )[0];
    comprobar(
      f?.t?.endsWith('0142') && !f.v && !f.s,
      'el número nuevo quedó guardado y por confirmar',
      f?.t,
    );
    const h = filas(
      await sql(`SELECT anterior, nuevo FROM cambios_telefono WHERE usuario_id = '${id}'`),
    );
    comprobar(
      h.length === 1 && h[0].anterior === T.viejo,
      'el cambio quedó anotado',
      `${h[0]?.anterior} → ${h[0]?.nuevo}`,
    );

    // 4. El código llega al número NUEVO y confirma la cuenta.
    if ((await p.getByTestId('codigo-celular').count()) === 0)
      await p.getByTestId('celular-mandar').click();
    await p.getByTestId('codigo-celular').waitFor({ timeout: 30_000 });
    for (let i = 0; i < 30 && whatsapps.length === antesWa && mensajes.length === antesSms; i++)
      await espera(300);
    const porWa = whatsapps.length > antesWa ? whatsapps.at(-1) : null;
    const porSms = mensajes.length > antesSms ? mensajes.at(-1) : null;
    const para = porWa?.para ?? porSms?.para ?? '';
    comprobar(para.endsWith('0142'), 'el código sale al número nuevo', para || 'ninguno');
    await foto('nuevo');
    const codigo = porWa?.codigo || /(\d{6})/.exec(porSms?.texto ?? '')?.[1];
    await p.getByTestId('codigo-celular').fill(codigo);
    await p.getByTestId('celular-confirmado').waitFor({ timeout: 30_000 });
    await p.getByText(T.listo).waitFor();
    const fin = filas(
      await sql(`SELECT telefono_verificado_en AS v FROM usuarios WHERE id = '${id}'`),
    )[0];
    comprobar(Boolean(fin?.v), 'el número nuevo quedó confirmado', 'sí');
    await p.getByTestId('celular-continuar').click();
    await p.getByTestId('config-celular-fijo').getByText(T.confirmado).waitFor({ timeout: 30_000 });
    comprobar(true, 'de vuelta en Configuración, el número nuevo sale confirmado', T.confirmado);
    await ctx.close();
  }
  console.log('capturas: todo salió');
} catch (e) {
  // Qué había en pantalla al fallar: la foto y el comienzo del texto.
  const fallo = join(tmpdir(), 'cambiar-celular-fallo.png');
  await pagina?.screenshot({ path: fallo }).catch(() => {});
  const texto = await pagina
    ?.locator('body')
    .innerText()
    .catch(() => '');
  console.error(`en pantalla (${pagina?.url() ?? 'sin página'}; foto en ${fallo}):`);
  console.error((texto ?? '').replace(/\s+/g, ' ').slice(0, 700));
  throw e;
} finally {
  await navegador?.close();
  simulador.close();
  simuladorMeta.close();
  try {
    process.kill(-servidor.pid);
  } catch {
    // ya estaba apagado
  }
}
