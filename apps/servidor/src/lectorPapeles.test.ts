import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crearBasePruebas } from './pruebas/d1';
import type { Env } from './env';
import {
  GUIA_FORMATO_PLACA,
  MIRADAS_PLACA,
  type PedidoIa,
  cuerpoIa,
  leerPlacaDeVehiculo,
  usarModeloVerificacion,
} from './verificacionIa';

/**
 * C-LECTOR-PAPELES (17 dic 2026, Richard por Gerencia). Caso real de VE-PUE-000257 (Guayana): en la
 * foto de su placa se lee «AA4X83W», pero el lector dijo «AA483H» (se comió la X) y en el título
 * «AA4X93W»; las dos fotos salían «no coincide» y todo quedaba a mano. El proveedor achica la imagen
 * a unas mil fichas: la placa se ve chica. Ahora, si la primera mirada no da la placa escrita, se
 * vuelve a mirar el original con la guía de formatos (y, si hace falta, con la imagen en menos fichas).
 */
describe('C-LECTOR-PAPELES: el lector de placas vuelve a mirar antes de decir que no coincide', () => {
  const db = crearBasePruebas();
  const env = { DEEPSEEK_API_KEY: 'llave-de-prueba' } as unknown as Env;
  const imagen = { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' };
  afterEach(() => usarModeloVerificacion(null));

  /** Un modelo de mentira que contesta, en orden, estas placas. */
  const modelo = (placas: string[]) => {
    const pedidos: PedidoIa[] = [];
    usarModeloVerificacion(async (_e, p) => {
      pedidos.push(p);
      const placa = placas[pedidos.length - 1] ?? '';
      return {
        texto: JSON.stringify({ clase: 'placa', legible: true, placa, confianza: 88, titular: '' }),
        entrada: 1300,
        salida: 30,
      };
    });
    return pedidos;
  };

  it('el caso de la X comida: la primera dice «AA483H», la segunda «AA4X83W» y gana la escrita', async () => {
    const pedidos = modelo(['AA483H', 'AA4X83W']);
    const l = await leerPlacaDeVehiculo(env, db, 'cond-elmer', imagen, 'AA4X83W');
    expect(l?.placa).toBe('AA4X83W');
    expect(pedidos).toHaveLength(2);
    // La segunda mirada lleva la guía de formatos y la misma imagen original, completa.
    expect(pedidos[1]!.sistema).toContain(GUIA_FORMATO_PLACA);
    expect(pedidos[1]!.imagenes[0]!.bytes).toBe(imagen.bytes);
  });

  it('nunca le dice al modelo la placa escrita (le daría la razón)', async () => {
    const pedidos = modelo(['AA483H', 'AA4X93W', 'AA1X83H']);
    await leerPlacaDeVehiculo(env, db, 'cond-elmer', imagen, 'AA4X83W');
    for (const p of pedidos) {
      expect(p.texto).not.toContain('AA4X83W');
      expect(p.sistema).not.toContain('AA4X83W');
    }
  });

  it('si ninguna mirada la da, se queda con la primera que tiene formato válido (la decide una persona)', async () => {
    const pedidos = modelo(['AA483H', 'AA4X93W', 'AA1X83H']);
    const l = await leerPlacaDeVehiculo(env, db, 'cond-elmer', imagen, 'AA4X83W');
    expect(pedidos).toHaveLength(MIRADAS_PLACA.length);
    expect(l?.placa).toBe('AA4X93W');
    // La tercera mirada pide la imagen en menos fichas.
    expect(pedidos[2]!.imagenes[0]!.detalle).toBe('low');
  });

  it('si la primera ya da la escrita, no gasta otra llamada', async () => {
    const pedidos = modelo(['AA4X83W']);
    expect((await leerPlacaDeVehiculo(env, db, 'cond-elmer', imagen, 'aa4-x83w'))?.placa).toBe(
      'AA4X83W',
    );
    expect(pedidos).toHaveLength(1);
  });

  it('sin placa escrita, para en la primera con formato del país', async () => {
    const pedidos = modelo(['AA483H', 'AA4X83W']);
    expect((await leerPlacaDeVehiculo(env, db, 'cond-elmer', imagen, null))?.placa).toBe('AA4X83W');
    expect(pedidos).toHaveLength(2);
  });

  it('el «detalle» de la imagen llega al proveedor solo cuando se pide', () => {
    const base = { sistema: 's', texto: 't', json: {} };
    const con = cuerpoIa({ ...base, imagenes: [{ ...imagen, detalle: 'low' }] });
    const sin = cuerpoIa({ ...base, imagenes: [imagen] });
    const parte = (c: ReturnType<typeof cuerpoIa>) =>
      (c.messages[1]!.content as { image_url?: Record<string, unknown> }[])[0]!.image_url!;
    expect(parte(con).detail).toBe('low');
    expect('detail' in parte(sin)).toBe(false);
  });

  it('las fotos de papeles en Driver no bajan de la calidad de documento', () => {
    for (const f of ['CamaraConMarco.tsx', 'camaraNativaWeb.ts']) {
      const s = readFileSync(
        fileURLToPath(new URL(`../../repartidor/src/papeles/${f}`, import.meta.url).href),
        'utf8',
      );
      expect(s, f).toContain('CALIDAD_FOTO_DOCUMENTO');
      expect(s, f).toContain('LADO_FOTO_DOCUMENTO');
      expect(s, f).not.toMatch(/compress: 0\.[0-8]|'image\/jpeg', 0\.[0-8]|quality: 0\.[0-8]/);
    }
  });
});

describe('C-LECTOR-PAPELES: las placas ya subidas que no coinciden se vuelven a leer una vez', () => {
  afterEach(() => usarModeloVerificacion(null));

  it('relee la mal leída, deja la que ya coincide, avanza el cursor y se apaga al terminar', async () => {
    const db = crearBasePruebas();
    const pedidos: PedidoIa[] = [];
    usarModeloVerificacion(async (_e, p) => {
      pedidos.push(p);
      const placa = pedidos.length === 1 ? 'AA483H' : 'AA4X83W';
      return {
        texto: JSON.stringify({ clase: 'placa', legible: true, placa, confianza: 88, titular: '' }),
        entrada: 1300,
        salida: 30,
      };
    });
    await db
      .prepare(
        "INSERT INTO usuarios (id, nombre, correo, clave_hash, rol) VALUES ('c-elmer', 'Conductor Prueba', 'c-elmer@prueba.test', 'x', 'repartidor')",
      )
      .run();
    await db
      .prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa) VALUES ('v-elmer', 'c-elmer', 'moto', 'AA4X83W')",
      )
      .run();
    const doc = (id: string, tipo: string, leida: string, creado: string) =>
      db
        .prepare(
          `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, placa_leida, creado_en)
           VALUES (?, 'v-elmer', ?, ?, ?, ?)`,
        )
        .bind(id, tipo, `vehiculos/c-elmer/v-elmer/${id}.jpg`, leida, creado)
        .run();
    await doc('d-placa', 'foto_placa', 'AA483H', '2026-12-17 17:58:45');
    await doc('d-titulo', 'registro', 'AA4X83W', '2026-12-17 17:57:45');
    const pedidas: string[] = [];
    const env = {
      DEEPSEEK_API_KEY: 'llave-de-prueba',
      BUCKET: {
        get: (k: string) => {
          pedidas.push(k);
          return Promise.resolve({
            httpMetadata: { contentType: 'image/jpeg' },
            arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
          });
        },
      },
    } as unknown as Env;
    const { releerPlacas } = await import('./relecturaPlacas');
    const r = await releerPlacas(env, db);
    expect(r).toEqual({ leidas: 1, corregidas: 1, estado: 'sigue' });
    // Solo se bajó la mal leída (la del título ya coincidía).
    expect(pedidas).toEqual(['vehiculos/c-elmer/v-elmer/d-placa.jpg']);
    const f = await db
      .prepare("SELECT placa_leida FROM vehiculo_documentos WHERE id = 'd-placa'")
      .first<{ placa_leida: string }>();
    expect(f?.placa_leida).toBe('AA4X83W');
    // La siguiente vuelta no encuentra nada más: se apaga sola y no vuelve a leer.
    expect((await releerPlacas(env, db)).estado).toBe('fin');
    expect((await releerPlacas(env, db)).estado).toBe('fin');
    expect(pedidas).toHaveLength(1);
  });
});

