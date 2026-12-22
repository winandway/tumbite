// C-VOZ-BIENVENIDA (22 dic 2026) — capturas REALES de Divoox Driver (web) para la guía pública de Docs
// «Voz de bienvenida»: el interruptor en Cuenta y la bocina en la pantalla del viaje, justo antes de
// «Ya tengo al pasajero · Iniciar viaje». Contra el servidor LOCAL del recorrido, sin tocar el sitio de
// pruebas ni producción. Antes:
//   SOLO_SERVIDOR=1 PUERTO_RECORRIDO=<p> node scripts/recorrido/preparar.mjs
//   URL_API=http://localhost:<p> npm run build:repartidor-web   y copiar apps/repartidor/dist-web a .recorrido/sitio/driver
// El viaje es en El Vigía (efectivo). En inglés la captura del viaje es solo la franja de arriba (sin
// direcciones ni montos de Venezuela: C-CAPTURAS-POR-IDIOMA).
//   → apps/panel/public/docs/voz-bienvenida-<ajuste|viaje>-<es|en>.webp
// Uso: node scripts/recorrido/capturas-driver-voz-bienvenida.mjs
import { spawn } from 'node:child_process';
import { VERSION_AVISO_IA } from '../../packages/compartido/src/avisoIaVersion.ts';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const secreto = { 'x-reloj-secreto': DATOS.relojSecreto };

let ip = 0;
const pedir = async (metodo, ruta, cuerpo, token, extra = {}) => {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.81.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return d;
};
const sql = (q) => pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, secreto);
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, secreto);

const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    new globalThis.URL(URL).port,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);

