import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import type { Env } from '../env';
import { COLUMNAS } from '../esquema';
import { insistirPanicos } from '../panicoZona';
import { type Mundo, mundo as mundoGerente } from '../pruebas/agentesMundo';
import { mundo } from '../pruebas/ayuda';
import { EL_VIGIA } from '../pruebas/comidaVe';

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. La emergencia
 * que toca un conductor en Driver se atiende y se cierra como la del pasajero: quién, cuándo y cómo; a la
 * vista hasta cerrarse; dos toques son un caso; las de antes no suenan; cada quien, solo su ciudad.
 */
const MIAMI = 'US-FL-MIAMI';
const NOVI = 'US-MI-NOVI';
const LUGAR = { lat: 25.77, lng: -80.19 };
const LISTA = '/datos/admin/seguridad/emergencias';
const ALARMA = '/datos/admin/panico/sin-atender';
type M = ReturnType<typeof mundo>;

afterEach(() => vi.unstubAllGlobals());

/** Todo lo que sale hacia afuera (SMS, correo, celular), sin mandar nada de verdad. */
function salidas() {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(String(url));
    return new Response('{}', { status: 200 });
  });
  return urls;
}

function abrir() {
  const urls = salidas();
  const m = mundo(
    {
      ADMIN_CORREOS: 'equipo@ejemplo.com',
      YAD_TOKEN: 'x',
      TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
      TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
      TWILIO_FROM: '+13055550000',
    },
    { host: 'staging.tumbite.com' },
  );
  return { m, urls };
}

async function conductor(m: M, zona = MIAMI, nombre = 'Conductor De Ejemplo') {
  const c = await m.cuenta('repartidor', nombre);
  await m.DB.prepare("UPDATE usuarios SET telefono = '+13135550100' WHERE id = ?").bind(c.id).run();
  await m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  )
    .bind(c.id, zona)
    .run();
  return c;
}

const tocar = (m: M, token: string, lugar: Record<string, unknown> = LUGAR) =>
  m.llamar('POST', '/datos/repartidor/emergencia', lugar, token);
const cuantas = async (m: M) =>
  Number(
    await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM incidentes_repartidor WHERE tipo = 'emergencia'",
    ).first<number>('n'),
  );
const abiertas = async (m: M, token: string) => {
  const r = await m.llamar('GET', LISTA, undefined, token);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return r.datos.emergencias as (Record<string, unknown> & { id: string })[];
};
const caso = (conductorId: string, id: string, fin: string) =>
  `/datos/admin/seguridad/conductores/${conductorId}/emergencias/${id}/${fin}`;

