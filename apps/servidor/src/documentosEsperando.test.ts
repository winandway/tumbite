import { describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRobotIdentidad } from './robotIdentidad';
import type { Env } from './env';
import {
  recordarLoPedido,
  textoLoPedido,
  avisarDocumentosEsperando,
  documentosEsperando,
  textoEquipo,
  textoSeguimos,
} from './documentosEsperando';

/**
 * C-DOCUMENTOS-ESPERANDO (24 dic 2026, Richard) — todos los países. Un documento de vehículo que
 * lleva más de dos días esperando la decisión del equipo avisa: al equipo, una vez al día mientras
 * siga esperando, y al conductor, una sola vez por documento. Todos los datos de aquí son inventados.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  // La primera cuenta deja la base de pruebas con todas sus columnas, como la de producción.
  await m.cuenta('admin', 'Equipo Divoox');
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  let n = 0;
  /** Un conductor con un documento de su vehículo subido hace `horas`. */
  const documento = async (nombre: string, tipo: string, horas: number, estado = 'pendiente') => {
    n++;
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES (?, ?, 'moto', ?, 'en_revision')",
      ).bind(`veh-${n}`, c.id, `AB${n}C23D`),
      m.DB.prepare(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
         VALUES (?, ?, ?, 'x', ?, datetime('now', ?))`,
      ).bind(`vd-${n}`, `veh-${n}`, tipo, estado, `-${horas} hours`),
    ]);
    return { conductor: c.id, doc: `vd-${n}` };
  };
  /**
   * Muchos conductores de golpe: copias de uno ya registrado (el registro tiene su propio freno de
   * ráfagas, que no es lo que se prueba aquí). Cada copia lleva su documento subido hace `horas`.
   */
  const muchos = async (cuantos: number, tipo: string, horas: number) => {
    const base = await m.cuenta('repartidor', 'Conductor Molde');
    const { results: cols } = await m.DB.prepare(
      "SELECT name FROM pragma_table_info('usuarios')",
    ).all<{
      name: string;
    }>();
    const resto = cols.map((c) => c.name).filter((c) => c !== 'id' && c !== 'correo');
    const ids: string[] = [];
    for (let k = 0; k < cuantos; k++) {
      n++;
      const id = `copia-${n}`;
      ids.push(id);
      await m.DB.batch([
        m.DB.prepare(
          `INSERT INTO usuarios (id, correo, ${resto.join(', ')})
           SELECT ?, ?, ${resto.join(', ')} FROM usuarios WHERE id = ?`,
        ).bind(id, `${id}@ejemplo.com`, base.id),
        m.DB.prepare(
          "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES (?, ?, 'moto', ?, 'en_revision')",
        ).bind(`veh-${n}`, id, `AB${n}C23D`),
        m.DB.prepare(
          `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
           VALUES (?, ?, ?, 'x', 'pendiente', datetime('now', ?))`,
        ).bind(`vd-${n}`, `veh-${n}`, tipo, `-${horas} hours`),
      ]);
    }
    return ids;
  };
  const avisos = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT titulo_es, titulo_en, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE 'Seguimos revisando%' ORDER BY id",
      )
        .bind(id)
        .all<{ titulo_es: string; titulo_en: string; cuerpo_es: string }>()
    ).results;
  const correos: { para: string; asunto: string; texto: string }[] = [];
  const correr = (ahora = new Date()) =>
    avisarDocumentosEsperando(env, m.DB, {
      ahora,
      destinos: async () => ['equipo@example.com'],
      enviar: async (c) => {
        correos.push(c);
        return true;
      },
    });
  return { m, env, documento, muchos, avisos, correos, correr };
}

describe('C-DOCUMENTOS-ESPERANDO: qué cuenta como documento esperando', () => {
  it('solo lo pendiente de más de dos días, de cuentas reales y que le toca al equipo', async () => {
    const e = await escenario();
    await e.documento('Conductor Viejo', 'seguro', 60);
    await e.documento('Conductor Muy Viejo', 'foto_lado', 200);
    await e.documento('Conductor Reciente', 'seguro', 20);
    await e.documento('Conductor Aprobado', 'seguro', 90, 'aprobado');
    const prueba = await e.documento('Conductor De Prueba', 'seguro', 90);
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?')
      .bind(prueba.conductor)
      .run();
    // A este se le pidió de nuevo la foto después de subirla: le toca a él, no al equipo.
    const pedido = await e.documento('Conductor Con Pedido', 'seguro', 90);
    await e.m.DB.prepare(
      "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en) VALUES ('pr-1', ?, 'seguro', 'borrosa', datetime('now', '+3 days'))",
    )
      .bind(pedido.conductor)
      .run();
    const r = await documentosEsperando(e.m.DB);
    expect(r.documentos).toBe(2);
    expect(r.conductores).toBe(2);
    expect(r.porTipo).toEqual({ foto_lado: 1, seguro: 1 });
    expect(r.masViejo).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  it('cuenta lo mismo que la cola: la foto en «repetir» no, el pedido de otra pieza sí, el vehículo rechazado sí', async () => {
    const e = await escenario();
    // La foto del seguro quedó en «repetir» sin pedido abierto: le toca al conductor.
    const repetir = await e.documento('Conductor En Repetir', 'seguro', 90);
    await e.m.DB.prepare(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado) VALUES ('vf-1', ?, 'seguro', 'x', 'repetir')",
    )
      .bind(repetir.conductor)
      .run();
    expect((await documentosEsperando(e.m.DB)).documentos).toBe(0);
    // Se le pidió OTRA pieza: el seguro sigue por decidir.
    const otra = await e.documento('Conductor Otra Pieza', 'seguro', 90);
    await e.m.DB.prepare(
      "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en) VALUES ('pr-2', ?, 'foto_interior', 'oscura', datetime('now', '+3 days'))",
    )
      .bind(otra.conductor)
      .run();
    expect((await documentosEsperando(e.m.DB)).documentos).toBe(1);
    // Vehículo rechazado con un seguro nuevo: la cola lo muestra, el aviso también.
    const rechazado = await e.documento('Conductor Rechazado', 'seguro', 90);
    await e.m.DB.prepare("UPDATE vehiculos SET estado = 'rechazado' WHERE conductor_id = ?")
      .bind(rechazado.conductor)
      .run();
    expect((await documentosEsperando(e.m.DB)).documentos).toBe(2);
  });

  it('dice en qué pestaña está cada conductor: cuentas nuevas o documentos por revisar', async () => {
    const e = await escenario();
    await e.documento('Conductor Nuevo', 'seguro', 60);
    const activo = await e.documento('Conductor Que Ya Trabajaba', 'seguro', 70);
    await e.m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, activacion_avisada_en) VALUES (?, datetime('now', '-20 days'))
       ON CONFLICT(usuario_id) DO UPDATE SET activacion_avisada_en = excluded.activacion_avisada_en`,
    )
      .bind(activo.conductor)
      .run();
    const r = await documentosEsperando(e.m.DB);
    expect(r).toMatchObject({ conductores: 2, enCuentasNuevas: 1, enPorRevisar: 1 });
    const t = textoEquipo(r, 'https://divoox.com').texto;
    expect(t).toContain('En «Cuentas nuevas»: 1 conductor.');
    expect(t).toContain('En «Documentos por revisar»: 1 conductor.');
  });
});

