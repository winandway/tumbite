#!/usr/bin/env node
// C-CAMILA-PROBLEMAS (24 dic 2026): ensayo de punta a punta de «Problemas repetidos» — todos los países.
// SOLO contra un sitio de pruebas (local, vista previa de la rama o el sitio de pruebas compartido): usa
// la puerta interna de diagnóstico, que en producción no existe. Todo lo sembrado es INVENTADO.
//
// Qué comprueba:
//  1. Tres conductores de Venezuela con el mismo problema, resuelto por el equipo y confirmado, se
//     agrupan en UN problema y su solución queda propuesta, sin datos de nadie.
//  2. Tres cuentas con un problema de dinero se cuentan, pero no se aprende nada de ellas.
//  3. Aprobada la solución, Camila la contesta en un caso nuevo por la web, por WhatsApp y por correo.
//  4. A un conductor de otro país no se la da, y un mensaje de dinero no lo contesta con ella.
//
// Uso (el análisis necesita que el sitio tenga proveedor de IA; sin él, el guion lo dice y para):
//   URL_PRUEBAS=http://localhost:8797 RELOJ_SECRETO=… META_APP_SECRET=… GERENTE_SECRETO=… \
//     node scripts/staging/probar-camila-problemas.mjs
// Sin META_APP_SECRET o sin GERENTE_SECRETO, ese canal se salta y se dice.
import { readFileSync } from 'node:fs';
import { pedirConReintento } from './pedirConReintento.mjs';
import { createHash, createHmac } from 'node:crypto';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const SECRETO = process.env.RELOJ_SECRETO ?? '';
const META = process.env.META_APP_SECRET ?? '';
const GERENTE = process.env.GERENTE_SECRETO ?? '';
if (
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$|^https:\/\/(staging\.tumbite\.com|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  )
) {
  console.error('PARADA: URL_PRUEBAS tiene que ser un sitio de pruebas.');
  process.exit(2);
}
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(2);
}

const V = Date.now().toString(36);
const CENTRAL = String(200 + (Date.now() % 700));
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function pedir(ruta, { cuerpo, cabeceras = {}, crudo } = {}) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-idioma': 'es', ...cabeceras },
    body: crudo ?? JSON.stringify(cuerpo ?? {}),
  });
  return { estado: r.status, d: await r.json().catch(() => ({})) };
}
async function sql(consulta) {
  const r = await pedir('/datos/interno/diagnostico/sql', {
    cuerpo: { sql: consulta },
    cabeceras: { 'x-reloj-secreto': SECRETO },
  });
  if (r.estado !== 200) throw new Error(`sql ${r.estado}: ${JSON.stringify(r.d).slice(0, 200)}`);
  return r.d.results ?? [];
}
const pasos = [];
function exigir(cond, texto) {
  if (!cond) throw new Error(`FALLA: ${texto}`);
  pasos.push(texto);
  console.log(`  bien · ${texto}`);
}

