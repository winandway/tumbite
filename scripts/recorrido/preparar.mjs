// Arma Tumbite como en producción en .recorrido/: el panel en «/», la app del cliente en «/app»,
// la del repartidor en «/driver» y el servidor en «/datos», todo en una sola dirección local.
// La base de datos sale nueva en cada corrida (solo el esquema y la zona de Miami).
// Uso: node scripts/recorrido/preparar.mjs   (SIN_COMPILAR=1 reusa lo ya compilado)
// El simulador de compras (simulador/) arma su propio servidor con CARPETA_RECORRIDO=.simulador y
// SOLO_SERVIDOR=1: solo el servidor y la base, sin compilar ni copiar las apps (habla por la API).
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..', '..');
const carpeta = process.env.CARPETA_RECORRIDO ?? '.recorrido';
// Solo una carpeta oculta de la raíz con letras y guiones (.recorrido o .simulador): desde aquí las
// rutas de archivos se arman con ella.
if (!/^\.[a-z-]+$/.test(carpeta)) throw new Error(`recorrido: carpeta no válida: ${carpeta}`);
/* eslint-disable security/detect-non-literal-fs-filename */
const soloServidor = process.env.SOLO_SERVIDOR === '1';
const dir = join(raiz, carpeta);
const puerto = process.env.PUERTO_RECORRIDO ?? '8790';
const url = `http://localhost:${puerto}`;
const correr = (cmd, env = {}) =>
  execSync(cmd, { cwd: raiz, stdio: 'inherit', env: { ...process.env, ...env } });

if (!process.env.SIN_COMPILAR && !soloServidor) {
  // C-VISUAL-DATOS-FIJOS (9 dic 2026): la web del recorrido y del candado visual se compila con los
  // países y precios FIJOS del repositorio, nunca con los de producción. Si no, cada ciudad que abre
  // o cambia de precios en producción (Maracay, 9 dic) cambia /docs y deja main sin publicar.
  correr('npm run build -w @tumbite/panel', { DIVOOX_ESTADO_SIN_RED: '1' });
  correr('npm run build:app-web', { URL_API: url });
  correr('npm run build:repartidor-web', { URL_API: url });
  // La app del restaurante se prueba en cada recorrido (acepta, marca listo y ve la recogida).
  correr('npm run build:restaurante-web', { URL_API: url });
}
for (const d of soloServidor
  ? []
  : ['apps/panel/dist', 'apps/cliente/dist-web', 'apps/repartidor/dist-web']) {
  // Rutas fijas de este mismo repositorio.
  if (!existsSync(join(raiz, d))) throw new Error(`recorrido: falta ${d}; compila primero`);
}

rmSync(dir, { recursive: true, force: true });
const sitio = join(dir, 'sitio');
mkdirSync(sitio, { recursive: true });
if (soloServidor)
  writeFileSync(join(sitio, 'index.html'), '<!doctype html><title>Simulador</title>\n');
else {
  cpSync(join(raiz, 'apps/panel/dist'), sitio, { recursive: true });
  cpSync(join(raiz, 'apps/cliente/dist-web'), join(sitio, 'app'), { recursive: true });
  cpSync(join(raiz, 'apps/repartidor/dist-web'), join(sitio, 'driver'), { recursive: true });
  if (existsSync(join(raiz, 'apps/restaurante/dist-web')))
    cpSync(join(raiz, 'apps/restaurante/dist-web'), join(sitio, 'restaurant'), { recursive: true });
}

writeFileSync(
  join(dir, 'wrangler.jsonc'),
  JSON.stringify(
    {
      name: 'tumbite-recorrido',
      main: '../apps/servidor/src/index.ts',
      compatibility_date: '2026-09-01',
      compatibility_flags: ['nodejs_compat'],
      assets: {
        directory: './sitio',
        binding: 'ASSETS',
        run_worker_first: ['/datos/*', '/media/*'],
      },
      d1_databases: [{ binding: 'DB', database_name: 'tumbite-local', database_id: 'local' }],
      r2_buckets: [{ binding: 'BUCKET', bucket_name: 'tumbite-local' }],
    },
    null,
    2,
  ),
);

// Valores de prueba hechos en el momento: no existen en ningún otro lado.
const relojSecreto = randomBytes(24).toString('hex');
const datos = {
  url,
  // El simulador usa las rutas de diagnóstico del servidor local (secreto de esta corrida, solo aquí).
  relojSecreto,
  correoEquipo: 'equipo@recorrido.test',
  semilla: randomBytes(24).toString('hex'),
  secretoAviso: `whsec_${randomBytes(18).toString('hex')}`,
  clave: `Recorrido-${randomBytes(6).toString('hex')}`,
};
writeFileSync(
  join(dir, '.dev.vars'),
  [
    'STRIPE_SECRET_KEY=sk_test_recorrido',
    'STRIPE_PUBLISHABLE_KEY=pk_test_recorrido',
    `STRIPE_WEBHOOK_SECRET=${datos.secretoAviso}`,
    `STRIPE_API_URL=http://localhost:${process.env.PUERTO_STRIPE ?? 12111}`,
    `ADMIN_CORREOS=${datos.correoEquipo}`,
    `ADMIN_SEMILLA=${datos.semilla}`,
    `SITIO_URL=${url}`,
    'TWILIO_ACCOUNT_SID=ACrecorrido000000000000000000000',
    'TWILIO_AUTH_TOKEN=token-recorrido-de-prueba-largo',
    'TWILIO_FROM=+13055550000',
    `TWILIO_API_URL=http://localhost:${process.env.PUERTO_TWILIO ?? 12112}`,
    'CHECKR_API_KEY=checkr-recorrido-de-prueba-larga',
    `CHECKR_API_URL=http://localhost:${process.env.PUERTO_TWILIO ?? 12112}`,
    'SELFIE_CONTROL_SIEMPRE=1',
    // Tiendas: encendidas en el servidor local para probar la compra con el Stripe simulado.
    'TIENDAS_LOCAL=1',
    // SIG-8 (C-SERVICIOS-RECORRIDO-LOCAL): el servidor local declara los servicios en prueba como el
    // sitio de pruebas; si no, cada arranque nuevo apagaba Carro en medio de su prueba.
    'SERVICIOS_PRUEBA_LOCAL=1',
    // El recorrido corre a cualquier hora: no lo frena la hora legal del alcohol (C-ALCOHOL-HORARIO).
    // C-FLOTA-PROPIA: encendida en el servidor local, como en el sitio de pruebas.
    'FLOTA_PROPIA=1',
    'ALCOHOL_SIN_HORARIO=1',
    // Flex · Fase 5: con el secreto del reloj, el enlace «confirma dónde recibes» es estable.
    `RELOJ_SECRETO=${relojSecreto}`,
  ].join('\n') + '\n',
);
writeFileSync(join(dir, 'datos.json'), JSON.stringify(datos, null, 2));

correr(
  `npx wrangler d1 execute tumbite-local --local --persist-to ${carpeta}/estado -c ${carpeta}/wrangler.jsonc --file schema.sql`,
);
console.log(`recorrido: listo en ${url}`);
