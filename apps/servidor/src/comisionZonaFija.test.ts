import { describe, expect, it } from 'vitest';
import { comisionRestaurante } from '@tumbite/compartido';
import { comisionDelComercio } from './comisionComercio';
import { reglaComisionRestaurante } from './internacional/pagoComida';
import { mundoPago } from './pruebas/pagoComidaVe';

/**
 * C-COMISION-ZONA-FIJA (Richard, 9 dic 2026) — Venezuela. En El Vigía, Aragua y Carabobo todo
 * comercio paga 15 % desde el primer día: ni el 10 % de los tres primeros meses ni el 13 % después
 * (C-COMISION-10-13 sigue en las demás zonas, como Guayana). La comisión fija es la política de
 * comisión de restaurantes de ESA zona (Configuración, Finanzas): la misma decide lo que se cobra
 * del saldo y lo que se muestra. Guardar la palanca del país nunca cierra la política de una zona.
 */
const NOTA = 'Revisión legal de prueba de la comisión del comercio';

describe('C-COMISION-ZONA-FIJA', () => {
  it('la pieza común: con comisión fija de zona, rige ella desde el primer día', () => {
    expect(
      comisionRestaurante('2026-12-09 10:00:00', new Date('2026-12-10T00:00:00Z'), 1500),
    ).toEqual({ etapa: 'fija', pb: 1500, cambiaEn: null });
    expect(comisionRestaurante(null, new Date(), 1500).pb).toBe(1500);
    // Sin fija, el 10/13 de siempre.
    expect(comisionRestaurante(null, new Date(), null).etapa).toBe('arranque');
  });

  it('el comercio de la zona paga 15 % aunque el país esté en 10/13, y la palanca del país no cierra la zona', async () => {
    const w = await mundoPago();
    const { m, admin } = w.e;
    const zona = await m.llamar(
      'POST',
      '/datos/admin/finanzas/politicas',
      {
        nombre: 'Comercios El Vigía 15 % fijo',
        servicio: 'food',
        tipoCuenta: 'restaurante',
        pais: 'VE',
        ciudad: 'VE-MER-ELVIGIA',
        modalidad: 'prepago',
        moneda: 'USD',
        regla: { tipo: 'porcentaje', pb: 1500 },
        motivo: 'Orden de prueba',
        revisionLegalAprobada: true,
        revisionLegalNota: NOTA,
      },
      admin.token,
    );
    expect(zona.estado).toBe(201);
    const zid = (zona.datos as { politica: { id: string } }).politica.id;

    // Se enciende el cobro del país al 10 % (la palanca de «¿Quién paga qué en la comida?»).
    const pal = await m.llamar(
      'PUT',
      '/datos/admin/finanzas/comida-quien-paga',
      {
        pais: 'VE',
        motivo: 'Cambio de prueba',
        restaurante: { comisionPb: 1000, revisionLegalNota: NOTA },
      },
      admin.token,
    );
    expect(pal.estado).toBe(200);
    const fila = await m.DB.prepare(
      'SELECT activa, vigente_hasta FROM politicas_financieras WHERE id = ?',
    )
      .bind(zid)
      .first<{ activa: number; vigente_hasta: string | null }>();
    expect(fila).toEqual({ activa: 1, vigente_hasta: null });

    // Lo que se cobra del saldo y lo que se muestra: 15 % fijo.
    const regla = await reglaComisionRestaurante(m.DB, { pais: 'VE', moneda: 'USD', rid: w.r.rid });
    expect(regla?.regla).toMatchObject({ tipo: 'porcentaje', pb: 1500 });
    expect(await comisionDelComercio(m.DB, w.r.rid)).toMatchObject({
      etapa: 'fija',
      pb: 1500,
      cambiaEn: null,
    });

    // El mismo comercio en otra zona (Guayana) vuelve al 10/13 del país.
    await m.DB.prepare("UPDATE restaurantes SET zona_id = 'VE-BOL-GUAYANA' WHERE id = ?")
      .bind(w.r.rid)
      .run();
    const otra = await reglaComisionRestaurante(m.DB, { pais: 'VE', moneda: 'USD', rid: w.r.rid });
    expect(otra?.regla).toMatchObject({ tipo: 'porcentaje', pb: 1000 });
    expect((await comisionDelComercio(m.DB, w.r.rid)).etapa).toBe('arranque');
  });
});