/** Una de las de antes de este cambio: solo las columnas que tenía la tabla. */
async function vieja(m: { DB: D1Database }, conductorId: string, id: string, hace: string) {
  await m.DB.prepare(
    `INSERT INTO incidentes_repartidor (id, repartidor_id, tipo, lat, lng, creado_en)
     VALUES (?, ?, 'emergencia', 25.77, -80.19, datetime('now', ?))`,
  )
    .bind(id, conductorId, hace)
    .run();
}

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: se atiende y se cierra', () => {
  it('queda quién la atendió, cuándo y cómo; se cierra una sola vez y sale de la lista y de la alarma', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    expect((await tocar(m, c.token)).estado).toBe(201);
    const [e] = await abiertas(m, admin.token);
    expect(e).toMatchObject({ rol: 'repartidor', nombre: 'Conductor De Ejemplo', anterior: 0 });
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos.cantidad).toBe(1);
    const cerrar = (cuerpo: unknown) =>
      m.llamar('POST', caso(c.id, e!.id, 'atender'), cuerpo, admin.token);
    // Las mismas reglas del cierre del pasajero.
    expect((await cerrar({ cierre: 'otro' })).estado).toBe(400);
    expect((await cerrar({ cierre: 'sin_querer' })).estado).toBe(409);
    expect((await cerrar({ cierre: 'policia', nota: 'Llegó la patrulla' })).estado).toBe(200);
    expect((await cerrar({ cierre: 'hablado_bien' })).estado).toBe(409);
    const f = await m.DB.prepare(
      'SELECT atendida_por, atendida_en, cierre, nota FROM incidentes_repartidor WHERE id = ?',
    )
      .bind(e!.id)
      .first<Record<string, string>>();
    expect(f).toMatchObject({
      atendida_por: admin.id,
      cierre: 'policia',
      nota: 'Llegó la patrulla',
    });
    expect(f?.atendida_en).toBeTruthy();
    expect(await abiertas(m, admin.token)).toEqual([]);
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos.cantidad).toBe(0);
    const cerradas = await m.llamar('GET', `${LISTA}?cerradas=1`, undefined, admin.token);
    expect(cerradas.datos.cerradas).toHaveLength(1);
    expect(cerradas.datos.cerradas[0]).toMatchObject({
      cierre: 'policia',
      atendida_por_nombre: 'Soporte Divoox',
    });
    expect(JSON.stringify(cerradas.datos)).not.toContain('3135550100');
  });

  it('se le escribe por el canal oficial, y con otro conductor en la ruta el caso no existe', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    const otro = await conductor(m, MIAMI, 'Otra Persona');
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    const w = await m.llamar(
      'POST',
      caso(c.id, e!.id, 'chat'),
      { texto: '¿Dónde estás ahora?' },
      admin.token,
    );
    expect(w.estado, JSON.stringify(w.datos)).toBe(200);
    const chat = await m.llamar('GET', caso(c.id, e!.id, 'chat'), undefined, admin.token);
    expect((chat.datos.mensajes as { texto: string }[]).at(-1)?.texto).toBe('¿Dónde estás ahora?');
    for (const [metodo, fin, cuerpo] of [
      ['POST', 'atender', { cierre: 'policia' }],
      ['GET', 'chat', undefined],
      ['POST', 'chat', { texto: 'hola' }],
    ] as const)
      expect(
        (await m.llamar(metodo, caso(otro.id, e!.id, fin), cuerpo, admin.token)).estado,
        `${metodo} ${fin}`,
      ).toBe(404);
  });

  it('cuando terminan las tres repeticiones, sigue en la lista y en la alarma, también si alguien abrió el aviso', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-3 hours')",
    ).run();
    expect((await m.llamar('POST', `/datos/panico/${e!.id}/visto`, {}, admin.token)).estado).toBe(
      200,
    );
    expect(await insistirPanicos({ DB: m.DB } as unknown as Env, m.DB)).toBe(0);
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos.cantidad).toBe(1);
    expect(await abiertas(m, admin.token)).toHaveLength(1);
  });

  it('atendida antes de los 2 minutos, ya no se repite', async () => {
    const { m, urls } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    await m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre: 'hablado_bien' }, admin.token);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-5 minutes')",
    ).run();
    const antes = urls.length;
    await insistirPanicos({ DB: m.DB } as unknown as Env, m.DB);
    expect(urls.length).toBe(antes);
    expect(
      await m.DB.prepare(
        "SELECT COUNT(*) AS n FROM flex_avisos WHERE tipo = 'panico_repetido'",
      ).first<number>('n'),
    ).toBe(0);
  });

  it('mirar no escribe', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    await abiertas(m, admin.token);
    await m.sesionLista(admin.token);
    const cambios = () => m.DB.prepare('SELECT total_changes() AS n').first<number>('n');
    const antes = await cambios();
    await abiertas(m, admin.token);
    await m.llamar('GET', `${LISTA}?cerradas=1`, undefined, admin.token);
    await m.llamar('GET', ALARMA, undefined, admin.token);
    expect(await cambios()).toBe(antes);
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: dos toques', () => {
  it('dos toques seguidos son UN caso: vuelve a avisar al celular, sin otro SMS ni otro correo', async () => {
    const { m, urls } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.DB.prepare("UPDATE usuarios SET correo = 'equipo@ejemplo.com' WHERE id = ?")
      .bind(admin.id)
      .run();
    await m.llamar(
      'POST',
      '/datos/dispositivos',
      { token: 'ExponentPushToken[equipo-ejemplo]', plataforma: 'android', app: 'repartidor' },
      admin.token,
    );
    const c = await conductor(m);
    await tocar(m, c.token);
    const [primero] = await abiertas(m, admin.token);
    // Aunque alguien ya abrió el primer aviso: abrirlo no es atender.
    await m.llamar('POST', `/datos/panico/${primero!.id}/visto`, {}, admin.token);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-9 seconds')",
    ).run();
    const ultimo = async () =>
      (await m.llamar('GET', ALARMA, undefined, admin.token)).datos.ultimo as string;
    const silenciado = await ultimo();
    const alCelular = () => urls.filter((x) => x.includes('exp.host')).length;
    const antesCelular = alCelular();
    const otros = urls.length - antesCelular;
    const otra = await tocar(m, c.token, { lat: 25.78, lng: -80.2 });
    expect(otra.estado).toBe(201);
    expect(otra.datos.numero).toBe('911');
    expect(await cuantas(m)).toBe(1);
    expect(alCelular()).toBeGreaterThan(antesCelular);
    expect(urls.length - alCelular()).toBe(otros);
    // La sirena del panel vuelve a sonar aunque se hubiera silenciado: el último toque es más nuevo.
    expect((await ultimo()) > silenciado).toBe(true);
    // Vale el último lugar desde donde pidió ayuda.
    expect((await abiertas(m, admin.token))[0]).toMatchObject({ toques: 2, lat: 25.78 });
  });

  it('JAMÁS se une a uno ya cerrado: tocar después de cerrar es otro caso y avisa otra vez', async () => {
    const { m, urls } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    await m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre: 'hablado_bien' }, admin.token);
    const antes = urls.length;
    await tocar(m, c.token);
    expect(await cuantas(m)).toBe(2);
    expect(urls.length).toBeGreaterThan(antes);
    const quedan = await abiertas(m, admin.token);
    expect(quedan).toHaveLength(1);
    expect(quedan[0]!.id).not.toBe(e!.id);
  });

  it('tampoco se une a una de antes, ni a la de otra persona, ni pasados 5 minutos', async () => {
    const { m } = abrir();
    const c = await conductor(m);
    const otro = await conductor(m, MIAMI, 'Otra Persona');
    await vieja(m, c.id, 'vieja-reciente', '-1 minutes');
    await tocar(m, c.token);
    expect(await cuantas(m)).toBe(2);
    await tocar(m, otro.token);
    expect(await cuantas(m)).toBe(3);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-6 minutes')",
    ).run();
    await tocar(m, c.token);
    expect(await cuantas(m)).toBe(4);
  });

  it('si la unión de toques falla, la emergencia igual queda guardada y avisa', async () => {
    const { m, urls } = abrir();
    const errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const c = await conductor(m);
    await m.DB.prepare('DROP INDEX IF EXISTS incidentes_emergencia_abierta').run();
    await m.DB.prepare('ALTER TABLE incidentes_repartidor DROP COLUMN seguimiento').run();
    const antes = urls.length;
    expect((await tocar(m, c.token)).estado).toBe(201);
    expect(await cuantas(m)).toBe(1);
    expect(urls.length).toBeGreaterThan(antes);
    errores.mockRestore();
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: las de antes', () => {
  it('se ven con su fecha y se cierran a mano, pero no suenan, no avisan y no se cierran solas', async () => {
    const { m, urls } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    const horas = ['-57 days', '-9 days', '-2 days', '-5 hours', '-40 minutes'];
    for (const [i, h] of horas.entries()) await vieja(m, c.id, `vieja-${i}`, h);
    const antes = urls.length;
    expect(await insistirPanicos({ DB: m.DB } as unknown as Env, m.DB)).toBe(0);
    const alarma = await m.llamar('GET', ALARMA, undefined, admin.token);
    expect(alarma.datos).toMatchObject({ cantidad: 0, enRojo: 0, ultimo: null });
    expect(urls.length).toBe(antes);
    const lista = await abiertas(m, admin.token);
    expect(lista).toHaveLength(horas.length);
    expect(lista.every((e) => e.anterior === 1 && Boolean(e.creado_en))).toBe(true);
    const r = await m.llamar(
      'POST',
      caso(c.id, 'vieja-0', 'atender'),
      { cierre: 'otro', nota: 'Revisada después' },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await abiertas(m, admin.token)).toHaveLength(horas.length - 1);
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: el día de la publicación', () => {
  it('una de hace 3 horas, anterior a la publicación: no suena ni avisa, y queda a la vista para cerrarla', async () => {
    const { m, urls } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    // La tabla de antes: sin la marca. La emergencia ya está cuando llega la columna nueva.
    const definicion = COLUMNAS.find(
      ([t, col]) => t === 'incidentes_repartidor' && col === 'seguimiento',
    )?.[2];
    expect(definicion).toBeTruthy();
    await m.DB.prepare('DROP INDEX IF EXISTS incidentes_emergencia_abierta').run();
    await m.DB.prepare('ALTER TABLE incidentes_repartidor DROP COLUMN seguimiento').run();
    await vieja(m, c.id, 'de-hoy', '-3 hours');
    await vieja(m, c.id, 'de-octubre', '-57 days');
    await m.DB.prepare(
      `ALTER TABLE incidentes_repartidor ADD COLUMN seguimiento ${String(definicion)}`,
    ).run();
    const antes = urls.length;
    expect(await insistirPanicos({ DB: m.DB } as unknown as Env, m.DB)).toBe(0);
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos).toMatchObject({
      cantidad: 0,
      ultimo: null,
    });
    expect(urls.length).toBe(antes);
    const lista = await abiertas(m, admin.token);
    expect(lista.map((e) => [e.id, e.anterior, e.plegada])).toEqual([
      ['de-hoy', 1, 0],
      ['de-octubre', 1, 1],
    ]);
    // Una nueva, después de publicar, sí suena.
    await tocar(m, c.token);
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos.cantidad).toBe(1);
  });
});

