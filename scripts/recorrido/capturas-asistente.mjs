// Capturas REALES del asistente de la búsqueda para Docs (C-ASISTENTE-BUSQUEDA, 14 dic 2026) — todos
// los países. Contra el servidor LOCAL del recorrido (.recorrido, armado con
// scripts/recorrido/preparar.mjs y encendido con wrangler dev), con la app web real del pasajero. NO
// toca el sitio de pruebas ni producción.
//
// El caso real: un viaje en Carro, un solo carro conectado que ya lo rechazó y motos conectadas cerca.
// A los 25 segundos la búsqueda muestra el mensaje de Camila con «Pedir moto» y su precio. Sin llave del
// modelo en este servidor: sale el mensaje fijo (el mismo que ve el pasajero si el modelo falla).
// Por idioma (C-CAPTURAS-POR-IDIOMA): español en una ciudad de habla hispana e inglés en Novi, con
// direcciones neutras (C-DOCS-SIN-DATOS-REALES).
// Guarda las originales en docs/capturas/recorrido/espera-asistente-<idioma>.png; `npm run
// recorrido:docs` las pasa a apps/panel/public/docs/recorrido-espera-asistente-*.webp.
// Uso: PUERTO_RECORRIDO=8797 node scripts/recorrido/capturas-asistente.mjs (SOLO_IDIOMA=es|en)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = process.env.PUERTO_RECORRIDO
  ? `http://localhost:${process.env.PUERTO_RECORRIDO}`
  : DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const ID = Date.now().toString(36);

const LUGARES = {
  es: {
    pais: 'VE',
    ciudad: {
      id: 'VE-MER-ELVIGIA',
      nombre: 'El Vigía',
      lat: 8.6219,
      lng: -71.6506,
      radioKm: 15,
      zonaHoraria: 'America/Caracas',
    },
    origen: { lat: 8.6219, lng: -71.6506, direccion: 'Plaza central' },
    destino: { lat: 8.6195, lng: -71.6585, direccion: 'Terminal de pasajeros' },
    tarifas: {
      carro: { base: 150, porKm: 70, porMinuto: 12, minimo: 300 },
      moto: { base: 80, porKm: 40, porMinuto: 6, minimo: 150 },
    },
    cliente: 'Pasajero de prueba',
  },
  en: {
    pais: 'US',
    ciudad: {
      id: 'US-MI-NOVI',
      nombre: 'Novi',
      lat: 42.4806,
      lng: -83.4755,
      radioKm: 25,
      zonaHoraria: 'America/Detroit',
    },
    origen: { lat: 42.4915, lng: -83.4706, direccion: 'Main Street Plaza' },
    destino: { lat: 42.4712, lng: -83.4745, direccion: 'Civic Center' },
    tarifas: {
      carro: { base: 300, porKm: 110, porMinuto: 20, minimo: 800 },
      moto: { base: 200, porKm: 70, porMinuto: 12, minimo: 500 },
    },
    cliente: 'Jamie Lee',
  },
};

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}, intento = 1) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      // Servidor local: cada llamada desde otra dirección, para no chocar con el límite de intentos.
      'cf-connecting-ip': `10.84.${100 + (Math.floor(++ip / 250) % 100)}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 429 && intento < 4) {
    await new Promise((x) => setTimeout(x, 15_000));
    return pedir(metodo, ruta, cuerpo, token, extra, intento + 1);
  }
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
let cuentas = 0;
const cuenta = async (rol, nombre) => {
  const correo = `asistente.${rol}.${ID}.${++cuentas}@recorrido.test`;
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: DATOS.clave,
    rol: rol === 'admin' ? 'cliente' : rol,
  });
  await sql(
    `UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE correo = '${correo}'`,
  );
  return { token: r.token, id: r.usuario.id };
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const clave = () => `capturas-asistente-${Date.now().toString(36)}-${++ip}`;

const admin = await cuenta('admin', 'Soporte Asistente');
await sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.id}'`);

/** Carro y Moto encendidos en la ciudad con su tarifa (solo en este servidor local). */
async function abrirCiudad(M) {
  const c = M.ciudad;
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${c.id}', '${c.nombre}', '${M.pais}', 'USD', '${c.zonaHoraria}', ${c.lat}, ${c.lng}, ${c.radioKm}, 1)`,
  );
  for (const servicio of ['carro', 'moto']) {
    await sql(
      `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('${servicio}', 1)`,
    );
    await sql(`UPDATE servicios SET estado = 'disponible' WHERE id = '${servicio}'`);
    await sql(
      `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('${servicio}', '${c.id}', 'disponible')
       ON CONFLICT DO UPDATE SET estado = 'disponible'`,
    );
    await pedir(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio,
        zona: c.id,
        tarifa: servicio === 'carro' ? M.tarifas.carro : M.tarifas.moto,
        dePrueba: false,
        motivo: 'Tarifa de las capturas del asistente (servidor local)',
      },
      admin.token,
    );
  }
  await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${c.id}' AND activa = 1`);
  await sql(`UPDATE repartidores SET conectado = 0 WHERE zona_id = '${c.id}'`).catch(() => null);
}

