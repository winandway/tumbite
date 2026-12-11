import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { abrirCaracas } from '../pruebas/motoVe';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import { acreditarBienvenida } from '../saldoRegalos';
import { usarModeloCamila } from './modelo';
import { preguntaPorRegalo } from './regaloCliente';

/**
 * C-CAMILA-REGALO-CLIENTE (9 dic 2026, orden de Richard por Gerencia)
 * — todos los países, Venezuela primero.
 * - «No recibí mi regalo» de un CLIENTE lo contesta Camila con el estado real de su cuenta y de su
 *   ciudad, en el chat y en los tickets; a un conductor no.
 * - Ciudad cerrada (Guayana): que terminó, con la fecha y la hora REALES; nunca una cifra inventada.
 * - Ciudad abierta (El Vigía): qué le falta, o si calificaba y no le llegó, al equipo sin promesas.
 * - Camila dice lo mismo que hace la entrega: el corte general manda sobre la regla de la ciudad.
 * - El ticket que Camila contesta queda cerrado; si el cliente vuelve a escribir, se reabre.
 */
const CORTE = '2026-12-08 20:17:16';

afterEach(() => usarModeloCamila(null));

async function escenario() {
  const correos: { para: string; texto: string }[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as { to: { address: string }[]; text?: string };
      correos.push({ para: c.to[0]!.address, texto: c.text ?? '' });
      return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
  const m = mundo(
    { YAD_TOKEN: 'tok', ADMIN_CORREOS: 'equipo@windoce.com', GEMINI_API_KEY: undefined },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente0 = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente: cliente0 })).estado).toBe(201);
  await conPermisoIaDelChat(m.DB);
  await m.DB.batch([
    m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(
      'bono_bienvenida_fin_clientes',
      CORTE,
    ),
    m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(
      'bono_bienvenida_gracia_hasta',
      CORTE,
    ),
  ]);
  /** La regla de bienvenida de la ciudad, como la deja el panel (con su hora de cambio). */
  const regla = (encendida: boolean, actualizadoEn: string, presupuesto = 62_500) =>
    m.DB.prepare(
      `INSERT OR REPLACE INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida, presupuesto, tope_diario, actualizado_en)
       VALUES ('regla-bienvenida', 'bienvenida', ?, 500, 'USD', 30, ?, ?, ?, ?)`,
    )
      .bind(CCS.id, encendida ? 1 : 0, presupuesto, presupuesto, actualizadoEn)
      .run();
  let n = 0;
  const cliente = async (
    nombre: string,
    o: { creado?: string; verificado?: string | null; rol?: 'cliente' | 'repartidor' } = {},
  ) => {
    const r = await m.cuenta(o.rol ?? 'cliente', nombre);
    const tel = `+5841411${String(++n).padStart(5, '0')}`;
    await m.DB.prepare(
      'UPDATE usuarios SET es_prueba = 0, zona_id = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = ?, creado_en = ? WHERE id = ?',
    )
      .bind(
        CCS.id,
        tel,
        tel.replace('+', ''),
        o.verificado === undefined ? '2026-12-09 21:00:00' : o.verificado,
        o.creado ?? '2026-12-09 15:33:29',
        r.id,
      )
      .run();
    return { ...r, tel };
  };
  const decir = async (token: string, texto: string, idioma: 'es' | 'en' = 'es') => {
    const r = await m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, token, {
      'x-idioma': idioma,
      'cf-ipcountry': 'VE',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.respuesta as string;
  };
  const casos = async () =>
    (
      await m.DB.prepare("SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'regalo'").first<{
        n: number;
      }>()
    )?.n;
  /** Sin corte general (lo vacía el dueño por su ruta para una campaña: C-CORTE-BONO-RUTA). */
  const sinCorte = () =>
    m.DB.prepare(
      "UPDATE config SET valor = '' WHERE clave IN ('bono_bienvenida_fin_clientes', 'bono_bienvenida_gracia_hasta')",
    ).run();
  return { m, admin, regla, sinCorte, cliente, decir, casos, correos };
}

