import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from '../pruebas/motoVe';
import { mundo } from '../pruebas/ayuda';
import { plazoCumplido } from './verificacionConductor';
import { vehiculosApruebanSolos } from './servicios';

/**
 * C-SEGURO-NO-FRENA-MOTO (31 dic 2026, conductor real de Guayana trabado en fin de año). Venezuela y
 * países con plazo que no piden el seguro para empezar. Se registró el 6 de diciembre sin vehículo; el
 * aviso de los quince días cerró su plazo como «completo» (con fecha al 5 de enero). El 31 registró su
 * moto, le aprobaron el frente, la placa y el registro, y «Aprobar» respondía «Primero aprueba el
 * registro y el seguro». Richard: «yo no sé qué tiene que ver el seguro con la placa».
 */
async function escena() {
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
  await m.DB.prepare(
    `INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'`,
  )
    .bind(rep.id)
    .run();
  const ponerPlazo = (estado: string, vence: string) =>
    m.DB.prepare(
      "UPDATE plazo_papeles SET estado = ?, vence_en = datetime('now', ?) WHERE conductor_id = ?",
    )
      .bind(estado, vence, rep.id)
      .run();
  const plazo = async () =>
    (
      await m.DB.prepare('SELECT estado FROM plazo_papeles WHERE conductor_id = ?')
        .bind(rep.id)
        .first<{ estado: string }>()
    )?.estado;
  const moto = async (docs: string[]) => {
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
    for (const t of docs)
      expect(
        (await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${t}`, rep.token))
          .estado,
      ).toBe(201);
    return id;
  };
  /** Los documentos quedan aprobados en la base, sin pasar por la aprobación sola. */
  const docsAprobados = (id: string) =>
    m.DB.prepare("UPDATE vehiculo_documentos SET estado = 'aprobado' WHERE vehiculo_id = ?")
      .bind(id)
      .run();
  const estado = async (id: string) =>
    (await m.DB.prepare(
      'SELECT v.estado, r.vehiculo_activo_id AS activo FROM vehiculos v JOIN repartidores r ON r.usuario_id = v.conductor_id WHERE v.id = ?',
    )
      .bind(id)
      .first<{ estado: string; activo: string | null }>())!;
  const aprobar = (id: string) =>
    equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' });
  return { m, rep, equipo, ponerPlazo, plazo, moto, docsAprobados, estado, aprobar };
}
const TRES = ['registro', 'foto_frente', 'foto_placa'];

describe('C-SEGURO-NO-FRENA-MOTO: el plazo que se cerró sin vehículo vuelve al registrar la moto', () => {
  it('el caso real: plazo «completo» sin vencer, registra su moto y queda aprobada y en uso sin seguro', async () => {
    const c = await escena();
    await c.ponerPlazo('completo', '+5 days');
    const id = await c.moto(TRES);
    expect(await c.plazo()).toBe('en_plazo');
    const { results } = await c.m.DB.prepare(
      'SELECT id FROM vehiculo_documentos WHERE vehiculo_id = ?',
    )
      .bind(id)
      .all<{ id: string }>();
    for (const d of results)
      expect(
        (
          await c.equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
            estado: 'aprobado',
          })
        ).estado,
      ).toBe(200);
    expect(await c.estado(id)).toEqual({ estado: 'aprobado', activo: id });
  });

  it('los que ya estaban trabados salen solos en la vuelta del reloj, con su plazo de vuelta', async () => {
    const c = await escena();
    const id = await c.moto(TRES);
    await c.docsAprobados(id);
    await c.ponerPlazo('completo', '+5 days');
    expect(await vehiculosApruebanSolos({} as never, c.m.DB)).toBe(1);
    expect((await c.estado(id)).estado).toBe('aprobado');
    expect(await c.plazo()).toBe('en_plazo');
  });

  it('si el equipo la aprueba a mano antes de la vuelta del reloj, el plazo vuelve ahí mismo y entra al reparto', async () => {
    const c = await escena();
    const id = await c.moto(TRES);
    await c.docsAprobados(id);
    await c.ponerPlazo('completo', '+5 days');
    expect((await c.aprobar(id)).estado).toBe(200);
    expect(await c.plazo()).toBe('en_plazo');
    // El caso de producción: ya aprobada sin seguro y con el plazo cerrado. La vuelta lo devuelve.
    await c.ponerPlazo('completo', '+5 days');
    await vehiculosApruebanSolos({} as never, c.m.DB);
    expect(await c.plazo()).toBe('en_plazo');
    expect(await plazoCumplido(c.m.DB, c.rep.id)).toBe(false);
    await c.m.DB.prepare("UPDATE kyc SET selfie = 'k', doc_frente = 'k' WHERE usuario_id = ?")
      .bind(c.rep.id)
      .run();
    await c.m.DB.prepare(
      "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 1) ON CONFLICT DO UPDATE SET activa = 1",
    )
      .bind(c.rep.id)
      .run();
    await c.m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.rep.id)
      .run();
    expect(
      await c.m.DB.prepare(
        "SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = 'moto'",
      )
        .bind(c.rep.id)
        .first(),
    ).toEqual({ si: 1 });
  });

  it('la vuelta diaria no da por cumplido el plazo de quien tiene su moto sin papeles', async () => {
    const c = await escena();
    // Con Moto cerrada en su ciudad solo queda Comida, que no pide papeles: así se cerraban en falso.
    await c.m.DB.prepare(
      "UPDATE servicios_zona SET estado = 'suspendido' WHERE servicio_id != 'comida'",
    ).run();
    await c.m.DB.prepare(
      "INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'comida', 'disponible') ON CONFLICT DO UPDATE SET estado = 'disponible'",
    )
      .bind(CCS.id)
      .run();
    await c.moto([]);
    expect(await plazoCumplido(c.m.DB, c.rep.id)).toBe(false);
  });

  it('un plazo que ya pasó su fecha no se reabre, ni el de quien ya tiene su moto con todo aprobado', async () => {
    const c = await escena();
    await c.ponerPlazo('completo', '-1 days');
    const id = await c.moto([...TRES, 'seguro']);
    expect(await c.plazo()).toBe('completo');
    await c.docsAprobados(id);
    await c.m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?").bind(id).run();
    expect((await c.aprobar(id)).estado).toBe(200);
    await c.ponerPlazo('completo', '+5 days');
    await c.moto([]);
    await vehiculosApruebanSolos({} as never, c.m.DB);
    expect(await c.plazo()).toBe('completo');
  });
});

describe('C-SEGURO-NO-FRENA-MOTO: aprobar la moto no depende del seguro', () => {
  it('con el plazo vencido se aprueba con su registro, pero sin seguro sigue fuera del reparto', async () => {
    const c = await escena();
    const id = await c.moto(TRES);
    await c.docsAprobados(id);
    await c.ponerPlazo('vencido', '-1 days');
    expect((await c.aprobar(id)).estado).toBe(200);
    await c.m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, vehiculo_activo_id = ?, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(id, c.rep.id)
      .run();
    expect(
      await c.m.DB.prepare('SELECT 1 FROM conductores_elegibles WHERE conductor_id = ?')
        .bind(c.rep.id)
        .first(),
    ).toBeNull();
  });

  it('sin el registro no se aprueba, y el error nombra solo el registro', async () => {
    const c = await escena();
    const id = await c.moto(['foto_frente', 'foto_placa']);
    await c.docsAprobados(id);
    await c.ponerPlazo('vencido', '-1 days');
    const r = await c.aprobar(id);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('First approve the vehicle’s current registration.');
  });
});

describe('C-SEGURO-NO-FRENA-MOTO: los servicios que no se encendieron al aprobar', () => {
  /** Aprobada y en uso, con su cara y su documento, pero sin ninguna fila de servicio (caso real). */
  async function aprobadaSinServicios() {
    const c = await escena();
    const id = await c.moto(TRES);
    await c.docsAprobados(id);
    expect((await c.aprobar(id)).estado).toBe(200);
    await c.m.DB.prepare("UPDATE kyc SET selfie = 'k', doc_frente = 'k' WHERE usuario_id = ?")
      .bind(c.rep.id)
      .run();
    await c.m.DB.prepare('DELETE FROM preferencias_servicio WHERE conductor_id = ?')
      .bind(c.rep.id)
      .run();
    const activa = async () =>
      (
        await c.m.DB.prepare(
          "SELECT activa FROM preferencias_servicio WHERE conductor_id = ? AND servicio_id = 'moto'",
        )
          .bind(c.rep.id)
          .first<{ activa: number }>()
      )?.activa;
    return { ...c, activa };
  }

  it('la vuelta del reloj le enciende Moto a quien quedó aprobado sin ningún servicio', async () => {
    const c = await aprobadaSinServicios();
    await vehiculosApruebanSolos({} as never, c.m.DB);
    expect(await c.activa()).toBe(1);
  });

  it('no le enciende nada a quien lo apagó a propósito', async () => {
    const c = await aprobadaSinServicios();
    await c.m.DB.prepare(
      "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 0)",
    )
      .bind(c.rep.id)
      .run();
    await vehiculosApruebanSolos({} as never, c.m.DB);
    expect(await c.activa()).toBe(0);
  });
});
