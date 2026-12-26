// Capturas REALES del generador de cupones de comida (C-CUPON-COMIDA, 25 dic 2026) para la ayuda
// interna «?» del equipo. Abre el panel compilado (apps/panel/dist) con «vite preview» y responde
// las peticiones /datos con datos neutros: la pantalla es la de verdad, con datos de ejemplo. No
// toca ninguna base. En español la ciudad es El Vigía; en inglés, Novi (C-CAPTURAS-POR-IDIOMA).
// Salida: carpeta privada de la ayuda interna, cupon-comida-<generar|lista>-<es|en>.
// Uso: npm run build -w @tumbite/panel && node scripts/docs/capturas-cupon-comida.mjs
import fs from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta privada fija (ayudaPrivada.mjs)
fs.mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
const PUERTO = 4327;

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

const lugar = (idioma) =>
  idioma === 'en'
    ? { restaurante: 'Main Street Hot Dogs', ciudad: 'Novi', nota: 'Food test' }
    : { restaurante: 'Perros El Parque', ciudad: 'El Vigía', nota: 'Prueba de comida' };
// Códigos imposibles (letras que el generador real no usa juntas): nunca coinciden con uno de verdad.
const cupon = (codigo, estado, l) => ({
  codigo,
  lote: 'lote-ejemplo',
  restaurante: l.restaurante,
  valor: 200,
  moneda: 'USD',
  nota: l.nota,
  venceEn: '2027-01-15T23:59:00Z',
  estado,
});
const DATOS = (idioma) => {
  const l = lugar(idioma);
  return {
    topes: { valorMaximo: 2000, porLote: 100 },
    restaurantes: [{ id: 'r-ejemplo', nombre: l.restaurante, ciudad: l.ciudad, moneda: 'USD' }],
    cupones: [
      cupon('CEJEMPLO1', 'libre', l),
      cupon('CEJEMPLO2', 'libre', l),
      cupon('CEJEMPLO3', 'apartado', l),
      cupon('CEJEMPLO4', 'usado', l),
      cupon('CEJEMPLO5', 'anulado', l),
    ],
  };
};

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
      if (u === '/datos/admin/cupones-comida') return json(DATOS(idioma));
      // Lo mínimo para que el resto de «Regalos Divoox» se dibuje vacío alrededor del generador.
      if (u === '/datos/admin/regalos-divoox')
        return json({
          cupones: [],
          conductores: [],
          alertas: [],
          zonas: [],
          servicios: ['moto', 'envios', 'comida'],
          topes: { valorMaximo: 2000, presupuestoMaximo: 50000, presupuestoGlobalMaximo: 100000 },
        });
      return json({});
    });
    await pagina.goto(`http://localhost:${PUERTO}/panel/gift-codes`);
    const seccion = pagina.locator('[data-testid="cupones-comida"]');
    await seccion.waitFor();
    await pagina.addStyleTag({ content: 'header.cabecera{display:none!important}' });
    await pagina.waitForTimeout(400);
    const tomar = async (nombre, objetivo) => {
      const png = join(ORIGINALES_PRIVADAS, `cupon-comida-${nombre}-${idioma}.png`);
      await objetivo.screenshot({ path: png });
      const webp = join(CAPTURAS_PRIVADAS, `cupon-comida-${nombre}-${idioma}.webp`);
      execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '900', '0', png, '-o', webp]);
      console.log('listo', webp);
    };
    // El formulario lleno, como queda antes de tocar el botón.
    const forma = pagina.locator('[data-testid="cupones-comida-crear"]');
    await forma.locator('select').first().selectOption('r-ejemplo');
    const casillas = forma.locator('input');
    await casillas.nth(0).fill('2');
    await casillas.nth(2).fill('2027-01-15');
    await casillas.nth(3).fill(lugar(idioma).nota);
    await tomar('generar', forma);
    await tomar('lista', seccion.locator('table').first());
    await pagina.close();
  }
} finally {
  await navegador.close();
  vista.kill();
}
