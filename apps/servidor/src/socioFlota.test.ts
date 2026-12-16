import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia) — todos los países (arranca en
 * Venezuela). El Socio de Flota tiene su código, su enlace y su QR. Quien se registra con ese código queda
 * en SU flota y ADEMÁS sigue siendo del Gerente de Zona de su ciudad (no se le quita nada al Gerente). El
 * socio ve solo a quien vino de su código: no aprueba verificaciones ni saca a nadie.
 */
const CIUDAD = 'VE-ZZ-FLOTA';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Flota Ejemplo', 'VE', 'VES', 'America/Caracas', 8.6, -71.6, 30, 1)`,
  )
    .bind(CIUDAD)
    .run();
  // El Gerente de Zona de la ciudad: su equipo se arma por la ciudad, sin código.
  const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
  await m.DB.batch([
    m.DB.prepare(
      'INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind('eqgz', 'Equipo del Gerente', CIUDAD, gerente.id, 'EQGZ01', admin.id),
    m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES ('gz-flota', ?, ?, 'eqgz', 'gerente', datetime('now'), ?)",
    ).bind(gerente.id, CIUDAD, admin.id),
  ]);
  const crearSocio = async (nombre: string) => {
    const r = await m.llamar(
      'POST',
      '/datos/admin/socios-flota',
      { nombre, zonaId: CIUDAD },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.socio as { id: string; codigo: string; enlace: string };
  };
  const registrar = async (nombre: string, correo: string, telefono: string, codigo?: string) => {
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre,
      correo,
      clave: 'clave-segura-1',
      rol: 'repartidor',
      telefono,
      ...(codigo ? { invitacion: codigo } : {}),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.usuario.id as string;
  };
  const equipoDe = async (id: string) =>
    (
      await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
        .bind(id)
        .first<{ equipo_id: string }>()
    )?.equipo_id ?? null;
  return { m, admin, gerente, crearSocio, registrar, equipoDe };
}

describe('C-SOCIO-FLOTA: el código del Socio de Flota', () => {
  it('el superadmin crea el socio con su código y su enlace /join', async () => {
    const { crearSocio } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    expect(s.codigo).toMatch(/^[A-Z0-9]{6,}$/);
    expect(s.enlace.endsWith(`/join/${s.codigo}`)).toBe(true);
  });

  it('quien se registra con el código queda en la flota del socio Y en el equipo del Gerente de Zona', async () => {
    const { m, crearSocio, registrar, equipoDe } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const id = await registrar(
      'Carlos Carro',
      'carlos.carro@ejemplo.com',
      '+584145550101',
      s.codigo,
    );
    const flota = await m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
      .bind(id)
      .first<{ socio_id: string }>();
    expect(flota?.socio_id).toBe(s.id);
    // No se le quita nada al Gerente: sigue siendo suyo por la ciudad.
    expect(await equipoDe(id)).toBe('eqgz');
    // No es un referido (no da premio de invitación).
    const ref = await m.DB.prepare('SELECT 1 FROM referidos_conductor WHERE invitado_id = ?')
      .bind(id)
      .first();
    expect(ref).toBeNull();
  });

  it('se crea solo con nombre y ciudad: el código, el enlace y la página /join funcionan sin cuenta (Gerencia, 16 dic)', async () => {
    const { m, crearSocio, registrar } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const fila = await m.DB.prepare('SELECT usuario_id FROM socios_flota WHERE id = ?')
      .bind(s.id)
      .first<{ usuario_id: string | null }>();
    expect(fila?.usuario_id).toBeNull();
    const pub = await m.llamar('GET', `/datos/publico/invitacion/${s.codigo}`);
    expect(pub.estado).toBe(200);
    // Sus conductores ya entran a la flota; la cuenta se une después y los ve a todos.
    const id = await registrar('Pedro Pick', 'pedro.pick@ejemplo.com', '+584145550301', s.codigo);
    const flota = await m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
      .bind(id)
      .first<{ socio_id: string }>();
    expect(flota?.socio_id).toBe(s.id);
  });

  it('con la cuenta ya hecha, escribir el código en Driver también lo deja en la flota', async () => {
    const { m, crearSocio } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const yo = await m.cuenta('repartidor', 'Rita Ruta');
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/invitacion',
      { codigo: s.codigo },
      yo.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const flota = await m.DB.prepare('SELECT socio_id FROM flota_socio WHERE usuario_id = ?')
      .bind(yo.id)
      .first<{ socio_id: string }>();
    expect(flota?.socio_id).toBe(s.id);
  });

  it('la página pública del código lo presenta como la flota del socio', async () => {
    const { m, crearSocio } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const r = await m.llamar('GET', `/datos/publico/invitacion/${s.codigo}`);
    expect(r.estado).toBe(200);
    expect(r.datos.invitacion).toMatchObject({ flota: true, nombre: 'Socio' });
  });

  it('en la app de clientes el código del socio se explica en su casilla', async () => {
    const { m, crearSocio } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Cliente Ejemplo',
      correo: 'cliente.flota@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'cliente',
      telefono: '+584145550909',
      invitacion: s.codigo,
    });
    expect(r.estado).toBe(409);
  });
});

