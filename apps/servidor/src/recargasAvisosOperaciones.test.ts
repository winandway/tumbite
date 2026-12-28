import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from './correo';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';
import { usarTransporteAvisos } from './notificaciones';
import { pedirRecarga, vigilarRecargas } from './recargasPagoMovil';

/**
 * C-RECARGA-AVISO-OPERACIONES (28 dic 2026, orden de Richard) — Venezuela (todo país con pago móvil).
 * Quien atiende las recargas sin confirmar son los Gerentes de Operaciones: les llega la solicitud
 * nueva, el recordatorio de los 30 minutos y el de la hora (celular, campana y correo confirmado), y
 * UNO más a las 7 a. m. del día siguiente si sigue pendiente. Nunca dos iguales.
 */
const TASA = 400;
let red = 0;

type Correo = { to: { address: string }[]; subject: string; text: string };
let correos: Correo[] = [];
let fallaCorreo = false;

afterEach(() => {
  usarTransporteCorreo(null);
  correos = [];
  fallaCorreo = false;
});

async function listo() {
  usarTransporteCorreo(async (_url, init) => {
    if (fallaCorreo) throw new Error('correo caído');
    correos.push(JSON.parse(String(init.body)) as Correo);
    return new Response(JSON.stringify({ ok: true, id: `c-${correos.length}` }), { status: 200 });
  });
  const m = await mundo();
  await m.DB.prepare(
    `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ${TASA})`,
  ).run();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  expect((await m.fondo(a.id, 20_000, 'ZELLE-0009')).estado).toBe(200);
  await m.DB.prepare(
    "INSERT INTO gerente_contacto (usuario_id, pm_banco, pm_telefono, pm_documento) VALUES (?, '0102', '04140000000', 'V-00000000')",
  )
    .bind(a.usuarioId)
    .run();

  let n = 0;
  /** Un Gerente de Operaciones con su cuenta (salvo `sinCuenta`), enlazada por su celular. */
  const operaciones = async (
    o: {
      nombre?: string;
      estado?: 'activo' | 'pausado' | 'quitado';
      idioma?: 'es' | 'en';
      sinCuenta?: boolean;
      sinConfirmar?: boolean;
      agenteId?: string;
    } = {},
  ) => {
    n++;
    const telefono = `+58416000000${n}`;
    const correo = `operaciones${n}@ejemplo.com`;
    await m.DB.prepare(
      'INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, estado, idioma) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(
        `op-${n}`,
        o.agenteId ?? a.id,
        o.nombre ?? `Operaciones ${n}`,
        telefono,
        o.estado ?? 'activo',
        o.idioma ?? 'es',
      )
      .run();
    if (o.sinCuenta) return { id: '', correo };
    const cuenta = await m.e.m.cuenta('cliente', o.nombre ?? 'Persona De Ejemplo');
    await m.DB.prepare(
      `UPDATE usuarios SET telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now'),
         correo = ?, correo_confirmado_en = ?, idioma = ? WHERE id = ?`,
    )
      .bind(
        telefono,
        telefono.slice(1),
        correo,
        o.sinConfirmar ? null : '2026-12-01 00:00:00',
        o.idioma ?? 'es',
        cuenta.id,
      )
      .run();
    return { id: cuenta.id, correo };
  };

  const c = await m.conductor('Conductor De Ejemplo');
  const token = (c as { token: string }).token;
  const yaPague = async (referencia = 'REF00012345') => {
    const res = await m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'image/webp',
        'cf-connecting-ip': `10.41.0.${++red}`,
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    const { captura } = (await res.json()) as { captura: string };
    const r = await m.e.m.llamar(
      'POST',
      '/datos/repartidor/recargas-pago-movil',
      {
        monto: 500,
        pagadoEn: 'VES',
        tasaVista: TASA,
        referencia,
        bancoOrigen: '0105',
        captura,
      },
      token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.recarga.id as string;
  };

  const env = { DB: m.DB, YAD_TOKEN: 'prueba', SITIO_URL: 'https://divoox.com' } as never;
  const vigilar = (ahora: string) => vigilarRecargas(env, m.DB, new Date(ahora));
  /** Los avisos de la campana de esa cuenta que hablan de recargas. */
  const campana = async (usuarioId: string) =>
    (
      await m.DB.prepare(
        `SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en, datos_json FROM avisos_enviados
          WHERE usuario_id = ? AND datos_json LIKE '%recarga_pago_movil%' ORDER BY id`,
      )
        .bind(usuarioId)
        .all<{
          titulo_es: string;
          cuerpo_es: string;
          titulo_en: string;
          cuerpo_en: string;
          datos_json: string;
        }>()
    ).results;
  /** Fija cuándo se pidió (UTC) y borra las marcas del reloj. */
  const pedidaEn = (id: string, utc: string) =>
    m.DB.prepare('UPDATE recargas_pago_movil SET creado_en = ? WHERE id = ?').bind(utc, id).run();
  /** El reloj marca con la hora real de la base; aquí se pone la del día que se está probando. */
  const marcadaEn = (id: string, utc: string) =>
    m.DB.prepare(
      `UPDATE recargas_pago_movil SET recordada_en = CASE WHEN recordada_en IS NULL THEN NULL ELSE ?1 END,
         escalada_en = CASE WHEN escalada_en IS NULL THEN NULL ELSE ?1 END WHERE id = ?2`,
    )
      .bind(utc, id)
      .run();
  return { m, a, c, env, operaciones, yaPague, vigilar, campana, pedidaEn, marcadaEn };
}

/** Copia una recarga (mismos datos) con otro id, referencia, conductor y agente. */
async function copiar(
  DB: D1Database,
  de: string,
  o: { id: string; referencia: string; conductorId?: string; agenteId?: string },
) {
  await DB.prepare(
    `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, tasa, tasa_fecha, bs, referencia, banco_origen, captura)
     SELECT ?, COALESCE(?, conductor_id), zona_id, COALESCE(?, agente_id), monto, pagado_en, tasa, tasa_fecha, bs, ?, banco_origen, captura
       FROM recargas_pago_movil WHERE id = ?`,
  )
    .bind(o.id, o.conductorId ?? null, o.agenteId ?? null, o.referencia, de)
    .run();
}

/** Hace `min` minutos, como lo guarda la base. */
const hace = (min: number) =>
  new Date(Date.now() - min * 60_000).toISOString().slice(0, 19).replace('T', ' ');
/**
 * El día de HOY en Venezuela, a esa hora UTC (15:00 UTC = 11:00 allá: en horario). Se toma el día de
 * la ciudad para que las marcas que pone la base con la hora real nunca cuenten como «de ayer».
 */
const hoyA = (h: number) => {
  const d = new Date(Date.now() - 4 * 3600_000);
  d.setUTCHours(h, 0, 0, 0);
  return d.toISOString();
};

describe('C-RECARGA-AVISO-OPERACIONES: los Gerentes de Operaciones se enteran', () => {
  it('la solicitud nueva les llega al celular y a la campana; a los pausados o de otro agente, no', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const dos = await p.operaciones();
    const pausado = await p.operaciones({ estado: 'pausado' });
    const quitado = await p.operaciones({ estado: 'quitado' });
    const ajeno = await p.operaciones({ agenteId: 'otro-agente' });
    await p.operaciones({ sinCuenta: true });
    await p.yaPague();
    for (const o of [uno, dos]) {
      const avisos = await p.campana(o.id);
      expect(avisos).toHaveLength(1);
      expect(avisos[0]?.titulo_es).toBe('Recarga por confirmar');
      for (const dato of ['Conductor De Ejemplo', 'El Vigía', 'REF00012345', 'Bs'])
        expect(avisos[0]?.cuerpo_es).toContain(dato);
      expect(avisos[0]?.cuerpo_en).toContain('REF00012345');
      expect(JSON.parse(avisos[0]!.datos_json).ruta).toBe('/es/gerente?vista=recargas');
    }
    for (const o of [pausado, quitado, ajeno]) expect(await p.campana(o.id)).toHaveLength(0);
    expect(await p.campana(p.a.usuarioId)).toHaveLength(1);
    // La solicitud nueva no manda correo.
    expect(correos.filter((x) => x.subject.includes('echarg'))).toHaveLength(0);
  });

  it('a los 30 minutos y a la hora: campana y correo confirmado, con los datos, una sola vez', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const sinConfirmar = await p.operaciones({ sinConfirmar: true });
    const ingles = await p.operaciones({ idioma: 'en' });
    const id = await p.yaPague();
    correos = [];
    await p.pedidaEn(id, hace(31));
    await p.vigilar(hoyA(15));
    await p.vigilar(hoyA(15));
    expect(await p.campana(uno.id)).toHaveLength(2);
    expect(await p.campana(sinConfirmar.id)).toHaveLength(2);
    const para = () => correos.map((x) => x.to[0]?.address).sort();
    expect(para()).toEqual([uno.correo, ingles.correo].sort());
    const es = correos.find((x) => x.to[0]?.address === uno.correo)!;
    for (const dato of [
      'Conductor De Ejemplo',
      'El Vigía',
      'REF00012345',
      '31 minutos',
      'https://divoox.com/es/gerente?vista=recargas',
    ])
      expect(es.text).toContain(dato);
    expect(es.text).toMatch(/Enviada: [^.]*\d{1,2}:\d{2}/);
    const en = correos.find((x) => x.to[0]?.address === ingles.correo)!;
    expect(en.text).toContain('31 minutes');
    expect(en.text).toContain('https://divoox.com/manager?vista=recargas');
    expect(`${es.subject} ${es.text} ${en.text}`).not.toMatch(/\bIA\b|\bAI\b|asistente|assistant/i);

    correos = [];
    await p.pedidaEn(id, hace(61));
    await p.vigilar(hoyA(15));
    await p.vigilar(hoyA(15));
    expect(para()).toEqual([uno.correo, ingles.correo].sort());
    const avisos = await p.campana(uno.id);
    expect(avisos.map((x) => x.titulo_es)).toEqual([
      'Recarga por confirmar',
      'Tienes una recarga esperando',
      'Recarga sin confirmar',
    ]);
    expect(avisos[2]?.cuerpo_es).toContain('1 h');
  });

  it('la que se pidió de noche sube directo a la hora: un solo aviso a operaciones', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague();
    correos = [];
    await p.pedidaEn(id, hace(600));
    await p.vigilar(hoyA(15));
    expect(await p.campana(uno.id)).toHaveLength(2);
    expect(correos).toHaveLength(1);
  });

  it('si sigue pendiente, UN recordatorio más al abrir el día siguiente, juntas en un solo aviso', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const una = await p.yaPague('REF-UNA-1');
    const otra = await p.yaPague('REF-OTRA-2');
    // Ayer a las 15:00 UTC se pidieron y se avisaron; hoy es el día siguiente.
    const ayer = (h: number) => {
      const d = new Date(Date.parse(hoyA(h)) - 86_400_000);
      return d.toISOString().slice(0, 19).replace('T', ' ');
    };
    for (const id of [una, otra]) {
      await p.pedidaEn(id, ayer(14));
      await p.m.DB.prepare(
        'UPDATE recargas_pago_movil SET recordada_en = ?1, escalada_en = ?1 WHERE id = ?2',
      )
        .bind(ayer(15), id)
        .run();
    }
    const antes = (await p.campana(uno.id)).length;
    const delGerente = (await p.campana(p.a.usuarioId)).length;
    correos = [];
    // 10:59 UTC = 6:59 a. m. en Venezuela: todavía no.
    await p.vigilar(hoyA(11).replace('T11:00', 'T10:59'));
    expect(correos).toHaveLength(0);
    await p.vigilar(hoyA(11));
    await p.vigilar(hoyA(12));
    await p.vigilar(new Date(Date.parse(hoyA(11)) + 86_400_000).toISOString());
    const avisos = await p.campana(uno.id);
    expect(avisos).toHaveLength(antes + 1);
    for (const dato of ['REF-UNA-1'.replace(/-/g, ''), 'REFOTRA2'])
      expect(avisos.at(-1)?.cuerpo_es).toContain(dato);
    expect(await p.campana(p.a.usuarioId)).toHaveLength(delGerente + 1);
    expect(correos).toHaveLength(1);
    expect(correos[0]?.to[0]?.address).toBe(uno.correo);
  });

  it('la recordada hoy no recibe el del día siguiente, y la ya confirmada tampoco', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague();
    await p.pedidaEn(id, hace(31));
    await p.vigilar(hoyA(15));
    await p.marcadaEn(id, hoyA(15).slice(0, 19).replace('T', ' '));
    const antes = (await p.campana(uno.id)).length;
    expect(antes).toBe(2);
    await p.vigilar(hoyA(16));
    expect(await p.campana(uno.id)).toHaveLength(antes);
    await p.m.DB.prepare("UPDATE recargas_pago_movil SET estado = 'aprobada' WHERE id = ?")
      .bind(id)
      .run();
    await p.vigilar(new Date(Date.parse(hoyA(15)) + 86_400_000).toISOString());
    expect(await p.campana(uno.id)).toHaveLength(antes);
  });

  it('la recordada anoche y sin subir: al abrir recibe UNO (el de la hora), no dos', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague();
    const anoche = new Date(Date.parse(hoyA(2))).toISOString().slice(0, 19).replace('T', ' ');
    await p.pedidaEn(id, anoche);
    await p.m.DB.prepare('UPDATE recargas_pago_movil SET recordada_en = ? WHERE id = ?')
      .bind(anoche, id)
      .run();
    await p.vigilar(hoyA(11));
    await p.vigilar(hoyA(11));
    expect((await p.campana(uno.id)).map((x) => x.titulo_es)).toEqual([
      'Recarga por confirmar',
      'Recarga sin confirmar',
    ]);
  });

  it('si el correo falla, los demás avisos salen y el reloj termina; no se repiten', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const dos = await p.operaciones();
    const id = await p.yaPague();
    await p.pedidaEn(id, hace(31));
    fallaCorreo = true;
    expect(await p.vigilar(hoyA(15))).toMatchObject({ recordadas: 1 });
    expect(await p.campana(uno.id)).toHaveLength(2);
    expect(await p.campana(dos.id)).toHaveLength(2);
    fallaCorreo = false;
    correos = [];
    await p.vigilar(hoyA(15));
    expect(correos).toHaveLength(0);
  });

  it('un Gerente sin cuenta de panel no deja sin aviso a su equipo de operaciones', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague();
    await p.m.DB.prepare('UPDATE agentes SET usuario_id = NULL WHERE id = ?').bind(p.a.id).run();
    await p.pedidaEn(id, hace(31));
    await p.vigilar(hoyA(15));
    expect(await p.campana(uno.id)).toHaveLength(2);
  });

  it('con muchas recargas y nombres largos, el resumen cabe en la campana y dice cuántas faltan', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague('REFLARGA0');
    await p.m.DB.prepare('UPDATE usuarios SET nombre = ? WHERE id = ?')
      .bind('Maximiliano Alejandro De La Santisima Trinidad Ejemplo Ejemplar', p.c.id)
      .run();
    const ids = [id];
    for (let k = 1; k < 8; k++) {
      await copiar(p.m.DB, id, { id: `rpm-copia-${k}`, referencia: `REFLARGA${k}` });
      ids.push(`rpm-copia-${k}`);
    }
    const ayer = (h: number) =>
      new Date(Date.parse(hoyA(h)) - 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
    for (const x of ids) {
      await p.pedidaEn(x, ayer(14));
      await p.m.DB.prepare(
        'UPDATE recargas_pago_movil SET recordada_en = ?1, escalada_en = ?1 WHERE id = ?2',
      )
        .bind(ayer(15), x)
        .run();
    }
    correos = [];
    await p.vigilar(hoyA(11));
    const aviso = (await p.campana(uno.id)).at(-1)!;
    expect(aviso.titulo_es).toBe('8 recargas siguen esperando');
    for (const [cuerpo, final] of [
      [aviso.cuerpo_es, /\nY (\d+) más\.$/],
      [aviso.cuerpo_en, /\nAnd (\d+) more\.$/],
    ] as const) {
      expect(cuerpo.length).toBeLessThanOrEqual(500);
      expect(cuerpo).toMatch(final);
      const faltan = Number(final.exec(cuerpo)![1]);
      expect(cuerpo.split('\n').length - 1 + faltan).toBe(8);
    }
    // El correo sí lleva la lista completa.
    for (let k = 0; k < 8; k++) expect(correos[0]?.text).toContain(`REFLARGA${k}`);
  });

  it('el equipo de un agente suspendido no recibe', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const id = await p.yaPague();
    await p.m.DB.prepare("UPDATE agentes SET estado = 'suspendido' WHERE id = ?")
      .bind(p.a.id)
      .run();
    correos = [];
    await p.pedidaEn(id, hace(31));
    await p.vigilar(hoyA(15));
    expect(await p.campana(uno.id)).toHaveLength(1);
    expect(correos).toHaveLength(0);
  });

  it('«Ya pagué» responde sin esperar el aviso a operaciones (va a ESPERAR_DESPUES)', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    await p.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma) VALUES ('ExponentPushToken[lento]', ?, 'android')",
    )
      .bind(uno.id)
      .run();
    let soltar = () => {};
    const lento = new Promise<void>((r) => (soltar = r));
    usarTransporteAvisos(async () => {
      await lento;
      return new Response(JSON.stringify({ data: [{ status: 'ok' }] }), { status: 200 });
    });
    const pendientes: Promise<unknown>[] = [];
    const respuesta = pedirRecarga(
      { DB: p.m.DB, ESPERAR_DESPUES: (x: Promise<unknown>) => pendientes.push(x) } as never,
      p.m.DB,
      p.c.id,
      {
        monto: 500,
        pagadoEn: 'VES',
        referencia: 'REFLENTA1',
        bancoOrigen: '0105',
        captura: `recarga-pm/${p.c.id}/foto.webp`,
      },
    );
    const llego = await Promise.race([
      respuesta.then(() => 'respondió'),
      new Promise((r) => setTimeout(() => r('colgada'), 2000)),
    ]);
    soltar();
    await respuesta;
    await Promise.all(pendientes);
    usarTransporteAvisos(null);
    expect(llego).toBe('respondió');
    expect(pendientes.length).toBeGreaterThan(0);
    expect(await p.campana(uno.id)).toHaveLength(1);
  });

  it('si la vuelta se corta en un agente, los anteriores ya recibieron su recordatorio', async () => {
    const p = await listo();
    const uno = await p.operaciones();
    const otro = await p.m.agenteLegado('Otro Responsable De Ejemplo');
    const id = await p.yaPague('REFPRIMERA');
    await copiar(p.m.DB, id, { id: 'rpm-del-otro', referencia: 'REFSEGUNDA', agenteId: otro.id });
    const ayer = (h: number) =>
      new Date(Date.parse(hoyA(h)) - 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
    for (const [x, cuando] of [
      [id, ayer(14)],
      ['rpm-del-otro', ayer(16)],
    ] as const) {
      await p.pedidaEn(x, cuando);
      await p.m.DB.prepare(
        'UPDATE recargas_pago_movil SET recordada_en = ?1, escalada_en = ?1 WHERE id = ?2',
      )
        .bind(cuando, x)
        .run();
    }
    const antes = (await p.campana(uno.id)).length;
    // La marca del segundo agente revienta: la vuelta se corta ahí.
    const preparar = p.m.DB.prepare.bind(p.m.DB);
    p.m.DB.prepare = (sql: string) => {
      const s = preparar(sql);
      if (!/INSERT OR IGNORE INTO recargas_pm_avisos/.test(sql)) return s;
      const atar = s.bind.bind(s);
      s.bind = (...v: unknown[]) => {
        if (v[0] === otro.id) throw new Error('corte');
        return atar(...v);
      };
      return s;
    };
    await p.vigilar(hoyA(11));
    p.m.DB.prepare = preparar;
    expect(await p.campana(uno.id)).toHaveLength(antes + 1);
  });

  it('con el celular sin verificar o bloqueado no recibe', async () => {
    const p = await listo();
    const sinVerificar = await p.operaciones();
    const bloqueado = await p.operaciones();
    await p.m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?')
      .bind(sinVerificar.id)
      .run();
    await p.m.DB.prepare(
      "UPDATE gerentes_operaciones SET bloqueado_en = datetime('now') WHERE telefono = (SELECT telefono FROM usuarios WHERE id = ?)",
    )
      .bind(bloqueado.id)
      .run();
    const id = await p.yaPague();
    await p.pedidaEn(id, hace(31));
    correos = [];
    await p.vigilar(hoyA(15));
    for (const o of [sinVerificar, bloqueado]) expect(await p.campana(o.id)).toHaveLength(0);
    expect(correos).toHaveLength(0);
  });
});
