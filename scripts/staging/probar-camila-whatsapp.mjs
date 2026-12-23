#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// C-CAMILA-FORMULARIO / C-CAMILA-DOCUMENTOS (1 dic 2026): conversación de prueba con Camila por la
// MISMA puerta de WhatsApp que usa Meta (el aviso firmado con el secreto de la app), en el SITIO DE
// PRUEBAS. La persona es un conductor de guion con un número FICTICIO (555-01xx, reservado: no es de
// nadie), así que las respuestas de Camila se guardan en su hilo pero Meta no las entrega a ninguna
// persona. Las fotos del documento y del vehículo son dibujos «EJEMPLO» que se suben a Meta como
// archivos y llegan como una foto de WhatsApp de verdad (Camila los baja de Meta).
// Uso: node scripts/staging/probar-camila-whatsapp.mjs   (deja el número y el id en stdout)
import { createHmac, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { pedirConReintento } from './pedirConReintento.mjs';
import { exigirSitioDePruebas, sql, q, dormir } from '../aceptacion/base-pruebas.mjs';

const URL = 'https://staging.tumbite.com';
const cfg = (n) => readFileSync(join(homedir(), '.config', 'tumbite', n), 'utf8').trim();
const SECRETO = cfg('meta-app-secret');
const TOKEN_META = cfg('meta-whatsapp-token');
const WABA = cfg('meta-whatsapp-waba');
const GRAPH = 'https://graph.facebook.com/v25.0';
const vuelta = Date.now().toString(36);
const NUMERO = `1248555${String(100 + randomInt(100))
  .slice(-4)
  .padStart(4, '01')}`; // 555-01xx
const CARPETA = join(tmpdir(), `camila-whatsapp-${vuelta}`);
mkdirSync(CARPETA, { recursive: true });

await exigirSitioDePruebas();

// ── La cuenta de guion (correo .test: el sitio de pruebas no le manda códigos reales) ───────────
const reg = await pedirConReintento(`${URL}/datos/cuentas/registro`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-idioma': 'es',
    'x-tumbite-app': 'repartidor/9.0.0',
  },
  body: JSON.stringify({
    nombre: 'Carlos Ejemplo',
    correo: `soporte.camila.${vuelta}@recorrido.test`,
    clave: `Cw-${vuelta}-Prueba9`,
    rol: 'repartidor',
    telefono: `+${NUMERO}`,
    idioma: 'es',
    canal: 'app',
  }),
});
const r = await reg.json();
if (reg.status !== 201)
  throw new Error(`registro: ${reg.status} ${JSON.stringify(r).slice(0, 300)}`);
const usuarioId = r.usuario.id;
await sql(
  `UPDATE usuarios SET es_prueba = 1, zona_id = NULL, lugar_pais = 'VE', correo_confirmado_en = datetime('now') WHERE id = ${q(usuarioId)}`,
);
await pedirConReintento(`${URL}/datos/camila/permiso-ia`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${r.token}` },
  body: JSON.stringify({ acepto: true }),
});
console.log('cuenta', usuarioId, 'número +' + NUMERO);

// ── El aviso de Meta, firmado ───────────────────────────────────────────────────────────────────
const [{ id: TELEFONO_ID }] = (
  await (
    await pedirConReintento(`${GRAPH}/${WABA}/phone_numbers?fields=id`, {
      headers: { authorization: `Bearer ${TOKEN_META}` },
    })
  ).json()
).data;
let n = 0;
async function escribir(mensaje) {
  const cuerpo = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: WABA,
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { phone_number_id: TELEFONO_ID },
              contacts: [{ profile: { name: 'Carlos Ejemplo' }, wa_id: NUMERO }],
              messages: [
                {
                  from: NUMERO,
                  id: `wamid.PRUEBA${vuelta}${++n}`,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  ...mensaje,
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const firma = createHmac('sha256', SECRETO).update(cuerpo).digest('hex');
  for (let i = 0; i < 3; i++) {
    const res = await pedirConReintento(`${URL}/datos/whatsapp/aviso`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${firma}` },
      body: cuerpo,
    });
    if (res.ok) break;
    console.log('aviso', res.status, (await res.text()).slice(0, 120));
    await dormir(3000);
  }
  await dormir(1500);
  const [u] = await sql(
    `SELECT m.texto FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id
     WHERE p.usuario_id = ${q(usuarioId)} AND m.autor = 'camila' ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 1`,
  );
  return String(u?.texto ?? '');
}
const decir = async (texto) => {
  const resp = await escribir({ type: 'text', text: { body: texto } });
  console.log(`\n» ${texto}\n${resp}`);
  return resp;
};

