import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARCA_ROTC, fechaConAnio } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { destinoDelAviso, esperaAlViaje } from './logica';
import { TEXTOS_CAMIONES } from './textos';

/** C-CAMIONES-ROTC — Venezuela. «Mi aviso»: el ROTC y los otros permisos, opcionales. */
const leer = (n: string) => readFileSync(join(import.meta.dirname, n), 'utf8');

describe('C-CAMIONES-ROTC en Driver', () => {
  it('las palabras de la demostración (pantalla permisosCamion)', () => {
    const t = TEXTOS_CAMIONES.es;
    expect([t.rotc, t.fotoAdjunta, t.otrosPermisos, t.agregarArchivo, MARCA_ROTC.es]).toEqual([
      'ROTC (si lo tienes)',
      'Foto adjunta',
      'Otros permisos del camión (si los tienes)',
      'Agregar PDF o foto',
      'ROTC verificado',
    ]);
  });

  it('va en «Mi aviso», debajo de lo que ya estaba, y no condiciona «Guardar mi aviso»', () => {
    const f = leer('MiAviso.tsx');
    const permisos = f.indexOf('<PermisosDelCamion');
    expect(permisos).toBeGreaterThan(f.indexOf('texto={t.guardar}'));
    expect(permisos).toBeGreaterThan(0);
  });

  it('nunca dice que la ley lo obliga ni promete que no lo van a detener', () => {
    for (const x of ['es', 'en'] as const) {
      const t = TEXTOS_CAMIONES[x];
      const todo = [t.rotc, t.otrosPermisos, t.permisosQuienVe, t.rotcVence].join(' ');
      expect(todo).not.toMatch(/obliga|exig|\bley\b|deten|multa|required|\blaw\b|stopped|fine\b/i);
    }
  });

  it('el aviso abre «Mi aviso», y con un viaje en curso espera a que termine', () => {
    const d = destinoDelAviso({ tipo: 'camiones_aviso' });
    expect(d).toEqual({ seccion: 'aviso' });
    expect(esperaAlViaje(d!)).toBe(true);
    expect(esperaAlViaje({ seccion: 'fletes' })).toBe(false);
  });

  it('el vencimiento lleva el año', () => {
    expect(fechaConAnio('2027-03-15', 'es')).toBe('15 de marzo de 2027');
    expect(fechaConAnio('2027-03-15', 'en')).toBe('March 15, 2027');
  });
});
