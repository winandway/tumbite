// Recorrido de Divoox Flex de punta a punta con el conductor demo, SOLO en el sitio de pruebas
// (1 dic 2026). Hace lo mismo que la app «Mi ruta» (apps/repartidor/src/flex/MiRuta.tsx), por la API
// del servidor y sin atajos de base de datos:
//   1) deja libre al conductor demo (rutas viejas: se rechazan o se terminan por la vía normal);
//   2) arma una ruta nueva con scripts/staging/armar-ruta-flex-novi.mjs (empresa demo en Novi, 3 envíos);
//   3) aceptar, llegar al centro, escanear, salir, y por cada parada: ubicación, llegada,
//      foto de entrega (bytes reales) y «deslizar para completar» (entregar); luego cerrar la ruta.
// Sale con código 0 solo si la ruta queda «completada».
// Uso: CLAVE_DEMO="$(cat ~/.config/tumbite/clave-demo-pruebas)" node scripts/staging/recorrido-flex-novi.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
if (!process.env.CLAVE_DEMO) {
  console.error('Falta CLAVE_DEMO (la clave de las cuentas demo del sitio de pruebas).');
  process.exit(2);
}
const CLAVE = process.env.CLAVE_DEMO;
const CORREO_CONDUCTOR = 'demo.repartidor@ejemplo.com';
const B = '/datos/v1/flex/conductor/rutas';
const t0 = Date.now();
const pasos = [];
const marca = (paso, extra = '') => {
  const ms = Date.now() - t0;
  pasos.push({ paso, ms });
  console.log(`[${(ms / 1000).toFixed(1).padStart(5)}s] ${paso}${extra ? ` · ${extra}` : ''}`);
};

