import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { guardarAviso } from './avisosGuardados';
import { loQuePinta } from './loQuePinta';

/**
 * C-APP-DECLARA-LO-QUE-PINTA (11 dic 2026, Richard por Gerencia; condición del auditor de tiendas) —
 * todos los países. La app declara qué servicios pinta y el servidor responde igual a todo el que
 * declare lo mismo: nunca por aparato, por tienda ni por cuenta.
 */
const RUTA = '/datos/servicios?lat=25.77&lng=-80.19';
const ids = (r: { datos: { servicios: { id: string }[] } }) => r.datos.servicios.map((s) => s.id);

describe('C-APP-DECLARA-LO-QUE-PINTA: la declaración', () => {
  it('se lee de una lista separada por comas y, si no se entiende, es como no declarar', () => {
    expect([...(loQuePinta('moto,carro') ?? [])]).toEqual(['moto', 'carro']);
    expect([...(loQuePinta(' moto , CARRO,;drop,carro ') ?? [])]).toEqual(['moto', 'carro']);
    expect(loQuePinta(undefined)).toBeNull();
    expect(loQuePinta('')).toBeNull();
    expect(loQuePinta('***')).toBeNull();
  });
});

describe('C-APP-DECLARA-LO-QUE-PINTA: el catálogo de servicios', () => {
  it('con la declaración llegan solo esos servicios; sin ella, todos', async () => {
    const m = mundo();
    const todos = ids(await m.llamar('GET', RUTA));
    expect(todos).toEqual(expect.arrayContaining(['comida', 'moto', 'carro']));
    const viajes = ids(await m.llamar('GET', `${RUTA}&pinta=moto,carro`));
    expect([...viajes].sort()).toEqual(['carro', 'moto']);
  });

  it('responde igual a todo el que declare lo mismo: ni el aparato ni la cuenta lo cambian', async () => {
    const m = mundo();
    const normal = await m.cuenta('cliente');
    const revisor = await m.cuenta('cliente');
    await m.DB.prepare(
      "INSERT INTO revisores (correo, rol) SELECT correo, 'cliente' FROM usuarios WHERE id = ?",
    )
      .bind(revisor.id)
      .run();
    const pedir = async (token?: string, app?: string) =>
      (
        await m.llamar(
          'GET',
          `${RUTA}&pinta=moto,carro`,
          undefined,
          token,
          app ? { 'x-tumbite-app': app } : {},
        )
      ).datos.servicios;
    const base = await pedir();
    expect(await pedir(undefined, 'cliente/1.0.0 ios')).toEqual(base);
    expect(await pedir(undefined, 'cliente/1.0.0 android')).toEqual(base);
    expect(await pedir(normal.token, 'cliente/1.0.0 ios')).toEqual(base);
    expect(await pedir(revisor.token, 'cliente/1.0.0 ios')).toEqual(base);
    // Y sin declarar, el iPhone recibe lo mismo que Android: nada se decide por aparato.
    expect(
      ids(
        await m.llamar('GET', RUTA, undefined, undefined, { 'x-tumbite-app': 'cliente/1.0.0 ios' }),
      ),
    ).toEqual(
      ids(
        await m.llamar('GET', RUTA, undefined, undefined, {
          'x-tumbite-app': 'cliente/1.0.0 android',
        }),
      ),
    );
  });
});

describe('C-APP-DECLARA-LO-QUE-PINTA: la campana', () => {
  it('quien no pinta Comida no recibe avisos de pedidos de comida ni de paquetes; los de viaje sí', async () => {
    const m = mundo();
    const c = await m.cuenta('cliente');
    await guardarAviso(m.DB, c.id, () => ({
      titulo: 'Pedido en camino',
      cuerpo: 'Tu pedido va en camino',
      datos: { tipo: 'pedido', pedidoId: 'pedido-de-prueba-1' },
    }));
    await guardarAviso(m.DB, c.id, () => ({
      titulo: 'Paquete',
      cuerpo: 'Tu paquete llega hoy',
      datos: { tipo: 'flex_paquete' },
    }));
    await guardarAviso(m.DB, c.id, () => ({
      titulo: 'Tu conductor llegó',
      cuerpo: 'Te espera en la recogida',
      datos: { tipo: 'viaje', viajeId: 'viaje-de-prueba-1' },
    }));
    const titulos = async (extra: string) =>
      (
        (await m.llamar('GET', `/datos/mis-avisos?historial=1${extra}`, undefined, c.token)).datos
          .avisos as { titulo?: string }[]
      )
        .map((a) => a.titulo)
        .filter(Boolean)
        .sort();
    expect(await titulos('')).toEqual(['Paquete', 'Pedido en camino', 'Tu conductor llegó']);
    expect(await titulos('&pinta=moto,carro')).toEqual(['Tu conductor llegó']);
    // Quien declara que sí pinta Comida la recibe.
    expect(await titulos('&pinta=comida,moto')).toContain('Pedido en camino');
  });
});
