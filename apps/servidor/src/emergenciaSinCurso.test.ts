import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { completarAvisosPanico } from './panicoAvisosCaso';
import { insistirPanicos } from './panicoZona';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-TOQUE-SIN-CURSO-SUBE (27 dic 2026, orden de Gerencia) — todos los países. Un toque sin nada en curso no
 * puede quedar en un solo SMS callado: a los 5 minutos sin que nadie lo tome, lo cierre ni la persona diga
 * «fue sin querer», o si toca otra vez, sale la tanda completa, una por caso. Pasajero y conductor.
 */
const ZONA = 'US-FL-MIAMI';
const EQUIPO = '+13055550111';
const RESPONSABLE = '+584120000000';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
type Quien = 'pasajero' | 'conductor';

afterEach(() => vi.unstubAllGlobals());

async function escena(quien: Quien) {
  const sms: string[] = [];
  let celulares = 0;
  let correos = 0;
  const red = { smsCaido: false };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = String(init?.body ?? '');
    if (String(url).includes('api.twilio.com')) {
      if (red.smsCaido) throw new Error('proveedor caído');
      sms.push(new URLSearchParams(cuerpo).get('To') ?? '');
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
  const m = mundo(env, { host: 'staging.tumbite.com' });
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
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES ('ExponentPushToken[responsable-1]', ?, 'android', 'canal-panico')",
  )
    .bind(responsable.id)
    .run();
  let cond = quien === 'conductor' ? await conductorDeMoto(m, ORIGEN) : null;
  let viaje = '';
  let cliente = { id: '', token: '' };
  if (quien === 'pasajero') {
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
    cliente = await m.cuenta('cliente', 'Pasajero Uno');
    cond = await conductorDeMoto(m, ORIGEN);
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    const pedido = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(pedido.estado, JSON.stringify([cot.datos, pedido.datos])).toBeLessThan(300);
    viaje = pedido.datos.viaje.id as string;
    // El viaje se canceló hace 3 horas: ya no hay nada en curso.
    const r = await m.llamar('POST', `/datos/viajes/${viaje}/cancelar`, {}, cliente.token, {
      'idempotency-key': 'cancelar-de-prueba',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    await m.DB.batch([
      m.DB.prepare("UPDATE viajes SET terminado_en = datetime('now', '-3 hours')"),
      m.DB.prepare("UPDATE operaciones SET actualizado_en = datetime('now', '-3 hours')"),
    ]);
  }
  const tabla = quien === 'pasajero' ? 'emergencias_viaje' : 'incidentes_repartidor';
  const ruta =
    quien === 'pasajero' ? `/datos/viajes/${viaje}/emergencia` : '/datos/repartidor/emergencia';
  const quienToca = quien === 'pasajero' ? cliente : cond!;
  const { token } = quienToca;
  const atender = (id: string, fin: string) =>
    quien === 'pasajero'
      ? `/datos/admin/viajes/emergencias/${id}/${fin}`
      : `/datos/admin/seguridad/conductores/${quienToca.id}/emergencias/${id}/${fin}`;
  /** Lo que salió desde la última vez que se miró. */
  const salio = () => {
    const x = { sms: [...sms].sort(), celulares, correos };
    sms.length = celulares = correos = 0;
    return x;
  };
  salio();
  return {
    m,
    red,
    salio,
    tabla,
    actor: quienToca.id,
    viaje,
    tocar: async (cuerpo: Record<string, unknown> = {}) => {
      const r = await m.llamar(
        'POST',
        ruta,
        { lat: ORIGEN.lat, lng: ORIGEN.lng, ...cuerpo },
        token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
      return String(r.datos.panicoId);
    },
    contestar: (id: string, respuesta: string) =>
      m.llamar('POST', `${ruta}/${id}/respuesta`, { respuesta }, token),
    atender: (id: string, fin: string, cuerpo: unknown = {}) =>
      m.llamar('POST', atender(id, fin), cuerpo, admin.token),
    /** El caso se tocó hace tantos minutos, y los turnos de avisos ya vencieron. */
    hace: (min: number) =>
      m.DB.batch([
        m.DB.prepare(
          `UPDATE ${tabla} SET creado_en = datetime('now', '-${min} minutes', '-1 second')`,
        ),
        m.DB.prepare(
          "UPDATE flex_avisos SET creado_en = datetime('now', '-5 minutes') WHERE clave LIKE '%:completa'",
        ),
      ]),
    reloj: () => completarAvisosPanico({ ...env, DB: m.DB } as unknown as Env, m.DB),
    abiertos: async () => {
      const r = await m.llamar(
        'GET',
        quien === 'pasajero' ? '/datos/admin/viajes?lista=0' : '/datos/admin/seguridad/emergencias',
        undefined,
        admin.token,
      );
      return (r.datos.emergencias as { id: string }[]).map((x) => x.id);
    },
    env: { ...env, DB: m.DB } as unknown as Env,
  };
}

const NADA = { sms: [], celulares: 0, correos: 0 };
const UN_SMS = { sms: [RESPONSABLE], celulares: 0, correos: 0 };
/** Equipo y responsable por SMS, el responsable en su celular y el correo del equipo. */
const TANDA = { sms: [EQUIPO, RESPONSABLE].sort(), celulares: 1, correos: 1 };

describe.each(['pasajero', 'conductor'] as const)(
  'C-TOQUE-SIN-CURSO-SUBE · %s sin nada en curso',
  (quien) => {
    it.each([
      ['la app de hoy', {}, UN_SMS],
      ['la app que ya abrió la llamada', { llamadaAbierta: true }, NADA],
    ] as const)(
      '%s: a los 4 minutos no sale; a los 5 sale la tanda completa, una sola vez, y el caso sigue abierto',
      async (_n, cuerpo, primero) => {
        const e = await escena(quien);
        const id = await e.tocar(cuerpo);
        expect(e.salio()).toEqual(primero);
        await e.hace(4);
        expect(await e.reloj()).toBe(0);
        expect(e.salio()).toEqual(NADA);
        await e.hace(5);
        expect(await e.reloj()).toBe(1);
        expect(e.salio()).toEqual(TANDA);
        for (const min of [5, 6, 8, 12, 30]) {
          await e.hace(min);
          expect(await e.reloj()).toBe(0);
          expect(await insistirPanicos(e.env, e.m.DB)).toBe(0);
        }
        expect(e.salio()).toEqual(NADA);
        expect(await e.abiertos()).toEqual([id]);
      },
    );

    it('si el reloj estuvo parado, sale en la primera vuelta que dé dentro de la hora', async () => {
      const e = await escena(quien);
      await e.tocar();
      e.salio();
      await e.hace(40);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual(TANDA);
    });

    it.each([
      ['tomado', 'tomar', {}],
      ['cerrado', 'atender', { cierre: 'hablado_bien' }],
    ])('%s: no sale', async (_n, fin, cuerpo) => {
      const e = await escena(quien);
      const id = await e.tocar();
      expect((await e.atender(id, fin, cuerpo)).estado).toBe(200);
      e.salio();
      await e.hace(5);
      expect(await e.reloj()).toBe(0);
      expect(e.salio()).toEqual(NADA);
    });

    it('«No contesta» no cuenta como atendido: la tanda sale igual y el caso sigue abierto', async () => {
      const e = await escena(quien);
      const id = await e.tocar();
      expect((await e.atender(id, 'atender', { cierre: 'no_contesta' })).estado).toBe(200);
      e.salio();
      await e.hace(5);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual(TANDA);
      expect(await e.abiertos()).toEqual([id]);
    });

    it('el primer SMS falló: a los 5 minutos sale igual; el que vuelve a fallar se intenta otra vez y los demás no se repiten', async () => {
      const e = await escena(quien);
      e.red.smsCaido = true;
      await e.tocar();
      expect(e.salio()).toEqual(NADA);
      await e.hace(5);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual({ ...TANDA, sms: [] });
      e.red.smsCaido = false;
      await e.hace(6);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual({ ...NADA, sms: TANDA.sms });
      await e.hace(8);
      expect(await e.reloj()).toBe(0);
      expect(e.salio()).toEqual(NADA);
    });

    it('toca otra vez: la tanda completa sale en ese momento, una por caso, y el reloj ya no la repite', async () => {
      const e = await escena(quien);
      const id = await e.tocar();
      expect(e.salio()).toEqual(UN_SMS);
      expect(await e.tocar()).toBe(id);
      expect(e.salio()).toEqual(TANDA);
      expect(await e.tocar()).toBe(id);
      await e.hace(1);
      expect(await e.tocar()).toBe(id);
      const luego = e.salio();
      expect(luego.sms).toEqual([]);
      expect(luego.correos).toBe(0);
      await e.hace(5);
      expect(await e.reloj()).toBe(0);
      expect(e.salio()).toEqual(NADA);
      expect(await e.abiertos()).toEqual([id]);
    });

    it('vuelve a tocar pasados los 5 minutos: nace otro caso y avisa a todos en ese momento', async () => {
      const e = await escena(quien);
      const id = await e.tocar();
      e.salio();
      await e.hace(6);
      const otro = await e.tocar();
      expect(otro).not.toBe(id);
      expect(e.salio()).toEqual(TANDA);
      expect((await e.abiertos()).sort()).toEqual([id, otro].sort());
    });

    it('el anterior ya se cerró: el toque nuevo es un primer toque, con su SMS y su reloj', async () => {
      const e = await escena(quien);
      await e.atender(await e.tocar(), 'atender', { cierre: 'hablado_bien' });
      e.salio();
      await e.tocar();
      expect(e.salio()).toEqual(UN_SMS);
      await e.hace(5);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual(TANDA);
    });

    it('tres toques a la vez sobre el caso mandan UNA tanda', async () => {
      const e = await escena(quien);
      await e.tocar();
      e.salio();
      await Promise.all([e.tocar(), e.tocar(), e.tocar()]);
      const x = e.salio();
      expect(x.sms).toEqual(TANDA.sms);
      expect(x.correos).toBe(1);
    });

    it('la persona pasó su tope de SMS: no salen más SMS, pero el celular y el panel sí', async () => {
      const e = await escena(quien);
      for (let i = 0; i < 4; i++) {
        const id = await e.tocar();
        await e.atender(id, 'atender', { cierre: 'hablado_bien' });
      }
      const id = await e.tocar();
      e.salio();
      await e.hace(5);
      expect(await e.reloj()).toBe(1);
      expect(e.salio()).toEqual({ ...TANDA, sms: [] });
      expect(await e.abiertos()).toEqual([id]);
    });

    it('los de antes de publicar (en_curso vacío) no los toca: ni de hace días, ni de hace 15 minutos', async () => {
      const e = await escena(quien);
      for (const [i, hace] of [
        '-57 days',
        '-9 days',
        '-3 hours',
        '-45 minutes',
        '-15 minutes',
      ].entries())
        await e.m.DB.prepare(
          quien === 'pasajero'
            ? `INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, creado_en) VALUES (?, '${e.viaje}', ?, 'pasajero', datetime('now', ?))`
            : "INSERT INTO incidentes_repartidor (id, repartidor_id, tipo, creado_en) VALUES (?, ?, 'emergencia', datetime('now', ?))",
        )
          .bind(`viejo-${i}`, e.actor, hace)
          .run();
      expect(await e.reloj()).toBe(0);
      expect(await insistirPanicos(e.env, e.m.DB)).toBe(0);
      expect(e.salio()).toEqual(NADA);
      expect(await e.abiertos()).toHaveLength(5);
    });

    it('sin ninguno pendiente, el reloj no escribe', async () => {
      const e = await escena(quien);
      await e.tocar();
      await e.hace(5);
      await e.reloj();
      const cambios = () => e.m.DB.prepare('SELECT total_changes() AS n').first<number>('n');
      const antes = await cambios();
      await e.reloj();
      expect(await cambios()).toBe(antes);
    });
  },
);

describe('C-TOQUE-SIN-CURSO-SUBE · lo que contesta el pasajero', () => {
  it('«Fue sin querer»: no sale nada más y el caso queda a la vista', async () => {
    const e = await escena('pasajero');
    const id = await e.tocar();
    expect((await e.contestar(id, 'bien')).estado).toBe(200);
    e.salio();
    await e.hace(5);
    expect(await e.reloj()).toBe(0);
    expect(e.salio()).toEqual(NADA);
    expect(await e.abiertos()).toEqual([id]);
  });

  it('«Necesito ayuda»: la tanda completa en ese momento, y el reloj no la repite', async () => {
    const e = await escena('pasajero');
    const id = await e.tocar();
    e.salio();
    expect((await e.contestar(id, 'ayuda')).estado).toBe(200);
    expect(e.salio()).toEqual(TANDA);
    await e.hace(5);
    expect(await e.reloj()).toBe(0);
    expect(e.salio()).toEqual(NADA);
  });
});
