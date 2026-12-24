import { describe, expect, it } from 'vitest';
import {
  LANZAMIENTOS,
  LANZAMIENTOS_CRUDOS,
  fechaLanzamiento,
  fechaValida,
  hoyLanzamientos,
  lanzamientosVigentes,
  problemasLanzamiento,
} from './datosLanzamientos';

/**
 * C-PORTADA-LANZAMIENTOS (30 nov 2026): el archivo lanzamientos.json se edita sin programar. Esta
 * prueba es su revisión: cada entrada completa en los dos idiomas, con fecha real y en positivo.
 */
describe('C-PORTADA-LANZAMIENTOS: el archivo de lanzamientos', () => {
  it('todas las entradas del archivo están bien escritas', () => {
    const malas = LANZAMIENTOS_CRUDOS.map((l) => problemasLanzamiento(l)).filter((p) => p.length);
    expect(malas).toEqual([]);
    expect(LANZAMIENTOS.length).toBe(LANZAMIENTOS_CRUDOS.length);
  });

  it('los id no se repiten', () => {
    const ids = LANZAMIENTOS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Ciudad Guayana (Puerto Ordaz y San Félix) llega el 12 de diciembre de 2026', () => {
    const g = LANZAMIENTOS.find((l) => l.id === 'ciudad-guayana');
    expect(g?.fecha).toBe('2026-12-12');
    expect(g?.zonas.es).toBe('Puerto Ordaz y San Félix');
    expect(fechaLanzamiento('2026-12-12', 'es')).toBe('12 de diciembre');
    expect(fechaLanzamiento('2026-12-12', 'en')).toBe('December 12');
  });

  it('rechaza lo mal escrito: fecha imposible, un idioma vacío, servicio inventado, «muy pronto»', () => {
    const buena = LANZAMIENTOS[0];
    if (!buena) throw new Error('sin lanzamientos');
    expect(problemasLanzamiento(buena)).toEqual([]);
    expect(fechaValida('2026-02-31')).toBe(false);
    expect(problemasLanzamiento({ ...buena, fecha: '12/12/2026' })).toContain(
      'fecha: año-mes-día real',
    );
    expect(problemasLanzamiento({ ...buena, ciudad: { es: 'Maturín', en: '' } })).toContain(
      'ciudad: es y en',
    );
    expect(problemasLanzamiento({ ...buena, servicios: ['helicoptero'] }).join()).toMatch(
      /servicios/,
    );
    expect(problemasLanzamiento({ ...buena, zonas: { es: 'Muy pronto', en: 'x' } })).toContain(
      'sin «muy pronto»',
    );
  });

  it('se anuncia desde que se confirma hasta terminar el día del lanzamiento en Caracas', () => {
    const base = LANZAMIENTOS[0];
    if (!base) throw new Error('sin lanzamientos');
    const l = [{ ...base, fecha: '2026-12-12' }];
    expect(lanzamientosVigentes('2026-11-30', l)).toHaveLength(1);
    expect(lanzamientosVigentes('2026-12-12', l)).toHaveLength(1);
    const antes = hoyLanzamientos(new Date('2026-12-13T03:59:59Z'));
    const despues = hoyLanzamientos(new Date('2026-12-13T04:00:00Z'));
    expect(lanzamientosVigentes(antes, l)).toHaveLength(1);
    expect(lanzamientosVigentes(despues, l)).toHaveLength(0);
    expect(lanzamientosVigentes('2027-02-11', l)).toHaveLength(0);
  });
});