describe('C-DOCUMENTOS-ESPERANDO: los avisos', () => {
  it('el equipo recibe un correo al día mientras sigan esperando, y ninguno si no hay nada', async () => {
    const e = await escenario();
    expect(await e.correr()).toMatchObject({ equipo: 0, conductores: 0 });
    expect(e.correos).toHaveLength(0);
    await e.documento('Conductor Viejo', 'seguro', 60);
    const hoy = new Date();
    expect(await e.correr(hoy)).toMatchObject({ equipo: 1, conductores: 1 });
    // La misma hora, la siguiente y el resto del día: no se repite.
    expect(await e.correr(hoy)).toMatchObject({ equipo: 0, conductores: 0 });
    expect(e.correos).toHaveLength(1);
    expect(e.correos[0]!.asunto).toContain('1 documento');
    expect(e.correos[0]!.texto).toContain('«Cuentas nuevas»');
    expect(e.correos[0]!.texto).toContain('«Más tiempo esperando»');
    expect(e.correos[0]!.texto).toContain('/panel/verifications');
    // Ni el nombre ni la placa de nadie viajan en el correo.
    expect(e.correos[0]!.texto).not.toMatch(/Conductor Viejo|AB1C23D/);
    // Al día siguiente sigue esperando: el equipo lo vuelve a saber; el conductor no recibe otro.
    const manana = new Date(hoy.getTime() + 86_400_000);
    expect(await e.correr(manana)).toMatchObject({ equipo: 1, conductores: 0 });
    expect(e.correos).toHaveLength(2);
  });

  it('el conductor recibe «seguimos revisando» una sola vez por documento, en su idioma', async () => {
    const e = await escenario();
    const d = await e.documento('Conductor Viejo', 'seguro', 60);
    await e.correr();
    await e.correr(new Date(Date.now() + 86_400_000));
    const a = await e.avisos(d.conductor);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      titulo_es: 'Seguimos revisando tu seguro',
      titulo_en: 'We are still reviewing your insurance',
    });
    expect(a[0]!.cuerpo_es).toContain('No tienes que volver a mandar nada de esto');
  });

  it('con varios documentos viejos recibe un solo aviso, y lo de hace meses no avisa al conductor', async () => {
    const e = await escenario();
    const d = await e.documento('Conductor Con Dos', 'seguro', 60);
    await e.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en) VALUES ('vd-extra', 'veh-1', 'registro', 'x', 'pendiente', datetime('now', '-50 hours'))",
    ).run();
    const viejo = await e.documento('Conductor De Hace Meses', 'seguro', 24 * 90);
    expect(await e.correr()).toMatchObject({ equipo: 1, conductores: 1 });
    await e.correr(new Date(Date.now() + 86_400_000));
    expect(await e.avisos(d.conductor)).toHaveLength(1);
    expect(await e.avisos(viejo.conductor)).toHaveLength(0);
    // El equipo sí lo cuenta: sigue esperando su decisión.
    expect((await documentosEsperando(e.m.DB)).documentos).toBe(3);
  });

  it('una marca vieja no le quita el puesto a nadie y a los siete días se vuelve a avisar', async () => {
    const e = await escenario();
    const viejos = await e.muchos(41, 'seguro', 100);
    // Dos vueltas: el lote es de cuarenta, así que el número 41 sale en la segunda.
    expect((await e.correr()).conductores).toBe(40);
    expect((await e.correr()).conductores).toBe(1);
    // Pasan ocho días y llega uno nuevo: recibe el suyo, y los de antes reciben otro.
    await e.m.DB.prepare(
      "UPDATE avisos_vencimiento SET enviado_en = datetime('now', '-8 days') WHERE dias = -2",
    ).run();
    const nuevo = await e.documento('Conductor Recién Llegado', 'seguro', 60);
    let total = 0;
    const enOchoDias = new Date(Date.now() + 8 * 86_400_000);
    for (let k = 0; k < 3; k++) total += (await e.correr(enOchoDias)).conductores;
    expect(total).toBe(42);
    expect(await e.avisos(nuevo.conductor)).toHaveLength(1);
    expect(await e.avisos(viejos[0]!)).toHaveLength(2);
  });

  it('algo de hace meses no esconde lo que subió hace poco', async () => {
    const e = await escenario();
    const d = await e.documento('Conductor Con Viejo Y Nuevo', 'seguro', 24 * 40);
    await e.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en) VALUES ('vd-nuevo', 'veh-1', 'registro', 'x', 'pendiente', datetime('now', '-72 hours'))",
    ).run();
    expect((await e.correr()).conductores).toBe(1);
    expect((await e.avisos(d.conductor))[0]!.titulo_es).toBe(
      'Seguimos revisando tu título del vehículo',
    );
  });

  it('a quien se le pidió algo no se le dice que no envíe nada', async () => {
    const e = await escenario();
    const pedido = await e.documento('Conductor Con Otra Pieza Pedida', 'seguro', 90);
    await e.m.DB.prepare(
      "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en) VALUES ('pr-3', ?, 'foto_interior', 'oscura', datetime('now', '+3 days'))",
    )
      .bind(pedido.conductor)
      .run();
    const repetir = await e.documento('Conductor Con Foto En Repetir', 'registro', 90);
    await e.m.DB.prepare(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado) VALUES ('vf-2', ?, 'cara', 'x', 'repetir')",
    )
      .bind(repetir.conductor)
      .run();
    // El equipo sí los cuenta (el seguro y el título siguen por decidir); a ellos no se les avisa.
    expect(await e.correr()).toMatchObject({ equipo: 1, conductores: 0 });
    expect(await e.avisos(pedido.conductor)).toHaveLength(0);
    expect(await e.avisos(repetir.conductor)).toHaveLength(0);
  });

  it('si el aviso al conductor falla, se reintenta en la vuelta siguiente', async () => {
    const e = await escenario();
    const d = await e.documento('Conductor Sin Suerte', 'seguro', 60);
    const r = await avisarDocumentosEsperando(e.env, e.m.DB, {
      destinos: async () => [],
      notificar: async () => {
        throw new Error('sin red');
      },
    });
    expect(r.conductores).toBe(0);
    expect((await e.correr()).conductores).toBe(1);
    expect(await e.avisos(d.conductor)).toHaveLength(1);
  });

  it('si el correo no sale, se vuelve a intentar en la siguiente vuelta', async () => {
    const e = await escenario();
    await e.documento('Conductor Viejo', 'seguro', 60);
    const falla = await avisarDocumentosEsperando(e.env, e.m.DB, {
      destinos: async () => ['equipo@example.com'],
      enviar: async () => false,
    });
    expect(falla.equipo).toBe(0);
    expect((await e.correr()).equipo).toBe(1);
  });

  it('los textos no suenan a máquina ni prometen plazo', () => {
    for (const i of ['es', 'en'] as const)
      for (const t of ['seguro', 'foto_lado', 'registro', 'otro_tipo'])
        expect(JSON.stringify(textoSeguimos(t, i))).not.toMatch(
          /asistente virtual|virtual assistant|\bbot\b|inteligencia artificial|24 horas|24 hours|mañana|tomorrow/i,
        );
    const t = textoEquipo(
      {
        documentos: 3,
        conductores: 2,
        enCuentasNuevas: 2,
        enPorRevisar: 0,
        masViejo: '2026-12-14 10:00:00',
        porTipo: { seguro: 2, foto_lado: 1 },
      },
      'https://divoox.com',
    );
    expect(t.asunto).toContain('3 documentos');
    expect(t.texto).toContain('2 conductores');
    expect(t.texto).toContain('14 de diciembre');
    expect(t.texto).toContain('seguro: 2');
  });

  it('sale en la vuelta de la hora del robot, aunque el robot esté apagado, y no en la de una persona', async () => {
    const e = await escenario();
    const d = await e.documento('Conductor Viejo', 'seguro', 60);
    await correrRobotIdentidad(e.env, e.m.DB, { soloId: d.conductor });
    expect(await e.avisos(d.conductor)).toHaveLength(0);
    await correrRobotIdentidad(e.env, e.m.DB);
    expect(await e.avisos(d.conductor)).toHaveLength(1);
  });
});

