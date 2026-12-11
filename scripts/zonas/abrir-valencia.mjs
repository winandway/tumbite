// C-ZONA-VALENCIA (6 dic 2026, Richard por Gerencia) — Venezuela. Abre la zona de Valencia (estado
// Carabobo) como se abrieron Ciudad Guayana y El Vigía, con el plan de
// apps/servidor/src/zonas/aperturaZona.ts y los datos de apps/servidor/src/zonas/datosValencia.ts.
// Todo es idempotente: correrlo dos veces no duplica nada.
//
// La zona queda activa y probada, pero SIN recibir conductores hasta que tenga su contacto de pánico
// (C-ZONA-SIN-PANICO-SIN-CONDUCTORES). El día que José Martínez tenga celular, el paso «activar» crea o
// vincula su cuenta, lo nombra Gerente de Zona (su equipo, sin código para los conductores: entran solos
// a su equipo), pone su contacto de pánico, enciende los cupos de campaña y abre la zona a conductores.
//
// Uso (Node 24 o más nuevo; «--disable-warning=MODULE_TYPELESS_PACKAGE_JSON» calla el aviso de Node al
// leer los .ts del servidor):
//   node scripts/zonas/abrir-valencia.mjs --ensayo   (con «--zona maracay» abre Maracay)
//       → solo LEE producción (SELECT) y lista qué haría cada paso: [nuevo] o [ya está]
//   AUTORIZACION_RICHARD="…sus palabras…" node scripts/zonas/abrir-valencia.mjs
//       → aplica la apertura y comprueba el resultado
//   node scripts/zonas/abrir-valencia.mjs activar --celular +58… --ensayo
//   AUTORIZACION_RICHARD="…" node scripts/zonas/abrir-valencia.mjs activar --celular +58…
//       → el paso único de activación (lo atiende el servidor en su vuelta del minuto)
//
// La llave de la base sale del llavero de la Mac; nunca se imprime.
import { execSync } from 'node:child_process';
import {
  planActivacion,
  planApertura,
  verificacion,
} from '../../apps/servidor/src/zonas/aperturaZona.ts';
import { DATOS_MARACAY, MODELO_MARACAY } from '../../apps/servidor/src/zonas/datosMaracay.ts';
import {
  DATOS_VALENCIA as DATOS_DE_VALENCIA,
  MODELO_VALENCIA as MODELO_DE_VALENCIA,
} from '../../apps/servidor/src/zonas/datosValencia.ts';

const args = process.argv.slice(2);
// C-ZONA-MARACAY (8 dic 2026): «--zona maracay» abre Maracay con el mismo plan (modelo: Valencia).
const ZONAS = {
  valencia: [DATOS_DE_VALENCIA, MODELO_DE_VALENCIA],
  maracay: [DATOS_MARACAY, MODELO_MARACAY],
};
const iz = args.indexOf('--zona');
const cual = iz >= 0 ? String(args[iz + 1] ?? '').toLowerCase() : 'valencia';
if (!Object.hasOwn(ZONAS, cual)) {
  console.error(`Zona desconocida: ${cual}. Sirven: ${Object.keys(ZONAS).join(', ')}.`);
  process.exit(2);
}
const [DATOS_VALENCIA, MODELO_VALENCIA] = cual === 'maracay' ? ZONAS.maracay : ZONAS.valencia;
const ENSAYO = args.includes('--ensayo');
const ACTIVAR = args[0] === 'activar';
const AUTORIZACION = (process.env.AUTORIZACION_RICHARD ?? '').trim();
if (!ENSAYO && AUTORIZACION.length < 10) {
  console.error(
    'Para escribir hace falta AUTORIZACION_RICHARD con sus palabras. Para solo mirar: --ensayo.',
  );
  process.exit(2);
}

const LLAVE = execSync(
  'security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite -w',
)
  .toString()
  .trim();
