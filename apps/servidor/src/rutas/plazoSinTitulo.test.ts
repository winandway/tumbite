import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from '../pruebas/motoVe';
import { mundo } from '../pruebas/ayuda';
import { rehacerAprobarVehiculo } from '../esquemaPlazo';
import { vehiculosApruebanSolos } from './servicios';

/**
 * C-PLAZO-SIN-TITULO y C-VEHICULO-APRUEBA-SOLO (30 nov 2026, EMERGENCIA de Amable VE-TUC-000006,
 * orden de Richard: «los que estén como este, dejarlos trabajar. Luego se le va pidiendo poco a poco
 * la documentación»). El caso real: cédula aprobada, la foto del frente y la de la placa de la moto
 * aprobadas, sin título ni seguro, dentro de su plazo de 30 días. Antes: «Todavía no puede trabajar»,
 * la moto sin quedar en uso y el botón «Aprobar» respondía «Primero aprueba el registro y el seguro».
 */
async function amable() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Marca de ejemplo',
    modelo: 'Modelo 150',
    anio: 2023,
    color: 'Negro',
    placa: `AZ${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    placaEstado: 'ME',
  });
  expect(v.estado).toBe(201);
  const id = v.datos.id as string;
  // Solo el frente y la placa: ni título ni seguro.
  for (const t of ['foto_frente', 'foto_placa'])
    expect(
      (await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${t}`, rep.token)).estado,
    ).toBe(201);
  const cedulaAprobada = () =>
    m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado')
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'`,
    )
      .bind(rep.id)
      .run();
  const estado = async () =>
    (await m.DB.prepare(
      'SELECT v.estado, r.vehiculo_activo_id AS activo FROM vehiculos v LEFT JOIN repartidores r ON r.usuario_id = v.conductor_id WHERE v.id = ?',
    )
      .bind(id)
      .first<{ estado: string; activo: string | null }>())!;
  const aprobarFotos = async () => {
    const { results } = await m.DB.prepare(
      'SELECT id FROM vehiculo_documentos WHERE vehiculo_id = ?',
    )
      .bind(id)
      .all<{ id: string }>();
    for (const d of results)
      expect(
        (
          await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
            estado: 'aprobado',
          })
        ).estado,
      ).toBe(200);
  };
  const vencerPlazo = () =>
    m.DB.prepare("UPDATE plazo_papeles SET vence_en = '2000-01-01 00:00:00' WHERE conductor_id = ?")
      .bind(rep.id)
      .run();
  return { m, rep, id, equipo, estado, cedulaAprobada, aprobarFotos, vencerPlazo };
}

describe('C-PLAZO-SIN-TITULO: con cédula, frente y placa, trabaja dentro del plazo', () => {
  it('con frente y placa en revisión (sin aprobar) todavía no queda en uso: falta que el equipo mire las fotos', async () => {
    const c = await amable();
    const s = await c.estado();
    expect(s.estado).toBe('en_revision');
    expect(s.activo).toBeNull();
  });

  it('el botón «Aprobar» la aprueba sin título ni seguro dentro del plazo', async () => {
    const c = await amable();
    const r = await c.equipo('PUT', `/datos/admin/vehiculos/${c.id}`, { estado: 'aprobado' });
    expect(r.estado).toBe(200);
    expect((await c.estado()).estado).toBe('aprobado');
  });

  it('con el plazo vencido, el título y el seguro se siguen exigiendo para aprobar', async () => {
    const c = await amable();
    await c.vencerPlazo();
    const r = await c.equipo('PUT', `/datos/admin/vehiculos/${c.id}`, { estado: 'aprobado' });
    expect(r.estado).toBe(409);
    expect((await c.estado()).estado).toBe('en_revision');
  });
});

describe('C-VEHICULO-APRUEBA-SOLO: nadie del equipo tiene que tocar «Aprobar»', () => {
  it('con la cédula aprobada, aprobar el frente y la placa aprueba la moto sola', async () => {
    const c = await amable();
    await c.cedulaAprobada();
    await c.aprobarFotos();
    const s = await c.estado();
    expect(s.estado).toBe('aprobado');
    expect(s.activo).toBe(c.id);
  });

  it('sin la cédula aprobada no se aprueba sola; el robot del reloj la aprueba cuando la cédula llega', async () => {
    const c = await amable();
    await c.aprobarFotos();
    expect((await c.estado()).estado).toBe('en_revision');
    await c.cedulaAprobada();
    expect(await vehiculosApruebanSolos({} as never, c.m.DB)).toBe(1);
    expect((await c.estado()).estado).toBe('aprobado');
  });
});

describe('C-PLAZO-SIN-TITULO en la base: el disparador que pedía el título en el plazo se cambia', () => {
  it('rehace una sola vez el disparador que todavía no conoce el plazo para el título', async () => {
    const m = mundo({});
    await m.cuenta('admin', 'Soporte Divoox');
    expect(await rehacerAprobarVehiculo(m.DB)).toBe(false);
    const f = await m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE name = 'vehiculos_aprobar_exige_documentos'",
    ).first<{ sql: string }>();
    expect(f?.sql).toContain('plazo_papeles pr');
  });
});
