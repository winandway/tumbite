import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import type { Env } from '../env';
import { COLUMNAS } from '../esquema';
import { insistirPanicos } from '../panicoZona';
import { type Mundo, mundo as mundoGerente } from '../pruebas/agentesMundo';
import { mundo } from '../pruebas/ayuda';
import { desocupar, ocupar } from '../pruebas/enCurso';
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
function salidas(sms: string[] = []) {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    urls.push(String(url));
    if (String(url).includes('api.twilio.com')) {
      sms.push(new URLSearchParams(String(init?.body)).get('Body') ?? '');
      return Response.json({ sid: `SM${sms.length}` });
    }
    if (String(url).includes('exp.host'))
      return Response.json({
        data: (JSON.parse(String(init?.body)) as unknown[]).map(() => ({ status: 'ok' })),
      });
    return Response.json({ success: true, message_id: `c${urls.length}` });
  });
  return urls;
}

function abrir() {
  const sms: string[] = [];
  const urls = salidas(sms);
  const m = mundo(
    {
      ADMIN_CORREOS: 'equipo@divoox.com',
      YAD_TOKEN: 'x',
      TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
      TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
      TWILIO_FROM: '+13055550000',
    },
    { host: 'staging.tumbite.com' },
  );
  return { m, urls, sms };
}

/**
 * Alguien del equipo a quien avisar DE VERDAD por los tres canales: teléfono, celular y un correo que no
 * sea de ejemplo (el servidor omite los `@ejemplo.com`). Sin esto la escena no tiene a quién avisar.
 */
async function equipo(m: M) {
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "UPDATE usuarios SET correo = 'equipo@divoox.com', telefono = '+13055550111' WHERE id = ?",
  )
    .bind(admin.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES ('ExponentPushToken[equipo-ejemplo]', ?, 'android', 'canal-panico')",
  )
    .bind(admin.id)
    .run();
  return admin;
}

/** Cuántos avisos salieron por cada canal desde `desde`. */
const canales = (urls: string[], desde = 0) => {
  const n = urls.slice(desde);
  const sms = n.filter((x) => x.includes('api.twilio.com')).length;
  const celular = n.filter((x) => x.includes('exp.host')).length;
  return { sms, celular, correo: n.length - sms - celular };
};
/** Un caso con algo en curso y sin responsable de zona: los tres canales del equipo, una vez cada uno. */
const COMPLETO = { sms: 1, celular: 1, correo: 1 };

/** El responsable de la zona. Después de la primera petición: antes la base no tiene sus columnas. */
const responsable = (m: M) =>
  m.DB.prepare(
    "UPDATE zonas SET responsable_nombre = 'Responsable', responsable_telefono = '+13135550111' WHERE id = ?",
  )
    .bind(MIAMI)
    .run();

