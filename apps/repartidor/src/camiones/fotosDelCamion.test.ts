import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ErrorApi } from '@tumbite/compartido';
import { destinoDelAviso } from './logica';
import { TEXTOS_CAMIONES } from './textos';

vi.mock('expo-image-manipulator', () => ({ SaveFormat: {}, manipulateAsync: vi.fn() }));
vi.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: vi.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
}));
vi.mock('@tumbite/movil', () => ({
  achicarFotoEvidencia: vi.fn(),
  fotoConOrigen: vi.fn(),
  selectorDeCapturas: () => async () => [],
}));
vi.mock('../viajes/AltaPasajeros', () => ({ CAMARA: {}, deArchivos: vi.fn() }));
const { moverFoto, subirFotos } = await import('./fotosDelCamion');

/** C-CAMIONES-GALERIA (Richard, 26 dic 2026: «hasta 10 fotos») — Venezuela. */
const TRES = ['a', 'b', 'c'].map((x) => ({ uri: x, subida: `subida-${x}` }));

describe('C-CAMIONES-GALERIA · las fotos de «Mi aviso»', () => {
  it('mueve una foto un lugar o la lleva a la portada, y en la orilla no cambia nada', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(moverFoto(ids, 'c', 'portada')).toEqual(['c', 'a', 'b', 'd']);
    expect(moverFoto(ids, 'c', -1)).toEqual(['a', 'c', 'b', 'd']);
    expect(moverFoto(ids, 'b', 1)).toEqual(['a', 'c', 'b', 'd']);
    expect(moverFoto(ids, 'a', -1)).toEqual(ids);
    expect(moverFoto(ids, 'd', 1)).toEqual(ids);
    expect(moverFoto(ids, 'no-esta', 'portada')).toEqual(ids);
  });

  it('si se cae la señal a mitad, las que faltan quedan con su misma marca', async () => {
    const subir = vi.fn().mockResolvedValueOnce(1).mockRejectedValueOnce(new Error('sin señal'));
    const r = await subirFotos(TRES, subir);
    expect(r.faltan).toEqual(TRES.slice(1));
    expect(subir).toHaveBeenCalledTimes(2);
  });

  it('una que no es foto se salta y las demás suben; con la galería llena, para', async () => {
    const mala = vi
      .fn()
      .mockRejectedValueOnce(new ErrorApi('no es foto', 415))
      .mockResolvedValue(1);
    const r = await subirFotos(TRES, mala);
    expect(mala).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ faltan: [], error: { estado: 415 } });
    const llena = vi.fn().mockRejectedValue(new ErrorApi('llena', 409));
    expect((await subirFotos(TRES, llena)).faltan).toEqual([]);
    expect(llena).toHaveBeenCalledTimes(1);
  });

  it('el aviso «Cambia una foto» abre esa misma foto, y la nueva va en su lugar', () => {
    expect(destinoDelAviso({ tipo: 'camiones_aviso', foto: 'foto-2' })).toEqual({
      seccion: 'aviso',
      foto: 'foto-2',
    });
    const f = readFileSync(join(import.meta.dirname, 'FotosDelAviso.tsx'), 'utf8');
    expect(f).toContain("f.id === pedida && f.estado === 'rechazado'");
    expect(f).toContain('.map((f) => ({ ...f, reemplaza }))');
    expect(readFileSync(join(import.meta.dirname, 'fotosDelCamion.ts'), 'utf8')).toContain(
      '&reemplaza=${encodeURIComponent(f.reemplaza)}',
    );
    expect(TEXTOS_CAMIONES.es.fotoPedida('Se ve la placa.')).toBe(
      'Se ve la placa. Cámbiala por otra; las demás siguen igual.',
    );
  });

  it('las palabras y el orden de la demostración (pantalla conductorFotos)', () => {
    const t = TEXTOS_CAMIONES.es;
    expect([
      t.portada,
      t.fotosAyuda(10),
      t.tomarFoto,
      t.elegirFotos,
      t.fotosQueAyudan.split('. ')[0],
    ]).toEqual([
      'Portada',
      'Toca una foto para verla, ponerla de portada, moverla o borrarla. Hasta 10.',
      'Tomar foto',
      'Elegir fotos',
      // «de lado» lo pidió Gerencia por orden de Richard el 26 dic 2026 (C-CAMIONES-ROTC).
      'Ayudan mucho: de frente, de lado, completo, por dentro y cargado',
    ]);
    const f = readFileSync(join(import.meta.dirname, 'FotosDelAviso.tsx'), 'utf8');
    const lugares = [
      't.fotosAyuda(',
      'texto={t.tomarFoto}',
      'texto={t.elegirFotos}',
      '{t.fotosQueAyudan}',
      'texto={t.fotoVer}',
      'texto={t.fotoDePortada}',
      'texto={t.fotoAntes}',
      'texto={t.fotoDespues}',
    ].map((m) => f.indexOf(m));
    expect(lugares.every((x) => x > 0)).toBe(true);
    expect([...lugares].sort((a, b) => a - b)).toEqual(lugares);
  });
});
