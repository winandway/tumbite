import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fotoEnMemoria, olvidarFotos } from './fotosEnMemoria';

/**
 * C-FOTO-RAPIDA (4 dic 2026): las fotos de la verificación se sirven con «private, no-store» (son
 * documentos de identidad), así que el navegador no las guarda; la tarjeta y la lupa bajaban el mismo
 * archivo dos veces. En memoria se baja una sola vez por pestaña.
 */
beforeAll(() => {
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:foto', configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: () => {}, configurable: true });
});

const respuestaOk = () =>
  Promise.resolve({ ok: true, blob: () => Promise.resolve(new Blob(['x'])) });

describe('C-FOTO-RAPIDA: la foto se baja una sola vez por pestaña', () => {
  afterEach(() => {
    olvidarFotos();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('la tarjeta y la lupa comparten la misma descarga', async () => {
    const pedir = vi.fn(respuestaOk);
    vi.stubGlobal('fetch', pedir);
    const url = '/datos/admin/kyc/1/foto/doc_frente';
    const a = await fotoEnMemoria(url);
    const b = await fotoEnMemoria(url);
    expect(a).toBe('blob:foto');
    expect(b).toBe('blob:foto');
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('dos fotos distintas sí se piden por separado', async () => {
    const pedir = vi.fn(respuestaOk);
    vi.stubGlobal('fetch', pedir);
    await fotoEnMemoria('/datos/admin/kyc/1/foto/doc_frente');
    await fotoEnMemoria('/datos/admin/kyc/1/foto/selfie');
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('si la descarga falla, se olvida para poder reintentar', async () => {
    const pedir = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({ ok: true, blob: () => Promise.resolve(new Blob(['x'])) });
    vi.stubGlobal('fetch', pedir);
    const url = '/datos/admin/kyc/1/foto/selfie';
    await expect(fotoEnMemoria(url)).rejects.toThrow(/404/);
    await expect(fotoEnMemoria(url)).resolves.toBe('blob:foto');
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});