const fuera = [];
let navegador;
let ultima;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${URL}/datos/salud`).then(
        () => true,
        () => false,
      )
    )
      break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2_000);
  }

  // ── El taxista de El Vigía, listo para recibir un Carro en efectivo ─────────────────────────────
  const a = await interno('carro/armar');
  const { tokens, ids, clave, versionTerminos, elVigia } = a;
  const equipo = (m, r, c) => pedir(m, r, c, tokens.equipo);
  const ORIGEN = { lat: elVigia.lat, lng: elVigia.lng, direccion: 'Plaza Bolívar de El Vigía' };
  const DESTINO = { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' };
  const abrir = () =>
    equipo('POST', '/datos/admin/viajes/ciudades', {
      servicio: 'carro',
      zona: {
        id: elVigia.id,
        nombre: elVigia.nombre,
        lat: elVigia.lat,
        lng: elVigia.lng,
        radioKm: elVigia.radioKm,
        zonaHoraria: elVigia.zonaHoraria,
      },
      motivo: 'Capturas de la voz de bienvenida (servidor local)',
    });
  await abrir().catch(async () => {
    await equipo('PUT', '/datos/admin/pasajeros-pais/VE/carro', {
      clave,
      abierto: true,
      solicitudMarca: 'LOCAL-0000',
      confirmo: true,
    });
    await abrir().catch(() => null);
  });
  // Un viaje que quedó abierto de una vuelta anterior se cancela por la API (nunca a mano).
  const colgado = (await pedir('GET', '/datos/viajes/actual', undefined, tokens.cliente)).viaje;
  if (colgado)
    await pedir('POST', `/datos/viajes/${colgado.id}/cancelar`, {}, tokens.cliente, {
      'idempotency-key': `voz-cancelar-${Date.now()}`,
    });
  await interno('carro/conductor', { quien: 've', ...ORIGEN });
  await pedir(
    'POST',
    '/datos/repartidor/terminos',
    { version: versionTerminos },
    tokens.conductorVe,
  );
  // Saldo para la comisión (recarga en el punto de venta del equipo, como en la calle).
  const pais = await equipo('GET', '/datos/admin/paises/VE');
  if (!pais.config?.recargasPuntoVentaActivas)
    await equipo('PUT', '/datos/admin/paises/VE', { recargasPuntoVentaActivas: true });
  let punto = (await equipo('GET', '/datos/admin/puntos-venta')).puntos.find(
    (p) => p.usuarioId === ids.equipo && p.pais === 'VE' && p.moneda === 'USD',
  );
  punto ??= (
    await equipo('POST', '/datos/admin/puntos-venta', {
      nombre: 'Equipo Divoox Venezuela (capturas)',
      pais: 'VE',
      moneda: 'USD',
      usuarioId: ids.equipo,
    })
  ).punto;
  await equipo('POST', `/datos/admin/puntos-venta/${punto.id}/fondo`, {
    monto: 5000,
    comprobante: `voz-${Date.now().toString(36)}`,
  });
  const { codigo } = await equipo('POST', '/datos/punto-venta/codigos', { monto: 1000 });
  await pedir('POST', '/datos/repartidor/recargar', { codigo }, tokens.conductorVe);
  // Su ciudad y su celular ya confirmados; aviso de IA ya visto (si no, la app abre esas hojas).
  await sql(
    `UPDATE usuarios SET telefono_verificado_en = datetime('now'), lugar_pais = 'VE', lugar_estado = 'Mérida',
       lugar_ciudad = 'El Vigía', lugar_id = 've-mer-el-vigia', lugar_lat = ${ORIGEN.lat}, lugar_lng = ${ORIGEN.lng},
       lugar_en = datetime('now') WHERE id = '${ids.conductorVe}'`,
  );
  await sql(
    `UPDATE repartidores SET activacion_avisada_en = datetime('now') WHERE usuario_id = '${ids.conductorVe}'`,
  );
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA },
    tokens.conductorVe,
  );

  navegador = await chromium.launch();
  const abrirDriver = async (idioma) => {
    const ctx = await navegador.newContext({
      viewport: { width: 360, height: 640 },
      deviceScaleFactor: 1.5,
      isMobile: true,
      hasTouch: true,
      baseURL: URL,
      locale: idioma === 'en' ? 'en-US' : 'es-VE',
      geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([pase, u, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${u}`, '1');
        localStorage.setItem('divoox:anuncio-interno:flota-pesada-2027', '2999-12-31');
      },
      [tokens.conductorVe, ids.conductorVe, idioma],
    );
    const p = await ctx.newPage();
    ultima = p;
    await p.goto('/driver/');
    await espera(4000);
    const ia = p.getByTestId('aviso-ia');
    if (await ia.isVisible().catch(() => false)) {
      await p.getByTestId('aviso-ia-casilla').click();
      await p.getByTestId('aviso-ia-detalle-acepto').click();
      await p.getByTestId('aviso-ia-aceptar').click();
      await espera(1500);
    }
    for (let i = 0; i < 3; i++) {
      const b = p.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true }).first();
      if (!(await b.isVisible().catch(() => false))) break;
      await b.click().catch(() => null);
      await espera(500);
    }
    return { ctx, p };
  };
  const guardar = async (png, nombre, idioma, ancho = 540, alto = 960) => {
    await sharp(png)
      .resize(ancho, alto, { fit: 'cover', position: 'top' })
      .webp({ quality: 70, effort: 6 })
      .toFile(join(SALIDA, `voz-bienvenida-${nombre}-${idioma}.webp`));
    console.log(`✓ ${nombre}-${idioma}`);
  };

  // ── 1. El interruptor en Cuenta (sin viaje en curso) ─────────────────────────────────────────────
  for (const idioma of ['es', 'en']) {
    const { ctx, p } = await abrirDriver(idioma);
    // Si quedó un viaje de una vuelta anterior, al cancelarlo Driver avisa; se cierra el aviso.
    const entendido = p.getByText(idioma === 'en' ? 'Got it' : 'Entendido', { exact: true });
    if (
      await entendido
        .waitFor({ state: 'visible', timeout: 6000 })
        .then(() => true)
        .catch(() => false)
    )
      await entendido.click();
    await p
      .getByRole('tab', { name: idioma === 'en' ? 'Account' : 'Cuenta' })
      .first()
      .click();
    // Los ajustes viven en «Mis datos y vehículo».
    await p
      .getByText(idioma === 'en' ? /My (info|details)/ : 'Mis datos y vehículo')
      .first()
      .click();
    const tarjeta = p.getByTestId('ajuste-voz-bienvenida');
    await tarjeta.waitFor({ timeout: 60_000 });
    await tarjeta.scrollIntoViewIfNeeded();
    await p.evaluate(() => globalThis.scrollBy(0, -120));
    await espera(1200);
    await guardar(await p.screenshot(), 'ajuste', idioma);
    await ctx.close();
  }

  // ── 2. La bocina en el viaje: el pasajero pide, el taxista acepta y llega ───────────────────────
  const pasajero = (m, r, c, cab) => pedir(m, r, c, tokens.cliente, cab);
  // Un nombre de pila que sirve en los dos idiomas (el mismo ejemplo de la guía: «¡Hola, Gloria!»).
  await sql(`UPDATE usuarios SET nombre = 'Gloria Méndez' WHERE id = '${ids.cliente}'`);
  const cot = (
    await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'carro',
      origen: ORIGEN,
      destino: DESTINO,
    })
  ).cotizacion;
  const v = (
    await pasajero('POST', '/datos/viajes', { cotizacionId: cot.id, metodoPago: 'efectivo' })
  ).viaje;
  for (let i = 0; i < 12; i++) {
    const { ofertas } = await pedir(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      tokens.conductorVe,
    );
    if (ofertas.some((o) => o.operacionId === v.id)) break;
    await pasajero('GET', `/datos/viajes/${v.id}`);
    await espera(2500);
  }
  const paso = (nombre, cuerpo = {}) =>
    pedir('POST', `/datos/conductor/operaciones/${v.id}/${nombre}`, cuerpo, tokens.conductorVe, {
      'idempotency-key': `voz-${nombre}-${Date.now()}`,
    });
  await paso('aceptar');
  await pedir('POST', '/datos/repartidor/ubicacion', ORIGEN, tokens.conductorVe);
  await interno('ubicar', { operacionId: v.id, paso: 'llegue' }).catch(() => null);
  await paso('llegue');
  for (const idioma of ['es', 'en']) {
    const { ctx, p } = await abrirDriver(idioma);
    await p.getByTestId('viaje-voz-bocina').waitFor({ timeout: 60_000 });
    await espera(2500);
    if (idioma === 'es') {
      await guardar(await p.screenshot(), 'viaje', idioma);
    } else {
      // Solo la franja de arriba: el paso, el título y la bocina (sin direcciones de Venezuela).
      const caja = await p.getByTestId('viaje-voz-bocina').boundingBox();
      const alto = Math.ceil(((caja?.y ?? 200) + (caja?.height ?? 40) + 16) * 1.5);
      await guardar(
        await p.screenshot({ clip: { x: 0, y: 0, width: 360, height: alto / 1.5 } }),
        'viaje',
        idioma,
        540,
        alto,
      );
    }
    await ctx.close();
  }
} catch (e) {
  if (process.env.DEPURAR)
    await ultima?.screenshot({ path: join(process.env.DEPURAR, 'error.png') }).catch(() => null);
  fuera.push(String(e?.stack ?? e));
} finally {
  await navegador?.close().catch(() => null);
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya terminó */
  }
}
if (fuera.length) {
  console.error(fuera.join('\n'));
  process.exit(1);
}
