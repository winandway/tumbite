// C-IPHONE-SOLO-VIAJES (11 dic 2026, condición del auditor de tiendas): revisa el paquete YA ARMADO
// de la app de clientes para iPhone. Si adentro viaja una pantalla de comida, tiendas, Plus, tarjetas
// de regalo, referidos o envíos, o si falta la portada de viajes, el paquete no sirve y esto termina
// con error. Lee el código empaquetado (Hermes guarda los textos tal cual), no el código fuente.
// Uso: node scripts/tiendas/revisar-paquete-viajes.mjs <archivo .ipa | carpeta .app | carpeta de expo export>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  return faltas;
}

const esteGuion = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (esteGuion) {
  const entrada = process.argv[2];
  if (!entrada) {
    console.error('Falta el paquete: un .ipa, una carpeta .app o la salida de «expo export».');
    process.exit(2);
  }
  let carpeta = entrada;
  if (statSync(entrada).isFile()) {
    carpeta = mkdtempSync(join(tmpdir(), 'paquete-viajes-'));
    execFileSync('unzip', ['-q', '-o', entrada, '-d', carpeta]);
  }
  const archivos = codigoEmpaquetado(carpeta);
  if (!archivos.length) {
    console.error(`No encontré el código empaquetado dentro de ${entrada}.`);
    process.exit(2);
  }
  const faltas = faltasDelPaqueteViajes(archivos.map((f) => readFileSync(f)));
  if (faltas.length) {
    console.error(`C-IPHONE-SOLO-VIAJES: el paquete NO sirve: ${faltas.join('; ')}.`);
    process.exit(1);
  }
  console.log(
    `C-IPHONE-SOLO-VIAJES: paquete correcto (${archivos.length} archivo de código): lleva la portada de viajes y ninguna de las ${MARCAS_PROHIBIDAS.length} marcas de comida, tiendas, Plus, tarjetas de regalo, referidos o envíos.`,
  );
}
