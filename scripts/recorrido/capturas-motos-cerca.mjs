// Capturas REALES de «Motos y carros cerca de ti» (C-CERCA-ANTES-DE-PEDIR, 30 dic 2026). Todos los países.
// Contra el servidor local del recorrido (.recorrido, armado con scripts/recorrido/preparar.mjs y
// encendido en el puerto 8790) y la app web real del cliente. Toma las cuatro pantallas del diseño a 360
// de ancho: la portada, «Pedir viaje» con el mapa, «Elige cómo ir» y sin motos libres. Cada idioma con lo
// suyo (C-CAPTURAS-POR-IDIOMA): el español en Venezuela con dólares, bolívares y pago móvil; el inglés en
// Estados Unidos (Novi, Michigan) con dólares y tarjeta. Ciudad y calles con nombre neutro.
// Uso: node scripts/recorrido/capturas-motos-cerca.mjs   (SALIDA=<carpeta> y PREFIJO=<nombre> opcionales)
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, expect } from '@playwright/test';
import { DIRECCION, ciudadNeutra, mapaSinRotulos } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SALIDA = process.env.SALIDA ?? join(RAIZ, 'docs', 'capturas', 'recorrido');
const PREFIJO = process.env.PREFIJO ?? 'motos-cerca';
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta que da quien lo corre
mkdirSync(SALIDA, { recursive: true });

const PASADAS = [
  {
    idioma: 'es',
    zona: ['VE-MER-ELVIGIA', 'El Vigía', 'VE', 'America/Caracas', 8.6219, -71.6506],
    casa: { lat: 8.6035, lng: -71.6702 },
    tarifas: { moto: [80, 25, 5, 150], carro: [150, 45, 8, 300] },
  },
  {
    idioma: 'en',
    zona: ['US-MI-NOVI', 'Novi', 'US', 'America/Detroit', 42.4806, -83.4755],
    casa: { lat: 42.4621, lng: -83.4531 },
    tarifas: { moto: [200, 90, 20, 500], carro: [250, 130, 25, 800] },
  },
];

async function sql(q) {
  const r = await fetch(`${URL}/datos/interno/diagnostico/sql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': DATOS.relojSecreto },
    body: JSON.stringify({ sql: q }),
  });
  const d = await r.json().catch(() => ({}));
  // El servidor local también tiene su tope de llamadas por minuto: se espera y se repite.
  if (r.status === 429) {
    await espera(15_000);
    return sql(q);
  }
  if (!r.ok) throw new Error(`sql: ${r.status} ${d.error ?? ''} · ${q.slice(0, 120)}`);
  return d;
}
const EQUIPO = 'cap-cerca-equipo';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Una persona conductora con todo en regla, conectada y libre, en su punto. */
async function conductor(id, servicio, zona, punto) {
  const carro = servicio === 'carro';
  const v = `${id}-v`;
  for (const q of [
    `INSERT OR IGNORE INTO usuarios (id, nombre, correo, rol, clave_hash) VALUES ('${id}', 'Alex M.', '${id}@recorrido.test', 'repartidor', 'x')`,
    `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${id}', 1, ${punto.lat}, ${punto.lng}, datetime('now'), '${zona}')
      ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en`,
    `INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
      VALUES ('${v}', '${id}', '${carro ? 'carro' : 'moto'}', '${carro ? 'Toyota' : 'Honda'}', '${carro ? 'Corolla' : 'PCX'}', 'Gray', '${id.slice(-6).toUpperCase()}', 'XX', 2023, ${carro ? 4 : 1}, 'aprobado')`,
    ...['registro', 'seguro'].map(
      (t) =>
        `INSERT OR IGNORE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES ('${v}-${t}', '${v}', '${t}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
    ),
    `UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${id}'`,
    `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${id}', '${servicio}', 'aprobada', '${EQUIPO}', datetime('now')) ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
    `INSERT OR IGNORE INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${id}', '${servicio}', 1)`,
  ])
    await sql(q);
  // Con saldo para la comisión: sin él, el despacho no le ofrece nada y aquí tampoco cuenta.
  await sql(
    `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('rec-${id}', '${id}', 'prepago', '${zona.slice(0, 2)}', 'USD', 5000, 'recarga', 'rec-${id}')`,
  );
}