// ── 1. Formato: varias preguntas juntas ─────────────────────────────────────────────────────────
await decir(
  'Hola Camila, buenas tardes. Quiero trabajar con Divoox en mi moto. ¿Cómo funciona? ¿Cuánto se gana? ¿Qué necesito para empezar?',
);

// ── 2. Postulación a Gerente de Zona ────────────────────────────────────────────────────────────
const RESPUESTAS = [
  [/Quisiste decir/i, 'sí'],
  [/nombre/i, 'Carlos Ejemplo'],
  [/documento/i, 'V12345678'],
  [/correo/i, `carlos.ejemplo.${vuelta}@gmail.com`],
  [/celular/i, `+${NUMERO}`],
  [/país/i, 'Venezuela'],
  [/ciudad o zona/i, 'El Vigía'],
  [/dirección|dónde queda/i, 'Avenida Bolívar, El Vigía'],
  [/local u oficina/i, 'sí'],
  [/dedicas/i, 'Tengo una tienda de repuestos de motos.'],
  [/experiencia/i, 'Coordino un grupo de ocho mototaxistas desde hace cuatro años.'],
  [/horas al día/i, '4'],
  [/conseguirías/i, 'Con los mototaxistas de la plaza y los clientes de mi tienda.'],
  [/cuáles|nombres de las líneas/i, 'Línea Los Andes y Línea El Centro.'],
  [/líneas de taxi/i, 'sí'],
  [/redes sociales/i, 'no'],
  [/Por qué/i, 'Quiero que mi ciudad tenga un servicio serio y crecer con Divoox.'],
  [/Términos/i, 'sí'],
];
async function seguir(primera, fin) {
  let resp = await decir(primera);
  for (let i = 0; i < 30 && !fin.test(resp); i++) {
    const foco = resp.split('\n').find((l) => /[¿?]/.test(l)) ?? resp;
    const par = RESPUESTAS.find(([re]) => re.test(foco));
    if (!par) throw new Error(`no sé qué contestar a: ${resp}`);
    resp = await decir(par[1]);
  }
  return resp;
}
await seguir('quiero ser gerente de zona', /divoox\.com\/zone-managers|Ya recibimos/);

// ── 3. Mi ficha: ciudad y vehículo ──────────────────────────────────────────────────────────────
const letra = () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[randomInt(23)];
const PLACA = `${letra()}${letra()}${randomInt(10)}${letra()}${randomInt(10)}${randomInt(10)}${letra()}`;
RESPUESTAS.unshift(
  [/ciudad/i, 'El Vigía'],
  [/moto o carro/i, 'moto'],
  [/marca/i, 'Yamaha'],
  [/modelo/i, 'YBR 125'],
  [/color/i, 'Rojo'],
  [/año/i, '2021'],
  [/placa/i, PLACA],
);
const ficha = await seguir('quiero completar mis datos', /Quedó guardado|ya tiene esos datos/);