/** Alguien del equipo con una plantilla y sus ciudades, por la invitación de verdad. */
async function empleado(m: M, token: string, plantilla: string, zonas: string[]) {
  const inv = await m.llamar(
    'POST',
    '/datos/admin/equipo/invitaciones',
    {
      correo: `emp-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      nombre: 'Persona Equipo',
      plantillas: [plantilla],
      motivo: 'Alta de prueba',
      alcance: { zonas },
    },
    token,
  );
  expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
  const a = await m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
    codigo: new URL(inv.datos.enlace).searchParams.get('code'),
    nombre: 'Persona Equipo',
    clave: 'clave-segura-1',
  });
  expect(a.estado, JSON.stringify(a.datos)).toBe(201);
  return a.datos.token as string;
}

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: quién puede', () => {
  it('en el equipo: «Emergencias» de su ciudad ve, llama y cierra; de otra ciudad, nada; quien no atiende, 403', async () => {
    const { m } = abrir();
    const total = await m.cuenta('admin', 'Soporte Total');
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, total.token);
    const aqui = await empleado(m, total.token, 'emergencias', [MIAMI]);
    const lejos = await empleado(m, total.token, 'emergencias', [NOVI]);
    const mira = await empleado(m, total.token, 'monitor', [MIAMI]);
    const verifica = await empleado(m, total.token, 'verificador', [MIAMI]);
    const cierre = (token: string | undefined) =>
      m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre: 'policia' }, token);
    // Otra ciudad: la lista no la trae y el caso no existe.
    expect(await abiertas(m, lejos)).toEqual([]);
    expect((await cierre(lejos)).estado).toBe(404);
    expect((await m.llamar('GET', caso(c.id, e!.id, 'chat'), undefined, lejos)).estado).toBe(404);
    // Sin el permiso de atender: 403. Fuera del equipo: 403. Sin sesión: 401.
    expect((await cierre(mira)).estado).toBe(403);
    expect((await cierre(verifica)).estado).toBe(403);
    expect((await m.llamar('GET', LISTA, undefined, verifica)).estado).toBe(403);
    expect((await cierre(c.token)).estado).toBe(403);
    expect((await m.llamar('GET', LISTA, undefined, c.token)).estado).toBe(403);
    expect((await cierre(undefined)).estado).toBe(401);
    // La de su ciudad: con el teléfono completo (tiene que llamar) y el punto.
    const [suya] = await abiertas(m, aqui);
    expect(suya).toMatchObject({ telefono: '+13135550100', lat: LUGAR.lat });
    expect((await cierre(aqui)).estado).toBe(200);
  });

  /** El Gerente de El Vigía y un conductor suyo y otro de Valencia, cada uno con su emergencia. */
  async function deGerente() {
    salidas();
    const m: Mundo = await mundoGerente();
    expect((await m.ciudad()).estado).toBe(200);
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES ('VE-CAR-VALENCIA', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
    ).run();
    const a = await m.agente('Gerente De Ejemplo');
    const suyo = await m.conductor('Conductor Suyo');
    const ajeno = await m.conductor('Conductor Ajeno', 0, 'VE-CAR-VALENCIA');
    const ids: string[] = [];
    for (const c of [suyo, ajeno]) {
      const r = await m.e.m.llamar(
        'POST',
        '/datos/repartidor/emergencia',
        { lat: EL_VIGIA.lat, lng: EL_VIGIA.lng },
        c.token,
      );
      expect(r.estado).toBe(201);
      ids.push(
        (await m.DB.prepare('SELECT id FROM incidentes_repartidor WHERE repartidor_id = ?')
          .bind(c.id)
          .first<string>('id'))!,
      );
    }
    const permiso = () =>
      m.admin('PUT', 'permisos-gerentes', {
        tipo: 'gerente',
        id: a.id,
        permiso: PERMISO_PANICO_ZONA,
        activo: true,
      });
    return { m, a, suya: ids[0]!, ajena: ids[1]!, permiso };
  }

  it('el Gerente sin el permiso de pánico no ve ni cierra nada', async () => {
    const { m, a, suya } = await deGerente();
    expect((await m.como(a.cookie, 'GET', 'panic')).estado).toBe(403);
    expect((await m.como(a.cookie, 'GET', `panic/drivers/${suya}/chat`)).estado).toBe(403);
    expect(
      (await m.como(a.cookie, 'POST', `panic/drivers/${suya}/close`, { cierre: 'policia' })).estado,
    ).toBe(403);
  });

  it('con el permiso, solo las de su ciudad: las cuenta, las escribe y las cierra a su nombre', async () => {
    const { m, a, suya, ajena, permiso } = await deGerente();
    expect((await permiso()).estado).toBe(200);
    const lista = await m.como(a.cookie, 'GET', 'panic');
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    expect((lista.datos.conductores as { id: string }[]).map((x) => x.id)).toEqual([suya]);
    expect((await m.como(a.cookie, 'GET', 'panic/alerts')).datos.panicos).toMatchObject({
      abiertos: 1,
      enRojo: 1,
    });
    expect((await m.como(a.cookie, 'GET', `panic/drivers/${ajena}/chat`)).estado).toBe(404);
    expect(
      (await m.como(a.cookie, 'POST', `panic/drivers/${ajena}/chat`, { texto: 'hola' })).estado,
    ).toBe(404);
    expect(
      (await m.como(a.cookie, 'POST', `panic/drivers/${ajena}/close`, { cierre: 'policia' }))
        .estado,
    ).toBe(404);
    const w = await m.como(a.cookie, 'POST', `panic/drivers/${suya}/chat`, { texto: 'Voy' });
    expect(w.estado, JSON.stringify(w.datos)).toBe(200);
    const r = await m.como(a.cookie, 'POST', `panic/drivers/${suya}/close`, {
      cierre: 'hablado_bien',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const f = await m.DB.prepare(
      'SELECT cierre, atendida_por FROM incidentes_repartidor WHERE id = ?',
    )
      .bind(suya)
      .first<{ cierre: string; atendida_por: string }>();
    expect(f?.cierre).toBe('hablado_bien');
    expect(f?.atendida_por).toMatch(/gerencia|gerente/i);
    expect((await m.como(a.cookie, 'GET', 'panic')).datos.conductores).toEqual([]);
  });

  it('las de antes no suben el número de su pestaña, pero están ahí para cerrarlas', async () => {
    const { m, a, suya, permiso } = await deGerente();
    await permiso();
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET seguimiento = 0, creado_en = datetime('now', '-3 days')",
    ).run();
    expect((await m.como(a.cookie, 'GET', 'panic/alerts')).datos.panicos.abiertos).toBe(0);
    const lista = await m.como(a.cookie, 'GET', 'panic');
    expect(lista.datos.conductores).toHaveLength(1);
    expect(lista.datos.conductores[0]).toMatchObject({ id: suya, anterior: 1 });
  });
});
