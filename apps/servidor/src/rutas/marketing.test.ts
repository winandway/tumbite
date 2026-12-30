import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteAvisos } from '../notificaciones';
import { PLANTILLAS_BASE, revisarPlantilla } from '../marketing';

/**
 * C-MARKETING-AVISOS (5 dic 2026): los avisos al celular salen por grupos y SIEMPRE de una
 * plantilla guardada. Estas pruebas fijan los candados: alcance por ciudad y vehículo, idioma de
 * cada persona, un minuto contra el doble envío y nada de texto suelto.
 */
type Mensaje = { to: string; title: string; body: string; data: Record<string, string> };

function expoFalso(muertos: string[] = []) {
  const lotes: Mensaje[][] = [];
  usarTransporteAvisos(async (_url, init) => {
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    lotes.push(lote);
    return new Response(
      JSON.stringify({
        data: lote.map((m) =>
          muertos.includes(m.to)
            ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok' },
        ),
      }),
      { status: 200 },
    );
  });
  return { lotes, mensajes: () => lotes.flat() };
}

const SF = 'VE-SF';

async function zona(m: ReturnType<typeof mundo>) {
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'San Félix', 'VE', 'USD', 'America/Caracas', 8.35, -62.65, 30, 1)",
  )
    .bind(SF)
    .run();
}

async function enCiudad(m: ReturnType<typeof mundo>, id: string, ciudad: string) {
  await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(ciudad, id).run();
}

async function idiomaDe(m: ReturnType<typeof mundo>, id: string, idioma: string) {
  await m.DB.prepare('UPDATE usuarios SET idioma = ? WHERE id = ?').bind(idioma, id).run();
}

async function vehiculo(m: ReturnType<typeof mundo>, id: string, tipo: string) {
  await m.DB.prepare(
    'INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET vehiculo_tipo = excluded.vehiculo_tipo',
  )
    .bind(id, tipo)
    .run();
}

async function telefono(m: ReturnType<typeof mundo>, token: string, usuario: string) {
  return m.llamar('POST', '/datos/cuentas/dispositivo', { token, plataforma: 'android' }, usuario);
}

const tokenCli = 'ExponentPushToken[cliente-sf-1]';
const tokenCliEn = 'ExponentPushToken[cliente-sf-2]';
const tokenMoto = 'ExponentPushToken[moto-sf]';

