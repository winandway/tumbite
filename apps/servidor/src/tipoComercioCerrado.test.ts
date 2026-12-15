import { describe, expect, it } from 'vitest';
import { TEXTOS_TIPO_COMERCIO_CERRADO, tiposComercioAbiertos } from '@tumbite/compartido';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple a Divoox Merchant) — todos los países.
 * Un negocio de tienda (mercado, farmacia, agua, «Más»…) no se puede registrar mientras su servicio
 * esté apagado en todas partes. Mismo interruptor que la vitrina de tiendas: construido en el sitio
 * (pruebas sí, producción no), `TIENDAS_LOCAL` en la computadora, o encendido «solo piloto» en
 * alguna ciudad. El mensaje dice por qué; nunca un botón apagado sin explicar.
 */
const PRODUCCION = { host: 'divoox.com' };

describe('C-MERCHANT-SIN-DORMIDOS · alta de tiendas con el servicio apagado', () => {
  it('en producción, con las tiendas apagadas, solo se registra un restaurante (409 con su motivo)', async () => {
    const m = mundo({}, PRODUCCION);
    const d = await m.cuenta('restaurante');
    const tipos = await m.llamar('GET', '/datos/mi-restaurante/tipos', undefined, d.token);
    expect(tipos.estado).toBe(200);
    expect(tipos.datos.tipos).toEqual(['restaurante']);
    for (const tipo of ['mercado', 'farmacia', 'agua', 'ferreteria', 'otro']) {
      const r = await m.llamar(
        'PUT',
        '/datos/mi-restaurante',
        { ...RESTAURANTE_BASE, nombre: 'Negocio Ejemplo', tipoComercio: tipo },
        d.token,
        { 'x-idioma': 'es' },
      );
      expect(r.estado, tipo).toBe(409);
      expect(r.datos.codigo, tipo).toBe('tipo_comercio_cerrado');
      expect(r.datos.error, tipo).toBe(TEXTOS_TIPO_COMERCIO_CERRADO.es.error);
    }
    const ingles = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, tipoComercio: 'mercado' },
      d.token,
      { 'x-idioma': 'en' },
    );
    expect(ingles.datos.error).toBe(TEXTOS_TIPO_COMERCIO_CERRADO.en.error);
    const rest = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, tipoComercio: 'restaurante' },
      d.token,
    );
    expect(rest.estado).toBe(201);
    // Cambiar el tipo después tampoco abre la puerta.
    const cambio = await m.llamar(
      'PUT',
      '/datos/mi-restaurante/tipo',
      { tipo: 'mercado' },
      d.token,
    );
    expect(cambio.estado).toBe(409);
    expect(cambio.datos.codigo).toBe('tipo_comercio_cerrado');
  });

  it('encendido «solo piloto» en una ciudad, ese servicio sí se registra; los demás no', async () => {
    const m = mundo({}, PRODUCCION);
    await m.DB.prepare(
      "INSERT INTO servicios_piloto (servicio_id, zona_id) VALUES ('agua', 'US-FL-MIAMI')",
    ).run();
    const d = await m.cuenta('restaurante');
    const tipos = await m.llamar('GET', '/datos/mi-restaurante/tipos', undefined, d.token);
    expect(tipos.datos.tipos).toEqual(['restaurante', 'agua']);
    const agua = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, tipoComercio: 'agua' },
      d.token,
    );
    expect(agua.estado).toBe(201);
    const otro = await m.llamar('PUT', '/datos/mi-restaurante/tipo', { tipo: 'mercado' }, d.token);
    expect(otro.estado).toBe(409);
  });

  it('en el sitio de pruebas las tiendas están construidas: todos los tipos se registran', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const d = await m.cuenta('restaurante');
    const tipos = await m.llamar('GET', '/datos/mi-restaurante/tipos', undefined, d.token);
    expect(tipos.datos.tipos).toEqual(
      tiposComercioAbiertos(['mercado', 'farmacia', 'licores', 'agua', 'mas']),
    );
    const r = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, tipoComercio: 'farmacia' },
      d.token,
    );
    expect(r.estado).toBe(201);
  });

  it('un negocio que YA es tienda sigue editando sus datos aunque el servicio esté apagado', async () => {
    const m = mundo({}, PRODUCCION);
    const d = await m.cuenta('restaurante');
    await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, d.token);
    // Una tienda de antes (puesta por la base, como las que ya existen).
    await m.DB.prepare("UPDATE restaurantes SET tipo_comercio = 'mercado'").run();
    const editar = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre: 'Mercado Ejemplo', tipoComercio: 'mercado' },
      d.token,
    );
    expect(editar.estado).toBe(200);
    const sinTipo = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre: 'Mercado Ejemplo 2' },
      d.token,
    );
    expect(sinTipo.estado).toBe(200);
    expect(sinTipo.datos.restaurante.tipoComercio).toBe('mercado');
  });

  it('la lista de tipos abiertos: el restaurante siempre; cada tienda con su servicio', () => {
    expect(tiposComercioAbiertos([])).toEqual(['restaurante']);
    expect(tiposComercioAbiertos(['mercado'])).toEqual(['restaurante', 'mercado', 'conveniencia']);
    expect(tiposComercioAbiertos(['mas'])).toEqual([
      'restaurante',
      'ferreteria',
      'mascotas',
      'belleza',
      'tienda',
      'otro',
    ]);
  });
});