/** Un conductor con un pedido en curso; `desocupar` lo deja libre. */
async function conductor(m: M, zona = MIAMI, nombre = 'Conductor De Ejemplo') {
  const c = await m.cuenta('repartidor', nombre);
  await m.DB.prepare("UPDATE usuarios SET telefono = '+13135550100' WHERE id = ?").bind(c.id).run();
  await m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  )
    .bind(c.id, zona)
    .run();
  await ocupar(m, c.id);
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
    // «Otro» exige la nota.
    expect((await cerrar({ cierre: 'otro' })).estado).toBe(400);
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

  it('cuando terminan las tres repeticiones, sigue en la lista y en la franja roja, también si alguien abrió el aviso', async () => {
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
    // Pasados 30 minutos la sirena para, pero la franja y la lista siguen: abrir el aviso no es atender.
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos).toMatchObject({
      cantidad: 1,
      suenan: 0,
    });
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
    const admin = await equipo(m);
    const c = await conductor(m);
    const inicio = urls.length;
    await tocar(m, c.token, { ...LUGAR, edadS: 30 });
    expect(canales(urls, inicio)).toEqual(COMPLETO);
    const [primero] = await abiertas(m, admin.token);
    // Aunque alguien ya abrió el primer aviso: abrirlo no es atender.
    await m.llamar('POST', `/datos/panico/${primero!.id}/visto`, {}, admin.token);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-9 seconds')",
    ).run();
    const ultimo = async () =>
      (await m.llamar('GET', ALARMA, undefined, admin.token)).datos.ultimo as string;
    const silenciado = await ultimo();
    const antes = urls.length;
    const otra = await tocar(m, c.token, { lat: 25.78, lng: -80.2, edadS: 1 });
    expect(otra.estado).toBe(201);
    expect(otra.datos.numero).toBe('911');
    expect(await cuantas(m)).toBe(1);
    expect(canales(urls, antes)).toEqual({ sms: 0, celular: 1, correo: 0 });
    // La sirena del panel vuelve a sonar aunque se hubiera silenciado: el último toque es más nuevo.
    expect((await ultimo()) > silenciado).toBe(true);
    // Vale el último lugar desde donde pidió ayuda.
    expect((await abiertas(m, admin.token))[0]).toMatchObject({ toques: 2, lat: 25.78 });
  });

  it('JAMÁS se une a uno ya cerrado: tocar después de cerrar es otro caso y avisa otra vez', async () => {
    const { m, urls } = abrir();
    const admin = await equipo(m);
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    await m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre: 'hablado_bien' }, admin.token);
    const antes = urls.length;
    await tocar(m, c.token);
    expect(await cuantas(m)).toBe(2);
    expect(canales(urls, antes)).toEqual(COMPLETO);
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
    await equipo(m);
    const c = await conductor(m);
    await m.DB.prepare('DROP INDEX IF EXISTS incidentes_emergencia_abierta').run();
    await m.DB.prepare('ALTER TABLE incidentes_repartidor DROP COLUMN en_curso').run();
    const antes = urls.length;
    expect((await tocar(m, c.token)).estado).toBe(201);
    expect(await cuantas(m)).toBe(1);
    expect(canales(urls, antes)).toEqual(COMPLETO);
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
      ([t, col]) => t === 'incidentes_repartidor' && col === 'en_curso',
    )?.[2];
    expect(definicion).toBeTruthy();
    await m.DB.prepare('DROP INDEX IF EXISTS incidentes_emergencia_abierta').run();
    await m.DB.prepare('ALTER TABLE incidentes_repartidor DROP COLUMN en_curso').run();
    await vieja(m, c.id, 'de-hoy', '-3 hours');
    await vieja(m, c.id, 'de-octubre', '-57 days');
    await m.DB.prepare(
      `ALTER TABLE incidentes_repartidor ADD COLUMN en_curso ${String(definicion)}`,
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

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: solo suena si hay algo en curso', () => {
  const alarma = async (m: M, token: string) =>
    (await m.llamar('GET', ALARMA, undefined, token)).datos as Record<string, unknown>;
  const enCurso = (m: M) =>
    m.DB.prepare(
      "SELECT en_curso FROM incidentes_repartidor WHERE tipo = 'emergencia' ORDER BY rowid DESC",
    ).first<number | null>('en_curso');

  it('sin nada en curso: ni sirena ni franja, y queda en la lista con su hora hasta cerrarla', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await desocupar(m, c.id);
    await tocar(m, c.token);
    expect(await enCurso(m)).toBe(0);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 0, suenan: 0, enRojo: 0 });
    const [e] = await abiertas(m, admin.token);
    expect(e).toMatchObject({ en_curso: 0, anterior: 0 });
    expect(e!.creado_en).toBeTruthy();
    const cerrar = (cierre: string) =>
      m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre }, admin.token);
    // «No contesta» no cierra: queda quién lo intentó y cuándo.
    expect((await cerrar('no_contesta')).estado).toBe(200);
    const [sigue] = await abiertas(m, admin.token);
    expect(sigue).toMatchObject({ id: e!.id, no_contesta_por_nombre: 'Soporte Divoox' });
    expect(sigue!.no_contesta_en).toBeTruthy();
    // Nunca lo contestó en la app: no puede constar así.
    expect((await cerrar('sin_querer')).estado).toBe(409);
    // «Hablamos: fue sin querer», en un toque y sin nota: queda quién y a qué hora.
    const r = await cerrar('sin_querer_hablado');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await abiertas(m, admin.token)).toEqual([]);
    const f = await m.DB.prepare(
      'SELECT cierre, atendida_por, atendida_en FROM incidentes_repartidor WHERE id = ?',
    )
      .bind(e!.id)
      .first<Record<string, string>>();
    expect(f).toMatchObject({ cierre: 'sin_querer_hablado', atendida_por: admin.id });
    expect(f?.atendida_en).toBeTruthy();
    expect((await cerrar('no_contesta')).estado).toBe(409);
  });

  it('con algo en curso suena hasta 30 minutos; después la franja sigue', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 1, suenan: 1 });
    const atrasar = (min: number) =>
      m.DB.prepare(
        `UPDATE incidentes_repartidor SET creado_en = datetime('now', '-${min} minutes')`,
      ).run();
    await atrasar(29);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 1, suenan: 1 });
    await atrasar(31);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 1, suenan: 0 });
  });

  it('terminado hace 30 minutos o menos cuenta como en curso, y los minutos se cambian en Configuración', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await desocupar(m, c.id);
    const cliente = await m.cuenta('cliente', 'Cliente De Ejemplo');
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general)
       VALUES ('op-terminada', 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')`,
    )
      .bind(cliente.id, c.id, MIAMI)
      .run();
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa) VALUES ('veh-ejemplo', ?, 'moto', 'ZZZ0000')",
    )
      .bind(c.id)
      .run();
    const termino = (min: number) =>
      m.DB.batch([
        m.DB.prepare('DELETE FROM asignaciones_operacion'),
        m.DB.prepare(
          `INSERT INTO asignaciones_operacion (operacion_id, conductor_id, vehiculo_id, clave, fin, resultado)
           VALUES ('op-terminada', ?, 'veh-ejemplo', 'clave-ejemplo', datetime('now', '-${min} minutes'), 'completada')`,
        ).bind(c.id),
        m.DB.prepare(
          "UPDATE incidentes_repartidor SET atendida_en = datetime('now') WHERE atendida_en IS NULL",
        ),
      ]);
    await termino(29);
    await tocar(m, c.token);
    expect(await enCurso(m)).toBe(1);
    await termino(31);
    await tocar(m, c.token);
    expect(await enCurso(m)).toBe(0);
    const RUTA = '/datos/admin/emergencia-en-curso';
    expect((await m.llamar('GET', RUTA, undefined, admin.token)).datos).toMatchObject({
      minutos: 30,
      deFabrica: 30,
    });
    expect((await m.llamar('PUT', RUTA, { minutos: 1 }, admin.token)).estado).toBe(400);
    expect((await m.llamar('PUT', RUTA, { minutos: 45 }, c.token)).estado).toBe(403);
    expect((await m.llamar('PUT', RUTA, { minutos: 45 }, admin.token)).estado).toBe(200);
    expect(
      await m.DB.prepare(
        "SELECT antes_json || despues_json AS x FROM auditoria_admin WHERE accion = 'emergencia_en_curso.cambiar'",
      ).first<string>('x'),
    ).toBe('{"minutos":30}{"minutos":45}');
    await termino(31);
    await tocar(m, c.token);
    expect(await enCurso(m)).toBe(1);
  });

  it('si no se pudo saber, se trata como en curso y queda dicho', async () => {
    const { m, urls } = abrir();
    const errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const admin = await equipo(m);
    const c = await conductor(m);
    await desocupar(m, c.id);
    // Un pedido que esta base no conoce.
    const inicio = urls.length;
    await tocar(m, c.token, { ...LUGAR, pedidoId: 'P-desconocido' });
    expect(canales(urls, inicio)).toEqual(COMPLETO);
    expect(await enCurso(m)).toBe(2);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 1, suenan: 1 });
    // La consulta falla.
    await m.DB.prepare("UPDATE incidentes_repartidor SET atendida_en = datetime('now')").run();
    await m.DB.prepare('ALTER TABLE rutas_flex RENAME TO rutas_flex_rota').run();
    const antes = urls.length;
    expect((await tocar(m, c.token)).estado).toBe(201);
    expect(await enCurso(m)).toBe(2);
    expect(canales(urls, antes)).toEqual(COMPLETO);
    errores.mockRestore();
  });

  it('tomarla calla la sirena para todos sin cerrarla; otro toque la vuelve a encender', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token);
    const [e] = await abiertas(m, admin.token);
    expect((await m.llamar('POST', caso(c.id, e!.id, 'tomar'), {}, admin.token)).estado).toBe(200);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 0, suenan: 0 });
    const [sigue] = await abiertas(m, admin.token);
    expect(sigue).toMatchObject({ id: e!.id, tomada_por_nombre: 'Soporte Divoox' });
    expect(sigue!.atendida_en).toBeNull();
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-9 seconds'), tomada_en = datetime('now', '-3 seconds')",
    ).run();
    await tocar(m, c.token);
    expect(await cuantas(m)).toBe(1);
    expect(await alarma(m, admin.token)).toMatchObject({ cantidad: 1, suenan: 1 });
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: los SMS', () => {
  it('app de hoy sin nada en curso: UN SMS que lo dice; al volver a tocar, a todos una vez; sin repeticiones', async () => {
    const { m, sms, urls } = abrir();
    await equipo(m);
    await responsable(m);
    const c = await conductor(m);
    await desocupar(m, c.id);
    const antes = urls.length;
    await tocar(m, c.token);
    expect(sms).toHaveLength(1);
    expect(sms[0]).toContain('sin viaje en curso, puede ser un toque sin querer');
    expect(sms[0]!.indexOf('sin querer')).toBeLessThan(sms[0]!.indexOf('http'));
    // Va al responsable de la zona; al equipo, ni SMS, ni celular, ni correo.
    expect(canales(urls, antes)).toEqual({ sms: 1, celular: 0, correo: 0 });
    // C-TOQUE-SIN-CURSO-SUBE: antes el segundo toque se callaba; Gerencia pidió que avise a todos.
    const segundo = urls.length;
    await tocar(m, c.token);
    // Al equipo y al responsable (que aquí no tiene la app), y el correo del equipo.
    expect(canales(urls, segundo)).toEqual({ sms: 2, celular: 0, correo: 1 });
    expect(sms).toHaveLength(3);
    await tocar(m, c.token);
    expect(sms).toHaveLength(3);
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-3 minutes')",
    ).run();
    expect(await insistirPanicos({ DB: m.DB } as unknown as Env, m.DB)).toBe(0);
    expect(sms).toHaveLength(3);
  });

  it('app de hoy sin nada en curso y zona sin responsable: ese único SMS va al equipo, nunca cero', async () => {
    const { m, sms, urls } = abrir();
    await equipo(m);
    const c = await conductor(m);
    await desocupar(m, c.id);
    const antes = urls.length;
    await tocar(m, c.token);
    expect(canales(urls, antes)).toEqual({ sms: 1, celular: 0, correo: 0 });
    expect(sms[0]).toContain('puede ser un toque sin querer');
  });

  it('app nueva sin nada en curso: ningún SMS; solo la lista del panel', async () => {
    const { m, sms, urls } = abrir();
    const admin = await equipo(m);
    const c = await conductor(m);
    await desocupar(m, c.id);
    const antes = urls.length;
    await tocar(m, c.token, { ...LUGAR, llamadaAbierta: true });
    expect(sms).toEqual([]);
    expect(urls.length).toBe(antes);
    expect((await abiertas(m, admin.token))[0]).toMatchObject({ abrio_llamada: 1, en_curso: 0 });
  });

  it('con algo en curso el SMS sale igual, con el campo o sin él; con él dice «abrió la llamada»', async () => {
    const { m, sms, urls } = abrir();
    await equipo(m);
    await responsable(m);
    const c = await conductor(m);
    await tocar(m, c.token);
    // Al equipo y al responsable, y el correo del equipo: lo mismo que antes de este cambio.
    const sinCampo = sms.length;
    expect(canales(urls)).toEqual({ sms: 2, celular: 0, correo: 1 });
    expect(sms.join()).not.toMatch(/abri[oó] la llamada|sin viaje en curso/);
    const otra = await conductor(m, MIAMI, 'Otra Persona');
    await tocar(m, otra.token, { ...LUGAR, llamadaAbierta: true });
    expect(sms).toHaveLength(sinCampo * 2);
    const nuevos = sms.slice(sinCampo);
    expect(nuevos.every((x) => x.includes('abrió la llamada al 911'))).toBe(true);
    expect(nuevos.join()).not.toContain('llamó');
    expect(nuevos.every((x) => x.indexOf('911') < x.indexOf('http'))).toBe(true);
  });

  it('tocó sin nada en curso y, al volver a tocar, ya tenía un pedido: el mismo caso sube y avisa completo', async () => {
    const { m, sms, urls } = abrir();
    const admin = await equipo(m);
    const c = await conductor(m);
    await desocupar(m, c.id);
    await tocar(m, c.token, { ...LUGAR, llamadaAbierta: true });
    expect(sms).toEqual([]);
    const antes = urls.length;
    await ocupar(m, c.id);
    await tocar(m, c.token, { ...LUGAR, llamadaAbierta: true });
    expect(await cuantas(m)).toBe(1);
    expect(canales(urls, antes)).toEqual(COMPLETO);
    expect((await m.llamar('GET', ALARMA, undefined, admin.token)).datos.suenan).toBe(1);
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: nada frena ni desordena la emergencia', () => {
  it('sin cuerpo o con datos malos, la emergencia igual queda y responde el número', async () => {
    const { m } = abrir();
    const c = await conductor(m);
    for (const cuerpo of [
      undefined,
      { lat: 'x', lng: 999, edadS: -1, pedidoId: 7, llamadaAbierta: 'si' },
    ]) {
      const r = await m.llamar('POST', '/datos/repartidor/emergencia', cuerpo, c.token);
      expect(r.estado).toBe(201);
      expect(r.datos.numero).toBe('911');
    }
    expect(await cuantas(m)).toBe(1);
  });

  it('el segundo toque trae su ubicación CON su hora, nunca una sin la otra', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    await tocar(m, c.token, { ...LUGAR, edadS: 3600 });
    const [antes] = await abiertas(m, admin.token);
    await tocar(m, c.token, { lat: 25.78, lng: -80.2, edadS: 1 });
    const [despues] = await abiertas(m, admin.token);
    expect(despues).toMatchObject({ id: antes!.id, lat: 25.78, toques: 2 });
    expect(String(despues!.ubicacion_en) > String(antes!.ubicacion_en)).toBe(true);
  });

  it('un caso cerrado ya no cambia de ubicación', async () => {
    const { m } = abrir();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductor(m);
    const r = await tocar(m, c.token, { ...LUGAR, edadS: 3600 });
    const id = String(r.datos.panicoId);
    await m.llamar('POST', caso(c.id, id, 'atender'), { cierre: 'hablado_bien' }, admin.token);
    const u = await m.llamar(
      'POST',
      `/datos/repartidor/emergencia/${id}/ubicacion`,
      { lat: 25.79, lng: -80.21, edadS: 1 },
      c.token,
    );
    expect(u.datos).toMatchObject({ actualizada: false });
    expect(await m.DB.prepare('SELECT lat FROM incidentes_repartidor').first<number>('lat')).toBe(
      LUGAR.lat,
    );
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
    const tomar = (token: string | undefined) =>
      m.llamar('POST', caso(c.id, e!.id, 'tomar'), {}, token);
    const cierre = (token: string | undefined) =>
      m.llamar('POST', caso(c.id, e!.id, 'atender'), { cierre: 'policia' }, token);
    // Otra ciudad: la lista no la trae y el caso no existe.
    expect(await abiertas(m, lejos)).toEqual([]);
    expect((await cierre(lejos)).estado).toBe(404);
    expect((await tomar(lejos)).estado).toBe(404);
    expect((await m.llamar('GET', caso(c.id, e!.id, 'chat'), undefined, lejos)).estado).toBe(404);
    // Sin el permiso de atender: 403. Fuera del equipo: 403. Sin sesión: 401.
    expect((await cierre(mira)).estado).toBe(403);
    expect((await tomar(mira)).estado).toBe(403);
    expect((await tomar(undefined)).estado).toBe(401);
    expect((await cierre(verifica)).estado).toBe(403);
    expect((await m.llamar('GET', LISTA, undefined, verifica)).estado).toBe(403);
    expect((await cierre(c.token)).estado).toBe(403);
    expect((await m.llamar('GET', LISTA, undefined, c.token)).estado).toBe(403);
    expect((await cierre(undefined)).estado).toBe(401);
    // La de su ciudad: con el teléfono completo (tiene que llamar) y el punto.
    const [suya] = await abiertas(m, aqui);
    expect(suya).toMatchObject({ telefono: '+13135550100', lat: LUGAR.lat });
    expect((await tomar(aqui)).estado).toBe(200);
    expect((await cierre(aqui)).estado).toBe(200);
    expect((await tomar(aqui)).estado).toBe(409);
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
      await ocupar(m, c.id);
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

  it('la toma y calla la sirena: solo la de su ciudad, y queda a su nombre', async () => {
    const { m, a, suya, ajena, permiso } = await deGerente();
    const tomar = (id: string) => m.como(a.cookie, 'POST', `panic/drivers/${id}/take`, {});
    expect((await tomar(suya)).estado).toBe(403);
    await permiso();
    expect((await tomar(ajena)).estado).toBe(404);
    expect((await tomar(suya)).estado).toBe(200);
    const [c] = (await m.como(a.cookie, 'GET', 'panic')).datos.conductores;
    expect(c).toMatchObject({ id: suya, atendida_en: null });
    expect(c.tomada_en).toBeTruthy();
    expect(c.tomada_por_nombre).toBeTruthy();
  });

  it('las de antes no suben el número de su pestaña, pero están ahí para cerrarlas', async () => {
    const { m, a, suya, permiso } = await deGerente();
    await permiso();
    await m.DB.prepare(
      "UPDATE incidentes_repartidor SET en_curso = NULL, creado_en = datetime('now', '-3 days')",
    ).run();
    expect((await m.como(a.cookie, 'GET', 'panic/alerts')).datos.panicos.abiertos).toBe(0);
    const lista = await m.como(a.cookie, 'GET', 'panic');
    expect(lista.datos.conductores).toHaveLength(1);
    expect(lista.datos.conductores[0]).toMatchObject({ id: suya, anterior: 1 });
  });
});
