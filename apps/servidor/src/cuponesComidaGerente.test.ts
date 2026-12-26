import { describe, expect, it } from 'vitest';
import {
  PERMISO_COMERCIOS,
  PERMISO_CUPONES_COMIDA,
  diaDelTique,
  textoTiqueCuponComida,
} from '@tumbite/compartido';
import {
  TOPES_CUPON_GERENTE,
  fechasCupon,
  finDelDiaLocal,
  lotesCuponComida,
} from './cuponesComidaGerente';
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
async function comercio(
  m: Mundo,
  nombre: string,
  o: { zona?: string; platos?: number; cuenta?: boolean } = {},
) {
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
  // Su cuenta para recibir pagos: sin ella no se le compran combos.
  if (o.cuenta !== false)
    await m.DB.prepare(
      `INSERT INTO cuentas_cobro_restaurante (id, restaurante_id, pais, moneda, banco, telefono, documento, titular)
       VALUES (?, ?, 'VE', 'VES', 'Banco de ejemplo', '04140000000', 'J-000000001', 'Comercio de ejemplo')`,
    )
      .bind(`${id}-cuenta`, id)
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

// El límite de intentos cuenta por red: cada petición de estas pruebas llega desde una distinta,
// para que el límite por minuto no se confunda con lo que aquí se prueba.
let red = 0;
const otraRed = () => {
  red++;
  return `10.${(red >> 16) & 255}.${(red >> 8) & 255}.${red & 255}`;
};
const enviar = (m: Mundo, cookie: string, cuerpo: unknown) =>
  m.e.m.llamar('POST', '/datos/agent/food-coupons', cuerpo, undefined, {
    cookie,
    'cf-connecting-ip': otraRed(),
  });

let fotos = 0;
/** Cada captura es una imagen distinta, salvo que se pida `misma` (la misma foto subida otra vez). */
async function captura(m: Mundo, cookie: string, misma = false) {
  const foto = new Uint8Array(FOTO_PRUEBA);
  if (!misma) {
    fotos++;
    foto[foto.length - 2] = fotos & 0xff;
    foto[foto.length - 1] = (fotos >> 8) & 0xff;
  }
  const res = await m.e.m.crudo('/datos/agent/food-coupons/proof', {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/webp', 'cf-connecting-ip': otraRed() },
    body: foto as BodyInit,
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
    expect((await enviar(m, a.cookie, lote(c.id, 'captura-falsa-1'))).estado).toBe(403);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM cupones_comida').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
  });

  it('con el permiso genera el lote con su combo, su precio y su vencimiento, y el tique dice todo', async () => {
    const { m, a, c } = await listo();
    await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    await comercio(m, 'Sin Carta De Ejemplo', { platos: 0 });
    await comercio(m, 'Sin Cuenta De Ejemplo', { cuenta: false });
    const ver = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(ver.estado).toBe(200);
    expect(ver.datos.comercios.map((x: { nombre: string }) => x.nombre)).toEqual([
      'Perros De Ejemplo',
    ]);
    // El que tiene carta pero no puede recibir pagos se nombra aparte, para ir a ayudarlo.
    expect(ver.datos.sinCuenta).toEqual([{ nombre: 'Sin Cuenta De Ejemplo', ciudad: 'El Vigía' }]);
    const cap = await captura(m, a.cookie);
    expect(cap.estado).toBe(201);
    const r = await enviar(m, a.cookie, lote(c.id, cap.captura));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.codigos).toHaveLength(30);
    expect(new Set(r.datos.codigos).size).toBe(30);
    const anotado = await m.DB.prepare(
      'SELECT combo, valor, cantidad, origen, agente_id, zona_id, captura, vence_en, vence_dia, captura_huella FROM lotes_cupon_comida WHERE lote = ?',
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
      // Sirve hasta el final de ESE día en El Vigía (cuatro horas detrás de UTC).
      vence_dia: VENCE,
      vence_en: finDelDiaLocal(VENCE, 'America/Caracas'),
    });
    expect(String(anotado?.vence_en) > `${VENCE} 23:59:59`).toBe(true);
    expect(String(anotado?.captura_huella)).toMatch(/^[0-9a-f]{64}$/);
    expect(String(anotado?.captura)).toContain(`cupon-combo/${a.id}/`);
    // Ninguna caja se mueve: solo queda anotado.
    const libro = await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_libro WHERE agente_id = ?')
      .bind(a.id)
      .first<{ n: number }>();
    expect(libro?.n).toBe(0);
    const lista = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(lista.datos.uso).toEqual({ hoy: 30, sinUsar: 30 });
    expect(lista.datos.lotes).toHaveLength(1);
    expect(lista.datos.lotes[0]).toMatchObject({
      lote: r.datos.lote,
      combo: 'Perro caliente con refresco',
      valor: 500,
      cantidad: 30,
      vence: VENCE,
      libres: 30,
      enPedido: 0,
      usados: 0,
      vencidos: 0,
      anulados: 0,
    });
    expect(lista.datos.siguiente).toBeNull();
    const suyos = await m.como(a.cookie, 'GET', `food-coupons/${r.datos.lote}`);
    expect(suyos.datos.cupones).toHaveLength(30);
    const uno = suyos.datos.cupones[0];
    expect(uno).toMatchObject({
      combo: 'Perro caliente con refresco',
      estado: 'libre',
      valor: 500,
      vence: VENCE,
    });
    const tique = textoTiqueCuponComida(
      {
        codigo: uno.codigo,
        valor: uno.valor,
        moneda: uno.moneda,
        restaurante: uno.restaurante,
        combo: uno.combo,
        vence: uno.vence,
      },
      'es',
    );
    expect(tique).toContain('Combo: Perro caliente con refresco');
    expect(tique).toContain('La comida es gratis');
    expect(tique).toContain('le pagas al conductor la carrera y el servicio');
    expect(tique).toContain(uno.codigo);
    expect(tique).toContain(diaDelTique(VENCE, 'es'));
    expect(tique).not.toContain(VENCE);
    expect(tique).not.toMatch(/repartidor/i);
    // El equipo ve el lote con su Gerente y su captura.
    const equipo = await m.admin('GET', 'cupones-comida');
    expect(equipo.datos.cupones[0]).toMatchObject({
      origen: 'gerente',
      gerente: 'Gerente De Ejemplo',
      conCaptura: true,
      vence: VENCE,
    });
    expect(equipo.datos.lotes[0]).toMatchObject({
      lote: r.datos.lote,
      origen: 'gerente',
      gerente: 'Gerente De Ejemplo',
      conCaptura: true,
      cantidad: 30,
      libres: 30,
    });
    const foto = await m.e.m.crudo(`/datos/admin/cupones-comida/lotes/${r.datos.lote}/captura`, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    expect(foto.status, await foto.clone().text()).toBe(200);
  });

  it('el comercio recibe el aviso de la compra en su campana', async () => {
    const { m, a, c } = await listo();
    const cap = await captura(m, a.cookie);
    expect((await enviar(m, a.cookie, lote(c.id, cap.captura))).estado).toBe(201);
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
    expect((await enviar(m, a.cookie, lote(c.id, ''))).estado).toBe(422);
    expect((await enviar(m, a.cookie, lote(c.id, 'no-existe-12345'))).estado).toBe(422);
    const otro = await m.agente('Otra Gerente De Ejemplo', VALENCIA);
    await encender(m, otro.id, PERMISO_COMERCIOS);
    await encender(m, otro.id, PERMISO_CUPONES_COMIDA);
    const ajena = await captura(m, otro.cookie);
    expect((await enviar(m, a.cookie, lote(c.id, ajena.captura))).estado).toBe(422);
    const cap = await captura(m, a.cookie);
    expect((await enviar(m, a.cookie, lote(c.id, cap.captura))).estado).toBe(201);
    const repetida = await enviar(m, a.cookie, lote(c.id, cap.captura));
    expect(repetida.estado).toBe(409);
    expect(repetida.datos).toMatchObject({ campo: 'captura' });
  });

  it('la misma imagen subida dos veces no respalda dos compras', async () => {
    const { m, a, c } = await listo();
    const una = await captura(m, a.cookie, true);
    const otra = await captura(m, a.cookie, true);
    // Son dos archivos distintos con la misma foto.
    expect(una.captura).not.toBe(otra.captura);
    expect((await enviar(m, a.cookie, lote(c.id, una.captura))).estado).toBe(201);
    const segunda = await enviar(m, a.cookie, lote(c.id, otra.captura));
    expect(segunda.estado).toBe(409);
    expect(segunda.datos).toMatchObject({ campo: 'captura' });
    const lotes = await m.DB.prepare('SELECT COUNT(*) AS n FROM lotes_cupon_comida').first<{
      n: number;
    }>();
    expect(lotes?.n).toBe(1);
  });

  it('un comercio sin su cuenta para recibir pagos no recibe cupones: se dice por qué', async () => {
    const { m, a } = await listo();
    const sin = await comercio(m, 'Sin Cuenta De Ejemplo', { cuenta: false });
    const cap = await captura(m, a.cookie);
    const r = await enviar(m, a.cookie, lote(sin.id, cap.captura));
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toMatch(/cuenta para recibir pagos|account to receive payments/);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM cupones_comida').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
  });

  it('el último día sirve hasta el final de ESE día en la ciudad, no en la hora del servidor', () => {
    // 15 de enero en Caracas termina el 16 a las 03:59:59 UTC.
    expect(finDelDiaLocal('2027-01-15', 'America/Caracas')).toBe('2027-01-16 03:59:59');
    // Con horario de verano: Detroit en julio va cuatro horas detrás; en enero, cinco.
    expect(finDelDiaLocal('2027-07-10', 'America/Detroit')).toBe('2027-07-11 03:59:59');
    expect(finDelDiaLocal('2027-01-15', 'America/Detroit')).toBe('2027-01-16 04:59:59');
    // A las 9 de la noche del 15 en Caracas ya es 16 en UTC: «hoy» sigue siendo el 15.
    const noche = new Date('2027-01-16T01:00:00Z');
    expect(fechasCupon('America/Caracas', noche)).toEqual({
      hoy: '2027-01-15',
      maximo: '2027-03-16',
    });
  });

  it('un cupón vencido se ve «vencido» y deja de contar como sin usar', async () => {
    const { m, a, c } = await listo();
    const cap = await captura(m, a.cookie);
    const r = await enviar(m, a.cookie, lote(c.id, cap.captura, { cantidad: 3 }));
    expect(r.estado).toBe(201);
    await m.DB.prepare(
      "UPDATE cupones_comida SET vence_en = datetime('now', '-1 minute') WHERE codigo = ?",
    )
      .bind(r.datos.codigos[0])
      .run();
    const lista = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(lista.datos.lotes[0]).toMatchObject({ libres: 2, vencidos: 1 });
    expect(lista.datos.uso.sinUsar).toBe(2);
    const suyos = await m.como(a.cookie, 'GET', `food-coupons/${r.datos.lote}`);
    const estados = suyos.datos.cupones.map((x: { estado: string }) => x.estado).sort();
    expect(estados).toEqual(['libre', 'libre', 'vencido']);
    // Los tiques de un lote ajeno no se ven.
    const otro = await m.agente('Otra Gerente De Ejemplo', VALENCIA);
    await encender(m, otro.id, PERMISO_COMERCIOS);
    await encender(m, otro.id, PERMISO_CUPONES_COMIDA);
    expect((await m.como(otro.cookie, 'GET', `food-coupons/${r.datos.lote}`)).estado).toBe(404);
  });

  it('tope de doscientos sin usar: dos lotes a la vez no lo saltan', async () => {
    const { m, a, c } = await listo();
    const generar = async (cantidad: number) => {
      const cap = (await captura(m, a.cookie)).captura;
      return enviar(m, a.cookie, lote(c.id, cap, { cantidad }));
    };
    // 170 sin usar, generados en días anteriores (el tope del día no estorba).
    for (const cantidad of [40, 40, 40, 40, 10]) {
      expect((await generar(cantidad)).estado).toBe(201);
      await m.DB.prepare(
        "UPDATE lotes_cupon_comida SET creado_en = datetime('now', '-3 days') WHERE creado_en >= datetime('now', 'start of day')",
      ).run();
    }
    expect((await m.como(a.cookie, 'GET', 'food-coupons')).datos.uso).toEqual({
      hoy: 0,
      sinUsar: 170,
    });
    const [uno, dos] = await Promise.all([generar(30), generar(30)]);
    expect([uno.estado, dos.estado].sort()).toEqual([201, 409]);
    const libres = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM cupones_comida WHERE estado = 'libre'",
    ).first<{ n: number }>();
    expect(libres?.n).toBe(200);
  });

  it('si falla a mitad, no queda un lote cojo ni se quema la captura', async () => {
    const { m, a, c } = await listo();
    const cap = await captura(m, a.cookie);
    const base = m.DB as unknown as { batch: (...x: unknown[]) => Promise<unknown> };
    const deVerdad = base.batch;
    base.batch = () => Promise.reject(new Error('fallo de la base a propósito'));
    const roto = await enviar(m, a.cookie, lote(c.id, cap.captura));
    base.batch = deVerdad;
    expect(roto.estado).toBeGreaterThanOrEqual(500);
    const cuenta = await m.DB.prepare(
      'SELECT (SELECT COUNT(*) FROM lotes_cupon_comida) AS lotes, (SELECT COUNT(*) FROM cupones_comida) AS cupones',
    ).first<{ lotes: number; cupones: number }>();
    expect(cuenta).toEqual({ lotes: 0, cupones: 0 });
    // La misma captura sirve para reintentar, y el día no quedó contado.
    const bien = await enviar(m, a.cookie, lote(c.id, cap.captura));
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(201);
    expect((await m.como(a.cookie, 'GET', 'food-coupons')).datos.uso).toEqual({
      hoy: 30,
      sinUsar: 30,
    });
  });

  it('si anula el equipo, también queda el rastro en el lote y el comercio se entera', async () => {
    const { m, a, c } = await listo();
    const cap = await captura(m, a.cookie);
    const r = await enviar(m, a.cookie, lote(c.id, cap.captura, { cantidad: 5 }));
    expect(r.estado).toBe(201);
    const avisos = async () =>
      (
        await m.DB.prepare(
          'SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid',
        )
          .bind(c.dueno)
          .all<{ titulo_es: string }>()
      ).results.map((x) => x.titulo_es);
    const rastro = () =>
      m.DB.prepare(
        'SELECT anulado_en, anulado_por, anulados FROM lotes_cupon_comida WHERE lote = ?',
      )
        .bind(r.datos.lote)
        .first<{
          anulado_en: string | null;
          anulado_por: string | null;
          anulados: number | null;
        }>();
    // Un solo cupón, por su código.
    const uno = await m.admin('POST', 'cupones-comida/anular', { codigo: r.datos.codigos[0] });
    expect(uno.datos.anulados).toBe(1);
    expect(await rastro()).toMatchObject({ anulados: 1 });
    expect((await rastro())?.anulado_en).toBeTruthy();
    expect((await rastro())?.anulado_por).toBeTruthy();
    expect((await avisos()).at(-1)).toBe('Se anuló 1 cupón de comida');
    // El resto del lote.
    const resto = await m.admin('POST', 'cupones-comida/anular', { lote: r.datos.lote });
    expect(resto.datos.anulados).toBe(4);
    expect(await rastro()).toMatchObject({ anulados: 5 });
    expect((await avisos()).at(-1)).toBe('Se anularon 4 cupones de comida');
    // Anular lo ya anulado no avisa otra vez.
    const antes = (await avisos()).length;
    expect(
      (await m.admin('POST', 'cupones-comida/anular', { lote: r.datos.lote })).datos.anulados,
    ).toBe(0);
    expect((await avisos()).length).toBe(antes);
  });

  it('la nota interna del equipo nunca le llega al comercio, ni en un lote viejo sin su fila', async () => {
    const { m, c } = await listo();
    const r = await m.admin('POST', 'cupones-comida', {
      restauranteId: c.id,
      valor: 300,
      cantidad: 3,
      combo: 'Combo de ejemplo',
      nota: 'NOTA PRIVADA del equipo',
      vence: VENCE,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    // Como un lote del equipo de antes de este candado: sus cupones existen, su fila de lote no.
    await m.DB.prepare('DELETE FROM lotes_cupon_comida WHERE lote = ?').bind(r.datos.lote).run();
    const uno = await m.admin('POST', 'cupones-comida/anular', { codigo: r.datos.codigos[0] });
    expect(uno.datos.anulados).toBe(1);
    const aviso = await m.DB.prepare(
      'SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC LIMIT 1',
    )
      .bind(c.dueno)
      .first<Record<string, string>>();
    expect(aviso?.titulo_es).toBe('Se anuló 1 cupón de comida');
    expect(aviso?.cuerpo_es).toBe(
      '1 de los 3 cupones ya no se va a usar. Los pedidos con los demás cupones siguen llegando como siempre.',
    );
    expect(JSON.stringify(aviso)).not.toContain('NOTA PRIVADA');
    // Un lote de un solo cupón no dice «1 de los 1».
    const solo = await m.admin('POST', 'cupones-comida', {
      restauranteId: c.id,
      valor: 300,
      cantidad: 1,
      combo: 'Combo de ejemplo',
      nota: '',
      vence: VENCE,
    });
    await m.admin('POST', 'cupones-comida/anular', { lote: solo.datos.lote });
    const unico = await m.DB.prepare(
      'SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC LIMIT 1',
    )
      .bind(c.dueno)
      .first<Record<string, string>>();
    expect(unico?.cuerpo_es).toBe('«Combo de ejemplo»: ese cupón ya no se va a usar.');
    expect(unico?.cuerpo_en).toBe('“Combo de ejemplo”: that coupon will no longer be used.');
    // Un código que no existe no rompe nada.
    const nada = await m.admin('POST', 'cupones-comida/anular', { codigo: 'CNOEXISTE9' });
    expect(nada.estado).toBe(200);
    expect(nada.datos.anulados).toBe(0);
  });

  it('un lote del equipo que falla al crear sus cupones no deja el lote anotado', async () => {
    const { m, c } = await listo();
    const cuerpo = {
      restauranteId: c.id,
      valor: 300,
      cantidad: 3,
      combo: 'Combo de ejemplo',
      nota: '',
      vence: VENCE,
    };
    const base = m.DB as unknown as { prepare: (sql: string) => unknown };
    const deVerdad = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      if (sql.includes('INSERT INTO cupones_comida'))
        throw new Error('fallo de la base a propósito');
      return deVerdad(sql);
    };
    const roto = await m.admin('POST', 'cupones-comida', cuerpo);
    base.prepare = deVerdad;
    expect(roto.estado).toBeGreaterThanOrEqual(500);
    const cuenta = await m.DB.prepare(
      'SELECT (SELECT COUNT(*) FROM lotes_cupon_comida) AS lotes, (SELECT COUNT(*) FROM cupones_comida) AS cupones',
    ).first<{ lotes: number; cupones: number }>();
    expect(cuenta).toEqual({ lotes: 0, cupones: 0 });
    const bien = await m.admin('POST', 'cupones-comida', cuerpo);
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(201);
    const lista = await m.admin('GET', 'cupones-comida');
    expect(lista.datos.lotes[0]).toMatchObject({
      lote: bien.datos.lote,
      origen: 'equipo',
      libres: 3,
    });
  });

  it('los lotes llegan por páginas: uno viejo con cupones sin usar no se pierde', async () => {
    const { m, a, c } = await listo();
    const lotes: string[] = [];
    for (let i = 0; i < 3; i++) {
      const cap = (await captura(m, a.cookie)).captura;
      const r = await enviar(m, a.cookie, lote(c.id, cap, { cantidad: 2 }));
      expect(r.estado).toBe(201);
      lotes.push(r.datos.lote);
    }
    const primera = await lotesCuponComida(m.DB, { agenteId: a.id, limite: 2 });
    expect(primera.lotes).toHaveLength(2);
    expect(primera.siguiente).toBeTruthy();
    const segunda = await lotesCuponComida(m.DB, {
      agenteId: a.id,
      limite: 2,
      antesDe: primera.siguiente,
    });
    expect(segunda.lotes).toHaveLength(1);
    expect(segunda.siguiente).toBeNull();
    expect([...primera.lotes, ...segunda.lotes].map((l) => l.lote).sort()).toEqual(
      [...lotes].sort(),
    );
    // Por la ruta, con el mismo cursor.
    const ruta = await m.como(
      a.cookie,
      'GET',
      `food-coupons?before=${encodeURIComponent(String(primera.siguiente))}`,
    );
    expect(ruta.datos.lotes.map((l: { lote: string }) => l.lote)).toEqual(
      segunda.lotes.map((l) => l.lote),
    );
  });

  it('nunca para un comercio de otra ciudad, sin carta, ni con un precio o una fecha fuera de tope', async () => {
    const { m, a, c } = await listo();
    const lejos = await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    const vacio = await comercio(m, 'Sin Carta De Ejemplo', { platos: 0 });
    const cap = (await captura(m, a.cookie)).captura;
    const intento = async (mas: Record<string, unknown>, rid = c.id) =>
      (await enviar(m, a.cookie, lote(rid, cap, mas))).estado;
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
      return enviar(m, a.cookie, lote(c.id, cap, { cantidad }));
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
    const r = await enviar(m, a.cookie, lote(c.id, cap, { cantidad: 5 }));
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
    const despues = await m.como(a.cookie, 'GET', 'food-coupons');
    expect(despues.datos.uso.sinUsar).toBe(0);
    expect(despues.datos.lotes[0]).toMatchObject({ libres: 0, anulados: 5 });
    // Queda el rastro en el lote y el comercio se entera.
    const rastro = await m.DB.prepare(
      'SELECT anulado_en, anulado_por, anulados FROM lotes_cupon_comida WHERE lote = ?',
    )
      .bind(r.datos.lote)
      .first<{ anulado_en: string | null; anulado_por: string | null; anulados: number | null }>();
    expect(rastro?.anulado_en).toBeTruthy();
    expect(rastro).toMatchObject({ anulado_por: a.id, anulados: 5 });
    const aviso = await m.DB.prepare(
      'SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC LIMIT 1',
    )
      .bind(c.dueno)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toBe('Se anularon 5 cupones de comida');
    // Anular otra vez no anula nada ni vuelve a avisar.
    const otraVez = await m.como(a.cookie, 'POST', `food-coupons/${r.datos.lote}/void`);
    expect(otraVez.datos.anulados).toBe(0);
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
    const l = await enviar(
      m,
      a.cookie,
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
    expect(lista.datos.lotes[0]).toMatchObject({ libres: 1, enPedido: 1, usados: 0 });
    const suyos = await m.como(a.cookie, 'GET', `food-coupons/${l.datos.lote}`);
    const suyo = suyos.datos.cupones.find((c: { codigo: string }) => c.codigo === codigo);
    expect(suyo).toMatchObject({ estado: 'apartado', combo: 'Arepa reina pepiada' });
    expect(lista.datos.uso).toEqual({ hoy: 2, sinUsar: 1 });
  });
});
