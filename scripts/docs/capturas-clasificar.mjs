// Capturas de la pantalla «Clasificar» de Divoox Flex para Docs (C-FLEX-CLASIFICAR, 30 nov 2026).
// Es la pantalla REAL del panel (servidor de desarrollo de esta computadora) con datos de ejemplo
// servidos por el propio guion: no toca ninguna base ni el sitio de pruebas. En español los ejemplos
// son de El Vigía; en inglés, de Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Salida: docs/capturas/funciones/flex-clasificar-<n>-<es|en>.png y
//         apps/panel/public/docs/flex-clasificar-<n>-<es|en>.webp
// Uso: node scripts/docs/capturas-clasificar.mjs
/* eslint-disable security/detect-object-injection -- guion local: las claves salen de las listas fijas de este archivo */
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'funciones');
const WEB = join(RAIZ, 'apps', 'panel', 'public', 'docs');
fs.mkdirSync(ORIGINALES, { recursive: true });
const PUERTO = 5197;
const E = '11111111-2222-3333-4444-555555555555';
const L = '33333333-2222-3333-4444-555555555555';

const DATOS = {
  es: {
    lote: 'Lote 01',
    calles: [
      'Av. Bolívar',
      'Calle 5',
      'Av. Don Pepe Rojas',
      'Carrera 12',
      'Av. 15',
      'Calle 9',
      'Urb. Las Palmas',
      'Av. Panamericana',
    ],
    nombres: [
      'María Pérez',
      'José Rodríguez',
      'Ana Gómez',
      'Luis Fernández',
      'Carmen Díaz',
      'Pedro Suárez',
      'Rosa Mendoza',
      'Juan Castillo',
    ],
    ciudad: 'El Vigía',
    grupos: ['Panamericana', 'Centro', 'Vía al Zulia', 'Vía al Táchira'],
  },
  en: {
    lote: 'Lot 01',
    calles: [
      'Grand River Ave',
      'Novi Rd',
      'Ten Mile Rd',
      'Meadowbrook Rd',
      'Taft Rd',
      'Haggerty Rd',
      'Beck Rd',
      'Twelve Mile Rd',
    ],
    nombres: [
      'Emily Carter',
      'James Miller',
      'Olivia Brown',
      'Michael Davis',
      'Sophia Wilson',
      'Daniel Moore',
      'Ava Taylor',
      'Ethan Clark',
    ],
    ciudad: 'Novi, MI',
    grupos: ['North', 'Downtown', 'West', 'South'],
  },
};
const COLORES = ['#F20D20', '#1565C0', '#2E7D32', '#EF6C00'];

