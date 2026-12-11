import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-NUNCA-MIAMI-POR-DEFECTO, la parte de los pasajeros (11 dic 2026, Richard: «unos pasajeros se
 * estaban registrando y les salía Miami»). Un pasajero venezolano recién registrado todavía no tiene
 * ciudad (`usuarios.zona_id` vacío) y la app, antes del GPS, pregunta sin coordenadas. El servidor le
 * daba la ciudad inicial (Miami) en el inicio y en la búsqueda, y Estados Unidos y dólares en sus
 * formas de pago y su deuda. Con sesión y país conocido (donde vive o su celular), nunca Miami.
 */
const MIAMI = 'US-FL-MIAMI';

async function pasajeroVenezolano() {
  const m = mundo();
  const p = await m.cuenta('cliente', 'Pasajera Valencia');
  await m.DB.prepare(
    "UPDATE usuarios SET zona_id = NULL, lugar_pais = NULL, telefono = '+584244440565' WHERE id = ?",
  )
    .bind(p.id)
    .run();
  return { m, p };
}

describe('un pasajero de otro país nunca ve Miami', { timeout: 20_000 }, () => {
  it('el inicio sin GPS no le da la ciudad de Miami', async () => {
    const { m, p } = await pasajeroVenezolano();
    const r = await m.llamar('GET', '/datos/servicios', undefined, p.token);
    expect(r.estado).toBe(200);
    expect(r.datos.zona?.id ?? null).not.toBe(MIAMI);
  });

  it('la búsqueda sin GPS no busca en Miami', async () => {
    const { m, p } = await pasajeroVenezolano();
    const r = await m.llamar('GET', '/datos/buscar?q=pizza', undefined, p.token);
    expect(r.estado).toBe(200);
    expect(r.datos.zona?.id ?? null).not.toBe(MIAMI);
  });

  it('sus formas de pago y su deuda son de su país, no de Estados Unidos', async () => {
    const { m, p } = await pasajeroVenezolano();
    const pais = await m.llamar('GET', '/datos/pais', undefined, p.token);
    expect(pais.estado).toBe(200);
    expect(pais.datos.pais).toBe('VE');
    const deuda = await m.llamar('GET', '/datos/mi-deuda', undefined, p.token);
    expect(deuda.estado).toBe(200);
    expect(deuda.datos.pais).toBe('VE');
  });

  it('el país también sale de donde dice que vive', async () => {
    const { m, p } = await pasajeroVenezolano();
    await m.DB.prepare("UPDATE usuarios SET telefono = NULL, lugar_pais = 'VE' WHERE id = ?")
      .bind(p.id)
      .run();
    expect((await m.llamar('GET', '/datos/pais', undefined, p.token)).datos.pais).toBe('VE');
    const s = await m.llamar('GET', '/datos/servicios', undefined, p.token);
    expect(s.datos.zona?.id ?? null).not.toBe(MIAMI);
  });

  it('sin sesión, o de Estados Unidos, sigue la ciudad inicial de siempre', async () => {
    const m = mundo();
    const anonimo = await m.llamar('GET', '/datos/servicios');
    expect(anonimo.datos.zona?.id).toBe(MIAMI);
    const p = await m.cuenta('cliente', 'Pasajero Miami');
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = NULL, lugar_pais = 'US', telefono = '+13055550100' WHERE id = ?",
    )
      .bind(p.id)
      .run();
    expect((await m.llamar('GET', '/datos/servicios', undefined, p.token)).datos.zona?.id).toBe(
      MIAMI,
    );
    expect((await m.llamar('GET', '/datos/pais', undefined, p.token)).datos.pais).toBe('US');
  });
});
