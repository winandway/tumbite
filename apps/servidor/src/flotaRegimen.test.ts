import { describe, expect, it } from 'vitest';
import { limiteCredito, poderParaComision } from './creditoConductor';
import { reservarComisionViaje } from './finanzas/conductor';
import { CLAVE_COBRO_DESDE, comisionFlota, relojFlota, semanaFlota } from './flotaRegimen';
import { ORIGEN_CCS, abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { darRegaloConductorNuevo } from './saldoConductores';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia) — todos los países con prepago (arranca en El
 * Vigía). Entrar a la flota de un Socio de Flota cambia la forma de cobro: el regalo a cero (con su
 * asiento «paso a flota»), su dinero intacto y a su favor, trabaja sin recargar con el tope de 50 USD
 * por carro y, con el interruptor del cobro semanal encendido, el corte del jueves pausa a quien no pagó
 * hasta que se confirme su pago. El equipo agrega y quita conductores desde el superadmin, con registro.
 */
const CIUDAD = 'VE-ZZ-REGIMEN';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Régimen Ejemplo', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 30, 1)`,
  )
    .bind(CIUDAD)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/socios-flota',
    { nombre: 'Socio Ejemplo', zonaId: CIUDAD },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const socio = r.datos.socio as { id: string; codigo: string };
  const conductor = async (nombre: string) => {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    )
      .bind(c.id, CIUDAD)
      .run();
    return c;
  };
  // C-FLOTA-REGIMEN: la fecha de inicio del cobro sale de Configuración. Las pruebas de siempre la
  // ponen en el pasado (así no dependen del día en que corren); las de la fecha, la fijan ellas.
  await m.DB.prepare("UPDATE config SET valor = '2020-01-01 04:00:00' WHERE clave = ?")
    .bind(CLAVE_COBRO_DESDE)
    .run();
  const libro = (id: string, monto: number, concepto: string, en?: string) =>
    m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
       VALUES (?, ?, 'prepago', 'VE', 'USD', ?, ?, ?, COALESCE(?, datetime('now')))`,
    )
      .bind(crypto.randomUUID(), id, monto, concepto, `prueba:${crypto.randomUUID()}`, en ?? null)
      .run();
  const saldo = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  const agregar = (usuarioId: string) =>
    m.llamar(
      'POST',
      `/datos/admin/socios-flota/${socio.id}/conductores`,
      { usuarioId },
      admin.token,
    );
  const interruptor = (encendido: boolean) =>
    m.llamar('PUT', '/datos/admin/flota-cobro-semanal', { encendido }, admin.token);
  return { m, admin, socio, conductor, libro, saldo, agregar, interruptor };
}

describe('C-FLOTA-REGIMEN: la semana de la flota', () => {
  it('va de viernes a jueves y se paga el jueves a las 11:59 p. m. de Venezuela', () => {
    const s = semanaFlota(new Date('2026-12-16T15:00:00Z'));
    expect(s).toEqual({
      semana: '2026-12-11',
      desde: '2026-12-11 04:00:00',
      hasta: '2026-12-18 04:00:00',
      diaPago: '2026-12-17',
      vence: '2026-12-18 03:59:00',
    });
    // El jueves a las 11:59 p. m. de Venezuela todavía es esa semana; a la medianoche empieza otra.
    expect(semanaFlota(new Date('2026-12-18T03:59:59Z')).semana).toBe('2026-12-11');
    expect(semanaFlota(new Date('2026-12-18T04:00:00Z')).semana).toBe('2026-12-18');
  });
});

describe('C-FLOTA-REGIMEN: agregar a la flota desde el superadmin', () => {
  it('el regalo queda en cero con su asiento y su dinero NO se borra', async () => {
    const e = await escenario();
    const c = await e.conductor('Carlos Carro');
    await e.libro(c.id, 500, 'carga_regalo_nuevo');
    await e.libro(c.id, 300, 'recarga_agente');
    // Una comisión de 1 USD: sale del regalo primero.
    await e.libro(c.id, -100, 'reserva_viaje:car');
    expect(await e.saldo(c.id)).toBe(700);
    const r = await e.agregar(c.id);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ promoBorrado: 400, saldoPropio: 300 });
    // Lo suyo (3 USD) queda a su favor.
    expect(await e.saldo(c.id)).toBe(300);
    const asiento = await e.m.DB.prepare(
      "SELECT monto, autor_id FROM libro WHERE cuenta_id = ? AND concepto = 'paso_flota'",
    )
      .bind(c.id)
      .first<{ monto: number; autor_id: string }>();
    expect(asiento).toEqual({ monto: -400, autor_id: e.admin.id });
    // Queda en la flota y el alta registra quién y cuándo.
    const f = await e.m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ socio_id: string }>();
    expect(f?.socio_id).toBe(e.socio.id);
    const alta = await e.m.DB.prepare(
      "SELECT via, autor_id, promo_borrado, saldo_propio, creado_en FROM flota_altas WHERE usuario_id = ? AND accion = 'alta'",
    )
      .bind(c.id)
      .first<Record<string, unknown>>();
    expect(alta).toMatchObject({
      via: 'admin',
      autor_id: e.admin.id,
      promo_borrado: 400,
      saldo_propio: 300,
    });
    expect(alta?.creado_en).toBeTruthy();
    // Se entera en Driver y en la campana, sin promesas de dinero.
    const aviso = await e.m.DB.prepare(
      'SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY id DESC LIMIT 1',
    )
      .bind(c.id)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.cuerpo_es).toBe(
      'Ahora eres parte de la flota del Fleet Partner Socio Ejemplo. Trabajas sin recargar y pagas cada semana lo que trabajaste.',
    );
    expect(aviso?.cuerpo_es).not.toMatch(/\$|USD|gan/i);
  });

  it('sin regalo no se borra nada: lo cargado con su dinero sigue entero', async () => {
    const e = await escenario();
    const c = await e.conductor('Rita Ruta');
    await e.libro(c.id, 800, 'recarga_agente');
    const r = await e.agregar(c.id);
    expect(r.estado).toBe(201);
    expect(r.datos.promoBorrado).toBe(0);
    expect(await e.saldo(c.id)).toBe(800);
    const asiento = await e.m.DB.prepare(
      "SELECT 1 FROM libro WHERE cuenta_id = ? AND concepto = 'paso_flota'",
    )
      .bind(c.id)
      .first();
    expect(asiento).toBeNull();
  });

  it('el regalo que ya se gastó no se cobra: solo se borra lo que le quedaba del regalo', async () => {
    const e = await escenario();
    const c = await e.conductor('Pedro Pick');
    await e.libro(c.id, 500, 'carga_regalo_nuevo');
    await e.libro(c.id, -500, 'reserva_viaje:car');
    await e.libro(c.id, 200, 'recarga_agente');
    const r = await e.agregar(c.id);
    expect(r.datos.promoBorrado).toBe(0);
    expect(await e.saldo(c.id)).toBe(200);
  });

  it('un conductor de otra flota no se mueve; se puede quitar y queda registrado', async () => {
    const e = await escenario();
    const c = await e.conductor('Ana Auto');
    expect((await e.agregar(c.id)).estado).toBe(201);
    // Dos veces: no duplica el alta.
    expect((await e.agregar(c.id)).estado).toBe(409);
    const q = await e.m.llamar(
      'DELETE',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/${c.id}`,
      undefined,
      e.admin.token,
    );
    expect(q.estado, JSON.stringify(q.datos)).toBe(200);
    const f = await e.m.DB.prepare('SELECT 1 FROM flota_socio WHERE usuario_id = ?')
      .bind(c.id)
      .first();
    expect(f).toBeNull();
    const baja = await e.m.DB.prepare(
      "SELECT autor_id FROM flota_altas WHERE usuario_id = ? AND accion = 'baja'",
    )
      .bind(c.id)
      .first<{ autor_id: string }>();
    expect(baja?.autor_id).toBe(e.admin.id);
    // Fuera de la flota vuelve al crédito de su ciudad (sin historia de saldo, ninguno).
    expect(await limiteCredito(e.m.DB, c.id)).toBe(0);
  });

  it('el buscador encuentra por nombre, placa y cédula y dice en qué flota está', async () => {
    const e = await escenario();
    const c = await e.conductor('Josefina Vigía');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO datos_documento (usuario_id, nombre, numero) VALUES (?, 'Josefina Vigía', 'V-12.345.678')",
      ).bind(c.id),
      e.m.DB.prepare(
        "INSERT INTO repartidor_datos (usuario_id, placa) VALUES (?, 'AB123CD') ON CONFLICT(usuario_id) DO UPDATE SET placa = excluded.placa",
      ).bind(c.id),
    ]);
    const buscar = (q: string) =>
      e.m.llamar(
        'GET',
        `/datos/admin/socios-flota/${e.socio.id}/buscar?q=${encodeURIComponent(q)}`,
        undefined,
        e.admin.token,
      );
    for (const q of ['josefina', '12345678', 'V-12.345.678', 'AB123']) {
      const r = await buscar(q);
      expect(r.estado, `${q}: ${JSON.stringify(r.datos)}`).toBe(200);
      expect(
        (r.datos.conductores as { id: string }[]).map((x) => x.id),
        q,
      ).toContain(c.id);
    }
    expect((await buscar('josefina')).datos.conductores[0].flota).toBeNull();
    await e.agregar(c.id);
    expect((await buscar('josefina')).datos.conductores[0].flota).toBe('Socio Ejemplo');
  });

  it('entrar con el código del socio también cambia la forma de cobro', async () => {
    const e = await escenario();
    const c = await e.conductor('Luisa Lista');
    await e.libro(c.id, 500, 'carga_regalo_nuevo');
    const r = await e.m.llamar(
      'POST',
      '/datos/repartidor/invitacion',
      { codigo: e.socio.codigo },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await e.saldo(c.id)).toBe(0);
    const alta = await e.m.DB.prepare(
      "SELECT via FROM flota_altas WHERE usuario_id = ? AND accion = 'alta'",
    )
      .bind(c.id)
      .first<{ via: string }>();
    expect(alta?.via).toBe('codigo');
  });
});