const navegador = mapaSinRotulos(await chromium.launch());
try {
  await sql(
    `INSERT OR IGNORE INTO usuarios (id, nombre, correo, rol, clave_hash) VALUES ('${EQUIPO}', 'Equipo de ejemplo', '${EQUIPO}@recorrido.test', 'admin', 'x')`,
  );
  // Primero se abren las dos ciudades (la base exige los requisitos de Moto y Carro para abrirlas) y
  // después se quitan los requisitos de ESTA base local: aquí se enseña el pedido, no el alta.
  for (const p of PASADAS) {
    const [zona, nombre, pais, hora, lat, lng] = p.zona;
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('${zona}', '${nombre}', '${pais}', 'USD', '${hora}', ${lat}, ${lng}, 15, 1)`,
    );
    for (const [s, [base, km, min, minimo]] of Object.entries(p.tarifas)) {
      await sql(
        `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('${s}', 1)`,
      ).catch(() => null);
      await sql(`UPDATE servicios SET estado = 'disponible' WHERE id = '${s}'`);
      const abierta = await sql(
        `SELECT 1 FROM servicios_zona WHERE servicio_id = '${s}' AND zona_id = '${zona}' AND estado = 'disponible'`,
      );
      if (!abierta.results?.length)
        await sql(
          `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('${s}', '${zona}', 'disponible') ON CONFLICT DO UPDATE SET estado = 'disponible'`,
        );
      await sql(
        `UPDATE tarifas_viaje SET activa = 0 WHERE servicio_id = '${s}' AND zona_id = '${zona}'`,
      );
      // Tarifas de este servidor local, solo para las fotos.
      await sql(
        `INSERT OR REPLACE INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo, de_prueba, motivo)
         VALUES ('cap-cerca-${s}-${pais}', '${s}', '${zona}', 'USD', ${base}, ${km}, ${min}, ${minimo}, 300, 10, 120, 50, 50, 10000, 10, 0, 'Tarifa de las capturas (servidor local)')`,
      );
    }
  }
  await sql("DELETE FROM servicio_requisitos WHERE servicio_id IN ('moto', 'carro')");
  for (const p of PASADAS) {
    const [zona, , pais, hora, lat, lng] = p.zona;
    const yo = { lat, lng };
    const en = p.idioma === 'en';
    if (pais === 'VE') await sql(SQL_TASA_EJEMPLO);
    // Cuenta nueva en cada corrida: la anterior queda con su viaje pedido.
    const cliente = `cap-cerca-cliente-${p.idioma}-${Date.now().toString(36)}`;
    await sql(
      `INSERT OR IGNORE INTO usuarios (id, nombre, correo, rol, clave_hash) VALUES ('${cliente}', 'Jamie L.', '${cliente}@recorrido.test', 'cliente', 'x')`,
    );
    await sql(
      `UPDATE usuarios SET correo_confirmado_en = datetime('now'), fecha_nacimiento = '1990-03-15', telefono_verificado_en = datetime('now') WHERE id = '${cliente}'`,
    );
    const token = randomBytes(24).toString('hex');
    await sql(
      `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${cliente}', datetime('now', '+90 minutes'))`,
    );
    const D = DIRECCION[en ? 'en' : 'es'];
    const r = await fetch(`${URL}/datos/mis-direcciones`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        etiqueta: en ? 'Home' : 'Casa',
        icono: 'casa',
        direccion: D.destino,
        ...p.casa,
      }),
    });
    if (!r.ok) throw new Error(`casa: ${r.status} ${await r.text()}`);
    // Cuatro motos y un carro libres, repartidos alrededor. Los demás conductores de la base, fuera.
    await sql('UPDATE repartidores SET conectado = 0');
    const cerca = [
      ['moto', 0.004, 0.003],
      ['moto', -0.006, 0.008],
      ['moto', 0.009, -0.007],
      ['moto', -0.011, -0.006],
      ['carro', 0.012, 0.009],
    ];
    for (const [i, [s, a, b]] of cerca.entries())
      await conductor(`cap-cerca-${p.idioma}-${i}`, s, zona, { lat: lat + a, lng: lng + b });
    const restaurar = await ciudadNeutra(sql, zona, p.idioma);
    const ctx = await navegador.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 360, height: 780 },
      baseURL: URL,
      locale: en ? 'en-US' : 'es-VE',
      timezoneId: hora,
      geolocation: { latitude: yo.lat, longitude: yo.lng },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([pase, u, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${u}`, '1');
      },
      [token, cliente, p.idioma],
    );
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => console.error('pageerror', e.message));
    const foto = async (n) => {
      await espera(1500);
      await pag.screenshot({ path: join(SALIDA, `${PREFIJO}-${n}-${p.idioma}.png`) });
      const ancho = await pag.evaluate(() => globalThis.document.documentElement.scrollWidth);
      if (ancho > 360) throw new Error(`${n}-${p.idioma}: se sale de lado (${ancho})`);
      console.log(`foto ${n}-${p.idioma}`);
    };

    // 1. La portada.
    await pag.goto('/app/');
    const bloque = pag.getByTestId('cerca-inicio');
    await expect(pag.getByTestId('cerca-inicio-libres')).toContainText('4 motos', {
      timeout: 45_000,
    });
    if (process.env.ARRIBA) await foto('0-al-abrir');
    await bloque.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await foto('1-portada');

    // 2. «Moto»: el mapa, el selector, la recogida y el destino.
    await pag.getByTestId('cerca-inicio-moto').or(pag.getByTestId('servicio-moto')).first().click();
    await expect(pag.getByTestId('cerca-pastilla')).toContainText('min', { timeout: 30_000 });
    await expect(pag.getByTestId('lugar-casa')).toBeVisible({ timeout: 30_000 });
    await foto('2-moto');

    // 3. Con destino: los dos servicios con su espera, su llegada y su precio.
    await pag.getByTestId('lugar-casa').click();
    await expect(pag.getByTestId('como-ir-moto-precio')).toContainText('$', { timeout: 45_000 });
    await expect(pag.getByTestId('como-ir-carro-precio')).toContainText('$', { timeout: 45_000 });
    await foto('3-elige');

    // 4. Con «Elige cómo ir» abierto, las motos se ocupan: se queda en Moto (nunca cambia solo), la fila
    // lo dice, se ofrece «Avísame» y, aparte, «Ver carro» con su precio.
    await sql(
      `UPDATE repartidores SET conectado = 0 WHERE vehiculo_activo_id IN (SELECT id FROM vehiculos WHERE tipo = 'moto')`,
    );
    await expect(pag.getByTestId('cerca-avisame')).toBeVisible({ timeout: 60_000 });
    await expect(pag.getByTestId('como-ir-moto')).toHaveAttribute('aria-checked', 'true');
    await expect(pag.getByTestId('cerca-ver-otro')).toContainText('$', { timeout: 45_000 });
    await expect(pag.getByTestId('pedir-boton')).toContainText(en ? 'Request moto' : 'Pedir moto');
    await foto('4-sin-motos');
    await pag.getByTestId('cerca-avisame').click();
    await expect(pag.getByTestId('cerca-avisado')).toBeVisible({ timeout: 20_000 });
    const guardado = await sql(
      `SELECT COUNT(*) AS n FROM avisame_conductor WHERE cliente_id = '${cliente}' AND servicio_id = 'moto' AND avisado_en IS NULL`,
    );
    if (!Number(guardado.results?.[0]?.n)) throw new Error('el aviso no quedó guardado');
    await foto('5-avisado');
    // Solo un toque suyo cambia de servicio; y con otro toque vuelve.
    await pag.getByTestId('cerca-ver-otro').click();
    await expect(pag.getByTestId('como-ir-carro')).toHaveAttribute('aria-checked', 'true');
    await expect(pag.getByTestId('como-ir-carro-precio')).toContainText('$', { timeout: 45_000 });
    // La fila apagada se puede tocar igual: pedir nunca se bloquea.
    await pag.getByTestId('como-ir-moto').click();
    await expect(pag.getByTestId('como-ir-moto')).toHaveAttribute('aria-checked', 'true');
    await expect(pag.getByTestId('pedir-boton')).toContainText(en ? 'Request moto' : 'Pedir moto', {
      timeout: 45_000,
    });
    // De punta a punta: el botón pide de verdad, con el pago de siempre.
    const boton = pag.getByTestId('pedir-boton');
    await boton.click();
    const solicitar = pag.getByTestId('pago-solicitar');
    const pin = pag.getByTestId('punto-exacto-confirmar');
    await expect(solicitar.or(pin).first()).toBeVisible({ timeout: 30_000 });
    if (await pin.isVisible()) await pin.click();
    await expect(solicitar).toBeVisible({ timeout: 30_000 });
    await solicitar.click();
    let pedido;
    for (let i = 0; i < 20 && !pedido; i++) {
      await espera(1_000);
      pedido = (
        await sql(
          `SELECT o.servicio_id AS servicio FROM operaciones o WHERE o.cliente_id = '${cliente}' ORDER BY o.creado_en DESC LIMIT 1`,
        )
      ).results?.[0];
    }
    if (pedido?.servicio !== 'moto') throw new Error(`no se pidió la moto: ${pedido?.servicio}`);
    console.log(`pedido real de ${pedido.servicio} creado (${p.idioma})`);
    await restaurar();
    await ctx.close();
  }
} finally {
  await navegador.close();
}
