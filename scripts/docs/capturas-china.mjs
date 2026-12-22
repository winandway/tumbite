// Capturas de «Enviar desde China con Divoox Flex» para Docs (C-FLEX-MANIFIESTO, C-FLEX-ETIQUETA-TERMICA,
// C-FLEX-UBICACION-LOTE, 21 dic 2026). Son las pantallas REALES del panel de la empresa (servidor de
// desarrollo de esta computadora) con datos de ejemplo servidos por el propio guion: no toca ninguna
// base ni el sitio de pruebas. En español la carga llega a Valencia (Venezuela); en inglés, a Novi,
// Michigan (C-CAPTURAS-POR-IDIOMA).
// Salida: docs/capturas/funciones/flex-china-<n>-<es|en>.png y
//         apps/panel/public/docs/flex-china-<n>-<es|en>.webp
//   1 → las etiquetas 4×6 de la importación con «PDF térmico»
//   2 → el manifiesto armado, con su PDF, su CSV y «Pedir la ubicación»
//   3 → la recepción en el centro escaneando cada etiqueta
// Uso: node scripts/docs/capturas-china.mjs
/* eslint-disable security/detect-object-injection -- guion local: carpetas fijas del repositorio; claves es/en propias */
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'funciones');
const WEB = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const PUERTO = 5198;
const E = '11111111-2222-3333-4444-555555555555';
const M = '99999999-8888-7777-6666-555555555555';
const I = '44444444-2222-3333-4444-555555555555';
fs.mkdirSync(ORIGINALES, { recursive: true });

const DATOS = {
  es: {
    usuario: 'Carmen Rojas',
    empresa: 'Importadora Andina',
    pais: 'VE',
    centro: 'Centro Valencia',
    ciudad: 'Valencia',
    estado: 'Carabobo',
    manifiesto: 'Contenedor 12 de enero',
    nombres: ['María José Pérez', 'Luis Hernández', 'Carmen Díaz', 'Pedro Suárez', 'Rosa Mendoza'],
    calles: ['Av. Bolívar Norte', 'Calle 137 Prebo', 'Av. Cedeño', 'Urb. El Viñedo', 'Av. Lara'],
    descripcion: 'Fundas para celular',
  },
  en: {
    usuario: 'Jordan Smith',
    empresa: 'Pacific Trade Imports',
    pais: 'US',
    centro: 'Novi Warehouse',
    ciudad: 'Novi',
    estado: 'MI',
    manifiesto: 'Container January 12',
    nombres: ['Riley Johnson', 'Avery Wilson', 'Jordan Miller', 'Taylor Brooks', 'Morgan Davis'],
    calles: ['Grand River Ave', 'Novi Rd', 'Ten Mile Rd', 'Meadowbrook Rd', 'Taft Rd'],
    descripcion: 'Phone cases',
  },
};

function etiqueta(d, n) {
  return {
    paqueteId: `p${n}`,
    codigoEtiqueta: `DVX${String(48200 + n).padStart(10, '0')}`,
    codigoSeguimiento: `DX-${48200 + n}`,
    qr: `dvx:DVX${String(48200 + n).padStart(10, '0')}`,
    pieza: 1,
    total: 1,
    destinatario: d.nombres[n % d.nombres.length],
    direccion: `${d.calles[n % d.calles.length]} ${120 + n}, ${d.ciudad}, ${d.estado}`,
    referencias: '',
    instrucciones: '',
    referenciaExterna: `SC-2026-${String(n).padStart(4, '0')}`,
    codigoPlus: '',
    descripcion: d.descripcion,
    pesoG: 450,
    medidas: null,
    cobro: null,
    centro: d.centro,
    ciudadCentro: d.ciudad,
    empresa: d.empresa,
  };
}

function manifiesto(d, estado, recibidos) {
  return {
    id: M,
    tipo: 'origen',
    nombre: d.manifiesto,
    centroOrigenId: null,
    centroDestinoId: 'c1',
    centroOrigen: null,
    centroDestino: d.centro,
    referenciaCarga: 'MSKU1234567',
    transportista: '',
    bultos: 40,
    estado,
    enviadoEn: null,
    recibidoEn: null,
    creadoEn: '2026-12-21 10:00:00',
    total: 1200,
    recibidos,
    faltan: 1200 - recibidos,
    sobrantes: 0,
  };
}

