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

  it('Divoox y Driver registran el medidor; el SDK nativo queda EN PAUSA hasta los formularios de Play; Restaurants no lo trae', () => {
    // C-META-PAUSA-PLAY (1 dic 2026, decisión de Gerencia): el SDK de Meta mete el permiso del ID de
    // publicidad y manda datos a Meta, y la «Seguridad de los datos» de Google Play todavía no lo
    // declara (auditor de tiendas, NO APTO). Para que Driver con «Mi equipo» y Divoox lleguen hoy a la
    // tienda, el módulo nativo no se enlaza y el plugin no se aplica. Vuelve en la versión siguiente,
    // cuando Google apruebe los formularios (docs/TIENDAS.md): se quita `expo.autolinking.exclude` de
    // package.json, se repone el plugin en app.json y se invierte este candado.
    for (const app of ['cliente', 'repartidor']) {
      expect(leer(`apps/${app}/src/app/_layout.tsx`)).toContain('fijarMedidorMeta(');
      const pkg = JSON.parse(leer(`apps/${app}/package.json`));
      expect(pkg.dependencies).toHaveProperty('@tumbite/meta-eventos');
      expect(pkg.expo?.autolinking?.exclude).toContain('@tumbite/meta-eventos');
      expect(leer(`apps/${app}/app.json`)).not.toContain('../../plugins/meta-sdk-android');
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
