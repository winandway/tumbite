// C-TIMBRE-BIENVENIDA (18 dic 2026) — capturas REALES de Divoox Driver (web) de la prueba de timbre para
// la guía pública de Docs «La prueba de timbre». Contra el servidor LOCAL del recorrido, sin tocar el
// sitio de pruebas ni producción. Antes:
//   SOLO_SERVIDOR=1 PUERTO_RECORRIDO=<p> node scripts/recorrido/preparar.mjs
//   URL_API=http://localhost:<p> npm run build:repartidor-web   y copiar apps/repartidor/dist-web a .recorrido/sitio/driver
// Español en El Vigía (ciudad hispana) e inglés en Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Pasos: tarjeta en el inicio (conectado) → «Hacer la prueba» → cuenta regresiva en 3 → la oferta de
// PRUEBA → «Aceptar» → «¡Te llegó!»; después «Probar el timbre» en Cuenta, se deja vencer la oferta y
// sale el resultado de fallo con qué revisar (en el servidor local no hay celular con avisos).
//   → apps/panel/public/docs/recorrido-timbre-bienvenida-<tarjeta|cuenta|oferta|ok|fallo>-<es|en>.webp (540×960)
// Uso: node scripts/recorrido/capturas-driver-timbre-bienvenida.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { deslizar } from './deslizar.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const secreto = { 'x-reloj-secreto': DATOS.relojSecreto };

let ip = 0;
const pedir = async (metodo, ruta, cuerpo, token, extra = {}) => {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.79.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d)}`);
  return d;
};
const sql = (q) => pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, secreto);
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, secreto);
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};

const NOVI = { id: 'US-MI-NOVI', nombre: 'Novi', lat: 42.4806, lng: -83.4755, radioKm: 15 };
const LUGAR = {
  es: { lat: 8.6219, lng: -71.6506 },
  en: { lat: 42.4915, lng: -83.4706 },
};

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

/** El conductor de cada idioma, con su cuenta ya aprobada (avisada) y libre. */
async function conductor(idioma) {
  let id;
  let zona;
  if (idioma === 'es') {
    execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
      cwd: RAIZ,
      env: {
        ...process.env,
        URL_PRUEBAS: URL,
        RELOJ_SECRETO: DATOS.relojSecreto,
        CIUDAD_VE: 'el-vigia',
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    id = 'zz-mtve-k';
    zona = 'VE-MER-ELVIGIA';
  } else {
    const a = await interno('carro/armar');
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${NOVI.id}', '${NOVI.nombre}', 'US', 'USD', 'America/Detroit', ${NOVI.lat}, ${NOVI.lng}, ${NOVI.radioKm}, 1)`,
    );
    await interno('carro/conductor', {
      quien: 'us',
      zonaId: NOVI.id,
      lat: NOVI.lat,
      lng: NOVI.lng,
    });
    await pedir(
      'POST',
      '/datos/repartidor/terminos',
      { version: a.versionTerminos },
      a.tokens.conductorUs,
    );
    id = a.ids.conductorUs;
    zona = NOVI.id;
  }
  // eslint-disable-next-line security/detect-object-injection -- idioma es 'es' o 'en', fijo en este guion
  const o = LUGAR[idioma];
  // Cuenta aprobada y avisada (el aviso «Tu cuenta está lista» ya salió), libre y SIN conectar:
  // se conecta deslizando, como lo hace el conductor.
  await sql(
    `UPDATE repartidores SET activacion_avisada_en = datetime('now'), conectado = 0, lat = ${o.lat}, lng = ${o.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${id}'`,
  );
  await sql(`DELETE FROM pruebas_timbre WHERE conductor_id = '${id}'`).catch(() => null);
  if (idioma === 'en') {
    // Novi en el servidor local no trae servicios abiertos: se abre Carro ahí, con su habilitación.
    for (const q of [
      `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('carro', '${zona}', 'disponible') ON CONFLICT DO UPDATE SET estado = 'disponible'`,
      `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${id}', 'carro', 'aprobada', 'zz-timbre', datetime('now')) ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
      `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${id}', 'carro', 1) ON CONFLICT DO UPDATE SET activa = 1`,
      "UPDATE servicios SET estado = 'disponible' WHERE id = 'carro'",
    ])
      await sql(q).catch((e) => console.error('novi:', String(e).slice(0, 200)));
  }
  // Su ciudad y su celular ya confirmados (si no, la app abre «¿Dónde vives?»).
  const [pais, estado, ciudad, lugarId] =
    idioma === 'es'
      ? ['VE', 'Mérida', 'El Vigía', 've-mer-el-vigia']
      : ['US', 'MI', 'Novi', 'us-mi-novi'];
  await sql(
    `UPDATE usuarios SET telefono_verificado_en = datetime('now'), zona_id = '${zona}',
       lugar_pais = '${pais}', lugar_estado = '${estado}', lugar_ciudad = '${ciudad}', lugar_id = '${lugarId}',
       lugar_lat = ${o.lat}, lugar_lng = ${o.lng}, lugar_en = datetime('now') WHERE id = '${id}'`,
  );
  const token = await sesion(id);
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'web', desde: 'aviso' },
    token,
  ).catch(() => null);
  return { id, zona, token };
}