describe('C-LECTOR-PAPELES (revisor): sin respuesta del lector, la placa no se pierde de la relectura', () => {
  afterEach(() => usarModeloVerificacion(null));

  it('con el proveedor caído no avanza el cursor; cuando vuelve, la lee', async () => {
    const db = crearBasePruebas();
    await db
      .prepare(
        "INSERT INTO usuarios (id, nombre, correo, clave_hash, rol) VALUES ('c-tope', 'Conductor Prueba', 'c-tope@prueba.test', 'x', 'repartidor')",
      )
      .run();
    await db
      .prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa) VALUES ('v-tope', 'c-tope', 'moto', 'AA4X83W')",
      )
      .run();
    await db
      .prepare(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, placa_leida, creado_en)
         VALUES ('d-tope', 'v-tope', 'foto_placa', 'vehiculos/c-tope/v-tope/d-tope.jpg', 'AA483H', '2026-12-17 17:58:45')`,
      )
      .run();
    const env = {
      DEEPSEEK_API_KEY: 'llave-de-prueba',
      BUCKET: {
        get: () =>
          Promise.resolve({
            httpMetadata: { contentType: 'image/jpeg' },
            arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
          }),
      },
    } as unknown as Env;
    const { releerPlacas } = await import('./relecturaPlacas');
    usarModeloVerificacion(() => Promise.reject(new Error('proveedor caído')));
    expect(await releerPlacas(env, db)).toEqual({ leidas: 0, corregidas: 0, estado: 'sigue' });
    expect(await releerPlacas(env, db)).toEqual({ leidas: 0, corregidas: 0, estado: 'sigue' });
    usarModeloVerificacion(async () => ({
      texto: JSON.stringify({
        clase: 'placa',
        legible: true,
        placa: 'AA4X83W',
        confianza: 88,
        titular: '',
      }),
      entrada: 1300,
      salida: 30,
    }));
    expect(await releerPlacas(env, db)).toEqual({ leidas: 1, corregidas: 1, estado: 'sigue' });
    const f = await db
      .prepare("SELECT placa_leida FROM vehiculo_documentos WHERE id = 'd-tope'")
      .first<{ placa_leida: string }>();
    expect(f?.placa_leida).toBe('AA4X83W');
  });
});
