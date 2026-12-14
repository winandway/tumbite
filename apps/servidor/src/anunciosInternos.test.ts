import { describe, expect, it } from 'vitest';
import { contarFilas, type CuentaFilas } from './presupuestoFilas';
import { mundo } from './pruebas/ayuda';

/**
 * C-ANUNCIO-RESTAURANTES (14 dic 2026, orden urgente de Richard por Gerencia) — todos los países. El
 * servidor manda qué aviso interno sale a cada público: al cliente, el de restaurantes; al conductor,
 * el del camión. Sin sesión, solo lee y no escribe nada en la base por mirar.
 */
function conConteo() {
  let cuenta: CuentaFilas = { leidas: 0, escritas: 0 };
  const m = mundo(
    {},
    {
      envolver: (db) => {
        const r = contarFilas(db);
        cuenta = r.cuenta;
        return r.db;
      },
    },
  );
  return { m, escritas: () => cuenta.escritas };
}

type Respuesta = { anuncios: { id: string; fotoUrl?: string; enlace: string }[] };

describe('C-ANUNCIO-RESTAURANTES · /datos/anuncios-internos', () => {
  it('el cliente recibe el aviso de restaurantes y nunca el del camión', async () => {
    const { m, escritas } = conConteo();
    await m.llamar('GET', '/datos/servicios'); // la primera petición prepara la base
    const antes = escritas();
    const r = await m.llamar('GET', '/datos/anuncios-internos?publico=clientes');
    expect(r.estado).toBe(200);
    const d = r.datos as Respuesta;
    expect(d.anuncios.map((a) => a.id)).toEqual(['restaurantes-2027']);
    expect(d.anuncios[0]?.fotoUrl).toBe('/marca/anuncios/restaurante.webp');
    expect(d.anuncios[0]?.enlace).toBe('/panel?registro=restaurante');
    expect(escritas() - antes).toBe(0);
  });

  it('el conductor recibe el aviso del camión y nunca el de restaurantes', async () => {
    const { m } = conConteo();
    const d = (await m.llamar('GET', '/datos/anuncios-internos?publico=conductores'))
      .datos as Respuesta;
    expect(d.anuncios.map((a) => a.id)).toEqual(['flota-pesada-2027']);
    expect(d.anuncios[0]?.fotoUrl).toBe('/marca/anuncios/camion-mudanza.webp');
  });

  it('un público que no existe no recibe nada', async () => {
    const { m } = conConteo();
    const d = (await m.llamar('GET', '/datos/anuncios-internos?publico=otro')).datos as Respuesta;
    expect(d.anuncios).toEqual([]);
  });
});
