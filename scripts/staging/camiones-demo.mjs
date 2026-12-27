#!/usr/bin/env node
// Camiones (Venezuela) montado y desmontado en el SITIO DE PRUEBAS, para mirar Driver en un teléfono de
// verdad (Gerencia, 27 dic 2026). Solo staging: la llave y la dirección salen de scripts/aceptacion, que
// paran si no son las del sitio de pruebas. Entra con la cuenta demo del equipo, sin cambiarla.
//   revisar     los teléfonos de las cuentas que usa, si los mensajes de texto están apagados y cómo está la
//               ciudad. No cambia nada (solo abre la sesión del equipo)
//   montar      un conductor con camión aprobado y un cliente (se reutilizan) y la ciudad encendida. Si se
//               corta, se vuelve a correr y sigue donde iba
//   carga       publica una carga DIRIGIDA al camión de ejemplo: el servidor no se la avisa a ningún otro.
//               Antes exige que el destinatario sea uno, con un solo aparato; después cuenta los avisos y
//               se queja si salió alguno a otra cuenta
//   publica     publica una carga para TODOS los camiones de la zona. Solo sale si el sitio de pruebas filtra
//               (C-PRUEBAS-SOLO-AUTORIZADOS), el aparato del conductor está autorizado y es el único, y
//               nada de los demás puede sonar ni recibir un correo real. No autoriza ningún aparato
//   desmontar   apaga la ciudad, devuelve el servicio general, cierra las cargas y esconde el camión. Al
//               terminar Camiones queda SIEMPRE apagado en la ciudad
// No toca comisiones. `montar` y `desmontar` entran como el conductor: en el teléfono hay que
// entrar después de `montar`.
// Las cuentas quedan en ~/.config/tumbite/camiones-staging.json, nunca en el repositorio ni en pantalla.
// Uso: node scripts/staging/camiones-demo.mjs revisar|montar|carga|publica|desmontar
/* eslint-disable security/detect-non-literal-fs-filename -- archivo fijo de la carpeta privada */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { URL_PRUEBAS, api, exigirSitioDePruebas, q, sql } from '../aceptacion/base-pruebas.mjs';
import { SUPERADMIN, entrarSuperadmin } from '../aceptacion/panel-datos.mjs';
import { demoCamiones } from './camionesDemo.mjs';
import { saludDelGuion } from './saludGuion.mjs';

const PASOS = ['revisar', 'montar', 'carga', 'publica', 'desmontar'];
const paso = process.argv[2];
if (!PASOS.includes(paso)) {
  console.error(`Uso: node scripts/staging/camiones-demo.mjs ${PASOS.join('|')}`);
  process.exit(1);
}
const ARCHIVO = join(homedir(), '.config', 'tumbite', 'camiones-staging.json');
async function pedir(metodo, ruta, cuerpo, token) {
  const { estado, d } = await api(metodo, ruta, cuerpo, { token });
  if (estado < 200 || estado >= 300)
    throw new Error(`${metodo} ${ruta}: ${estado} ${d.error ?? ''}`);
  return d;
}
await exigirSitioDePruebas();
const demo = demoCamiones({
  ...{ pedir, sql, q, url: URL_PRUEBAS, decir: (t) => console.log(t) },
  equipo: (await entrarSuperadmin()).token,
  correoEquipo: SUPERADMIN.correo,
  salud: async () => saludDelGuion(await api('GET', '/datos/salud')),
  leer: () => (existsSync(ARCHIVO) ? JSON.parse(readFileSync(ARCHIVO, 'utf8')) : null),
  // Primero aparte y después de un golpe: un corte al escribir no deja el archivo a medias.
  guardar: (d) => {
    writeFileSync(`${ARCHIVO}.nuevo`, JSON.stringify(d, null, 2), { mode: 0o600 });
    renameSync(`${ARCHIVO}.nuevo`, ARCHIVO);
  },
});
if ((await new Map(Object.entries(demo)).get(paso)()) === false) process.exitCode = 1;
