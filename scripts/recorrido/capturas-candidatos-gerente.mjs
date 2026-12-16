/* global document */
// C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por Gerencia) — todos los países. Contra el
// servidor LOCAL del recorrido (nunca el sitio de pruebas ni producción), llena candidatos y cuentas
// en espera con datos neutros y toma las capturas de la ayuda interna «Candidatos a Gerente de Zona»:
//   candidatos-gerente-lista-<es|en>    → la lista con sus estados y el filtro por país y ciudad
//   candidatos-gerente-ficha-<es|en>    → la ficha de un candidato que llegó desde el registro
//   candidatos-gerente-demanda-<es|en>  → «Demanda por zona»
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (privadas, fuera del repositorio: C-AYUDA-INTERNA)
// Antes: node scripts/recorrido/preparar.mjs y el servidor local encendido (wrangler dev en 8790).
// Uso: node scripts/recorrido/capturas-candidatos-gerente.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: carpetas fijas del repositorio y de la carpeta privada */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
if (!/^http:\/\/localhost:\d+$/.test(URL)) throw new Error('Solo contra el servidor local.');
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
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
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
const marca = Date.now().toString(36);
async function cuenta(nombre, rol, lugar) {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `ejemplo.${marca}.${++ip}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol,
    idioma: 'es',
  });
  // Valores fijos de este guion (ciudades de ejemplo); se escapan las comillas por si acaso.
  const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
  await sql(
    `UPDATE usuarios SET zona_id = NULL, lugar_pais = ${q(lugar.pais)}, lugar_estado = ${q(lugar.estado)},
       lugar_ciudad = ${q(lugar.ciudad)}, lugar_id = ${q(`ej:${lugar.ciudad}`)}, lugar_lat = 0, lugar_lng = 0,
       lugar_en = datetime('now'), lugar_espera = 1, es_prueba = 0
     WHERE id = ${q(r.usuario.id)}`,
  );
  return r;
}

// Cuentas en espera (la demanda) y candidatos, con nombres y ciudades de ejemplo.
const CIUDADES = [
  { pais: 'VE', estado: 'Zulia', ciudad: 'Cabimas', clientes: 6, conductores: 4 },
  { pais: 'VE', estado: 'Zulia', ciudad: 'Ciudad Ojeda', clientes: 3, conductores: 2 },
  { pais: 'US', estado: 'Michigan', ciudad: 'Novi', clientes: 4, conductores: 1 },
];
const CANDIDATOS = [
  {
    nombre: 'Mariana Rojas',
    lugar: CIUDADES[0],
    pais: 'Venezuela',
    celular: '+584125550100',
    areas: ['ventas', 'equipos'],
    conoce: 'si',
    detalle: 'Conozco un grupo de unos 20 mototaxistas.',
    horas: '3-4',
    inversion: '100_500',
    porque: 'Quiero que mi ciudad tenga una app de viajes y pedidos confiable.',
    horario: 'tarde',
  },
  {
    nombre: 'José Rivas',
    lugar: CIUDADES[1],
    pais: 'Venezuela',
    celular: '+584145550101',
    areas: ['transporte'],
    conoce: 'si',
    detalle: 'Trabajo con una línea de taxis desde hace años.',
    horas: 'completo',
    inversion: 'hablarlo',
    porque: 'Conozco a los conductores de aquí y quiero organizarlos con Divoox.',
    horario: 'manana',
  },
  {
    nombre: 'Megan Ross',
    lugar: CIUDADES[2],
    pais: 'United States',
    celular: '+12485550100',
    areas: ['negocios'],
    conoce: 'no',
    detalle: '',
    horas: '1-2',
    inversion: 'hasta_100',
    porque: 'I run a small business and want Divoox in my city.',
    horario: 'noche',
  },
];

const NOMBRES = ['Ana', 'Luis', 'Carla', 'Pedro', 'Sofía', 'Diego', 'Elena', 'Mario'];

const navegador = await chromium.launch();
const fallos = [];
try {
  // El equipo (superadmin) del servidor local.
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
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

  // Las fichas de prueba de otras corridas no van en la foto.
  await sql('DELETE FROM postulaciones_gerente WHERE es_prueba = 1');
  for (const c of CIUDADES) {
    for (let i = 0; i < c.clientes; i++) await cuenta(`Cliente ${NOMBRES.at(i)}`, 'cliente', c);
    for (let i = 0; i < c.conductores; i++)
      await cuenta(`Conductor ${NOMBRES.at(i)}`, 'repartidor', c);
  }
  let primero = '';
  for (const c of CANDIDATOS) {
    const r = await cuenta(c.nombre, 'cliente', c.lugar);
    const d = await pedir(
      'POST',
      '/datos/cuentas/candidato-gerente',
      {
        nombre: c.nombre,
        celular: c.celular,
        correo: '',
        pais: c.pais,
        zona: c.lugar.ciudad,
        areas: c.areas,
        conoceConductores: c.conoce,
        conoceDetalle: c.detalle,
        horas: c.horas,
        inversion: c.inversion,
        porque: c.porque,
        horario: c.horario,
        idioma: c.lugar.pais === 'US' ? 'en' : 'es',
      },
      r.token,
    );
    if (!primero) primero = d.id;
  }
  // Uno ya llamado, para que la lista muestre los estados.
  const lista = await pedir('GET', '/datos/admin/postulaciones-gerente?estado=', undefined, token);
  const jose = lista.postulaciones.find((p) => p.nombre === 'José Rivas');
  if (jose)
    await pedir(
      'PUT',
      `/datos/admin/postulaciones-gerente/${jose.id}`,
      { estado: 'en_revision', nota: 'Lo llamamos el martes; quedó de enviar su propuesta.' },
      token,
    );

  for (const idioma of ['es', 'en']) {
    const ctx = await navegador.newContext({
      baseURL: URL,
      viewport: { width: 1366, height: 900 },
      deviceScaleFactor: 1,
      locale: idioma === 'es' ? 'es-US' : 'en-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
    ]);
    const s = await ctx.newPage();
    s.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
    const foto = async (nombre) => {
      await s.mouse.click(2, 2);
      await s.waitForTimeout(600);
      const png = join(ORIGINALES_PRIVADAS, `${nombre}-${idioma}.png`);
      await s.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `${nombre}-${idioma}.webp`),
      ]);
      console.log(`captura: ${nombre}-${idioma}`);
    };
    const base = `/panel/${ruta}/zone-manager-applications`;
    // 1) La lista: todos, con el filtro de país.
    await s.goto(`${base}?estado=`);
    await s.getByText('Mariana Rojas').first().waitFor({ timeout: 60_000 });
    await foto('candidatos-gerente-lista');
    // 2) La ficha de un candidato que llegó desde el registro.
    await s.getByText('Mariana Rojas').first().click();
    await s
      .getByText(idioma === 'es' ? 'Desde el registro' : 'From sign-up')
      .first()
      .waitFor({ timeout: 30_000 });
    await foto('candidatos-gerente-ficha');
    // 3) Demanda por zona.
    await s.goto(`${base}?vista=demanda`);
    await s.getByTestId('demanda-por-zona').waitFor({ timeout: 30_000 });
    const texto = await s.evaluate(() => document.body.innerText);
    if (!texto.includes('Cabimas')) fallos.push(`${idioma}: la demanda no muestra Cabimas`);
    await foto('candidatos-gerente-demanda');
    await ctx.close();
  }
} finally {
  await navegador.close();
}
if (fallos.length) {
  console.error(fallos.join('\n'));
  process.exit(1);
}
console.log('listo');
