/* global document */
// C-CAMBIAR-FOTO-PERFIL (10 dic 2026): las capturas de la guía «Cambiar tu foto de perfil» y de la
// ayuda interna, sacadas de las pantallas REALES (Driver en la web y Verificaciones del panel) contra
// el Divoox local del recorrido. Las «fotos» son dibujos: nunca la cara de una persona real.
// Uso: node scripts/recorrido/preparar.mjs; levantar el servidor local (puerto 8790) y
//      node scripts/docs/capturar-cambio-foto.mjs <carpeta-de-la-ayuda-interna>
import { chromium, devices, request } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/* eslint-disable security/detect-non-literal-fs-filename -- rutas del repo y la carpeta que se pasa */
const raiz = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(raiz, '.recorrido', 'datos.json'), 'utf8'));
const privada = process.argv[2];
if (!privada) throw new Error('Falta la carpeta de la ayuda interna.');
mkdirSync(privada, { recursive: true });
const publica = join(raiz, 'apps', 'panel', 'public', 'docs');

const navegador = await chromium.launch();
const api = await request.newContext({ baseURL: DATOS.url });
const bien = async (r) => {
  if (!r.ok()) throw new Error(`${r.url()} → ${r.status()} ${await r.text()}`);
  return r.json();
};
const auth = (token) => ({ authorization: `Bearer ${token}` });

