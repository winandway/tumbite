import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  CONSULTA_CANDIDATOS,
  planReclasificar,
  sentenciasDe,
} from '../../../scripts/produccion/reclasificarCamionetas.lib.mjs';

/**
 * C-CAMIONETA (6 dic 2026) — todos los países. El guion scripts/produccion/reclasificar-camionetas.mjs
 * corre estas mismas sentencias contra la base: aquí se prueban contra una base de prueba.
 */
const AQUI = { lat: 25.7617, lng: -80.1918 };

describe('Reclasificar camionetas registradas como auto (C-CAMIONETA)', () => {
  it('propone por marca y modelo y deja lo que no reconoce', () => {
    const plan = planReclasificar([
      { id: 'a', marca: 'Ford', modelo: 'Explorer Límited', plazas: 4, estado: 'aprobado' },
      { id: 'b', marca: 'Kia', modelo: 'Sportage', plazas: 5, estado: 'aprobado' },
      { id: 'c', marca: 'Toyota', modelo: 'Hilux', plazas: 4, estado: 'en_revision' },
      { id: 'd', marca: 'Toyota', modelo: 'Corolla', plazas: 4, estado: 'aprobado' },
      { id: 'e', marca: 'Chevrolet', modelo: 'Suburban', plazas: 8, estado: 'aprobado' },
      { id: 'f', marca: 'Toyota', modelo: 'Hilux', plazas: 2, estado: 'aprobado' },
      { id: 'g', marca: 'Ford', modelo: 'Ranger', plazas: null, estado: 'aprobado' },
    ]);
    expect(plan.map((c) => [c.id, c.despues])).toEqual([
      ['a', { carroceria: 'camioneta', plazas: 6 }],
      // Una Sportage es camioneta, pero de 5 asientos: no sube (no recibe la Camioneta XL).
      ['b', { carroceria: 'camioneta', plazas: 5 }],
      // Una pick-up registrada con 3 plazas o más es de doble cabina: sigue llevando pasajeros.
      ['c', { carroceria: 'pickup_doble', plazas: 4 }],
      ['e', { carroceria: 'camioneta', plazas: 8 }],
      // Con 2 plazas es de cabina sencilla: solo carga.
      ['f', { carroceria: 'pickup', plazas: 2 }],
      // Sin plazas anotadas no se le quita nada: doble cabina con 4.
      ['g', { carroceria: 'pickup_doble', plazas: 4 }],
    ]);
  });

  it('la Explorer aprobada pasa a camioneta de 6 plazas para pasajeros sin perder la aprobación, y queda auditada una vez', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductorDeMoto(m, AQUI, 'US-FL-MIAMI', 'carro');
    await m.DB.prepare(
      "UPDATE vehiculos SET marca = 'Ford', modelo = 'Explorer Límited', anio = 2010, plazas = 4, aprobado_en = '2026-11-30 10:00:00', aprobado_por = ? WHERE id = ?",
    )
      .bind(admin.id, c.vehiculo)
      .run();
    const antes = await m.DB.prepare(
      'SELECT estado, aprobado_en, aprobado_por, categoria FROM vehiculos WHERE id = ?',
    )
      .bind(c.vehiculo)
      .first();
    const correr = async () => {
      const { results } = await m.DB.prepare(CONSULTA_CANDIDATOS).all();
      const plan = planReclasificar(results as never[]);
      for (const cambio of plan)
        for (const s of sentenciasDe(cambio, admin.id))
          await m.DB.prepare(s.sql)
            .bind(...s.params)
            .run();
      return plan;
    };
    const plan = await correr();
    expect(plan.find((x) => x.id === c.vehiculo)?.despues).toEqual({
      carroceria: 'camioneta',
      plazas: 6,
    });
    const despues = await m.DB.prepare(
      'SELECT estado, aprobado_en, aprobado_por, categoria, carroceria, plazas FROM vehiculos WHERE id = ?',
    )
      .bind(c.vehiculo)
      .first<Record<string, unknown>>();
    expect(despues).toMatchObject({ ...antes, carroceria: 'camioneta', plazas: 6 });
    // Correrlo otra vez no cambia nada ni duplica la auditoría.
    expect((await correr()).find((x) => x.id === c.vehiculo)).toBeUndefined();
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'vehiculo.carroceria' AND objeto = ?",
    )
      .bind(`vehiculo:${c.vehiculo}`)
      .first<{ n: number }>();
    expect(aud?.n).toBe(1);
  });
  it('si el guion se corta entre la primera y la segunda sentencia, nunca queda un cambio sin su auditoría', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await conductorDeMoto(m, AQUI, 'US-FL-MIAMI', 'carro');
    await m.DB.prepare(
      "UPDATE vehiculos SET marca = 'Ford', modelo = 'Explorer', plazas = 4 WHERE id = ?",
    )
      .bind(c.vehiculo)
      .run();
    const plan = async () =>
      planReclasificar((await m.DB.prepare(CONSULTA_CANDIDATOS).all()).results as never[]);
    const auditadas = async () =>
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'vehiculo.carroceria' AND objeto = ?",
        )
          .bind(`vehiculo:${c.vehiculo}`)
          .first<{ n: number }>()
      )?.n;
    // Corte: solo corre la PRIMERA sentencia del cambio.
    const cambio = (await plan()).find((x) => x.id === c.vehiculo)!;
    const primera = sentenciasDe(cambio, admin.id)[0]!;
    await m.DB.prepare(primera.sql)
      .bind(...primera.params)
      .run();
    const tras = await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
      .bind(c.vehiculo)
      .first<{ carroceria: string }>();
    // Si el vehículo ya cambió, tiene que tener su línea de auditoría.
    if (tras?.carroceria !== 'auto') expect(await auditadas()).toBe(1);
    // La siguiente pasada termina el trabajo con una sola línea.
    for (const x of await plan())
      for (const s of sentenciasDe(x, admin.id))
        await m.DB.prepare(s.sql)
          .bind(...s.params)
          .run();
    expect(
      (
        await m.DB.prepare('SELECT carroceria FROM vehiculos WHERE id = ?')
          .bind(c.vehiculo)
          .first<{ carroceria: string }>()
      )?.carroceria,
    ).toBe('camioneta');
    expect(await auditadas()).toBe(1);
  });
});