/** Un conductor aprobado y conectado cerca de la recogida (como `conductorDeMoto` de las pruebas). */
async function conductor(M, servicio, n) {
  const nombres = [
    'Ana Rivas',
    'Luis Pardo',
    'Marta Solis',
    'Pedro Lugo',
    'Rosa Toro',
    'Juan Mena',
  ];
  const c = await cuenta('repartidor', nombres[n % nombres.length]);
  const v = `veh-${ID}-${n}`;
  const lat = M.origen.lat + 0.001 * (n % 5);
  const lng = M.origen.lng + 0.001 * Math.floor(n / 5);
  const carro = servicio === 'carro';
  await sql(
    `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id)
     VALUES ('${c.id}', 1, ${lat}, ${lng}, datetime('now'), '${M.ciudad.id}')
     ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng,
       ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`,
  );
  await sql(
    `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
     VALUES ('${v}', '${c.id}', '${carro ? 'carro' : 'moto'}', '${carro ? 'Toyota' : 'Yamaha'}',
       '${carro ? 'Corolla' : 'NMAX'}', 'Negro', 'EJ${n}${ID.slice(-4)}', 'EJ', 2022, ${carro ? 4 : 1}, 'aprobado')`,
  );
  for (const t of ['registro', 'seguro'])
    await sql(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en)
       VALUES ('doc-${v}-${t}', '${v}', '${t}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
    );
  await sql(`UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${c.id}'`);
  await sql(
    `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
     VALUES ('${c.id}', '${servicio}', 'aprobada', '${admin.id}', datetime('now'))`,
  );
  await sql(
    `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${c.id}', '${servicio}', 1)`,
  );
  return { ...c, vehiculo: v };
}

const navegador = await chromium.launch();
const idiomas = process.env.SOLO_IDIOMA ? [process.env.SOLO_IDIOMA] : ['es', 'en'];
// Primero se abren las ciudades; después se quitan los requisitos del alta (aquí se prueba el viaje,
// no el alta del conductor, como en las pruebas).
for (const idioma of idiomas) await abrirCiudad(idioma === 'en' ? LUGARES.en : LUGARES.es);
await sql(`DELETE FROM servicio_requisitos WHERE servicio_id IN ('carro', 'moto')`);
let n = 0;
for (const idioma of idiomas) {
  const M = idioma === 'en' ? LUGARES.en : LUGARES.es;
  for (let i = 0; i < 4; i++) await conductor(M, 'moto', ++n);
  const elCarro = await conductor(M, 'carro', ++n);
  const cli = await cuenta('cliente', M.cliente);
  // Con su ciudad ya elegida (si no, la app pregunta «¿Dónde vives?» antes de todo).
  await sql(`UPDATE usuarios SET zona_id = '${M.ciudad.id}' WHERE id = '${cli.id}'`);
  const { cotizacion } = await pedir(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'carro', categoria: 'estandar', origen: M.origen, destino: M.destino },
    cli.token,
  );
  const { viaje } = await pedir(
    'POST',
    '/datos/viajes',
    { cotizacionId: cotizacion.id, metodoPago: 'efectivo' },
    cli.token,
    { 'idempotency-key': clave() },
  );
  // El único carro ya lo rechazó, y el viaje lleva 25 segundos buscando.
  await sql(
    `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en, respondida_en)
     VALUES ('${viaje.id}', '${elCarro.id}', '${elCarro.vehiculo}', 'rechazada', datetime('now', '-25 seconds'), datetime('now', '-5 seconds'), datetime('now', '-5 seconds'))
     ON CONFLICT(operacion_id, conductor_id) DO UPDATE SET estado = 'rechazada', respondida_en = excluded.respondida_en`,
  );
  await sql(
    `UPDATE eventos_operacion SET creado_en = datetime('now', '-25 seconds') WHERE operacion_id = '${viaje.id}'`,
  );
  await sql(
    `UPDATE operaciones SET creado_en = datetime('now', '-25 seconds') WHERE id = '${viaje.id}'`,
  );
  await sql(`DELETE FROM asistente_busqueda WHERE operacion_id = '${viaje.id}'`);
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: idioma === 'en' ? 'en-US' : 'es-VE',
    timezoneId: M.ciudad.zonaHoraria,
    geolocation: { latitude: M.origen.lat, longitude: M.origen.lng },
    permissions: ['geolocation'],
    reducedMotion: 'reduce',
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
      // Los anuncios internos de hoy ya vistos: la foto es de la búsqueda.
      localStorage.setItem(
        'divoox:anuncio-interno:flota-pesada-2027',
        new Date().toISOString().slice(0, 10),
      );
    },
    [cli.token, cli.id, idioma],
  );
  const p = await ctx.newPage();
  await p.goto('/app/ride?servicio=carro');
  const tarjeta = p.getByTestId('asistente-busqueda');
  await tarjeta.waitFor({ timeout: 60_000 });
  await tarjeta.scrollIntoViewIfNeeded();
  await espera(1_200);
  await p.screenshot({ path: join(SALIDA, `espera-asistente-${idioma}.png`) });
  console.log(
    `asistente (${idioma}): ${await p.getByTestId('asistente-busqueda-mensaje').innerText()}`,
  );
  await p.close();
  await ctx.close();
  await pedir('POST', `/datos/viajes/${viaje.id}/cancelar`, {}, cli.token, {
    'idempotency-key': clave(),
  });
  await sql(`UPDATE repartidores SET conectado = 0 WHERE zona_id = '${M.ciudad.id}'`);
}
await navegador.close();
// Moto y Carro de pasajeros vuelven a quedar como estaban (el canario de este servidor local exige
// que no estén encendidos sin país abierto).
await sql(`UPDATE servicios SET estado = 'proximamente' WHERE id IN ('moto', 'carro')`);
await sql(
  `UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id IN ('moto', 'carro')`,
);
