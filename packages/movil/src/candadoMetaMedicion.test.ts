import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Candado C-META-MEDICION (30 nov 2026): los eventos de Meta en las apps de Divoox y Driver. Cada uno
 * sale DESPUÉS de que el servidor confirmó (cuenta creada, viaje aceptado, documentos recibidos), el
 * registro manda el Play Install Referrer, y el SDK nativo es SOLO de Android (ni iPhone ni
 * Restaurants lo traen).
 */
const raiz = join(__dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);

describe('C-META-MEDICION en las apps', () => {
  it('el registro manda el referrer de instalación y mide después de crear la cuenta', () => {
    const s = leer('packages/movil/src/Acceso.tsx');
    const crear = s.slice(s.indexOf('async function crearCuenta'));
    expect(crear).toContain('referrerDeInstalacion()');
    expect(crear).toContain('origen: { installReferrer }');
    expect(crear.indexOf('medirRegistro(')).toBeGreaterThan(crear.indexOf('await api.registro('));
    expect(crear).toContain('metaEventId: sesion.metaEventId');
  });

  it('el viaje pedido, el primer viaje, los documentos y el conductor activo se miden', () => {
    const pedir = leer('apps/cliente/src/viajes/PedirMoto.tsx');
    expect(pedir.indexOf('medirViajePedido(servicio)')).toBeGreaterThan(
      pedir.indexOf("('POST', '/datos/viajes'"),
    );
    expect(leer('apps/cliente/src/viajes/ConfirmarMismaRuta.tsx')).toContain('medirViajePedido(');
    expect(leer('apps/cliente/src/viajes/ViajeEnCurso.tsx')).toContain('medirPrimerViaje(');
    const papeles = leer('apps/repartidor/src/papeles/AsistentePapeles.tsx');
    expect(papeles.indexOf('medirPapelesEnviados()')).toBeGreaterThan(
      papeles.indexOf("'/datos/conductor/verificacion/enviar'"),
    );
    expect(leer('apps/repartidor/src/Inicio.tsx')).toContain('medirConductorActivo(usuario.id)');
  });

  it('Divoox y Driver registran el medidor y traen el SDK nativo enlazado; Restaurants no lo trae', () => {
    // C-META-SDK-VUELVE (1 dic 2026, Gerencia): termina la pausa C-META-PAUSA-PLAY. La campaña de
    // instalaciones de Divoox llevaba 50 clics y Meta medía 0 instalaciones porque las versiones de Play
    // salieron sin el SDK. El módulo se enlaza otra vez y el plugin pone el ID de la app y
    // AutoLogAppEvents. Las páginas web que abre la app siguen sin Meta (C-META-FUERA-DE-LA-APP).
    for (const app of ['cliente', 'repartidor']) {
      expect(leer(`apps/${app}/src/app/_layout.tsx`)).toContain('fijarMedidorMeta(');
      const pkg = JSON.parse(leer(`apps/${app}/package.json`));
      expect(pkg.dependencies).toHaveProperty('@tumbite/meta-eventos');
      expect(pkg.expo?.autolinking?.exclude ?? []).not.toContain('@tumbite/meta-eventos');
      expect(leer(`apps/${app}/app.json`)).toContain('../../plugins/meta-sdk-android');
      expect(leer('packages/movil/src/PaginaEnApp.tsx')).toContain('DivooxApp');
    }
    expect(leer('apps/restaurante/package.json')).not.toContain('meta-eventos');
    expect(leer('apps/restaurante/app.json')).not.toContain('meta-sdk-android');
    // Solo Android: sin pieza de iPhone (nada de rastreo entre apps ni cambios para Apple).
    expect(JSON.parse(leer('packages/meta-eventos/expo-module.config.json')).platforms).toEqual([
      'android',
    ]);
    expect(leer('packages/meta-eventos/android/build.gradle')).toContain('facebook-core');
    expect(leer('packages/meta-eventos/android/build.gradle')).not.toContain(
      'facebook-android-sdk',
    );
  });

  it('ningún archivo que necesitan las apps queda fuera de la compilación por los ignorados (C-EAS-SIN-IGNORADOS)', () => {
    // C-EAS-SIN-IGNORADOS (2 dic 2026): la compilación de Expo copia la carpeta de trabajo aplicando las
    // reglas de .gitignore, AUNQUE el archivo esté registrado en git. La regla «android/» de la raíz
    // sacaba packages/meta-eventos/android: Divoox 0.1.76 y Driver 0.1.87 salieron con los datos de Meta
    // en el manifiesto pero sin el SDK, y Meta medía 0 instalaciones. Todo archivo registrado que use una
    // app (paquetes, plugins, las tres apps) tiene que sobrevivir a esas reglas.
    const fuera = execFileSync(
      'git',
      [
        'ls-files',
        '--cached',
        '--ignored',
        '--exclude-standard',
        '--',
        'packages',
        'plugins',
        'apps/cliente',
        'apps/repartidor',
        'apps/restaurante',
      ],
      { cwd: raiz, encoding: 'utf8' },
    )
      .split('\n')
      .filter(Boolean);
    expect(fuera).toEqual([]);
  });

  it('el manifiesto lleva el ID de la app, el token y la medición automática', () => {
    const { conMetaEnManifiesto, APP_ID_DIVOOX } = requerir(
      join(raiz, 'plugins', 'meta-sdk-android.js'),
    ) as {
      conMetaEnManifiesto: (m: unknown, id: string, token: boolean) => any;
      APP_ID_DIVOOX: string;
    };
    expect(APP_ID_DIVOOX).toBe('4777570312472846');
    const m = conMetaEnManifiesto(
      { manifest: { application: [{ $: { 'android:name': '.MainApplication' } }] } },
      APP_ID_DIVOOX,
      true,
    );
    const datos = Object.fromEntries(
      m.manifest.application[0]['meta-data'].map((x: any) => [
        x.$['android:name'],
        x.$['android:value'],
      ]),
    );
    expect(datos).toMatchObject({
      'com.facebook.sdk.ApplicationId': '@string/facebook_app_id',
      'com.facebook.sdk.ClientToken': '@string/facebook_client_token',
      'com.facebook.sdk.AutoLogAppEventsEnabled': 'true',
      'com.facebook.sdk.AdvertiserIDCollectionEnabled': 'true',
      'com.facebook.sdk.AutoInitEnabled': 'true',
    });
    // Sin token el SDK no arranca solo.
    const sin = conMetaEnManifiesto(
      { manifest: { application: [{ $: { 'android:name': '.MainApplication' } }] } },
      APP_ID_DIVOOX,
      false,
    );
    const sinDatos = sin.manifest.application[0]['meta-data'].map((x: any) => x.$);
    expect(sinDatos).toContainEqual({
      'android:name': 'com.facebook.sdk.AutoInitEnabled',
      'android:value': 'false',
    });
  });
});
