// C-PAQUETE-A-SU-SERVIDOR (26 dic 2026, Gerencia): las compilaciones de esta Mac compartían la memoria
// temporal de Metro y un paquete salió con la dirección del servidor de otro. Dos piezas: cada
// compilación usa su propia carpeta temporal, y el paquete YA ARMADO se abre y se revisa a qué
// servidor le habla. Vale para las tres apps, en Android y iPhone, y en los dos sentidos: la tienda
// nunca sale hacia pruebas y pruebas nunca sale hacia producción.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const DIRECCION_TIENDA = 'https://divoox.com';
export const DIRECCION_PRUEBAS = 'https://staging.tumbite.com';

/**
 * Direcciones que ningún paquete lleva: el servidor de una computadora. Dos no cuentan, porque son de
 * bibliotecas y viajan en paquetes buenos: «http://localhost:8081» (Metro, en React Native, en todos) y
 * «http://localhost:3000» (expo-router/head, en todos los de iPhone). Ningún servidor de Divoox usa
 * esos dos puertos; si alguno los usara, este control no lo vería.
 * No se mira lo que sigue a la dirección: Hermes guarda los textos pegados unos con otros.
 */
const DE_COMPUTADORA = [
  /10\.0\.[23]\.2(?!\d)/,
  /https?:\/\/localhost(?!:(8081|3000))/,
  /https?:\/\/(127\.\d|10\.\d|192\.168\.\d|172\.(1[6-9]|2\d|3[01])\.\d)/,
];
/** Los sitios de prueba. El nombre suelto (sin https://) sí viaja en la app de la tienda. */
const DE_PRUEBAS = [
  /https:\/\/staging\./,
  /https:\/\/tumbite-pruebas\./,
  /https:\/\/divoox-preview-/,
];

/** Lo que está mal en el código empaquetado para la dirección esperada (vacío: está bien). */
export function faltasDeDireccion(esperada, contenidos) {
  if (!esperada) return ['no se sabe a qué servidor tenía que hablar'];
  if (!contenidos.length) return ['no hay código empaquetado adentro'];
  const textos = contenidos.map((c) => Buffer.from(c).toString('latin1'));
  const buscar = (patron) => {
    for (const t of textos) {
      const m = patron.exec(t);
      if (m) return t.slice(m.index, m.index + 40).replace(/[^\x20-\x7e]/g, '·');
    }
    return null;
  };
  const faltas = [];
  // divoox.com viaja también en los paquetes de pruebas (enlaces legales): por eso, que pruebas salió
  // hacia producción se sabe porque le FALTA la dirección de pruebas.
  if (!textos.some((t) => t.includes(esperada)))
    faltas.push(
      esperada === DIRECCION_TIENDA
        ? `no lleva ${esperada}`
        : `no lleva ${esperada}: le hablaría a otro servidor, producción incluida`,
    );
  const prohibidas =
    esperada === DIRECCION_TIENDA ? [...DE_COMPUTADORA, ...DE_PRUEBAS] : DE_COMPUTADORA;
  for (const patron of prohibidas) {
    const hallada = buscar(patron);
    if (hallada) faltas.push(`lleva «${hallada}»`);
  }
  return faltas;
}

/** La dirección que le toca a un perfil de eas.json. Se niega si el perfil mismo está cruzado. */
export function direccionDePerfil(perfil, datos) {
  const url = String(datos?.env?.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
  if (!url) throw new Error(`El perfil «${perfil}» no dice a qué servidor le habla la app.`);
  if (perfil === 'production' && url !== DIRECCION_TIENDA)
    throw new Error(`El perfil «production» apunta a ${url}; tiene que ser ${DIRECCION_TIENDA}.`);
  if (/^(pruebas|simulador)/.test(perfil) && url === DIRECCION_TIENDA)
    throw new Error(
      `El perfil «${perfil}» apunta a PRODUCCIÓN (${url}); tiene que ser de pruebas.`,
    );
  return url;
}

/** El código empaquetado de un .aab, .apk, .ipa o .tar.gz, leído sin extraer nada al disco. */
export function codigoDelPaquete(archivo) {
  const tar = /\.t(ar\.)?gz$/.test(archivo);
  const correr = (programa, args) =>
    execFileSync(programa, args, {
      maxBuffer: 512 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const lista = (tar ? correr('tar', ['-tzf', archivo]) : correr('unzip', ['-Z1', archivo]))
    .toString('utf8')
    .split('\n')
    .filter((n) => /(^|\/)(index\.android\.bundle|[^/]+\.jsbundle)$/.test(n));
  return lista.map((n) =>
    tar ? correr('tar', ['-xzOf', archivo, n]) : correr('unzip', ['-p', archivo, n]),
  );
}

/** Abre el paquete y falla si no le habla a la dirección esperada (o si no se puede leer). */
export function exigirDireccion(archivo, esperada) {
  const faltas = faltasDeDireccion(esperada, codigoDelPaquete(archivo));
  if (faltas.length)
    throw new Error(
      `C-PAQUETE-A-SU-SERVIDOR: ${archivo} no le habla a su servidor (${esperada}): ${faltas.join('; ')}.`,
    );
}

/** Lo mismo al terminar de compilar: el archivo equivocado se aparta para que nadie lo tome por bueno. */
export function exigirDireccionOApartar(archivo, esperada) {
  try {
    exigirDireccion(archivo, esperada);
  } catch (e) {
    renameSync(archivo, `${archivo}.OTRO-SERVIDOR`);
    throw new Error(`${e.message} Quedó apartado: ${archivo}.OTRO-SERVIDOR`, { cause: e });
  }
}

/**
 * Corre una compilación con una carpeta temporal propia y vacía, que se borra al terminar. Metro
 * guarda su memoria en `os.tmpdir()` (metro-cache y el mapa de archivos), y TMPDIR es lo que la mueve.
 */
export function conTemporalPropio(env, compilar) {
  const propia = mkdtempSync(join(tmpdir(), 'dvx-'));
  try {
    return compilar({ ...env, TMPDIR: propia });
  } finally {
    rmSync(propia, { recursive: true, force: true, maxRetries: 3 });
  }
}
