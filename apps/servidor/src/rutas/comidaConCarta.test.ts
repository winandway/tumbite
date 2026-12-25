import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';

/**
 * C-COMIDA-CON-CARTA (25 dic 2026, Richard) — todos los países. En El Vigía había un restaurante
 * aprobado sin un solo plato: Driver ofrecía Comida, los conductores se conectaban y nunca salía un
 * pedido («van a pensar que no vendemos comida»). «Aprobado» no basta: un comercio cuenta para Driver,
 * para la lista de servicios del cliente y para el listado de restaurantes solo cuando ya cargó algo
 * que vender. Con su primer plato, Comida aparece sola y se avisa a los conductores de la zona.
 */
const PUNTO = { lat: 25.7617, lng: -80.1918 };
const PLATO = {
  nombreEs: 'Perro caliente de ejemplo',
  descripcionEs: 'Con todo',
  categoria: 'Comida rápida',
  precioCentavos: 200,
};

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  // La zona arranca sin ningún comercio que venda.
  await m.DB.prepare(
    "UPDATE restaurantes SET estado = 'pausado' WHERE zona_id = 'US-FL-MIAMI'",
  ).run();
  const cond = await conductorDeMoto(m, PUNTO, 'US-FL-MIAMI', 'envios');
  const dueno = await m.cuenta('restaurante', 'Dueña de ejemplo');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const id = r.datos.restaurante.id as string;
  await m.DB.prepare(
    "UPDATE restaurantes SET estado = 'aprobado', zona_id = 'US-FL-MIAMI' WHERE id = ?",
  )
    .bind(id)
    .run();
  const comidaCliente = async () =>
    (
      (await m.llamar('GET', `/datos/servicios?lat=${PUNTO.lat}&lng=${PUNTO.lng}`)).datos
        .servicios as { id: string; estado: string }[]
    ).find((s) => s.id === 'comida')?.estado;
  const listado = async () =>
    (
      (await m.llamar('GET', `/datos/restaurantes?lat=${PUNTO.lat}&lng=${PUNTO.lng}`)).datos
        .restaurantes as { id: string }[]
    ).map((x) => x.id);
  const conectarComida = () =>
    m.llamar(
      'POST',
      '/datos/conductor/servicios/comida/conexion',
      { conectado: true, ...PUNTO },
      cond.token,
    );
  const subirPlato = () => m.llamar('POST', '/datos/mi-restaurante/platos', PLATO, dueno.token);
  const avisos = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM config WHERE clave = 'comida_abierta_avisada:US-FL-MIAMI'",
        ).first<{ n: number }>()
      )?.n,
    );
  return { m, id, cond, comidaCliente, listado, conectarComida, subirPlato, avisos };
}

describe('C-COMIDA-CON-CARTA: un restaurante aprobado sin carta no abre la Comida de su zona', () => {
  it('aprobado y sin platos: Driver no deja conectarse a Comida y el cliente no la ve', async () => {
    const e = await escenario();
    const r = await e.conectarComida();
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('sin_restaurantes');
    expect(await e.comidaCliente()).toBe('no_disponible_zona');
    expect(await e.listado()).not.toContain(e.id);
    expect(await e.avisos()).toBe(0);
  });

  it('con su primer plato: Comida aparece en Driver, el cliente la ve y el aviso sale una sola vez', async () => {
    const e = await escenario();
    expect((await e.subirPlato()).estado).toBe(201);
    expect((await e.conectarComida()).datos.campo).not.toBe('sin_restaurantes');
    expect(await e.comidaCliente()).toBe('disponible');
    expect(await e.listado()).toContain(e.id);
    expect(await e.avisos()).toBe(1);
    // Un segundo plato no repite el aviso a los conductores.
    expect((await e.subirPlato()).estado).toBe(201);
    expect(await e.avisos()).toBe(1);
  });

  it('si borra su único plato, vuelve a quedar fuera del listado del cliente', async () => {
    const e = await escenario();
    await e.subirPlato();
    await e.m.DB.prepare('UPDATE platos SET eliminado = 1 WHERE restaurante_id = ?')
      .bind(e.id)
      .run();
    expect(await e.listado()).not.toContain(e.id);
  });

  it('un plato «agotado por hoy» sigue contando: la carta existe', async () => {
    const e = await escenario();
    await e.subirPlato();
    await e.m.DB.prepare('UPDATE platos SET disponible = 0 WHERE restaurante_id = ?')
      .bind(e.id)
      .run();
    expect(await e.listado()).toContain(e.id);
  });
});
