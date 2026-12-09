import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';

/**
 * C-CUENTAS-TRABADAS-GERENTE (9 dic 2026, Richard: «es su herramienta de trabajo diario») — todos los
 * países. El Gerente de Zona ve en su panel las cuentas trabadas de SUS zonas (una o varias), con el
 * celular de cada conductor para su WhatsApp, y «Volver a revisar». Nada de otra zona: ni en la lista
 * ni al revisar.
 */
const OTRA = 'VE-OTRA-ZONA-PRUEBA';
const SEGUNDA = 'VE-SEGUNDA-ZONA-PRUEBA';

async function trabada(DB: D1Database, conductorId: string, zona: string, motivo = 'sin_avisos') {
  await DB.prepare(
    "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde) VALUES (?, ?, ?, ?, datetime('now', '-3 hours'))",
  )
    .bind(`tr-${conductorId}-${motivo}`, conductorId, motivo, zona)
    .run();
}

describe('C-CUENTAS-TRABADAS-GERENTE', () => {
  it('el Gerente ve solo las de sus zonas, con el celular, y «Volver a revisar» no cruza de zona', async () => {
    const w = await mundo();
    const g = await w.agente('Gerente Ejemplo');
    const suyo = await w.conductor('Soporte Conductor Uno');
    const deSegunda = await w.conductor('Soporte Conductor Dos', 0, SEGUNDA);
    const ajeno = await w.conductor('Soporte Conductor Tres', 0, OTRA);
    await trabada(w.DB, suyo.id, EL_VIGIA.id);
    await trabada(w.DB, deSegunda.id, SEGUNDA, 'nunca_conectado');
    await trabada(w.DB, ajeno.id, OTRA);

    const ids = async () =>
      (
        (await w.como(g.cookie, 'GET', 'team/stuck')).datos.cuentas as {
          conductorId: string;
        }[]
      )
        .map((c) => c.conductorId)
        .sort();

    // Una sola zona: solo la suya, con el celular para el WhatsApp.
    const una = await w.como(g.cookie, 'GET', 'team/stuck');
    expect(una.estado).toBe(200);
    expect(una.datos.cuentas).toHaveLength(1);
    expect(una.datos.cuentas[0]).toMatchObject({
      conductorId: suyo.id,
      zonaId: EL_VIGIA.id,
      telefono: expect.stringMatching(/^\+58\d{8,}$/),
    });

    // C-GERENTE-DOS-ZONAS: con una segunda zona, ve las dos; la ajena, nunca. (Esa rama retira el
    // índice viejo de «un cargo por persona»; aquí se retira igual para probarlo antes de que llegue.)
    await w.DB.prepare('DROP INDEX IF EXISTS gerentes_zona_persona_activa').run();
    const equipo = await w.DB.prepare(
      'SELECT equipo_id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL',
    )
      .bind(g.usuarioId)
      .first<{ equipo_id: string }>();
    await w.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en) VALUES ('gz-segunda-prueba', ?, ?, ?, datetime('now'))",
    )
      .bind(g.usuarioId, SEGUNDA, equipo?.equipo_id ?? 'eq')
      .run();
    expect(await ids()).toEqual([suyo.id, deSegunda.id].sort());

    // «Volver a revisar» de otra zona: como si no existiera, y no toca su fila.
    const cruzado = await w.como(g.cookie, 'POST', `team/stuck/${ajeno.id}/check`);
    expect(cruzado.estado).toBe(404);
    const sigueAbierta = await w.DB.prepare(
      'SELECT COUNT(*) AS n FROM cuentas_trabadas WHERE conductor_id = ? AND resuelta_en IS NULL',
    )
      .bind(ajeno.id)
      .first<{ n: number }>();
    expect(sigueAbierta?.n).toBe(1);

    // El suyo ya no puede trabajar (no tiene vehículo): al revisarlo sale de la lista y el número baja.
    const revisado = await w.como(g.cookie, 'POST', `team/stuck/${suyo.id}/check`);
    expect(revisado.estado, JSON.stringify(revisado.datos)).toBe(200);
    expect(await ids()).toEqual([deSegunda.id]);

    // Quien no es Gerente (un vendedor de antes, sin cargo) no ve nada ni revisa nada.
    const legado = await w.agenteLegado('Vendedor Ejemplo');
    expect((await w.como(legado.cookie, 'GET', 'team/stuck')).datos.cuentas).toEqual([]);
    expect((await w.como(legado.cookie, 'POST', `team/stuck/${deSegunda.id}/check`)).estado).toBe(
      403,
    );

    // El superadmin no recibe el celular en su lista: lo pide aparte con su permiso.
    const admin = await w.admin('GET', 'cuentas-trabadas');
    expect(admin.estado).toBe(200);
    for (const c of admin.datos.cuentas as Record<string, unknown>[])
      expect(c).not.toHaveProperty('telefono');
  });
});