// ── Personas de guion (correos de un dominio que no puede existir, celulares 555 de mentira) ─────
let n = 0;
async function persona({ pais = 'VE', rol = 'repartidor', nombre }) {
  n++;
  const id = `zz-prob-${V}-${n}`;
  const correo = `problemas.${V}.${n}@robots.invalid`;
  // 555-01xx es un rango reservado: no es de nadie. La central cambia en cada vuelta para no chocar.
  const telefono = `+1${CENTRAL}55501${String(n).padStart(2, '0')}`;
  await sql(
    `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, es_prueba) VALUES (${q(id)}, ${q(correo)}, ${q(nombre)}, ${q(rol)}, '-', 1)`,
  );
  await sql(
    `INSERT INTO camila_personas (id, usuario_id, correo, telefono, nombre, idioma, pais) VALUES (${q(id)}, ${q(id)}, ${q(correo)}, ${q(telefono)}, ${q(nombre)}, 'es', ${q(pais)})`,
  );
  return { id, correo, telefono, nombre };
}
/** Un caso cerrado hace cinco días, con su conversación por WhatsApp. */
async function caso(p, lineas) {
  const id = `zz-caso-${V}-${++n}`;
  await sql(
    `INSERT INTO camila_casos (id, persona_id, resumen, motivo, estado, creado_en, cerrado_en, cerrado_por)
     VALUES (${q(id)}, ${q(p.id)}, 'x', 'ayuda', 'cerrado', datetime('now', '-5 days', '-3 hours'), datetime('now', '-5 days'), 'equipo')`,
  );
  let i = 0;
  for (const [autor, texto] of lineas) {
    i++;
    await sql(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES (${q(`${id}-m${i}`)}, ${q(p.id)}, 'whatsapp', ${q(autor)}, ${q(texto)}, datetime('now', '-5 days', '-3 hours', '+${i} minutes'))`,
    );
  }
}
const ultima = async (p) =>
  (
    await sql(
      `SELECT texto, COALESCE(herramienta, '') herramienta FROM camila_mensajes WHERE persona_id = ${q(p.id)} AND autor = 'camila' ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
  )[0] ?? { texto: '', herramienta: '' };

console.log(`Ensayo de problemas repetidos en ${URL_PRUEBAS} (vuelta ${V})`);

// ── 1. Se siembra ───────────────────────────────────────────────────────────────────────
const NOMBRES = ['Ramiro Quintanilla', 'Dalmiro Urdaneta', 'Belkis Colmenares'];
const DECIRES = [
  'Buenas, soy Ramiro Quintanilla, mi placa es AB123CD. No me suena la oferta cuando llega un viaje, la veo tarde.',
  'Hola, me llegan los viajes pero no suena la oferta, no escucho nada. Mi celular es 0414-5550134.',
  'Buenas tardes. La oferta de viaje llega sin sonido, no suena, y se me pasan los viajes.',
];
for (let i = 0; i < 3; i++) {
  const p = await persona({ nombre: NOMBRES.at(i) });
  await caso(p, [
    ['persona', DECIRES.at(i)],
    [
      'equipo',
      `Hola ${NOMBRES.at(i).split(' ')[0]}. Abre los Ajustes de tu celular, entra a Notificaciones, busca Divoox Driver y activa el sonido. Después abre la app y toca «Probar timbre».`,
    ],
    ['persona', 'Listo, ya me suena. Muchas gracias.'],
  ]);
}
for (let i = 0; i < 3; i++) {
  const p = await persona({ nombre: ['Yorman Altuve', 'Greisy Mendoza', 'Leomar Pirela'].at(i) });
  await caso(p, [
    ['persona', 'Hice una recarga de 20 dólares por pago móvil y no aparece en mi saldo.'],
    ['equipo', 'Ya revisamos tu pago y lo acreditamos en tu saldo.'],
    ['persona', 'Gracias, ya lo veo.'],
  ]);
}
console.log('Sembrado: seis conversaciones cerradas inventadas.');

// ── 2. El análisis, por el reloj ────────────────────────────────────────────────────────
const mios = `id IN (SELECT problema_id FROM camila_problema_casos WHERE origen_id LIKE ${q(`zz-caso-${V}-%`)})`;
let vistos = 0;
for (let vuelta = 0; vuelta < 14 && vistos < 6; vuelta++) {
  // En un sitio de pruebas no se esperan los cinco minutos entre pasadas.
  await sql(
    "UPDATE config SET valor = json_set(valor, '$.ultima', '') WHERE clave = 'camila_problemas'",
  );
  const r = await pedir('/datos/reloj', { cabeceras: { 'x-reloj-secreto': SECRETO } });
  if (r.estado !== 200) throw new Error(`reloj ${r.estado}`);
  await dormir(20_000);
  vistos = Number(
    (
      await sql(
        `SELECT COUNT(*) n FROM camila_problema_casos WHERE origen_id LIKE ${q(`zz-caso-${V}-%`)}`,
      )
    )[0]?.n ?? 0,
  );
  console.log(`  vuelta ${vuelta + 1}: ${vistos} de 6 conversaciones revisadas`);
  if (vistos < 6) await dormir(45_000);
}
if (vistos < 6) {
  const [g] = await sql(
    "SELECT valor FROM config WHERE clave = 'camila_problemas' UNION ALL SELECT 'sin avance' LIMIT 1",
  );
  console.error(
    `PARADA: el análisis no revisó las seis (¿el sitio no tiene proveedor de IA o gastó su parte?). Avance: ${String(g?.valor).slice(0, 300)}`,
  );
  process.exit(1);
}
const problemas = await sql(
  `SELECT id, tema, pais, papel, titulo_es, frases, sensible, veces, cuentas, confirmados, estado, respuesta_es, respuesta_en FROM camila_problemas WHERE ${mios} ORDER BY sensible, cuentas DESC`,
);
console.log(
  problemas
    .map(
      (p) =>
        `  · ${p.titulo_es} [${p.pais} · ${p.papel}] cuentas ${p.cuentas}, estado ${p.estado}${p.sensible ? ', sensible' : ''}`,
    )
    .join('\n'),
);
const sonido = problemas.find((p) => !p.sensible && Number(p.cuentas) >= 3);
exigir(
  Boolean(sonido),
  'las tres conversaciones del sonido quedaron agrupadas en un solo problema',
);
exigir(
  sonido.pais === 'VE' && sonido.papel === 'conductor',
  'el problema dice su país y su tipo de usuario',
);
// En una base donde este ensayo ya corrió, la solución viene aprobada de la vuelta anterior.
const yaAprobada = sonido.estado === 'aprobada';
exigir(
  (sonido.estado === 'propuesta' || yaAprobada) && String(sonido.respuesta_es).length > 20,
  yaAprobada
    ? 'la solución confirmada sigue aprobada desde la vuelta anterior (el análisis no la tocó)'
    : 'la solución confirmada quedó propuesta, sin usarse',
);
const guardado = JSON.stringify(sonido);
exigir(
  !/Ramiro|Quintanilla|Dalmiro|Urdaneta|Belkis|Colmenares|AB123CD|5550134|0414/i.test(guardado),
  'lo guardado no lleva nombres, placa ni celular de nadie',
);
const dinero = problemas.filter((p) => Number(p.sensible) === 1);
exigir(dinero.length > 0, 'el problema de dinero se contó');
exigir(
  dinero.every((p) => p.estado === 'sin' && !p.respuesta_es),
  'del problema de dinero no se aprendió ninguna solución',
);

// ── 3. El equipo aprueba (la pantalla y su ruta las prueba el recorrido; aquí, lo mismo en la base) ─
await sql(
  `UPDATE camila_problemas SET estado = 'aprobada', decidido_por = 'guion', decidido_en = datetime('now') WHERE id = ${q(sonido.id)} AND estado = 'propuesta'`,
);
console.log('Aprobada la solución del sonido.');
const PREGUNTA = 'Hola, no suena la oferta cuando me llega un viaje, ¿qué hago?';
const esLaSolucion = (m) => m.herramienta === `solucion:${sonido.id}`;

// Web
const pWeb = await persona({ nombre: 'Conductor Web' });
// La web manda con el primer mensaje la marca de la línea que la persona ve debajo de la casilla.
const lineaIa = /VERSION_LINEA_IA = '([^']+)'/.exec(
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija del propio repositorio
  readFileSync(
    new URL('../../packages/compartido/src/permisoIaPorPlataforma.ts', import.meta.url),
    'utf8',
  ),
)?.[1];
// Su sesión de guion: la guarda el servidor por la huella del token, como una sesión de verdad.
const token = `zz-ses-${V}-${'x'.repeat(24)}`;
await sql(
  `INSERT INTO sesiones (id, usuario_id, expira_en, papel) VALUES (${q(createHash('sha256').update(token).digest('hex'))}, ${q(pWeb.id)}, datetime('now', '+1 hour'), 'repartidor')`,
);
if (token) {
  const r = await pedir('/datos/camila/mensaje', {
    cuerpo: { texto: PREGUNTA, canal: 'web', avisoIa: `${lineaIa}/web` },
    cabeceras: { authorization: `Bearer ${token}` },
  });
  exigir(r.estado === 200, `la web aceptó el mensaje (${r.estado} ${r.d.error ?? ''})`);
  exigir(esLaSolucion(await ultima(pWeb)), 'por la WEB, Camila contestó con la solución aprobada');
} else console.log('  SALTADO: la web (sin sesión de guion).');

