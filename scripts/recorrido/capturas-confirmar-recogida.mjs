// Capturas REALES de «Confirmar recogida» (C-RECOGIDA-GPS-FRESCA, 17 dic 2026): al tocar «Continuar» en
// Moto o Carro, la app abre el mapa con el pin FIJO de la recogida antes de pagar (como Uber y DiDi).
// Español en El Vigía (con la ciudad neutra) e inglés en Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Contra el servidor LOCAL del recorrido (puerto 8790). Salida: docs/capturas/recorrido/moto-confirmar-recogida-<es|en>.png
// Uso: node scripts/recorrido/capturas-confirmar-recogida.mjs
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: escribe capturas */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { ciudadNeutra } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const REVISION = process.env.CAPTURAS_REVISION ?? '';
for (const d of [SALIDA, ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ...(REVISION ? [REVISION] : [])])
  mkdirSync(d, { recursive: true });
const ZONA = 'VE-MER-ELVIGIA';
const ORIGEN = { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Central' };
const DESTINO = { lat: 8.6105, lng: -71.6672, direccion: 'Avenida Principal 12' };
const NOVI = {
  id: 'US-MI-NOVI',
  nombre: 'Novi',
  lat: 42.4806,
  lng: -83.4755,
  radioKm: 15,
  zonaHoraria: 'America/Detroit',
  origen: { lat: 42.4915, lng: -83.4706, direccion: 'Central Plaza' },
  destino: { lat: 42.4712, lng: -83.4745, direccion: '12 Main Avenue' },
};
const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k', equipo: 'zz-mtve-a' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.79.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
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

// 1. El guion de Moto en Venezuela deja al conductor aprobado, con saldo y su Pago Móvil cargado.
execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
  cwd: RAIZ,
  env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const tokens = {
  cliente: await sesion(IDS.cliente),
  conductor: await sesion(IDS.conductor),
  equipo: await sesion(IDS.equipo),
};
await sql(SQL_TASA_EJEMPLO);
await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${ZONA}' AND activa = 1`);
await sql(
  `UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id IN ('${IDS.cliente}', '${IDS.conductor}')`,
);
// Un viaje colgado de una vuelta anterior se cancela antes de las fotos.
const colgado = (await pedir('GET', '/datos/viajes/actual', undefined, tokens.cliente)).viaje;
if (colgado)
  await pedir('POST', `/datos/viajes/${colgado.id}/cancelar`, {}, tokens.cliente, {
    'idempotency-key': `capturas-pago-${Date.now().toString(36)}`,
  }).catch(() => null);
const conectar = () =>
  sql(
    `UPDATE repartidores SET conectado = 1, lat = ${ORIGEN.lat}, lng = ${ORIGEN.lng}, ubicacion_en = datetime('now', '+20 minutes') WHERE usuario_id = '${IDS.conductor}'`,
  );
// Novi (Estados Unidos) para la pasada en inglés: la ciudad con Moto y su tarifa, solo en local.
await sql(
  `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
   VALUES ('${NOVI.id}', '${NOVI.nombre}', 'US', 'USD', '${NOVI.zonaHoraria}', ${NOVI.lat}, ${NOVI.lng}, ${NOVI.radioKm}, 1)`,
);
await sql(
  `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('moto', '${NOVI.id}', 'disponible')
   ON CONFLICT DO UPDATE SET estado = 'disponible'`,
);
await pedir(
  'POST',
  '/datos/admin/viajes/tarifas',
  {
    servicio: 'moto',
    zona: NOVI.id,
    tarifa: {
      base: 200,
      porKm: 90,
      porMinuto: 20,
      minimo: 500,
      esperaGratisS: 300,
      porMinutoEspera: 20,
      cancelacionGratisS: 120,
      cargoCancelacion: 200,
      cargoNoSePresento: 300,
    },
    dePrueba: false,
    motivo: 'Tarifa de las capturas de la pantalla de pago (servidor local)',
  },
  tokens.equipo,
).catch(() => null);
await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${NOVI.id}' AND activa = 1`);

const navegador = await chromium.launch();
const telefono = async (idioma, lugar) => {
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: idioma === 'en' ? 'en-US' : 'es-VE',
    geolocation: { latitude: lugar.origen.lat, longitude: lugar.origen.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i, b]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`tumbite.borrador.moto.${u}`, b);
    },
    [
      tokens.cliente,
      IDS.cliente,
      idioma,
      JSON.stringify({
        recogida: lugar.origen.direccion,
        recogidaLat: String(lugar.origen.lat),
        recogidaLng: String(lugar.origen.lng),
        recogidaOrigen: 'manual',
        destino: lugar.destino.direccion,
        destinoLat: String(lugar.destino.lat),
        destinoLng: String(lugar.destino.lng),
        metodo: lugar.metodo,
        usarSaldo: true,
      }),
    ],
  );
  return ctx;
};
async function foto(idioma, lugar) {
  const ctx = await telefono(idioma, lugar);
  const c = await ctx.newPage();
  await c.goto('/app/ride');
  await c.getByTestId('moto-precio').waitFor({ timeout: 60_000 });
  await c.getByTestId('pedir-boton').evaluate((b) => b.click());
  await c.getByTestId('punto-exacto-confirmar').waitFor({ timeout: 30_000 });
  await espera(2500);
  const archivo = join(SALIDA, `moto-confirmar-recogida-${idioma}.png`);
  await c.screenshot({ path: archivo });
  if (REVISION) copyFileSync(archivo, join(REVISION, `moto-confirmar-recogida-${idioma}.png`));
  console.log('listo', archivo);
  await ctx.close();
}
const VE = { pais: 'VE', origen: ORIGEN, destino: DESTINO, metodo: 'efectivo' };
const US = { pais: 'US', origen: NOVI.origen, destino: NOVI.destino, metodo: 'efectivo' };
const restaurarCiudad = await ciudadNeutra(sql, ZONA, 'es');
try {
  await conectar();
  await foto('es', VE);
  await foto('en', US);
} finally {
  await restaurarCiudad();
  await navegador.close();
}
