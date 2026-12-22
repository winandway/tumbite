// C-IPHONE-SOLO-VIAJES (11 dic 2026, condición del auditor de tiendas): revisa el paquete YA ARMADO
// de la app de clientes para iPhone. Si adentro viaja una pantalla de comida, tiendas, Plus, tarjetas
// de regalo, referidos o envíos, o si falta la portada de viajes, el paquete no sirve y esto termina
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
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const { MARCAS_PROHIBIDAS, MARCA_OBLIGATORIA } = createRequire(import.meta.url)(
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
  if (tiene('one-entrada') && !tiene('one-pantalla'))
    faltas.push('One incluye la entrada pero falta su pantalla');
  return faltas;
}

/** Las faltas de un paquete en disco: un .ipa, una carpeta .app o la salida de «expo export». */
export function faltasDeEntrada(entrada) {
  let carpeta = entrada;
  if (statSync(entrada).isFile()) {
    carpeta = mkdtempSync(join(tmpdir(), 'paquete-viajes-'));
    execFileSync('unzip', ['-q', '-o', entrada, '-d', carpeta]);
  }
  const archivos = codigoEmpaquetado(carpeta);
  if (!archivos.length) return { archivos: 0, faltas: ['no hay código empaquetado adentro'] };
  return {
    archivos: archivos.length,
    faltas: faltasDelPaqueteViajes(archivos.map((f) => readFileSync(f))),
  };
}

// Las compilaciones de iPhone de la app de clientes que pasaron esta revisión, por su número. Solo
// esas se envían a App Store Connect y solo esas van a la revisión de Apple.
export const LISTA_REVISADAS = join(homedir(), '.config', 'tumbite', 'ios-cliente-solo-viajes-v2');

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
  const { archivos: cuantos, faltas } = faltasDeEntrada(entrada);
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
    `C-IPHONE-SOLO-VIAJES: paquete correcto (${archivos.length} archivo de código): lleva la portada de viajes y ninguna de las ${MARCAS_PROHIBIDAS.length} marcas de comida, tiendas, Plus, tarjetas de regalo, referidos o envíos.`,
  );
}
