import { afterEach, describe, expect, it, vi } from 'vitest';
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
  const enViaje = () =>
    m.llamar('POST', `/datos/viajes/${id}/emergencia`, ORIGEN_ENVIADO, cliente.token);
  const suelto = () => m.llamar('POST', '/datos/repartidor/emergencia', ORIGEN_ENVIADO, cond.token);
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
const ORIGEN_ENVIADO = { lat: ORIGEN.lat, lng: ORIGEN.lng };
type Escena = Awaited<ReturnType<typeof escena>>;

/** El equipo y el responsable por SMS, el responsable en su celular y los dos correos. */
const todos = (e: Escena) => {
  expect([...e.sms].sort()).toEqual([EQUIPO, RESPONSABLE].sort());
  expect(e.celulares).toEqual([CELULAR]);
  expect(e.correos).toHaveLength(2);
};

describe('C-EMERGENCIA-SIN-FRENO · ningún fallo deja a nadie sin avisar', () => {
  it.each([
    ['la persona y la zona', 'SELECT z.pais, o.zona_id, u.nombre', 'falla'],
    ['la persona y la zona', 'SELECT z.pais, o.zona_id, u.nombre', 'cuelga'],
    ['el caso anterior', 'SELECT id, toques, respuesta FROM emergencias_viaje', 'falla'],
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
