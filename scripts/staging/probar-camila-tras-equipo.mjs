#!/usr/bin/env node
// C-CAMILA-NADIE-SIN-RESPUESTA (27 dic 2026) — todos los países. Comprueba en un sitio de pruebas DESPLEGADO lo
// que las pruebas del código no ven: que la columna y el índice nuevos están en la base (y si se agregaron a una
// tabla que ya existía), y que la tarea de cada hora corre dentro de la lista real del reloj.
// SOLO contra una vista previa o un sitio de pruebas: usa la puerta interna de diagnóstico, que en producción no
// existe. Las personas son inventadas y no se le escribe a nadie (canal de la app).
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$|^https:\/\/(staging\.tumbite\.com|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) ||
  !SECRETO
) {
  console.error('PARADA: hace falta URL_PRUEBAS (un sitio de pruebas) y RELOJ_SECRETO.');
  process.exit(2);
}
const TAREA = 'camila_tras_equipo';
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

// 1. La columna y el índice.
const columnas = await sql("SELECT name FROM pragma_table_info('camila_mensajes')");
exigir(
  columnas.some((c) => c.name === 'salio_por'),
  'la columna nueva está en la tabla de mensajes',
);
const indices = await sql(
  "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'camila_personas_humano'",
);
exigir(indices.length === 1, 'el índice nuevo está');
// SQLite escribe lo que agrega ALTER TABLE pegado al final de la definición, después de la última línea.
const [tabla] = await sql("SELECT sql FROM sqlite_master WHERE name = 'camila_mensajes'");
const agregadaSola = /, *"?salio_por"? TEXT\)\s*$/.test(String(tabla?.sql ?? ''));
console.log(
  agregadaSola
    ? '  COLUMNA AGREGADA SOLA: la tabla ya existía sin ella.'
    : '  La tabla nació con la columna: esta base no prueba que se agregue sola.',
);
if (process.env.EXIGIR_BASE_VIEJA === 'si')
  exigir(agregadaSola, 'la base venía de antes de este cambio');

// 2. La tarea, con el reloj de verdad.
async function sembrar(clave, dijo) {
  const id = `zz-tras-${V}-${clave}`;
  await sql(
    `INSERT INTO camila_personas (id, nombre, idioma, canal_ultimo, humano_hasta, humano_id) VALUES ('${id}', 'Persona de Prueba', 'es', 'web', datetime('now', '-10 minutes'), 'guion')`,
  );
  await sql(
    `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('${id}-1', '${id}', 'web', 'equipo', 'Ya lo revisamos.', datetime('now', '-12 hours', '-10 minutes'))`,
  );
  await sql(
    `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('${id}-2', '${id}', 'web', 'persona', '${dijo}', datetime('now', '-11 hours'))`,
  );
  return id;
}
const espera = await sembrar('espera', '¿Y cómo pido un viaje en moto?');
const gracias = await sembrar('gracias', 'Muchas gracias');
const estado = async (id) =>
  (
    await sql(
      `SELECT humano_hasta, (SELECT COUNT(*) FROM camila_mensajes WHERE persona_id = p.id AND autor = 'camila') dijo,
              (SELECT COUNT(*) FROM camila_casos WHERE persona_id = p.id AND estado = 'abierto') casos
         FROM camila_personas p WHERE id = '${id}'`,
    )
  )[0];

// En los sitios de pruebas el reloj está en pausa; esta puerta corre su MISMA lista de tareas, con su propia marca.
let suelta = false;
for (let vuelta = 1; vuelta <= 4 && !suelta; vuelta++) {
  // Solo esta tarea debe un turno: va primera entre las de cada hora.
  await sql(
    `INSERT OR REPLACE INTO config (clave, valor) VALUES ('reloj-f2_periodicas', '{"${TAREA}":""}')`,
  );
  await pedir('/datos/interno/diagnostico/f2');
  suelta = !(await estado(espera))?.humano_hasta && !(await estado(gracias))?.humano_hasta;
  console.log(`  vuelta ${vuelta} del reloj: ${suelta ? 'corrió' : 'todavía no'}`);
}
exigir(suelta, 'la tarea de cada hora corrió y soltó las dos conversaciones');
const e = await estado(espera);
exigir(
  (Number(e.dijo) === 1 && Number(e.casos) === 0) ||
    (Number(e.dijo) === 0 && Number(e.casos) === 1),
  `quien esperaba quedó atendido una sola vez (${Number(e.dijo) ? 'le contestó Camila' : 'pasó al equipo'})`,
);
const g = await estado(gracias);
exigir(
  Number(g.dijo) === 0 && Number(g.casos) === 0,
  'a quien solo dio las gracias no se le escribió',
);
const fallas = await sql(
  `SELECT error FROM reloj_tareas WHERE tarea = '${TAREA}' AND ok = 0 LIMIT 1`,
);
exigir(fallas.length === 0, 'la tarea no dejó ningún error');
console.log('ENSAYO EN VERDE.');
