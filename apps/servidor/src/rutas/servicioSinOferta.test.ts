import { describe, expect, it } from 'vitest';
import { darCarta, mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-SERVICIO-SIN-OFERTA (23 nov 2026, Richard: un conductor quedó «conectado a Comida» en un pueblo sin
 * restaurantes: «¿cómo le miente así?») — todos los países. En cada ciudad se arranca por motos,
 * después restaurantes y al final clientes: Comida aparece sola en Driver cuando la zona tiene al menos
 * un restaurante aprobado. Todo desde el SERVIDOR, para que valga con Driver 0.1.69.
 */
const PUNTO = { lat: 25.7617, lng: -80.1918 };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const cond = await conductorDeMoto(m, PUNTO, 'US-FL-MIAMI', 'envios');
  // Envíos encendido en general, como en producción: sin esto Driver no dibuja su tarjeta aunque la
  // ciudad lo tenga abierto (C-AVISO-SIN-SERVICIO).
  await m.DB.prepare("UPDATE servicios SET estado = 'disponible' WHERE id = 'envios'").run();
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, cond.token);
  const panel = async () =>
    (await yo('GET', '/datos/conductor/panel-servicios')).datos as {
      conectados: number;
      servicios: { servicioId: string; estado: string }[];
    };
  const abrirRestaurante = async () => {
    const dueno = await m.cuenta('restaurante', 'Dueño de ejemplo');
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id) VALUES ('rest-zona', ?, 'Restaurante de ejemplo', 'aprobado', 'US-FL-MIAMI')",
    )
      .bind(dueno.id)
      .run();
    // C-COMIDA-CON-CARTA: el restaurante que abre la zona ya tiene su carta.
    await darCarta(m.DB);
  };
  return { m, cond, yo, panel, abrirRestaurante };
}

describe('C-SERVICIO-SIN-OFERTA', () => {
  it('conectarse a Comida sin restaurantes en la zona: 409 con la verdad, y no queda conectado', async () => {
    const e = await escenario();
    const r = await e.yo('POST', '/datos/conductor/servicios/comida/conexion', {
      conectado: true,
      ...PUNTO,
    });
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('sin_restaurantes');
    // En el idioma de la cuenta (esta es de Estados Unidos: inglés).
    expect(r.datos.error).toMatch(/no restaurants in your area|no hay restaurantes en tu zona/);
    const pref = await e.m.DB.prepare(
      "SELECT activa FROM preferencias_servicio WHERE conductor_id = ? AND servicio_id = 'comida'",
    )
      .bind(e.cond.id)
      .first<{ activa: number }>();
    expect(Number(pref?.activa ?? 0)).toBe(0);
  });

  it('quien YA estaba conectado a Comida sin restaurantes no figura «esperando pedidos» de Comida', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'comida', 1) ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET activa = 1",
    )
      .bind(e.cond.id)
      .run();
    const p = await e.panel();
    expect(p.servicios.map((s) => s.servicioId)).not.toContain('comida');
    // Al abrir el primer restaurante de la zona, Comida aparece sola.
    await e.abrirRestaurante();
    expect((await e.panel()).servicios.map((s) => s.servicioId)).toContain('comida');
  });

  it('con un restaurante en la zona, conectarse a Comida ya no choca con «sin restaurantes»', async () => {
    const e = await escenario();
    await e.abrirRestaurante();
    const r = await e.yo('POST', '/datos/conductor/servicios/comida/conexion', {
      conectado: true,
      ...PUNTO,
    });
    expect(r.datos.campo).not.toBe('sin_restaurantes');
  });

  it('el encendido general (Driver 0.1.69) le dice la verdad a quien solo tiene Comida en una zona vacía y no figura recibiendo', async () => {
    const e = await escenario();
    // Solo Comida aprobada: Envíos sin habilitación.
    await e.m.DB.prepare('DELETE FROM habilitaciones WHERE conductor_id = ?').bind(e.cond.id).run();
    await e.m.DB.prepare(
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', '')",
    )
      .bind(e.cond.id)
      .run();
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(e.cond.id)
      .run();
    for (const [veh, req] of [
      ['', 'licencia_moto'],
      [e.cond.vehiculo, 'seguro_vehiculo'],
    ])
      await e.m.DB.prepare(
        "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente) VALUES (?, ?, ?, 'aprobado', 'sistema')",
      )
        .bind(e.cond.id, veh, req)
        .run();
    const r = await e.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...PUNTO });
    // Driver 0.1.69 muestra `avisoComida` al conectarse: se le dice la verdad ahí mismo.
    expect(r.datos.avisoComida).toMatch(
      /no restaurants in your area|no hay restaurantes en tu zona/,
    );
    const f = await e.yo('GET', '/datos/conductor/que-te-falta');
    expect(f.datos.recibeViajes).toBe(false);
  });
});