describe('C-CAMILA-REGALO-CLIENTE: Camila y «no recibí mi regalo»', () => {
  it('reconoce la pregunta en los dos idiomas y no confunde otras', () => {
    for (const t of [
      'Buenas tardes, me registre y no recibí mi tarjeta de regalo. Gracias.',
      'no me llegó el regalo de 5 dólares',
      '¿Dónde está mi bono de bienvenida?',
      'y mis 5 dolares??',
      'no me aparece el regalo',
      "I signed up and didn't get my welcome gift",
      'where is my $5 bonus',
    ])
      expect(preguntaPorRegalo(t), t).toBe(true);
    for (const t of [
      '¿cómo pido una moto?',
      'compré una tarjeta de regalo y no me llegó',
      'no me aceptó el código de regalo',
      'no me llega el código',
      'quiero un cupón de descuento',
    ])
      expect(preguntaPorRegalo(t), t).toBe(false);
  });

  it('Guayana cerrado: dice que terminó con la fecha y la hora reales del corte, con su nombre, sin cifras inventadas ni caso', async () => {
    const e = await escenario();
    await e.regla(false, '2026-12-09 19:50:59', 1_000_000);
    const c = await e.cliente('Ana Pérez');
    const r = await e.decir(c.token, 'me registré y no recibí mi regalo de 5 dólares');
    expect(r).toContain('Hola, Ana.');
    expect(r).toContain('terminó el 8 de diciembre de 2026 a las 16:17');
    expect(r).toContain('$5');
    expect(r).toMatch(/próximas ofertas/);
    expect(r).not.toMatch(/1[.,]?000|2[.,]?000|primeras/);
    expect(r).not.toMatch(/asistente virtual|inteligencia artificial|\bIA\b|\bbot\b/i);
    expect(await e.casos()).toBe(0);
  });

  it('en inglés, la misma respuesta en inglés', async () => {
    const e = await escenario();
    await e.regla(false, '2026-12-09 19:50:59', 1_000_000);
    const c = await e.cliente('Ana Pérez');
    const r = await e.decir(c.token, "I signed up and didn't get my welcome gift", 'en');
    expect(r).toContain('Hi Ana.');
    expect(r).toContain('ended on December 8, 2026 at 4:17');
    expect(r).toMatch(/upcoming offers/);
  });

  it('El Vigía abierto y califica pero no le llegó: el caso va al equipo y al cliente no se le promete nada', async () => {
    const e = await escenario();
    await e.sinCorte();
    await e.regla(true, '2026-12-09 20:34:35');
    const c = await e.cliente('Luis Rojas');
    const r = await e.decir(c.token, 'no me llegó mi regalo');
    expect(r).toContain('le pasé tu caso a nuestro equipo');
    expect(r).not.toMatch(/te llega|te lo damos|te lo vamos a dar|recibirás/);
    expect(await e.casos()).toBe(1);
    const caso = await e.m.DB.prepare(
      "SELECT resumen FROM camila_casos WHERE motivo = 'regalo'",
    ).first<{ resumen: string }>();
    expect(caso?.resumen).toMatch(/calificaba y no le llegó/);
  });

  it('El Vigía abierto y no califica todavía: le falta confirmar el celular, y se lo dice', async () => {
    const e = await escenario();
    await e.sinCorte();
    await e.regla(true, '2026-12-09 20:34:35');
    const c = await e.cliente('Luis Rojas', { verificado: null });
    const r = await e.decir(c.token, 'no me llegó mi regalo');
    expect(r).toContain('te llega apenas confirmes tu celular');
    expect(await e.casos()).toBe(0);
  });

  it('El Vigía abierto y no califica: ese número ya lo recibió con otra cuenta', async () => {
    const e = await escenario();
    await e.sinCorte();
    await e.regla(true, '2026-12-09 20:34:35');
    const primero = await e.cliente('Primera Cuenta');
    expect(
      await acreditarBienvenida(undefined, e.m.DB, {
        clienteId: primero.id,
        zonaId: CCS.id,
        aparato: 'aparato-1',
      }),
    ).toBe('acreditada');
    const segundo = await e.cliente('Segunda Cuenta');
    await e.m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(primero.tel, primero.tel.replace('+', ''), segundo.id)
      .run();
    const r = await e.decir(segundo.token, 'no me llegó mi regalo');
    expect(r).toContain('ya lo recibió con otra cuenta');
    expect(await e.casos()).toBe(0);
    // Y quien sí lo recibió lo ve con su fecha.
    expect(await e.decir(primero.token, 'no me llegó mi regalo')).toContain(
      'Ya recibiste tu regalo de bienvenida',
    );
  });

  it('a un conductor no le contesta esto: sigue su camino de siempre', async () => {
    const e = await escenario();
    await e.regla(false, '2026-12-09 19:50:59');
    const d = await e.cliente('Pedro Conductor', { rol: 'repartidor' });
    const r = await e.decir(d.token, 'no me llegó mi regalo de 5 dólares');
    expect(r).not.toMatch(/terminó el|próximas ofertas|regalo de bienvenida/);
    expect(await e.casos()).toBe(0);
  });
});

