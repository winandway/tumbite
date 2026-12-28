import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-PAQUETE-A-SU-SERVIDOR (26 dic 2026, Gerencia) — todos los países. Un paquete de esta Mac salió con
 * la dirección del servidor de otro, porque las compilaciones compartían la memoria temporal de Metro.
 * Aquí se corre compilar.mjs DE VERDAD con un «npx» falso que entrega un paquete ya armado.
 */
const AQUI = dirname(fileURLToPath(import.meta.url));
const REPO = join(AQUI, '..', '..');
const APPS = ['cliente', 'repartidor', 'restaurante'];
// Así viaja en los paquetes reales: los textos pegados, el localhost de React Native y el nombre
// suelto del sitio de pruebas.
const COMUN =
  'righttps://divoox.com/privacyHeighttp://localhost:8081/datos/cuentas(HTTPS and localhost)Listaging.tumbite.comIN IP4 127.0.0.1';
const TIENDA = COMUN;
const PRUEBAS = `${COMUN}righttps://staging.tumbite.com.android`;

/** Un paquete falso con el código que se le pase y lo que las demás comprobaciones exigen. */
function paquete(carpeta, nombre, codigo, { sinSonido, sinCamiones } = {}) {
  const d = mkdtempSync(join(carpeta, 'arma-'));
  const poner = (ruta, texto) => {
    mkdirSync(dirname(join(d, ruta)), { recursive: true });
    writeFileSync(join(d, ruta), texto);
  };
  if (nombre.endsWith('.ipa') || nombre.endsWith('.tar.gz'))
    poner('Payload/Divoox.app/main.jsbundle', codigo);
  else {
    const base = nombre.endsWith('.aab') ? 'base/' : '';
    poner(`${base}assets/index.android.bundle`, codigo);
    poner(`${base}${base ? 'manifest/' : ''}AndroidManifest.xml`, 'AIzaEjemplo');
    poner(
      `${base}assets/app.config`,
      JSON.stringify({ extra: sinCamiones ? { camiones: false } : {} }),
    );
    poner('classes.dex', 'Lcom/facebook/appevents/AppEventsLogger;');
    // C-SONIDOS-EN-EL-PAQUETE: con otro nombre, como los deja Android en el APK.
    for (const app of APPS)
      for (const wav of readdirSync(join(REPO, 'apps', app, 'assets/sonidos')))
        if (wav !== sinSonido)
          poner(
            `${base}res/raw/x_${app}_${wav}`,
            readFileSync(join(REPO, 'apps', app, 'assets/sonidos', wav)),
          );
  }
  const salida = join(carpeta, nombre);
  if (nombre.endsWith('.tar.gz')) execFileSync('tar', ['-czf', salida, '-C', d, '.']);
  else execFileSync('zip', ['-q', '-r', salida, '.'], { cwd: d });
  return salida;
}

