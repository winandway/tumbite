// C-IPHONE-SOLO-VIAJES (11 dic 2026, condición del auditor de tiendas): revisa el paquete YA ARMADO
// de la app de clientes para iPhone. Si adentro viaja una pantalla de comida, tiendas, Plus, tarjetas
// de regalo, referidos, envíos o Divoox One, o si falta la portada de viajes, el paquete no sirve y esto termina
// con error. Lee el código empaquetado (Hermes guarda los textos tal cual), no el código fuente.
// Uso: node scripts/tiendas/revisar-paquete-viajes.mjs <archivo .ipa | carpeta .app | carpeta de expo export>
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { estaEn, literales } from './literalesAjenos.mjs';

const { MARCAS_PROHIBIDAS, MARCA_OBLIGATORIA, PERMISOS_VIAJES } = createRequire(import.meta.url)(
  '../../apps/cliente/variante-viajes.cjs',
);

/** Los archivos de código empaquetado dentro de una carpeta. */
export function codigoEmpaquetado(carpeta) {
  const hallados = [];
  const andar = (d) => {
    for (const n of readdirSync(d)) {
      const f = join(d, n);
      if (statSync(f).isDirectory()) andar(f);
      else if (/\.(jsbundle|hbc|bundle)$/.test(n) || /^entry-.*\.js$/.test(n)) hallados.push(f);
    }
  };
  andar(carpeta);
  return hallados;
}

/** Lo que está mal en el código empaquetado (vacío si está bien). */
export function faltasDelPaqueteViajes(contenidos) {
  const tiene = (marca) => contenidos.some((b) => b.includes(Buffer.from(marca, 'utf8')));
  const faltas = MARCAS_PROHIBIDAS.filter(tiene).map((m) => `viaja «${m}»`);
  if (!tiene(MARCA_OBLIGATORIA)) faltas.push(`falta «${MARCA_OBLIGATORIA}»`);
  return faltas;
}

/**
 * C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): revisión por lista permitida. Solo puede estar lo que la
 * variante lleva después de la poda; cualquier otro texto de las tres apps delata una pieza ajena.
 */
export function piezasAjenas(contenidos, ajenos = literales().ajenos) {
  return ajenos.filter((x) => contenidos.some((b) => estaEn(b, x)));
}

/** Los permisos que la app de solo viajes puede pedir. Otro en el Info.plist es una falta. */
const PERMISOS_PERMITIDOS = new Set([
  'NSLocationWhenInUseUsageDescription',
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSMicrophoneUsageDescription',
  'NSMotionUsageDescription',
]);
/** Los módulos nativos que se sacan del iPhone (`expo.autolinking.ios.exclude`), por su nombre. */
export const NATIVOS_FUERA = [
  'ExpoSpeechRecognition',
  'ExpoSpeech',
  'ExpoCamera',
  'ExpoVideo',
  'ExpoDocumentPicker',
];

/** Lo que sobra en la parte nativa: permisos que no son de viajes y módulos que se sacaron. */
export function faltasNativas(info, modulos) {
  const faltas = [];
  for (const [k, v] of Object.entries(info)) {
    if (!/^NS\w+UsageDescription$/.test(k)) continue;
    if (!PERMISOS_PERMITIDOS.has(k)) faltas.push(`pide el permiso ${k}`);
    else if (/restaurant|courier|package|Divoox One|voice note/i.test(String(v)))
      faltas.push(`el permiso ${k} habla de otro servicio`);
  }
  if (info.NSMicrophoneUsageDescription !== PERMISOS_VIAJES.microfono)
    faltas.push('el micrófono no dice que es solo para llamar al conductor');
  // Por palabra entera: «ExpoSpeech» no se confunde con otra que empiece igual.
  const palabras = new Set(modulos.match(/[A-Za-z]+/g) ?? []);
  // El mapa va siempre: si su nombre no se ve, tampoco se verían los otros, y no se da por bueno.
  if (![...palabras].some((x) => x.startsWith('ExpoLocation')))
    faltas.push('no se leen los módulos nativos en el ejecutable');
  for (const m of NATIVOS_FUERA)
    if ([m, `${m}Module`, `${m}View`].some((x) => palabras.has(x)))
      faltas.push(`lleva el módulo nativo ${m}`);
  return faltas;
}

/**
 * El Info.plist y el ejecutable de la .app que haya adentro. `null`: la salida de «expo export», que no
 * trae parte nativa. Un .ipa o una .app sin su Info.plist no se da por bueno.
 */
function nativoDe(carpeta, esApp) {
  const dentro = join(carpeta, 'Payload');
  const base = existsSync(dentro) ? dentro : carpeta;
  const app = base.endsWith('.app')
    ? base
    : readdirSync(base)
        .filter((n) => n.endsWith('.app'))
        .map((n) => join(base, n))[0];
  if (!app || !existsSync(join(app, 'Info.plist'))) {
    if (esApp || app)
      throw new Error('no pude mirar la parte nativa: falta la .app o su Info.plist');
    return null;
  }
  const info = JSON.parse(
    execFileSync('plutil', ['-convert', 'json', '-o', '-', join(app, 'Info.plist')], {
      encoding: 'utf8',
    }),
  );
  return { info, binario: readFileSync(join(app, info.CFBundleExecutable)).toString('latin1') };
}

