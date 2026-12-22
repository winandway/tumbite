import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { tocaVaciarFilaDesdeFondo } from '@tumbite/compartido';

/**
 * C-RED-NO-SE-CUELGA (22 dic 2026) — todos los países · Driver, Divoox y Merchant en Android.
 * Ficha: docs/investigaciones-rea/2026-12-22-terminar-tarde-red-colgada.md.
 *
 * La carrera de prueba de Richard en Novi (viaje f03b1824, Driver 0.1.160): inició en su casa con el
 * wifi y, al salir, ni la ubicación ni «terminar» llegaron al servidor hasta volver al mismo wifi,
 * 41 minutos después. React Native arma en Android su cliente de red SIN tiempos límite y sin latido:
 * la conexión que quedó amarrada al wifi muerto sigue en la reserva y toda petición nueva se cuelga
 * en ella. Con la app detrás, además, los relojes de JavaScript se detienen: la fila de pasos sin señal
 * solo salía al volver a abrir la app.
 *
 * Este candado falla si alguien quita:
 *  - el plugin que pone tiempo límite y latido al cliente de red, en las tres apps;
 *  - que suelte las conexiones viejas cuando el teléfono cambia de red (wifi ↔ datos);
 *  - que la fila de pasos guardados salga desde la tarea de ubicación de fondo, y al volver la app.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);
const ruta = '../../plugins/red-no-se-cuelga-android';

describe('C-RED-NO-SE-CUELGA: el cliente de red de Android', () => {
  it('las tres apps llevan el plugin', () => {
    for (const app of ['repartidor', 'cliente', 'restaurante']) {
      const json = JSON.parse(leer(`apps/${app}/app.json`)) as {
        expo: { plugins: (string | [string, unknown])[] };
      };
      const nombres = json.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
      expect(nombres, app).toContain(ruta);
    }
  });

  const plugin = requerir(join(raiz, 'plugins/red-no-se-cuelga-android.js')) as {
    fuenteKotlin: (paquete: string) => string;
    conInstalarAlArrancar: (fuente: string, paquete: string) => string;
    PING_S: number;
    CONECTAR_S: number;
    LEER_S: number;
    ESCRIBIR_S: number;
  };

  it('nunca sin tiempo límite: latido, conectar, leer y escribir con su tope', () => {
    expect(plugin.PING_S).toBeGreaterThan(0);
    expect(plugin.PING_S).toBeLessThanOrEqual(15);
    expect(plugin.CONECTAR_S).toBeGreaterThan(0);
    expect(plugin.LEER_S).toBeGreaterThan(0);
    expect(plugin.ESCRIBIR_S).toBeGreaterThan(0);
    const kt = plugin.fuenteKotlin('com.windoce.tumbite.driver');
    expect(kt).toMatch(/^package com\.windoce\.tumbite\.driver\.red/m);
    expect(kt).toMatch(/setOkHttpClientFactory/);
    expect(kt).toMatch(/createClientBuilder\(app\)/);
    expect(kt).toMatch(/\.pingInterval\(PING_S, TimeUnit\.SECONDS\)/);
    expect(kt).toMatch(/\.connectTimeout\(CONECTAR_S, TimeUnit\.SECONDS\)/);
    expect(kt).toMatch(/\.readTimeout\(LEER_S, TimeUnit\.SECONDS\)/);
    expect(kt).toMatch(/\.writeTimeout\(ESCRIBIR_S, TimeUnit\.SECONDS\)/);
    expect(kt).not.toMatch(/Timeout\(0/);
  });

  it('al cambiar de red suelta las conexiones viejas', () => {
    const kt = plugin.fuenteKotlin('com.windoce.tumbite.driver');
    expect(kt).toMatch(/registerDefaultNetworkCallback/);
    expect(kt).toMatch(/override fun onAvailable/);
    expect(kt).toMatch(/override fun onLost/);
    expect(kt).toMatch(/connectionPool\.evictAll\(\)/);
  });

  it('se instala al arrancar, antes de que JavaScript pida nada, y una sola vez', () => {
    const fuente = [
      'class MainApplication : Application(), ReactApplication {',
      '  override fun onCreate() {',
      '    super.onCreate()',
      '    loadReactNative(this)',
      '  }',
      '}',
    ].join('\n');
    const una = plugin.conInstalarAlArrancar(fuente, 'com.windoce.tumbite.driver');
    expect(una).toMatch(
      /super\.onCreate\(\)\n\s+\/\/ C-RED-NO-SE-CUELGA\n\s+com\.windoce\.tumbite\.driver\.red\.RedNoSeCuelga\.instalar\(this\)\n\s+loadReactNative/,
    );
    expect(plugin.conInstalarAlArrancar(una, 'com.windoce.tumbite.driver')).toBe(una);
    expect(() => plugin.conInstalarAlArrancar('class X {}', 'a.b')).toThrow(/super\.onCreate/);
  });
});

describe('C-RED-NO-SE-CUELGA: la fila de pasos sale aunque la app esté detrás', () => {
  it('desde la tarea de ubicación de fondo, como mucho cada 15 segundos', () => {
    expect(tocaVaciarFilaDesdeFondo(null, 1_000)).toBe(true);
    expect(tocaVaciarFilaDesdeFondo(1_000, 10_000)).toBe(false);
    expect(tocaVaciarFilaDesdeFondo(1_000, 16_000)).toBe(true);
    const src = leer('apps/repartidor/src/ubicacionFondo.ts');
    expect(src).toMatch(/vaciarFilaDesdeFondo\(/);
    expect(src).toMatch(/tocaVaciarFilaDesdeFondo\(/);
  });

  it('al volver la app al frente, en el momento (no al siguiente latido de 7 s)', () => {
    const src = leer('apps/repartidor/src/viajes/pasosSinSenal.ts');
    expect(src).toMatch(/AppState\.addEventListener\('change'/);
    expect(src).toMatch(/e === 'active'[\s\S]{0,80}sincronizar\(\)/);
    // Con la app detrás, ningún paso con foto se manda: la foto sale con la app delante.
    expect(src).toMatch(/export async function vaciarFilaDesdeFondo/);
  });
});