/** Corre compilar.mjs entero; el «npx» falso anota su TMPDIR y entrega el paquete dado. */
function compilar(app, perfil, codigo, { cambiarPerfil, sinSonido, sinCamiones, entorno } = {}) {
  const t = mkdtempSync(join(tmpdir(), 'compilar-'));
  const tipo = perfil === 'production' ? 'aab' : 'apk';
  const listo = paquete(t, `falso.${tipo}`, codigo, { sinSonido, sinCamiones });
  mkdirSync(join(t, 'apps', app), { recursive: true });
  const eas = JSON.parse(readFileSync(join(REPO, 'apps', app, 'eas.json'), 'utf8'));
  if (cambiarPerfil)
    new Map(Object.entries(eas.build)).get(perfil).env.EXPO_PUBLIC_API_URL = cambiarPerfil;
  writeFileSync(join(t, 'apps', app, 'eas.json'), JSON.stringify(eas));
  copyFileSync(join(REPO, 'apps', app, 'app.json'), join(t, 'apps', app, 'app.json'));
  cpSync(join(REPO, 'apps', app, 'assets/sonidos'), join(t, 'apps', app, 'assets/sonidos'), {
    recursive: true,
  });
  mkdirSync(join(t, 'conf'));
  writeFileSync(join(t, 'conf', 'google-services.json'), '{}');
  writeFileSync(join(t, 'conf', 'google-maps-android-key'), `AIza${'EJEMPLO'.repeat(5)}`);
  writeFileSync(join(t, 'conf', 'expo-token'), 'ejemplo');
  mkdirSync(join(t, 'bin'));
  writeFileSync(
    join(t, 'bin', 'npx'),
    `#!/bin/sh
case "$*" in *build:version:get*) echo '{"versionCode":"1"}'; exit 0;; esac
echo "$TMPDIR" >> "${t}/temporales"
echo "$DIVOOX_CAMIONES" >> "${t}/camiones"
ls -A "$TMPDIR" >> "${t}/sobras"
echo x > "$TMPDIR/metro-cache"
while [ $# -gt 1 ]; do [ "$1" = --output ] && cp "${listo}" "$2"; shift; done
`,
  );
  chmodSync(join(t, 'bin', 'npx'), 0o755);
  const correr = () =>
    spawnSync(process.execPath, [join(AQUI, 'compilar.mjs'), app, 'android', perfil], {
      cwd: t,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(t, 'bin')}:${process.env.PATH}`,
        DIVOOX_CONFIG_DIR: join(t, 'conf'),
        DIVOOX_META_DIR: join(t, 'conf'),
        DIVOOX_COMPILACIONES_DIR: join(t, 'cuenta'),
        ...entorno,
      },
    });
  const r = correr();
  const salida = join(t, 'apks-pruebas', `${app}-${perfil}.${tipo}`);
  return { t, r, correr, texto: r.stdout + r.stderr, salida };
}

describe('C-PAQUETE-A-SU-SERVIDOR: compilar.mjs para si el paquete le habla a otro servidor', () => {
  it.each(APPS.map((a) => [a]))('%s: la tienda apuntando a pruebas se para y se aparta', (app) => {
    const c = compilar(app, 'production', PRUEBAS);
    expect(c.r.status, c.texto).toBe(1);
    expect(c.texto).toContain('https://staging.');
    expect(existsSync(c.salida)).toBe(false);
    expect(existsSync(`${c.salida}.OTRO-SERVIDOR`)).toBe(true);
  });
  it.each(APPS.map((a) => [a]))('%s: pruebas apuntando a producción se para y se aparta', (app) => {
    const c = compilar(app, 'pruebas', TIENDA);
    expect(c.r.status, c.texto).toBe(1);
    expect(c.texto).toContain('no lleva https://staging.tumbite.com');
    expect(existsSync(c.salida)).toBe(false);
    expect(existsSync(`${c.salida}.OTRO-SERVIDOR`)).toBe(true);
  });
  it.each(APPS.map((a) => [a]))('%s: los dos paquetes buenos pasan', (app) => {
    for (const [perfil, codigo] of [
      ['production', TIENDA],
      ['pruebas', PRUEBAS],
    ]) {
      const c = compilar(app, perfil, codigo);
      expect(c.r.status, c.texto).toBe(0);
      expect(existsSync(c.salida)).toBe(true);
    }
  });
  it.each(APPS.map((a) => [a]))(
    'C-SONIDOS-EN-EL-PAQUETE · %s: sin uno de sus sonidos se para y se aparta',
    (app) => {
      const c = compilar(app, 'production', TIENDA, { sinSonido: 'dinero.wav' });
      expect(c.r.status, c.texto).toBe(1);
      expect(c.texto).toContain('SIN estos sonidos: dinero.wav');
      expect(existsSync(c.salida)).toBe(false);
      expect(existsSync(`${c.salida}.SIN-SONIDOS`)).toBe(true);
    },
  );
  it('C-CAMIONES-FUERA-DE-TIENDA: la variable llega a EAS y pasa el paquete sin Camiones', () => {
    const c = compilar('repartidor', 'production', TIENDA, {
      sinCamiones: true,
      entorno: { DIVOOX_CAMIONES: '0' },
    });
    expect(c.r.status, c.texto).toBe(0);
    expect(c.texto).toContain('el archivo va SIN Camiones');
    expect(readFileSync(join(c.t, 'camiones'), 'utf8')).toBe('0\n');
  });
  it('C-CAMIONES-FUERA-DE-TIENDA: si salió al revés de lo pedido, se aparta', () => {
    for (const [sinCamiones, valor] of [
      [false, '0'],
      [true, ''],
    ]) {
      const c = compilar('repartidor', 'production', TIENDA, {
        sinCamiones,
        entorno: { DIVOOX_CAMIONES: valor },
      });
      expect(c.r.status, c.texto).toBe(1);
      expect(existsSync(c.salida)).toBe(false);
      expect(existsSync(`${c.salida}.CAMIONES-AL-REVES`)).toBe(true);
    }
  });
  it('C-CAMIONES-FUERA-DE-TIENDA: solo se acepta para Driver', () => {
    const c = compilar('cliente', 'production', TIENDA, { entorno: { DIVOOX_CAMIONES: '0' } });
    expect(c.r.status, c.texto).toBe(2);
  });
  it('un perfil cruzado en eas.json ni siquiera se compila', () => {
    for (const [perfil, url] of [
      ['production', 'https://staging.tumbite.com'],
      ['pruebas', 'https://divoox.com'],
    ]) {
      const c = compilar('repartidor', perfil, PRUEBAS, { cambiarPerfil: url });
      expect(c.r.status, c.texto).toBe(2);
      expect(existsSync(join(c.t, 'temporales'))).toBe(false);
    }
  });
  it('cada compilación estrena su carpeta temporal y la borra al terminar', () => {
    const c = compilar('cliente', 'production', TIENDA);
    c.correr();
    const usadas = readFileSync(join(c.t, 'temporales'), 'utf8').trim().split('\n');
    expect(usadas).toHaveLength(2);
    expect(new Set([...usadas, process.env.TMPDIR ?? tmpdir()]).size).toBe(3);
    expect(readFileSync(join(c.t, 'sobras'), 'utf8')).toBe('');
    for (const u of usadas) expect(existsSync(u)).toBe(false);
  });
});

describe('C-PAQUETE-A-SU-SERVIDOR: qué direcciones frenan', () => {
  it('la tienda no lleva el servidor de una computadora ni un sitio de pruebas', async () => {
    const { DIRECCION_TIENDA, faltasDeDireccion } = await import('./direccionesDelPaquete.mjs');
    expect(faltasDeDireccion(DIRECCION_TIENDA, [Buffer.from(TIENDA)])).toEqual([]);
    for (const mala of [
      'http://10.0.2.2:8790',
      'http://localhost:8790',
      'http://127.0.0.1:8787',
      'http://192.168.1.20:8787',
      'https://staging.tumbite.com',
      'https://divoox-preview-fase-x.windoce1.workers.dev',
    ])
      expect(faltasDeDireccion(DIRECCION_TIENDA, [Buffer.from(TIENDA + mala)]), mala).toHaveLength(
        mala.includes('10.0.2.2') ? 2 : 1,
      );
    expect(faltasDeDireccion(DIRECCION_TIENDA, [Buffer.from('nada')])).toHaveLength(1);
    expect(faltasDeDireccion(DIRECCION_TIENDA, [])).toHaveLength(1);
  });
  // Devuelto por el revisor (26 dic 2026): los 13 paquetes de iPhone de esta Mac se rechazaban. Texto
  // pegado tal como sale en el de Driver y en el de Divoox: el 3000 es de expo-router (solo iPhone).
  it('el localhost:3000 de expo-router que traen todos los paquetes de iPhone no frena', async () => {
    const { DIRECCION_PRUEBAS, DIRECCION_TIENDA, faltasDeDireccion } =
      await import('./direccionesDelPaquete.mjs');
    for (const iphone of [
      'FePointLighttp://localhost:3000[1-9]\\d{9,14}|(?:[1-36]|8\\d{5})\\d{6}|00\\d{9}|',
      '0-9a-f]{12}$outerHeighttp://localhost:3000^[0-9a-vA-V]{20}$outerWidthumbs-up-sharp',
      '$innerHeighttp://localhost:3000f130f4d5c3c89091594086a595a54784(?:4(?:3[0-5]',
    ]) {
      expect(faltasDeDireccion(DIRECCION_TIENDA, [Buffer.from(TIENDA + iphone)]), iphone).toEqual(
        [],
      );
      expect(faltasDeDireccion(DIRECCION_PRUEBAS, [Buffer.from(PRUEBAS + iphone)]), iphone).toEqual(
        [],
      );
      // Y en iPhone los dos sentidos siguen frenando.
      expect(faltasDeDireccion(DIRECCION_TIENDA, [Buffer.from(PRUEBAS + iphone)])).toHaveLength(1);
      expect(faltasDeDireccion(DIRECCION_PRUEBAS, [Buffer.from(TIENDA + iphone)])).toHaveLength(1);
    }
  });
  it('lee el código de AAB, APK, IPA y del simulador', async () => {
    const { exigirDireccion } = await import('./direccionesDelPaquete.mjs');
    const t = mkdtempSync(join(tmpdir(), 'paquetes-'));
    for (const nombre of ['a.aab', 'a.apk', 'a.ipa', 'a.tar.gz']) {
      const archivo = paquete(t, nombre, PRUEBAS);
      exigirDireccion(archivo, 'https://staging.tumbite.com');
      let error = '';
      try {
        exigirDireccion(archivo, 'https://divoox.com');
      } catch (e) {
        error = e.message;
      }
      expect(error, nombre).toContain('https://staging.');
    }
  });
});

describe('C-PAQUETE-A-SU-SERVIDOR: la subida hace el mismo control', () => {
  it.each([
    ['com.windoce.tumbite'],
    ['com.windoce.tumbite.driver'],
    ['com.windoce.tumbite.restaurants'],
  ])('%s: publicar-google-play.mjs no sube un paquete que apunta a pruebas', (id) => {
    const t = mkdtempSync(join(tmpdir(), 'publicar-'));
    // HOME vacío: ni candados ni credenciales de Google; si el control faltara, tampoco podría subir.
    const r = spawnSync(
      process.execPath,
      [join(AQUI, 'publicar-google-play.mjs'), id, paquete(t, 'a.aab', PRUEBAS), 'prueba'],
      { cwd: t, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: t } },
    );
    expect(r.status, r.stderr).toBe(4);
    expect(r.stderr).toContain('C-PAQUETE-A-SU-SERVIDOR');
  });
  it.each([
    ['com.windoce.tumbite'],
    ['com.windoce.tumbite.driver'],
    ['com.windoce.tumbite.restaurants'],
  ])('C-SONIDOS-EN-EL-PAQUETE · %s: la subida para si falta un sonido', (id) => {
    const t = mkdtempSync(join(tmpdir(), 'publicar-'));
    const aab = paquete(t, 'a.aab', TIENDA, { sinSonido: 'dinero.wav' });
    const r = spawnSync(
      process.execPath,
      [join(AQUI, 'publicar-google-play.mjs'), id, aab, 'prueba'],
      // Sin adb: si la puerta faltara, el guion se cortaría más adelante con otro mensaje.
      { cwd: t, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: t, ADB: '/usr/bin/false' } },
    );
    expect(r.status, r.stderr).toBe(4);
    expect(r.stderr).toContain('no lleva estos sonidos: dinero.wav');
    // Se detuvo ahí: nada de lo que viene después llegó a correr.
    expect(r.stderr.trim().split('\n')).toHaveLength(1);
  });
  it('todo guion que compila aquí usa memoria temporal propia', () => {
    const compilan = readdirSync(AQUI).filter((a) => {
      const s =
        /\.(mjs|sh)$/.test(a) && !a.includes('.test.') ? readFileSync(join(AQUI, a), 'utf8') : '';
      return /'--local'|-cli build --local|gradlew assembleRelease/.test(s);
    });
    expect(compilan.sort()).toEqual([
      'compilar-ios.mjs',
      'compilar-local-y-subir.sh',
      'compilar.mjs',
      'emulador-android.sh',
    ]);
    for (const a of compilan)
      expect(readFileSync(join(AQUI, a), 'utf8'), a).toMatch(/conTemporalPropio\(|TMPDIR="\$/);
  });
});