const fuera = [];
let navegador;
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
  navegador = await chromium.launch();
  for (const idioma of (process.env.IDIOMAS ?? 'es,en').split(',')) {
    const en = idioma === 'en';
    const c = await conductor(idioma);
    if (process.env.SIN_NAVEGADOR) {
      console.log(
        JSON.stringify(
          await pedir('GET', '/datos/conductor/panel-servicios', undefined, c.token),
          null,
          1,
        ).slice(0, 3000),
      );
      continue;
    }
    // eslint-disable-next-line security/detect-object-injection -- idioma es 'es' o 'en', fijo en este guion
    const o = LUGAR[idioma];
    const ctx = await navegador.newContext({
      viewport: { width: 360, height: 640 },
      deviceScaleFactor: 1.5,
      isMobile: true,
      hasTouch: true,
      baseURL: URL,
      locale: en ? 'en-US' : 'es-VE',
      ...(en ? { timezoneId: 'America/Detroit' } : {}),
      geolocation: { latitude: o.lat, longitude: o.lng },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([pase, u, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${u}`, '1');
        localStorage.setItem('divoox:anuncio-interno:flota-pesada-2027', '2999-12-31');
      },
      [c.token, c.id, idioma],
    );
    const p = await ctx.newPage();
    pagina = p;
    const foto = async (nombre) => {
      const png = await p.screenshot();
      await sharp(png)
        .resize(540, 960)
        .webp({ quality: 62, effort: 6 })
        .toFile(join(SALIDA, `recorrido-timbre-bienvenida-${nombre}-${idioma}.webp`));
      console.log(`✓ ${nombre}-${idioma}`);
    };
    const cerrarHojas = async () => {
      for (let i = 0; i < 3; i++) {
        const b = p.getByText(en ? 'Not now' : 'Ahora no', { exact: true }).first();
        if (!(await b.isVisible().catch(() => false))) return;
        // La tarjeta de la prueba también dice «Ahora no»: no se toca.
        if (
          await p
            .getByTestId('tarjeta-timbre-bienvenida')
            .isVisible()
            .catch(() => false)
        )
          return;
        await b.click().catch(() => null);
        await espera(500);
      }
    };

    await p.goto('/driver/');
    // Los avisos de la primera vez (aviso de IA, permisos): se aceptan para llegar al inicio.
    await espera(4000);
    const ia = p.getByTestId('aviso-ia');
    if (await ia.isVisible().catch(() => false)) {
      await p.getByTestId('aviso-ia-casilla').click();
      await p.getByTestId('aviso-ia-detalle-acepto').click();
      await p.getByTestId('aviso-ia-aceptar').click();
      await espera(1500);
    }
    await cerrarHojas();
    // Conectarse deslizando.
    try {
      await deslizar(p, 'conectarme');
    } catch {
      // Sin la barra (servidor local sin servicios abiertos en la ciudad): se abre Moto y Carro ahí,
      // se vuelve a abrir la app y se conecta deslizando.
      await sql(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado) SELECT id, '${c.zona}', 'disponible' FROM servicios WHERE id IN ('moto', 'carro') ON CONFLICT DO UPDATE SET estado = 'disponible'`,
      ).catch(() => null);
      await sql(
        `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) SELECT '${c.id}', id, 1 FROM servicios WHERE id IN ('moto', 'carro') ON CONFLICT DO UPDATE SET activa = 1`,
      ).catch(() => null);
      await p.reload();
      await espera(4000);
      await cerrarHojas();
      await deslizar(p, 'conectarme');
    }
    await p
      .getByTestId('tarjeta-timbre-bienvenida')
      .waitFor({ timeout: 60_000 })
      .catch(async (e) => {
        if (process.env.DEPURAR) {
          await p.screenshot({ path: join(process.env.DEPURAR, `fallo-${idioma}.png`) });
          console.error(
            await pedir('GET', '/datos/conductor/timbre-bienvenida', undefined, c.token),
          );
        }
        throw e;
      });
    await cerrarHojas();
    await p.getByTestId('tarjeta-timbre-bienvenida').scrollIntoViewIfNeeded();
    await espera(1500);
    await foto('tarjeta');

    // «Hacer la prueba» → «Empezar la cuenta» → la cuenta regresiva en 3.
    await p.getByTestId('timbre-hacer-prueba').click();
    await p.getByTestId('timbre-empezar').click();
    await p.getByTestId('timbre-cuenta').waitFor({ timeout: 30_000 });
    // Se espera, dentro de la página, a que la cuenta regresiva llegue a 3.
    await p.waitForFunction(
      () =>
        globalThis.document.querySelector('[data-testid="timbre-cuenta"]')?.textContent?.trim() ===
        '3',
      undefined,
      { timeout: 60_000, polling: 50 },
    );
    await foto('cuenta');

    // La oferta de PRUEBA llega por el camino de siempre.
    await p
      .getByText(en ? 'RING TEST' : 'PRUEBA DE TIMBRE')
      .first()
      .waitFor({ timeout: 60_000 });
    await espera(1200);
    await foto('oferta');
    await p
      .getByRole('button', { name: en ? 'Accept' : 'Aceptar' })
      .first()
      .click();
    await p.getByTestId('timbre-ok').waitFor({ timeout: 60_000 });
    await espera(800);
    await foto('ok');
    await p.getByTestId('timbre-listo').click();

    // Segunda vuelta desde Cuenta → «Probar el timbre»; la oferta se deja vencer.
    await p
      .getByRole('tab', { name: en ? 'Account' : 'Cuenta' })
      .first()
      .click()
      .catch(() => null);
    await p.getByTestId('cuenta-timbre').click({ timeout: 30_000 });
    await p.getByTestId('timbre-empezar').click();
    await p
      .getByText(en ? 'RING TEST' : 'PRUEBA DE TIMBRE')
      .first()
      .waitFor({ timeout: 90_000 });
    await p.getByTestId('timbre-fallo').waitFor({ timeout: 180_000 });
    await espera(800);
    await foto('fallo');
    await ctx.close();
  }
} catch (e) {
  if (process.env.DEPURAR)
    await pagina?.screenshot({ path: join(process.env.DEPURAR, 'error.png') }).catch(() => null);
  fuera.push(String(e?.stack ?? e));
} finally {
  await navegador?.close().catch(() => null);
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya terminó */
  }
}
if (fuera.length) {
  console.error(fuera.join('\n'));
  process.exit(1);
}
