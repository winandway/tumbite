import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256 } from './cripto';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-EMERGENCIA-SIN-FRENO (27 dic 2026) — todos los países. Una prueba por cada fallo provocado: una
 * lectura que falla o se cuelga, el caso que no se puede guardar, un destinatario que falla, un correo
 * que no contesta y un primer toque que murió antes de avisar. La emergencia sale siempre.
 */
const ZONA = 'US-FL-MIAMI';
const EQUIPO = '+13055550111';
const RESPONSABLE = '+584120000000';
const CELULAR = 'ExponentPushToken[responsable-1]';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };

afterEach(() => vi.unstubAllGlobals());

/** Las consultas que contienen `sql` fallan o no contestan; las demás van a la base de verdad. */
type Rota = { sql: string; modo: 'falla' | 'cuelga'; veces: number };
const conRota = (rota: Rota) => (db: D1Database) =>
  new Proxy(db, {
    get(t, k) {
      const v = Reflect.get(t, k) as unknown;
      if (k !== 'prepare')
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      return (sql: string) => {
        if (!rota.sql || !sql.includes(rota.sql)) return t.prepare(sql);
        const nada = () => {
          rota.veces++;
          return rota.modo === 'falla'
            ? Promise.reject(new Error('D1_ERROR: prueba'))
            : new Promise(() => undefined);
        };
        return { bind: () => ({ first: nada, run: nada, all: nada }) };
      };
    },
  });

