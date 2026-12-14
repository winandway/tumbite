import { describe, expect, it } from 'vitest';
import { TAMANOS_FOTO } from '@tumbite/compartido';
import { subirFotoLivianaApp } from './fotoLiviana';

/**
 * C-FOTO-ORIGINAL-UNA-VEZ (14 dic 2026, carta fácil) — todos los países. La foto de 12 megapíxeles
 * del celular se abría TRES veces (una por tamaño). En un Android sencillo eso traba la pantalla y,
 * con varias fotos seguidas, la app se cierra. Ahora la original se abre una sola vez: los tamaños
 * chicos salen de la completa ya reducida.
 */
describe('C-FOTO-ORIGINAL-UNA-VEZ: la foto original se abre una sola vez', () => {
  it('los tamaños chicos salen de la completa, no de la original', async () => {
    const abiertas: string[] = [];
    const manipular = async (
      uri: string,
      acciones: { resize: { width: number; height: number } }[],
    ) => {
      abiertas.push(uri);
      const r = acciones[0]!.resize;
      return { uri: `reducida-${r.width}x${r.height}`, width: r.width, height: r.height };
    };
    const subidas: string[] = [];
    let n = 0;
    const subir = async (_b: Blob, ruta?: string) => {
      subidas.push(ruta ?? '');
      n++;
      return { url: n === 1 ? '/media/fotos/rest-1/abc123.webp' : '/x' };
    };
    const url = await subirFotoLivianaApp(
      subir,
      { uri: 'file:///original.jpg', width: 4032, height: 3024 },
      manipular,
      'webp',
      undefined,
      async () => new Blob(['x']),
    );
    expect(url).toBe('/media/fotos/rest-1/abc123.webp');
    expect(abiertas.filter((u) => u === 'file:///original.jpg')).toHaveLength(1);
    expect(abiertas).toHaveLength(3);
    // La completa respeta su lado mayor y los chicos los suyos.
    expect(abiertas[1]).toBe(`reducida-${TAMANOS_FOTO.completa.lado}x1050`);
    expect(subidas).toHaveLength(3);
  });
});