/**
 * C-RECORDAR-LO-PEDIDO (25 dic 2026, Richard: «avísale a los conductores que suban lo que se les
 * pidió») — todos los países. A quien se le pidió de nuevo una foto o un papel hace más de dos días y
 * no lo ha subido, se le recuerda cada tres días, de día, diciéndole qué le falta.
 */
describe('C-RECORDAR-LO-PEDIDO', () => {
  // Mediodía de Caracas de HOY: los pedidos se crean con el reloj real, así que la fecha no se fija
  // (C-FECHA-NO-ES-BOMBA).
  const HOY = new Date().toISOString().slice(0, 10);
  const DE_DIA = new Date(`${HOY}T16:00:00Z`);
  const pedir = async (
    e: Awaited<ReturnType<typeof escenario>>,
    conductor: string,
    clave: string,
    horas: number,
    extra = '',
  ) =>
    e.m.DB.prepare(
      `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_en${extra ? ', resuelto_en' : ''})
       VALUES (?, ?, ?, 'borrosa', datetime('now', '+3 days'), datetime('now', ?)${extra ? ", datetime('now')" : ''})`,
    )
      .bind(crypto.randomUUID(), conductor, clave, `-${horas} hours`)
      .run();
  const recordatorios = async (e: Awaited<ReturnType<typeof escenario>>, id: string) =>
    (
      await e.m.DB.prepare(
        "SELECT titulo_es, titulo_en, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE 'Te falta%' ORDER BY id",
      )
        .bind(id)
        .all<{ titulo_es: string; titulo_en: string; cuerpo_es: string }>()
    ).results;

  it('le recuerda lo que le falta, con el nombre de cada pieza, una vez cada tres días', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Con Pedidos');
    await pedir(e, c.id, 'seguro', 60);
    await pedir(e, c.id, 'registro', 72);
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(1);
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(0);
    const a = await recordatorios(e, c.id);
    expect(a).toHaveLength(1);
    expect(a[0]!.titulo_es).toBe('Te falta subir algo para seguir');
    expect(a[0]!.cuerpo_es).toContain('esto: el título del vehículo y tu seguro.');
    expect(a[0]!.cuerpo_es).toContain('Divoox Driver');
    // A los cuatro días sigue sin subirlo: otro recordatorio.
    expect(
      await recordarLoPedido(e.env, e.m.DB, { ahora: new Date(DE_DIA.getTime() + 4 * 86_400_000) }),
    ).toBe(1);
    expect(await recordatorios(e, c.id)).toHaveLength(2);
  });

  it('no recuerda lo recién pedido, lo ya subido, lo de hace más de un mes ni a cuentas de prueba', async () => {
    const e = await escenario();
    const reciente = await e.m.cuenta('repartidor', 'Conductor Recién Pedido');
    await pedir(e, reciente.id, 'seguro', 10);
    const cumplido = await e.m.cuenta('repartidor', 'Conductor Que Ya Subió');
    await pedir(e, cumplido.id, 'seguro', 90, 'resuelto');
    const lejano = await e.m.cuenta('repartidor', 'Conductor De Hace Meses');
    await pedir(e, lejano.id, 'seguro', 24 * 45);
    const prueba = await e.m.cuenta('repartidor', 'Conductor De Prueba');
    await pedir(e, prueba.id, 'seguro', 90);
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(0);
  });

  it('de noche en su zona no molesta a nadie', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Dormido');
    await pedir(e, c.id, 'seguro', 60);
    // Las 7 UTC son las 3 de la mañana en Caracas.
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: new Date(`${HOY}T07:00:00Z`) })).toBe(0);
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(1);
  });

  it('a quien ya lo subió o ya se lo aprobaron no se le insiste, aunque el pedido siga abierto', async () => {
    const e = await escenario();
    // Subió la licencia desde su perfil: esa pantalla no cierra el pedido.
    const licencia = await e.m.cuenta('repartidor', 'Conductor Que Subió La Licencia');
    await pedir(e, licencia.id, 'licencia', 90);
    await e.m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado) VALUES ('cd-1', ?, 'licencia_conducir', 'x', 'pendiente')",
    )
      .bind(licencia.id)
      .run();
    // El equipo aprobó el seguro que ya tenía, sin cerrar el pedido.
    const seguro = await e.documento('Conductor Con Seguro Aprobado', 'seguro', 200, 'aprobado');
    await pedir(e, seguro.conductor, 'seguro', 90);
    await e.m.DB.prepare(
      "UPDATE vehiculo_documentos SET revisado_en = datetime('now', '-1 hours') WHERE id = ?",
    )
      .bind(seguro.doc)
      .run();
    // Este sí debe: se le pidió el seguro y lo único que tiene es anterior al pedido.
    const debe = await e.documento('Conductor Que Debe', 'seguro', 200, 'rechazado');
    await pedir(e, debe.conductor, 'seguro', 90);
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(1);
    expect(await recordatorios(e, debe.conductor)).toHaveLength(1);
    expect(await recordatorios(e, licencia.id)).toHaveLength(0);
    expect(await recordatorios(e, seguro.conductor)).toHaveLength(0);
  });

  it('entre dos recordatorios pasan setenta y dos horas completas, corra a la hora que corra', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Insistido');
    // Pedido hace tres días: queda dentro del mes durante toda la prueba.
    await pedir(e, c.id, 'seguro', 72);
    const envios: number[] = [];
    // Una vuelta por hora durante diez días, empezando a las 8 de la mañana de Caracas.
    const inicio = new Date(`${HOY}T12:00:00Z`).getTime();
    for (let h = 0; h < 24 * 10; h++) {
      const ahora = new Date(inicio + h * 3_600_000);
      if (await recordarLoPedido(e.env, e.m.DB, { ahora })) envios.push(h);
    }
    expect(envios.length).toBeGreaterThanOrEqual(3);
    for (let k = 1; k < envios.length; k++)
      expect(envios[k]! - envios[k - 1]!).toBeGreaterThanOrEqual(72);
  });

  it('la foto nueva que quedó vigente calla el recordatorio; la que volvió a «repetir», no', async () => {
    const e = await escenario();
    const bien = await e.m.cuenta('repartidor', 'Conductor Con Cara Nueva');
    await pedir(e, bien.id, 'cara', 90);
    await e.m.DB.prepare(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado) VALUES ('vf-bien', ?, 'cara', 'x', 'vigente')",
    )
      .bind(bien.id)
      .run();
    const mal = await e.m.cuenta('repartidor', 'Conductor Con Cara Borrosa');
    await pedir(e, mal.id, 'cara', 90);
    await e.m.DB.prepare(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado) VALUES ('vf-mal', ?, 'cara', 'x', 'repetir')",
    )
      .bind(mal.id)
      .run();
    expect(await recordarLoPedido(e.env, e.m.DB, { ahora: DE_DIA })).toBe(1);
    expect(await recordatorios(e, mal.id)).toHaveLength(1);
    expect(await recordatorios(e, bien.id)).toHaveLength(0);
  });

  it('sale solo en la vuelta de la hora del robot, y a quien quedó en pausa le dice que vuelve a trabajar', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor En Pausa');
    await pedir(e, c.id, 'foto_frente', 200);
    await e.m.DB.prepare(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 day') WHERE conductor_id = ?",
    )
      .bind(c.id)
      .run();
    // Solo el reloj de JS se fija a mediodía de Caracas: lo único que corre es la vuelta del robot.
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date(new Date().toISOString().slice(0, 10) + 'T16:00:00Z'),
    });
    try {
      await correrRobotIdentidad(e.env, e.m.DB);
    } finally {
      vi.useRealTimers();
    }
    const a = await recordatorios(e, c.id);
    expect(a).toHaveLength(1);
    expect(a[0]!.cuerpo_es).toContain('Vuelves a trabajar');
  });

  it('los textos nombran cada pieza y no suenan a máquina', () => {
    // Frases enteras: cada pieza lleva su artículo y la lista se lee bien.
    expect(textoLoPedido(['seguro'], false, 'es').cuerpo).toBe(
      'Te pedimos que subas de nuevo esto: tu seguro. Abre Divoox Driver y mándalo desde tu cuenta. El equipo lo revisa apenas llegue.',
    );
    expect(textoLoPedido(['cedula', 'cara', 'vehiculo'], true, 'es').cuerpo).toBe(
      'Te pedimos que subas de nuevo esto: la foto de tu cara, tu documento de identidad y los datos de tu vehículo. Abre Divoox Driver y mándalo desde tu cuenta. Vuelves a trabajar apenas lo mandes.',
    );
    expect(textoLoPedido(['seguro', 'registro'], true, 'en').cuerpo).toBe(
      'We asked you to send this again: the vehicle registration and your insurance. Open Divoox Driver and send it from your account. You can work again as soon as you do.',
    );
    for (const i of ['es', 'en'] as const)
      expect(JSON.stringify(textoLoPedido(['seguro', 'cosa_rara'], true, i))).not.toMatch(
        /asistente virtual|virtual assistant|\bbot\b|inteligencia artificial|seguro de pasajeros|passenger/i,
      );
  });
});