/** Las faltas de un paquete en disco: un .ipa, una carpeta .app o la salida de «expo export». */
export function faltasDeEntrada(ruta) {
  // «Divoox.app/» y «Divoox.app/.» son la misma app: sin esto se saltaba la parte nativa.
  const entrada = resolve(ruta);
  let carpeta = entrada;
  if (statSync(entrada).isFile()) {
    carpeta = mkdtempSync(join(tmpdir(), 'paquete-viajes-'));
    execFileSync('unzip', ['-q', '-o', entrada, '-d', carpeta]);
  }
  const archivos = codigoEmpaquetado(carpeta);
  if (!archivos.length) return { archivos: 0, faltas: ['no hay código empaquetado adentro'] };
  const contenidos = archivos.map((f) => readFileSync(f));
  const ajenas = piezasAjenas(contenidos);
  const nativo = nativoDe(carpeta, carpeta !== entrada || entrada.endsWith('.app'));
  return {
    archivos: archivos.length,
    nativo: Boolean(nativo),
    faltas: [
      ...faltasDelPaqueteViajes(contenidos),
      ...ajenas.slice(0, 20).map((x) => `pieza ajena «${x.slice(0, 80)}»`),
      ...(ajenas.length > 20 ? [`y ${ajenas.length - 20} piezas ajenas más`] : []),
      ...(nativo ? faltasNativas(nativo.info, nativo.binario) : []),
    ],
  };
}

// Las compilaciones de iPhone de la app de clientes que pasaron esta revisión, por su número. Solo
// esas se envían a App Store Connect y solo esas van a la revisión de Apple.
export const LISTA_REVISADAS = join(homedir(), '.config', 'tumbite', 'ios-cliente-solo-viajes-v3');

/** El número de compilación (CFBundleVersion) de un .ipa. */
export function numeroDeCompilacion(ipa) {
  return execFileSync(
    'sh',
    ['-c', `unzip -p "${ipa}" 'Payload/*.app/Info.plist' | plutil -extract CFBundleVersion raw -`],
    { encoding: 'utf8' },
  ).trim();
}

export function numerosRevisados(lista = LISTA_REVISADAS) {
  return new Set(
    existsSync(lista)
      ? readFileSync(lista, 'utf8')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      : [],
  );
}

/**
 * ¿Esta compilación puede salir hacia Apple? Solo la app de clientes tiene esta puerta: su número de
 * compilación tiene que estar entre los que pasaron la revisión del paquete.
 */
export function puedeIrAApple(app, numero, revisados) {
  return app !== 'cliente' || revisados.has(String(numero));
}

/**
 * Revisa el .ipa de la app de clientes antes de enviarlo. Si sirve, anota su número y lo devuelve; si
 * no, lanza un error y nada se envía.
 */
export function revisarIpaAntesDeEnviar(ipa, lista = LISTA_REVISADAS) {
  if (!existsSync(ipa))
    throw new Error(`C-IPHONE-SOLO-VIAJES: no está el archivo ${ipa}; no se envía nada.`);
  const { faltas } = faltasDeEntrada(ipa);
  if (faltas.length)
    throw new Error(
      `C-IPHONE-SOLO-VIAJES: el paquete NO sirve (${faltas.join('; ')}). No se envía a Apple.`,
    );
  const numero = numeroDeCompilacion(ipa);
  if (!/^\d+$/.test(numero))
    throw new Error('C-IPHONE-SOLO-VIAJES: no pude leer el número de la compilación; no se envía.');
  if (!numerosRevisados(lista).has(numero)) {
    mkdirSync(dirname(lista), { recursive: true, mode: 0o700 });
    appendFileSync(lista, `${numero}\n`, { mode: 0o600 });
  }
  return numero;
}

const esteGuion = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (esteGuion) {
  const entrada = process.argv[2];
  if (!entrada) {
    console.error('Falta el paquete: un .ipa, una carpeta .app o la salida de «expo export».');
    process.exit(2);
  }
  const { archivos: cuantos, faltas, nativo } = faltasDeEntrada(entrada);
  if (!cuantos) {
    console.error(`No encontré el código empaquetado dentro de ${entrada}.`);
    process.exit(2);
  }
  const archivos = { length: cuantos };
  if (faltas.length) {
    console.error(`C-IPHONE-SOLO-VIAJES: el paquete NO sirve: ${faltas.join('; ')}.`);
    process.exit(1);
  }
  console.log(
    `C-IPHONE-SOLO-VIAJES: paquete correcto (${archivos.length} archivo de código): lleva la portada de viajes y ninguno de los ${literales().ajenos.length} textos de otros servicios y de las otras apps.${nativo ? ' Permisos y módulos nativos: correctos.' : ' OJO: esta carpeta no trae la parte nativa; permisos y módulos SIN revisar.'}`,
  );
}