/** Dibujos neutros de una persona (con y sin gorra) y WebP chicas, hechos en el navegador. */
const lienzo = await (await navegador.newContext()).newPage();
async function dibujo(color, tipo = 'image/jpeg', lado = 600) {
  const url = await lienzo.evaluate(
    ([c, t, l]) => {
      const k = document.createElement('canvas');
      k.width = l;
      k.height = l;
      const g = k.getContext('2d');
      g.fillStyle = '#e9ebef';
      g.fillRect(0, 0, l, l);
      g.fillStyle = c;
      g.beginPath();
      g.arc(l / 2, l * 1.02, l * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c8956c';
      g.beginPath();
      g.arc(l / 2, l * 0.4, l * 0.22, 0, Math.PI * 2);
      g.fill();
      return k.toDataURL(t, 0.9);
    },
    [color, tipo, lado],
  );
  return Buffer.from(url.split(',')[1], 'base64');
}
const VIEJA = await dibujo('#666b73');
const NUEVA = await dibujo('#1f4d69');
const MINI = await dibujo('#666b73', 'image/webp', 200);

let equipo = await api.post('/datos/cuentas/entrar', {
  data: { correo: DATOS.correoEquipo, clave: DATOS.clave },
});
if (!equipo.ok())
  equipo = await api.post('/datos/cuentas/registro', {
    headers: { 'cf-connecting-ip': `10.90.1.${Date.now() % 250}` },
    data: {
      nombre: 'Soporte Divoox',
      correo: DATOS.correoEquipo,
      clave: DATOS.clave,
      rol: 'cliente',
    },
  });
const admin = (await bien(equipo)).token;
await api.post('/datos/cuentas/hacer-admin', {
  headers: auth(admin),
  data: { semilla: DATOS.semilla },
});
const { ruta } = await bien(await api.get('/datos/admin/ruta', { headers: auth(admin) }));

for (const idioma of ['es', 'en']) {
  const es = idioma === 'es';
  const sello = `${Date.now()}`.slice(-6);
  const conductor = await bien(
    await api.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.90.2.${Date.now() % 250}` },
      data: {
        nombre: es ? 'Rafael Ejemplo' : 'Ralph Sample',
        correo: `conductor-foto-${idioma}-${sello}@recorrido.test`,
        clave: DATOS.clave,
        telefono: es ? `+58414${sello}0` : `+124855${sello.slice(-5)}`,
        rol: 'repartidor',
        zonaId: 'US-FL-MIAMI',
      },
    }),
  );
  const token = conductor.token;
  const id = conductor.usuario.id;
  await api.put('/datos/cuentas/idioma', { headers: auth(token), data: { idioma } });
  const subir = async (url, cuerpo, quien, tipo = 'image/jpeg') =>
    bien(await api.post(url, { headers: { ...auth(quien), 'content-type': tipo }, data: cuerpo }));
  await subir('/datos/kyc/foto/doc_frente', VIEJA, token);
  await subir('/datos/kyc/foto/selfie', VIEJA, token);
  await bien(
    await api.post('/datos/kyc/enviar', { headers: auth(token), data: { docTipo: 'pasaporte' } }),
  );
  await bien(
    await api.patch(`/datos/admin/kyc/${id}`, {
      headers: auth(admin),
      data: { estado: 'aprobado' },
    }),
  );
  await subir(`/datos/admin/kyc/${id}/miniatura`, MINI, admin, 'image/webp');

  // ── Driver ──
  const celular = await navegador.newContext({ ...devices['Pixel 7'], baseURL: DATOS.url });
  await celular.addInitScript(
    ([pase, i, cuenta]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${cuenta}`, '1');
    },
    [token, idioma, id],
  );
  const p = await celular.newPage();
  p.on('response', (r) => {
    if (r.url().includes('mi-foto')) console.log('mi-foto', r.status());
  });
  // La cuenta de ejemplo no vive en ninguna ciudad real: la pregunta «¿Dónde vives?» no sale.
  await p.route('**/datos/cuentas/lugar', (r) =>
    r.fulfill({ json: { falta: false, lugar: {}, enEspera: false, lugarEscrito: '' } }),
  );
  await p.goto('/driver');
  await p.waitForTimeout(8_000);
  // La cuenta de ejemplo (local) pasa los avisos de primera vez: el permiso de revisión y el camión.
  const permiso = p.getByText(es ? /^Doy mi permiso/ : /^I give my permission|^I agree|^I allow/);
  if (await permiso.count()) {
    await permiso.first().click();
    await p.getByText(es ? 'Aceptar y continuar' : 'Accept and continue', { exact: true }).click();
    await p.waitForTimeout(4_000);
  }
  const cerrar = p.getByText(es ? 'Cerrar' : 'Close', { exact: true });
  if (await cerrar.count()) await cerrar.last().click();
  await p
    .getByText(es ? 'Cuenta' : 'Account', { exact: true })
    .last()
    .click({ timeout: 40_000 });
  await p.waitForTimeout(3_000);
  await p
    .getByText(es ? 'Mis datos y vehículo' : /^My (info|details) and vehicle$/, { exact: true })
    .first()
    .click();
  await p.waitForTimeout(3_000);
  const boton = p.getByText(es ? 'Tomar una foto nueva' : 'Take a new photo', { exact: true });
  await boton.waitFor({ timeout: 40_000 });
  // Fuera los avisos que no son de esta guía (bajar la app, confirmar el celular).
  for (const aviso of [es ? 'Ahora no' : 'Not now', '×']) {
    const x = p.getByText(aviso, { exact: true });
    if (await x.count()) await x.first().click();
  }
  await p.waitForTimeout(3_000);
  await boton.scrollIntoViewIfNeeded();
  await p.waitForTimeout(1_500);
  await p.screenshot({ path: join(publica, `driver-photo-perfil-${idioma}.png`) });
  const elegir = p.waitForEvent('filechooser');
  await boton.click();
  await (await elegir).setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: NUEVA });
  await p
    .getByText(es ? /está en revisión/ : /is under review/)
    .first()
    .waitFor({ timeout: 30_000 });
  await p.screenshot({ path: join(publica, `driver-photo-revision-${idioma}.png`) });
  await celular.close();

  // ── Verificaciones del panel ──
  const panel = await navegador.newContext({
    viewport: { width: 1280, height: 900 },
    baseURL: DATOS.url,
  });
  await panel.addCookies([
    { name: 'tumbite_sesion', value: admin, domain: 'localhost', path: '/' },
  ]);
  await panel.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const sp = await panel.newPage();
  await sp.goto(`/panel${ruta ? `/${ruta}` : ''}/verifications`);
  const bloque = sp.getByTestId('cambios-foto');
  await bloque.waitFor({ timeout: 40_000 });
  await sp.waitForTimeout(1_500);
  await bloque.screenshot({ path: join(privada, `foto-perfil-revisar-${idioma}.png`) });
  // La solicitud se decide para que la pasada del otro idioma empiece limpia.
  const { cambios } = await bien(
    await api.get('/datos/admin/cambios-foto', { headers: auth(admin) }),
  );
  for (const c of cambios)
    await bien(
      await api.post(`/datos/admin/kyc/${c.id}/cambio-foto`, {
        headers: auth(admin),
        data: { cambioId: c.cambioId, decision: 'rechazar', motivo: 'Capturas de la guía.' },
      }),
    );
  await panel.close();
}
await navegador.close();
await api.dispose();
console.log('capturas listas');