describe('C-SOCIO-FLOTA: «Mi flota» del socio', () => {
  it('ve a cada conductor que vino de su código, y a nadie más', async () => {
    const { m, admin, crearSocio, registrar } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const otro = await crearSocio('Otro Socio');
    const mio = await registrar('Mario Moto', 'mario.moto@ejemplo.com', '+584145550201', s.codigo);
    const ajeno = await registrar(
      'Ana Ajena',
      'ana.ajena@ejemplo.com',
      '+584145550202',
      otro.codigo,
    );
    const suelto = await registrar('Sergio Suelto', 'sergio.suelto@ejemplo.com', '+584145550203');
    // Su cuenta de Divoox queda unida a su flota (por correo o celular).
    const cuenta = await m.cuenta('repartidor', 'Socio Ejemplo');
    const correo = (
      await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
        .bind(cuenta.id)
        .first<{ correo: string }>()
    )?.correo;
    const u = await m.llamar(
      'PUT',
      `/datos/admin/socios-flota/${s.id}`,
      { cuenta: correo },
      admin.token,
    );
    expect(u.estado, JSON.stringify(u.datos)).toBe(200);
    const r = await m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, cuenta.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const ids = (r.datos.conductores as { id: string }[]).map((x) => x.id);
    expect(ids).toEqual([mio]);
    expect(ids).not.toContain(ajeno);
    expect(ids).not.toContain(suelto);
    expect(r.datos.socio).toMatchObject({ codigo: s.codigo });
    expect(r.datos.conductores[0]).toMatchObject({ estado: 'registrado', conectado: false });
    // Cualquier vehículo: un camión en verificación, ya conectado, se ve con su grupo y su estado.
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, color, placa, placa_estado, estado) VALUES ('vf1', ?, 'carro', 'camion_cerrado', 'Marca', 'Modelo', 'Blanco', 'EJ0001', 'ZZ', 'en_revision')",
      ).bind(mio),
      m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?').bind(mio),
    ]);
    const r2 = await m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, cuenta.token);
    expect(r2.datos.conductores[0]).toMatchObject({
      vehiculo: 'camion',
      estado: 'en_verificacion',
      conectado: true,
    });
    expect(r2.datos.resumen).toMatchObject({ total: 1, conectados: 1, enVerificacion: 1 });
  });

  it('una cuenta que no es socio no ve ninguna flota', async () => {
    const { m } = await escenario();
    const nadie = await m.cuenta('repartidor', 'Nadie Ejemplo');
    const r = await m.llamar('GET', '/datos/socio-flota/mi-flota', undefined, nadie.token);
    expect(r.estado).toBe(404);
  });

  it('no hay tope: entran todos los que se registren, de cualquier vehículo', async () => {
    const { m, crearSocio, registrar } = await escenario();
    const s = await crearSocio('Socio Ejemplo');
    const nombres = ['Ana', 'Beto', 'Carla', 'Dario', 'Elsa', 'Fabio'];
    for (let i = 0; i < 6; i++)
      await registrar(
        `${nombres[i]} Ejemplo`,
        `conductor${i}@ejemplo.com`,
        `+58414555030${i}`,
        s.codigo,
      );
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM flota_socio WHERE socio_id = ?')
      .bind(s.id)
      .first<{ n: number }>();
    expect(n?.n).toBe(6);
  });
});
