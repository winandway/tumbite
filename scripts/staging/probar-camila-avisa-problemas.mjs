#!/usr/bin/env node
// C-CAMILA-AVISA-PROBLEMAS (27 dic 2026) — todos los países. En un sitio de pruebas DESPLEGADO: las dos columnas
// nuevas de `camila_fallos` están (y si se agregaron a una tabla que ya existía), un problema anotado se avisa con
// las tareas reales del reloj, y si el correo no salió a nadie queda «sin avisar».
// SOLO contra una vista previa: no tiene llave de correo, así que el envío falla de verdad y nada sale. Todo lo
// sembrado es inventado y se borra al final.
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$|^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(
    URL_PRUEBAS,
  ) ||
  !SECRETO
) {
  console.error('PARADA: hace falta URL_PRUEBAS (una vista previa) y RELOJ_SECRETO.');
  process.exit(2);
}
const V = Date.now().toString(36);

async function pedir(ruta, cuerpo) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': SECRETO },
    body: JSON.stringify(cuerpo ?? {}),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status !== 200) throw new Error(`${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}
const sql = async (s) => (await pedir('/datos/interno/diagnostico/sql', { sql: s })).results ?? [];
function exigir(cond, texto) {
  if (!cond) throw new Error(`FALLA: ${texto}`);
  console.log(`  bien · ${texto}`);
}

// 1. Las columnas. SQLite escribe lo que agrega ALTER TABLE pegado al final de la definición.
const nombres = (await sql("SELECT name FROM pragma_table_info('camila_fallos')")).map(
  (c) => c.name,
);
const [tabla] = await sql("SELECT sql FROM sqlite_master WHERE name = 'camila_fallos'");
const definicion = String(tabla?.sql ?? '');
const cola = definicion.slice(definicion.lastIndexOf('\n'));
for (const columna of ['avisado_en', 'cerrado_sin_arreglo']) {
  exigir(nombres.includes(columna), `la columna ${columna} está`);
  console.log(
    `  ${columna}: ${cola.includes(columna) ? 'AGREGADA SOLA a una tabla que ya existía' : 'nació con la tabla'}`,
  );
}

// 2. Con las tareas reales del reloj: el correo falla y el problema queda sin avisar; cuando sale, se marca.
const id = `zz-aviso-${V}`;
await sql(
  `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES ('${id}', '${id}@divoox.com', 'Equipo de Prueba', 'admin', '-')`,
);
await sql(`INSERT INTO avisos_equipo (usuario_id, tipo, activo) VALUES ('${id}', 'sistema', 1)`);
await sql(
  `INSERT INTO camila_fallos (id, codigo, huella, tipo, titulo, reportes) VALUES ('${id}', 'F-PRUEB', '${id}', 'otro', 'Problema de prueba', 1)`,
);
/** Corre la lista de tareas hasta que la de los problemas tenga su turno (deja su marca al empezar). */
async function vueltaDelReloj() {
  for (let i = 0; i < 4; i++) {
    await sql(
      `INSERT OR REPLACE INTO config (clave, valor) VALUES ('reloj-f2_periodicas', '{"camila_resumen_fallos":""}')`,
    );
    await pedir('/datos/interno/diagnostico/f2');
    const [m] = await sql(
      "SELECT json_extract(valor, '$.camila_resumen_fallos') AS marca FROM config WHERE clave = 'reloj-f2_periodicas'",
    );
    if (m?.marca) return;
  }
  throw new Error('FALLA: la tarea de los problemas no tuvo turno en cuatro vueltas');
}
const fallosDeCorreo = async () =>
  Number((await sql('SELECT COALESCE(MAX(id), 0) AS n FROM correo_fallos'))[0]?.n);
const problema = async () =>
  (await sql(`SELECT estado, avisado_en FROM camila_fallos WHERE id = '${id}'`))[0];
try {
  const antes = await fallosDeCorreo();
  await vueltaDelReloj();
  exigir((await fallosDeCorreo()) > antes, 'la tarea corrió, intentó el correo y falló');
  exigir(!(await problema())?.avisado_en, 'con el correo caído, el problema queda «sin avisar»');
  // Una dirección de prueba cuenta como enviada sin que salga nada.
  await sql(`UPDATE usuarios SET correo = '${id}@robots.invalid' WHERE id = '${id}'`);
  await vueltaDelReloj();
  const f = await problema();
  exigir(Boolean(f?.avisado_en), 'en la vuelta siguiente el aviso sale y queda marcado');
  exigir(f?.estado === 'nuevo', 'sigue abierto hasta que alguien lo cierre');
} finally {
  await sql(`DELETE FROM camila_fallos WHERE id = '${id}'`);
  await sql(`DELETE FROM avisos_equipo WHERE usuario_id = '${id}'`);
  await sql(`DELETE FROM usuarios WHERE id = '${id}'`);
}
console.log('ENSAYO EN VERDE.');