async function soloComidaSinComercios() {
  const e = await escenario();
  // Su ciudad solo tiene Comida abierta (como nace una ciudad nueva) y ningún comercio.
  await e.m.DB.prepare(
    "UPDATE servicios_zona SET estado = 'proximamente' WHERE zona_id = 'US-FL-MIAMI' AND servicio_id != 'comida'",
  ).run();
  await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
    .bind(e.cond.id)
    .run();
  await e.m.DB.prepare('DELETE FROM habilitaciones WHERE conductor_id = ?').bind(e.cond.id).run();
  await e.m.DB.prepare(
    "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', '')",
  )
    .bind(e.cond.id)
    .run();
  for (const [veh, req] of [
    ['', 'licencia_moto'],
    [e.cond.vehiculo, 'seguro_vehiculo'],
  ])
    await e.m.DB.prepare(
      "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente) VALUES (?, ?, ?, 'aprobado', 'sistema')",
    )
      .bind(e.cond.id, veh, req)
      .run();
  return e;
}

/**
 * C-CIUDAD-SIN-OFERTA (13 dic 2026, fallo real: Guacara, Caja Seca y otras ciudades donde solo está
 * abierta Comida y no hay comercios) — todos los países. Un conductor con todo aprobado y DESCONECTADO
 * salía en la ficha del equipo «le falta aprobar un requisito de su servicio · el equipo». No hay nada
 * que aprobar: lo que lo frena es que su ciudad todavía no tiene oferta.
 */
describe('C-CIUDAD-SIN-OFERTA', () => {
  it('desconectado y con todo aprobado: se nombra su ciudad, nunca «un requisito del equipo»', async () => {
    const e = await soloComidaSinComercios();
    const f = await e.yo('GET', '/datos/conductor/que-te-falta');
    expect(f.datos.recibeViajes).toBe(false);
    // C-CIUDAD-SIN-ABRIR: sin nada abierto fuera de Comida, su ciudad aún no abre para él.
    expect(f.datos.enEspera).toBe(true);
    const { barraActivacion } = await import('../activacion');
    const pasos = (await barraActivacion(e.m.DB, e.cond.id)).pasos.filter(
      (p) => p.estado !== 'hecho',
    );
    expect(pasos.map((p) => p.clave)).not.toContain('requisitos');
  });

  it('al abrir el primer comercio de su ciudad deja de frenarlo, sin que nadie toque su cuenta', async () => {
    const e = await soloComidaSinComercios();
    await e.abrirRestaurante();
    const f = await e.yo('GET', '/datos/conductor/que-te-falta');
    expect(f.datos.faltas.map((x: { clave: string }) => x.clave)).not.toContain('sin_restaurantes');
    const { barraActivacion } = await import('../activacion');
    const b = await barraActivacion(e.m.DB, e.cond.id);
    const frenan = b.pasos.filter((p) => p.estado !== 'hecho' && !p.opcional).map((p) => p.clave);
    expect(frenan).not.toContain('zona');
    expect(frenan).not.toContain('requisitos');
  });
});

/**
 * C-CIUDAD-SIN-ABRIR (13 dic 2026, pedido de Richard por Gerencia) — todos los países. Si en su ciudad
 * no hay ningún servicio abierto fuera de Comida y no hay comercios, para el conductor su ciudad aún no
 * abre: queda «en espera de su ciudad» (Driver le dice que su cuenta quedó lista y que le avisamos), y
 * el día que el equipo abre el primer servicio de viajes, pasa solo a trabajar y Camila le avisa.
 */
describe('C-CIUDAD-SIN-ABRIR', () => {
  it('ciudad sin nada abierto para él: en espera, sin pasos inventados; al abrir Moto, trabaja y se le avisa', async () => {
    const e = await soloComidaSinComercios();
    const f = await e.yo('GET', '/datos/conductor/que-te-falta');
    expect(f.datos.enEspera).toBe(true);
    expect(f.datos.recibeViajes).toBe(false);
    const { barraActivacion } = await import('../activacion');
    const b = await barraActivacion(e.m.DB, e.cond.id);
    expect(b.pasos.filter((p) => p.estado !== 'hecho').map((p) => p.clave)).not.toContain(
      'requisitos',
    );
    // El equipo abre Envíos en su ciudad: deja de esperar sin que nadie toque su cuenta, y se le avisa.
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/servicios/envios/zonas/US-FL-MIAMI',
      { estado: 'disponible', motivo: '' },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.yo('GET', '/datos/conductor/que-te-falta')).datos.enEspera).toBe(false);
    const aviso = await e.m.DB.prepare(
      `SELECT COUNT(*) AS n FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id
        WHERE p.usuario_id = ? AND m.autor = 'camila' AND m.texto LIKE '%Divoox%' AND (m.texto LIKE '%abrimos Divoox en%' OR m.texto LIKE '%now open in%')`,
    )
      .bind(e.cond.id)
      .first<{ n: number }>();
    expect(Number(aviso?.n)).toBe(1);
  });

  it('con un servicio de viajes ya abierto en su ciudad, no está en espera', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      `INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES ('US-FL-MIAMI', 'envios', 'disponible')
       ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = 'disponible'`,
    ).run();
    const f = await e.yo('GET', '/datos/conductor/que-te-falta');
    expect(f.datos.enEspera).toBe(false);
  });
});
