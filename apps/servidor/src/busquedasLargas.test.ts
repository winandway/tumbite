import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { B, empresa, envios, llamar as llamarFlex } from './pruebas/flex';
import { bytesUtf8, LIKE_MAX_BYTES_D1 } from './limitesD1';

/**
 * C-LIMITES-D1 (16 dic 2026) · todos los países. D1 rechaza un patrón LIKE de más de 50 bytes
 * («LIKE or GLOB pattern too complex», medido en producción) y cada búsqueda armaba su patrón con lo
 * que escribió la persona: con un texto de más de 48 letras (menos, con acentos) respondía 500. La
 * base de pruebas ya tiene el tope de D1: aquí cada búsqueda recibe un texto largo, como lo pega
 * alguien desde otro lado, y tiene que contestar bien.
 */
const LARGO = 'Pizza familiar de jamón, piña y champiñones con extra queso 100%_';
const LARGO_60 = 'Calle Bolívar con avenida Las Américas, edificio Piñón';
const DIGITOS = '4'.repeat(70);

describe('C-LIMITES-D1 · ninguna búsqueda responde 500 con un texto largo', () => {
  it('los textos de la prueba pasan de verdad el tope de D1', () => {
    for (const t of [LARGO, LARGO_60, DIGITOS])
      expect(bytesUtf8(`%${t}%`)).toBeGreaterThan(LIKE_MAX_BYTES_D1);
    expect(LARGO.length).toBeLessThanOrEqual(80);
    expect(LARGO_60.length).toBeLessThanOrEqual(60);
  });

  it('cliente, tienda, equipo y empresa: cada búsqueda contesta 200', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin');
    const dueno = await m.cuenta('restaurante');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const tienda = r.datos.restaurante.id as string;
    await m.llamar('PUT', '/datos/mi-restaurante/tipo', { tipo: 'mercado' }, dueno.token);
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${tienda}`,
      { estado: 'aprobado' },
      admin.token,
    );
    await m.abrir(dueno.token);
    // Una fila en cada lista: sin filas la base nunca mira el patrón y el error no sale.
    await m.DB.prepare(
      "INSERT INTO catalogo_productos (id, comercio_id, sku, nombre_es, categoria1, imagen) VALUES ('p-largo', ?, 'SKU-1', 'Harina', 'Despensa', '')",
    )
      .bind(tienda)
      .run();
    await m.DB.prepare(
      "INSERT INTO catalogo_ofertas (comercio_id, producto_id, precio, disponible, existencias) VALUES (?, 'p-largo', 250, 1, 12)",
    )
      .bind(tienda)
      .run();
    // «Soporte…» entra en los candidatos de mediciones de cualquier zona.
    const repartidor = await m.cuenta('repartidor', 'Soporte Conductor Ejemplo');
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, placa) VALUES ('v-largo', ?, 'moto', 'Marca', 'Modelo', 'AB123CD')",
    )
      .bind(repartidor.id)
      .run();
    const e = await empresa(m);
    await envios(m, e, 1);

    const q = encodeURIComponent(LARGO);
    const comoPersona: [string, string, string | undefined][] = [
      ['catálogo propio de la tienda', `/datos/mi-restaurante/productos?q=${q}`, dueno.token],
      ['productos de una tienda', `/datos/tiendas/${tienda}/productos?q=${q}`, undefined],
      [
        'buscar entre tiendas',
        `/datos/tiendas-buscar?servicio=mercado&q=${q}&lat=25.78&lng=-80.2`,
        undefined,
      ],
      [
        'productos de un negocio en la verificación',
        `/datos/admin/kyc/negocio/${dueno.id}/productos?q=${q}`,
        admin.token,
      ],
      ['bandeja de verificaciones', `/datos/admin/kyc?q=${q}`, admin.token],
      [
        'candidatos de mediciones',
        `/datos/admin/mediciones/candidatos?zona=VE-CARACAS&q=${encodeURIComponent(LARGO_60)}`,
        admin.token,
      ],
      ['accesos por correo', `/datos/admin/accesos?correo=${q}`, admin.token],
      ['vehículos', `/datos/admin/vehiculos?q=${q}`, admin.token],
      ['auditoría', `/datos/admin/auditoria?objeto=${q}`, admin.token],
      [
        'buscador de arriba por teléfono',
        `/datos/admin/buscar?q=${encodeURIComponent(`tel:${DIGITOS}`)}`,
        admin.token,
      ],
      ['cuentas para un Gerente', `/datos/admin/agentes/cuentas?q=${DIGITOS}`, admin.token],
      ['restaurantes', `/datos/admin/restaurantes?q=${q}`, admin.token],
      ['repartidores por nombre', `/datos/admin/repartidores?q=${q}`, admin.token],
      ['repartidores por código', `/datos/admin/repartidores?q=${DIGITOS}`, admin.token],
      ['clientes por nombre', `/datos/admin/clientes?q=${q}`, admin.token],
      ['clientes por teléfono', `/datos/admin/clientes?q=${DIGITOS}`, admin.token],
    ];
    const fallas: string[] = [];
    for (const [nombre, ruta, token] of comoPersona) {
      const res = await m.llamar('GET', ruta, undefined, token);
      if (res.estado !== 200)
        fallas.push(`${nombre}: ${res.estado} ${JSON.stringify(res.datos).slice(0, 120)}`);
    }
    for (const [nombre, ruta] of [
      ['envíos de la empresa', `${B}/empresas/${e.id}/envios?q=${q}`],
      ['paquetes de la empresa', `${B}/empresas/${e.id}/paquetes?q=${q}`],
      ['exportar envíos', `${B}/empresas/${e.id}/exportar/envios?q=${q}`],
      ['exportar paquetes', `${B}/empresas/${e.id}/exportar/paquetes?q=${q}`],
    ] as const) {
      const res = await llamarFlex(m, 'GET', ruta, undefined, e.dueno.token);
      if (res.estado !== 200)
        fallas.push(`${nombre}: ${res.estado} ${JSON.stringify(res.datos).slice(0, 120)}`);
    }
    expect(fallas).toEqual([]);
  });
});
