// Capturas REALES de «Metas con bono» y de «Avisos de mucha demanda» en Divoox Driver (0.5b-2 y
// 0.5b-3, 30 nov 2026) — todos los países. Contra el servidor LOCAL del recorrido (.recorrido, armado
// con scripts/recorrido/preparar.mjs y encendido en el puerto 8790) y el Driver web real (/driver).
// NO toca el sitio de pruebas ni producción. Datos de ejemplo inventados y ciudad neutra.
//   → docs/capturas/metas/<nombre>-<es|en>.png y apps/panel/public/docs/driver-<nombre>-<es|en>.webp
// Uso: node scripts/recorrido/capturas-metas-bono.mjs
/* eslint-disable security/detect-object-injection, no-undef -- guion local: las llaves son los idiomas fijos «es» y «en»; `document` corre dentro del navegador */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CIUDAD_NEUTRA } from './neutro.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'metas');
const DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });

const L = {
  es: {
    zona: 'VE-ZZ-METAS',
    ciudad: CIUDAD_NEUTRA.es,
    pais: 'VE',
    moneda: 'USD',
    tz: 'America/Caracas',
    locale: 'es-VE',
    nombre: 'Carla Ruiz',
    metas: ['Veinte viajes esta semana', 'Fin de semana con bono'],
  },
  en: {
    zona: 'US-ZZ-METAS',
    ciudad: CIUDAD_NEUTRA.en,
    pais: 'US',
    moneda: 'USD',
    tz: 'America/Detroit',
    locale: 'en-US',
    nombre: 'Carla Brown',
    metas: ['Twenty trips this week', 'Weekend bonus'],
  },
};

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.83.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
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
const huella = (t) => createHash('sha256').update(t).digest('hex');
const txt = (s) => String(s).replace(/'/g, "''");
const sufijo = Date.now().toString(36);
const webp = (origen, destino) =>
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '750', '0', origen, '-o', destino]);
const fecha = (horas) =>
  new Date(Date.now() + horas * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

const navegador = await chromium.launch();

async function correr(idioma) {
  const T = L[idioma];
  const en = idioma === 'en';
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${T.zona}', '${txt(T.ciudad)}', '${T.pais}', '${T.moneda}', '${T.tz}', 10.48, -66.9, 20, 1)`,
  );
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre: T.nombre,
    correo: `metas-${sufijo}-${idioma}@recorrido.test`,
    clave: DATOS.clave,
    rol: 'repartidor',
    idioma,
  });
  const id = r.usuario.id;
  await sql(`UPDATE usuarios SET zona_id = '${T.zona}', idioma = '${idioma}' WHERE id = '${id}'`);
  await sql(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES ('${id}', '${T.zona}') ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  );
  await sql(
    `UPDATE sesiones SET expira_en = datetime('now', '+90 minutes') WHERE id = '${huella(r.token)}'`,
  );
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'android', desde: 'aviso' },
    r.token,
  ).catch(() => null);
  // Dos metas de ejemplo en su ciudad: una con avance y otra recién empezada.
  const metas = [
    {
      id: `meta-a-${sufijo}-${idioma}`,
      nombre: T.metas[0],
      objetivo: 20,
      bono: 1000,
      horas: 96,
      desde: -24,
    },
    {
      id: `meta-b-${sufijo}-${idioma}`,
      nombre: T.metas[1],
      objetivo: 8,
      bono: 400,
      horas: 40,
      desde: -3.5,
    },
  ];
  for (const m of metas)
    await sql(
      `INSERT INTO metas_bono (id, nombre, zona_id, servicios_json, objetivo, bono, moneda, presupuesto, inicio, fin, creado_por)
       VALUES ('${m.id}', '${txt(m.nombre)}', '${T.zona}', '["moto","carro"]', ${m.objetivo}, ${m.bono}, '${T.moneda}', 50000, '${fecha(m.desde)}', '${fecha(m.horas)}', '${id}')`,
    );
  // Su avance: viajes de moto terminados dentro de la meta (filas de ejemplo de esta base local).
  const cliente = await pedir('POST', '/datos/cuentas/registro', {
    nombre: en ? 'Ana Smith' : 'Ana Pérez',
    correo: `metas-cliente-${sufijo}-${idioma}@recorrido.test`,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma,
  });
  for (let i = 0; i < 14; i++)
    await sql(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general, creado_en, actualizado_en)
       VALUES ('op-${sufijo}-${idioma}-${i}', 'moto', 'viaje_pasajero', '${cliente.usuario.id}', '${id}', '${T.zona}', 'terminada', datetime('now', '-${i + 1} hours'), datetime('now', '-${i + 1} hours'))`,
    );
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    locale: T.locale,
    timezoneId: T.tz,
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
    },
    [r.token, id, idioma],
  );
  const d = await ctx.newPage();
  const tocar = async (testId) => {
    const x = d.getByTestId(testId);
    await x.waitFor({ timeout: 60_000 });
    await x.evaluate((el) => el.click());
  };
  await d.goto('/driver/');
  await tocar('pestana-ganancias');
  await d.getByTestId('metas-bono').waitFor({ timeout: 60_000 });
  await d.getByTestId('metas-bono').scrollIntoViewIfNeeded();
  await d.screenshot({ path: join(SALIDA, `metas-bono-${idioma}.png`) });
  webp(join(SALIDA, `metas-bono-${idioma}.png`), join(DOCS, `driver-metas-bono-${idioma}.webp`));
  // El perfil con «Avisos de mucha demanda».
  await tocar('pestana-cuenta');
  await tocar('cuenta-vehiculo');
  const mas = d.getByText(en ? 'More options' : 'Más opciones', { exact: true });
  if (
    await mas
      .waitFor({ timeout: 8_000 })
      .then(() => true)
      .catch(() => false)
  )
    await mas.click();
  const fila = d.getByText(en ? 'High-demand alerts' : 'Avisos de mucha demanda', { exact: true });
  await fila.waitFor({ timeout: 60_000 });
  await fila.scrollIntoViewIfNeeded();
  // Nada se sale de la pantalla a 375 px (un detalle largo desbordaba la tarjeta del perfil).
  const sobra = await d.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (sobra > 0) throw new Error(`el perfil se sale ${sobra} px de la pantalla`);
  await d.screenshot({ path: join(SALIDA, `avisos-demanda-${idioma}.png`) });
  webp(
    join(SALIDA, `avisos-demanda-${idioma}.png`),
    join(DOCS, `driver-avisos-demanda-${idioma}.webp`),
  );
  await ctx.close();
}

try {
  await correr('es');
  await correr('en');
  console.log('capturas de metas y avisos listas en docs/capturas/metas/');
} finally {
  await navegador.close();
}