describe('C-FLOTA-REGIMEN: trabaja sin recargar, con el tope de 50 USD por carro', () => {
  it('sin haber tenido saldo nunca, en la flota tiene 50 USD de crédito; fuera, ninguno', async () => {
    const e = await escenario();
    const dentro = await e.conductor('Dentro Flota');
    const fuera = await e.conductor('Fuera Flota');
    await e.agregar(dentro.id);
    expect(await limiteCredito(e.m.DB, dentro.id)).toBe(5_000);
    expect(await limiteCredito(e.m.DB, fuera.id)).toBe(0);
    const poder = await poderParaComision(e.m.DB, [dentro.id, fuera.id], 'VE', 'USD');
    expect(poder.get(dentro.id)).toBe(5_000);
    expect(poder.get(fuera.id)).toBe(0);
    // Al llegar a 50 USD de deuda ya no le alcanza para otra comisión: deja de recibir viajes.
    await e.libro(dentro.id, -5_000, 'reserva_viaje:car');
    expect((await poderParaComision(e.m.DB, [dentro.id], 'VE', 'USD')).get(dentro.id)).toBe(0);
  });

  it('a quien está en la flota no se le da el regalo de arranque', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, encendido_en)
       VALUES (?, 500, 30000, 1, datetime('now', '-1 day'))`,
    )
      .bind(CIUDAD)
      .run();
    const dentro = await e.conductor('Dentro Regalo');
    const fuera = await e.conductor('Fuera Regalo');
    await e.agregar(dentro.id);
    expect(await darRegaloConductorNuevo(e.m.DB, fuera.id, undefined, { manual: true })).toBe(500);
    expect(await darRegaloConductorNuevo(e.m.DB, dentro.id, undefined, { manual: true })).toBe(0);
  });

  it('Driver ve que es de la flota, cuánto debe y el día de pago', async () => {
    const e = await escenario();
    const c = await e.conductor('Driver Flota');
    await e.agregar(c.id);
    await e.libro(c.id, -750, 'reserva_viaje:car');
    const r = await e.m.llamar('GET', '/datos/repartidor/credito', undefined, c.token);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ limite: 5_000, debe: 750 });
    expect(r.datos.flota).toMatchObject({
      socio: 'Socio Ejemplo',
      deuda: 750,
      tope: 5_000,
      estado: 'al_dia',
      cobroSemanal: false,
    });
    expect(r.datos.flota.diaPago).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('C-FLOTA-REGIMEN: el cobro semanal, detrás de su interruptor', () => {
  it('apagado de fábrica: el reloj no corta ni pausa a nadie', async () => {
    const e = await escenario();
    const c = await e.conductor('Sin Corte');
    await e.agregar(c.id);
    await e.libro(c.id, -2_000, 'reserva_viaje:car');
    const g = await e.m.llamar('GET', '/datos/admin/flota-cobro-semanal', undefined, e.admin.token);
    expect(g.datos.encendido).toBe(false);
    const r = await relojFlota(null, e.m.DB, new Date(Date.now() + 7 * 86_400_000));
    expect(r.encendido).toBe(false);
    expect(await limiteCredito(e.m.DB, c.id)).toBe(5_000);
  });

  it('encendido: quien no pagó al corte se pausa, y vuelve al confirmarse su pago', async () => {
    const e = await escenario();
    const debe = await e.conductor('Debe Mucho');
    const alDia = await e.conductor('Al Dia');
    await e.agregar(debe.id);
    await e.agregar(alDia.id);
    for (const c of [debe, alDia])
      await e.m.DB.prepare(
        "UPDATE flota_socio SET creado_en = '2026-12-14 12:00:00' WHERE usuario_id = ?",
      )
        .bind(c.id)
        .run();
    await e.libro(debe.id, -2_000, 'reserva_viaje:car', '2026-12-20 15:00:00');
    expect((await e.interruptor(true)).estado).toBe(200);
    // El reloj del viernes siguiente corta la semana en la que se hizo la deuda.
    const viernes = new Date('2026-12-25T05:00:00Z');
    const r = await relojFlota(null, e.m.DB, viernes);
    expect(r).toMatchObject({ encendido: true, cortados: 1 });
    const corte = await e.m.DB.prepare(
      "SELECT monto FROM flota_cortes WHERE conductor_id = ? AND tipo = 'corte'",
    )
      .bind(debe.id)
      .first<{ monto: number }>();
    expect(corte?.monto).toBe(2_000);
    expect(await limiteCredito(e.m.DB, debe.id)).toBe(0);
    expect(await limiteCredito(e.m.DB, alDia.id)).toBe(5_000);
    // Otra vuelta no duplica.
    expect((await relojFlota(null, e.m.DB, viernes)).cortados).toBe(0);
    // Un pago parcial no lo reactiva; el pago completo sí.
    await e.libro(debe.id, 1_000, 'recarga_agente', '2026-12-25 12:00:00');
    expect(await limiteCredito(e.m.DB, debe.id)).toBe(0);
    await e.libro(debe.id, 1_000, 'recarga_agente', '2026-12-25 13:00:00');
    expect(await limiteCredito(e.m.DB, debe.id)).toBe(5_000);
  });

  it('apagar el interruptor levanta las pausas al instante', async () => {
    const e = await escenario();
    const c = await e.conductor('Pausa Apagada');
    await e.agregar(c.id);
    await e.m.DB.prepare(
      "UPDATE flota_socio SET creado_en = '2026-12-14 12:00:00' WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    await e.libro(c.id, -2_000, 'reserva_viaje:car', '2026-12-20 15:00:00');
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, new Date('2026-12-25T05:00:00Z'));
    expect(await limiteCredito(e.m.DB, c.id)).toBe(0);
    await e.interruptor(false);
    expect(await limiteCredito(e.m.DB, c.id)).toBe(5_000);
  });

  it('el socio ve cuántos tiene, lo que debe cada uno y su estado', async () => {
    const e = await escenario();
    const dueno = await e.m.cuenta('repartidor', 'Luis Socio');
    const cuenta = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(dueno.id)
      .first<{ correo: string }>();
    await e.m.llamar(
      'PUT',
      `/datos/admin/socios-flota/${e.socio.id}`,
      { cuenta: cuenta?.correo },
      e.admin.token,
    );
    const a = await e.conductor('Carro Uno');
    const b = await e.conductor('Carro Dos');
    await e.agregar(a.id);
    await e.agregar(b.id);
    await e.libro(a.id, -4_500, 'reserva_viaje:car');
    const r = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.resumen.total).toBe(2);
    expect(r.datos.resumen.deuda).toBe(4_500);
    const uno = (
      r.datos.conductores as { id: string; cuenta: { deuda: number; estado: string } }[]
    ).find((x) => x.id === a.id);
    expect(uno?.cuenta).toMatchObject({ deuda: 4_500, estado: 'cerca_del_tope' });
    // Su 3 % solo se muestra con el cobro semanal encendido (todavía no hay forma de pagárselo).
    expect(r.datos.participacion).toBeNull();
  });
});

describe('C-FLOTA-REGIMEN: las decisiones de Richard del 16 dic 2026', () => {
  /** El viernes 25 a la 1:00 a. m. de Venezuela: corta la semana del viernes 18 al jueves 24. */
  const VIERNES_25 = new Date('2026-12-25T05:00:00Z');
  const desde = (e: Awaited<ReturnType<typeof escenario>>, valor: string) =>
    e.m.DB.prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind(valor, CLAVE_COBRO_DESDE)
      .run();
  const altaEn = (e: Awaited<ReturnType<typeof escenario>>, id: string, en: string) =>
    e.m.DB.prepare('UPDATE flota_socio SET creado_en = ? WHERE usuario_id = ?').bind(en, id).run();
  const corteDe = async (e: Awaited<ReturnType<typeof escenario>>, id: string) =>
    e.m.DB.prepare(
      "SELECT monto, comision FROM flota_cortes WHERE conductor_id = ? AND tipo = 'corte' AND semana = '2026-12-18'",
    )
      .bind(id)
      .first<{ monto: number; comision: number }>();

  it('la fecha de inicio vive en Configuración: de fábrica, el viernes 18 a las 00:00 de Venezuela', async () => {
    const e = await escenario();
    const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
    const fabrica = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_COBRO_DESDE)
      .first<{ valor: string }>();
    expect(fabrica?.valor).toBe('2026-12-18 04:00:00');
    // El equipo la cambia desde el panel (un día, que empieza a las 00:00 de Venezuela).
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/flota-cobro-semanal',
      { encendido: false, desde: '2026-12-18' },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const g = await e.m.llamar('GET', '/datos/admin/flota-cobro-semanal', undefined, e.admin.token);
    expect(g.datos).toMatchObject({ encendido: false, desde: '2026-12-18 04:00:00' });
  });

  it('lo trabajado antes de la fecha de inicio es de gracia y no entra en ningún corte', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const c = await e.conductor('Gracia Antes');
    await e.agregar(c.id);
    await altaEn(e, c.id, '2026-12-14 12:00:00');
    // El jueves 17 a las 11:00 p. m. de Venezuela: gracia. El sábado 19: se cobra.
    await e.libro(c.id, -800, 'reserva_viaje:car', '2026-12-18 03:00:00');
    await e.libro(c.id, -1_200, 'reserva_viaje:car', '2026-12-19 15:00:00');
    await e.interruptor(true);
    // El primer viernes (18) no hay nada que cortar: la semana anterior entera es de gracia.
    expect((await relojFlota(null, e.m.DB, new Date('2026-12-18T05:00:00Z'))).cortados).toBe(0);
    await relojFlota(null, e.m.DB, VIERNES_25);
    expect(await corteDe(e, c.id)).toMatchObject({ monto: 1_200, comision: 1_200 });
  });

  it('quien entró el miércoles paga el jueves solo el miércoles y el jueves', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const c = await e.conductor('Entra Miercoles');
    // Antes de entrar era un conductor normal y debía 3 USD de crédito de su ciudad.
    await e.libro(c.id, -300, 'reserva_viaje:car', '2026-12-21 15:00:00');
    await e.agregar(c.id);
    await altaEn(e, c.id, '2026-12-23 12:00:00');
    await e.libro(c.id, -700, 'reserva_viaje:car', '2026-12-23 18:00:00');
    await e.libro(c.id, -500, 'reserva_viaje:car', '2026-12-25 02:00:00');
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, VIERNES_25);
    expect(await corteDe(e, c.id)).toMatchObject({ monto: 1_200, comision: 1_200 });
  });

  it('su dinero a favor paga primero: el corte es solo lo que falta', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const c = await e.conductor('Con Su Dinero');
    await e.libro(c.id, 1_000, 'recarga_agente', '2026-12-10 12:00:00');
    await e.agregar(c.id);
    await altaEn(e, c.id, '2026-12-14 12:00:00');
    await e.libro(c.id, -1_500, 'reserva_viaje:car', '2026-12-20 15:00:00');
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, VIERNES_25);
    expect(await corteDe(e, c.id)).toMatchObject({ monto: 500, comision: 1_500 });
  });

  it('en la flota la comisión es el 15 % del viaje; antes de la fecha de inicio, ninguna', async () => {
    const e = await escenario();
    const c = await e.conductor('Quince Por Ciento');
    expect(await comisionFlota(e.m.DB, c.id, 10_000)).toBeNull();
    await e.agregar(c.id);
    expect(await comisionFlota(e.m.DB, c.id, 10_000)).toBe(1_500);
    await desde(e, '2999-01-01 04:00:00');
    expect(await comisionFlota(e.m.DB, c.id, 10_000)).toBe(0);
  });

  it('el 3 % del socio se paga el jueves como saldo, solo sobre lo que su flota pagó', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const dueno = await e.m.cuenta('repartidor', 'Socio Cobra');
    await e.m.DB.prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
      .bind(dueno.id, e.socio.id)
      .run();
    const paga = await e.conductor('Si Pago');
    const noPaga = await e.conductor('No Pago');
    for (const c of [paga, noPaga]) {
      await e.agregar(c.id);
      await altaEn(e, c.id, '2026-12-14 12:00:00');
      await e.libro(c.id, -1_500, 'reserva_viaje:car', '2026-12-20 15:00:00');
    }
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, VIERNES_25);
    // Paga el sábado 26; el otro, no.
    await e.libro(paga.id, 1_500, 'recarga_agente', '2026-12-26 15:00:00');
    // El jueves 31 al mediodía de Venezuela: su 3 % de lo pagado (3 de los 15 puntos: 300 de 1.500).
    const jueves = new Date('2026-12-31T16:00:00Z');
    await relojFlota(null, e.m.DB, jueves);
    await relojFlota(null, e.m.DB, jueves);
    const pagos = await e.m.DB.prepare(
      "SELECT monto, concepto FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
    )
      .bind(dueno.id)
      .all<{ monto: number; concepto: string }>();
    expect(pagos.results).toEqual([{ monto: 300, concepto: 'participacion_flota' }]);
  });

  it('el 15 % y la gracia valen al tomar el viaje (la reserva de la comisión)', async () => {
    const v = await escenarioVe();
    expect((await abrirCaracas(v)).estado).toBe(201);
    const c = await conductorListoVe(v, 5_000);
    const s = await v.m.llamar(
      'POST',
      '/datos/admin/socios-flota',
      { nombre: 'Socio Caracas', zonaId: 'VE-CCS-PRUEBAS' },
      v.admin.token,
    );
    const zona = await v.m.DB.prepare(
      'SELECT z.id, z.pais, z.moneda FROM repartidores d JOIN zonas z ON z.id = d.zona_id WHERE d.usuario_id = ?',
    )
      .bind(c.rep.id)
      .first<{ id: string; pais: string; moneda: string }>();
    expect(s.estado, JSON.stringify(s.datos)).toBe(201);
    await v.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${s.datos.socio.id}/conductores`,
      { usuarioId: c.rep.id },
      v.admin.token,
    );
    await v.m.DB.prepare("UPDATE config SET valor = '2020-01-01 04:00:00' WHERE clave = ?")
      .bind(CLAVE_COBRO_DESDE)
      .run();
    const cot = await v.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: ORIGEN_CCS,
        destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
      },
      v.cliente.token,
    );
    const viaje = await v.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      v.cliente.token,
    );
    const r = await reservarComisionViaje(v.m.DB, {
      servicio: 'ride',
      pais: zona!.pais,
      ciudad: zona!.id,
      moneda: zona!.moneda,
      operacionId: viaje.datos.viaje.id,
      conductorId: c.rep.id,
      valor: 10_000,
    });
    expect(r).toMatchObject({ ok: true, monto: 1_500 });
  });

  it('los pagos los confirma el Gerente de Zona: el socio solo mira, no puede confirmar una recarga', async () => {
    const e = await escenario();
    const dueno = await e.m.cuenta('repartidor', 'Socio Solo Mira');
    await e.m.DB.prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
      .bind(dueno.id, e.socio.id)
      .run();
    // Ni la bandeja del Gerente de Zona (su caja de agente) ni la del equipo de Divoox le abren.
    const gerente = await e.m.llamar(
      'POST',
      '/datos/agent/recharges/cualquiera/approve',
      { pin: '123456' },
      dueno.token,
    );
    expect([401, 403]).toContain(gerente.estado);
    const equipo = await e.m.llamar(
      'POST',
      '/datos/admin/recargas-pago-movil/cualquiera/aprobar',
      {},
      dueno.token,
    );
    expect([401, 403]).toContain(equipo.estado);
    // Su vista de la flota es solo para mirar.
    const r = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(r.estado).toBe(200);
  });

  // C-FLOTA-DUENO-MANEJA (26 dic 2026): el dueño que maneja en su propia flota.
  it('el dueño que maneja en su flota no cobra el 3 % sobre sus propios viajes; sobre los de los demás, sí', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const dueno = await duenoDe(e, 'Luis Dueño');
    const otro = await e.conductor('Otro Conductor');
    for (const c of [dueno, otro]) {
      expect((await e.agregar(c.id)).estado).toBe(201);
      await altaEn(e, c.id, '2026-12-14 12:00:00');
      await e.libro(c.id, -1_500, 'reserva_viaje:car', '2026-12-20 15:00:00');
    }
    await e.interruptor(true);
    // «Mi flota» le anuncia solo el 3 % de los demás (300 de 1.500: 200 de ganancia y 100 de publicidad).
    const vista = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(vista.datos.resumen.total).toBe(2);
    await relojFlota(null, e.m.DB, VIERNES_25);
    // Los dos pagan su corte el sábado 26.
    for (const c of [dueno, otro])
      await e.libro(c.id, 1_500, 'recarga_agente', '2026-12-26 15:00:00');
    const jueves = new Date('2026-12-31T16:00:00Z');
    await relojFlota(null, e.m.DB, jueves);
    await relojFlota(null, e.m.DB, jueves);
    const pagos = await e.m.DB.prepare(
      "SELECT monto FROM libro WHERE cuenta_id = ? AND concepto = 'participacion_flota'",
    )
      .bind(dueno.id)
      .all<{ monto: number }>();
    expect(pagos.results).toEqual([{ monto: 300 }]);
    // Su propio corte queda cerrado sin pago: no se queda pendiente para otro jueves ni otra cuenta.
    const suyo = await e.m.DB.prepare(
      "SELECT participacion_en FROM flota_cortes WHERE conductor_id = ? AND tipo = 'corte'",
    )
      .bind(dueno.id)
      .first<{ participacion_en: string | null }>();
    expect(suyo?.participacion_en).toBeTruthy();
  });

  it('si el equipo cambia la cuenta unida después del corte, la cuenta nueva no cobra el 3 % del viaje del dueño anterior', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const dueno = await duenoDe(e, 'Luis Dueño');
    await e.agregar(dueno.id);
    await altaEn(e, dueno.id, '2026-12-14 12:00:00');
    await e.libro(dueno.id, -1_500, 'reserva_viaje:car', '2026-12-20 15:00:00');
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, VIERNES_25);
    await e.libro(dueno.id, 1_500, 'recarga_agente', '2026-12-26 15:00:00');
    // Antes del jueves, el equipo une otra cuenta al Fleet Partner.
    const otra = await e.conductor('Cuenta Nueva');
    await e.m.DB.prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
      .bind(otra.id, e.socio.id)
      .run();
    await relojFlota(null, e.m.DB, new Date('2026-12-31T16:00:00Z'));
    const pagos = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM libro WHERE concepto = 'participacion_flota'",
    ).first<{ n: number }>();
    expect(pagos?.n).toBe(0);
  });

  it('el dueño que ya maneja en su flota y escribe su código no recibe un error: ya está dentro', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    await e.agregar(dueno.id);
    const r = await e.m.llamar(
      'POST',
      '/datos/repartidor/invitacion',
      { codigo: e.socio.codigo },
      dueno.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  });

  it('«Mi flota» no le promete el 3 % de lo que él mismo trabajó', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    const otro = await e.conductor('Otro Conductor');
    await e.agregar(dueno.id);
    await e.agregar(otro.id);
    await e.libro(dueno.id, -3_000, 'reserva_viaje:car');
    await e.libro(otro.id, -1_500, 'reserva_viaje:car');
    await e.interruptor(true);
    const r = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(r.estado).toBe(200);
    // Solo lo del otro: 2 % y 1 % de un viaje con 15 USD de comisión.
    expect(r.datos.participacion).toEqual({ ganancia: 200, publicidad: 100 });
    // Lo que debe la flota sí lo cuenta entero, con él dentro.
    expect(r.datos.resumen.deuda).toBe(4_500);
  });

  it('el dueño que no paga su corte queda en pausa como cualquiera, y el 3 % de los demás no la levanta', async () => {
    const e = await escenario();
    await desde(e, '2026-12-18 04:00:00');
    const dueno = await duenoDe(e, 'Luis Dueño');
    const otro = await e.conductor('Otro Conductor');
    for (const c of [dueno, otro]) {
      await e.agregar(c.id);
      await altaEn(e, c.id, '2026-12-14 12:00:00');
      await e.libro(c.id, -1_500, 'reserva_viaje:car', '2026-12-20 15:00:00');
    }
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, VIERNES_25);
    expect(await limiteCredito(e.m.DB, dueno.id)).toBe(0);
    await e.libro(otro.id, 1_500, 'recarga_agente', '2026-12-26 15:00:00');
    await relojFlota(null, e.m.DB, new Date('2026-12-31T16:00:00Z'));
    // Le entraron 3 USD por el otro, pero su corte sigue sin pagar: sigue en pausa.
    expect(await limiteCredito(e.m.DB, dueno.id)).toBe(0);
  });
});

