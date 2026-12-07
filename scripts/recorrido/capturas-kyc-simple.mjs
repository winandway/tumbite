// C-KYC-SIMPLE (28 nov 2026) — todos los países. Toma, contra un servidor LOCAL propio, las capturas de
// la ayuda interna «Verificación del conductor: la luz y la lista de documentos»: un conductor a medio
// camino (identidad enviada y su moto en revisión), y el mismo con todo aprobado. NO toca el sitio de
// pruebas ni producción. Datos neutros.
//   activacion-kyc-<es|en>       → la ficha: luz roja «Le falta…» y la lista con sus botones
//   activacion-kyc-verde-<es|en> → la misma, con la luz verde «Puede trabajar»
//   activacion-bandeja-<es|en>   → la pestaña «Por revisar» con la luz debajo de cada persona
//   C-KYC-UN-SOLO-LUGAR (6 dic 2026): en ENTREGAS, además, «Pueden trabajar», la fila «Nuevo» de quien
//   ya trabaja y sube otra licencia, y la franja «Nuevo: … subió …» con «Revisar», a 375 px y en escritorio.
// Además deja en ENTREGAS (si se da) las mismas en PNG, la del celular (375 px) y la lista de Repartidores.
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// En español, una ciudad de habla hispana (El Vigía); en inglés, Estados Unidos (Miami).
// Antes: npm run build -w @tumbite/panel
// Uso: ENTREGAS=~/Documents/Entregas/Divoox/kyc-simple PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-kyc-simple.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8797';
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

const servidor = spawn(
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
const apagar = () => {
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.87.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
// Una foto neutra de verdad (silueta gris), para que las miniaturas no salgan rotas en la captura.
const JPEG = execFileSync('python3', [
  '-c',
  `import io,sys
from PIL import Image, ImageDraw
i = Image.new('RGB', (240, 240), (226, 229, 234))
d = ImageDraw.Draw(i)
d.ellipse((80, 40, 160, 120), fill=(160, 166, 175))
d.ellipse((40, 130, 200, 290), fill=(160, 166, 175))
b = io.BytesIO(); i.save(b, 'JPEG', quality=85); sys.stdout.buffer.write(b.getvalue())`,
]);
async function subir(ruta, token) {
  const r = await fetch(`${URL}${ruta}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'image/jpeg',
      'cf-connecting-ip': `10.87.1.${++ip % 250}`,
    },
    body: JPEG,
  });
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${(await r.text()).slice(0, 120)}`);
}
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

const ENTREGAS = process.env.ENTREGAS ?? '';
if (ENTREGAS) mkdirSync(ENTREGAS, { recursive: true });
const copiaEntrega = (png, nombre) => {
  if (ENTREGAS) cpSync(png, join(ENTREGAS, `${nombre}.png`));
};

const L = {
  es: {
    locale: 'es-US',
    zona: {
      id: 'VE-MER-ELVIGIA',
      nombre: 'El Vigía',
      lat: 8.6136,
      lng: -71.6566,
      radioKm: 15,
      zonaHoraria: 'America/Caracas',
    },
    pais: 'VE',
    persona: ['Andrés Rojas', 'andres.rojas.kyc@ejemplo.com'],
    placa: { placa: 'AB1C23D' },
  },
  en: {
    locale: 'en-US',
    zona: null, // Miami ya está en la base
    pais: 'US',
    persona: ['Michael Brown', 'michael.brown.kyc@ejemplo.com'],
    placa: { placa: 'ABC1234', placaEstado: 'FL' },
  },
};

const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });

