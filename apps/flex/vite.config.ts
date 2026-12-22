import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import raiz from '../../package.json' with { type: 'json' };

/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex se arma
 * como software APARTE, con su propio paquete y su propio sitio (flex.divoox.com). Habla con la API de
 * divoox.com (VITE_DATOS_URL) y no lleva nada del superadmin ni de otros paneles: lo comprueba
 * scripts/flex/revisar-paquete.mjs después de armar.
 */
const AQUI = dirname(fileURLToPath(import.meta.url));
const PANEL = resolve(AQUI, '..', 'panel');
/** Piezas del panel general que el sitio aparte cambia por las suyas. */
export const SUSTITUTOS = new Map<string, string>([
  // La API: la del sitio aparte habla con divoox.com.
  [join(PANEL, 'src', 'panel', 'api.ts'), join(AQUI, 'src', 'api.ts')],
  // La ayuda interna «?» del equipo (llega por la campana del armazón): vacía.
  [join(PANEL, 'src', 'panel', 'AyudaAqui.tsx'), join(AQUI, 'src', 'sustitutos', 'AyudaAqui.tsx')],
]);

/** Lo que nunca puede entrar al paquete del panel de empresas: si entra, el armado se frena. */
export const PROHIBIDOS: RegExp[] = [
  /apps\/panel\/src\/panel\/Super[^/]*\.tsx?$/,
  /apps\/panel\/src\/panel\/Superadmin\.tsx$/,
  /apps\/panel\/src\/panel\/PanelApp\.tsx$/,
  /apps\/panel\/src\/panel\/AyudaAqui\.tsx$/,
  /apps\/panel\/src\/panel\/RecargasLocalesAdmin\.tsx$/,
  /apps\/panel\/src\/panel\/Admin[^/]*\.tsx$/,
  /apps\/panel\/src\/App\.tsx$/,
  /apps\/panel\/src\/sitio\/docs\//,
  /apps\/panel\/src\/agente\//,
  /apps\/servidor\//,
];
const VERSION = (process.env.VERSION || process.env.GITHUB_SHA || 'local').slice(0, 7);

/** Los únicos archivos públicos que necesita el panel de empresas (de apps/panel/public). */
export const PUBLICOS = [
  'favicon.ico',
  'icono.png',
  'apple-touch-icon.png',
  'marca/divoox-logo.svg',
  'marca/divoox-logo-blanco.svg',
  'marca/divoox-logo-correo.png',
  'marca/divoox-isotipo.svg',
  'marca/divoox-isotipo-blanco.svg',
  'marca/divoox-isotipo-oscuro.svg',
  ...readdirSync(join(PANEL, 'public', 'letras')).map((f) => `letras/${f}`),
];

/** Cambia las piezas de SUSTITUTOS y frena el armado si entra algo de PROHIBIDOS. */
function piezasDelSitioAparte(): Plugin {
  return {
    name: 'flex-piezas-aparte',
    enforce: 'pre',
    async resolveId(fuente, importador, opciones) {
      const nombre = fuente
        .split('/')
        .pop()
        ?.replace(/\.tsx?$/, '');
      if (!importador || (nombre !== 'api' && nombre !== 'AyudaAqui')) return null;
      const r = await this.resolve(fuente, importador, { ...opciones, skipSelf: true });
      return (r && SUSTITUTOS.get(r.id)) ?? null;
    },
    buildEnd() {
      const malos = [...this.getModuleIds()].filter((id) => PROHIBIDOS.some((p) => p.test(id)));
      if (malos.length)
        this.error(`El panel de empresas no puede llevar piezas del equipo: ${malos.join(', ')}`);
    },
  };
}

/** Copia solo los archivos públicos de la lista, y un robots.txt que no deja indexar nada. */
function publicosDeFlex(): Plugin {
  let salida = join(AQUI, 'dist');
  return {
    name: 'flex-publicos',
    apply: 'build',
    configResolved(c) {
      salida = resolve(AQUI, c.build.outDir);
    },
    closeBundle() {
      for (const f of PUBLICOS) {
        const destino = join(salida, f);
        mkdirSync(dirname(destino), { recursive: true });
        copyFileSync(join(PANEL, 'public', f), destino);
      }
      writeFileSync(join(salida, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
      // La pieza mínima del sitio aparte: la página del panel en sus direcciones y la seguridad.
      copyFileSync(join(AQUI, 'sitio', '_worker.js'), join(salida, '_worker.js'));
    },
  };
}

export default defineConfig(({ command }) => ({
  define: { VERSION_WEB: JSON.stringify({ version: raiz.version, commit: VERSION }) },
  plugins: [react(), piezasDelSitioAparte(), publicosDeFlex()],
  // En la computadora se sirven los públicos del panel; al armar, solo los de la lista.
  publicDir: command === 'serve' ? join(PANEL, 'public') : false,
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: Number(process.env.PUERTO_FLEX ?? 5174),
    proxy: {
      '/datos': { target: process.env.DATOS_URL ?? 'http://localhost:8787', changeOrigin: true },
    },
  },
}));
