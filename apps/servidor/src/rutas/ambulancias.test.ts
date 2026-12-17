import { describe, expect, it } from 'vitest';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { mundo } from '../pruebas/ayuda';

/**
 * C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia). Alquiler de ambulancia privada como
 * directorio: el dueño la sube (carrocería `ambulancia`, permiso sanitario y seguro, aprobada por una
 * persona), el cliente de la zona la ve, llama o manda su ubicación, y el precio lo acuerdan ellos.
 */
const MIAMI = { lat: 25.7617, lng: -80.1918 };
const LEJOS = { lat: 4.711, lng: -74.0721 };
const placa = () => `AMB${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`;

async function escena() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const dueno = await m.cuenta('repartidor', 'Ramón Dueño');
  const cliente = await m.cuenta('cliente', 'Paula Cliente');
  const encender = async () => {
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/ambulancia',
      { estado: 'disponible' },
      admin.token,
    );
    const r = await m.llamar(
      'PUT',
      '/datos/admin/servicios/ambulancia/zonas/US-FL-MIAMI',
      { estado: 'disponible' },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    olvidarQuienLoTome(m.DB);
  };
  const registrar = async () => {
    const r = await m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      {
        tipo: 'carro',
        marca: 'Mercedes',
        modelo: 'Sprinter',
        anio: 2018,
        color: 'Blanco',
        placa: placa(),
        placaEstado: 'FL',
        plazas: 3,
        carroceria: 'ambulancia',
      },
      dueno.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.id as string;
  };
  /** El equipo la aprobó (la base exige pasar por «en revisión»). */
  const aprobar = async (v: string) => {
    await m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?").bind(v).run();
    for (const tipo of ['registro', 'seguro', 'permiso_sanitario'])
      await m.DB.prepare(
        "INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'doc', 'aprobado')",
      )
        .bind(`a-${tipo}-${v}`, v, tipo)
        .run();
    await m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(v).run();
  };
  const papel = (v: string, tipo: string) =>
    m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'doc', 'pendiente')",
    )
      .bind(`d-${tipo}-${Math.random()}`, v, tipo)
      .run();
  return { m, admin, dueno, cliente, encender, registrar, papel, aprobar };
}

describe('C-AMBULANCIA: el dueño sube su ambulancia', () => {
  it('se registra como carro con carrocería ambulancia y NO se aprueba sin permiso sanitario ni seguro', async () => {
    const { m, admin, registrar, papel } = await escena();
    const v = await registrar();
    const fila = await m.DB.prepare('SELECT tipo, carroceria FROM vehiculos WHERE id = ?')
      .bind(v)
      .first<{ tipo: string; carroceria: string }>();
    expect(fila).toEqual({ tipo: 'carro', carroceria: 'ambulancia' });
    // En revisión (como si ya hubiera mandado todo) pero sin sus papeles propios.
    await m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?").bind(v).run();
    const sin = await m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${v}`,
      { estado: 'aprobado', motivo: 'ok' },
      admin.token,
    );
    expect(sin.estado).toBe(422);
    expect(sin.datos.faltaParaAprobar).toContain('permiso_sanitario');
    await papel(v, 'permiso_sanitario');
    const sinSeguro = await m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${v}`,
      { estado: 'aprobado', motivo: 'ok' },
      admin.token,
    );
    expect(sinSeguro.estado).toBe(422);
    expect(sinSeguro.datos.faltaParaAprobar).toEqual(['seguro']);
    expect(
      (
        await m.DB.prepare('SELECT estado FROM vehiculos WHERE id = ?')
          .bind(v)
          .first<{ estado: string }>()
      )?.estado,
    ).not.toBe('aprobado');
  });

  it('nunca es el vehículo activo para repartos ni viajes', async () => {
    const { dueno, m, registrar, aprobar } = await escena();
    const v = await registrar();
    await aprobar(v);
    const r = await m.llamar(
      'PUT',
      '/datos/conductor/vehiculo-activo',
      { vehiculoId: v },
      dueno.token,
    );
    expect(r.estado).toBe(409);
    expect(JSON.stringify(r.datos)).toMatch(/ambulancia|ambulance/i);
  });
});