let navegador;
try {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg) await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    if (T.zona) {
      const z = T.zona;
      await sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
                VALUES ('${z.id}', '${z.nombre}', 'VE', 'USD', '${z.zonaHoraria}', ${z.lat}, ${z.lng}, ${z.radioKm}, 1)`);
    }
    const zonaId = T.zona?.id ?? 'US-FL-MIAMI';
    const [nombre, correo] = T.persona;
    const c = await pedir('POST', '/datos/cuentas/registro', {
      nombre,
      correo,
      clave: DATOS.clave,
      rol: 'repartidor',
      idioma,
    });
    await pedir('PUT', '/datos/conductor/ciudad', { zonaId }, c.token);
    await pedir('GET', '/datos/conductor/verificacion', undefined, c.token);
    for (const pieza of ['doc_frente', 'doc_reverso', 'selfie'])
      await subir(`/datos/kyc/foto/${pieza}`, c.token);
    await pedir('POST', '/datos/kyc/enviar', { docTipo: 'licencia' }, c.token);
    const v = await pedir(
      'POST',
      '/datos/conductor/vehiculos',
      {
        tipo: 'moto',
        marca: 'Motos Divoox',
        modelo: 'M150',
        anio: 2023,
        color: 'Negro',
        ...T.placa,
      },
      c.token,
    );
    for (const t of ['registro', 'seguro', 'seguro_pasajeros', 'foto_frente', 'foto_placa'])
      await subir(`/datos/conductor/vehiculos/${v.id}/documentos?tipo=${t}`, c.token);
    await pedir('POST', `/datos/conductor/vehiculos/${v.id}/enviar`, {}, c.token).catch(() => null);

    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 900 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    const ficha = async (nombreCaptura) => {
      await s.goto(`/panel/${ruta}/verifications/${c.usuario.id}`);
      const k = s.getByTestId('kyc-simple');
      await k.waitFor({ timeout: 60_000 });
      await s
        .locator('.kyc-doc-foto img')
        .first()
        .waitFor({ timeout: 30_000 })
        .catch(() => null);
      await espera(1200);
      const png = join(ORIGINALES_PRIVADAS, `${nombreCaptura}.png`);
      await k.screenshot({ path: png });
      guardar(png, nombreCaptura);
      copiaEntrega(png, `despues-${nombreCaptura}`);
    };

    // 1. A medio camino: luz roja con lo que le falta y quién lo hace.
    await ficha(`activacion-kyc-${idioma}`);

    // 2. La bandeja, con la luz debajo de cada persona.
    await s.goto(`/panel/${ruta}/verifications`);
    await s.getByTestId('kyc-lista').waitFor({ timeout: 60_000 });
    await s.getByTestId('orden-bandeja').selectOption('cerca');
    await s
      .locator('select', { has: s.locator(`option[value="${zonaId}"]`) })
      .first()
      // El filtro de ciudad ya no es un <select> en todas las pantallas: si no está, se sigue sin él.
      .selectOption(zonaId, { timeout: 3000 })
      .catch(() => null);
    await s.getByText(nombre).first().waitFor({ timeout: 30_000 });
    await s.getByTestId('luz-trabajo').first().waitFor({ timeout: 30_000 });
    await espera(800);
    let png = join(ORIGINALES_PRIVADAS, `activacion-bandeja-${idioma}.png`);
    await s.screenshot({ path: png });
    guardar(png, `activacion-bandeja-${idioma}`);
    copiaEntrega(png, `despues-activacion-bandeja-${idioma}`);

    // 3. En el celular (375 px), la misma ficha (solo para la entrega: que nada se corte).
    if (ENTREGAS) {
      await s.setViewportSize({ width: 375, height: 812 });
      await s.goto(`/panel/${ruta}/verifications/${c.usuario.id}`);
      await s.getByTestId('kyc-simple').waitFor({ timeout: 60_000 });
      await espera(1200);
      await s.screenshot({
        path: join(ENTREGAS, `despues-celular-375-${idioma}.png`),
        fullPage: true,
      });
      const ancho = await s.evaluate(() => globalThis.document.documentElement.scrollWidth);
      console.log(`celular ${idioma}: ancho de la página ${ancho} px`);
      await s.setViewportSize({ width: 1180, height: 900 });
    }

    // 4. Todo aprobado por el equipo con los mismos botones (identidad, papeles y moto) y saldo: verde.
    await s.goto(`/panel/${ruta}/verifications/${c.usuario.id}`);
    await s.getByTestId('kyc-simple').waitFor({ timeout: 60_000 });
    s.on('dialog', (d) => void d.accept());
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      const boton = s.locator('[data-testid^="aprobar-"]:not([disabled])').first();
      if (!(await boton.count())) break;
      await boton.click();
      await espera(1500);
    }
    await sql(`INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
               VALUES ('rec-kyc-${c.usuario.id}', '${c.usuario.id}', 'prepago', '${T.pais}', 'USD', 10000, 'recarga', 'rec-kyc-${c.usuario.id}')`).catch(
      (e) => console.error('saldo de prueba', e.message),
    );
    await ficha(`activacion-kyc-verde-${idioma}`);

    // 4b. C-KYC-UN-SOLO-LUGAR: con todo aprobado y saldo, está en «Pueden trabajar»; si sube otra
    // licencia, pasa a «Por revisar» con «Nuevo» y suena la franja con quién y qué subió.
    if (ENTREGAS) {
      const pestana = async (estado, archivo) => {
        for (const [ancho, alto] of [
          [1280, 900],
          [375, 812],
        ]) {
          await s.setViewportSize({ width: ancho, height: alto });
          await s.goto(`/panel/${ruta}/verifications`);
          await s.getByTestId(`pestana-${estado}`).click({ timeout: 60_000 });
          await s.getByText(nombre).first().waitFor({ timeout: 30_000 });
          await espera(900);
          await s.screenshot({
            path: join(
              ENTREGAS,
              `${archivo}-${ancho === 375 ? '375' : 'escritorio'}-${idioma}.png`,
            ),
            fullPage: ancho === 375,
          });
        }
        await s.setViewportSize({ width: 1180, height: 900 });
      };
      await pestana('pueden_trabajar', 'pueden-trabajar');
      // La franja solo suena por lo que llega con el panel abierto: se abre primero y se sube después.
      await s.goto(`/panel/${ruta}/verifications`);
      await s.getByTestId('pestana-por_revisar').waitFor({ timeout: 60_000 });
      await espera(6000);
      await subir('/datos/conductor/papeles?tipo=licencia_conducir&vence=2030-01-01', c.token);
      const franja = s.getByTestId('alarma-revisar');
      await franja.waitFor({ timeout: 60_000 }).catch(() => null);
      await espera(600);
      await s.screenshot({ path: join(ENTREGAS, `franja-revisar-escritorio-${idioma}.png`) });
      await pestana('por_revisar', 'por-revisar-nuevo');
      // «Revisar» abre la ficha en el documento que llegó.
      await s.goto(`/panel/${ruta}/verifications/${c.usuario.id}#doc-licencia_conducir`);
      await s.getByTestId('kyc-simple').waitFor({ timeout: 60_000 });
      await espera(1500);
      await s.screenshot({ path: join(ENTREGAS, `ficha-en-el-documento-${idioma}.png`) });
    }

    // 5. La lista de Repartidores con su columna «Activación» (solo para la entrega).
    if (ENTREGAS) {
      await s.goto(`/panel/${ruta}/drivers?cuentas=todas&q=${encodeURIComponent(nombre)}`);
      await s
        .getByTestId('luz-trabajo')
        .first()
        .waitFor({ timeout: 60_000 })
        .catch(() => null);
      await espera(1000);
      await s.screenshot({ path: join(ENTREGAS, `despues-repartidores-${idioma}.png`) });
    }
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de la ficha KYC en la carpeta privada');
