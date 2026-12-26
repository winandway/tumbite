import { describe, expect, it } from 'vitest';
import {
  PERMISO_COMERCIOS,
  PERMISO_CUPONES_COMIDA,
  textoTiqueCuponComida,
} from '@tumbite/compartido';
import { TOPES_CUPON_GERENTE } from './cuponesComidaGerente';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { EL_VIGIA, restauranteVe } from './pruebas/comidaVe';
import { CASA, CUENTA_RESTAURANTE } from './pruebas/pagoComidaVe';

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026, Richard: «dejarlo abierto para que el mismo gerente agregue los
 * datos y genere el cupón con el precio correcto… poner exactamente qué combo lleva el cupón… que la
 * comida es gratis, que el dueño del cupón debe pagarle al de la moto») — todos los países con pago
 * directo al comercio. El Gerente genera, desde SU panel, los cupones de los combos que le compró a un
 * comercio de su ciudad. Nace cerrado; captura obligatoria; topes; nunca un comercio de otra ciudad.
 */
const VALENCIA = 'VE-CAR-VALENCIA';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  expect((await m.admin('PUT', 'paises/VE', { comidaPagoRestaurante: true })).estado).toBe(200);
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
  )
    .bind(VALENCIA)
    .run();
  const a = await m.agente('Gerente De Ejemplo');
  return { m, a };
}

let n = 0;
async function comercio(m: Mundo, nombre: string, o: { zona?: string; platos?: number } = {}) {
  n++;
  const dueno = `dueno-cupon-${n}`;
  const id = `comercio-cupon-${n}`;
  await m.DB.prepare(
    `INSERT INTO usuarios (id, correo, nombre, telefono, rol, clave_hash)
     VALUES (?, ?, ?, ?, 'restaurante', 'x')`,
  )
    .bind(dueno, `${dueno}@ejemplo.com`, `Dueña De Ejemplo ${n}`, `+58414222${1000 + n}`)
    .run();
  await m.DB.prepare(
    `INSERT INTO restaurantes (id, dueno_id, nombre, telefono, estado, zona_id, aprobado_en)
     VALUES (?, ?, ?, ?, 'aprobado', ?, datetime('now'))`,
  )
    .bind(id, dueno, nombre, `0414-666${1000 + n}`, o.zona ?? EL_VIGIA.id)
    .run();
  for (let i = 0; i < (o.platos ?? 1); i++)
    await m.DB.prepare(
      'INSERT INTO platos (id, restaurante_id, nombre_es, precio_centavos) VALUES (?, ?, ?, 500)',
    )
      .bind(`${id}-p${i}`, id, `Combo ${i + 1}`)
      .run();
  return { id, dueno };
}