describe('C-CAMILA-REGALO-CLIENTE en los tickets', () => {
  const queja = (e: Awaited<ReturnType<typeof escenario>>, token: string, texto: string) =>
    e.m.llamar('POST', '/datos/quejas', { tipo: 'soporte', texto }, token, { 'x-idioma': 'es' });

  it('Guayana cerrado: Camila contesta el ticket, queda cerrado con su nota, y si el cliente vuelve a escribir se reabre', async () => {
    const e = await escenario();
    await e.regla(false, '2026-12-09 19:50:59', 1_000_000);
    const c = await e.cliente('Ana Pérez');
    const r = await queja(
      e,
      c.token,
      'Buenas tardes, me registre y no recibí mi tarjeta de regalo. Gracias.',
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const t = await e.m.DB.prepare(
      'SELECT id, codigo, estado, datos_json FROM tickets WHERE usuario_id = ?',
    )
      .bind(c.id)
      .first<{ id: string; codigo: string; estado: string; datos_json: string }>();
    expect(t?.estado).toBe('cerrado');
    expect(JSON.parse(t!.datos_json).camila.nota).toMatch(/Respondió Camila/);
    const msjs = await e.m.DB.prepare(
      "SELECT texto FROM ticket_mensajes WHERE ticket_id = ? AND autor = 'equipo'",
    )
      .bind(t!.id)
      .all<{ texto: string }>();
    expect(msjs.results[0]?.texto).toContain('terminó el 8 de diciembre de 2026 a las 16:17');
    expect(msjs.results[0]?.texto).toContain('Camila, del equipo de soporte');
    expect(e.correos.some((x) => x.texto.includes('terminó el 8 de diciembre'))).toBe(true);
    // El equipo lo ve en el panel con la nota.
    const panel = await e.m.llamar(
      'GET',
      `/datos/admin/tickets/${t!.id}`,
      undefined,
      e.admin.token,
    );
    expect(JSON.stringify(panel.datos)).toContain('Respondió Camila');
    // El cliente vuelve a escribir: se reabre.
    await e.m.llamar('POST', `/datos/tickets/${t!.codigo}/mensajes`, {
      texto: 'pero yo me registré antes',
    });
    const despues = await e.m.DB.prepare('SELECT estado FROM tickets WHERE id = ?')
      .bind(t!.id)
      .first<{ estado: string }>();
    expect(despues?.estado).toBe('abierto');
  });

  it('calificaba y no le llegó: el ticket queda abierto para el equipo con la explicación', async () => {
    const e = await escenario();
    await e.sinCorte();
    await e.regla(true, '2026-12-09 20:34:35');
    const c = await e.cliente('Luis Rojas');
    expect((await queja(e, c.token, 'no me llegó mi regalo de 5 dólares')).estado).toBe(201);
    const t = await e.m.DB.prepare('SELECT estado, datos_json FROM tickets WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ estado: string; datos_json: string }>();
    expect(t?.estado).toBe('abierto');
    expect(JSON.parse(t!.datos_json).camila.nota).toMatch(/calificaba y no le llegó/);
  });

  it('a un conductor Camila no le contesta el ticket', async () => {
    const e = await escenario();
    await e.regla(false, '2026-12-09 19:50:59');
    const d = await e.cliente('Pedro Conductor', { rol: 'repartidor' });
    expect((await queja(e, d.token, 'no me llegó mi regalo de 5 dólares')).estado).toBe(201);
    const t = await e.m.DB.prepare(
      "SELECT t.estado, (SELECT COUNT(*) FROM ticket_mensajes m WHERE m.ticket_id = t.id AND m.autor = 'equipo') AS n FROM tickets t WHERE t.usuario_id = ?",
    )
      .bind(d.id)
      .first<{ estado: string; n: number }>();
    expect(t).toMatchObject({ estado: 'abierto', n: 0 });
  });
});

describe('C-CAMILA-REGALO-CLIENTE: Camila dice lo mismo que hace la entrega', () => {
  it('con la regla de la ciudad encendida pero el corte general puesto, la entrega no lo da y Camila dice que terminó', async () => {
    const e = await escenario();
    await e.regla(true, '2026-12-09 20:34:35');
    const c = await e.cliente('Cuenta Nueva');
    expect(
      await acreditarBienvenida(undefined, e.m.DB, {
        clienteId: c.id,
        zonaId: CCS.id,
        aparato: 'a-1',
      }),
    ).toBe('bono_terminado');
    expect(await e.decir(c.token, 'no me llegó mi regalo')).toContain(
      'terminó el 8 de diciembre de 2026 a las 16:17',
    );
    expect(await e.casos()).toBe(0);
    // Sin el corte (el dueño lo vació para la campaña), la entrega sí lo da y Camila lo ve dado.
    await e.sinCorte();
    expect(
      await acreditarBienvenida(undefined, e.m.DB, {
        clienteId: c.id,
        zonaId: CCS.id,
        aparato: 'a-1',
      }),
    ).toBe('acreditada');
    expect(await e.decir(c.token, 'no me llegó mi regalo')).toContain(
      'Ya recibiste tu regalo de bienvenida',
    );
  });
});