// WhatsApp, por la misma puerta firmada que usa Meta
if (META) {
  const pWa = await persona({ nombre: 'Conductor WhatsApp' });
  const escribir = async (p, texto, k) => {
    const numero = p.telefono.replace('+', '');
    const crudo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'guion',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: 'guion' },
                contacts: [{ profile: { name: p.nombre }, wa_id: numero }],
                messages: [
                  {
                    from: numero,
                    id: `wamid.PROB${V}${k}`,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: texto },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const firma = createHmac('sha256', META).update(crudo).digest('hex');
    const r = await pedir('/datos/whatsapp/aviso', {
      crudo,
      cabeceras: { 'x-hub-signature-256': `sha256=${firma}` },
    });
    if (r.estado !== 200) throw new Error(`whatsapp ${r.estado}`);
    await dormir(4000);
    return ultima(p);
  };
  exigir(
    esLaSolucion(await escribir(pWa, PREGUNTA, 1)),
    'por WHATSAPP, Camila contestó con la solución aprobada',
  );
  // Otro país: la solución de Venezuela no se le da.
  const pUs = await persona({ nombre: 'Driver Novi', pais: 'US' });
  exigir(
    !esLaSolucion(await escribir(pUs, PREGUNTA, 2)),
    'a un conductor de OTRO país no le dio la solución de Venezuela',
  );
  // Dinero: aunque nombre el sonido, no contesta sola con la solución.
  const pDin = await persona({ nombre: 'Conductor Dinero' });
  exigir(
    !esLaSolucion(
      await escribir(
        pDin,
        'No suena la oferta y además me cobraron de más, quiero mi reembolso del saldo.',
        3,
      ),
    ),
    'un mensaje que toca DINERO no lo contestó con la solución',
  );
} else console.log('  SALTADO: WhatsApp (falta META_APP_SECRET).');

