#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// Meta «alarma insistente y verificado» (1 dic 2026, Richard por Gerencia): recorrido REAL en el SITIO
// DE PRUEBAS, como superadmin. Una persona de guion (correo .test, «… Ejemplo», es_prueba) le escribe a
// Camila sin permiso de IA: se abre su caso y el panel abierto hace sonar la alarma insistente (franja
// negra con «Visto»). Después contesta solo con su número y Camila le dice en qué va su cuenta (sin la
// frase genérica). Las capturas, con el chulito verde o gris, van a
// Documentos/Entregas/Divoox/alarma-y-verificado.
// Uso: node scripts/staging/capturas-alarma-verificado.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { sql, q } from '../aceptacion/base-pruebas.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL = 'https://staging.tumbite.com';
const SALIDA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'alarma-y-verificado');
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

const CUENTAS = join(homedir(), '.config', 'tumbite', 'capturas-alarma.json');
async function registrar(nombre, correo, rol) {
  const c = await api('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: `Ca-${Date.now().toString(36)}-Prueba9`,
    rol,
    idioma: 'es',
  });
  await sql(`UPDATE usuarios SET es_prueba = 1 WHERE id = ${q(c.usuario.id)}`);
  return c;
}
async function adminValido(token) {
  if (!token) return false;
  return api('GET', '/datos/admin/ruta', undefined, token)
    .then(() => true)
    .catch(() => false);
}
let cuentas = existsSync(CUENTAS) ? JSON.parse(readFileSync(CUENTAS, 'utf8')) : {};
if (!(await adminValido(cuentas.admin))) {
  const v = Date.now().toString(36);
  const a = await registrar('Soporte Ejemplo', `soporte.alarma.${v}@recorrido.test`, 'repartidor');
  await sql(
    `UPDATE usuarios SET rol = 'admin', correo_confirmado_en = datetime('now') WHERE id = ${q(a.usuario.id)}`,
  );
  cuentas = { admin: a.token };
  writeFileSync(CUENTAS, JSON.stringify(cuentas), { mode: 0o600 });
}
const ruta = (await api('GET', '/datos/admin/ruta', undefined, cuentas.admin)).ruta;

// La persona de cada corrida: conductor con el correo SIN confirmar y el celular SIN verificar.
const v = Date.now().toString(36);
const persona = await registrar('Luis Ejemplo', `luis.ejemplo.${v}@recorrido.test`, 'repartidor');
const pid = persona.usuario.id;
await sql(
  `UPDATE usuarios SET correo_confirmado_en = NULL, telefono = '+13055550199', telefono_canonico = '13055550199', telefono_verificado_en = NULL WHERE id = ${q(pid)}`,
);

const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const notas = [];
try {
  for (const [tam, viewport] of [
    ['1366', { width: 1366, height: 900 }],
    ['375', { width: 375, height: 812 }],
  ]) {
    const ctx = await navegador.newContext({ viewport, baseURL: URL, locale: 'es-US' });
    await ctx.addCookies([
      { name: 'tumbite_sesion', value: cuentas.admin, url: URL, httpOnly: true },
    ]);
    await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
    const p = await ctx.newPage();
    // El panel abierto en Soporte (Camila): la vigía toma la base al entrar.
    await p.goto(`/es/panel/${ruta}/camila`, { waitUntil: 'networkidle' }).catch(() => undefined);
    await p.waitForTimeout(6000);
    // Llega un mensaje a soporte: una persona escribe sin permiso de IA → caso abierto para el equipo.
    // En la segunda pasada escribe otra persona de guion (la primera ya tiene su caso abierto).
    const quien =
      tam === '1366'
        ? persona
        : await registrar('Ana Ejemplo', `ana.ejemplo.${v}@recorrido.test`, 'repartidor');
    await api(
      'POST',
      '/datos/camila/mensaje',
      { texto: 'Hola, necesito ayuda con mi cuenta', canal: 'app' },
      quien.token,
    );
    const franja = p.getByTestId('alarma-insistente');
    const sono = await franja
      .waitFor({ timeout: 25_000 })
      .then(() => true)
      .catch(() => false);
    const titulo = await p.title();
    await p.screenshot({ path: join(SALIDA, `01-alarma-sonando-${tam}.png`) });
    notas.push({ tam, alarma: sono, titulo });
    if (sono) {
      await p.getByTestId('alarma-visto').click();
      await p.waitForTimeout(800);
      notas.push({ tam, calladaConVisto: !(await franja.isVisible().catch(() => false)) });
    }
    if (tam === '1366') {
      // Contesta solo con su número: Camila entiende el dato suelto.
      const r = await api(
        'POST',
        '/datos/camila/mensaje',
        { texto: '3055550199', canal: 'app' },
        persona.token,
      );
      notas.push({ camila: String(r.respuesta ?? '').slice(0, 400) });
      writeFileSync(join(SALIDA, 'respuesta-camila-dato-suelto.txt'), String(r.respuesta ?? ''));
    }
    // La conversación en Soporte: el celular de su cuenta con su marca, y la respuesta de Camila.
    const [cp] = await sql(`SELECT id FROM camila_personas WHERE usuario_id = ${q(pid)} LIMIT 1`);
    await p.goto(`/es/panel/${ruta}/camila?view=conversacion&person=${cp?.id ?? ''}`, {
      waitUntil: 'networkidle',
    });
    await p.waitForTimeout(4000);
    await p.screenshot({
      path: join(SALIDA, `02-soporte-conversacion-${tam}.png`),
      fullPage: true,
    });
    // La respuesta de Camila al número suelto, al final del hilo.
    await p
      .locator('.camila-mensaje')
      .last()
      .scrollIntoViewIfNeeded()
      .catch(() => undefined);
    await p.screenshot({ path: join(SALIDA, `02b-camila-dato-suelto-${tam}.png`) });
    // Configuración: el interruptor de la alarma.
    await p.goto(`/es/panel/${ruta}/configuration`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(3000);
    await p
      .getByTestId('ajuste-alarma')
      .screenshot({ path: join(SALIDA, `03-configuracion-alarma-${tam}.png`) })
      .catch(() => p.screenshot({ path: join(SALIDA, `03-configuracion-alarma-${tam}.png`) }));
    // La ficha de verificación: con el celular ya confirmado, chulito verde en el celular y marca gris
    // en el correo (sigue sin confirmar).
    await sql(`UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ${q(pid)}`);
    await p.goto(`/es/panel/${ruta}/verifications/${pid}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: join(SALIDA, `04-ficha-verificacion-${tam}.png`), fullPage: false });
    await p.goto(`/es/panel/${ruta}/verifications?estado=sin_enviar&q=Luis%20Ejemplo`, {
      waitUntil: 'networkidle',
    });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: join(SALIDA, `05-verificaciones-${tam}.png`), fullPage: false });
    await ctx.close();
  }
} finally {
  await navegador.close();
}
writeFileSync(join(SALIDA, 'notas.json'), JSON.stringify(notas, null, 2));
console.log(JSON.stringify(notas, null, 2));
