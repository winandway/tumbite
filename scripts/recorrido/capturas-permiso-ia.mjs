// Capturas REALES del chat de ayuda de la web sin muro (C-CHAT-WEB-SIN-MURO, 23 nov 2026) — todos los
// países. Con la web pública real contra el servidor LOCAL del recorrido (.recorrido; antes:
// node scripts/recorrido/preparar.mjs). Enciende el servidor, toma las capturas y lo apaga. No toca el
// sitio de pruebas ni producción. Datos neutros. En el navegador NO hay muro: se comprueba y se fotografía.
//   chat-web-celular     el chat de la web a ancho de celular, listo para escribir, con la línea
//   chat-web-computadora el mismo chat a ancho de computadora
//   chat-web-enviado     el primer mensaje enviado de una vez (sin contestar ningún aviso)
//   chat-driver-vacio, chat-driver-bajo (la pantalla que deja el teclado) y chat-driver-captura
//                        Divoox Driver abierto en el navegador, con la misma línea que lleva en Android
//                        (C-CAMILA-ANDROID-SIN-PERMISO). No reemplazan a las del teléfono real.
//   → docs/capturas/permiso-ia/<nombre>-<es|en>.png
// Uso: node scripts/recorrido/capturas-permiso-ia.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
// La versión del aviso de las fotos que enseña Driver hoy, leída de su archivo.
const AVISO_FOTOS = /VERSION_AVISO_IA_FOTOS = '([^']+)'/.exec(
  readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'avisoIaVersion.ts'), 'utf8'),
)[1];
const SALIDA = join(RAIZ, 'docs', 'capturas', 'permiso-ia');
mkdirSync(SALIDA, { recursive: true });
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
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const interno = async (ruta, cuerpo = {}) => {
  const r = await fetch(`${URL}/datos/interno/diagnostico/${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': DATOS.relojSecreto },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r.json();
};
const sql = (q) => interno('sql', { sql: q });

let navegador;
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
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const contexto = async (sesion, ancho) => {
      const movil = ancho < 700;
      const ctx = await navegador.newContext({
        viewport: { width: ancho, height: movil ? 844 : 900 },
        deviceScaleFactor: movil ? 3 : 2,
        isMobile: movil,
        hasTouch: movil,
        baseURL: URL,
        locale: en ? 'en-US' : 'es-US',
      });
      await ctx.addInitScript(
        ([pase, u, i]) => {
          localStorage.setItem('tumbite.idioma', i);
          if (pase) {
            localStorage.setItem('tumbite.sesion', pase);
            localStorage.setItem(`divoox.permisos.${u}`, '1');
          }
        },
        [sesion?.token ?? null, sesion?.id ?? null, idioma],
      );
      return ctx;
    };
    const captura = async (p, nombre) => {
      await p.screenshot({ path: join(SALIDA, `${nombre}-${idioma}.png`) });
      console.log(`✓ ${nombre}-${idioma}.png`);
    };
    const sinMuro = async (p) => {
      if ((await p.getByTestId('chat-permiso-ia').count()) !== 0)
        throw new Error('el chat del navegador todavía muestra el muro del permiso');
    };

    // ───────── Web: la burbuja del chat, a ancho de celular y de computadora
    for (const [nombre, ancho] of [
      ['chat-web-celular', 390],
      ['chat-web-computadora', 1366],
    ]) {
      const ctxW = await contexto(null, ancho);
      const w = await ctxW.newPage();
      // El anuncio emergente de la portada, sea cual sea, tapa la burbuja del chat: se cierra.
      const cerrar = w.getByTestId('anuncio-interno-cerrar').first();
      await w.addLocatorHandler(cerrar, () => cerrar.click());
      await w.goto(en ? '/' : '/es');
      await w
        .getByRole('button', { name: en ? /support/i : /soporte/i })
        .first()
        .click({ timeout: 60_000 });
      await w.getByTestId('chat-linea-ia').waitFor({ timeout: 30_000 });
      await w.getByTestId('chat-soporte').locator('textarea').waitFor({ timeout: 10_000 });
      await sinMuro(w);
      await espera(600);
      await captura(w, nombre);
      if (nombre === 'chat-web-celular') {
        // Se escribe de una vez: sin contestar nada antes.
        await w
          .getByTestId('chat-soporte')
          .locator('textarea')
          .fill(
            en ? 'How do I change my delivery address?' : '¿Cómo cambio mi dirección de entrega?',
          );
        await w
          .getByTestId('chat-soporte')
          .getByRole('button', { name: en ? 'Send' : 'Enviar', exact: true })
          .click();
        await w
          .getByText(
            en ? 'How do I change my delivery address?' : '¿Cómo cambio mi dirección de entrega?',
          )
          .first()
          .waitFor({ timeout: 30_000 });
        await espera(5_000);
        await captura(w, 'chat-web-enviado');
        const fila = await sql(
          'SELECT permiso_ia, permiso_ia_version FROM camila_personas WHERE visitante_hash IS NOT NULL ORDER BY creado_en DESC LIMIT 1',
        );
        console.log('  registro del servidor:', JSON.stringify(fila.filas ?? fila.results ?? fila));
      }
      await ctxW.close();
    }

    // ───────── Divoox Driver: Cuenta → Ayuda → «Habla con soporte»
    const registro = await fetch(`${URL}/datos/cuentas/registro`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nombre: en ? 'Michael Carter' : 'José Rangel',
        correo: `linea.${Date.now().toString(36)}@recorrido.test`,
        clave: DATOS.clave,
        rol: 'repartidor',
        idioma,
      }),
    });
    if (!registro.ok) throw new Error(`registro: ${registro.status}`);
    const cuenta = await registro.json();
    await fetch(`${URL}/datos/conductor/aviso-ia`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cuenta.token}` },
      body: JSON.stringify({ acepto: true, plataforma: 'web', aviso: AVISO_FOTOS }),
    });
    const ctxD = await contexto({ token: cuenta.token, id: cuenta.usuario.id }, 412);
    const d = await ctxD.newPage();
    await d.goto('/driver');
    await d
      .getByTestId('pestana-cuenta')
      .filter({ visible: true })
      .first()
      .click({ timeout: 60_000 });
    await d
      .getByText(en ? 'Help' : 'Ayuda', { exact: true })
      .first()
      .click();
    await d.getByTestId('ayuda-hablar').click();
    const linea = d.getByTestId('chat-linea-ia');
    await linea.waitFor({ timeout: 30_000 });
    const conBoton = async (nombre) => {
      await d.getByTestId('chat-soporte-enviar').scrollIntoViewIfNeeded();
      await espera(500);
      const caja = await linea.boundingBox();
      const alto = d.viewportSize().height;
      if (!caja || caja.y < 0 || caja.y + caja.height > alto)
        throw new Error(`${nombre}: la línea no se ve entera junto a «Enviar»`);
      await captura(d, nombre);
    };
    await conBoton('chat-driver-vacio');
    await d.setViewportSize({ width: 412, height: 480 });
    await d
      .getByTestId('chat-soporte-casilla')
      .fill(en ? 'I can’t go online' : 'No puedo conectarme');
    await conBoton('chat-driver-bajo');
    await d.getByTestId('chat-adjuntar').click();
    const elegir = d.waitForEvent('filechooser');
    await d.getByTestId('captura-archivos').click();
    await (await elegir).setFiles(join(SALIDA, `chat-web-celular-${idioma}.png`));
    await d.getByTestId('chat-captura-lista').waitFor({ timeout: 30_000 });
    await conBoton('chat-driver-captura');
    await ctxD.close();
  }
} finally {
  await navegador?.close();
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
}
