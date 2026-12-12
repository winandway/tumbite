// C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, orden de Richard por Gerencia) — Venezuela hoy; la pieza
// sirve a cualquier zona. Capturas REALES de «El Aguinaldo Divoox» contra un servidor LOCAL propio
// (nunca el sitio de pruebas ni producción):
//   aguinaldo-cliente-<es|en>             → la tarjeta del inicio del cliente nuevo
//   aguinaldo-driver-aviso-<es|en>        → Divoox Driver: el aviso con la casilla marcada, «Aceptar» y «Ahora no»
//   aguinaldo-driver-avance-<es|en>       → Divoox Driver: después de aceptar, sus carreras y sus puntos
// Desde el 12 dic 2026 primero se invita a los conductores (aceptan con su chulito) y los clientes no
// ven nada hasta que el dueño la enciende: la foto del panel lleva el contador en vivo con respuestas
// de ejemplo (aceptaron, «Ahora no», lo vio sin responder y uno sacado por su Gerente de Zona).
//     → apps/panel/public/docs/ (públicas: la guía de Docs) y docs/capturas/funciones/
//   aguinaldo-super-panel-<es|en>         → el bloque del panel (Promociones)
//     → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas: el superadmin no va a Docs)
// C-CAPTURAS-POR-IDIOMA: en español, El Vigía (Venezuela); en inglés, Novi (Michigan). Nombres y
// celulares de ejemplo (C-DOCS-SIN-DATOS-REALES). Las respuestas de la tarjeta del cliente y de Driver
// van fijas (el servidor local no tiene viajes reales); las pantallas son las de las apps de verdad.
// Antes: PUERTO_RECORRIDO=8797 node scripts/recorrido/preparar.mjs  (compila panel, cliente y Driver)
// Uso: PUERTO_AGUINALDO=8797 node scripts/recorrido/capturas-aguinaldo.mjs
/* global document -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; idiomas es/en */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_AGUINALDO ?? '8797';
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SIN_COMPILAR: '1', PUERTO_RECORRIDO: PUERTO },
});
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'funciones');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, PUBLICAS, ORIGINALES_PUBLICAS])
  mkdirSync(d, { recursive: true });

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
      'cf-connecting-ip': `10.88.0.${++ip % 250}`,
      ...(metodo !== 'GET' ? { 'idempotency-key': crypto.randomUUID() } : {}),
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
    'x-reloj-secreto': DATOS.relojSecreto,
  });

// La versión de hoy del aviso de la IA (sin ella, Driver vuelve a mostrar el aviso y tapa la tarjeta).
const VERSION_AVISO_IA = /VERSION_AVISO_IA = '([^']+)'/.exec(
  readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'avisoIaVersion.ts'), 'utf8'),
)?.[1];

const aWebp = (png, webp, ancho, calidad = 82) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    String(calidad),
    '-m',
    '6',
    ...(ancho ? ['-resize', String(ancho), '0'] : []),
    png,
    '-o',
    webp,
  ]);

const CIUDAD = {
  es: {
    id: 'VE-MER-ELVIGIA',
    nombre: 'El Vigía',
    pais: 'VE',
    tz: 'America/Caracas',
    lat: 8.6219,
    lng: -71.6506,
    lugar: {
      pais: 'VE',
      estado: 'L',
      municipio: 'Alberto Adriani',
      ciudad: 'El Vigía',
      lugarId: 'gn:3830307',
    },
    conductores: [
      ['Carlos Ejemplo', '+584140000101', 14],
      ['María Ejemplo', '+584140000102', 20],
      ['José Ejemplo', '+584140000103', 6],
      ['Pedro Ejemplo', '+584140000105', 0, 'ahora_no'],
      ['Ana Ejemplo', '+584140000106', 0, 'visto'],
      ['Rosa Ejemplo', '+584140000104', 0, 'Lo pidió por su Gerente de Zona'],
    ],
  },
  en: {
    id: 'US-MI-NOVI',
    nombre: 'Novi',
    pais: 'US',
    tz: 'America/Detroit',
    lat: 42.4806,
    lng: -83.4755,
    lugar: {
      pais: 'US',
      estado: 'MI',
      municipio: 'Oakland County',
      ciudad: 'Novi',
      lugarId: 'gn:5004005',
    },
    conductores: [
      ['Alex Example', '+12485550101', 14],
      ['Jamie Example', '+12485550102', 20],
      ['Sam Example', '+12485550103', 6],
      ['Drew Example', '+12485550105', 0, 'ahora_no'],
      ['Morgan Example', '+12485550106', 0, 'visto'],
      ['Casey Example', '+12485550104', 0, 'Asked through their Zone Manager'],
    ],
  },
};

