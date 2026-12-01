#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// Meta «panel para el lanzamiento» (1 dic 2026, Richard por Gerencia): recorrido REAL en el SITIO DE
// PRUEBAS por todo lo que toca la captación, como superadmin (panel) y como Gerente de Zona (Driver),
// a 375 y a 1366. Solo mira: deja capturas en Documentos/Entregas/Divoox/panel-lanzamiento/<etapa>.
// Uso: node scripts/staging/recorrido-panel-lanzamiento.mjs antes|despues
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { sql, q } from '../aceptacion/base-pruebas.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL = 'https://staging.tumbite.com';
const ETAPA = process.argv[2] ?? 'antes';
// «gerente» al final: solo la parte del Gerente de Zona.
const SOLO_GERENTE = process.argv[3] === 'gerente';
const SALIDA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'panel-lanzamiento', ETAPA);
mkdirSync(SALIDA, { recursive: true });

async function api(metodo, ruta, cuerpo, token) {
  const r = await pedirConReintento(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}

export const SECCIONES = [
  ['01-resumen', ''],
  ['02-campana', '/campaign'],
  ['03-registros', '/signups'],
  ['04-verificaciones', '/verifications'],
  ['05-postulaciones-gerente', '/zone-manager-applications'],
  ['06-gerentes-zona', '/zone-managers'],
  ['07-conductores-sin-gerente', '/drivers?zona=sin_zona'],
  ['08-repartidores', '/drivers'],
  ['09-agentes-venta-saldo', '/agents'],
  ['10-saldo-conductores', '/driver-balance'],
  ['11-saldo-clientes-bienvenida', '/customer-balance'],
  ['12-referidos', '/referrals'],
  ['13-ciudades', '/cities'],
  ['14-zonas', '/zones'],
  ['15-espera-ciudad', '/city-waitlist'],
];
const TAMANOS = [
  ['375', { width: 375, height: 812 }],
  ['1366', { width: 1366, height: 900 }],
];

// Cuentas de guion (correo .test, «… Ejemplo», es_prueba): un superadmin total, un Gerente de Zona en
// Detroit y tres personas que entraron con su código. Se arman una vez y se guardan fuera del repositorio.
const CUENTAS = join(homedir(), '.config', 'tumbite', 'recorrido-lanzamiento.json');
const ZONA = 'US-MI-DETROIT';
async function registrar(nombre, correo, extra = {}) {
  const c = await api('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: `Rl-${Date.now().toString(36)}-Prueba9`,
    rol: 'repartidor',
    idioma: 'es',
    ...extra,
  });
  await sql(
    `UPDATE usuarios SET es_prueba = 1, correo_confirmado_en = datetime('now') WHERE id = ${q(c.usuario.id)}`,
  );
  return c;
}
async function preparar() {
  const v = Date.now().toString(36);
  const admin = await registrar(
    'Superadmin Ejemplo',
    `soporte.lanzamiento.admin.${v}@recorrido.test`,
  );
  await sql(`UPDATE usuarios SET rol = 'admin' WHERE id = ${q(admin.usuario.id)}`);
  const adminTok = admin.token;
  const gerente = await registrar(
    'Gerente Ejemplo',
    `soporte.lanzamiento.gerente.${v}@recorrido.test`,
  );
  await api('PUT', '/datos/conductor/ciudad', { zonaId: ZONA }, gerente.token);
  await api(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: gerente.usuario.id, zonaId: ZONA },
    adminTok,
  );
  const [eq] = await sql(
    `SELECT codigo FROM equipos WHERE lider_id = ${q(gerente.usuario.id)} LIMIT 1`,
  );
  for (const [i, n] of ['Ana Ejemplo', 'Luis Ejemplo', 'Sara Ejemplo'].entries()) {
    const m = await registrar(n, `soporte.lanzamiento.m${i}.${v}@recorrido.test`, {
      invitacion: eq.codigo,
    });
    await api('PUT', '/datos/conductor/ciudad', { zonaId: ZONA }, m.token).catch(() => undefined);
  }
  const datos = { admin: adminTok, gerente: gerente.token, codigo: eq.codigo };
  mkdirSync(join(homedir(), '.config', 'tumbite'), { recursive: true });
  writeFileSync(CUENTAS, JSON.stringify(datos), { mode: 0o600 });
  return datos;
}
const cuentas = existsSync(CUENTAS) ? JSON.parse(readFileSync(CUENTAS, 'utf8')) : await preparar();
const equipo = { token: cuentas.admin };
const ruta = (await api('GET', '/datos/admin/ruta', undefined, equipo.token)).ruta;
const navegador = await chromium.launch();
const notas = [];
try {
  for (const [tam, viewport] of TAMANOS) {
    const ctx = await navegador.newContext({ viewport, baseURL: URL, locale: 'es-US' });
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: equipo.token, url: URL, httpOnly: true },
    ]);
    await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(String(e)));
    p.on('response', (r) => {
      if (r.url().includes('/datos/') && r.status() >= 400)
        errores.push(`${r.status()} ${r.url().replace(URL, '')}`);
    });
    for (const [nombre, sub] of SOLO_GERENTE ? [] : SECCIONES) {
      errores.length = 0;
      await p.goto(`/es/panel/${ruta}${sub}`, { waitUntil: 'networkidle' }).catch(() => undefined);
      await p.waitForTimeout(2500);
      const ancho = await p.evaluate(() => globalThis.document.documentElement.scrollWidth);
      const titulo = (
        await p
          .locator('h1')
          .first()
          .innerText()
          .catch(() => '')
      ).trim();
      await p.screenshot({ path: join(SALIDA, `super-${nombre}-${tam}.png`), fullPage: true });
      notas.push({
        quien: 'super',
        nombre,
        tam,
        titulo,
        desborda: ancho > viewport.width,
        errores: [...errores],
      });
    }
    await ctx.close();
    // El Gerente de Zona: «Mi equipo» en Driver, con lo que le falta a cada uno.
    const g = await navegador.newContext({ viewport, baseURL: URL, locale: 'es-US' });
    const yo = await api('GET', '/datos/cuentas/yo', undefined, cuentas.gerente);
    await g.addInitScript(
      ([t, id]) => {
        localStorage.setItem('tumbite.idioma', 'es');
        localStorage.setItem('tumbite.sesion', t);
        // Los permisos del celular ya explicados (como quien ya tocó «Estoy listo»).
        localStorage.setItem(`divoox.permisos.${id}`, '1');
      },
      [cuentas.gerente, (yo.usuario ?? yo).id],
    );
    const pg = await g.newPage();
    await pg.goto('/driver/team', { waitUntil: 'commit', timeout: 60_000 });
    await api('POST', '/datos/camila/permiso-ia', { acepto: true }, cuentas.gerente).catch(
      () => undefined,
    );
    await pg.waitForTimeout(12_000);
    // Lo que Driver muestra antes («Cómo revisamos tus documentos», «¿Dónde vives?», los permisos),
    // como lo contesta la persona; después se vuelve a abrir «Mi equipo».
    for (let i = 0, libre = 0; i < 20 && libre < 3; i++) {
      const aceptar = pg.getByText(/^(Aceptar y continuar)$/);
      const ahoraNo = pg.getByText('Ahora no', { exact: true });
      const listo = pg.getByText('Estoy listo', { exact: true });
      if (await aceptar.isVisible().catch(() => false)) {
        await pg
          .getByRole('checkbox')
          .first()
          .click({ timeout: 5000 })
          .catch(() => undefined);
        await aceptar.click({ timeout: 5000 }).catch(() => undefined);
        libre = 0;
      } else if (await ahoraNo.isVisible().catch(() => false)) {
        await ahoraNo.click({ timeout: 5000 }).catch(() => undefined);
        libre = 0;
      } else if (await listo.isVisible().catch(() => false)) {
        await listo.click({ timeout: 5000 }).catch(() => undefined);
        libre = 0;
      } else libre += 1;
      await pg.waitForTimeout(1500);
    }
    await pg.goto('/driver/team', { waitUntil: 'commit', timeout: 60_000 });
    await pg
      .getByText('Mi equipo')
      .first()
      .waitFor({ timeout: 60_000 })
      .catch(() => undefined);
    await pg.waitForTimeout(4000);
    // Driver web desplaza por dentro: la página entera no se puede fotografiar de una vez; va por tramos.
    for (let k = 0; k < 4; k++) {
      await pg.screenshot({
        path: join(SALIDA, `gerente-mi-equipo-${tam}-${k + 1}.png`),
        timeout: 30_000,
      });
      await pg.mouse.move(viewport.width / 2, viewport.height / 2);
      await pg.mouse.wheel(0, viewport.height - 120);
      await pg.waitForTimeout(1200);
    }
    notas.push({
      quien: 'gerente',
      nombre: 'mi-equipo',
      tam,
      titulo: '',
      desborda: false,
      errores: [],
    });
    await g.close();
  }
} finally {
  await navegador.close();
}
writeFileSync(join(SALIDA, 'notas.json'), JSON.stringify(notas, null, 2));
for (const n of notas)
  console.log(
    `${n.tam} ${n.nombre} «${n.titulo}»${n.desborda ? ' DESBORDA' : ''}${n.errores.length ? ' ERR ' + n.errores.join(' | ') : ''}`,
  );
