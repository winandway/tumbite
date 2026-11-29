import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import type { Env } from '../env';
import { TEXTO_AVISO, TEXTO_CIERRE, cerrarCasosSinNoticias } from './cierreCasos';

/**
 * C-CAMILA-CIERRE-ROBOT y C-CAMILA-ESPERANDO (29 nov 2026, orden de Richard por Gerencia) — todos los
 * países. Comprobado en ROJO: sin la tarea, el caso de hace 10 días seguía abierto sin aviso; sin el
 * filtro nuevo, la lista traía a quien Camila ya había contestado y no marcaba quién espera.
 */
type M = ReturnType<typeof mundo>;

async function persona(m: M, id: string, nombre: string) {
  // La primera petición pone la base al día (columnas que llegan por migración, como permiso_ia).
  await m.llamar('GET', '/datos/salud');
  await m.DB.prepare(
    "INSERT INTO camila_personas (id, nombre, idioma, canal_ultimo, mensajes, actualizado_en) VALUES (?, ?, 'es', 'web', 3, datetime('now'))",
  )
    .bind(id, nombre)
    .run();
}
async function mensaje(m: M, persona: string, autor: string, haceDias: number) {
  await m.DB.prepare(
    `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
     VALUES (?, ?, 'web', ?, 'hola', datetime('now', ?))`,
  )
    .bind(`m-${Math.random()}`, persona, autor, `-${haceDias * 24} hours`)
    .run();
}
async function caso(m: M, id: string, persona: string, haceDias: number) {
  await m.DB.prepare(
    "INSERT INTO camila_casos (id, persona_id, resumen, creado_en) VALUES (?, ?, 'Ayuda', datetime('now', ?))",
  )
    .bind(id, persona, `-${haceDias * 24} hours`)
    .run();
}
const estado = async (m: M, id: string) =>
  m.DB.prepare('SELECT estado, cerrado_por FROM camila_casos WHERE id = ?')
    .bind(id)
    .first<{ estado: string; cerrado_por: string | null }>();
const textos = async (m: M, persona: string) =>
  (
    await m.DB.prepare(
      "SELECT texto FROM camila_mensajes WHERE persona_id = ? AND autor = 'camila' ORDER BY rowid",
    )
      .bind(persona)
      .all<{ texto: string }>()
  ).results.map((x) => x.texto);

const correr = (m: M, ahora = new Date()) =>
  cerrarCasosSinNoticias({} as Env, m.DB as unknown as D1Database, ahora);

describe('C-CAMILA-CIERRE-ROBOT · el caso sin noticias se avisa y se cierra', () => {
  it('a los 4 días avisa; con 24 h de gracia y 5 días sin escribir cierra; quien escribió reciente no', async () => {
    const m = mundo();
    await persona(m, 'p-vieja', 'Ana Pérez');
    await mensaje(m, 'p-vieja', 'persona', 10);
    await caso(m, 'k-viejo', 'p-vieja', 10);
    await persona(m, 'p-nueva', 'Luis');
    await mensaje(m, 'p-nueva', 'persona', 1);
    await caso(m, 'k-nuevo', 'p-nueva', 10);

    const r1 = await correr(m);
    expect(r1).toMatchObject({ avisados: 1, cerrados: 0 });
    expect(await textos(m, 'p-vieja')).toEqual([TEXTO_AVISO.es('Ana')]);
    expect(await textos(m, 'p-nueva')).toEqual([]);
    // Recién avisado: otra vuelta no avisa otra vez ni cierra.
    expect(await correr(m)).toMatchObject({ avisados: 0, cerrados: 0 });
    // Pasadas las 24 h de gracia, se cierra por el robot y se lo dice.
    const r3 = await correr(m, new Date(Date.now() + 25 * 3_600_000));
    expect(r3).toMatchObject({ cerrados: 1 });
    expect(await estado(m, 'k-viejo')).toEqual({ estado: 'cerrado', cerrado_por: 'robot' });
    expect((await textos(m, 'p-vieja')).at(-1)).toBe(TEXTO_CIERRE.es);
    expect((await estado(m, 'k-nuevo'))?.estado).toBe('abierto');
  });

  it('si la persona escribe después del aviso, el aviso vuelve a contar desde cero', async () => {
    const m = mundo();
    await persona(m, 'p1', 'Rosa');
    await mensaje(m, 'p1', 'persona', 6);
    await caso(m, 'k1', 'p1', 6);
    await correr(m);
    await mensaje(m, 'p1', 'persona', 0);
    expect(await correr(m, new Date(Date.now() + 25 * 3_600_000))).toMatchObject({
      revisados: 0,
      cerrados: 0,
    });
    expect((await estado(m, 'k1'))?.estado).toBe('abierto');
  });

  it('mientras el equipo atiende el hilo, el robot no lo toca', async () => {
    const m = mundo();
    await persona(m, 'p2', 'Mario');
    await m.DB.prepare(
      "UPDATE camila_personas SET humano_hasta = datetime('now', '+6 hours') WHERE id = 'p2'",
    ).run();
    await mensaje(m, 'p2', 'persona', 9);
    await caso(m, 'k2', 'p2', 9);
    expect(await correr(m)).toMatchObject({ avisados: 0 });
  });
});

describe('C-CAMILA-ESPERANDO · la lista de la izquierda', () => {
  it('solo trae caso abierto o última palabra de la persona; los que esperan van primero', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await persona(m, 'contestada', 'Ya contestada');
    await mensaje(m, 'contestada', 'persona', 2);
    await mensaje(m, 'contestada', 'camila', 1);
    await persona(m, 'espera', 'Espera respuesta');
    await mensaje(m, 'espera', 'camila', 3);
    await mensaje(m, 'espera', 'persona', 2);
    await persona(m, 'caso', 'Caso atendido');
    await mensaje(m, 'caso', 'persona', 3);
    await mensaje(m, 'caso', 'equipo', 1);
    await caso(m, 'k3', 'caso', 3);
    const r = await m.llamar('GET', '/datos/admin/camila/hilos', undefined, admin.token);
    expect(r.estado).toBe(200);
    const ids = (r.datos.hilos as { id: string; esperando: boolean }[]).map((h) => [
      h.id,
      h.esperando,
    ]);
    expect(ids).toEqual([
      ['espera', true],
      ['caso', false],
    ]);
  });
});