// Correo
if (GERENTE) {
  const pCo = await persona({ nombre: 'Conductor Correo' });
  // Por correo, la solución es solo para el dueño CONFIRMADO de la cuenta (a un correo sin confirmar
  // Camila lo atiende como a un visitante: no sabe su país ni si es conductor).
  await sql(`UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ${q(pCo.id)}`);
  const r = await pedir('/datos/gerente/camila/correo', {
    cuerpo: {
      de: pCo.correo,
      nombre: pCo.nombre,
      asunto: 'No suena la oferta',
      texto: PREGUNTA,
      messageId: `<prob-${V}@robots.invalid>`,
      autenticado: true,
    },
    cabeceras: { authorization: `Bearer ${GERENTE}` },
  });
  exigir(r.estado === 200, `el correo entró (${r.estado} ${r.d.error ?? ''})`);
  await dormir(3000);
  exigir(esLaSolucion(await ultima(pCo)), 'por CORREO, Camila contestó con la solución aprobada');
} else console.log('  SALTADO: correo (falta GERENTE_SECRETO).');

const [fin] = await sql(
  `SELECT usos, fallos, estado FROM camila_problemas WHERE id = ${q(sonido.id)}`,
);
console.log(
  `\nSolución del sonido: usada ${fin.usos} veces, ${fin.fallos} fallos, estado ${fin.estado}.`,
);
console.log(`ENSAYO EN VERDE: ${pasos.length} comprobaciones.`);