function clasificacion(idioma, recibidosA, cerrada) {
  const d = DATOS[idioma];
  let n = 0;
  const paquete = (g, letra, pos, recibido) => {
    n++;
    return {
      paqueteId: `p${n}`,
      envioId: `e${n}`,
      codigoEtiqueta: `EJEMPLO${String(n).padStart(3, '0')}`,
      codigoSeguimiento: `SEG${n}`,
      destinatario: d.nombres[n % d.nombres.length],
      direccion: `${d.calles[n % d.calles.length]} ${100 + n}, ${d.ciudad}`,
      posicion: pos,
      recibido,
      codigoGrande: `G${g}-${letra}·${String(pos).padStart(2, '0')}`,
    };
  };
  return {
    lote: { id: L, nombre: d.lote },
    clasificado: true,
    config: { radioKm: 32, porSubgrupo: 20, maxPorGrupo: 100 },
    grupos: d.grupos.map((nombre, i) => {
      const g = i + 1;
      const letras = i === 1 ? ['A', 'B', 'C'] : ['A', 'B'];
      return {
        id: `g${g}`,
        numero: g,
        codigo: `G${g}`,
        nombre,
        color: COLORES[i],
        subgrupos: letras.map((letra, k) => {
          const total = k === letras.length - 1 ? 12 : 20;
          const recibidos =
            g === 2 && letra === 'B'
              ? recibidosA
              : g === 1 && letra === 'A'
                ? 20
                : Math.min(total, 6 + k * 3 + i);
          const cerrado = (g === 1 && letra === 'A') || (cerrada && g === 2 && letra === 'B');
          return {
            id: `s${g}${letra}`,
            letra,
            codigo: `G${g}-${letra}`,
            estado: cerrado ? 'cerrado' : 'abierto',
            rutaId: cerrado ? `r${g}${letra}` : null,
            total,
            recibidos,
            paquetes: Array.from({ length: Math.min(total, 3) }, (_, j) =>
              paquete(g, letra, j + 1, j < recibidos),
            ),
          };
        }),
      };
    }),
    fueraDeZona: [],
    sinUbicacion: [],
    retiro: [],
    aparte: [],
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
  for (const idioma of ['es', 'en']) {
    const d = DATOS[idioma];
    let recibidosB = 19;
    let cerrada = false;
    const pagina = await navegador.newPage({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 2,
    });
    await pagina.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    pagina.on('pageerror', (x) => console.log('ERROR', String(x).slice(0, 300)));
    pagina.on(
      'console',
      (m) => m.type() === 'error' && console.log('CONSOLA', m.text().slice(0, 300)),
    );
    await pagina.route('**/datos/**', async (ruta) => {
      const url = new URL(ruta.request().url());
      const p = url.pathname;
      // Solo la API: los módulos del panel con «datos» en su nombre siguen su camino.
      if (!p.startsWith('/datos/')) return ruta.continue();
      const json = (x, status = 200) =>
        ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (p.endsWith('/cuentas/yo'))
        return json({
          usuario: {
            id: 'u1',
            nombre: idioma === 'en' ? 'Emily Carter' : 'María Pérez',
            correo: 'operaciones@ejemplo.com',
            rol: 'cliente',
            idioma,
          },
        });
      if (p.endsWith('/mi-franquicia')) return json({ ruta: null });
      if (p.endsWith(`/empresas/${E}`))
        return json({
          empresa: {
            id: E,
            nombre: idioma === 'en' ? 'Lakeside Couriers' : 'Envíos Andinos',
            razonSocial: '',
            pais: idioma === 'en' ? 'US' : 'VE',
            moneda: 'USD',
            estado: 'activa',
          },
          rol: 'dueno',
          permisos: [
            'empresa.ver',
            'envios.ver',
            'lotes.gestionar',
            'centros.gestionar',
            'conductores.gestionar',
            'envios.crear',
          ],
          resumen: {},
        });
      if (p.endsWith('/clasificacion')) return json(clasificacion(idioma, recibidosB, cerrada));
      if (p.endsWith('/recibir')) {
        recibidosB = 20;
        return json({
          paqueteId: 'px',
          codigoEtiqueta: 'EJEMPLO040',
          destinatario: d.nombres[3],
          direccion: `${d.calles[3]} 140, ${d.ciudad}`,
          yaRecibido: false,
          situacion: 'grupo',
          destino: {
            grupo: 2,
            grupoNombre: d.grupos[1],
            color: COLORES[1],
            letra: 'B',
            posicion: 14,
            codigoGrande: 'G2-B·14',
            bolsaCerrada: false,
            faltanEnLaBolsa: 0,
          },
          frase: {
            es: 'Grupo 2, azul. Bolsa B. Número 14.',
            en: 'Group 2, blue. Bag B. Number 14.',
          },
        });
      }
      if (p.endsWith('/cerrar')) {
        cerrada = true;
        return json(
          {
            rutaId: 'r2B',
            nombre: `${d.lote} · G2-B`,
            paradas: Array.from({ length: 20 }, (_, i) => ({
              orden: i + 1,
              envioId: `e${i}`,
              destinatario: d.nombres[i % d.nombres.length],
              direccion: `${d.calles[i % d.calles.length]} ${120 + i}, ${d.ciudad}`,
            })),
            apartados: [],
          },
          201,
        );
      }
      return json({});
    });
    const foto = async (n) => {
      const png = join(ORIGINALES, `flex-clasificar-${n}-${idioma}.png`);
      await pagina.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        '-resize',
        '1280',
        '0',
        png,
        '-o',
        join(WEB, `flex-clasificar-${n}-${idioma}.webp`),
      ]);
    };
    await pagina.goto(`http://localhost:${PUERTO}/panel/business/${E}/sort/${L}`);
    await pagina
      .getByTestId('clasificar-grupos')
      .waitFor({ timeout: 15000 })
      .catch(async (x) => {
        await pagina.screenshot({
          path: '/private/tmp/claude-501/-Users-windocellc-Divoox--claude-worktrees-loving-knuth-41c47e/48454880-7b16-4c17-9e21-c502e841f964/scratchpad/depura.png',
        });
        console.log(await pagina.locator('body').innerText());
        throw x;
      });
    await pagina.getByTestId('clasificar-grupos').scrollIntoViewIfNeeded();
    await foto(1);
    await pagina.getByTestId('clasificar-codigo').fill('EJEMPLO040');
    await pagina.getByTestId('clasificar-codigo').press('Enter');
    await pagina.getByTestId('clasificar-destino').waitFor();
    await pagina.getByTestId('clasificar-destino').scrollIntoViewIfNeeded();
    await foto(2);
    await pagina
      .locator('button:not([disabled])', {
        hasText: idioma === 'en' ? 'Close bag' : 'Cerrar bolsa',
      })
      .first()
      .click();
    await pagina.getByTestId('clasificar-ruta').waitFor();
    await pagina.getByTestId('clasificar-ruta').scrollIntoViewIfNeeded();
    await foto(3);
    await pagina.close();
  }
  await navegador.close();
  console.log('Capturas de «Clasificar» listas (es y en).');
} finally {
  vite.kill();
}