const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'panel'),
  env: { ...process.env, DATOS_URL: 'http://127.0.0.1:9' },
  stdio: 'ignore',
});
try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://localhost:${PUERTO}/`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const navegador = await chromium.launch();
  const fallos = [];
  for (const idioma of ['es', 'en']) {
    const d = DATOS[idioma];
    let estado = 'abierto';
    let recibidos = 0;
    const pagina = await navegador.newPage({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 2,
    });
    await pagina.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    pagina.on('pageerror', (x) => fallos.push(`${idioma}: ${String(x).slice(0, 300)}`));
    await pagina.route('**/datos/**', async (ruta) => {
      const url = new URL(ruta.request().url());
      const p = url.pathname;
      if (!p.startsWith('/datos/')) return ruta.continue();
      const json = (x, status = 200) =>
        ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (p.endsWith('/cuentas/yo'))
        return json({
          usuario: {
            id: 'u1',
            nombre: d.usuario,
            correo: 'operaciones@ejemplo.com',
            rol: 'cliente',
            idioma,
          },
        });
      if (p.endsWith('/cuentas/telefono')) return json({ puerta: null });
      if (p.endsWith('/mi-franquicia')) return json({ ruta: null });
      if (p.endsWith(`/empresas/${E}`))
        return json({
          empresa: {
            id: E,
            nombre: d.empresa,
            razonSocial: '',
            pais: d.pais,
            moneda: 'USD',
            estado: 'activa',
          },
          rol: 'dueno',
          permisos: [
            'empresa.ver',
            'empresa.editar',
            'envios.ver',
            'envios.crear',
            'lotes.gestionar',
            'importar',
          ],
          resumen: {},
        });
      if (p.endsWith('/etiquetas-lote'))
        return json({
          etiquetas: Array.from({ length: 6 }, (_, n) => etiqueta(d, n + 1)),
          siguiente: null,
          total: 1200,
        });
      if (p.endsWith('/importaciones'))
        return json({
          importaciones: [
            {
              id: I,
              estado: 'terminada',
              nombreArchivo: 'contenedor-12.csv',
              total: 1200,
              validas: 1200,
              procesadas: 1200,
            },
          ],
        });
      if (p.endsWith('/ubicacion-lote/ajuste'))
        return json({ automatico: d.pais === 'VE', deFabrica: d.pais === 'VE' });
      if (p.endsWith('/recibir')) {
        recibidos = 731;
        return json({
          resultado: 'recibido',
          codigo: 'DVX0000048214',
          paquete: {
            codigoSeguimiento: 'DX-48214',
            destinatario: d.nombres[2],
            direccion: `${d.calles[2]} 134, ${d.ciudad}`,
            bulto: 'S-24',
          },
          ...manifiesto(d, estado, recibidos),
          total: 1200,
          recibidos,
          faltan: 1200 - recibidos,
          sobrantes: 0,
        });
      }
      if (p.endsWith(`/manifiestos/${M}`))
        return json({
          manifiesto: manifiesto(d, estado, recibidos),
          faltan: [],
          sobrantes: [],
        });
      return json({});
    });
    const foto = async (n) => {
      const png = join(ORIGINALES, `flex-china-${n}-${idioma}.png`);
      await pagina.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '55',
        '-resize',
        '900',
        '0',
        png,
        '-o',
        join(WEB, `flex-china-${n}-${idioma}.webp`),
      ]);
      console.log(`captura: flex-china-${n}-${idioma}`);
    };
    // 1 · Las etiquetas 4×6 de la importación entera.
    await pagina.goto(`http://localhost:${PUERTO}/panel/business/${E}/labels?importacion=${I}`);
    await pagina.getByTestId('pdf-termico').waitFor({ timeout: 20000 });
    await pagina.waitForTimeout(800);
    await foto(1);
    // 2 · El manifiesto armado con sus descargas.
    await pagina.goto(`http://localhost:${PUERTO}/panel/business/${E}/manifests/${M}`);
    await pagina.getByTestId('detalle-manifiesto').waitFor({ timeout: 20000 });
    await pagina.waitForTimeout(800);
    await foto(2);
    // 3 · La recepción en el centro escaneando.
    estado = 'en_camino';
    recibidos = 730;
    await pagina.reload();
    const casilla = pagina.locator('#man-escaneo');
    await casilla.waitFor({ timeout: 20000 });
    await casilla.fill('dvx:DVX0000048214');
    await casilla.press('Enter');
    await pagina.getByTestId('ultimo-escaneo').waitFor();
    await pagina.waitForTimeout(500);
    await foto(3);
    await pagina.close();
  }
  await navegador.close();
  if (fallos.length) {
    console.error(fallos.join('\n'));
    process.exit(1);
  }
  console.log('Capturas de «Enviar desde China» listas (es y en).');
} finally {
  vite.kill();
}