// Lo que ve el conductor en Driver (respuesta fija: sin viajes reales en el servidor local).
// `invitado`: todavía no responde (el aviso abierto); si no, ya aceptó y lleva 12 de 20.
const estadoDriver = (c, invitado) => ({
  fundador: invitado
    ? {
        zonaId: c.id,
        activa: false,
        abierta: true,
        apuntado: false,
        invitacion: true,
        mostrarAviso: true,
        respuesta: null,
        visto: false,
        sacado: false,
        apuntadoEn: null,
        puntos: 0,
        carreras: 0,
        hechas: 0,
        nivel: 'ninguno',
        carrerasMax: 20,
        puntosCarrera: 100,
        montoMax: 200,
        topeDiario: 6,
        diasSinCobro: 15,
        venceEn: null,
        premiosTope: 100,
        premiosLibres: 100,
        sinCobroHasta: null,
      }
    : {
        zonaId: c.id,
        activa: true,
        abierta: true,
        invitacion: false,
        mostrarAviso: false,
        respuesta: 'acepta',
        visto: true,
        apuntado: true,
        sacado: false,
        apuntadoEn: '2026-12-13 05:00:00',
        puntos: 1200,
        carreras: 12,
        hechas: 12,
        nivel: 'inicio',
        carrerasMax: 20,
        puntosCarrera: 100,
        montoMax: 200,
        topeDiario: 6,
        diasSinCobro: 15,
        venceEn: '2027-01-12 04:00:00',
        premiosTope: 100,
        premiosLibres: 63,
        sinCobroHasta: null,
      },
});

async function cuentaConLugar(c, idioma, rol, nombre) {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `captura.aguinaldo.${rol}.${idioma}.${Date.now().toString(36)}@recorrido.test`,
    clave: DATOS.clave,
    rol,
    idioma,
  });
  if (rol === 'repartidor')
    await pedir('PUT', '/datos/conductor/ciudad', { zonaId: c.id }, r.token).catch(() => null);
  await pedir(
    'PUT',
    '/datos/cuentas/lugar',
    { lugar: { ...c.lugar, lat: c.lat, lng: c.lng } },
    r.token,
  ).catch(() => null);
  return r;
}

async function celular(navegador, idioma, cuenta, ruta, alto = 812) {
  const cel = await navegador.newContext({
    baseURL: URL,
    // Las condiciones son largas: en una pantalla alta caben enteras.
    viewport: { width: 375, height: alto },
    deviceScaleFactor: 2,
    locale: idioma === 'en' ? 'en-US' : 'es-US',
  });
  const p = await cel.newPage();
  await p.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, cuenta.token, cuenta.usuario.id],
  );
  await ruta(p);
  return { cel, p };
}

/** Cierra las ventanas de aviso de la portada (banners) y «Ahora no», si salen. */
async function cerrarAvisos(p, idioma) {
  for (let i = 0; i < 3; i++) {
    let cerro = false;
    for (const texto of idioma === 'en' ? ['Close', 'Not now'] : ['Cerrar', 'Ahora no']) {
      const b = p.getByText(texto, { exact: true }).first();
      // El «Ahora no» del aviso de Conductor Fundador es parte de la foto: nunca se toca.
      const delAviso = await b
        .evaluate((x) => !!x.closest('[data-testid="fundador-tarjeta"]'))
        .catch(() => false);
      if (delAviso) continue;
      if (await b.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await b.click().catch(() => null);
        cerro = true;
        await espera(700);
      }
    }
    if (!cerro) return;
  }
}