describe('C-AMBULANCIA: el cliente ve Ambulancia solo donde hay una aprobada', () => {
  const lista = async (m: Awaited<ReturnType<typeof escena>>['m'], token: string) => {
    const r = await m.llamar(
      'GET',
      `/datos/servicios?lat=${MIAMI.lat}&lng=${MIAMI.lng}`,
      undefined,
      token,
    );
    return (r.datos.servicios as { id: string; accion: string }[]).find(
      (s) => s.id === 'ambulancia',
    );
  };

  it('encendida en la zona pero sin ambulancia aprobada: no se ofrece (C-SOLO-LO-TERMINADO)', async () => {
    const { m, cliente, encender } = await escena();
    await encender();
    expect((await lista(m, cliente.token))?.accion).not.toBe('abrir');
  });

  it('con una ambulancia aprobada, disponible y con celular, aparece; sin celular o no disponible, no', async () => {
    const { m, dueno, cliente, encender, registrar, aprobar } = await escena();
    await encender();
    const v = await registrar();
    await aprobar(v);
    expect((await lista(m, cliente.token))?.accion).not.toBe('abrir');
    const ficha = await m.llamar(
      'PUT',
      `/datos/conductor/vehiculos/${v}/ambulancia`,
      { telefono: '+58 414 555 0101', zonaId: 'US-FL-MIAMI', nota: 'Con oxígeno' },
      dueno.token,
    );
    expect(ficha.estado, JSON.stringify(ficha.datos)).toBe(200);
    olvidarQuienLoTome(m.DB);
    expect((await lista(m, cliente.token))?.accion).toBe('abrir');
    const ver = await m.llamar(
      'GET',
      `/datos/ambulancias?lat=${MIAMI.lat}&lng=${MIAMI.lng}`,
      undefined,
      cliente.token,
    );
    expect(ver.datos.abierto).toBe(true);
    expect(ver.datos.ambulancias).toHaveLength(1);
    expect(ver.datos.ambulancias[0]).toMatchObject({
      dueno: 'Ramón',
      telefono: '+584145550101',
      nota: 'Con oxígeno',
    });
    // Apagada por su dueño: deja de verse.
    await m.llamar(
      'PUT',
      `/datos/conductor/vehiculos/${v}/ambulancia`,
      { telefono: '+584145550101', zonaId: 'US-FL-MIAMI', disponible: false },
      dueno.token,
    );
    olvidarQuienLoTome(m.DB);
    expect((await lista(m, cliente.token))?.accion).not.toBe('abrir');
  });

  it('apagado el interruptor de la zona, la lista sale vacía aunque haya ambulancias', async () => {
    const { m, admin, dueno, cliente, encender, registrar, aprobar } = await escena();
    await encender();
    const v = await registrar();
    await aprobar(v);
    await m.llamar(
      'PUT',
      `/datos/conductor/vehiculos/${v}/ambulancia`,
      { telefono: '3055550101', zonaId: 'US-FL-MIAMI' },
      dueno.token,
    );
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/ambulancia/zonas/US-FL-MIAMI',
      { estado: 'suspendido' },
      admin.token,
    );
    olvidarQuienLoTome(m.DB);
    const ver = await m.llamar(
      'GET',
      `/datos/ambulancias?lat=${MIAMI.lat}&lng=${MIAMI.lng}`,
      undefined,
      cliente.token,
    );
    expect(ver.datos.abierto).toBe(false);
    expect(ver.datos.ambulancias).toEqual([]);
  });
});

