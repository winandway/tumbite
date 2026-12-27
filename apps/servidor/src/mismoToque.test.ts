import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { completarAvisosPanico } from './panicoAvisosCaso';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-MISMO-TOQUE (27 dic 2026, orden de Gerencia) — todos los países. Las apps nuevas repiten el aviso de una
 * emergencia hasta tres veces con la MISMA clave: es un toque, no tres. Pasajero, conductor en su viaje y
 * enlace del viaje compartido.
 */
const ZONA = 'US-FL-MIAMI';
const EQUIPO = '+13055550111';
const RESPONSABLE = '+584120000000';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const UNO = 'toque-de-prueba-uno';
const DOS = 'toque-de-prueba-dos';
const NADA = { sms: [], celulares: 0, correos: 0 };
const UN_SMS = { sms: [RESPONSABLE], celulares: 0, correos: 0 };
const TANDA = { sms: [EQUIPO, RESPONSABLE].sort(), celulares: 1, correos: 1 };

afterEach(() => vi.unstubAllGlobals());

async function escena() {
  const sms: { para: string; texto: string }[] = [];
  let celulares = 0;
  let correos = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = String(init?.body ?? '');
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(cuerpo);
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return Response.json({ sid: `SM${sms.length}` });
    }
    if (String(url).includes('exp.host')) {
      const lote = JSON.parse(cuerpo) as unknown[];
      celulares += lote.length;
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    }
    correos++;
    return Response.json({ success: true, message_id: `c${correos}` });
  });
  const env = {
    TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
    TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
    TWILIO_FROM: '+13055550000',
    ADMIN_CORREOS: 'uno@divoox.com',
    YAD_TOKEN: 'yad_prueba',
  };
  // Lo que esté en `rota` falla o se cuelga, solo para el servidor.
  const rota = { sql: '', modo: 'falla' };
  const m = mundo(env, {
    host: 'staging.tumbite.com',
    envolver: (db) =>
      new Proxy(db, {
        get(t, k) {
          const v = Reflect.get(t, k) as unknown;
          if (k !== 'prepare')
            return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
          return (sql: string) => {
            if (!rota.sql || !sql.includes(rota.sql)) return t.prepare(sql);
            const nada = () =>
              rota.modo === 'falla'
                ? Promise.reject(new Error('D1_ERROR: prueba'))
                : new Promise(() => undefined);
            return { bind: () => ({ first: nada, run: nada, all: nada }) };
          };
        },
      }),
  });
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await q(
    "UPDATE usuarios SET correo = 'uno@divoox.com', telefono = ? WHERE id = ?",
    EQUIPO,
    admin.id,
  );
  await m.llamar(
    'PATCH',
    `/datos/admin/zonas/${ZONA}`,
    { responsableNombre: 'Responsable Zona', responsableTelefono: RESPONSABLE },
    admin.token,
  );
  const responsable = await m.cuenta('repartidor', 'Responsable Zona');
  await q('UPDATE usuarios SET telefono = ? WHERE id = ?', RESPONSABLE, responsable.id);
  await q(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES ('ExponentPushToken[responsable-1]', ?, 'android', 'canal-panico')",
    responsable.id,
  );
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
  const cliente = await m.cuenta('cliente', 'Pasajera De Ejemplo');
  const cond = await conductorDeMoto(m, ORIGEN);
  const cot = await m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  const pedido = await m.llamar(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: cot.datos.cotizacion.id,
      metodoPago: 'efectivo',
      paraOtro: {
        nombre: 'Persona De Ejemplo',
        telefono: '3055550123',
        conQuienPide: true,
        ubicacion: { lat: 25.7619, lng: -80.1917 },
      },
    },
    cliente.token,
  );
  expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
  const viaje = pedido.datos.viaje.id as string;
  expect(await cond.paso(viaje, 'aceptar')).toBe(200);
  const codigo = sms.map((s) => /\/ride\/([A-Za-z0-9_-]+)/.exec(s.texto)?.[1]).find(Boolean) ?? '';
  expect(codigo).not.toBe('');
  const puertas = {
    pasajero: { base: `/datos/viajes/${viaje}/emergencia`, token: cliente.token },
    'conductor sin viaje': { base: '/datos/repartidor/emergencia', token: cond.token },
    conductor: { base: `/datos/conductor/operaciones/${viaje}/emergencia`, token: cond.token },
    'enlace compartido': {
      base: `/datos/publico/viaje/${codigo}/emergencia`,
      token: undefined as string | undefined,
    },
  };
  /** Lo que salió desde la última vez que se miró. */
  const salio = () => {
    const x = { sms: sms.map((s) => s.para).sort(), celulares, correos };
    sms.length = celulares = correos = 0;
    return x;
  };
  salio();
  return {
    q,
    rota,
    salio,
    tocar: async (puerta: Puerta, clave?: string, cuerpo: Record<string, unknown> = {}) => {
      const { base, token } = puertas[puerta];
      const r = await m.llamar(
        'POST',
        base,
        { lat: ORIGEN.lat, lng: ORIGEN.lng, ...cuerpo },
        token,
        clave === undefined ? {} : { 'idempotency-key': clave },
      );
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
      return r.datos as { panicoId: string; toques: number };
    },
    contestar: async (puerta: Puerta, id: string, respuesta: 'bien' | 'ayuda') => {
      const { base, token } = puertas[puerta];
      const r = await m.llamar('POST', `${base}/${id}/respuesta`, { respuesta }, token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    },
    todoBien: async (clave: string) => {
      const r = await m.llamar(
        'POST',
        `/datos/viajes/${viaje}/alerta`,
        { respuesta: 'ayuda' },
        cliente.token,
        { 'idempotency-key': clave },
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return r.datos as { panicoId: string; toques: number };
    },
    cerrar: async (id: string, puerta: Puerta = 'pasajero', cierre = 'hablado_bien') => {
      const r = await m.llamar(
        'POST',
        puerta === 'conductor sin viaje'
          ? `/datos/admin/seguridad/conductores/${cond.id}/emergencias/${id}/atender`
          : `/datos/admin/viajes/emergencias/${id}/atender`,
        { cierre },
        admin.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return r;
    },
    casos: async (puerta: Puerta = 'pasajero') =>
      (
        await m.DB.prepare(
          `SELECT * FROM ${puerta === 'conductor sin viaje' ? 'incidentes_repartidor' : 'emergencias_viaje'} ORDER BY rowid`,
        ).all<Record<string, unknown>>()
      ).results,
    /** El viaje se canceló hace 3 horas: ya no hay nada en curso. */
    sinCurso: async () => {
      const r = await m.llamar(
        'POST',
        `/datos/viajes/${viaje}/cancelar`,
        { motivo: 'cambio_de_planes' },
        cliente.token,
        { 'idempotency-key': 'cancelar-de-prueba' },
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      await q("UPDATE viajes SET terminado_en = datetime('now', '-3 hours')");
      await q("UPDATE operaciones SET actualizado_en = datetime('now', '-3 hours')");
      await q("UPDATE asignaciones_operacion SET fin = datetime('now', '-3 hours')");
      salio();
    },
    /** Todo lo de hasta ahora pasó hace tantos segundos. */
    hace: async (s: number) => {
      await q(
        `UPDATE emergencias_viaje SET creado_en = datetime(creado_en, '-${s} seconds'), ultimo_toque_en = datetime(ultimo_toque_en, '-${s} seconds'), respondida_en = datetime(respondida_en, '-${s} seconds')`,
      );
      await q(
        `UPDATE incidentes_repartidor SET creado_en = datetime(creado_en, '-${s} seconds'), ultimo_toque_en = datetime(ultimo_toque_en, '-${s} seconds')`,
      );
      await q(`UPDATE flex_avisos SET creado_en = datetime(creado_en, '-${s} seconds')`);
    },
    reloj: () => completarAvisosPanico({ ...env, DB: m.DB } as unknown as Env, m.DB),
  };
}
type Escena = Awaited<ReturnType<typeof escena>>;
type Puerta = 'conductor sin viaje' | 'pasajero' | 'conductor' | 'enlace compartido';
const PUERTAS: Puerta[] = ['pasajero', 'conductor', 'enlace compartido'];

describe.each(PUERTAS)('C-MISMO-TOQUE · %s', (puerta) => {
  it('tres intentos con la misma clave son un toque y un juego de avisos; otra clave sí cuenta', async () => {
    const e = await escena();
    const r = [];
    for (let i = 0; i < 3; i++) {
      r.push(await e.tocar(puerta, UNO));
      await e.hace(25);
    }
    expect(new Set(r.map((x) => x.panicoId)).size).toBe(1);
    expect(r.map((x) => x.toques)).toEqual([1, 1, 1]);
    expect(e.salio()).toEqual(TANDA);
    expect(await e.tocar(puerta, DOS)).toEqual({ ...r[0], toques: 2 });
    // El reintento del segundo toque tampoco suma otro.
    expect(await e.tocar(puerta, DOS)).toEqual({ ...r[0], toques: 2 });
    expect(await e.casos()).toHaveLength(1);
    expect((await e.casos())[0]).toMatchObject({ toques: 2 });
  });

  it('los tres a la vez: un caso, un toque y un juego de avisos', async () => {
    const e = await escena();
    const r = await Promise.all([1, 2, 3].map(() => e.tocar(puerta, UNO)));
    expect(new Set(r.map((x) => x.panicoId)).size).toBe(1);
    expect((await e.casos()).map((x) => x.toques)).toEqual([1]);
    expect(e.salio()).toEqual(TANDA);
  });

  it('el primer intento guardó y murió: el reintento avisa, en el mismo caso', async () => {
    const e = await escena();
    const { panicoId } = await e.tocar(puerta, UNO);
    e.salio();
    await e.q("DELETE FROM flex_avisos WHERE clave LIKE 'panico%'");
    await e.hace(25);
    expect(await e.tocar(puerta, UNO)).toMatchObject({ panicoId, toques: 1 });
    expect(e.salio()).toEqual(TANDA);
  });

  it('el reintento que llega después de «Fue sin querer» no pide ayuda; un toque nuevo sí', async () => {
    const e = await escena();
    const { panicoId } = await e.tocar(puerta, UNO);
    await e.contestar(puerta, panicoId, 'bien');
    e.salio();
    await e.hace(25);
    await e.tocar(puerta, UNO);
    expect(e.salio()).toEqual(NADA);
    expect((await e.casos())[0]).toMatchObject({ respuesta: 'bien', toques: 1 });
    await e.tocar(puerta, DOS);
    expect((await e.casos())[0]).toMatchObject({ respuesta: 'ayuda', toques: 2 });
    expect(e.salio().sms).toContain(EQUIPO);
    // Y el reintento de ese segundo toque no la pide dos veces.
    await e.hace(25);
    await e.tocar(puerta, DOS);
    expect(e.salio()).toEqual(NADA);
  });

  it('ese segundo toque se sumó y murió antes de pedir la ayuda: su reintento la pide', async () => {
    const e = await escena();
    const { panicoId } = await e.tocar(puerta, UNO);
    await e.contestar(puerta, panicoId, 'bien');
    await e.hace(25);
    await e.tocar(puerta, DOS);
    e.salio();
    await e.q(
      "UPDATE emergencias_viaje SET respuesta = 'bien', respondida_en = datetime('now', '-25 seconds')",
    );
    await e.q('DELETE FROM flex_avisos WHERE clave = ?', `panico:${panicoId}:ayuda`);
    expect(await e.tocar(puerta, DOS)).toMatchObject({ panicoId, toques: 2 });
    expect((await e.casos())[0]).toMatchObject({ respuesta: 'ayuda' });
    expect(e.salio().sms).toContain(EQUIPO);
  });

  it('el equipo ya lo cerró: el reintento no lo abre ni crea otro; un toque nuevo, sí', async () => {
    const e = await escena();
    const { panicoId } = await e.tocar(puerta, UNO);
    expect((await e.cerrar(panicoId)).estado).toBe(200);
    e.salio();
    expect(await e.tocar(puerta, UNO)).toMatchObject({ panicoId, toques: 1 });
    expect(e.salio()).toEqual(NADA);
    expect((await e.casos()).map((x) => x.atendida_en != null)).toEqual([true]);
    expect((await e.tocar(puerta, DOS)).panicoId).not.toBe(panicoId);
    expect(e.salio()).toEqual(TANDA);
  });

  it.each([
    ['sin clave (las apps de hoy)', undefined],
    ['vacía', ''],
    ['corta', 'abc'],
    ['con signos', 'clave rara; <no> "vale"'],
    ['larguísima', 'x'.repeat(5000)],
  ])('%s: todo como antes, cada envío es un toque', async (_n, clave) => {
    const e = await escena();
    const a = await e.tocar(puerta, clave);
    const b = await e.tocar(puerta, clave);
    expect([a.toques, b.toques]).toEqual([1, 2]);
    expect(b.panicoId).toBe(a.panicoId);
    expect(e.salio()).toEqual(TANDA);
  });

  describe.each([
    ['abierto', async (): Promise<void> => undefined],
    [
      'cerrado por el equipo',
      async (e: Escena, id: string): Promise<void> => void (await e.cerrar(id)),
    ],
    ['con «Fue sin querer»', (e: Escena, id: string) => e.contestar(puerta, id, 'bien')],
  ] as const)('la misma clave más tarde, con el caso %s', (_n, dejar) => {
    it.each(['el que abrió el caso', 'uno que se sumó'])(
      '%s: a los 14 minutos es el mismo toque; a los 16 es otro y avisa',
      async (cual) => {
        const e = await escena();
        const { panicoId } = await e.tocar(puerta, UNO);
        const clave = cual === 'uno que se sumó' ? DOS : UNO;
        if (clave === DOS) await e.tocar(puerta, DOS);
        await dejar(e, panicoId);
        e.salio();
        await e.hace(14 * 60);
        expect((await e.tocar(puerta, clave)).panicoId).toBe(panicoId);
        expect(e.salio()).toEqual(NADA);
        expect(await e.casos()).toHaveLength(1);
        await e.hace(2 * 60);
        const otro = await e.tocar(puerta, clave);
        expect(otro.panicoId).not.toBe(panicoId);
        expect(e.salio()).toEqual(TANDA);
        expect((await e.casos()).filter((x) => x.atendida_en == null).at(-1)?.id).toBe(
          otro.panicoId,
        );
      },
    );
  });

  it('la misma clave a los 16 minutos avisa aunque buscar el toque falle', async () => {
    const e = await escena();
    const { panicoId } = await e.tocar(puerta, UNO);
    await e.cerrar(panicoId);
    e.salio();
    await e.hace(16 * 60);
    Object.assign(e.rota, { sql: 'AS vencido', modo: 'falla' });
    expect((await e.tocar(puerta, UNO)).panicoId).not.toBe(panicoId);
    expect(e.salio()).toEqual(TANDA);
  });

  it.each(['falla', 'se cuelga'])(
    'si buscar el toque %s, la emergencia entra y avisa igual',
    async (modo) => {
      const e = await escena();
      Object.assign(e.rota, { sql: 'AS vencido', modo });
      const a = await e.tocar(puerta, UNO);
      expect(a.toques).toBe(1);
      expect(e.salio()).toEqual(TANDA);
      expect(await e.tocar(puerta, UNO)).toEqual(a);
      expect((await e.tocar(puerta, DOS)).toques).toBe(2);
      expect(await e.casos()).toHaveLength(1);
    },
  );

  it('si la marca del toque no se puede guardar, el toque se suma igual y nada se rechaza', async () => {
    const e = await escena();
    await e.tocar(puerta, UNO);
    await e.q(
      "CREATE TRIGGER sin_marca BEFORE INSERT ON flex_avisos WHEN NEW.clave LIKE 'panico_toque:%' BEGIN SELECT RAISE(ABORT, 'base ocupada'); END",
    );
    expect((await e.tocar(puerta, DOS)).toques).toBe(2);
    expect((await e.casos())[0]).toMatchObject({ toques: 2 });
  });
});

describe('C-MISMO-TOQUE · pasajero sin nada en curso', () => {
  it.each([
    ['la app de hoy', {}, UN_SMS],
    ['la app que ya abrió la llamada', { llamadaAbierta: true }, NADA],
  ] as const)(
    '%s: los reintentos no avisan a todos antes de los 5 minutos; el reloj sí, una vez',
    async (_n, cuerpo, primero) => {
      const e = await escena();
      await e.sinCurso();
      for (let i = 0; i < 3; i++) {
        await e.tocar('pasajero', UNO, cuerpo);
        await e.hace(25);
      }
      expect(e.salio()).toEqual(primero);
      await e.hace(300);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual(TANDA);
    },
  );

  it('un toque nuevo de verdad avisa a todos en ese momento, y su reintento no repite', async () => {
    const e = await escena();
    await e.sinCurso();
    await e.tocar('pasajero', UNO);
    e.salio();
    await e.tocar('pasajero', DOS);
    expect(e.salio()).toEqual(TANDA);
    await e.hace(40);
    await e.tocar('pasajero', DOS);
    expect(e.salio()).toEqual(NADA);
  });

  it('murió antes de anotar que no había nada en curso: el reintento manda su SMS', async () => {
    const e = await escena();
    await e.sinCurso();
    await e.tocar('pasajero', UNO);
    e.salio();
    await e.q('UPDATE emergencias_viaje SET en_curso = NULL');
    await e.hace(25);
    await e.tocar('pasajero', UNO);
    expect(e.salio()).toEqual(UN_SMS);
    expect((await e.casos())[0]).toMatchObject({ en_curso: 0, toques: 1 });
  });
});

describe('C-MISMO-TOQUE · «Necesito ayuda» en «¿Todo bien?»', () => {
  it('el reintento no suma ni repite; si murió antes de avisar, avisa', async () => {
    const e = await escena();
    const { panicoId } = await e.todoBien(UNO);
    expect(e.salio()).toEqual(TANDA);
    await e.hace(25);
    expect(await e.todoBien(UNO)).toMatchObject({ panicoId, toques: 1 });
    expect(e.salio()).toEqual(NADA);
    await e.q("DELETE FROM flex_avisos WHERE clave LIKE 'panico%'");
    await e.todoBien(UNO);
    expect(e.salio()).toEqual(TANDA);
    expect(await e.casos()).toHaveLength(1);
  });
});

describe.each([
  ['conductor sin viaje', 'con algo en curso'],
  ['conductor sin viaje', 'sin nada en curso'],
  ['pasajero', 'sin nada en curso'],
] as const)('C-MISMO-TOQUE · la llave vence · %s, %s', (puerta, curso) => {
  const callado = curso === 'sin nada en curso';
  const empezar = async () => {
    const e = await escena();
    if (callado) await e.sinCurso();
    const { panicoId } = await e.tocar(puerta, UNO);
    expect(e.salio()).toEqual(callado ? UN_SMS : TANDA);
    return { e, panicoId };
  };

  const suelto = puerta === 'conductor sin viaje';
  // Sin nada en curso y con el anterior cerrado es un primer toque: su SMS, y la tanda a los 5 minutos.
  // «Fue sin querer» del pasajero no cierra su caso; el del conductor sin viaje lo cierra el equipo así.
  it.each([
    ['abierto', TANDA],
    ['cerrado por el equipo', callado ? UN_SMS : TANDA],
    ['con «Fue sin querer»', callado && suelto ? UN_SMS : TANDA],
  ])(
    'caso %s: a los 14 minutos es el mismo toque; a los 16 es otro y avisa',
    async (como, sale) => {
      const { e, panicoId } = await empezar();
      if (como === 'cerrado por el equipo') await e.cerrar(panicoId, puerta);
      if (como === 'con «Fue sin querer»') {
        if (suelto) await e.cerrar(panicoId, puerta, 'sin_querer_hablado');
        else await e.contestar(puerta, panicoId, 'bien');
      }
      e.salio();
      await e.hace(14 * 60);
      expect(await e.tocar(puerta, UNO)).toMatchObject({ panicoId, toques: 1 });
      expect(e.salio()).toEqual(NADA);
      expect(await e.casos(puerta)).toHaveLength(1);
      await e.hace(2 * 60);
      const otro = await e.tocar(puerta, UNO);
      expect(otro.panicoId).not.toBe(panicoId);
      expect(e.salio()).toEqual(sale);
      expect((await e.casos(puerta)).at(-1)).toMatchObject({
        id: otro.panicoId,
        atendida_en: null,
      });
      if (sale !== UN_SMS) return;
      await e.hace(5 * 60);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual(TANDA);
    },
  );

  it('a los 16 minutos avisa aunque buscar el toque falle', async () => {
    const { e, panicoId } = await empezar();
    await e.hace(16 * 60);
    Object.assign(e.rota, { sql: 'AS vencido', modo: 'falla' });
    expect((await e.tocar(puerta, UNO)).panicoId).not.toBe(panicoId);
    expect(e.salio()).toEqual(TANDA);
  });
});