async function publica(p, nombre, idioma, testId) {
  await cerrarAvisos(p, idioma);
  const el = p.getByTestId(testId);
  await el.waitFor({ timeout: 60_000 }).catch(async (e) => {
    await p.screenshot({ path: join(ORIGINALES_PUBLICAS, `fallo-${nombre}-${idioma}.png`) });
    throw e;
  });
  await el.evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await p.evaluate(() => document.fonts.ready);
  await espera(800);
  // C-PAQUETE-DIETA: solo la parte que importa (lo público del sitio tiene tope de peso).
  const png = join(ORIGINALES_PUBLICAS, `aguinaldo-${nombre}-${idioma}.png`);
  await el.screenshot({ path: png });
  aWebp(png, join(PUBLICAS, `aguinaldo-${nombre}-${idioma}.webp`), 540, 45);
  console.log(`captura: aguinaldo-${nombre}-${idioma}`);
}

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
  });
  await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  for (const c of Object.values(CIUDAD))
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('${c.id}', '${c.nombre}', '${c.pais}', 'USD', '${c.tz}', ${c.lat}, ${c.lng}, 25, 0)`,
    );
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const c = CIUDAD[idioma];
    await sql(`UPDATE zonas SET activa = CASE WHEN id = '${c.id}' THEN 1 ELSE 0 END`);
    await sql('DELETE FROM fundador_zonas');
    await sql('DELETE FROM fundador_conductores');
    await sql('DELETE FROM fundador_salidas');
    await sql('DELETE FROM fundador_convocatorias');
    await sql('DELETE FROM fundador_respuestas');
    await sql('DELETE FROM intentos_limite').catch(() => null);
    // Conductores aprobados en Moto, con nombres y celulares de ejemplo: tres aceptaron, uno dijo
    // «Ahora no», otra lo vio sin responder y el último, sacado por el equipo a pedido de su Gerente. En esta base local los requisitos del país
    // que falten se dan por exentos SOLO mientras se aprueban los ejemplos, y se quitan enseguida.
    await sql('CREATE TABLE IF NOT EXISTS captura_aguinaldo_exentos (requisito TEXT PRIMARY KEY)');
    await sql(
      `INSERT OR IGNORE INTO captura_aguinaldo_exentos SELECT sr.requisito FROM servicio_requisitos sr
        WHERE sr.servicio_id = 'moto' AND sr.obligatorio = 1 AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
          WHERE x.pais = '${c.pais}' AND x.requisito = sr.requisito AND x.regla = 'exento')`,
    );
    await sql(
      `INSERT OR IGNORE INTO politica_requisitos (pais, requisito, regla)
       SELECT '${c.pais}', requisito, 'exento' FROM captura_aguinaldo_exentos`,
    );
    const ids = [];
    for (const [nombre, tel, carreras, extra] of c.conductores) {
      const r = await cuentaConLugar(c, idioma, 'repartidor', nombre);
      await sql(`UPDATE usuarios SET telefono = '${tel}' WHERE id = '${r.usuario.id}'`);
      await sql(
        `INSERT OR REPLACE INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
         VALUES ('${r.usuario.id}', 'moto', 'aprobada', (SELECT id FROM usuarios WHERE rol = 'admin' LIMIT 1), datetime('now'))`,
      );
      ids.push([r.usuario.id, carreras, extra]);
    }
    // El equipo invita a los conductores de la ciudad (aviso al celular): los clientes, apagados.
    await pedir(
      'POST',
      `/datos/admin/fundador/zonas/${c.id}/convocar`,
      { motivo: idioma === 'en' ? 'City launch' : 'Lanzamiento de la ciudad' },
      token,
    );
    for (const [id, carreras, extra] of ids) {
      if (extra === 'ahora_no' || extra === 'visto') {
        await sql(
          `UPDATE fundador_respuestas SET visto_en = datetime('now', '-1 day')${extra === 'ahora_no' ? ", respuesta = 'ahora_no', respondido_en = datetime('now', '-1 day')" : ''} WHERE conductor_id = '${id}'`,
        );
        continue;
      }
      if (extra) {
        await pedir(
          'POST',
          `/datos/admin/fundador/conductores/${id}/sacar`,
          { motivo: extra },
          token,
        );
        continue;
      }
      await sql(
        `UPDATE fundador_respuestas SET visto_en = datetime('now', '-2 days'), respuesta = 'acepta', respondido_en = datetime('now', '-2 days') WHERE conductor_id = '${id}'`,
      );
      const bronce = carreras >= 20;
      await sql(
        `INSERT INTO fundador_conductores (conductor_id, zona_id, apuntado_en, puntos, carreras, bronce_en, sin_cobro_desde, sin_cobro_hasta)
         VALUES ('${id}', '${c.id}', datetime('now', '-2 days'), ${carreras * 100}, ${carreras},
                 ${bronce ? "datetime('now')" : 'NULL'}, ${bronce ? "datetime('now')" : 'NULL'},
                 ${bronce ? "datetime('now', '+15 days')" : 'NULL'})`,
      );
    }

    await sql(
      `DELETE FROM politica_requisitos WHERE pais = '${c.pais}' AND regla = 'exento'
          AND requisito IN (SELECT requisito FROM captura_aguinaldo_exentos)`,
    );
    await sql('DROP TABLE captura_aguinaldo_exentos');

    // ── Panel (escritorio): Promociones → El Aguinaldo Divoox ──
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1180, height: 900 },
      locale: idioma === 'en' ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    // Sin viajes reales en el servidor local: las carreras recibidas son las del ejemplo sembrado.
    await s.route('**/datos/admin/fundador', async (x) => {
      const r = await x.fetch();
      const d = await r.json();
      for (const z of d.zonas ?? [])
        for (const k of z.conductores ?? []) k.hechas = k.carreras ?? k.hechas;
      for (const k of d.conductores ?? []) k.hechas = k.carreras ?? k.hechas;
      await x.fulfill({ response: r, json: d });
    });
    await s.goto(`/panel/${ruta}/gift-codes`);
    const bloque = s.getByTestId('conductor-fundador');
    await bloque.getByTestId('fundador-conductores').waitFor({ timeout: 60_000 });
    await s.evaluate(() => document.fonts.ready);
    // La ciudad de este idioma en el formulario; la cabecera fija y el aviso de sonido, fuera de la foto.
    await bloque
      .getByTestId('fundador-ciudad')
      .selectOption(c.id)
      .catch(() => null);
    await s.addStyleTag({
      content: 'header, .pd-cabecera, [class*="cabecera"] { position: static !important; }',
    });
    await s.mouse.click(2, 2);
    await bloque.scrollIntoViewIfNeeded();
    await espera(600);
    const png = join(ORIGINALES_PRIVADAS, `aguinaldo-super-panel-${idioma}.png`);
    await bloque.screenshot({ path: png });
    aWebp(png, join(CAPTURAS_PRIVADAS, `aguinaldo-super-panel-${idioma}.webp`));
    console.log(`captura: aguinaldo-super-panel-${idioma}`);
    // A 375 px nada se sale de la pantalla (se comprueba aquí, no se publica la foto).
    await s.setViewportSize({ width: 375, height: 812 });
    await espera(600);
    const ancho = await s.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 380) throw new Error(`${idioma}: el panel se sale a 375 px (${ancho})`);
    await ctx.close();

    // ── Cliente (celular): la tarjeta del inicio ──
    const cli = await cuentaConLugar(
      c,
      idioma,
      'cliente',
      idioma === 'en' ? 'Jordan Example' : 'Ana Ejemplo',
    );
    const a = await celular(navegador, idioma, cli, (p) =>
      p.route('**/datos/cliente/primera-carrera', (x) =>
        x.fulfill({ json: { primeraCarrera: { estado: 'viva', montoMax: 200, moneda: 'USD' } } }),
      ),
    );
    await a.p.goto('/app/');
    await espera(3000);
    await publica(a.p, 'cliente', idioma, 'tarjeta-primera-carrera');
    await a.cel.close();

    // ── Driver (celular): las condiciones y el avance ──
    const cond = await cuentaConLugar(
      c,
      idioma,
      'repartidor',
      idioma === 'en' ? 'Taylor Example' : 'Luis Ejemplo',
    );
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
      cond.token,
    ).catch(() => null);
    for (const invitado of [true, false]) {
      const d = await celular(
        navegador,
        idioma,
        cond,
        (p) =>
          p.route('**/datos/conductor/fundador', (x) =>
            x.fulfill({ json: estadoDriver(c, invitado) }),
          ),
        invitado ? 1900 : 812,
      );
      await d.p.goto('/driver/');
      await espera(3000);
      await cerrarAvisos(d.p, idioma);
      if (invitado) {
        const casilla = d.p.getByTestId('fundador-casilla');
        await casilla.waitFor({ timeout: 60_000 }).catch(async (e) => {
          await d.p.screenshot({ path: join(ORIGINALES_PUBLICAS, `fallo-aviso-${idioma}.png`) });
          throw e;
        });
        // La hoja de Inicio tapa la casilla al mouse; el toque va directo a ella.
        await casilla.evaluate((x) => x.click());
        await espera(400);
      }
      await publica(d.p, invitado ? 'driver-aviso' : 'driver-avance', idioma, 'fundador-tarjeta');
      await d.cel.close();
    }
  }
} finally {
  await navegador?.close();
  apagar();
}