/** El dueño de la flota del escenario: una cuenta de conductor unida al Fleet Partner. */
async function duenoDe(e: Awaited<ReturnType<typeof escenario>>, nombre: string) {
  const dueno = await e.conductor(nombre);
  await e.m.DB.prepare('UPDATE socios_flota SET usuario_id = ? WHERE id = ?')
    .bind(dueno.id, e.socio.id)
    .run();
  return dueno;
}

describe('C-FLOTA-DUENO-MANEJA: el dueño de una flota puede manejar dentro de ella', () => {
  it('el equipo lo agrega desde el superadmin y su saldo propio no se mueve', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    await e.libro(dueno.id, 1_003, 'recarga_agente');
    const r = await e.agregar(dueno.id);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ promoBorrado: 0, saldoPropio: 1_003 });
    expect(await e.saldo(dueno.id)).toBe(1_003);
    const asiento = await e.m.DB.prepare(
      "SELECT 1 FROM libro WHERE cuenta_id = ? AND concepto = 'paso_flota'",
    )
      .bind(dueno.id)
      .first();
    expect(asiento).toBeNull();
    const alta = await e.m.DB.prepare(
      "SELECT via, autor_id, saldo_propio FROM flota_altas WHERE usuario_id = ? AND accion = 'alta'",
    )
      .bind(dueno.id)
      .first<Record<string, unknown>>();
    expect(alta).toEqual({ via: 'admin', autor_id: e.admin.id, saldo_propio: 1_003 });
    // Trabaja sin recargar, con el tope de siempre.
    expect(await limiteCredito(e.m.DB, dueno.id)).toBe(5_000);
    // Y se ve a sí mismo en «Mi flota», una sola vez.
    const vista = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(vista.datos.conductores).toMatchObject([{ id: dueno.id, tu: true }]);
  });

  it('si además tenía regalo, solo se le borra el regalo', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    await e.libro(dueno.id, 500, 'carga_regalo_nuevo');
    await e.libro(dueno.id, 1_003, 'recarga_agente');
    const r = await e.agregar(dueno.id);
    expect(r.datos).toMatchObject({ promoBorrado: 500, saldoPropio: 1_003 });
    expect(await e.saldo(dueno.id)).toBe(1_003);
  });

  it('con su propio código, desde Driver, no entra: se lo pide al equipo', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    const r = await e.m.llamar(
      'POST',
      '/datos/repartidor/invitacion',
      { codigo: e.socio.codigo },
      dueno.token,
    );
    expect(r.estado).toBe(409);
    // El mundo de pruebas contesta en inglés: el mensaje tiene su traducción y manda al equipo.
    expect(r.datos.error).toBe(
      'You can’t join your own fleet with your code. Message the Divoox team and they’ll add you.',
    );
    const f = await e.m.DB.prepare('SELECT 1 FROM flota_socio WHERE usuario_id = ?')
      .bind(dueno.id)
      .first();
    expect(f).toBeNull();
    expect(await limiteCredito(e.m.DB, dueno.id)).toBe(0);
  });

  it('el dueño de una flota que ya maneja en otra no se mueve', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    const otra = await e.m.llamar(
      'POST',
      '/datos/admin/socios-flota',
      { nombre: 'Otra Flota', zonaId: CIUDAD },
      e.admin.token,
    );
    const otraId = (otra.datos.socio as { id: string }).id;
    expect(
      (
        await e.m.llamar(
          'POST',
          `/datos/admin/socios-flota/${otraId}/conductores`,
          { usuarioId: dueno.id },
          e.admin.token,
        )
      ).estado,
    ).toBe(201);
    const r = await e.agregar(dueno.id);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toContain('Otra Flota');
  });

  it('al quitarlo de conductor sigue siendo el dueño y sigue viendo «Mi flota»', async () => {
    const e = await escenario();
    const dueno = await duenoDe(e, 'Luis Dueño');
    await e.agregar(dueno.id);
    const q = await e.m.llamar(
      'DELETE',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/${dueno.id}`,
      { motivo: 'Dejó de manejar' },
      e.admin.token,
    );
    expect(q.estado, JSON.stringify(q.datos)).toBeLessThan(300);
    const vista = await e.m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, dueno.token);
    expect(vista.estado).toBe(200);
    expect(vista.datos.resumen.total).toBe(0);
  });
});
