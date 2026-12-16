import { describe, expect, it } from 'vitest';
import { limiteCredito, poderParaComision } from './creditoConductor';
import { relojFlota, semanaFlota } from './flotaRegimen';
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
  const libro = (id: string, monto: number, concepto: string) =>
    m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
       VALUES (?, ?, 'prepago', 'VE', 'USD', ?, ?, ?)`,
    )
      .bind(crypto.randomUUID(), id, monto, concepto, `prueba:${crypto.randomUUID()}`)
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
      'Ahora eres parte de la flota de Socio Ejemplo. Trabajas sin recargar y pagas cada semana lo que trabajaste.',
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
    await e.libro(debe.id, -2_000, 'reserva_viaje:car');
    expect((await e.interruptor(true)).estado).toBe(200);
    // El reloj de la semana siguiente corta la semana en la que se hizo la deuda.
    const r = await relojFlota(null, e.m.DB, new Date(Date.now() + 7 * 86_400_000));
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
    expect((await relojFlota(null, e.m.DB, new Date(Date.now() + 7 * 86_400_000))).cortados).toBe(
      0,
    );
    // Un pago parcial no lo reactiva; el pago completo sí.
    await e.libro(debe.id, 1_000, 'recarga_agente');
    expect(await limiteCredito(e.m.DB, debe.id)).toBe(0);
    await e.libro(debe.id, 1_000, 'recarga_agente');
    expect(await limiteCredito(e.m.DB, debe.id)).toBe(5_000);
  });

  it('apagar el interruptor levanta las pausas al instante', async () => {
    const e = await escenario();
    const c = await e.conductor('Pausa Apagada');
    await e.agregar(c.id);
    await e.libro(c.id, -2_000, 'reserva_viaje:car');
    await e.interruptor(true);
    await relojFlota(null, e.m.DB, new Date(Date.now() + 7 * 86_400_000));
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
