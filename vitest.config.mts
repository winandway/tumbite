import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

/** C-COMPUERTA-EN-FILA: la mitad de los núcleos, con un tope de 4 procesos en la Mac. */
export const trabajadoresLocales = (nucleos = availableParallelism()) =>
  Math.min(4, Math.max(1, Math.floor(nucleos / 2)));

export default defineConfig({
  test: {
    // C-VERIFY-EN-FILA / C-COMPUERTA-EN-FILA: en la compuerta local (commit, pre-push, verify a mano),
    // la mitad de los núcleos y como mucho 4 procesos (la Mac la comparten varias sesiones); en la nube, todos.
    ...(process.env.DIVOOX_VERIFY_LOCAL ? { maxWorkers: trabajadoresLocales() } : {}),
    projects: [
      {
        test: {
          name: 'compartido',
          include: ['packages/compartido/src/**/*.test.{ts,tsx}'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'servidor',
          include: ['apps/servidor/src/**/*.test.ts'],
          environment: 'node',
          // C-CORREO-ERRATA: ninguna prueba pregunta al DNS de verdad.
          setupFiles: ['./apps/servidor/src/pruebas/prepararPruebas.ts'],
          // C-PRUEBAS-TIEMPO-NUBE: arman bases enteras en memoria; en una máquina lenta de la nube
          // pasaron de los 5 s por defecto y dejaron main sin publicar.
          testTimeout: 20_000,
        },
      },
      {
        test: {
          name: 'tiempo-real',
          include: ['apps/tiempo-real/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'verificador',
          include: ['apps/verificador/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          // El núcleo universal del simulador de compras y entregas (sin servidor ni red).
          name: 'simulador',
          include: ['simulador/nucleo/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          // C-APPS-DISENO: tokens y candados de las apps del celular (sin React Native).
          name: 'movil',
          include: ['packages/movil/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          // Fase cero (16 nov 2026): la lógica pura de las tres apps (archivos .ts sin React Native).
          name: 'apps',
          include: ['apps/{cliente,repartidor,restaurante}/src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'panel',
          // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex (apps/flex) usa las mismas piezas.
          include: [
            'apps/panel/src/**/*.test.{ts,tsx}',
            'apps/flex/src/**/*.test.{ts,tsx}',
            'apps/flex/sitio/**/*.test.ts',
          ],
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ts'],
          // C-PRUEBAS-TIEMPO-NUBE (12 dic 2026): el mismo tope que el servidor. Las pantallas con muchas
          // casillas (el tabulador, la ficha) pasaron de los 5 s por defecto en máquinas lentas de la
          // nube y pasaban al repetir. El tope de tiempo no es una exigencia de calidad: lo que la
          // prueba comprueba no cambia.
          testTimeout: 20_000,
        },
      },
      {
        test: {
          // C-LAMINA-PLAY-COLOR-APP: los guiones de marca que arman las piezas de las tiendas.
          name: 'marca',
          include: [
            'scripts/marca/**/*.test.mjs',
            'scripts/verify/**/*.test.mjs',
            // C-MANIFIESTO-ESTABLE: el manifiesto de la versión estable.
            'scripts/estable/**/*.test.mjs',
            // C-ALARMA-ESCRITURAS: la alarma diaria de escrituras de la base.
            'scripts/vigilancia/**/*.test.mjs',
            'scripts/tiendas/**/*.test.mjs',
            // C-GANCHOS-CENTRALES y C-CANDADOS-UN-ARCHIVO: las herramientas de la sesión DevEx.
            'scripts/devex/**/*.test.mjs',
            // C-DOMINIO-DIVISIONES: el revisor del paquete del panel de empresas.
            'scripts/flex/**/*.test.mjs',
            // Camiones en el sitio de pruebas: a quién NO se le puede avisar.
            'scripts/staging/**/*.test.mjs',
          ],
          environment: 'node',
        },
      },
      {
        test: {
          // C-CANDADO-VISUAL: la regla del motivo cuando cambia una captura de referencia.
          name: 'candado-visual',
          include: ['scripts/candado-visual/**/*.test.mjs'],
          environment: 'node',
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: [
        'packages/compartido/src/**',
        'apps/servidor/src/**',
        'apps/panel/src/**',
        'apps/flex/src/**',
        'apps/flex/sitio/**',
        'apps/tiempo-real/src/**',
        'apps/verificador/src/**',
      ],
      exclude: [
        '**/*.test.*',
        '**/index.ts',
        'apps/panel/src/main.tsx',
        'apps/flex/src/main.tsx',
        'apps/tiempo-real/src/pruebas.ts',
      ],
      // Umbral global de la casa. Lo que toca dinero se exige al 90 %.
      thresholds: {
        lines: 60,
        functions: 60,
        branches: 60,
        statements: 60,
        'packages/compartido/src/dinero.ts': {
          lines: 90,
          functions: 90,
          branches: 90,
          statements: 90,
        },
        // C-COBERTURA-DINERO (COB-7, 2 nov 2026): archivos de dinero del servidor que se subieron
        // al 90 % de líneas; ninguno puede volver a bajar de ahí.
        ...Object.fromEntries(
          [
            'finanzas/reloj.ts',
            'finanzas/rutasEmpresa.ts',
            'finanzas/rutasAdmin.ts',
            'finanzas/billetera.ts',
            'finanzas/cobrosRuta.ts',
            'finanzas/conductor.ts',
            'plus.ts',
            'tarjetasRegalo.ts',
            'viajesCobro.ts',
            'internacional/recargas.ts',
            'sms.ts',
            // C-PROMO-RESTAURANTE (BRE-5): la promoción que paga el restaurante.
            'promociones.ts',
            'rutas/promociones.ts',
            // C-DESCUENTOS-RECALCULO (BRE-5c): cupón, Plus y regalo en los recálculos del pedido.
            'descuentosPedido.ts',
            // C-CONTROL-DUAL (SIG-4): el dinero hecho a mano con segunda firma.
            'finanzas/controlDual.ts',
            // SIG-4x: la tabla de la segunda firma rehecha con los tipos nuevos.
            'esquemaDinero.ts',
            // C-DINERO-30-DIAS (NXT-1): el canario de dinero y las excepciones de la conciliación.
            'conciliacion.ts',
            'rutas/excepcionesConciliacion.ts',
            // C-FOTOS-SIN-METADATOS (SIG-6): datos personales de las fotos.
            'fotoLimpia.ts',
            // C-ENVIO-UNA-VEZ (BRE-R3): crear el pedido y validar cupones (el envío una sola vez).
            'rutas/pedidos.ts',
            'rutas/cupones.ts',
            // C-TIENDAS-PESO-REAL (SIG-3): el peso real de los pesables.
            'rutas/tiendasPeso.ts',
            // C-CIUDAD-JUEGO (SIM-7): efectivo de juego, saldo prepago de los robots y sus sesiones.
            'ciudadJuego.ts',
          ].map((f) => [`apps/servidor/src/${f}`, { lines: 90 }]),
        ),
        // C-PROMO-RESTAURANTE (BRE-5): el reparto del pedido y la promoción, al 90 % de líneas.
        'packages/compartido/src/bolsillos.ts': { lines: 90 },
        'packages/compartido/src/promociones.ts': { lines: 90 },
        'packages/compartido/src/pesables.ts': { lines: 90, branches: 90, functions: 90 },
      },
      // C-VERIFY-PARALELO (9 dic 2026): en la nube las pruebas corren en tandas («--shard»), cada una con
      // DIVOOX_TANDA. Una tanda sola cubre una parte del código: ahí no se miden los umbrales ni se arma
      // el informe; la tanda guarda su cobertura cruda y el trabajo «cobertura» las junta
      // («--merge-reports --coverage», SIN DIVOOX_TANDA) y exige TODOS los umbrales de arriba sobre el total.
      ...(process.env.DIVOOX_TANDA ? { reporter: [], thresholds: undefined } : {}),
    },
  },
});
