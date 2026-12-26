// Capturas REALES de la pestaña «Comercios» del panel del Gerente de Zona (C-COMERCIOS-DEL-GERENTE)
// para su guía pública en Docs. Abre el panel compilado (apps/panel/dist) con «vite preview» y
// responde las peticiones /datos con datos de ejemplo: la pantalla es la de verdad; los comercios,
// inventados y neutros (C-CAPTURAS-PUBLICAS-SIN-DATOS-REALES). No toca ninguna base.
// Salida: apps/panel/public/docs/gerente-comercios-<pestana|aviso|lista>-<es|en>.webp
// Uso: npm run build -w @tumbite/panel && node scripts/docs/capturas-comercios-gerente.mjs
/* global document -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-non-literal-fs-filename -- carpetas fijas de este guion */
import fs from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'gerente-comercios');
fs.mkdirSync(ORIGINALES, { recursive: true });
const PUERTO = 4329;
const vista = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'panel'),
  stdio: 'ignore',
});
for (let i = 0; i < 60; i++) {
  const ok = await fetch(`http://localhost:${PUERTO}/panel`).then(
    (r) => r.ok,
    () => false,
  );
  if (ok) break;
  await new Promise((r) => setTimeout(r, 500));
}

// Como las manda el servidor: «AAAA-MM-DD HH:MM:SS» (hora universal), no ISO con T y Z.
const hace = (dias) =>
  new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
function datos(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const c = (id, nombre, tipo, paso, productos, dias, recordatorios, abierto = false) => ({
    id,
    nombre,
    ciudad,
    tipo,
    paso,
    productos,
    abierto,
    registrado: hace((dias ?? 2) + 1),
    aprobado: paso === 'revision' ? null : hace(dias ?? 0),
    dias: paso === 'revision' ? null : dias,
    recordatorios,
  });
  const comercios = en
    ? [
        c('c1', 'Sample Hot Dogs', 'restaurante', 'sin_carta', 0, 6, 3),
        c('c2', 'Sample Bakery', 'restaurante', 'sin_carta', 0, 2, 1),
        c('c3', 'Sample Burgers', 'restaurante', 'pocos', 1, 4, 2),
        c('c4', 'Sample Coffee', 'restaurante', 'revision', 0, null, 0),
        c('c5', 'Sample Pizza', 'restaurante', 'listo', 12, 20, 0, true),
      ]
    : [
        c('c1', 'Perros de Ejemplo', 'restaurante', 'sin_carta', 0, 6, 3),
        c('c2', 'Panadería de Ejemplo', 'restaurante', 'sin_carta', 0, 2, 1),
        c('c3', 'Arepas de Ejemplo', 'restaurante', 'pocos', 1, 4, 2),
        c('c4', 'Café de Ejemplo', 'restaurante', 'revision', 0, null, 0),
        c('c5', 'Pizzas de Ejemplo', 'restaurante', 'listo', 12, 20, 0, true),
      ];
  return {
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad,
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 0,
      pagadoHoy: 4_500,
      vendidoHoy: 6_000,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: en ? 'US' : 'VE',
      zona: 'EJ',
      zonas: [{ id: 'EJ', nombre: ciudad }],
      permisos: { kyc: true, 'comercios.ver': true, 'registros.contacto': false },
    },
    team: {
      esGerente: true,
      zona: {
        id: 'EJ',
        nombre: ciudad,
        pais: 'US',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 18,
          aprobados: 18,
          listos: 18,
          conectados: 7,
          trabajando: 3,
          directos: 18,
          lesFalta: 0,
          solicitudes: 0,
          activos: 7,
          carreras: 40,
        },
        personas: [],
      },
    },
    comercios: {
      zonas: [{ id: 'EJ', nombre: ciudad }],
      paraEmpezar: 3,
      conContacto: false,
      totales: { sin_carta: 2, pocos: 1, revision: 1, listo: 1, pausado: 0 },
      comercios,
      limitado: false,
    },
  };
}

async function guardar(buffer, nombre, idioma) {
  fs.writeFileSync(join(ORIGINALES, `gerente-comercios-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  fs.writeFileSync(join(PUBLICAS, `gerente-comercios-${nombre}-${idioma}.webp`), webp);
  console.log('captura pública:', `gerente-comercios-${nombre}-${idioma}.webp`);
}

const navegador = await chromium.launch();
const errores = [];
try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const d = datos(en);
    const ctx = await navegador.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      locale: en ? 'en-US' : 'es-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`${idioma}: ${e.message}`));
    const responder = (r, cuerpo, status = 200) =>
      r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
    await p.route(
      (u) => u.pathname.startsWith('/datos/'),
      (r) => {
        const ruta = new URL(r.request().url()).pathname;
        if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
        if (ruta === '/datos/agent/team') return responder(r, d.team);
        if (ruta === '/datos/agent/city-businesses') return responder(r, d.comercios);
        if (ruta === '/datos/agent/promo')
          return responder(r, {
            disponible: 0,
            moneda: 'USD',
            soloConductores: false,
            movimientos: [],
          });
        if (ruta === '/datos/agent/withdrawals')
          return responder(r, {
            horas: 24,
            tasa: null,
            retiros: [],
            caja: { enMano: 0, enRevision: 0 },
          });
        return responder(r, { error: 'no' }, 404);
      },
    );
    await p.goto(`http://localhost:${PUERTO}${en ? '/manager' : '/es/gerente'}`, {
      waitUntil: 'networkidle',
    });
    const pestana = p
      .locator('.agente-pestanas')
      .getByRole('button', { name: en ? 'Businesses' : 'Comercios' });
    await pestana.waitFor();
    await pestana.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await guardar(await p.screenshot(), 'pestana', idioma);
    await pestana.click();
    await p.getByTestId('comercios-ayudar').waitFor();
    await p.evaluate(() => document.activeElement?.blur());
    await p.getByTestId('agente-comercios-ciudad').scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await guardar(await p.screenshot(), 'aviso', idioma);
    await p.getByTestId('comercios-lista').scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await guardar(await p.screenshot(), 'lista', idioma);
    const desborde = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (desborde > 0) errores.push(`${idioma}: la pantalla se desborda ${desborde} px a 375`);
    await ctx.close();
  }
} finally {
  await navegador.close();
  vista.kill();
}
if (errores.length) {
  console.error('Errores:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien.');
