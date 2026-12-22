// Capturas de «Bloques abiertos» de Divoox Flex para Docs (C-FLEX-BLOQUES-ABIERTOS, 21 dic 2026). Es
// la pantalla REAL de la ruta en el panel de la empresa (servidor de desarrollo de esta computadora)
// con datos de ejemplo servidos por el propio guion: no toca ninguna base ni el sitio de pruebas. En
// español la ruta sale de Valencia (Venezuela); en inglés, de Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Salida: docs/capturas/funciones/flex-bloques-<n>-<es|en>.png y
//         apps/panel/public/docs/flex-bloques-<n>-<es|en>.webp
//   1 → la ruta en borrador con el horario y el pago del bloque escritos
//   2 → el bloque publicado para los conductores Divoox
// Uso: node scripts/docs/capturas-bloques.mjs
/* eslint-disable security/detect-object-injection -- guion local: claves es/en propias */
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'funciones');
const WEB = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const PUERTO = 5199;
const E = '11111111-2222-3333-4444-555555555555';
const R = '77777777-2222-3333-4444-555555555555';
fs.mkdirSync(ORIGINALES, { recursive: true });

const DATOS = {
  es: {
    usuario: 'Carmen Rojas',
    empresa: 'Importadora Andina',
    pais: 'VE',
    ruta: 'Zona norte · martes',
    nombres: ['María José Pérez', 'Luis Hernández', 'Carmen Díaz', 'Pedro Suárez'],
    calles: ['Av. Bolívar Norte 120', 'Calle 137 Prebo 45', 'Av. Cedeño 88', 'Urb. El Viñedo 12'],
    desde: '2027-01-05T09:00',
    hasta: '2027-01-05T12:30',
    pago: '35',
  },
  en: {
    usuario: 'Jordan Smith',
    empresa: 'Pacific Trade Imports',
    pais: 'US',
    ruta: 'North side · Tuesday',
    nombres: ['Riley Johnson', 'Avery Wilson', 'Jordan Miller', 'Taylor Brooks'],
    calles: ['Grand River Ave 120', 'Novi Rd 45', 'Ten Mile Rd 88', 'Meadowbrook Rd 12'],
    desde: '2027-01-05T09:00',
    hasta: '2027-01-05T12:30',
    pago: '45',
  },
};

function detalle(d) {
  const paradas = d.nombres.map((n, i) => ({
    id: `p${i}`,
    orden: i + 1,
    estado: 'pendiente',
    envioId: `e${i}`,
    direccion: d.calles[i],
    referenciaExterna: `SC-2026-00${i + 1}`,
    destinatarioNombre: n,
    sinCoordenadas: false,
    paquetes: [
      {
        id: `q${i}`,
        codigoSeguimiento: `DX-4820${i + 1}`,
        estado: 'registrado_centro',
        cargado: false,
        excluido: false,
        entregadoAlCentro: false,
      },
    ],
  }));
  return {
    ruta: {
      id: R,
      nombre: d.ruta,
      estado: 'borrador',
      modalidad: null,
      ofertaVenceEn: null,
      ofertaVencida: false,
      bloqueDesde: null,
      bloqueHasta: null,
      pagoBloque: null,
      moneda: 'USD',
      iniciadaEn: null,
      cerradaEn: null,
      conductor: null,
      ubicacion: null,
      resumen: null,
      progreso: {
        total: 4,
        cargados: 0,
        entregados: 0,
        fallidos: 0,
        enDevolucion: 0,
        devueltos: 0,
        paradas: 4,
        paradasResueltas: 0,
        excluidos: 0,
      },
      paradas,
    },
    incidencias: [],
    pruebas: [],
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
    let bloque = null;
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
          ],
          resumen: {},
        });
      if (p.endsWith('/bloques-abiertos/ajuste')) return json({ encendido: true });
      if (p.endsWith(`/rutas/${R}/bloque-abierto`)) {
        if (ruta.request().method() === 'POST') {
          bloque = { estado: 'abierto', conductor: null, pagoBloque: Number(d.pago) * 100 };
          return json({ rutaId: R, estado: 'abierto' }, 201);
        }
        return json({ bloque });
      }
      if (p.endsWith(`/rutas/${R}/detalle`)) return json(detalle(d));
      if (p.endsWith('/conductores')) return json({ conductores: [] });
      return json({});
    });
    const foto = async (n) => {
      await pagina.getByTestId('bloque-abierto').scrollIntoViewIfNeeded();
      await pagina.waitForTimeout(500);
      const png = join(ORIGINALES, `flex-bloques-${n}-${idioma}.png`);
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
        join(WEB, `flex-bloques-${n}-${idioma}.webp`),
      ]);
      console.log(`captura: flex-bloques-${n}-${idioma}`);
    };
    await pagina.goto(`http://localhost:${PUERTO}/panel/business/${E}/operativas/${R}`);
    await pagina.getByTestId('bloque-abierto').waitFor({ timeout: 20000 });
    const etiquetas =
      idioma === 'en'
        ? ['Starts', 'Ends', 'Block pay (USD)']
        : ['Empieza', 'Termina', 'Pago del bloque (USD)'];
    await pagina.getByLabel(etiquetas[0]).fill(d.desde);
    await pagina.getByLabel(etiquetas[1]).fill(d.hasta);
    await pagina.getByLabel(etiquetas[2]).fill(d.pago);
    await foto(1);
    await pagina
      .getByRole('button', {
        name:
          idioma === 'en'
            ? 'Post the block for Divoox drivers'
            : 'Publicar el bloque para los conductores Divoox',
      })
      .click();
    await pagina
      .getByRole('button', { name: idioma === 'en' ? 'Withdraw the block' : 'Retirar el bloque' })
      .waitFor();
    await foto(2);
    await pagina.close();
  }
  await navegador.close();
  if (fallos.length) {
    console.error(fallos.join('\n'));
    process.exit(1);
  }
  console.log('Capturas de «Bloques abiertos» listas (es y en).');
} finally {
  vite.kill();
}