const encender = async (m: Mundo, id: string, permiso: string) => {
  const r = await m.admin('PUT', 'permisos-gerentes', {
    tipo: 'gerente',
    id,
    permiso,
    activo: true,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
};

async function captura(m: Mundo, cookie: string) {
  const res = await m.e.m.crudo('/datos/agent/food-coupons/proof', {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/webp' },
    body: FOTO_PRUEBA as BodyInit,
  });
  return {
    estado: res.status,
    captura: ((await res.json().catch(() => ({}))) as { captura?: string }).captura,
  };
}

const VENCE = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
const lote = (rid: string, cap: string | undefined, mas: Record<string, unknown> = {}) => ({
  restauranteId: rid,
  combo: 'Perro caliente con refresco',
  valor: 500,
  cantidad: 30,
  vence: VENCE,
  captura: cap ?? '',
  ...mas,
});

async function listo() {
  const { m, a } = await escenario();
  const c = await comercio(m, 'Perros De Ejemplo');
  await encender(m, a.id, PERMISO_COMERCIOS);
  await encender(m, a.id, PERMISO_CUPONES_COMIDA);
  return { m, a, c };
}

describe('C-CUPON-COMIDA-GERENTE', () => {
  it('nace cerrado: sin el permiso el servidor rechaza ver, subir la captura y generar', async () => {
    const { m, a } = await escenario();
    const c = await comercio(m, 'Perros De Ejemplo');
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.permisos[PERMISO_CUPONES_COMIDA]).toBe(false);
    expect((await m.como(a.cookie, 'GET', 'food-coupons')).estado).toBe(403);
    expect((await captura(m, a.cookie)).estado).toBe(403);
    expect(
      (await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, 'captura-falsa-1'))).estado,
    ).toBe(403);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM cupones_comida').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
  });

  it('con el permiso genera el lote con su combo, su precio y su vencimiento, y el tique dice todo', async () => {
    const { m, a, c } = await listo();
    await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    await comercio(m, 'Sin Carta De Ejemplo', { platos: 0 });
    const ver = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(ver.estado).toBe(200);
    expect(ver.datos.comercios.map((x: { nombre: string }) => x.nombre)).toEqual([
      'Perros De Ejemplo',
    ]);
    const cap = await captura(m, a.cookie);
    expect(cap.estado).toBe(201);
    const r = await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap.captura));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.codigos).toHaveLength(30);
    expect(new Set(r.datos.codigos).size).toBe(30);
    const anotado = await m.DB.prepare(
      'SELECT combo, valor, cantidad, origen, agente_id, zona_id, captura, vence_en FROM lotes_cupon_comida WHERE lote = ?',
    )
      .bind(r.datos.lote)
      .first<Record<string, unknown>>();
    expect(anotado).toMatchObject({
      combo: 'Perro caliente con refresco',
      valor: 500,
      cantidad: 30,
      origen: 'gerente',
      agente_id: a.id,
      zona_id: EL_VIGIA.id,
      vence_en: `${VENCE} 23:59:59`,
    });
    expect(String(anotado?.captura)).toContain(`cupon-combo/${a.id}/`);
    // Ninguna caja se mueve: solo queda anotado.
    const libro = await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_libro WHERE agente_id = ?')
      .bind(a.id)
      .first<{ n: number }>();
    expect(libro?.n).toBe(0);
    const lista = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(lista.datos.uso).toEqual({ hoy: 30, sinUsar: 30 });
    const uno = lista.datos.cupones[0];
    expect(uno).toMatchObject({
      combo: 'Perro caliente con refresco',
      origen: 'gerente',
      valor: 500,
    });
    const tique = textoTiqueCuponComida(
      {
        codigo: uno.codigo,
        valor: uno.valor,
        moneda: uno.moneda,
        restaurante: uno.restaurante,
        combo: uno.combo,
        vence: uno.venceEn.slice(0, 10),
      },
      'es',
    );
    expect(tique).toContain('Combo: Perro caliente con refresco');
    expect(tique).toContain('La comida es gratis');
    expect(tique).toContain('le pagas la carrera al conductor');
    expect(tique).toContain(uno.codigo);
    expect(tique).toContain(VENCE);
    expect(tique).not.toMatch(/repartidor/i);
    // El equipo ve el lote con su Gerente y su captura.
    const equipo = await m.admin('GET', 'cupones-comida');
    expect(equipo.datos.cupones[0]).toMatchObject({
      origen: 'gerente',
      gerente: 'Gerente De Ejemplo',
      conCaptura: true,
    });
    const foto = await m.e.m.crudo(`/datos/admin/cupones-comida/lotes/${r.datos.lote}/captura`, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    expect(foto.status, await foto.clone().text()).toBe(200);
  });

  it('el comercio recibe el aviso de la compra en su campana', async () => {
    const { m, a, c } = await listo();
    const cap = await captura(m, a.cookie);
    expect((await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap.captura))).estado).toBe(
      201,
    );
    const aviso = await m.DB.prepare(
      'SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC LIMIT 1',
    )
      .bind(c.dueno)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toMatch(/30 combos/);
    expect(aviso?.cuerpo_es).toContain('Perro caliente con refresco');
    expect(aviso?.cuerpo_es).toContain('Si no recibiste ese pago');
  });

  it('sin captura, con una captura ajena o repetida, no hay lote', async () => {
    const { m, a, c } = await listo();
    expect((await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, ''))).estado).toBe(422);
    expect(
      (await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, 'no-existe-12345'))).estado,
    ).toBe(422);
    const otro = await m.agente('Otra Gerente De Ejemplo', VALENCIA);
    await encender(m, otro.id, PERMISO_COMERCIOS);
    await encender(m, otro.id, PERMISO_CUPONES_COMIDA);
    const ajena = await captura(m, otro.cookie);
    expect((await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, ajena.captura))).estado).toBe(
      422,
    );
    const cap = await captura(m, a.cookie);
    expect((await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap.captura))).estado).toBe(
      201,
    );
    const repetida = await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap.captura));
    expect(repetida.estado).toBe(409);
    expect(repetida.datos).toMatchObject({ campo: 'captura' });
  });

  it('nunca para un comercio de otra ciudad, sin carta, ni con un precio o una fecha fuera de tope', async () => {
    const { m, a, c } = await listo();
    const lejos = await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    const vacio = await comercio(m, 'Sin Carta De Ejemplo', { platos: 0 });
    const cap = (await captura(m, a.cookie)).captura;
    const intento = async (mas: Record<string, unknown>, rid = c.id) =>
      (await m.como(a.cookie, 'POST', 'food-coupons', lote(rid, cap, mas))).estado;
    expect(await intento({}, lejos.id)).toBe(409);
    expect(await intento({}, vacio.id)).toBe(409);
    expect(await intento({ valor: 2001 })).toBe(422);
    expect(await intento({ cantidad: TOPES_CUPON_GERENTE.porLote + 1 })).toBe(422);
    expect(await intento({ combo: 'ab' })).toBe(422);
    expect(await intento({ vence: '2020-01-01' })).toBe(422);
    const lejosEnElTiempo = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
    expect(await intento({ vence: lejosEnElTiempo })).toBe(422);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM cupones_comida').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
  });

  it('tope por día: no pasa de cien cupones aunque sean lotes distintos', async () => {
    const { m, a, c } = await listo();
    const generar = async (cantidad: number) => {
      const cap = (await captura(m, a.cookie)).captura;
      return m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap, { cantidad }));
    };
    expect((await generar(40)).estado).toBe(201);
    expect((await generar(40)).estado).toBe(201);
    const pasado = await generar(30);
    expect(pasado.estado).toBe(409);
    expect(String(pasado.datos.error)).toMatch(/100|per day/);
    expect((await generar(20)).estado).toBe(201);
    const total = await m.DB.prepare('SELECT COUNT(*) AS n FROM cupones_comida').first<{
      n: number;
    }>();
    expect(total?.n).toBe(100);
  });

  it('anula un lote suyo que nadie usó; el de otro Gerente, no', async () => {
    const { m, a, c } = await listo();
    const cap = (await captura(m, a.cookie)).captura;
    const r = await m.como(a.cookie, 'POST', 'food-coupons', lote(c.id, cap, { cantidad: 5 }));
    expect(r.estado).toBe(201);
    const otro = await m.agente('Otra Gerente De Ejemplo', VALENCIA);
    await encender(m, otro.id, PERMISO_COMERCIOS);
    await encender(m, otro.id, PERMISO_CUPONES_COMIDA);
    expect((await m.como(otro.cookie, 'POST', `food-coupons/${r.datos.lote}/void`)).estado).toBe(
      404,
    );
    const anulado = await m.como(a.cookie, 'POST', `food-coupons/${r.datos.lote}/void`);
    expect(anulado.estado).toBe(200);
    expect(anulado.datos.anulados).toBe(5);
    expect((await m.como(a.cookie, 'GET', 'food-coupons')).datos.uso.sinUsar).toBe(0);
  });

  it('de punta a punta: el cliente pide con el cupón del Gerente, la comida sale pagada y solo paga la carrera', async () => {
    const { m, a } = await escenario();
    await m.admin('PUT', 'tasas-referencia/VE', { tasa: 250 });
    const r = await restauranteVe(m.e);
    expect(
      (
        await m.e.m.llamar(
          'POST',
          '/datos/restaurante/cuenta-cobro',
          CUENTA_RESTAURANTE,
          r.dueno.token,
        )
      ).estado,
    ).toBe(201);
    await encender(m, a.id, PERMISO_COMERCIOS);
    await encender(m, a.id, PERMISO_CUPONES_COMIDA);
    const cap = await captura(m, a.cookie);
    // El combo vale lo mismo que el plato: 4,50.
    const l = await m.como(
      a.cookie,
      'POST',
      'food-coupons',
      lote(r.rid, cap.captura, { combo: 'Arepa reina pepiada', valor: 450, cantidad: 2 }),
    );
    expect(l.estado, JSON.stringify(l.datos)).toBe(201);
    const codigo = l.datos.codigos[0] as string;
    const pedir = (cupon: string) =>
      m.e.m.llamar(
        'POST',
        '/datos/pedidos',
        {
          restauranteId: r.rid,
          lineas: [{ platoId: r.platoId, cantidad: 1 }],
          propinaCentavos: 0,
          direccion: 'Calle de ejemplo 1',
          ...CASA,
          metodoPago: 'efectivo',
          cupon,
        },
        m.e.cliente.token,
      );
    const p = await pedir(codigo);
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    const d = p.datos.desglose;
    // El cupón descuenta justo la comida: el cliente paga la carrera y los cargos del servicio.
    expect(d.envio).toBeGreaterThan(0);
    expect(d.descuento).toBe(450);
    expect(d.pagoRestaurante).toBe(450);
    expect(d.totalCliente).toBe(
      d.envio + d.servicio + d.cargoPedidoPequeno + d.impuesto + d.propina,
    );
    const pago = await m.DB.prepare(
      'SELECT estado, monto, confirmado_por FROM pagos_comida WHERE pedido_id = ?',
    )
      .bind(p.datos.pedidoId)
      .first();
    expect(pago).toEqual({ estado: 'confirmado', monto: 0, confirmado_por: 'divoox:cupon-comida' });
    // El mismo código no sirve dos veces, y el Gerente lo ve ya en un pedido.
    const otra = await pedir(codigo);
    expect(otra.estado).toBeGreaterThanOrEqual(400);
    const lista = await m.como(a.cookie, 'GET', 'food-coupons');
    const suyo = lista.datos.cupones.find((c: { codigo: string }) => c.codigo === codigo);
    expect(suyo).toMatchObject({ estado: 'apartado', combo: 'Arepa reina pepiada' });
    expect(lista.datos.uso).toEqual({ hoy: 2, sinUsar: 1 });
  });
});