// ── 4. Documentos por WhatsApp ──────────────────────────────────────────────────────────────────
const marco = (cuerpo, w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${cuerpo}</svg>`;
const DIBUJOS = {
  doc_frente: marco(
    `<rect width="1000" height="630" rx="36" fill="#e8eef5"/><rect x="40" y="40" width="920" height="90" rx="14" fill="#1f4d69"/>
     <text x="70" y="100" font-family="Arial" font-size="40" font-weight="700" fill="#fff">DOCUMENTO DE IDENTIDAD</text>
     <text x="930" y="100" font-family="Arial" font-size="34" font-weight="700" fill="#f4c542" text-anchor="end">EJEMPLO</text>
     <rect x="70" y="170" width="250" height="320" rx="16" fill="#cfd6dd"/><circle cx="195" cy="290" r="70" fill="#9aa6b2"/>
     <text x="370" y="230" font-family="Arial" font-size="34" fill="#333">NOMBRE: CARLOS EJEMPLO</text>
     <text x="370" y="300" font-family="Arial" font-size="34" fill="#333">N.º V-00.000.000</text>
     <text x="370" y="370" font-family="Arial" font-size="34" fill="#333">NACIMIENTO: 01/01/1990</text>`,
    1000,
    630,
  ),
  foto_frente: marco(
    `<rect width="1000" height="750" fill="#dfe7ee"/><rect y="560" width="1000" height="190" fill="#9aa3ab"/>
     <circle cx="300" cy="540" r="110" fill="#222"/><circle cx="300" cy="540" r="50" fill="#777"/>
     <circle cx="720" cy="540" r="110" fill="#222"/><circle cx="720" cy="540" r="50" fill="#777"/>
     <path d="M300 540 L430 360 L640 360 L720 540 Z" fill="#c8102e"/><rect x="420" y="300" width="220" height="70" rx="20" fill="#111"/>
     <rect x="440" y="400" width="150" height="70" rx="8" fill="#fff" stroke="#111" stroke-width="5"/>
     <text x="515" y="448" font-family="Arial" font-size="34" font-weight="700" fill="#111" text-anchor="middle">${PLACA}</text>
     <text x="960" y="60" font-family="Arial" font-size="34" font-weight="700" fill="#c20a1a" text-anchor="end">EJEMPLO</text>`,
    1000,
    750,
  ),
  foto_placa: marco(
    `<rect width="900" height="500" fill="#555"/><rect x="100" y="110" width="700" height="280" rx="24" fill="#fff" stroke="#111" stroke-width="10"/>
     <text x="450" y="170" font-family="Arial" font-size="40" font-weight="700" fill="#1f4d69" text-anchor="middle">VENEZUELA</text>
     <text x="450" y="320" font-family="Arial" font-size="130" font-weight="700" fill="#111" text-anchor="middle">${PLACA}</text>
     <text x="860" y="470" font-family="Arial" font-size="30" font-weight="700" fill="#f4c542" text-anchor="end">EJEMPLO</text>`,
    900,
    500,
  ),
};
const nav = await chromium.launch();
const fotos = new Map();
try {
  const p = await nav.newPage();
  for (const [campo, svg] of Object.entries(DIBUJOS)) {
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
    await p.setViewportSize({ width: Number(w), height: Number(h) });
    await p.setContent(`<body style="margin:0">${svg}</body>`);
    const bytes = await p.screenshot({ type: 'jpeg', quality: 88 });
    fotos.set(campo, bytes);
    writeFileSync(join(CARPETA, `${campo}.jpg`), bytes);
  }
} finally {
  await nav.close();
}
async function subirAMeta(bytes) {
  const f = new FormData();
  f.append('messaging_product', 'whatsapp');
  f.append('type', 'image/jpeg');
  f.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'foto.jpg');
  const res = await pedirConReintento(`${GRAPH}/${TELEFONO_ID}/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN_META}` },
    body: f,
  });
  const d = await res.json();
  if (!d.id) throw new Error(`Meta no guardó la foto: ${JSON.stringify(d).slice(0, 200)}`);
  return d.id;
}
let pide = /Mándame/.test(ficha) ? ficha : await decir('quiero mandar mis documentos');
for (let i = 0; i < 5 && /Mándame/.test(pide); i++) {
  const campo = /cédula|documento de identidad/.test(pide)
    ? 'doc_frente'
    : /cerca de la placa/.test(pide)
      ? 'foto_placa'
      : 'foto_frente';
  const id = await subirAMeta(fotos.get(campo));
  pide = await escribir({ type: 'image', image: { id, mime_type: 'image/jpeg' } });
  console.log(`\n» (foto: ${campo})\n${pide}`);
}

const [k] = await sql(
  `SELECT estado, doc_frente IS NOT NULL AS doc FROM kyc WHERE usuario_id = ${q(usuarioId)}`,
);
const docs = await sql(
  `SELECT d.tipo, d.estado FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ${q(usuarioId)}`,
);
const [post] = await sql(
  `SELECT id, nombre, zona, estado FROM postulaciones_gerente WHERE celular LIKE ${q(`%${NUMERO}`)} ORDER BY creado_en DESC LIMIT 1`,
);
console.log(
  '\nRESULTADO',
  JSON.stringify({ usuarioId, numero: NUMERO, placa: PLACA, kyc: k, docs, postulacion: post }),
);
writeFileSync(
  join(CARPETA, 'resultado.json'),
  JSON.stringify({ usuarioId, numero: NUMERO, postulacion: post }),
);
console.log('carpeta', CARPETA);
