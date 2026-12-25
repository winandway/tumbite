import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRobotIdentidad } from './robotIdentidad';
import type { Env } from './env';
import {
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
  return { m, env, documento, avisos, correos, correr };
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
    expect(a[0]!.cuerpo_es).toContain('No tienes que enviar nada más');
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
