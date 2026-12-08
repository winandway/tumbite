// Capturas REALES de la pantalla «El pasajero canceló» de Divoox Driver (C-AVISO-CANCELADA-CLARO,
// 7 dic 2026). Venezuela (El Vigía, español). Contra el servidor local del recorrido (.recorrido,
// armado con scripts/recorrido/preparar.mjs y encendido en el puerto 8790), con la app web real del
// Driver: el conductor acepta, maneja hacia la recogida y el pasajero cancela pasados los minutos
// gratis. Guarda docs/capturas/recorrido/driver-cancelada-{pagada,gratis}-es.png.
// Uso: node scripts/recorrido/capturas-cancelada-pagada.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const ORIGEN = { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Central' };
const DESTINO = { lat: 8.6105, lng: -71.6672, direccion: 'Avenida Principal 12' };
const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k' };
let ip = 0;
let n = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.78.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};

// Con SIN_ARMAR=1 reusa el conductor ya armado en una vuelta anterior.
if (process.env.SIN_ARMAR !== '1')
  execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
    cwd: RAIZ,
    env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
const cliente = await sesion(IDS.cliente);
const conductor = await sesion(IDS.conductor);
await sql(
  `UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id IN ('${IDS.cliente}', '${IDS.conductor}')`,
);
// Un conductor real ya tiene su ciudad: sin ella, «¿Dónde vives?» taparía lo que se fotografía.
await sql(
  `UPDATE usuarios SET zona_id = 'VE-MER-ELVIGIA', lugar_pais = 'VE', lugar_ciudad = 'El Vigía', lugar_en = datetime('now') WHERE id = '${IDS.conductor}'`,
);
await pedir(
  'POST',
  '/datos/conductor/aviso-ia',
  { acepto: true, plataforma: 'web', desde: 'aviso' },
  conductor,
);
await pedir(
  'PUT',
  '/datos/conductor/preferencias',
  { servicioId: 'moto', activa: true },
  conductor,
).catch(() => null);
await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = 'VE-MER-ELVIGIA' AND activa = 1`);

const paso = (op, nombre) =>
  pedir('POST', `/datos/conductor/operaciones/${op}/${nombre}`, {}, conductor, {
    'idempotency-key': `cap-${nombre}-${++n}-${Date.now().toString(36)}`,
  });
async function viajeCancelado({ avanza }) {
  // Las vueltas anteriores de este guion no cuentan para el tope diario de cancelaciones cobradas.
  await sql(
    `UPDATE deudas_pasajero SET creado_en = datetime('now', '-2 days') WHERE conductor_id = '${IDS.conductor}'`,
  );
  const colgado = (await pedir('GET', '/datos/viajes/actual', undefined, cliente)).viaje;
  if (colgado)
    await pedir('POST', `/datos/viajes/${colgado.id}/cancelar`, {}, cliente, {
      'idempotency-key': `cap-colgado-${Date.now().toString(36)}`,
    });
  await sql(
    `UPDATE repartidores SET conectado = 1, pausado = 0, lat = ${ORIGEN.lat}, lng = ${ORIGEN.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${IDS.conductor}'`,
  );
  const cot = (
    await pedir(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente,
    )
  ).cotizacion;
  const v = (
    await pedir('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago: 'efectivo' }, cliente)
  ).viaje;
  await paso(v.id, 'aceptar');
  // Aceptó a 3,4 km hace 11 minutos; si avanzó, ya está junto a la recogida.
  await sql(
    `UPDATE viajes SET asignado_en = datetime('now', '-11 minutes') WHERE operacion_id = '${v.id}'`,
  );
  await sql(
    `UPDATE asignaciones_operacion SET inicio = datetime('now', '-11 minutes') WHERE operacion_id = '${v.id}' AND fin IS NULL`,
  );
  await sql(`UPDATE ofertas_operacion SET km = 3.4 WHERE operacion_id = '${v.id}'`);
  if (avanza)
    await sql(
      `UPDATE repartidores SET lat = ${ORIGEN.lat + 0.0005}, lng = ${ORIGEN.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${IDS.conductor}'`,
    );
  else
    await sql(
      `UPDATE repartidores SET lat = ${ORIGEN.lat + 0.03}, lng = ${ORIGEN.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${IDS.conductor}'`,
    );
  await pedir('POST', `/datos/viajes/${v.id}/cancelar`, {}, cliente, {
    'idempotency-key': `cap-cancelar-${Date.now().toString(36)}`,
  });
  return v.id;
}

const navegador = await chromium.launch();
async function foto(nombre) {
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: 'es-VE',
    timezoneId: 'America/Caracas',
    geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u]) => {
      localStorage.setItem('tumbite.idioma', 'es');
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
    },
    [conductor, IDS.conductor],
  );
  const p = await ctx.newPage();
  await p.goto('/driver/');
  await p.getByTestId('viaje-perdido-pantalla').waitFor({ timeout: 30_000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: join(SALIDA, `driver-cancelada-${nombre}-es.png`) });
  await ctx.close();
}
await viajeCancelado({ avanza: true });
await foto('pagada');
await viajeCancelado({ avanza: false });
await foto('gratis');
await navegador.close();
console.log('capturas listas');
