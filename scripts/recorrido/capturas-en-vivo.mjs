// Capturas REALES de «En vivo» y de la prueba piloto (C-EN-VIVO-ZONA, C-PILOTO-TABLERO) para la AYUDA
// INTERNA del panel — todos los países. Arma un servidor LOCAL propio (carpeta .recorrido, solo
// servidor + el panel ya compilado), lo enciende, toma las capturas y lo apaga. NO toca el sitio de
// pruebas ni producción. Datos neutros: zonas «Zona Norte» y «Zona Sur», nombres «Soporte …» y
// celulares de ejemplo; ninguna persona real.
//   en-vivo-zonas-<es|en>     → las zonas con su semáforo
//   en-vivo-prueba-<es|en>    → la prueba piloto de una zona (carreras, tiempos, últimas)
//   en-vivo-clientes-<es|en>  → los clientes piloto y el alta de uno nuevo
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio)
// Antes: npm run build -w @tumbite/panel
// Uso: node scripts/recorrido/capturas-en-vivo.mjs
/* global window */
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la carpeta privada; `window` corre dentro del navegador */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = '8793';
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
      'cf-connecting-ip': `10.85.0.${++ip % 250}`,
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
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const L = {
  es: {
    locale: 'es-US',
    pais: 'VE',
    tz: 'America/Caracas',
    zonas: [
      ['ZZ-CAP-NORTE', 'Zona Norte'],
      ['ZZ-CAP-SUR', 'Zona Sur'],
    ],
    tel: (i) => `+58412000${String(2100 + i)}`,
    clientes: ['Soporte Cliente Uno', 'Soporte Cliente Dos', 'Soporte Cliente Tres'],
    conductores: [
      'Soporte Conductor Uno',
      'Soporte Conductor Dos',
      'Soporte Conductor Tres',
      'Soporte Conductor Cuatro',
    ],
    ver: 'Ver la prueba de esta zona',
    titulo: (z) => `Prueba en ${z}`,
    nuevo: 'Agregar cliente piloto',
  },
  en: {
    locale: 'en-US',
    pais: 'US',
    tz: 'America/Detroit',
    zonas: [
      ['ZZ-CAP-NORTH', 'North Zone'],
      ['ZZ-CAP-SOUTH', 'South Zone'],
    ],
    tel: (i) => `+1313555${String(2100 + i)}`,
    clientes: ['Support Rider One', 'Support Rider Two', 'Support Rider Three'],
    conductores: [
      'Support Driver One',
      'Support Driver Two',
      'Support Driver Three',
      'Support Driver Four',
    ],
    ver: 'See this zone’s pilot',
    titulo: (z) => `Pilot in ${z}`,
    nuevo: 'Add a pilot customer',
  },
};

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
  const dueno = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, dueno)).ruta;
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sql('DELETE FROM intentos_limite').catch(() => null);
    // Solo las dos zonas de ejemplo de este idioma quedan activas (la base es local y desechable).
    await sql('DELETE FROM ciudades_piloto');
    await sql('UPDATE zonas SET activa = 0');
    for (const [id, nombre] of T.zonas)
      await sql(
        `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
         VALUES (${q(id)}, ${q(nombre)}, ${q(T.pais)}, 'USD', ${q(T.tz)}, 10, -70, 10, 1)`,
      );
    const [piloto, otra] = T.zonas.map(([id]) => id);
    await sql(
      `INSERT INTO ciudades_piloto (zona_id, motivo, por) VALUES (${q(piloto)}, 'Prueba piloto', 'soporte')`,
    );
    // Conductores: cuatro en la zona piloto (dos libres, uno ocupado, uno en pausa) y dos en la otra.
    const conductores = [];
    for (const [i, nombre] of T.conductores.entries()) {
      const r = await pedir('POST', '/datos/cuentas/registro', {
        nombre,
        correo: `cap.envivo.${idioma}.${i}.${Date.now()}@ejemplo.com`,
        clave: DATOS.clave,
        rol: 'repartidor',
        idioma,
      });
      conductores.push(r.usuario.id);
    }
    const extra = [];
    for (let i = 0; i < 2; i++) {
      const r = await pedir('POST', '/datos/cuentas/registro', {
        nombre:
          idioma === 'es'
            ? `Soporte Conductor Extra ${['Uno', 'Dos'][i]}`
            : `Support Driver Extra ${['One', 'Two'][i]}`,
        correo: `cap.envivo.${idioma}.x${i}.${Date.now()}@ejemplo.com`,
        clave: DATOS.clave,
        rol: 'repartidor',
        idioma,
      });
      extra.push(r.usuario.id);
    }
    for (const [i, id] of [...conductores, ...extra].entries()) {
      const zona = i < conductores.length ? piloto : otra;
      await sql(
        `INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (${q(id)}, ${q(zona)})`,
      );
      await sql(
        `UPDATE repartidores SET zona_id = ${q(zona)}, conectado = 1, pausado = ${i === 3 ? 1 : 0} WHERE usuario_id = ${q(id)}`,
      );
      await sql(
        `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, placa, estado, aprobado_en)
         VALUES (${q(`veh-cap-${idioma}-${i}`)}, ${q(id)}, 'moto', 'Ejemplo', 'Ejemplo', ${q(`EJM${idioma}${i}`)}, 'aprobado', datetime('now'))`,
      );
    }
    // Clientes piloto, por la misma ruta del panel (con su regalo).
    const clientes = [];
    for (const [i, nombre] of T.clientes.entries()) {
      const r = await pedir(
        'POST',
        '/datos/admin/saldo-clientes/piloto',
        {
          zonaId: piloto,
          nombre,
          telefono: T.tel(i),
          idioma,
          consentimiento: true,
          regalo: [500, 1000, 500][i],
        },
        dueno,
      );
      clientes.push(r.id);
    }
    // Dos clientes con la app abierta ahora.
    for (const [i, id] of clientes.slice(0, 2).entries())
      await sql(
        `INSERT INTO dispositivos (token, usuario_id, plataforma, app, visto_en) VALUES (${q(`cap-${idioma}-${i}`)}, ${q(id)}, 'android', 'cliente', datetime('now'))`,
      );
    // Carreras de las últimas horas: hechas, una en curso, una sin conductor y una cancelada.
    const viajes = [
      ['terminado', 'terminada', 90, 70, conductores[0]],
      ['terminado', 'terminada', 60, 55, conductores[1]],
      ['terminado', 'terminada', 40, 120, conductores[0]],
      ['en_curso', 'en_curso', 8, 80, conductores[2]],
      ['sin_conductor', 'sin_conductor', 25, null, null],
      ['cancelado', 'cancelada', 15, null, null],
      ['buscando', 'buscando', 2, null, null],
    ];
    for (const [i, [estado, general, min, asignar, conductor]] of viajes.entries()) {
      const id = `op-cap-${idioma}-${i}`;
      await sql(
        `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general, creado_en, actualizado_en)
         VALUES (${q(id)}, 'moto', 'viaje_pasajero', ${q(clientes[i % 3])}, ${conductor ? q(conductor) : 'NULL'}, ${conductor ? q(`veh-cap-${idioma}-${conductores.indexOf(conductor)}`) : 'NULL'}, ${q(piloto)}, ${q(general)}, datetime('now', '-${min} minutes'), datetime('now', '-${Math.max(0, min - 20)} minutes'))`,
      );
      const asig =
        asignar == null ? 'NULL' : `datetime('now', '-${min} minutes', '+${asignar} seconds')`;
      const lleg =
        asignar == null
          ? 'NULL'
          : `datetime('now', '-${min} minutes', '+${asignar + 240} seconds')`;
      const ini =
        estado === 'terminado' || estado === 'en_curso'
          ? `datetime('now', '-${min} minutes', '+${(asignar ?? 0) + 300} seconds')`
          : 'NULL';
      const fin =
        estado === 'terminado'
          ? `datetime('now', '-${min} minutes', '+${(asignar ?? 0) + 300 + 720} seconds')`
          : 'NULL';
      await sql(
        `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
           destino_lat, destino_lng, destino_direccion, pin_recogida, asignado_en, llego_en, iniciado_en, terminado_en, total_final_centavos)
         VALUES (${q(id)}, ${q(estado)}, 'sistema', ${q(`clave-${id}`)}, 10, -70, 'Origen de ejemplo', 10.01, -70.01, 'Destino de ejemplo', '4321', ${asig}, ${lleg}, ${ini}, ${fin}, ${estado === 'terminado' ? 350 : 'NULL'})`,
      );
    }

    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1100, height: 820 },
      deviceScaleFactor: 1,
      locale: T.locale,
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: dueno, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    const privada = async (nombre) => {
      const png = join(ORIGINALES_PRIVADAS, `en-vivo-${nombre}-${idioma}.png`);
      await s.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `en-vivo-${nombre}-${idioma}.webp`),
      ]);
      console.log(`en-vivo-${nombre}-${idioma}`);
    };
    await s.goto(`/panel/${ruta}/live`);
    await s.getByRole('button', { name: T.ver }).first().waitFor({ timeout: 60_000 });
    await espera(800);
    await privada('zonas');
    await s.getByRole('button', { name: T.ver }).first().click();
    await s.getByRole('heading', { name: T.titulo(T.zonas[0][1]) }).waitFor({ timeout: 30_000 });
    await espera(1500);
    const y = await s
      .getByRole('heading', { name: T.titulo(T.zonas[0][1]) })
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 76);
    await s.mouse.move(700, 400);
    await s.mouse.wheel(0, y);
    await espera(800);
    await privada('prueba');
    await s.getByRole('heading', { name: T.nuevo }).scrollIntoViewIfNeeded();
    await s.evaluate(() => window.scrollBy(0, 260));
    await espera(500);
    await privada('clientes');
    await ctx.close();
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log('capturas de En vivo listas en la carpeta privada de la ayuda interna');