// PNG 1×1 real (la prueba de entrega son bytes de imagen verdaderos, no texto).
const FOTO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function api(metodo, ruta, cuerpo, token, extra = {}) {
  const esBytes = Buffer.isBuffer(cuerpo);
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': esBytes ? 'image/png' : 'application/json',
      'x-idioma': 'es',
      ...(metodo !== 'GET' ? { 'idempotency-key': crypto.randomUUID() } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : esBytes ? cuerpo : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? JSON.stringify(d)}`);
  return d;
}

let token = '';
// Entrar de nuevo cierra la sesión anterior de la cuenta (una sola sesión por cuenta).
async function entrarConductor() {
  const sesion = await api('POST', '/datos/cuentas/entrar', {
    correo: CORREO_CONDUCTOR,
    clave: CLAVE,
  });
  token = sesion.token;
  marca('sesión del conductor demo', sesion.usuario?.id ?? '');
}
const yo = (m, r, c, e) => api(m, r, c, token, e);
await entrarConductor();

const punto = (o) => ({ lat: o.lat, lng: o.lng, capturadoEn: Date.now() });

/** Recorre una ruta ya aceptada o en curso hasta cerrarla (los mismos pasos de la app). */
async function recorrer(rutaId) {
  let ruta = (await yo('GET', `${B}/${rutaId}`)).ruta;
  const centro = ruta.centro;
  if (ruta.estado === 'ofrecida' || ruta.estado === 'asignada') {
    ruta = (await yo('POST', `${B}/${rutaId}/aceptar`, {})).ruta ?? ruta;
    marca('ruta aceptada', rutaId);
    ruta = (await yo('GET', `${B}/${rutaId}`)).ruta;
  }
  if (ruta.estado === 'aceptada') {
    await yo('POST', `${B}/${rutaId}/llegada-centro`, punto(centro));
    marca('llegó al centro (en_carga)', `${centro.nombre}`);
    ruta = (await yo('GET', `${B}/${rutaId}`)).ruta;
  }
  if (ruta.estado === 'en_carga') {
    for (const p of ruta.paradas)
      for (const q of p.paquetes.filter((x) => !x.excluido && !x.cargado)) {
        // Como el escáner: el QR de la etiqueta trae «dvx:» + las 12 letras.
        await yo('POST', `${B}/${rutaId}/escanear`, {
          codigo: `dvx:${q.codigoEtiqueta}`,
          ...punto(centro),
        });
        marca('paquete cargado (escaneo)', `${q.codigoSeguimiento} -> parada ${p.orden}`);
      }
    await yo('POST', `${B}/${rutaId}/iniciar`, punto(centro));
    marca('salió a la calle (en_curso)');
    ruta = (await yo('GET', `${B}/${rutaId}`)).ruta;
  }
  if (ruta.estado !== 'en_curso') throw new Error(`La ruta quedó en «${ruta.estado}»`);

  for (const parada of [...ruta.paradas].sort((a, b) => a.orden - b.orden)) {
    if (['entregada', 'fallida', 'omitida'].includes(parada.estado)) continue;
    const gps = { lat: parada.lat, lng: parada.lng };
    const base = `${B}/${rutaId}/paradas/${parada.id}`;
    await yo('POST', `${B}/${rutaId}/ubicacion`, punto(gps));
    await yo('POST', `${base}/llegada`, punto(gps));
    marca(`parada ${parada.orden}: llegada`, parada.direccion);
    if (parada.pruebas.pin || parada.pruebas.firma)
      throw new Error(`La parada ${parada.orden} exige PIN o firma: el guion solo cubre la foto.`);
    const prueba = await yo(
      'POST',
      `${base}/prueba?tipo=foto&lat=${gps.lat}&lng=${gps.lng}`,
      FOTO_PNG,
    );
    marca(`parada ${parada.orden}: foto subida`, prueba.pruebaId);
    const r = await yo('POST', `${base}/entregar`, {
      fotoId: prueba.pruebaId,
      sinContacto: false,
      recibio: '',
      lugar: 'puerta',
      ...punto(gps),
    });
    marca(
      `parada ${parada.orden}: entregada (deslizar para completar)`,
      (r.entregados ?? []).join(','),
    );
  }
  const cierre = await yo('POST', `${B}/${rutaId}/cerrar`, {});
  marca('ruta cerrada', cierre.estado);
  return cierre;
}

// 1) Dejar libre al conductor demo por la vía normal.
const previas = (await yo('GET', B)).rutas.filter((r) =>
  ['ofrecida', 'asignada', 'aceptada', 'en_carga', 'en_curso'].includes(r.estado),
);
for (const r of previas) {
  if (['ofrecida', 'asignada', 'aceptada'].includes(r.estado)) {
    await yo('POST', `${B}/${r.id}/rechazar`, {});
    marca(`ruta previa soltada (rechazar, era «${r.estado}»)`, `${r.id} ${r.nombre}`);
  } else {
    marca(`ruta previa en «${r.estado}»: se termina por la vía normal`, r.id);
    await recorrer(r.id);
  }
}
const estado0 = await yo('GET', '/datos/repartidor/estado');
if (estado0.ocupadoEn) throw new Error(`El conductor sigue ocupado en: ${estado0.ocupadoEn}`);
marca('conductor libre');

// 2) Armar la ruta nueva con el guion existente.
const salida = execFileSync(
  process.execPath,
  [fileURLToPath(new URL('./armar-ruta-flex-novi.mjs', import.meta.url))],
  { env: process.env, encoding: 'utf8' },
);
const rutaId = /Ruta ([0-9a-f-]{36})/.exec(salida)?.[1];
if (!rutaId) throw new Error(`No pude leer el id de la ruta armada: ${salida}`);
marca('ruta nueva armada y asignada', rutaId);
// El guion de armado vuelve a entrar con esta cuenta y cierra la sesión anterior.
await entrarConductor();

// 3) Recorrerla. Flex no pasa por «Conectarme» del reparto: con una ruta asignada, el servidor responde
// «Estás haciendo un bloque de Flex. Todo lo demás está desconectado» (se comprueba aquí abajo).
const intento = await fetch(`${URL_PRUEBAS}/datos/repartidor/conectar`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  body: JSON.stringify({ conectado: true, lat: 42.4775, lng: -83.4766 }),
});
marca(
  '«Conectarme» del reparto con la ruta asignada',
  `${intento.status} (esperado 409: Flex es otro modo)`,
);
await recorrer(rutaId);

// 4) Resumen y comprobación final.
const fin = (await yo('GET', `${B}/${rutaId}`)).ruta;
console.log('\n=== RESUMEN ===');
console.log(`ruta ${fin.id} · estado final: ${fin.estado}`);
for (const p of fin.paradas)
  console.log(
    `  parada ${p.orden} ${p.id} · ${p.estado} · ${p.paquetes.map((q) => `${q.codigoSeguimiento}:${q.estado}`).join(',')}`,
  );
console.log(`tiempo total: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const libre = await yo('GET', '/datos/repartidor/estado');
console.log(`conductor ocupadoEn tras cerrar: ${libre.ocupadoEn ?? 'nada'}`);
const ok = fin.estado === 'completada' && fin.paradas.every((p) => p.estado === 'entregada');
console.log(ok ? 'RESULTADO: OK' : 'RESULTADO: FALLÓ');
process.exit(ok ? 0 : 1);
