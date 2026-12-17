import { describe, expect, it } from 'vitest';
import { REQUISITOS_POR_HECHO, politicaPlazoDeFabrica } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { conductorListoVe, escenarioVe, abrirCaracas } from './pruebas/motoVe';
import { politicaDesdeConfig } from './plazoPapeles';
import { sincronizarPoliticaRequisitos } from './esquemaPlazo';

/**
 * C-CASCO-POR-HECHO (17 dic 2026, decisión de Richard): «que nadie le vaya a pedir el casco, porque
 * entonces va a empezar a suspender cuentas… dar por hecho que la persona tiene casco… no es un filtro
 * realmente que pueda solucionar un problema». El casco del pasajero se da por cumplido en TODOS los
 * países: sin plazo, sin suspender, sin pedirlo en Driver, sin botón en la ficha y sin contar en
 * ninguna cola. Un conductor de Moto con el plazo vencido y SIN casco aprobado sigue habilitado.
 */
describe('C-CASCO-POR-HECHO: el casco del pasajero no se exige en ningún país', () => {
  it('la política de cualquier país lo trae exento, y ninguna configuración guardada lo quita', () => {
    expect(REQUISITOS_POR_HECHO).toContain('casco_pasajero');
    for (const pais of ['VE', 'PE', 'US', 'CO', 'ZZ'])
      expect(politicaPlazoDeFabrica(pais).exentos, pais).toContain('casco_pasajero');
    // El equipo guardó una política que escribe sus propios exentos (o ninguno): el casco sigue exento.
    const guardada = JSON.stringify({ plazoPapeles: { dias: 30, exentos: [] } });
    expect(politicaDesdeConfig('VE', guardada).exentos).toContain('casco_pasajero');
    expect(politicaDesdeConfig('US', guardada).exentos).toContain('casco_pasajero');
    const sinRepetir = JSON.stringify({ plazoPapeles: { exentos: ['casco_pasajero', 'x'] } });
    expect(
      politicaDesdeConfig('US', sinRepetir).exentos.filter((r) => r === 'casco_pasajero'),
    ).toHaveLength(1);
  });

  it('la base lo deja exento en todo país con zona, aunque nunca haya tenido política', async () => {
    const m = mundo();
    await m.cuenta('cliente');
    await sincronizarPoliticaRequisitos(m.DB);
    const { results: paises } = await m.DB.prepare('SELECT DISTINCT pais FROM zonas').all<{
      pais: string;
    }>();
    expect(paises.length).toBeGreaterThan(0);
    for (const { pais } of paises) {
      const f = await m.DB.prepare(
        "SELECT 1 AS si FROM politica_requisitos WHERE pais = ? AND requisito = 'casco_pasajero' AND regla = 'exento'",
      )
        .bind(pais)
        .first();
      expect(f, pais).not.toBeNull();
    }
  });

  it('un conductor de Moto con el plazo VENCIDO y sin casco sigue habilitado y le llegan viajes', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const { rep } = await conductorListoVe(e, 0, 'Conductor sin casco');
    // Nadie aprobó su casco: no hay ningún cumplimiento de casco guardado.
    const casco = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM cumplimientos WHERE conductor_id = ? AND requisito = 'casco_pasajero'",
    )
      .bind(rep.id)
      .first<{ n: number }>();
    expect(casco?.n).toBe(0);
    // Su plazo de papeles ya venció (la regla de «a muchos se les suspendería Moto»).
    await e.m.DB.prepare(
      `INSERT OR REPLACE INTO plazo_papeles (conductor_id, pais, vence_en, origen)
       VALUES (?, 'VE', datetime('now', '-1 day'), 'equipo')`,
    )
      .bind(rep.id)
      .run();
    // La ficha del panel: Moto lista, sin casco entre lo que falta.
    const ficha = await e.m.llamar(
      'GET',
      `/datos/admin/conductores/${rep.id}/pasajeros`,
      undefined,
      e.admin.token,
    );
    expect(ficha.estado).toBe(200);
    const moto = (
      ficha.datos.servicios as {
        servicioId: string;
        requisitosFaltantes: string[];
        puedeActivar: boolean;
      }[]
    ).find((s) => s.servicioId === 'moto');
    expect(moto?.requisitosFaltantes).not.toContain('casco_pasajero');
    expect(moto?.puedeActivar).toBe(true);
    // Lo que Driver le muestra a él: tampoco le pide el casco.
    const suyo = await e.m.llamar(
      'GET',
      '/datos/conductor/servicios/moto/requisitos',
      undefined,
      rep.token,
    );
    expect(JSON.stringify(suyo.datos)).not.toContain('casco_pasajero');
    // El reparto (la vista de la base) lo sigue considerando elegible para Moto.
    const elegible = await e.m.DB.prepare(
      "SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(rep.id)
      .first();
    expect(elegible).not.toBeNull();
    // Y la habilitación sigue en pie: el equipo puede guardarla de nuevo sin que el casco la frene.
    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/habilitaciones/${rep.id}/moto`,
      { estado: 'aprobada' },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  });
});
