import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import security from 'eslint-plugin-security';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      'apps/panel/scripts/**',
      'apps/cliente/scripts/**',
      '**/dist-web/**',
      '**/node_modules/**',
      // Copias de trabajo temporales de los ayudantes (otras ramas en curso).
      '.claude/**',
      '**/dist/**',
      '**/.expo/**',
      // Proyectos nativos generados por «expo prebuild» al compilar los APK (no son código nuestro).
      'apps/*/android/**',
      'apps/*/ios/**',
      '**/.dist-worker/**',
      // C-PASE-DE-UN-USO: la biblioteca que dibuja el código QR en el navegador, empaquetada (no es código nuestro).
      'progreso/qr.js',
      '**/.dist-tiempo-real/**',
      '**/.dist-reloj/**',
      'out-pruebas/**',
      'out-produccion/**',
      'out-deploy/**',
      '**/.wrangler/**',
      '**/coverage/**',
      'out-deploy/**',
      '.recorrido/**',
      'playwright-report/**',
      'test-results/**',
      '**/*.config.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  security.configs.recommended,
  {
    // Scripts de la casa en Node (preparar el recorrido, Stripe simulado).
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // El generador de la identidad lee los vectores de identidad-divoox/ y escribe las piezas en
    // las carpetas de cada app: sus rutas se arman desde la raíz del repositorio, no del usuario.
    // Lo mismo para los de Google Play: leen la llave privada, el .aab y las fichas.
    files: [
      'scripts/marca/generar-identidad.mjs',
      'scripts/marca/fichas-tiendas.mjs',
      'scripts/marca/graficos-google-play.mjs',
      // Lee la llave del navegador de ~/.config y escribe las paletas en identidad-divoox/.
      'scripts/marca/opciones-mapa.mjs',
      'scripts/tiendas/*.mjs',
      // Los robots de aceptación escriben su parte en registros/aceptacion/<fecha> y ~/Gerencia/partes,
      // y leen sus preguntas y recorridos del repositorio: rutas armadas desde la raíz, no del usuario.
      'scripts/aceptacion/*.mjs',
      // C-CAMILA-AUDITOR: escribe el detalle en el archivo de fuera del repositorio que le dan por parámetro.
      'scripts/camila/auditor-en-seco.mjs',
      // C-CANDADO-VISUAL-PRIVADO: cifra y descifra las referencias de e2e/visual (rutas desde la raíz).
      'scripts/candado-visual/*.mjs',
      // C-GANCHOS-CENTRALES y C-CANDADOS-UN-ARCHIVO: las herramientas DevEx leen y escriben dentro del
      // repositorio, de la carpeta común de git y de sus copias (rutas armadas por git, no del usuario).
      'scripts/devex/*.mjs',
      // C-DOMINIO-DIVISIONES: el armado del panel de empresas copia sus públicos y el revisor lee su
      // paquete (rutas armadas desde la carpeta de la app, no del usuario).
      'scripts/flex/revisar-paquete*.mjs',
      'apps/flex/vite.config.ts',
    ],
    rules: { 'security/detect-non-literal-fs-filename': 'off' },
  },
  {
    // Complementos de configuración de Expo: Node con módulos clásicos (los lee «expo prebuild»).
    files: ['plugins/**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // C-PAQUETE-SIN-PIEZAS-AJENAS: la poda y las importaciones directas corren al compilar las apps;
    // leen el código del propio repositorio (rutas armadas desde su raíz, no del usuario).
    files: ['plugins/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-object-injection': 'off',
    },
  },
  {
    // C-RASTREO-NO-SE-APAGA: el parche propio de expo-location (postinstall y plugin de Driver) y el
    // plugin que escribe los archivos Kotlin: rutas armadas desde la raíz del repositorio.
    // C-RED-NO-SE-CUELGA: el plugin que escribe el cliente de red de Android (Kotlin), igual.
    files: [
      'scripts/parches/*.cjs',
      'plugins/rastreo-fondo-android.js',
      'plugins/red-no-se-cuelga-android.js',
      // C-AVISO-CON-GRUPO: el plugin que aplica el parche de expo-notifications.
      'plugins/avisos-con-grupo-android.js',
    ],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'security/detect-non-literal-fs-filename': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-console': ['warn', { allow: ['error', 'warn'] }],
    },
  },
  {
    // El revisor de paquetes recorre la carpeta del paquete que arma CI (out-pruebas, out-produccion):
    // leer rutas variables es su trabajo. Solo esta regla y solo este archivo (C-ENTORNOS-SEPARADOS).
    // sin-arroba.mjs hace lo mismo con la carpeta de cada app exportada (C-RUTAS-SIN-ARROBA), y
    // sin-indexar.mjs con el paquete de pruebas (C-PRUEBAS-SIN-INDEXAR), y paginas-por-servidor.mjs
    // mueve las páginas del paquete a _paginas/ (C-TUMBITE-REDIRIGE).
    files: [
      'scripts/verificar-paquete.mjs',
      'scripts/sin-arroba.mjs',
      'scripts/sin-indexar.mjs',
      'scripts/paginas-por-servidor.mjs',
    ],
    rules: { 'security/detect-non-literal-fs-filename': 'off' },
  },
  {
    // Código de pruebas: no viaja a producción. Se permite leer archivos y usar tipos sueltos en respuestas.
    files: ['**/*.test.{ts,tsx}', '**/pruebas/**', 'e2e/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-object-injection': 'off',
    },
  },
  prettier,
);
