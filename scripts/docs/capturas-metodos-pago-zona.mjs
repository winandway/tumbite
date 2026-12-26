// Capturas REALES del interruptor de formas de pago por ciudad (C-METODOS-PAGO-POR-ZONA, 26 dic 2026)
// para la ayuda interna «?» del equipo. Abre el panel compilado (apps/panel/dist) con «vite preview»
// y responde las peticiones /datos con datos neutros: la pantalla es la de verdad, con datos de
// ejemplo. No toca ninguna base. En español la ciudad es Caracas; en inglés, Detroit
// (C-CAPTURAS-POR-IDIOMA). Salida: carpeta privada de la ayuda interna, metodos-pago-zona-<es|en>.
// Uso: npm run build -w @tumbite/panel && node scripts/docs/capturas-metodos-pago-zona.mjs
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta privada fija (ayudaPrivada.mjs)
fs.mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
const PUERTO = 4328;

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

// Todos los permisos del equipo, leídos del catálogo de rutas: el menú se arma como para el dueño.
const PERMISOS = [
  ...new Set(
    fs
      .readFileSync(join(RAIZ, 'packages', 'compartido', 'src', 'rutasAdmin.ts'), 'utf8')
      .match(/'[a-z-]+\.[a-z-]+'/g)
      .map((x) => x.slice(1, -1)),
  ),
];

const zona = (idioma) =>
  idioma === 'en'
    ? { id: 'ZONA-EJEMPLO', nombre: 'Detroit', pais: 'US', lat: 42.33, lng: -83.05 }
    : { id: 'ZONA-EJEMPLO', nombre: 'Caracas', pais: 'VE', lat: 10.49, lng: -66.88 };
const metodos = (idioma) =>
  idioma === 'en'
    ? [
        { metodo: 'efectivo', activo: true },
        { metodo: 'tarjeta', activo: false },
      ]
    : [
        { metodo: 'efectivo', activo: true },
        { metodo: 'pago_movil', activo: false },
      ];

const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    const pagina = await navegador.newPage({
      viewport: { width: 1180, height: 1400 },
      deviceScaleFactor: 2,
    });
    await pagina.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    await pagina.route('**/datos/**', (ruta) => {
      const u = new URL(ruta.request().url()).pathname;
      const json = (d) =>
        ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
      if (u === '/datos/cuentas/yo')
        return json({
          usuario: {
            id: 'yo',
            nombre: 'Soporte Finanzas',
            correo: 'finanzas@ejemplo.com',
            rol: 'admin',
          },
        });
      if (u === '/datos/admin/ruta') return json({ ruta: null });
      if (u === '/datos/admin/equipo/yo')
        return json({
          id: 'yo',
          permisos: PERMISOS,
          fuentes: {},
          alcance: { tipo: 'todo' },
          dueno: true,
          origen: 'ejemplo',
          segundoFactor: { activo: true, vigente: true },
        });
      if (u === '/datos/admin/zonas')
        return json({
          zonas: [
            {
              ...zona(idioma),
              radioKm: 15,
              activa: true,
              restaurantes: 0,
              repartidores: 0,
              enEspera: 0,
              fotoPuertaObligatoria: false,
            },
          ],
        });
      if (u.endsWith('/metodos-pago'))
        return json({ zonaId: 'ZONA-EJEMPLO', pais: zona(idioma).pais, metodos: metodos(idioma) });
      return json({});
    });
    await pagina.goto(`http://localhost:${PUERTO}/panel/zones`);
    const pieza = pagina.locator('[data-testid="metodos-pago-ZONA-EJEMPLO"]');
    await pieza.waitFor();
    await pieza.locator('[role="switch"]').first().waitFor();
    await pagina.waitForTimeout(400);
    const png = join(ORIGINALES_PRIVADAS, `metodos-pago-zona-${idioma}.png`);
    await pieza.screenshot({ path: png });
    const webp = join(CAPTURAS_PRIVADAS, `metodos-pago-zona-${idioma}.webp`);
    execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '900', '0', png, '-o', webp]);
    console.log('listo', webp);
    await pagina.close();
  }
} finally {
  await navegador.close();
  vista.kill();
}