async function escena() {
  const rota: Rota = { sql: '', modo: 'falla', veces: 0 };
  const sms: string[] = [];
  const celulares: string[] = [];
  const correos: string[] = [];
  /** Lo que la prueba le hace a cada envío: lanzar, colgarse o nada. */
  const red: { sms?: (para: string) => unknown; correo?: (cuerpo: string) => unknown } = {};
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = String(init?.body ?? '');
    if (String(url).includes('api.twilio.com')) {
      const para = new URLSearchParams(cuerpo).get('To') ?? '';
      await red.sms?.(para);
      sms.push(para);
      return Response.json({ sid: `SM${sms.length}` });
    }
    if (String(url).includes('exp.host')) {
      const lote = JSON.parse(cuerpo) as { to: string }[];
      celulares.push(...lote.map((x) => x.to));
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    }
    await red.correo?.(cuerpo);
    correos.push(cuerpo);
    return Response.json({ success: true, message_id: `c${correos.length}` });
  });
  const m = mundo(
    {
      TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
      TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
      TWILIO_FROM: '+13055550000',
      ADMIN_CORREOS: 'uno@divoox.com,dos@divoox.com',
      YAD_TOKEN: 'yad_prueba',
    },
    { host: 'staging.tumbite.com', envolver: conRota(rota) },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare("UPDATE usuarios SET correo = 'uno@divoox.com', telefono = ? WHERE id = ?")
    .bind(EQUIPO, admin.id)
    .run();
  await m.llamar(
    'PATCH',
    `/datos/admin/zonas/${ZONA}`,
    { responsableNombre: 'Responsable Zona', responsableTelefono: RESPONSABLE },
    admin.token,
  );
  const responsable = await m.cuenta('repartidor', 'Responsable Zona');
  await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
    .bind(RESPONSABLE, responsable.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES (?, ?, 'android', 'canal-panico')",
  )
    .bind(CELULAR, responsable.id)
    .run();
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: ZONA,
      tarifa: { base: 150, porKm: 60, porMinuto: 12, minimo: 400 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  const cond = await conductorDeMoto(m, ORIGEN);
  const cot = await m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  const limpiar = () => {
    sms.length = celulares.length = correos.length = 0;
  };
  limpiar();
  const enViaje = () => m.llamar('POST', `/datos/viajes/${id}/emergencia`, ENVIADA, cliente.token);
  const suelto = () => m.llamar('POST', '/datos/repartidor/emergencia', ENVIADA, cond.token);
  const casos = async () =>
    (
      await m.DB.prepare('SELECT id, toques FROM emergencias_viaje').all<{
        id: string;
        toques: number;
      }>()
    ).results;
  return {
    m,
    rota,
    red,
    sms,
    celulares,
    correos,
    cliente,
    cond,
    id,
    limpiar,
    enViaje,
    suelto,
    casos,
  };
}
const ENVIADA = { lat: ORIGEN.lat, lng: ORIGEN.lng };
type Escena = Awaited<ReturnType<typeof escena>>;

/** El equipo y el responsable por SMS, el responsable en su celular y los dos correos. */
const todos = (e: Escena) => {
  expect([...e.sms].sort()).toEqual([EQUIPO, RESPONSABLE].sort());
  expect(e.celulares).toEqual([CELULAR]);
  expect(e.correos).toHaveLength(2);
};

describe('C-EMERGENCIA-SIN-FRENO · ningún fallo deja a nadie sin avisar', () => {
  it.each([
    ['la persona y la zona', 'SELECT z.pais, o.zona_id,', 'falla'],
    ['la persona y la zona', 'SELECT z.pais, o.zona_id,', 'cuelga'],
    ['el caso anterior', 'SELECT id, toques, respuesta', 'falla'],
  ] as const)(
    'viaje: la lectura de %s falla (%s, %s): el caso se crea y avisa',
    async (_n, sql, modo) => {
      const e = await escena();
      Object.assign(e.rota, { sql, modo });
      const r = await e.enViaje();
      expect(r.estado).toBe(200);
      expect(e.rota.veces).toBeGreaterThan(0);
      expect(await e.casos()).toHaveLength(1);
      todos(e);
    },
    20_000,
  );

  it('repartidor: si falla la lectura de su ficha, el caso se crea y avisa', async () => {
    const e = await escena();
    e.rota.sql = 'SELECT u.nombre, u.telefono, d.codigo, d.zona_id';
    expect((await e.suelto()).estado).toBe(201);
    expect(e.rota.veces).toBe(1);
    todos(e);
  });

  it('si el caso no se puede guardar, los avisos salen igual, sin número de caso', async () => {
    const e = await escena();
    e.rota.sql = 'INSERT INTO emergencias_viaje';
    const r = await e.enViaje();
    expect(r.estado).toBe(200);
    expect(r.datos.numero).toBe('911');
    expect(r.datos.panicoId).toBeUndefined();
    todos(e);
    expect(e.correos[0]).toContain('no se pudo guardar');
    e.limpiar();
    e.rota.sql = 'INSERT INTO incidentes_repartidor';
    expect((await e.suelto()).estado).toBe(201);
    todos(e);
  });

  it('si el segundo toque no se puede sumar, no responde error', async () => {
    const e = await escena();
    await e.enViaje();
    e.limpiar();
    e.rota.sql = 'SET toques = toques + 1';
    const r = await e.enViaje();
    expect(r.estado).toBe(200);
    expect(r.datos.toques).toBe(2);
    expect(await e.casos()).toHaveLength(1);
    expect(e.sms).toHaveLength(0);
  });

  it.each(['enViaje', 'suelto'] as const)(
    '%s: el SMS del responsable lanza y un correo también: los demás reciben el suyo',
    async (boton) => {
      const e = await escena();
      e.red.sms = (para) => {
        if (para === RESPONSABLE) throw new Error('proveedor caído');
      };
      e.red.correo = (cuerpo) => {
        if (cuerpo.includes('uno@divoox.com')) throw new Error('correo caído');
      };
      const tocar = boton === 'enViaje' ? e.enViaje : e.suelto;
      expect((await tocar()).estado).toBeLessThan(300);
      expect(e.sms).toEqual([EQUIPO]);
      expect(e.celulares).toEqual([CELULAR]);
      expect(e.correos).toHaveLength(1);
      expect(e.correos[0]).toContain('dos@divoox.com');
    },
  );

  it.each(['enViaje', 'suelto'] as const)(
    '%s: el correo no contesta: la respuesta, los SMS y el celular salen sin esperarlo, y nada se pierde',
    async (boton) => {
      const e = await escena();
      const vivos: Promise<unknown>[] = [];
      e.m.usarContexto({
        waitUntil: (p: Promise<unknown>) => void vivos.push(p),
        passThroughOnException: () => undefined,
      } as unknown as ExecutionContext);
      let soltar = () => undefined as void;
      const espera = new Promise<void>((r) => (soltar = r));
      e.red.correo = () => espera;
      const tocar = boton === 'enViaje' ? e.enViaje : e.suelto;
      expect((await tocar()).estado).toBeLessThan(300);
      await vi.waitFor(() => expect(e.celulares).toEqual([CELULAR]), 5_000);
      await vi.waitFor(() => expect(e.sms).toHaveLength(2), 5_000);
      expect(e.correos).toHaveLength(0);
      soltar();
      // Lo registrado con waitUntil es lo único que sigue vivo si la app corta la conexión.
      for (let i = 0; i < vivos.length; i++) await vivos[i];
      e.m.usarContexto(undefined);
      todos(e);
    },
    20_000,
  );

  it('el primer toque murió antes de avisar: el segundo avisa, y el tercero ya no repite', async () => {
    const e = await escena();
    await e.m.DB.prepare(
      "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES ('caso-1', ?, ?, 'pasajero', datetime('now', '-1 minute'))",
    )
      .bind(e.id, e.cliente.id)
      .run();
    // El SMS del equipo sí consta: ese no se repite.
    await e.m.DB.prepare(
      "INSERT INTO flex_avisos (clave, usuario_id, tipo) VALUES ('panico:caso-1:salio:equipo_sms', ?, 'panico_salio')",
    )
      .bind(e.cliente.id)
      .run();
    // Sin ubicación nueva, para contar solo los avisos que faltaban.
    const tocar = () => e.m.llamar('POST', `/datos/viajes/${e.id}/emergencia`, {}, e.cliente.token);
    const r = await tocar();
    expect(r.datos).toMatchObject({ panicoId: 'caso-1', toques: 2 });
    expect(e.sms).toEqual([RESPONSABLE]);
    expect(e.celulares).toEqual([CELULAR]);
    expect(e.correos).toHaveLength(2);
    e.limpiar();
    await e.m.DB.prepare(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-2 minutes')",
    ).run();
    expect((await tocar()).datos.toques).toBe(3);
    expect([...e.sms, ...e.celulares, ...e.correos]).toEqual([]);
    expect(await e.casos()).toHaveLength(1);
  });

  it('dos toques seguidos con todo bien siguen siendo un caso y un solo juego de avisos', async () => {
    const e = await escena();
    await e.enViaje();
    todos(e);
    await e.enViaje();
    todos(e);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · el reloj completa los avisos que no constan', () => {
  const vuelta = async (e: Escena) => {
    const { completarAvisosPanico } = await import('./panicoAvisosCaso');
    return completarAvisosPanico({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB);
  };
  const marcas = async (e: Escena) =>
    Number(
      (
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM flex_avisos WHERE clave LIKE 'panico:%'",
        ).first<{
          n: number;
        }>()
      )?.n,
    );
  const envejecer = async (e: Escena, minutos: number) => {
    for (const t of ['emergencias_viaje', 'incidentes_repartidor'])
      await e.m.DB.prepare(`UPDATE ${t} SET creado_en = datetime('now', ?)`)
        .bind(`-${minutos} minutes`)
        .run();
  };

  it.each(['viaje', 'repartidor'] as const)(
    '%s: la petición murió después de guardar: salen solos, una sola vez, sin otro toque',
    async (tipo) => {
      const e = await escena();
      await (
        tipo === 'viaje'
          ? e.m.DB.prepare(
              "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol) VALUES ('caso-1', ?, ?, 'pasajero')",
            ).bind(e.id, e.cliente.id)
          : e.m.DB.prepare(
              "INSERT INTO incidentes_repartidor (id, repartidor_id, tipo) VALUES ('caso-1', ?, 'emergencia')",
            ).bind(e.cond.id)
      ).run();
      expect(await vuelta(e)).toBe(0); // recién guardado: todavía pueden estar saliendo
      expect(e.sms).toHaveLength(0);
      await envejecer(e, 1);
      expect(await vuelta(e)).toBe(1);
      todos(e);
      await envejecer(e, 2);
      expect(await vuelta(e)).toBe(0);
      todos(e);
    },
  );

  it.each(['enViaje', 'suelto'] as const)(
    '%s: si todo salió, el reloj no manda ni escribe nada',
    async (boton) => {
      const e = await escena();
      await (boton === 'enViaje' ? e.enViaje() : e.suelto());
      todos(e);
      const antes = await marcas(e);
      await envejecer(e, 1);
      expect(await vuelta(e)).toBe(0);
      todos(e);
      expect(await marcas(e)).toBe(antes);
    },
  );

  it('suelto: el SMS del responsable falló; el reloj manda ese y ninguno más', async () => {
    const e = await escena();
    e.red.sms = (para) => {
      if (para === RESPONSABLE) throw new Error('proveedor caído');
    };
    await e.suelto();
    expect(e.sms).toEqual([EQUIPO]);
    e.limpiar();
    e.red.sms = undefined;
    await envejecer(e, 1);
    expect(await vuelta(e)).toBe(1);
    expect(e.sms).toEqual([RESPONSABLE]);
    expect([...e.celulares, ...e.correos]).toEqual([]);
  });

  it('si no se pudo anotar que salieron, el segundo toque los repite: mejor dos que ninguno', async () => {
    const e = await escena();
    e.rota.sql = "'panico_salio'";
    await e.enViaje();
    todos(e);
    e.limpiar();
    e.rota.sql = '';
    await envejecer(e, 1);
    await e.enViaje();
    todos(e);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · el reloj no escribe por mirar', () => {
  const pasada = async (e: Escena) => {
    const { completarAvisosPanico } = await import('./panicoAvisosCaso');
    const { medidorDeLecturas } = await import('./pruebas/lecturas');
    const medidor = medidorDeLecturas(e.m.DB);
    const cambios = async () =>
      Number((await e.m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n);
    const antes = await cambios();
    const { lecturas } = await medidor.medir(() =>
      completarAvisosPanico({ ...e.m.extra, DB: medidor.db } as unknown as Env, medidor.db),
    );
    return {
      escritas: (await cambios()) - antes,
      leidas: lecturas.reduce((n, l) => n + l.filas, 0),
      escaneos: lecturas.flatMap((l) => l.escaneos),
    };
  };
  const caso = (e: Escena, minutos: number) =>
    e.m.DB.prepare(
      "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES ('caso-1', ?, ?, 'pasajero', datetime('now', ?))",
    )
      .bind(e.id, e.cliente.id, `-${minutos} minutes`)
      .run();
  /** Emergencias viejas y atendidas: no deben costar nada. */
  const historia = (e: Escena) =>
    e.m.DB.batch([
      e.m.DB.prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400)
         INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en, atendida_en)
         SELECT 'vieja-' || i, ?, ?, 'pasajero', datetime('now', '-9 days'), datetime('now', '-9 days') FROM n`,
      ).bind(e.id, e.cliente.id),
      e.m.DB.prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400)
         INSERT INTO incidentes_repartidor (id, repartidor_id, tipo, creado_en)
         SELECT 'viejo-' || i, ?, 'emergencia', datetime('now', '-9 days') FROM n`,
      ).bind(e.cond.id),
    ]);

  it('sin pendientes: cero filas escritas, y no recorre las emergencias viejas', async () => {
    const e = await escena();
    await historia(e);
    const vacia = await pasada(e);
    expect(vacia.escritas).toBe(0);
    expect(vacia.escaneos).toEqual([]);
    expect(vacia.leidas).toBeLessThan(400);
  });

  it('con un caso pendiente: escribe solo sus marcas, y la pasada siguiente vuelve a cero', async () => {
    const e = await escena();
    await historia(e);
    await caso(e, 1);
    const una = await pasada(e);
    todos(e);
    expect(una.escritas).toBeGreaterThan(0);
    expect(una.escritas).toBeLessThanOrEqual(20);
    expect((await pasada(e)).escritas).toBe(0);
    todos(e);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · un solo turno para completar', () => {
  it('el reloj y el segundo toque a la vez: cada aviso sale una vez', async () => {
    const e = await escena();
    await e.m.DB.prepare(
      "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES ('caso-1', ?, ?, 'pasajero', datetime('now', '-1 minutes'))",
    )
      .bind(e.id, e.cliente.id)
      .run();
    const { completarAvisosPanico } = await import('./panicoAvisosCaso');
    await Promise.all([
      completarAvisosPanico({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB),
      // Sin ubicación nueva, para contar solo los avisos que faltaban.
      e.m.llamar('POST', `/datos/viajes/${e.id}/emergencia`, {}, e.cliente.token),
    ]);
    expect(await e.casos()).toHaveLength(1);
    todos(e);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · viaje para otra persona', () => {
  it.each(['reloj', 'toque'] as const)(
    '%s: nombra a quien va en el viaje y dice quién lo pidió; el dueño nunca es el que está en peligro',
    async (por) => {
      const e = await escena();
      await e.m.DB.prepare(
        "UPDATE viajes SET pasajero_nombre = 'Rosa', pasajero_telefono = '+13055550177' WHERE operacion_id = ?",
      )
        .bind(e.id)
        .run();
      await e.m.DB.prepare("UPDATE usuarios SET telefono = '+13055550188' WHERE id = ?")
        .bind(e.cliente.id)
        .run();
      if (por === 'toque') await e.enViaje();
      else {
        await e.m.DB.prepare(
          "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES ('caso-1', ?, ?, 'pasajero', datetime('now', '-1 minutes'))",
        )
          .bind(e.id, e.cliente.id)
          .run();
        const { completarAvisosPanico } = await import('./panicoAvisosCaso');
        await completarAvisosPanico({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB);
      }
      todos(e);
      const campana = await e.m.DB.prepare(
        "SELECT cuerpo_es FROM avisos_enviados WHERE tipo = 'panico'",
      ).first<{ cuerpo_es: string }>();
      const texto = campana?.cuerpo_es ?? '';
      expect(texto).toContain('Rosa (viaje para otra persona, pedido por Pasajero Uno)');
      expect(texto).toContain('tel. +13055550177 pidió ayuda');
      expect(texto).toContain('Lo pidió Pasajero Uno, tel. +13055550188');
      expect(texto).not.toMatch(/pasajero Pasajero Uno/);
      expect(e.correos.join(' ')).toContain('Rosa');
    },
  );
});

describe('C-EMERGENCIA-SIN-FRENO · los intentos de un mismo toque son un caso', () => {
  const CLAVE = { 'idempotency-key': 'toque-de-prueba-uno' };
  const sueltas = async (e: Escena) =>
    Number(
      (
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM incidentes_repartidor').first<{
          n: number;
        }>()
      )?.n,
    );
  const tocar = (e: Escena, cabeceras: Record<string, string>) =>
    e.m.llamar('POST', '/datos/repartidor/emergencia', ENVIADA, e.cond.token, cabeceras);

  it('repartidor: tres intentos con la misma clave, un caso y un juego de avisos; otro toque se suma al mismo caso', async () => {
    const e = await escena();
    const r = [await tocar(e, CLAVE), await tocar(e, CLAVE), await tocar(e, CLAVE)];
    expect(r.map((x) => x.estado)).toEqual([201, 201, 201]);
    expect(new Set(r.map((x) => x.datos.panicoId)).size).toBe(1);
    expect(await sueltas(e)).toBe(1);
    todos(e);
    // Los reintentos no cuentan como toques; otra clave es otro toque (C-EMERGENCIA-CONDUCTOR-SE-ATIENDE).
    expect(r.map((x) => x.datos.toques)).toEqual([1, 1, 1]);
    const otro = await tocar(e, { 'idempotency-key': 'toque-de-prueba-dos' });
    expect(otro.datos).toMatchObject({ panicoId: r[0]!.datos.panicoId, toques: 2 });
    expect(await sueltas(e)).toBe(1);
    expect(e.sms).toHaveLength(2);
  });

  it('repartidor: el primer intento guardó y murió: el reintento avisa sin crear otro', async () => {
    const e = await escena();
    await tocar(e, CLAVE);
    e.limpiar();
    await e.m.DB.prepare("DELETE FROM flex_avisos WHERE clave LIKE 'panico:%'").run();
    await e.m.DB.prepare(
      "UPDATE incidentes_repartidor SET creado_en = datetime('now', '-1 minutes')",
    ).run();
    await tocar(e, CLAVE);
    expect(await sueltas(e)).toBe(1);
    todos(e);
  });

  it('la clave es de cada persona, y las apps de antes, sin clave, suman al caso abierto', async () => {
    const e = await escena();
    const otra = await e.m.cuenta('repartidor', 'Otra Persona');
    await tocar(e, CLAVE);
    await e.m.llamar('POST', '/datos/repartidor/emergencia', ENVIADA, otra.token, CLAVE);
    expect(await sueltas(e)).toBe(2);
    await tocar(e, {});
    expect((await tocar(e, {})).datos.toques).toBe(3);
    expect(await sueltas(e)).toBe(2);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · «sin querer» no apaga una ayuda', () => {
  type Respuesta = { respuesta: string; tocadoEn?: unknown };
  /** Contesta en ese orden de LLEGADA y mira cómo queda el caso para el equipo. */
  async function llegan(...respuestas: Respuesta[]) {
    const e = await escena();
    const panico = String((await e.enViaje()).datos.panicoId);
    for (const r of respuestas) {
      const ruta = `/datos/viajes/${e.id}/emergencia/${panico}/respuesta`;
      expect((await e.m.llamar('POST', ruta, r, e.cliente.token)).estado).toBe(200);
    }
    const { SQL_CASOS_PANICO, cerrarPanico } = await import('./panicoCaso');
    const caso = await e.m.DB.prepare(`${SQL_CASOS_PANICO} AND e.id = ?`).bind(panico).first<{
      respuesta: string | null;
      escalada_en: string | null;
      bien_despues_en: string | null;
    }>();
    return {
      caso,
      cerrarSinQuerer: () =>
        cerrarPanico(e.m.DB, panico, e.cliente.id, 'sin_querer', undefined).then(
          () => 'cerrado',
          () => 'no se puede',
        ),
    };
  }

  it('app de antes, sin hora: el «bien» después de la «ayuda» deja el caso abierto, en rojo y anotado', async () => {
    const { caso, cerrarSinQuerer } = await llegan({ respuesta: 'ayuda' }, { respuesta: 'bien' });
    expect(caso?.respuesta).toBe('ayuda');
    expect(caso?.escalada_en).toBeTruthy();
    expect(caso?.bien_despues_en).toBeTruthy();
    // Lo cierra una persona del equipo, con ese motivo.
    expect(await cerrarSinQuerer()).toBe('cerrado');
  });

  it('y también con «Hablamos: fue sin querer», aunque la respuesta siga siendo «ayuda»', async () => {
    const e = await escena();
    const panico = String((await e.enViaje()).datos.panicoId);
    const { responderPanico, cerrarPanico } = await import('./panicoCaso');
    await responderPanico(
      { ...e.m.extra, DB: e.m.DB } as unknown as Env,
      e.m.DB,
      e.id,
      panico,
      'ayuda',
    );
    await cerrarPanico(e.m.DB, panico, e.cliente.id, 'sin_querer_hablado', undefined);
    expect(
      await e.m.DB.prepare('SELECT respuesta, cierre FROM emergencias_viaje WHERE id = ?')
        .bind(panico)
        .first(),
    ).toEqual({ respuesta: 'ayuda', cierre: 'sin_querer_hablado' });
  });

  it('con hora: el «bien» que se tocó antes y llega tarde se ignora', async () => {
    const { caso, cerrarSinQuerer } = await llegan(
      { respuesta: 'ayuda', tocadoEn: Date.now() - 1_000 },
      { respuesta: 'bien', tocadoEn: Date.now() - 20_000 },
    );
    expect(caso).toMatchObject({ respuesta: 'ayuda', bien_despues_en: null });
    expect(await cerrarSinQuerer()).toBe('no se puede');
  });

  it('con hora: un «sin querer» de verdad, después, se anota y no apaga el aviso', async () => {
    const { caso } = await llegan(
      { respuesta: 'ayuda', tocadoEn: Date.now() - 20_000 },
      { respuesta: 'bien', tocadoEn: Date.now() - 1_000 },
    );
    expect(caso?.respuesta).toBe('ayuda');
    expect(caso?.bien_despues_en).toBeTruthy();
  });

  const DIA = 86_400_000;
  it.each([
    ['la ayuda viene del futuro', 400 * DIA, -1_000],
    ['el «bien» viene del futuro', -1_000, 400 * DIA],
    ['el «bien» viene de hace años', -1_000, -3_000 * DIA],
    ['las dos vienen de hace años', -2_000 * DIA, -3_000 * DIA],
  ])(
    'reloj mal puesto (%s): esa hora no cuenta; gana la ayuda y el «bien» queda anotado',
    async (_caso, ayuda, bien) => {
      const { caso } = await llegan(
        { respuesta: 'ayuda', tocadoEn: Date.now() + ayuda },
        { respuesta: 'bien', tocadoEn: Date.now() + bien },
      );
      expect(caso?.respuesta).toBe('ayuda');
      expect(caso?.escalada_en).toBeTruthy();
      expect(caso?.bien_despues_en).toBeTruthy();
    },
  );

  it('vuelve a pedir ayuda: se olvida el «sin querer» de antes', async () => {
    const { caso } = await llegan(
      { respuesta: 'ayuda' },
      { respuesta: 'bien' },
      { respuesta: 'ayuda' },
    );
    expect(caso).toMatchObject({ respuesta: 'ayuda', bien_despues_en: null });
  });

  it.each([undefined, 'ayer', -1])(
    'solo «bien» (hora «%s»): el caso queda en verde, como siempre',
    async (tocadoEn) => {
      const { caso } = await llegan({ respuesta: 'bien', tocadoEn });
      expect(caso).toMatchObject({ respuesta: 'bien', bien_despues_en: null });
    },
  );
});

describe('C-EMERGENCIA-SIN-FRENO · el viaje ya no es suyo o ya no está activo', () => {
  const delConductor = (e: Escena, id: string) =>
    e.m.llamar('POST', `/datos/conductor/operaciones/${id}/emergencia`, ENVIADA, e.cond.token);
  const sueltas = async (e: Escena) =>
    (
      await e.m.DB.prepare(
        "SELECT repartidor_id, pedido_id FROM incidentes_repartidor WHERE tipo = 'emergencia'",
      ).all<{ repartidor_id: string; pedido_id: string | null }>()
    ).results;

  const enElViaje = async (e: Escena) =>
    (
      await e.m.DB.prepare('SELECT operacion_id, actor_id FROM emergencias_viaje').all<{
        operacion_id: string;
        actor_id: string;
      }>()
    ).results;
  /** El conductor termina el viaje y pasan esos minutos. */
  const terminado = async (e: Escena, minutos: number) => {
    for (const paso of ['llegue', 'iniciar', 'terminar'])
      expect(await e.cond.paso(e.id, paso), paso).toBe(200);
    for (const [t, col] of [
      ['asignaciones_operacion', 'fin'],
      ['viajes', 'terminado_en'],
    ])
      await e.m.DB.prepare(`UPDATE ${t} SET ${col} = datetime('now', ?) WHERE operacion_id = ?`)
        .bind(`-${minutos} minutes`, e.id)
        .run();
    e.limpiar();
  };

  it('conductor: acaba de soltar el viaje: el caso queda en ese viaje, avisa y puede contestar', async () => {
    const e = await escena();
    expect(await e.cond.paso(e.id, 'liberar', { motivo: 'Prueba' })).toBe(200);
    e.limpiar();
    const r = await delConductor(e, e.id);
    expect(r.estado).toBe(200);
    expect(await enElViaje(e)).toEqual([{ operacion_id: e.id, actor_id: e.cond.id }]);
    todos(e);
    const contesta = await e.m.llamar(
      'POST',
      `/datos/conductor/operaciones/${e.id}/emergencia/${r.datos.panicoId}/respuesta`,
      { respuesta: 'bien' },
      e.cond.token,
    );
    expect(contesta.estado).toBe(200);
  });

  it.each([
    [29, true],
    [31, false],
  ] as const)('conductor: terminó hace %i minutos: en el viaje, %s', async (minutos, si) => {
    const e = await escena();
    await terminado(e, minutos);
    const r = await delConductor(e, e.id);
    expect(r.estado).toBe(200);
    expect(await enElViaje(e)).toHaveLength(si ? 1 : 0);
    expect(await sueltas(e)).toEqual(si ? [] : [{ repartidor_id: e.cond.id, pedido_id: null }]);
    if (si) todos(e);
    else {
      // Ya no tenía nada en curso: un solo SMS que lo dice (C-EMERGENCIA-CONDUCTOR-SE-ATIENDE).
      expect(e.sms).toEqual([RESPONSABLE]);
      expect([...e.celulares, ...e.correos]).toEqual([]);
      expect(r.datos).toEqual({ numero: '911' });
      expect(e.correos.join(' ')).not.toContain(e.id);
    }
  });

  it('conductor: un viaje que nunca llevó: su emergencia sale suelta y ese viaje no se toca ni se nombra', async () => {
    const e = await escena();
    await e.m.DB.prepare('DELETE FROM asignaciones_operacion WHERE operacion_id = ?')
      .bind(e.id)
      .run();
    const r = await delConductor(e, e.id);
    expect(r.estado).toBe(200);
    expect(await enElViaje(e)).toEqual([]);
    expect(await sueltas(e)).toEqual([{ repartidor_id: e.cond.id, pedido_id: null }]);
    todos(e);
    expect(e.correos.join(' ')).not.toContain(e.id);
  });

  it('pasajero: su viaje recién terminado sí; el de otra persona, nunca; sin sesión, 401', async () => {
    const e = await escena();
    await terminado(e, 10);
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    e.limpiar();
    const ruta = `/datos/viajes/${e.id}/emergencia`;
    expect((await e.m.llamar('POST', ruta, ENVIADA, otro.token)).estado).toBe(404);
    expect((await e.m.crudo(ruta, { method: 'POST' })).status).toBe(401);
    expect(await enElViaje(e)).toEqual([]);
    expect(e.sms).toHaveLength(0);
    expect((await e.m.llamar('POST', ruta, ENVIADA, e.cliente.token)).estado).toBe(200);
    expect(await enElViaje(e)).toEqual([{ operacion_id: e.id, actor_id: e.cliente.id }]);
    todos(e);
  });

  it.each([
    [29, 200],
    [31, 404],
  ] as const)('enlace: el viaje terminó hace %i minutos: responde %i', async (minutos, estado) => {
    const e = await escena();
    await terminado(e, minutos);
    const codigo = 'c'.repeat(43);
    await e.m.DB.prepare("UPDATE viajes SET pasajero_nombre = 'Rosa' WHERE operacion_id = ?")
      .bind(e.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO viajes_compartidos (huella, operacion_id, creado_por, motivo) VALUES (?, ?, ?, 'tercero')",
    )
      .bind(await sha256(codigo), e.id, e.cliente.id)
      .run();
    const tocar = (c: string) =>
      e.m.crudo(`/datos/publico/viaje/${c}/emergencia`, { method: 'POST' });
    expect((await tocar('x'.repeat(43))).status).toBe(404); // nunca existió
    expect((await tocar(codigo)).status).toBe(estado);
    expect(await enElViaje(e)).toHaveLength(estado === 200 ? 1 : 0);
    if (estado === 200) todos(e);
    else expect(e.sms).toHaveLength(0);
  });
});

describe('C-EMERGENCIA-SIN-FRENO · un aviso que lanza queda en el registro', () => {
  it('se anota y los demás salen', async () => {
    const { sacarAvisos } = await import('./panicoSalida');
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let correo = false;
    await sacarAvisos([Promise.reject(new Error('sin destinos'))], async () => {
      correo = true;
    });
    expect(correo).toBe(true);
    expect(registro.mock.calls.flat().map(String).join(' ')).toContain('sin destinos');
    registro.mockRestore();
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE · unida con C-EMERGENCIA-SIN-FRENO', () => {
  const reloj = async (e: Escena) => {
    const { completarAvisosPanico } = await import('./panicoAvisosCaso');
    return completarAvisosPanico({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB);
  };
  const lista = async (e: Escena) => {
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    const r = await e.m.llamar('GET', '/datos/admin/viajes?lista=0', undefined, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.emergencias as Record<string, unknown>[];
  };
  /** El viaje se cerró hace horas: ya no hay nada en curso. */
  const sinCurso = async (e: Escena) => {
    expect(await e.cond.paso(e.id, 'liberar', { motivo: 'Prueba' })).toBe(200);
    const r = await e.m.llamar('POST', `/datos/viajes/${e.id}/cancelar`, {}, e.cliente.token, {
      'idempotency-key': 'cancelar-de-prueba',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    await e.m.DB.batch([
      e.m.DB.prepare(
        "UPDATE viajes SET terminado_en = datetime('now', '-3 hours') WHERE operacion_id = ?",
      ).bind(e.id),
      e.m.DB.prepare(
        "UPDATE operaciones SET actualizado_en = datetime('now', '-3 hours') WHERE id = ?",
      ).bind(e.id),
    ]);
    e.limpiar();
  };

  it.each([
    ['sin nada en curso de hace 2 minutos (espera a los 5)', 'en_curso = 0'],
    ['ya tomado', "en_curso = 1, tomada_en = datetime('now')"],
  ])('el reloj no completa los avisos de un caso %s', async (_n, como) => {
    const e = await escena();
    await e.m.DB.prepare(
      "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES ('caso-1', ?, ?, 'pasajero', datetime('now', '-2 minutes'))",
    )
      .bind(e.id, e.cliente.id)
      .run();
    await e.m.DB.prepare(`UPDATE emergencias_viaje SET ${como}`).run();
    expect(await reloj(e)).toBe(0);
    expect([...e.sms, ...e.celulares, ...e.correos]).toEqual([]);
    // El mismo caso, con algo en curso y sin tomar, sí.
    await e.m.DB.prepare('UPDATE emergencias_viaje SET en_curso = 1, tomada_en = NULL').run();
    expect(await reloj(e)).toBe(1);
    todos(e);
  });

  it('tocó sin nada en curso y contestó «Necesito ayuda»: ahora sí avisa a todos, suena y repite', async () => {
    const e = await escena();
    await sinCurso(e);
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/emergencia`,
      { ...ENVIADA, llamadaAbierta: true },
      e.cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect([...e.sms, ...e.celulares, ...e.correos]).toEqual([]);
    const { panicosSinAtender, insistirPanicos } = await import('./panicoZona');
    expect(await panicosSinAtender(e.m.DB)).toMatchObject({ cantidad: 0, suenan: 0 });
    const contesta = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/emergencia/${r.datos.panicoId}/respuesta`,
      { respuesta: 'ayuda' },
      e.cliente.token,
    );
    expect(contesta.estado, JSON.stringify(contesta.datos)).toBe(200);
    todos(e);
    expect(await panicosSinAtender(e.m.DB)).toMatchObject({ cantidad: 1, suenan: 1, enRojo: 1 });
    // Han pasado 2 minutos: el caso también es más viejo que la petición de ayuda, como en la realidad.
    await e.m.DB.prepare(
      "UPDATE emergencias_viaje SET creado_en = datetime('now', '-3 minutes')",
    ).run();
    await e.m.DB.prepare(
      "UPDATE flex_avisos SET creado_en = datetime('now', '-2 minutes') WHERE clave LIKE '%:reabierta'",
    ).run();
    expect(await insistirPanicos({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB)).toBe(1);
  });

  it('la lista dice quién va en el viaje y, aparte, quién lo pidió', async () => {
    const e = await escena();
    await e.m.DB.prepare(
      "UPDATE viajes SET pasajero_nombre = 'Rosa', pasajero_telefono = '+13055550177' WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await e.enViaje();
    expect((await lista(e))[0]).toMatchObject({
      viajero_nombre: 'Rosa',
      viajero_telefono: '+13055550177',
      cliente_nombre: 'Pasajero Uno',
    });
  });

  it('una base sin las columnas nuevas: las listas, la alarma, el reloj y las repeticiones siguen', async () => {
    const e = await escena();
    await e.enViaje();
    await e.suelto();
    await e.m.DB.prepare('DROP INDEX IF EXISTS incidentes_emergencia_abierta').run();
    const nuevas = ['ubicacion_en', 'en_curso', 'abrio_llamada', 'tomada_en', 'tomada_por'];
    nuevas.push('no_contesta_en', 'no_contesta_por');
    const delRepartidor = ['atendida_en', 'atendida_por', 'cierre', 'nota', 'toques'];
    delRepartidor.push('ultimo_toque_en');
    // Una columna al final: algunas versiones de SQLite no saben quitar la última si lleva un comentario.
    for (const t of ['emergencias_viaje', 'incidentes_repartidor'])
      await e.m.DB.prepare(`ALTER TABLE ${t} ADD COLUMN de_prueba TEXT`).run();
    for (const col of nuevas)
      await e.m.DB.prepare(`ALTER TABLE emergencias_viaje DROP COLUMN ${col}`).run();
    for (const col of [...nuevas, ...delRepartidor])
      await e.m.DB.prepare(`ALTER TABLE incidentes_repartidor DROP COLUMN ${col}`).run();
    expect(await lista(e)).toHaveLength(1);
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    const leer = (ruta: string) => e.m.llamar('GET', ruta, undefined, admin.token);
    expect((await leer('/datos/admin/seguridad')).datos.incidentes).toHaveLength(1);
    expect((await leer('/datos/admin/seguridad/emergencias')).datos.emergencias).toHaveLength(1);
    expect((await leer('/datos/admin/panico/sin-atender')).datos).toMatchObject({ suenan: 2 });
    expect(await reloj(e)).toBe(0);
    for (const t of ['emergencias_viaje', 'incidentes_repartidor'])
      await e.m.DB.prepare(`UPDATE ${t} SET creado_en = datetime('now', '-2 minutes')`).run();
    const { insistirPanicos } = await import('./panicoZona');
    expect(await insistirPanicos({ ...e.m.extra, DB: e.m.DB } as unknown as Env, e.m.DB)).toBe(2);
    // Y tocar el botón otra vez sigue entrando y avisando.
    e.limpiar();
    expect((await e.suelto()).estado).toBe(201);
    todos(e);
  });
});
