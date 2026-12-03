// C-CANCELACION-JUSTA (2 dic 2026, Richard por Gerencia: «sí, aplica 0,75 en moto y 1,50 en carro») —
// Venezuela, Guayana. El cargo de «no se presentó» de la tarifa vigente de Moto y Carro: la tarifa se
// cierra y se abre otra igual con el cargo nuevo (como lo hace el panel), con su auditoría.
// Uso: node scripts/viajes/no-se-presento-guayana.mjs → simulacro; con AUTORIZACION_RICHARD → aplica.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const ZONA = 'VE-BOL-GUAYANA';
const ACTOR = 'robot-tabulador';
const NUEVO = new Map([
  ['moto', 75],
  ['carro', 150],
]);
const AUTORIZACION = (process.env.AUTORIZACION_RICHARD ?? '').trim();
const APLICAR = AUTORIZACION.length >= 10;
const LLAVE = execSync(
  'security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite -w',
)
  .toString()
  .trim();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function sql(consulta, params = []) {
  await espera(600);
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`base: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return d.resultado.results ?? [];
}

for (const [servicio, monto] of NUEVO) {
  const [t] = await sql(
    'SELECT * FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = ? AND activa = 1',
    [ZONA, servicio],
  );
  if (!t) throw new Error(`sin tarifa activa de ${servicio}`);
  if (t.cargo_no_se_presento === monto) {
    console.log(`${servicio}: ya está en ${monto / 100}`);
    continue;
  }
  console.log(`${servicio}: «no se presentó» ${t.cargo_no_se_presento / 100} → ${monto / 100}`);
  if (!APLICAR) continue;
  const id = randomUUID();
  const columnas = Object.keys(t).filter(
    (k) =>
      ![
        'id',
        'creada_en',
        'cerrada_en',
        'activa',
        'creada_por',
        'motivo',
        'cargo_no_se_presento',
      ].includes(k),
  );
  const fila = new Map(Object.entries(t));
  await sql(
    "UPDATE tarifas_viaje SET activa = 0, cerrada_en = datetime('now') WHERE id = ? AND activa = 1",
    [t.id],
  );
  await sql(
    `INSERT INTO tarifas_viaje (id, ${columnas.join(', ')}, cargo_no_se_presento, activa, creada_por, motivo)
     VALUES (?, ${columnas.map(() => '?').join(', ')}, ?, 1, ?, ?)`,
    [
      id,
      ...columnas.map((k) => fila.get(k)),
      monto,
      ACTOR,
      `«No se presentó» a ${monto / 100} (Richard, 2 dic 2026, por Gerencia): ${AUTORIZACION}`,
    ],
  );
  await sql(
    'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    [
      ACTOR,
      'viaje.tarifa',
      `tarifa:${servicio}:${ZONA}`,
      JSON.stringify(t),
      JSON.stringify({ id, cargoNoSePresento: monto, autorizacion: AUTORIZACION }),
    ],
  );
}
console.log(APLICAR ? 'APLICADO en producción.' : 'Simulacro: no se escribió nada.');