// El servicio de la base frena a 120 llamadas por minuto: una cada 600 ms.
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function sql(consulta, params = []) {
  // En el ensayo, solo lecturas: cualquier otra cosa se niega antes de salir de la Mac.
  if (ENSAYO && !/^\s*select\b/i.test(consulta)) throw new Error('el ensayo solo lee (SELECT)');
  await espera(600);
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`base: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return { filas: d.resultado.results ?? [], cambios: Number(d.resultado.meta?.changes ?? 0) };
}
const leer = async (consulta, params) => (await sql(consulta, params)).filas;

const Z = DATOS_VALENCIA.id;

async function apertura() {
  const tarifas = await leer('SELECT * FROM tarifas_viaje WHERE zona_id = ? AND activa = 1', [
    MODELO_VALENCIA,
  ]);
  if (tarifas.length < 2) throw new Error(`${MODELO_VALENCIA} no tiene sus dos tarifas activas`);
  const porServicio = Object.fromEntries(tarifas.map((t) => [t.servicio_id, t]));
  const pasos = planApertura(DATOS_VALENCIA, {
    modelo: MODELO_VALENCIA,
    columnasTarifa: Object.keys(tarifas[0]),
    tarifas: { moto: porServicio.moto, carro: porServicio.carro },
  });
  console.log(
    `${ENSAYO ? 'ENSAYO (solo lectura)' : 'APERTURA'} de ${Z} con ${pasos.length} pasos, modelo ${MODELO_VALENCIA}.`,
  );
  // Las tablas de los cupos de campaña nacen con la publicación del código (schema.sql): sin ellas no
  // se escribe nada; el ensayo lo dice y sigue.
  const tablasListas = await leer('SELECT COUNT(*) AS n FROM campana_cupos').then(
    () => true,
    (e) => {
      if (/no such table/i.test(String(e))) return false;
      throw e;
    },
  );
  if (!tablasListas) {
    if (!ENSAYO)
      throw new Error(
        'Producción todavía no tiene la tabla de cupos de campaña: publica el código primero.',
      );
    console.log(
      'Aviso: producción todavía no tiene la tabla de cupos de campaña (llega al publicar).',
    );
  }
  let nuevos = 0;
  let hechos = 0;
  for (const [i, p] of pasos.entries()) {
    const sinTabla = !tablasListas && /campana_cupos/.test(p.sql);
    const ya =
      p.hecho && !sinTabla
        ? Number((await leer(p.hecho.sql, p.hecho.params))[0]?.n ?? 0) > 0
        : false;
    if (ya) hechos++;
    else nuevos++;
    if (ENSAYO) {
      const marca = ya ? 'ya está' : sinTabla ? 'nuevo, tras publicar' : 'nuevo';
      console.log(`${String(i + 1).padStart(3)}. [${marca}] ${p.que}`);
      continue;
    }
    const r = await sql(p.sql, p.params);
    console.log(`${String(i + 1).padStart(3)}. ${p.que} → ${r.cambios} fila(s)`);
  }
  console.log(`Pasos nuevos: ${nuevos}. Ya hechos: ${hechos}.`);
  if (ENSAYO) {
    console.log('Ensayo: no se escribió nada.');
    return;
  }
  await comprobar();
}

async function comprobar() {
  let mal = 0;
  for (const v of verificacion(DATOS_VALENCIA)) {
    const n = Number((await leer(v.sql, v.params))[0]?.n ?? 0);
    const ok = n >= v.minimo;
    if (!ok) mal++;
    console.log(`${ok ? 'bien' : 'MAL '} ${v.que}: ${n} (mínimo ${v.minimo})`);
  }
  if (mal) throw new Error(`${mal} comprobaciones fallaron`);
  console.log('Apertura comprobada.');
}

async function activar() {
  const i = args.indexOf('--celular');
  const celular = i >= 0 ? (args[i + 1] ?? '') : '';
  const nombre = DATOS_VALENCIA.responsableNombre;
  const [paso] = planActivacion(Z, nombre, celular);
  const zona = await leer('SELECT id, activa, responsable_telefono FROM zonas WHERE id = ?', [Z]);
  if (!zona.length) throw new Error(`${Z} todavía no está abierta: corre primero la apertura`);
  console.log(`${ENSAYO ? 'ENSAYO' : 'ACTIVACIÓN'}: ${paso.que}`);
  console.log(`Contacto de pánico hoy: ${zona[0].responsable_telefono ? 'sí' : 'no'}.`);
  if (ENSAYO) {
    console.log('Ensayo: no se escribió nada.');
    return;
  }
  await sql(paso.sql, paso.params);
  console.log('Pedido escrito. El servidor lo atiende en su vuelta del minuto…');
  for (let n = 0; n < 30; n++) {
    await espera(10_000);
    const pend = await leer('SELECT COUNT(*) AS n FROM config WHERE clave = ?', [
      `zona_activar:${Z}`,
    ]);
    if (Number(pend[0]?.n ?? 0) > 0) continue;
    const fallo = await leer(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'zona.activar_fallo' AND objeto = ? AND creado_en > datetime('now', '-10 minutes') ORDER BY id DESC LIMIT 1",
      [`zona:${Z}`],
    );
    if (fallo.length) throw new Error(`no se activó: ${fallo[0].despues_json}`);
    const g = await leer(
      `SELECT g.id, e.codigo, (SELECT COUNT(*) FROM campana_cupos k WHERE k.zona_id = g.zona_id AND k.encendido = 1) AS cupos
         FROM gerentes_zona g JOIN equipos e ON e.id = g.equipo_id WHERE g.zona_id = ? AND g.fin_en IS NULL`,
      [Z],
    );
    if (!g.length) throw new Error('el pedido se atendió pero no hay Gerente activo');
    console.log(
      `Activada: Gerente nombrado (equipo ${g[0].codigo}), ${g[0].cupos} cupos de campaña encendidos, zona abierta a conductores.`,
    );
    return;
  }
  throw new Error('el servidor no atendió el pedido en cinco minutos: revisa el reloj');
}

try {
  if (ACTIVAR) await activar();
  else await apertura();
} catch (e) {
  console.error(String(e?.message ?? e));
  process.exit(1);
}