describe('C-AMBULANCIA: la solicitud con ubicación le llega al dueño', () => {
  async function conAmbulancia() {
    const e = await escena();
    await e.encender();
    const v = await e.registrar();
    await e.aprobar(v);
    await e.m.llamar(
      'PUT',
      `/datos/conductor/vehiculos/${v}/ambulancia`,
      { telefono: '3055550101', zonaId: 'US-FL-MIAMI' },
      e.dueno.token,
    );
    return { ...e, v };
  }

  it('guarda la solicitud con la ubicación y el celular, y el dueño y el superadmin la ven', async () => {
    const { m, admin, dueno, cliente, v } = await conAmbulancia();
    const r = await m.llamar(
      'POST',
      `/datos/ambulancias/${v}/solicitud`,
      { ...MIAMI, telefono: '305 555 0199', direccion: 'Calle 8 y 12', nota: 'Un adulto mayor' },
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT telefono, lat, conductor_id FROM ambulancia_solicitudes',
    ).first<{ telefono: string; lat: number; conductor_id: string }>();
    expect(fila).toMatchObject({ telefono: '3055550199', lat: MIAMI.lat, conductor_id: dueno.id });
    const mias = await m.llamar('GET', '/datos/conductor/ambulancias', undefined, dueno.token);
    expect(mias.datos.ambulancias[0]).toMatchObject({ vehiculoId: v, solicitudes: 1 });
    const reg = await m.llamar('GET', '/datos/admin/ambulancias', undefined, admin.token);
    expect(reg.estado, JSON.stringify(reg.datos)).toBe(200);
    expect(reg.datos.solicitudes).toHaveLength(1);
    expect(reg.datos.solicitudes[0]).toMatchObject({ direccion: 'Calle 8 y 12' });
    // El superadmin ve el celular enmascarado (privacidad del panel), no entero.
    expect(String(reg.datos.solicitudes[0].telefono)).toMatch(/0199$/);
    expect(String(reg.datos.solicitudes[0].telefono)).not.toContain('305555');
  });

  it('pide sesión, un celular válido y una ubicación de la misma zona; y tiene tope por hora', async () => {
    const { m, cliente, v } = await conAmbulancia();
    expect(
      (
        await m.llamar('POST', `/datos/ambulancias/${v}/solicitud`, {
          ...MIAMI,
          telefono: '3055550199',
        })
      ).estado,
    ).toBe(401);
    expect(
      (
        await m.llamar(
          'POST',
          `/datos/ambulancias/${v}/solicitud`,
          { ...MIAMI, telefono: 'abc' },
          cliente.token,
        )
      ).estado,
    ).toBe(422);
    expect(
      (
        await m.llamar(
          'POST',
          `/datos/ambulancias/${v}/solicitud`,
          { ...LEJOS, telefono: '3055550199' },
          cliente.token,
        )
      ).estado,
    ).toBe(409);
    for (let i = 0; i < 5; i++)
      expect(
        (
          await m.llamar(
            'POST',
            `/datos/ambulancias/${v}/solicitud`,
            { ...MIAMI, telefono: '3055550199' },
            cliente.token,
          )
        ).estado,
      ).toBe(201);
    expect(
      (
        await m.llamar(
          'POST',
          `/datos/ambulancias/${v}/solicitud`,
          { ...MIAMI, telefono: '3055550199' },
          cliente.token,
        )
      ).estado,
    ).toBe(429);
  });

  it('el superadmin enciende y apaga Ambulancia por zona desde su tarjeta', async () => {
    const { m, admin, cliente } = await conAmbulancia();
    const apagar = await m.llamar(
      'PUT',
      '/datos/admin/ambulancias/zonas/US-FL-MIAMI',
      { activo: false },
      admin.token,
    );
    expect(apagar.estado, JSON.stringify(apagar.datos)).toBeLessThan(300);
    const zonas = async () =>
      (await m.llamar('GET', '/datos/admin/ambulancias', undefined, admin.token)).datos.zonas as {
        id: string;
        estado: string;
        aprobadas: number;
      }[];
    expect((await zonas()).find((z) => z.id === 'US-FL-MIAMI')?.estado).not.toBe('disponible');
    const vacia = await m.llamar(
      'GET',
      `/datos/ambulancias?lat=${MIAMI.lat}&lng=${MIAMI.lng}`,
      undefined,
      cliente.token,
    );
    expect(vacia.datos.ambulancias).toEqual([]);
    const encender = await m.llamar(
      'PUT',
      '/datos/admin/ambulancias/zonas/US-FL-MIAMI',
      { activo: true },
      admin.token,
    );
    expect(encender.estado, JSON.stringify(encender.datos)).toBeLessThan(300);
    const z = (await zonas()).find((x) => x.id === 'US-FL-MIAMI');
    expect(z).toMatchObject({ estado: 'disponible', aprobadas: 1 });
  });

  it('mirar la lista no escribe nada en la base', async () => {
    const { m, cliente } = await conAmbulancia();
    const antes = await m.DB.prepare('SELECT COUNT(*) AS n FROM ambulancia_solicitudes').first<{
      n: number;
    }>();
    await m.llamar(
      'GET',
      `/datos/ambulancias?lat=${MIAMI.lat}&lng=${MIAMI.lng}`,
      undefined,
      cliente.token,
    );
    const despues = await m.DB.prepare('SELECT COUNT(*) AS n FROM ambulancia_solicitudes').first<{
      n: number;
    }>();
    expect(despues?.n).toBe(antes?.n);
  });
});