describe('C-MARKETING-AVISOS: avisos al celular por grupos', () => {
  afterEach(() => {
    usarTransporteAvisos(null);
    vi.unstubAllGlobals();
  });

  it('solo el equipo entra; la lista trae las plantillas de fábrica completas', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    expect((await m.llamar('GET', '/datos/admin/marketing', undefined, cliente.token)).estado).toBe(
      403,
    );
    const r = await m.llamar('GET', '/datos/admin/marketing', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.plantillas.length).toBeGreaterThanOrEqual(20);
    for (const p of r.datos.plantillas as {
      tituloEs: string;
      tituloEn: string;
      cuerpoEs: string;
      cuerpoEn: string;
    }[]) {
      expect(p.tituloEs.length).toBeGreaterThan(2);
      expect(p.tituloEn.length).toBeGreaterThan(2);
      expect(p.cuerpoEs.length).toBeGreaterThan(9);
      expect(p.cuerpoEn.length).toBeGreaterThan(9);
    }
    expect(r.datos.publicos).toEqual(['clientes', 'repartidores', 'moto', 'carro']);
  });

  it('cuenta bien por grupo, ciudad y vehículo, con la ciudad del último viaje si la cuenta no la tiene', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    await zona(m);
    const c1 = await m.cuenta('cliente');
    const c2 = await m.cuenta('cliente');
    const cMiami = await m.cuenta('cliente');
    const moto = await m.cuenta('repartidor');
    const carro = await m.cuenta('repartidor');
    await enCiudad(m, c1.id, SF);
    await enCiudad(m, cMiami.id, 'US-FL-MIAMI');
    await idiomaDe(m, c1.id, 'es');
    await idiomaDe(m, c2.id, 'en');
    await vehiculo(m, moto.id, 'moto');
    await enCiudad(m, moto.id, SF);
    await vehiculo(m, carro.id, 'carro');
    await enCiudad(m, carro.id, SF);
    // c2 no tiene ciudad en la cuenta: se toma la de su último viaje.
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-sf-1', 'moto', 'viaje_pasajero', ?, ?, 'terminada')",
    )
      .bind(c2.id, SF)
      .run();
    await telefono(m, tokenCli, c1.token);
    await telefono(m, tokenCliEn, c2.token);
    await telefono(m, tokenMoto, moto.token);

    const de = async (publico: string, ciudad: string) =>
      (
        await m.llamar(
          'GET',
          `/datos/admin/marketing/alcance?publico=${publico}&zona=${ciudad}`,
          undefined,
          admin.token,
        )
      ).datos;

    expect(await de('clientes', SF)).toEqual({ personas: 2, conTelefono: 2, telefonos: 2 });
    expect(await de('clientes', '')).toMatchObject({ personas: 3 });
    expect(await de('clientes', 'US-FL-MIAMI')).toMatchObject({ personas: 1, telefonos: 0 });
    expect(await de('moto', SF)).toEqual({ personas: 1, conTelefono: 1, telefonos: 1 });
    expect(await de('carro', SF)).toEqual({ personas: 1, conTelefono: 0, telefonos: 0 });
    expect(await de('repartidores', SF)).toEqual({
      personas: 2,
      conTelefono: 1,
      telefonos: 1,
    });
    expect(cMiami.id).toBeTruthy();
  });

  it('ubica en su ciudad a quien se anotó en la lista de espera con el mismo correo', async () => {
    const expo = expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin');
    await zona(m);
    const c = await m.cuenta('cliente');
    await idiomaDe(m, c.id, 'es');
    await telefono(m, tokenCli, c.token);
    const correo = (
      await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?').bind(c.id).first<{
        correo: string;
      }>()
    )?.correo;
    await m.DB.prepare(
      "INSERT INTO lista_espera (id, tipo, zona_id, nombre, correo, ciudad) VALUES ('le-sf', 'comensal', ?, 'Persona', ?, 'San Félix')",
    )
      .bind(SF, correo)
      .run();
    const alcance = await m.llamar(
      'GET',
      `/datos/admin/marketing/alcance?publico=clientes&zona=${SF}`,
      undefined,
      admin.token,
    );
    expect(alcance.datos).toEqual({ personas: 1, conTelefono: 1, telefonos: 1 });
    const envio = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-ciudad-activa', publico: 'clientes', zona: SF },
      admin.token,
    );
    expect(envio.estado).toBe(200);
    expect(expo.mensajes()[0]?.title).toBe('Divoox ya está en San Félix');
  });

  it('envía solo a su grupo y ciudad, en el idioma de cada persona y con su ciudad', async () => {
    const expo = expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin');
    await zona(m);
    const c1 = await m.cuenta('cliente');
    const c2 = await m.cuenta('cliente');
    const fuera = await m.cuenta('cliente');
    await enCiudad(m, c1.id, SF);
    await enCiudad(m, c2.id, SF);
    await enCiudad(m, fuera.id, 'US-FL-MIAMI');
    await idiomaDe(m, c1.id, 'es');
    await idiomaDe(m, c2.id, 'en');
    await telefono(m, tokenCli, c1.token);
    await telefono(m, tokenCliEn, c2.token);
    await telefono(m, 'ExponentPushToken[fuera]', fuera.token);

    const r = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ personas: 2, telefonos: 2, enviados: 2, fallos: 0 });
    const mensajes = expo.mensajes();
    expect(mensajes.map((x) => x.to).sort()).toEqual([tokenCli, tokenCliEn].sort());
    const es = mensajes.find((x) => x.to === tokenCli);
    expect(es?.title).toBe('Hay conductores cerca de ti');
    expect(es?.body).toContain('San Félix');
    const en = mensajes.find((x) => x.to === tokenCliEn);
    expect(en?.title).toBe('Drivers are near you');
    expect(en?.body).toContain('San Félix');
    expect(mensajes.every((x) => !x.body.includes('{ciudad}'))).toBe(true);

    const log = await m.DB.prepare('SELECT * FROM avisos_masivos').all<{
      enviados: number;
      personas: number;
      zona_id: string;
    }>();
    expect(log.results).toHaveLength(1);
    expect(log.results[0]).toMatchObject({ enviados: 2, personas: 2, zona_id: SF });

    // El mismo aviso no sale dos veces en el mismo minuto.
    const otra = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-conductores-cerca', publico: 'clientes', zona: SF },
      admin.token,
    );
    expect(otra.estado).toBe(409);
    expect(otra.datos.error).toMatch(/minuto|minute/i);
  });

  it('no deja mandar texto inventado ni una plantilla de otro grupo', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const c1 = await m.cuenta('cliente');
    await telefono(m, tokenCli, c1.token);
    const inventada = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'no-existe', publico: 'clientes', zona: '' },
      admin.token,
    );
    expect(inventada.estado).toBe(404);
    const otroGrupo = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'moto-carreras-ahora', publico: 'clientes', zona: '' },
      admin.token,
    );
    expect(otroGrupo.estado).toBe(409);
    expect(otroGrupo.datos.error).toMatch(/otro grupo|another group/i);
  });

  it('apaga el teléfono que ya no existe y no lo vuelve a intentar', async () => {
    const expo = expoFalso([tokenCli]);
    const m = mundo();
    const admin = await m.cuenta('admin');
    const c1 = await m.cuenta('cliente');
    await telefono(m, tokenCli, c1.token);
    const r = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: 'cli-ciudad-activa', publico: 'clientes', zona: '' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.enviados).toBe(0);
    expect(expo.mensajes()).toHaveLength(1);
    const d = await m.DB.prepare('SELECT activo FROM dispositivos WHERE token = ?')
      .bind(tokenCli)
      .first<{ activo: number }>();
    expect(d?.activo).toBe(0);
    const alcance = await m.llamar(
      'GET',
      '/datos/admin/marketing/alcance?publico=clientes&zona=',
      undefined,
      admin.token,
    );
    expect(alcance.datos.telefonos).toBe(0);
  });

  it('la revisión frena faltas, emojis y el nombre viejo; lo que pasa se guarda y se puede enviar', async () => {
    expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin');
    const c1 = await m.cuenta('cliente');
    await telefono(m, tokenCli, c1.token);
    const mala = await m.llamar(
      'POST',
      '/datos/admin/marketing/revisar',
      {
        nombre: 'Tumbite',
        publico: 'clientes',
        tituloEs: 'holaaa',
        cuerpoEs: 'Hay carreras en tu zona!!!!',
        tituloEn: 'Hello',
        cuerpoEn: 'This is fine',
      },
      admin.token,
    );
    expect(mala.estado).toBe(200);
    expect(mala.datos.problemas.length).toBeGreaterThanOrEqual(3);
    expect(mala.datos.problemas.join(' ')).toMatch(/Divoox/);
    const guardarMala = await m.llamar(
      'POST',
      '/datos/admin/marketing/plantillas',
      {
        nombre: 'Tumbite',
        publico: 'clientes',
        tituloEs: 'holaaa',
        cuerpoEs: 'Hay carreras en tu zona!!!!',
        tituloEn: 'Hello',
        cuerpoEn: 'This is fine',
      },
      admin.token,
    );
    expect(guardarMala.estado).toBe(422);

    const buena = {
      nombre: 'Aviso de prueba propio',
      publico: 'clientes',
      tituloEs: 'Prueba en {ciudad}',
      cuerpoEs: 'Estamos probando. Pide un viaje y cuéntanos cómo te fue.',
      tituloEn: 'Test in {ciudad}',
      cuerpoEn: 'We are testing. Take a ride and tell us how it went.',
    };
    expect(
      (await m.llamar('POST', '/datos/admin/marketing/revisar', buena, admin.token)).datos,
    ).toEqual({ problemas: [] });
    const guardada = await m.llamar(
      'POST',
      '/datos/admin/marketing/plantillas',
      buena,
      admin.token,
    );
    expect(guardada.estado).toBe(201);
    const id = guardada.datos.plantilla.id as string;
    expect(guardada.datos.plantilla).toMatchObject({ nombre: buena.nombre, propio: true });
    const repetida = await m.llamar(
      'POST',
      '/datos/admin/marketing/plantillas',
      { ...buena, nombre: 'aviso de prueba propio' },
      admin.token,
    );
    expect(repetida.estado).toBe(409);
    const envio = await m.llamar(
      'POST',
      '/datos/admin/marketing/enviar',
      { plantillaId: id, publico: 'clientes', zona: '' },
      admin.token,
    );
    expect(envio.estado).toBe(200);
    expect(envio.datos.enviados).toBe(1);
    expect(
      (await m.llamar('DELETE', `/datos/admin/marketing/plantillas/${id}`, undefined, admin.token))
        .estado,
    ).toBe(200);
    expect(
      (
        await m.llamar(
          'DELETE',
          '/datos/admin/marketing/plantillas/cli-ciudad-activa',
          undefined,
          admin.token,
        )
      ).estado,
    ).toBe(404);
  });

  it('la prueba va solo al teléfono de quien la manda', async () => {
    const expo = expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin');
    await zona(m);
    await enCiudad(m, admin.id, SF);
    await idiomaDe(m, admin.id, 'es');
    const c1 = await m.cuenta('cliente');
    await telefono(m, tokenCli, c1.token);
    const sin = await m.llamar(
      'POST',
      '/datos/admin/marketing/prueba',
      { plantillaId: 'cli-ciudad-activa' },
      admin.token,
    );
    expect(sin.estado).toBe(409);
    await telefono(m, 'ExponentPushToken[admin]', admin.token);
    const con = await m.llamar(
      'POST',
      '/datos/admin/marketing/prueba',
      { plantillaId: 'cli-ciudad-activa' },
      admin.token,
    );
    expect(con.estado).toBe(200);
    expect(con.datos.enviados).toBe(1);
    expect(expo.mensajes().map((x) => x.to)).toEqual(['ExponentPushToken[admin]']);
    expect(expo.mensajes()[0]?.title).toBe('Divoox ya está en San Félix');
  });

  it('todas las plantillas de fábrica pasan la misma revisión que las del equipo', () => {
    for (const p of PLANTILLAS_BASE) {
      expect(revisarPlantilla({ ...p })).toEqual([]);
    }
  });
});
