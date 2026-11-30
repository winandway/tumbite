#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// C-FICHA-FALTA (30 nov 2026): fotografía en el SITIO DE PRUEBAS «Mi equipo» de un Gerente de Zona de
// prueba (Soporte) en la Driver web a 375 px: contadores, «Le falta a mi equipo» abierto con la ficha
// de una persona y los botones de WhatsApp y Llamar. Arma su propio equipo de prueba con el código
// del Gerente; nunca toca cuentas reales. Uso: node scripts/staging/capturas-mi-equipo-gerente.mjs
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const URL = process.env.URL_PRUEBAS ?? 'https://staging.tumbite.com';
const CLAVE = process.env.CLAVE_DEMO ?? 'Demo2026!';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'mi-equipo');
mkdirSync(ENTREGA, { recursive: true });
const vuelta = Date.now().toString(36);

async function api(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${URL}${ruta}`, {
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
const registrar = (nombre, i, extra = {}) =>
  api('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `soporte.gerente.${vuelta}.${i}@recorrido.test`,
    clave: `Gz-${vuelta}-Prueba9`,
    rol: 'repartidor',
    telefono: `+1248555${String(1000 + ((Number.parseInt(vuelta.slice(-3), 36) + i) % 9000)).slice(-4)}`,
    idioma: 'es',
    ...extra,
  });

const equipo = await api('POST', '/datos/cuentas/entrar', {
  correo: 'demo.soporte@ejemplo.com',
  clave: CLAVE,
});
// Las vueltas anteriores de este guion dejan su Gerente de prueba: se le quita el cargo primero.
const previos = await api('GET', '/datos/admin/gerentes-zona', undefined, equipo.token);
for (const g of previos.gerentes ?? [])
  if (g.nombre === 'Soporte Gerente Prueba')
    await api(
      'POST',
      `/datos/admin/gerentes-zona/${g.id}/quitar`,
      { motivo: 'Fin de la vuelta de capturas de prueba' },
      equipo.token,
    ).catch((e) => console.log('quitar', String(e).slice(0, 160)));
const lider = await registrar('Soporte Gerente Prueba', 0);
const MIAMI = {
  pais: 'US',
  estado: 'FL',
  municipio: 'Miami-Dade County',
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.7617,
  lng: -80.1918,
};
await api('PUT', '/datos/cuentas/lugar', { lugar: MIAMI }, lider.token);
// El permiso de la revisión de documentos lo da la persona en su primera pantalla; aquí, por la API.
await api('POST', '/datos/kyc/consentimiento', { acepto: true }, lider.token);
let zona = null;
for (const z of ['US-FL-MIAMI', 'VE-MER-ELVIGIA']) {
  try {
    await api(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: lider.usuario.id, zonaId: z },
      equipo.token,
    );
    zona = z;
    break;
  } catch (e) {
    console.log('zona', z, String(e).slice(0, 140));
  }
}
if (!zona) throw new Error('ninguna zona libre para el Gerente de prueba');
const inv = await api('GET', '/datos/repartidor/invitaciones', undefined, lider.token);
const codigo = inv.equipo?.codigo;
if (!codigo) throw new Error(`sin código de equipo: ${JSON.stringify(inv).slice(0, 200)}`);
for (const [i, n] of ['Ana Ejemplo', 'Luis Muestra', 'Carla Prueba'].entries()) {
  const m = await registrar(n, i + 1, { invitacion: codigo });
  await api('PUT', '/datos/cuentas/lugar', { lugar: MIAMI }, m.token).catch(() => null);
}
console.log('gerente de prueba en', zona, 'código', codigo);

const navegador = await chromium.launch();
try {
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    locale: 'es-US',
  });
  await ctx.addInitScript(
    ([pase, u]) => {
      localStorage.setItem('tumbite.idioma', 'es');
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
    },
    [lider.token, lider.usuario.id],
  );
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto('/driver');
  await p.getByTestId('pestana-cuenta').click({ timeout: 60_000 });
  await p.getByTestId('cuenta-vehiculo').click();
  const mas = p.getByText('Más opciones', { exact: true });
  if (
    await mas
      .waitFor({ timeout: 8_000 })
      .then(() => true)
      .catch(() => false)
  )
    await mas.click();
  await p.waitForTimeout(2500);
  const permiso = p.getByText('Doy mi permiso', { exact: false });
  if (await permiso.isVisible().catch(() => false)) {
    await permiso.click();
    await p.getByText('Aceptar y continuar').click();
    await p.waitForTimeout(2000);
    if (await mas.isVisible().catch(() => false)) await mas.click();
  }
  await p.screenshot({
    path: '/private/tmp/claude-501/-Users-windocellc-Divoox/9bad59f9-9166-4d40-9ada-4d2779f56a13/scratchpad/depura.png',
    fullPage: true,
  });
  await p.getByText('Mi equipo e invitaciones').first().click();
  await p.getByTestId('equipo-registrados').waitFor({ timeout: 30_000 });
  // El acuerdo corto del Gerente, si lo pide, se acepta como lo haría él.
  await p.waitForTimeout(1500);
  const cuenta = async (id) => (await p.getByTestId(id).innerText()).replace(/\s+/g, ' ');
  console.log(
    'contadores:',
    await cuenta('equipo-conectados'),
    '|',
    await cuenta('equipo-trabajando'),
    '|',
    await cuenta('equipo-registrados'),
    '|',
    await cuenta('equipo-directos'),
  );
  await p.getByTestId('equipo-registrados').scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(ENTREGA, '1-mi-equipo-contadores.png') });
  await p.getByTestId('equipo-le-falta-abrir').click();
  await p.waitForTimeout(800);
  const ficha = p.locator('[data-testid^="equipo-persona-"]').first();
  await ficha.scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(ENTREGA, '2-le-falta-ficha.png') });
  const caja = await ficha.boundingBox();
  if (caja)
    await p.screenshot({
      path: join(ENTREGA, '3-ficha-whatsapp-llamar.png'),
      clip: {
        x: 0,
        y: Math.max(0, caja.y - 8),
        width: 375,
        height: Math.min(812, caja.height + 16),
      },
    });
  await p.screenshot({ path: join(ENTREGA, '4-mi-equipo-completo.png'), fullPage: true });
  const enlaces = await p
    .locator('[data-testid^="equipo-whatsapp-"], [data-testid^="equipo-llamar-"]')
    .count();
  const desborde = await p.evaluate(
    () => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth + 1,
  );
  console.log('botones de contacto:', enlaces, 'desborde:', desborde, 'errores:', errores.length);
  await ctx.close();
} finally {
  await navegador.close();
}
console.log(ENTREGA);
